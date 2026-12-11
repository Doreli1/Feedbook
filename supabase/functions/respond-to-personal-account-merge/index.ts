// POST /functions/v1/respond-to-personal-account-merge
//
// "Joining someone already linked to a personal account" (2026-12-08) —
// the approval side of propose-personal-account-merge. Two REAL approvals
// are required before anything changes — the target AND the owner — each
// acting on their own role on the same request row. The merge itself
// (setting the initiator's own billed_to_participant_id, resetting the
// owner's account_split_mode to 'even') only ever applies once BOTH sides
// are 'accepted'; a decline from EITHER side resolves the whole request
// with no changes. The owner stays the owner throughout — never the
// initiator, even though the initiator is the one who started this.
//
// Auth: the calling participant themselves, acting on their own role
// (target or owner) on this exact request — same self-service shape as
// respond-to-personal-account-link/respond-to-item-share.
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

  await admin.rpc("expire_stale_personal_account_merge_requests");

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse("MISSING_REQUIRED_FIELD", "Request body must be valid JSON", 400);
  }
  const body = rawBody as Record<string, unknown>;
  const sessionId = body?.session_id;
  const mergeRequestId = body?.merge_request_id;
  const action = body?.action;
  if (typeof sessionId !== "string" || sessionId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: session_id", 400);
  }
  if (typeof mergeRequestId !== "string" || mergeRequestId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: merge_request_id", 400);
  }
  if (action !== "approve" && action !== "decline") {
    return errorResponse("MISSING_REQUIRED_FIELD", "action must be 'approve' or 'decline'", 400);
  }

  const { data: caller } = await admin
    .from("session_participants")
    .select("id, user_id")
    .eq("session_id", sessionId)
    .eq("user_id", callerId)
    .is("left_at", null)
    .maybeSingle();
  if (!caller) {
    return errorResponse("FORBIDDEN", "You are not an active participant of this session", 403);
  }

  const { data: mergeRequest, error: fetchError } = await admin
    .from("personal_account_merge_requests")
    .select("id, session_id, initiator_participant_id, target_participant_id, owner_participant_id, target_status, owner_status, status")
    .eq("id", mergeRequestId)
    .maybeSingle();
  if (fetchError || !mergeRequest || mergeRequest.session_id !== sessionId) {
    return errorResponse("NOT_FOUND", "This request was not found", 404);
  }
  if (mergeRequest.status !== "pending") {
    return errorResponse("ALREADY_RESOLVED", "This request has already been resolved", 409);
  }

  const isTarget = mergeRequest.target_participant_id === caller.id;
  const isOwner = mergeRequest.owner_participant_id === caller.id;
  if (!isTarget && !isOwner) {
    return errorResponse("FORBIDDEN", "You are not a party to this request", 403);
  }
  const myField = isTarget ? "target_status" : "owner_status";
  const myCurrentStatus = isTarget ? mergeRequest.target_status : mergeRequest.owner_status;
  if (myCurrentStatus !== "pending") {
    return errorResponse("ALREADY_RESPONDED", "You have already responded to this request", 409);
  }

  const nowIso = new Date().toISOString();

  if (action === "decline") {
    const { error: declineError } = await admin
      .from("personal_account_merge_requests")
      .update({ [myField]: "declined", status: "resolved", responded_at: nowIso })
      .eq("id", mergeRequestId);
    if (declineError) {
      console.error("respond-to-personal-account-merge: decline update failed", declineError);
      return errorResponse("INTERNAL_ERROR", "Failed to decline the request", 500);
    }
    await notifyOthers(admin, mergeRequest, caller.id, "declined", sessionId);
    return jsonResponse({ status: "declined" }, 200);
  }

  // approve — record this side's own approval first.
  const { error: approveError } = await admin.from("personal_account_merge_requests").update({ [myField]: "accepted" }).eq("id", mergeRequestId);
  if (approveError) {
    console.error("respond-to-personal-account-merge: approve update failed", approveError);
    return errorResponse("INTERNAL_ERROR", "Failed to record your approval", 500);
  }

  const otherFieldAlreadyAccepted = (isTarget ? mergeRequest.owner_status : mergeRequest.target_status) === "accepted";
  if (!otherFieldAlreadyAccepted) {
    // Still waiting on the other party — nothing else to do yet.
    return jsonResponse({ status: "waiting_on_other_party" }, 200);
  }

  // Both sides are now accepted — apply the merge for real. The owner
  // stays the owner; the INITIATOR (never the target) becomes a new
  // dependent of them, and the owner's own split mode resets to the
  // default 'even' for the whole resulting group (explicit user
  // decision). Any item-share directly between the owner and the target
  // is left completely untouched — layering, not cancelling, per this
  // session's own earlier worked-example proof.
  const { error: mergeError } = await admin
    .from("session_participants")
    .update({ billed_to_participant_id: mergeRequest.owner_participant_id })
    .eq("id", mergeRequest.initiator_participant_id);
  if (mergeError) {
    console.error("respond-to-personal-account-merge: applying merge (billed_to) failed", mergeError);
    return errorResponse("INTERNAL_ERROR", "Failed to complete the merge", 500);
  }
  const { error: splitModeError } = await admin
    .from("session_participants")
    .update({ account_split_mode: "even" })
    .eq("id", mergeRequest.owner_participant_id);
  if (splitModeError) {
    console.error("respond-to-personal-account-merge: resetting split mode failed", splitModeError);
  }
  const { error: resolveError } = await admin
    .from("personal_account_merge_requests")
    .update({ status: "resolved", responded_at: nowIso })
    .eq("id", mergeRequestId);
  if (resolveError) {
    console.error("respond-to-personal-account-merge: resolve failed", resolveError);
  }

  await notifyOthers(admin, mergeRequest, caller.id, "accepted", sessionId);
  return jsonResponse({ status: "merged" }, 200);
});

