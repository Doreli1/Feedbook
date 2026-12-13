// POST /functions/v1/propose-personal-account-merge
//
// "Joining someone already linked to a personal account" (2026-12-08,
// explicit user request) — link-personal-account-members's own
// ALREADY_LINKED rejection is a dead end today; this is the real flow it
// now redirects to (see that function's own comment for the exact new
// response codes it returns on that path). Deliberately narrow: only
// when the target is a dependent of exactly one owner (that owner has no
// OTHER dependent), and the caller themselves has no group of their own
// (neither owns one nor is a dependent of one) — any bigger topology is
// rejected outright, never attempted. Re-validates everything server-side
// from scratch — never trusts the client's own "is this mergeable" read.
//
// Auth: the calling participant themselves (the initiator) — same
// self-service shape as link-personal-account-members's own caller check.
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.112.4";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function errorResponse(code: string, message: string, status: number) {
  return jsonResponse({ error: { code, message } }, status);
}

type Gender = "male" | "female" | null;

// Same hand-written gendering convention as every other request-
// notification in this codebase (link-personal-account-members's own
// pickGendered, GlobalBillingLinkListener's buildPersonalAccountLinkRequestMessageHe).
function pickGendered(gender: Gender, male: string, female: string, neutral: string): string {
  return gender === "male" ? male : gender === "female" ? female : neutral;
}

