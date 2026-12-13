// POST /functions/v1/respond-to-item-share
//
// Real feature (2026-12-03, explicit user request): the other half of the
// consent flow propose-item-share starts — one INVITEE's own accept/decline
// of a pending item-share request, acting only on their OWN
// item_share_invites row (never anyone else's, and never the orderer's own
// implicit share). Same "all-or-nothing per invitee for the whole batch" as
// propose-item-share: there is no per-item accept/decline within one
// request, only per-invitee.
//
// Once every invite on a request has resolved (no 'pending' left), the
// request itself flips to 'resolved' here — this is the single place that
// transition happens (also reached via the 1-minute expire sweep, called
// opportunistically at the top of this function the same way
// respond-to-personal-account-link sweeps expire_stale_billing_requests).
//
// Extended 2026-12-06 (explicit user request, live test): a diner who
// already APPROVED a share needs a way to back out later and go back to
// paying for themselves only — same self-service-undo precedent as
// respond-to-personal-account-link's own "decline an active link" branch
// (which lets someone back out of an already-approved personal-account
// link, not just a still-pending request). A third action, 'cancel',
// covers two different callers on the SAME endpoint (same "shared shape,
// branch on which side of the relationship you are" precedent as that
// function): the ORDERER cancelling their own proposal entirely (every
// invite — pending or already accepted — reverts to declined, the item(s)
// go back to being fully the orderer's own), or an already-ACCEPTED
// invitee withdrawing just their own acceptance (their own invite alone
// reverts to declined; everyone else's existing split is recomputed from
// the smaller remaining accepted count). A 'pending' invitee has nothing to
// cancel — they decline instead, same as before.
//
// Extended again 2026-12-06 (explicit user request): the orderer's own
// "active" icon now opens a PICKER (same table-mates list propose-item-
// share's own UI uses), pre-checked for whoever already accepted — a
// fourth action, 'remove_invitees', is what unchecking someone there calls.
// Distinct from the whole-request 'cancel' above: this removes only the
// specific accepted invitee(s) named (batched, in case more than one gets
// unchecked at once), leaving anyone else still accepted untouched and the
// request itself still 'resolved' either way. Orderer-only, same as
// 'cancel' — an invitee never calls this about themselves (they already
// have their own self-service 'cancel' below for that).
//
// Immediately paired with a fifth action, 'add_invitees' (2026-12-06,
// explicit user request: "גם לבטל וגם להוסיף בהתאם") — the same edit
// picker also lets the orderer check someone who wasn't already accepted,
// adding them onto this SAME request/divisor (not a new competing one —
// see that branch's own comment for why it can't just call
// propose-item-share).
//
// Both of those gained a required order_item_ids field right after (same
// day, explicit follow-up user request/live bug report): sharing two
// dishes in one bundled request, then trying to un-share just ONE of them
// by unchecking the only accepted person, instead cancelled the whole
// bundle — remove_invitees/add_invitees had no concept of "which dish"
// at all, only "which request." The fix is resolveScopedRequest, below:
// every call now names the specific dish(es) it means to act on, and if
// those are only SOME of the request's current dishes, that subset is
// transparently split off into its own new, independent request first —
// carrying over every current invite exactly as it stood (nobody is
// re-asked for consent they already gave) — before the actual add/remove
// applies to that (possibly new) request. From the mobile UI's side, this
// means each dish's own icon always opens a picker scoped to just that
// dish, and editing it never touches any other dish bundled alongside it
// at propose time — an earlier version of this fix instead let the orderer
// pick which whole DISHES to drop from the bundle as one more kind of
// change in the same picker; this replaced it, since per-dish icons made
// that extra step redundant.
//
// The invitee's own self-service 'cancel' gained the exact same
// order_item_ids scoping immediately after (2026-12-07, explicit follow-up
// request): the shared-items section groups by orderer rather than by
// request now, with its own per-dish cancel button, so withdrawing from
// just one dish there must split a still-bundled request too, leaving the
// invitee's acceptance on any sibling dish untouched.
//
// Auth: the calling participant themselves — self-service, same shape as
// respond-to-personal-account-link. There is no way to act on anyone
// else's own invite or on a request you're not the orderer of.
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