// Best-effort — whichever party just acted already has their own
// immediate result; this notifies the OTHER two parties (never the
// caller themselves) of what just happened. "declined" is the same
// terminal outcome whether it came from the target or the owner, from
// either other party's own point of view; "accepted" here specifically
// means this exact action completed the merge (both sides done) — if it
// was only the first of the two approvals, there is nothing to notify
// anyone else about yet (the other required party already knows they
// themselves haven't answered).
async function notifyOthers(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  mergeRequest: { initiator_participant_id: string; target_participant_id: string; owner_participant_id: string },
  callerParticipantId: string,
  outcome: "accepted" | "declined",
  sessionId: string,
): Promise<void> {
  const otherParticipantIds = [mergeRequest.initiator_participant_id, mergeRequest.target_participant_id, mergeRequest.owner_participant_id].filter(
    (id) => id !== callerParticipantId,
  );
  const { data: otherParticipants } = await admin.from("session_participants").select("id, user_id").in("id", otherParticipantIds);
  const { data: callerParticipant } = await admin.from("session_participants").select("user_id").eq("id", callerParticipantId).maybeSingle();
  const { data: callerProfile } = callerParticipant?.user_id
    ? await admin.from("user_profiles").select("display_name, gender").eq("user_id", callerParticipant.user_id).maybeSingle()
    : { data: null };
  const callerName = (callerProfile?.display_name ?? "").trim() || "חבר שולחן";
  const callerGender = normalizeGender(callerProfile?.gender);
  const title =
    outcome === "accepted"
      ? `${callerName} ${pickGendered(callerGender, "אישר", "אישרה", "אישר/ה")} הצטרפות לחשבון המשותף`
      : `${callerName} ${pickGendered(callerGender, "סירב", "סירבה", "סירב/ה")} להצטרפות לחשבון המשותף`;
  const body =
    outcome === "accepted"
      ? "החלוקה בחשבון המשותף התעדכנה כעת לחלוקה שווה בין כל החברים."
      : "ההצטרפות המבוקשת לא התקבלה — אין שינוי בחשבון שלכם.";
  const notifyRows = (otherParticipants ?? [])
    .filter((p: { user_id: string | null }): p is { user_id: string } => p.user_id !== null)
    .map((p: { user_id: string }) => ({ user_id: p.user_id, type: "personal_account_merge_resolved", title, body, session_id: sessionId }));
  if (notifyRows.length > 0) {
    const { error } = await admin.from("notifications").insert(notifyRows);
    if (error) {
      console.error("respond-to-personal-account-merge: notification insert failed", error);
    }
  }
}
