// POST /functions/v1/respond-to-personal-account-link
//
// Real feature (2026-11-17, explicit user request): the other half of the
// consent flow link-personal-account-members starts — the TARGET's own
// response, acting on THEIR OWN session_participants row. Two actions:
//
//   - "approve": requires pending_billing_request_from to be set. Promotes
//     it to billed_to_participant_id (the request becomes a real, active
//     link) and clears the pending field.
//   - "decline": clears whichever of the two fields is actually set on the
//     caller's own row — a still-pending request they don't want (rejects
//     it, never became a link), OR an already-approved link they want to
//     back out of now (self-service "I changed my mind, let me pay for
//     myself again" — this is the SAME action as rejecting a request,
//     just acting on billed_to_participant_id instead; no reason to make
//     the diner-facing UI distinguish two different undo buttons for what
//     is, from their side, the same "I don't want this" choice).
//
// Auth: the calling participant themselves — self-service, same shape as
// leave-session/link-personal-account-members. There is no way for the
// REQUESTER to act on this endpoint on the target's behalf; only the
// target's own token can approve or decline their own row.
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

// Real feature (2026-12-02, explicit user request — user_profiles.gender
// didn't exist when this function's own notifications were first written):
// addresses the CALLER (the person declining/cancelling, named in third
// person below) by their real gender when it's set, same slash-notation
// fallback as before otherwise. The notification's own READER never needed
// a parallel gender lookup — Hebrew's 2nd-person "-ך" suffix ("שלך",
// "באחריותך") is spelled identically for both genders without niqud, so
// switching the old PLURAL "you" wording ("שלכם") to singular ("שלך") reads
// correctly regardless of the reader's own gender, with no extra query.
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

  // Real feature (2026-11-25) — same sweep as link-personal-account-members's
  // own, called here too so a friend can never approve/decline a request
  // that's already past its 1-minute window by the time they act on it (it
  // simply reads as NO_PENDING_REQUEST/NOTHING_TO_DECLINE below instead).
  await admin.rpc("expire_stale_billing_requests");

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse("MISSING_REQUIRED_FIELD", "Request body must be valid JSON", 400);
  }
  const body = rawBody as Record<string, unknown>;
  const sessionId = body?.session_id;
  const action = body?.action;
  if (typeof sessionId !== "string" || sessionId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: session_id", 400);
  }
  if (action !== "approve" && action !== "decline") {
    return errorResponse("MISSING_REQUIRED_FIELD", "action must be 'approve' or 'decline'", 400);
  }

  const { data: caller, error: callerError } = await admin
    .from("session_participants")
    .select("id, billed_to_participant_id, pending_billing_request_from")
    .eq("session_id", sessionId)
    .eq("user_id", callerId)
    .is("left_at", null)
    .maybeSingle();
  if (callerError || !caller) {
    return errorResponse("FORBIDDEN", "You are not an active participant of this session", 403);
  }

  if (action === "approve") {
    if (!caller.pending_billing_request_from) {
      return errorResponse("NO_PENDING_REQUEST", "You have no pending request to approve", 404);
    }

    // "No group merging, ever" (2026-12-13, explicit user request) —
    // link-personal-account-members already refuses to let anyone send a
    // request TO someone who already owns a group (its own targetsOwning
    // check), but only at the moment the request is SENT. A race was found
    // live (2026-12-27): the caller can become an owner of their OWN new
    // dependent afterward — by separately sending and getting approved for
    // an unrelated request — in the window between when this older request
    // was sent to them and when they get around to approving it (both fit
    // inside the shared 1-minute request-validity window). Approving in
    // that state would silently build exactly the two-level merge chain the
    // rule forbids. Re-checked here, right before promoting, for the same
    // reason link-personal-account-members checks it at send time.
    const { data: ownDependents } = await admin
      .from("session_participants")
      .select("id")
      .eq("billed_to_participant_id", caller.id)
      .limit(1);
    if ((ownDependents ?? []).length > 0) {
      return errorResponse("ALREADY_LINKED", "You already have your own shared account and cannot join another", 409);
    }

    // Mirror of the check above, from the other end of the same chain (found
    // live 2026-12-27, same question asked about the opposite ordering): the
    // person this request would make the caller a dependent OF
    // (pending_billing_request_from) might themselves have, in the
    // meantime, become someone ELSE's dependent first — e.g. they approved
    // an unrelated request just before this one is approved. Promoting this
    // one afterward would still build the same forbidden two-level chain,
    // just assembled in the other order (approve-then-recruit instead of
    // recruit-then-approve) — the first check alone doesn't catch this
    // direction, since at the time THIS request was sent, its target
    // (the caller) was still free.
    const { data: proposedOwner } = await admin
      .from("session_participants")
      .select("billed_to_participant_id")
      .eq("id", caller.pending_billing_request_from)
      .maybeSingle();
    if (proposedOwner?.billed_to_participant_id) {
      return errorResponse("ALREADY_LINKED", "The person you're about to join is already part of another personal account", 409);
    }

    const { error: approveError } = await admin
      .from("session_participants")
      .update({ billed_to_participant_id: caller.pending_billing_request_from, pending_billing_request_from: null, pending_billing_request_at: null })
      .eq("id", caller.id);
    if (approveError) {
      console.error("respond-to-personal-account-link: approve failed", approveError);
      return errorResponse("INTERNAL_ERROR", "Failed to approve the request", 500);
    }

    // Real bug found live (2026-12-13, explicit user report) — joining this
    // even-split group can make an already-resolved item-share between
    // members of the group fully redundant (every accepted party to it now
    // inside the same split). See void_item_shares_contained_in_group's own
    // comment for the full story; best-effort, same "the real action above
    // already succeeded" precedent as this function's own notification
    // inserts.
    const { error: voidError } = await admin.rpc("void_item_shares_contained_in_group", {
      p_session_id: sessionId,
      p_any_group_participant_id: caller.pending_billing_request_from,
    });
    if (voidError) {
      console.error("respond-to-personal-account-link: void-contained-shares failed", voidError);
    }

    return jsonResponse({ status: "approved", billed_to_participant_id: caller.pending_billing_request_from }, 200);
  }

  // decline
  if (caller.pending_billing_request_from) {
    // Real feature (2026-11-30, explicit user request): the sender gets told
    // the moment their request is declined — captured before the clearing
    // update below, since caller.pending_billing_request_from is about to
    // become null.
    const requesterParticipantId = caller.pending_billing_request_from;

    const { error: declineError } = await admin
      .from("session_participants")
      .update({ pending_billing_request_from: null, pending_billing_request_at: null })
      .eq("id", caller.id);
    if (declineError) {
      console.error("respond-to-personal-account-link: decline (pending) failed", declineError);
      return errorResponse("INTERNAL_ERROR", "Failed to decline the request", 500);
    }

    // Best-effort — the decline itself already succeeded above; a failure to
    // notify the sender is logged, not surfaced as a failure to the diner
    // who just correctly declined the request (same "don't fail an already-
    // successful action over its own notification" rule this function's own
    // active-link-cancel branch below follows). Reuses the existing
    // billing_link_cancelled type (same mail-icon notice
    // usePaymentNotifications.ts already serves) rather than adding a new
    // one just for different wording — same "shared shape, custom text"
    // precedent as link-personal-account-members's own removed-member
    // notification.
    const { data: requesterParticipant } = await admin
      .from("session_participants")
      .select("user_id")
      .eq("id", requesterParticipantId)
      .maybeSingle();
    if (requesterParticipant?.user_id) {
      const { data: callerProfile } = await admin
        .from("user_profiles")
        .select("display_name, gender")
        .eq("user_id", callerId)
        .maybeSingle();
      const callerName = (callerProfile?.display_name ?? "").trim() || "החבר שהזמנת";
      const callerGender = normalizeGender(callerProfile?.gender);
      const declineVerb = pickGendered(callerGender, "סירב", "סירבה", "סירב/ה");
      const chooseVerb = pickGendered(callerGender, "בחר", "בחרה", "בחר/ה");
      const hisHer = pickGendered(callerGender, "שלו", "שלה", "שלו/ה");
      const hisHerResponsibility = pickGendered(callerGender, "באחריותו", "באחריותה", "באחריותו/ה");
      const { error: notifyError } = await admin.from("notifications").insert({
        user_id: requesterParticipant.user_id,
        type: "billing_link_cancelled",
        title: `${callerName} ${declineVerb} להצטרף לחשבון המשותף`,
        body: `${callerName} ${chooseVerb} שלא להצטרף לחשבון המשותף שהצעת. ההזמנה ${hisHer} תמשיך להיות ${hisHerResponsibility} בלבד.`,
        session_id: sessionId,
      });
      if (notifyError) {
        console.error("respond-to-personal-account-link: decline notification insert failed", notifyError);
      }
    }

    return jsonResponse({ status: "declined" }, 200);
  }
  if (caller.billed_to_participant_id) {
    // Real feature (2026-11-29, explicit user request): the owner is told
    // the moment their friend backs out — captured before the clearing
    // update below, since caller.billed_to_participant_id is about to
    // become null.
    const ownerParticipantId = caller.billed_to_participant_id;

    const { error: cancelError } = await admin
      .from("session_participants")
      .update({ billed_to_participant_id: null })
      .eq("id", caller.id);
    if (cancelError) {
      console.error("respond-to-personal-account-link: cancel (active link) failed", cancelError);
      return errorResponse("INTERNAL_ERROR", "Failed to cancel the link", 500);
    }

    // Best-effort — the cancel itself already succeeded above; a failure to
    // notify the owner is logged, not surfaced as a failure to the diner who
    // just correctly cancelled their own link (same "don't fail an already-
    // successful action over its own notification" rule confirm-card-
    // payment's own notification insert follows).
    const { data: ownerParticipant } = await admin
      .from("session_participants")
      .select("user_id")
      .eq("id", ownerParticipantId)
      .maybeSingle();
    if (ownerParticipant?.user_id) {
      const { data: callerProfile } = await admin
        .from("user_profiles")
        .select("display_name, gender")
        .eq("user_id", callerId)
        .maybeSingle();
      const callerName = (callerProfile?.display_name ?? "").trim() || "החבר שלך";
      const callerGender = normalizeGender(callerProfile?.gender);
      const cancelVerb = pickGendered(callerGender, "ביטל", "ביטלה", "ביטל/ה");
      const chooseVerb = pickGendered(callerGender, "בחר", "בחרה", "בחר/ה");
      const hisHerShare = pickGendered(callerGender, "חלקו", "חלקה", "חלקו/ה");
      const { error: notifyError } = await admin.from("notifications").insert({
        user_id: ownerParticipant.user_id,
        type: "billing_link_cancelled",
        title: `${callerName} ${cancelVerb} את השיתוף בחשבון`,
        body: `${callerName} ${chooseVerb} לחזור לשלם על ${hisHerShare} בחשבון המשותף באופן עצמאי.`,
        session_id: sessionId,
      });
      if (notifyError) {
        console.error("respond-to-personal-account-link: owner notification insert failed", notifyError);
      }
    }

    return jsonResponse({ status: "cancelled" }, 200);
  }
  return errorResponse("NOTHING_TO_DECLINE", "You have no pending request or active link to decline", 404);
});