// Same helpers as the rest of this consent-flow family — addresses the
// CALLER (the invitee responding, named in third person to the orderer
// below) by their real gender when set.
function pickGendered(gender: Gender, male: string, female: string, neutral: string): string {
  return gender === "male" ? male : gender === "female" ? female : neutral;
}

function normalizeGender(value: unknown): Gender {
  return value === "male" || value === "female" ? value : null;
}

async function notifyUser(admin: any, userId: string, sessionId: string, title: string, body: string) {
  const { error } = await admin.from("notifications").insert({ user_id: userId, type: "item_share_resolved", title, body, session_id: sessionId });
  if (error) {
    console.error("respond-to-item-share: notification insert failed", error);
  }
}

// "Each dish manages itself" (2026-12-07, explicit user request — see the
// top-of-file comment on remove_invitees/add_invitees for the full story):
// given the request an orderer-side action named and the specific dish(es)
// they mean it to apply to, returns the id to actually act on — the SAME
// request if those dishes are already everything on it, or a brand-new one
// carved out of it otherwise. Splitting never re-asks anyone: every current
// invite is copied verbatim (same status, same requested_at/responded_at)
// onto the new request, since whoever already accepted/declined the OLD
// bundle is still considered to have made that same call for whichever
// dish(es) end up on their side of the split — only WHICH dishes are
// grouped together changes, not what anyone already agreed to.
async function resolveScopedRequest(
  admin: any,
  originalRequest: { id: string; session_id: string; orderer_participant_id: string },
  targetOrderItemIds: string[],
): Promise<{ requestId: string } | { errorResponse: Response }> {
  const { data: currentItems, error: currentItemsError } = await admin
    .from("item_share_request_items")
    .select("order_item_id")
    .eq("share_request_id", originalRequest.id);
  if (currentItemsError) {
    console.error("respond-to-item-share: resolveScopedRequest item lookup failed", currentItemsError);
    return { errorResponse: errorResponse("INTERNAL_ERROR", "Failed to look up the shared items", 500) };
  }
  const currentIds = (currentItems ?? []).map((row: { order_item_id: string }) => row.order_item_id);
  const currentIdSet = new Set(currentIds);
  const dedupedTarget = Array.from(new Set(targetOrderItemIds));
  if (dedupedTarget.length === 0 || !dedupedTarget.every((id) => currentIdSet.has(id))) {
    return { errorResponse: errorResponse("NOT_FOUND", "One or more selected items are not part of this share", 404) };
  }
  if (dedupedTarget.length === currentIds.length) {
    // Already scoped to exactly this dish (or these dishes) — the common
    // case once a share has never been bundled, or already split before.
    return { requestId: originalRequest.id };
  }

  const { data: currentInvites, error: currentInvitesError } = await admin
    .from("item_share_invites")
    .select("invitee_participant_id, status, requested_at, responded_at")
    .eq("share_request_id", originalRequest.id);
  if (currentInvitesError) {
    console.error("respond-to-item-share: resolveScopedRequest invite lookup failed", currentInvitesError);
    return { errorResponse: errorResponse("INTERNAL_ERROR", "Failed to look up the current invites", 500) };
  }

  const { data: newRequest, error: newRequestError } = await admin
    .from("item_share_requests")
    .insert({ session_id: originalRequest.session_id, orderer_participant_id: originalRequest.orderer_participant_id, status: "resolved" })
    .select("id")
    .single();
  if (newRequestError || !newRequest) {
    console.error("respond-to-item-share: resolveScopedRequest split-request insert failed", newRequestError);
    return { errorResponse: errorResponse("INTERNAL_ERROR", "Failed to split the share", 500) };
  }

  if ((currentInvites ?? []).length > 0) {
    const { error: copyInvitesError } = await admin.from("item_share_invites").insert(
      (currentInvites ?? []).map((invite: { invitee_participant_id: string; status: string; requested_at: string; responded_at: string | null }) => ({
        share_request_id: newRequest.id,
        invitee_participant_id: invite.invitee_participant_id,
        status: invite.status,
        requested_at: invite.requested_at,
        responded_at: invite.responded_at,
      })),
    );
    if (copyInvitesError) {
      console.error("respond-to-item-share: resolveScopedRequest invite copy failed", copyInvitesError);
      return { errorResponse: errorResponse("INTERNAL_ERROR", "Failed to split the share", 500) };
    }
  }

  const { error: moveItemsError } = await admin
    .from("item_share_request_items")
    .update({ share_request_id: newRequest.id })
    .eq("share_request_id", originalRequest.id)
    .in("order_item_id", dedupedTarget);
  if (moveItemsError) {
    console.error("respond-to-item-share: resolveScopedRequest item move failed", moveItemsError);
    return { errorResponse: errorResponse("INTERNAL_ERROR", "Failed to split the share", 500) };
  }

  return { requestId: newRequest.id };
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

  // Same sweep as propose-item-share's own — called here too so an invitee
  // can never approve/decline a request that's already past its 1-minute
  // window by the time they act on it (it simply reads as NO_PENDING_INVITE
  // below instead, since the sweep already turned it into a 'declined' row).
  await admin.rpc("expire_stale_item_share_requests");

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse("MISSING_REQUIRED_FIELD", "Request body must be valid JSON", 400);
  }
  const body = rawBody as Record<string, unknown>;
  const sessionId = body?.session_id;
  const shareRequestId = body?.share_request_id;
  const action = body?.action;
  if (typeof sessionId !== "string" || sessionId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: session_id", 400);
  }
  if (typeof shareRequestId !== "string" || shareRequestId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: share_request_id", 400);
  }
  if (action !== "accept" && action !== "decline" && action !== "cancel" && action !== "remove_invitees" && action !== "add_invitees") {
    return errorResponse("MISSING_REQUIRED_FIELD", "action must be 'accept', 'decline', 'cancel', 'remove_invitees', or 'add_invitees'", 400);
  }

  const { data: caller, error: callerError } = await admin
    .from("session_participants")
    .select("id, user_id")
    .eq("session_id", sessionId)
    .eq("user_id", callerId)
    .is("left_at", null)
    .maybeSingle();
  if (callerError || !caller) {
    return errorResponse("FORBIDDEN", "You are not an active participant of this session", 403);
  }

  const { data: request, error: requestError } = await admin
    .from("item_share_requests")
    .select("id, session_id, orderer_participant_id")
    .eq("id", shareRequestId)
    .maybeSingle();
  if (requestError) {
    console.error("respond-to-item-share: request lookup failed", requestError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up the share request", 500);
  }
  if (!request || request.session_id !== sessionId) {
    return errorResponse("NOT_FOUND", "Share request not found", 404);
  }

  // Per-person removal from an already-resolved, already-accepted share —
  // "ניהול שיתוף" (2026-12-06, explicit user request): tapping the active
  // (green, resolved-with-an-acceptance) icon on the orderer's own side now
  // opens the exact same table-mates picker the propose flow uses, pre-
  // checked for whoever already accepted — unchecking someone there calls
  // this, not the whole-request 'cancel' below. Batched (one or more ids in
  // one call, like propose-item-share's own invitee list) rather than one
  // call per person, since an orderer might uncheck several at once.
  // Whole-batch validation, same "all or nothing" precedent as propose-
  // item-share's own ITEM_ALREADY_SHARED check — if any given id isn't
  // currently an accepted invite on this request (stale client state), the
  // whole call is rejected rather than silently applying a partial result.
  if (action === "remove_invitees" && request.orderer_participant_id === caller.id) {
    const removeIds = body?.invitee_participant_ids;
    const scopeItemIds = body?.order_item_ids;
    if (!Array.isArray(removeIds) || removeIds.length === 0 || !removeIds.every((id) => typeof id === "string" && id !== "")) {
      return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: invitee_participant_ids", 400);
    }
    if (!Array.isArray(scopeItemIds) || scopeItemIds.length === 0 || !scopeItemIds.every((id) => typeof id === "string" && id !== "")) {
      return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: order_item_ids", 400);
    }
    const scoped = await resolveScopedRequest(admin, request, scopeItemIds as string[]);
    if ("errorResponse" in scoped) return scoped.errorResponse;
    const scopedRequestId = scoped.requestId;

    const { data: targetInvites, error: targetInvitesError } = await admin
      .from("item_share_invites")
      .select("id, invitee_participant_id, status")
      .eq("share_request_id", scopedRequestId)
      .in("invitee_participant_id", removeIds);
    if (targetInvitesError) {
      console.error("respond-to-item-share: remove_invitees lookup failed", targetInvitesError);
      return errorResponse("INTERNAL_ERROR", "Failed to look up the invites", 500);
    }
    const acceptedTargets = (targetInvites ?? []).filter((invite) => invite.status === "accepted");
    if (acceptedTargets.length !== removeIds.length) {
      return errorResponse("NOTHING_TO_CANCEL", "One or more selected members have no active share to remove", 409);
    }
    const { error: removeError } = await admin
      .from("item_share_invites")
      .update({ status: "declined", responded_at: new Date().toISOString() })
      .in(
        "id",
        acceptedTargets.map((invite) => invite.id),
      );
    if (removeError) {
      console.error("respond-to-item-share: remove_invitees update failed", removeError);
      return errorResponse("INTERNAL_ERROR", "Failed to remove the selected members from the share", 500);
    }

    const { data: callerProfile } = await admin.from("user_profiles").select("display_name, gender").eq("user_id", callerId).maybeSingle();
    const callerName = (callerProfile?.display_name ?? "").trim() || "מי ששיתף אותך";
    const callerGender = normalizeGender(callerProfile?.gender);
    const removeVerb = pickGendered(callerGender, "הסיר", "הסירה", "הסיר/ה");
    const { data: removedParticipants } = await admin
      .from("session_participants")
      .select("user_id")
      .in(
        "id",
        acceptedTargets.map((invite) => invite.invitee_participant_id),
      );
    for (const participant of removedParticipants ?? []) {
      if (!participant.user_id) continue;
      await notifyUser(
        admin,
        participant.user_id,
        sessionId,
        `${callerName} ${removeVerb} אותך מהשיתוף`,
        `${callerName} ${removeVerb} אותך משיתוף הפריט. לא תחויבו עליו יותר.`,
      );
    }

    return jsonResponse({ status: "removed", share_request_status: "resolved" }, 200);
  }

  // Adding more people to an already-resolved share — "גם לבטל וגם להוסיף
  // בהתאם" (2026-12-06, explicit user request, immediately following
  // remove_invitees above): the SAME edit picker now also lets the orderer
  // check someone who wasn't already accepted, which calls this instead.
  // Deliberately does NOT go through propose-item-share — that function's
  // own ITEM_ALREADY_SHARED guard exists specifically to block a SECOND,
  // independent request on an item that already has one; this adds onto
  // the SAME existing request/divisor instead of creating a competing one.
  // The request's own `status` stays 'resolved' throughout (never reverts
  // to 'pending' just because one more invite is freshly pending on it) —
  // flipping it back would wrongly reset calculate_participant_amount_due/
  // computeEffectiveAmountDue's "still-pending share bills in full" branch
  // for the orderer AND silently zero out every ALREADY-accepted invitee's
  // own share until this new invite resolves too, which is not what adding
  // one more person to an already-settled split should do to everyone
  // else's already-settled amount. A target with no invite row yet on this
  // request gets a fresh 'pending' one; a target whose invite here already
  // exists but is 'declined' (a past decline, or someone remove_invitees
  // removed earlier) gets that same row reactivated to 'pending' with a
  // fresh requested_at, rather than violating the table's own
  // (share_request_id, invitee_participant_id) uniqueness by inserting a
  // second row for the same pair.
  if (action === "add_invitees" && request.orderer_participant_id === caller.id) {
    const addIds = body?.invitee_participant_ids;
    const scopeItemIds = body?.order_item_ids;
    if (!Array.isArray(addIds) || addIds.length === 0 || !addIds.every((id) => typeof id === "string" && id !== "")) {
      return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: invitee_participant_ids", 400);
    }
    if (!Array.isArray(scopeItemIds) || scopeItemIds.length === 0 || !scopeItemIds.every((id) => typeof id === "string" && id !== "")) {
      return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: order_item_ids", 400);
    }
    const dedupedAddIds = Array.from(new Set(addIds as string[]));
    if (dedupedAddIds.includes(caller.id)) {
      return errorResponse("CANNOT_SHARE_WITH_SELF", "You cannot invite yourself to share your own item", 422);
    }
    const scoped = await resolveScopedRequest(admin, request, scopeItemIds as string[]);
    if ("errorResponse" in scoped) return scoped.errorResponse;
    const scopedRequestId = scoped.requestId;

    const { data: targetParticipants, error: targetParticipantsError } = await admin
      .from("session_participants")
      .select("id, session_id, left_at, user_id")
      .in("id", dedupedAddIds);
    if (targetParticipantsError) {
      console.error("respond-to-item-share: add_invitees participant lookup failed", targetParticipantsError);
      return errorResponse("INTERNAL_ERROR", "Failed to look up the selected members", 500);
    }
    if (!targetParticipants || targetParticipants.length !== dedupedAddIds.length || targetParticipants.some((row) => row.session_id !== sessionId)) {
      return errorResponse("NOT_FOUND", "One or more selected table members were not found", 404);
    }
    if (targetParticipants.some((row) => row.left_at !== null)) {
      return errorResponse("PARTICIPANT_ALREADY_LEFT", "One or more selected table members have already paid and left", 409);
    }

    const { data: existingInvites, error: existingInvitesError } = await admin
      .from("item_share_invites")
      .select("id, invitee_participant_id, status")
      .eq("share_request_id", scopedRequestId)
      .in("invitee_participant_id", dedupedAddIds);
    if (existingInvitesError) {
      console.error("respond-to-item-share: add_invitees existing-invite lookup failed", existingInvitesError);
      return errorResponse("INTERNAL_ERROR", "Failed to look up existing invites", 500);
    }
    const alreadyActive = (existingInvites ?? []).some((invite) => invite.status === "pending" || invite.status === "accepted");
    if (alreadyActive) {
      return errorResponse("ITEM_ALREADY_SHARED", "One or more selected members are already part of this share", 409);
    }

    const nowIso = new Date().toISOString();
    const existingByParticipant = new Map((existingInvites ?? []).map((invite) => [invite.invitee_participant_id, invite]));
    const toReactivate = dedupedAddIds.filter((id) => existingByParticipant.has(id));
    const toInsert = dedupedAddIds.filter((id) => !existingByParticipant.has(id));

    if (toReactivate.length > 0) {
      const { error: reactivateError } = await admin
        .from("item_share_invites")
        .update({ status: "pending", requested_at: nowIso, responded_at: null })
        .eq("share_request_id", scopedRequestId)
        .in("invitee_participant_id", toReactivate);
      if (reactivateError) {
        console.error("respond-to-item-share: add_invitees reactivate failed", reactivateError);
        return errorResponse("INTERNAL_ERROR", "Failed to add the selected members", 500);
      }
    }
    if (toInsert.length > 0) {
      const { error: insertError } = await admin
        .from("item_share_invites")
        .insert(toInsert.map((id) => ({ share_request_id: scopedRequestId, invitee_participant_id: id, status: "pending", requested_at: nowIso })));
      if (insertError) {
        console.error("respond-to-item-share: add_invitees insert failed", insertError);
        return errorResponse("INTERNAL_ERROR", "Failed to add the selected members", 500);
      }
    }

    // Same notification shape as propose-item-share's own "fallback for a
    // diner not actively looking at the app" notice ("הודעה תואמת" per the
    // user's own request — matching wording, not a new one) — the live
    // GlobalItemShareListener modal (driven by realtime on this same
    // table) is still the real approve/decline UI either way.
    const { data: callerProfile } = await admin.from("user_profiles").select("display_name, gender").eq("user_id", callerId).maybeSingle();
    const callerName = (callerProfile?.display_name ?? "").trim() || "חבר לשולחן";
    const callerGender = normalizeGender(callerProfile?.gender);
    const askVerb = pickGendered(callerGender, "מבקש", "מבקשת", "מבקש/ת");
    const addedUserIds = targetParticipants.map((row) => row.user_id).filter((id): id is string => Boolean(id));
    if (addedUserIds.length > 0) {
      const { error: notifyError } = await admin.from("notifications").insert(
        addedUserIds.map((userId) => ({
          user_id: userId,
          type: "item_share_requested",
          title: `${callerName} ${askVerb} לשתף פריט`,
          body: `${callerName} ${askVerb} לחלק איתך שווה בשווה פריט מההזמנה. לאשר או לסרב?`,
          session_id: sessionId,
        })),
      );
      if (notifyError) {
        console.error("respond-to-item-share: add_invitees notification failed", notifyError);
      }
    }

    return jsonResponse({ status: "added", share_request_status: "resolved" }, 200);
  }

  // Orderer cancelling their own proposal entirely — valid regardless of
  // current status (still pending, or already resolved with some
  // acceptances), same "I can always undo my own side, no one else's
  // consent needed to undo MY OWN share" precedent as
  // link-personal-account-members's own idsToClear path. Every invite that
  // isn't already declined reverts to declined; the item(s) go back to
  // being fully the orderer's own the next time amount-due is computed.
  if (action === "cancel" && request.orderer_participant_id === caller.id) {
    const { data: affectedInvites, error: invitesLookupError } = await admin
      .from("item_share_invites")
      .select("id, invitee_participant_id, status")
      .eq("share_request_id", shareRequestId)
      .neq("status", "declined");
    if (invitesLookupError) {
      console.error("respond-to-item-share: cancel invites lookup failed", invitesLookupError);
      return errorResponse("INTERNAL_ERROR", "Failed to cancel the share", 500);
    }
    if (!affectedInvites || affectedInvites.length === 0) {
      return errorResponse("NOTHING_TO_CANCEL", "This share has nothing left to cancel", 409);
    }
    const { error: cancelError } = await admin
      .from("item_share_invites")
      .update({ status: "declined", responded_at: new Date().toISOString() })
      .eq("share_request_id", shareRequestId)
      .neq("status", "declined");
    if (cancelError) {
      console.error("respond-to-item-share: cancel update failed", cancelError);
      return errorResponse("INTERNAL_ERROR", "Failed to cancel the share", 500);
    }
    const { error: resolveError } = await admin.from("item_share_requests").update({ status: "resolved" }).eq("id", shareRequestId);
    if (resolveError) {
      console.error("respond-to-item-share: cancel resolve failed", resolveError);
      return errorResponse("INTERNAL_ERROR", "Failed to cancel the share", 500);
    }

    // Best-effort — only the invitees who had actually ACCEPTED are told
    // (a still-pending invite simply vanishes from their own pending list,
    // same silent-on-the-merely-pending-case precedent as
    // link-personal-account-members's own removed-member notification).
    const acceptedInviteeIds = affectedInvites.filter((invite) => invite.status === "accepted").map((invite) => invite.invitee_participant_id);
    if (acceptedInviteeIds.length > 0) {
      const { data: callerProfile } = await admin.from("user_profiles").select("display_name, gender").eq("user_id", callerId).maybeSingle();
      const callerName = (callerProfile?.display_name ?? "").trim() || "מי ששיתף אותך";
      const callerGender = normalizeGender(callerProfile?.gender);
      const cancelVerb = pickGendered(callerGender, "ביטל", "ביטלה", "ביטל/ה");
      const { data: acceptedParticipants } = await admin.from("session_participants").select("user_id").in("id", acceptedInviteeIds);
      for (const participant of acceptedParticipants ?? []) {
        if (!participant.user_id) continue;
        await notifyUser(
          admin,
          participant.user_id,
          sessionId,
          `${callerName} ${cancelVerb} את השיתוף`,
          `${callerName} ${cancelVerb} את שיתוף הפריט איתך. הוא חוזר להיות באחריות ${pickGendered(callerGender, "שלו", "שלה", "שלו/ה")} בלבד.`,
        );
      }
    }

    return jsonResponse({ status: "cancelled", share_request_status: "resolved" }, 200);
  }

  // The invitee's own self-withdraw ALSO needs per-dish scoping now
  // (2026-12-07, explicit follow-up user request: the shared-items section
  // regroups by orderer and offers a cancel per dish row, not per request —
  // see AccountScreen.tsx's own sharedOrdererGroups comment) — cancelling
  // just one dish out of a still-bundled multi-dish share must split it
  // first, the same way the orderer's own remove_invitees/add_invitees
  // already do, so the invitee's acceptance on any OTHER dish bundled
  // alongside it is untouched. 'accept'/'decline' never need this: they
  // only ever act on a still-PENDING request, before any per-dish
  // divergence is even possible (the initial propose/respond round is
  // still all-or-nothing for the whole batch, unchanged).
  let effectiveRequestId = shareRequestId;
  if (action === "cancel") {
    const scopeItemIds = body?.order_item_ids;
    if (!Array.isArray(scopeItemIds) || scopeItemIds.length === 0 || !scopeItemIds.every((id) => typeof id === "string" && id !== "")) {
      return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: order_item_ids", 400);
    }
    const scoped = await resolveScopedRequest(admin, request, scopeItemIds as string[]);
    if ("errorResponse" in scoped) return scoped.errorResponse;
    effectiveRequestId = scoped.requestId;
  }

  const { data: invite, error: inviteError } = await admin
    .from("item_share_invites")
    .select("id, status")
    .eq("share_request_id", effectiveRequestId)
    .eq("invitee_participant_id", caller.id)
    .maybeSingle();
  if (inviteError) {
    console.error("respond-to-item-share: invite lookup failed", inviteError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up the share request", 500);
  }
  if (!invite) {
    return errorResponse("NO_PENDING_INVITE", "You have no invite for this share request", 404);
  }

  if (action === "cancel") {
    // Self-withdraw after having already accepted — "לבטל את השיתוף ולחזור
    // לחשבון המקורי" (2026-12-06, explicit user request). A still-pending
    // invite has nothing active to withdraw from (decline instead); an
    // already-declined one is already withdrawn.
    if (invite.status !== "accepted") {
      return errorResponse("NOTHING_TO_CANCEL", "You have no active share to cancel", 409);
    }
  } else if (invite.status !== "pending") {
    return errorResponse("ALREADY_RESPONDED", "You have already responded to this share request", 409);
  }

  // 'cancel' and 'decline' both land the invite in the same terminal
  // 'declined' state — the divisor recompute (calculate_participant_amount_due,
  // Phase 2) only ever counts 'accepted' invites, so withdrawing an
  // acceptance has exactly the same effect on everyone else's share as
  // never having accepted at all.
  const newStatus = action === "accept" ? "accepted" : "declined";
  const { error: updateError } = await admin
    .from("item_share_invites")
    .update({ status: newStatus, responded_at: new Date().toISOString() })
    .eq("id", invite.id);
  if (updateError) {
    console.error("respond-to-item-share: invite update failed", updateError);
    return errorResponse("INTERNAL_ERROR", "Failed to record your response", 500);
  }

  // If no pending invite remains on this request, it's fully resolved —
  // the divisor (1 + count of accepted invites) is now final, and
  // calculate_participant_amount_due (Phase 2) starts honoring it. A
  // 'cancel' never changes this flag itself (the request was already
  // resolved — only an accepted invite can be cancelled, and reaching
  // 'accepted' already required every invite to have responded), but the
  // check is cheap and keeps this logic in one place regardless of action.
  const { data: remainingPending, error: remainingError } = await admin
    .from("item_share_invites")
    .select("id")
    .eq("share_request_id", effectiveRequestId)
    .eq("status", "pending")
    .limit(1);
  if (remainingError) {
    console.error("respond-to-item-share: remaining-pending lookup failed", remainingError);
    return errorResponse("INTERNAL_ERROR", "Failed to finalize the share request", 500);
  }
  let shareRequestStatus: "pending" | "resolved" = "pending";
  if (!remainingPending || remainingPending.length === 0) {
    const { error: resolveError } = await admin.from("item_share_requests").update({ status: "resolved" }).eq("id", effectiveRequestId);
    if (resolveError) {
      console.error("respond-to-item-share: request resolve failed", resolveError);
      return errorResponse("INTERNAL_ERROR", "Failed to finalize the share request", 500);
    }
    shareRequestStatus = "resolved";
  }

  // Real bug found live (2026-12-13, explicit user report) — the reverse
  // order of the exact same scenario void_item_shares_contained_in_group was
  // built for (that one covers a merge/link happening AFTER a share already
  // resolved): an accept can be what makes a request's own containment
  // complete when the group already existed first. Accept-only (a
  // decline/cancel never adds anyone to the accepted set, so it can never
  // newly satisfy the containment check) and only once this request is
  // itself fully resolved (a still-pending sibling invite means the
  // accepted set isn't final yet).
  if (action === "accept" && shareRequestStatus === "resolved") {
    const { error: voidError } = await admin.rpc("void_item_shares_contained_in_group", {
      p_session_id: sessionId,
      p_any_group_participant_id: request.orderer_participant_id,
    });
    if (voidError) {
      console.error("respond-to-item-share: void-contained-shares failed", voidError);
    }
  }

  // Best-effort — the response itself already succeeded above; a failure to
  // notify the orderer is logged, not surfaced. Decline/cancel only
  // (2026-12-06, explicit user request — accept dropped): an accept is
  // already visible live, on the orderer's OWN icon (green + an accepted-
  // count badge, see AccountScreen.tsx's shareIconState render) the moment
  // realtime delivers this same invite update, so a separate notification
  // about it was pure duplication. A decline/cancel has no such live
  // visual cue of its own — the icon just silently never turns green for
  // that person — so those two still get a real notification.
  if (action !== "accept") {
    const { data: ordererParticipant } = await admin.from("session_participants").select("user_id").eq("id", request.orderer_participant_id).maybeSingle();
    if (ordererParticipant?.user_id) {
      const { data: callerProfile } = await admin.from("user_profiles").select("display_name, gender").eq("user_id", callerId).maybeSingle();
      const callerName = (callerProfile?.display_name ?? "").trim() || "החבר שהזמנת לשתף";
      const callerGender = normalizeGender(callerProfile?.gender);
      const title =
        action === "cancel"
          ? `${callerName} ${pickGendered(callerGender, "ביטל", "ביטלה", "ביטל/ה")} את השיתוף`
          : `${callerName} ${pickGendered(callerGender, "סירב", "סירבה", "סירב/ה")} לשתף`;
      const bodyText =
        action === "cancel"
          ? `${callerName} ${pickGendered(callerGender, "בחר", "בחרה", "בחר/ה")} לבטל את השתתפות${pickGendered(callerGender, "ו", "ה", "ו/ה")} בפריט ששיתפת. הסכום שלך יתעדכן בהתאם.`
          : `${callerName} ${pickGendered(callerGender, "בחר", "בחרה", "בחר/ה")} שלא להשתתף בפריט ששיתפת. ההזמנה נשארת באחריותך בלבד.`;
      await notifyUser(admin, ordererParticipant.user_id, sessionId, title, bodyText);
    }
  }

  return jsonResponse({ status: newStatus, share_request_status: shareRequestStatus }, 200);
});