function normalizeGender(value: unknown): Gender {
  return value === "male" || value === "female" ? value : null;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return errorResponse("METHOD_NOT_ALLOWED", "Only POST is supported", 405);
  }

  const authHeader = req.headers.get("Authorization");
  if (!authHeader?.startsWith("Bearer ")) {
    return errorResponse("UNAUTHENTICATED", "Missing bearer token", 401);
  }
  const token = authHeader.slice("Bearer ".length);

  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(supabaseUrl, serviceRoleKey);

  const { data: userData, error: userError } = await admin.auth.getUser(token);
  if (userError || !userData?.user) {
    return errorResponse("UNAUTHENTICATED", "Invalid or expired token", 401);
  }
  const callerId = userData.user.id;

  // Sweeps this flow's own expiry first (same reasoning as every other
  // request-flow Edge Function in this codebase) so a long-expired
  // request from someone else never wrongly blocks a fresh one below.
  await admin.rpc("expire_stale_personal_account_merge_requests");

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse("MISSING_REQUIRED_FIELD", "Request body must be valid JSON", 400);
  }
  const body = rawBody as Record<string, unknown>;
  const sessionId = body?.session_id;
  const targetParticipantId = body?.target_participant_id;
  if (typeof sessionId !== "string" || sessionId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: session_id", 400);
  }
  if (typeof targetParticipantId !== "string" || targetParticipantId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: target_participant_id", 400);
  }

  const { data: caller } = await admin
    .from("session_participants")
    .select("id, user_id, billed_to_participant_id, account_split_mode")
    .eq("session_id", sessionId)
    .eq("user_id", callerId)
    .is("left_at", null)
    .maybeSingle();
  if (!caller) {
    return errorResponse("FORBIDDEN", "You are not an active participant of this session", 403);
  }
  if (targetParticipantId === caller.id) {
    return errorResponse("CANNOT_MERGE_WITH_SELF", "You cannot propose this with yourself", 422);
  }

  const { data: target } = await admin
    .from("session_participants")
    .select("id, session_id, billed_to_participant_id, left_at")
    .eq("id", targetParticipantId)
    .maybeSingle();
  if (!target || target.session_id !== sessionId) {
    return errorResponse("NOT_FOUND", "The selected participant was not found in this session", 404);
  }
  if (target.left_at !== null) {
    return errorResponse("PARTICIPANT_ALREADY_LEFT", "The selected participant has already paid and left", 409);
  }

  // Real bug found live (2026-12-13, explicit user report): this used to
  // require the TAPPED participant to themselves be a dependent
  // (billed_to_participant_id set) — Shimon tapping Uri (Dor's dependent)
  // worked, but Shimon tapping Dor HIMSELF (the owner) fell through to
  // link-personal-account-members's plain flow instead, which only checked
  // whether the tapped target is someone ELSE's dependent, never whether
  // the tapped target already owns a group of their own — silently
  // creating an invalid two-level chain (Uri -> Dor -> Shimon) and never
  // notifying Uri at all. Now resolves whichever role the tapped
  // participant actually plays: a dependent (existing path) or an owner
  // with their own dependent (new path) — same narrow-topology/approval
  // rules either way, just entering from either end of the same pair.
  const ownerParticipantId = target.billed_to_participant_id ?? target.id;

  // The narrow supported case, re-checked from scratch: the owner must
  // have EXACTLY ONE dependent — any more and this is a bigger-than-
  // supported topology. The caller must have no group of their own either
  // direction (not already an owner with dependents, not already someone
  // else's dependent).
  const [{ data: ownerDependents }, { data: callerDependents }] = await Promise.all([
    admin.from("session_participants").select("id").eq("billed_to_participant_id", ownerParticipantId),
    admin.from("session_participants").select("id").eq("billed_to_participant_id", caller.id),
  ]);
  // Tapping a participant who is neither a dependent of anyone nor an
  // owner with a dependent of their own is a genuinely free target —
  // link-personal-account-members's own normal flow is the right one for
  // that, not this endpoint.
  if (!target.billed_to_participant_id && (ownerDependents?.length ?? 0) === 0) {
    return errorResponse("NOT_ALREADY_LINKED", "The selected participant is not linked to another account", 409);
  }
  const unmergeable =
    (ownerDependents?.length ?? 0) !== 1 || caller.billed_to_participant_id !== null || (callerDependents?.length ?? 0) > 0;
  if (unmergeable) {
    return errorResponse(
      "ALREADY_LINKED_UNMERGEABLE",
      "Merging two existing account groups isn't supported — split back to individual accounts first",
      409,
    );
  }
  // The actual dependent half of the pair, stored as this request's own
  // target_participant_id regardless of which end the caller tapped — the
  // table's own shape (one target, one owner) only ever describes the
  // dependent/owner pair itself.
  const realTargetParticipantId = target.billed_to_participant_id ? target.id : (ownerDependents as { id: string }[])[0].id;

  // No overlapping pending merge request already in flight for any of the
  // three participants involved.
  const { data: existingPending } = await admin
    .from("personal_account_merge_requests")
    .select("id")
    .eq("status", "pending")
    .or(
      `initiator_participant_id.eq.${caller.id},target_participant_id.eq.${caller.id},owner_participant_id.eq.${caller.id},` +
        `initiator_participant_id.eq.${realTargetParticipantId},target_participant_id.eq.${realTargetParticipantId},owner_participant_id.eq.${realTargetParticipantId},` +
        `initiator_participant_id.eq.${ownerParticipantId},target_participant_id.eq.${ownerParticipantId},owner_participant_id.eq.${ownerParticipantId}`,
    )
    .limit(1);
  if (existingPending && existingPending.length > 0) {
    return errorResponse("MERGE_REQUEST_ALREADY_PENDING", "A related request is already pending", 409);
  }

  const { data: mergeRequest, error: insertError } = await admin
    .from("personal_account_merge_requests")
    .insert({ session_id: sessionId, initiator_participant_id: caller.id, target_participant_id: realTargetParticipantId, owner_participant_id: ownerParticipantId })
    .select("id")
    .single();
  if (insertError || !mergeRequest) {
    console.error("propose-personal-account-merge: insert failed", insertError);
    return errorResponse("INTERNAL_ERROR", "Failed to create the request", 500);
  }

  // Best-effort notifications to both the target and the owner — the
  // request itself already succeeded above, so a notification failure is
  // logged, not surfaced as a failure to the initiator.
  const [{ data: callerProfile }, { data: targetRow }, { data: ownerRow }] = await Promise.all([
    admin.from("user_profiles").select("display_name, gender").eq("user_id", callerId).maybeSingle(),
    admin.from("session_participants").select("user_id").eq("id", realTargetParticipantId).maybeSingle(),
    admin.from("session_participants").select("user_id").eq("id", ownerParticipantId).maybeSingle(),
  ]);
  const callerName = (callerProfile?.display_name ?? "").trim() || "חבר שולחן";
  const callerGender = normalizeGender(callerProfile?.gender);
  const askVerb = pickGendered(callerGender, "מבקש", "מבקשת", "מבקש/ת");
  const [{ data: targetProfile }, { data: ownerProfile }] = await Promise.all([
    targetRow?.user_id ? admin.from("user_profiles").select("display_name").eq("user_id", targetRow.user_id).maybeSingle() : Promise.resolve({ data: null }),
    ownerRow?.user_id ? admin.from("user_profiles").select("display_name").eq("user_id", ownerRow.user_id).maybeSingle() : Promise.resolve({ data: null }),
  ]);
  const targetName = (targetProfile?.display_name ?? "").trim() || "החבר שלך";
  const ownerName = (ownerProfile?.display_name ?? "").trim() || "החבר שלך";

  const notifyRows: { user_id: string; type: string; title: string; body: string; session_id: string }[] = [];
  if (targetRow?.user_id) {
    notifyRows.push({
      user_id: targetRow.user_id,
      type: "personal_account_merge_requested",
      title: `${callerName} ${askVerb} להצטרף לחשבון המשותף שלך`,
      body: `${callerName} ${askVerb} להצטרף לחשבון המשותף שלך עם ${ownerName}. אם גם אתה/את וגם ${ownerName} תאשרו, החלוקה תהפוך לשווה בין שלושתכם.`,
      session_id: sessionId,
    });
  }
  if (ownerRow?.user_id) {
    notifyRows.push({
      user_id: ownerRow.user_id,
      type: "personal_account_merge_requested",
      title: `${callerName} ${askVerb} להצטרף לחשבון המשותף שלך`,
      body: `${callerName} ${askVerb} להצטרף לחשבון המשותף שלך עם ${targetName}. אם גם אתה/את וגם ${targetName} תאשרו, החלוקה תהפוך לשווה בין שלושתכם — אתה ממשיך/ה להיות בעל/ת החשבון.`,
      session_id: sessionId,
    });
  }
  if (notifyRows.length > 0) {
    const { error: notifyError } = await admin.from("notifications").insert(notifyRows);
    if (notifyError) {
      console.error("propose-personal-account-merge: notification insert failed", notifyError);
    }
  }

  return jsonResponse({ merge_request_id: mergeRequest.id }, 200);
});
