// POST /functions/v1/propose-item-share
//
// Real feature (2026-12-03, explicit user request): "שיתוף פריט בהזמנה" —
// the orderer of one or more order_items (a shared appetizer, a bottle for
// the table) proposes splitting their cost evenly with other table members,
// ACROSS independent payment transactions — not the existing
// billed_to_participant_id "combine our whole bill into one" feature, and
// not limited to diners already combined that way. Each invitee keeps
// paying separately; only consenting to this one request moves their own
// fractional obligation for these specific items.
//
// Consent, same shape as link-personal-account-members/
// respond-to-personal-account-link: this function only ever creates a
// REQUEST (every invite starts 'pending') — nothing affects anyone's real
// amount due until respond-to-item-share records an 'accepted'/'declined'
// response for every invitee AND calculate_participant_amount_due (Phase 2)
// starts reading resolved requests. All invitees here are asked together in
// one batch and respond all-or-nothing per invitee for the whole batch — no
// per-item cherry-picking within a single request.
//
// Auth: the calling participant themselves, self-service shape (same as
// leave-session/link-personal-account-members) — only the diner who
// actually owns the order_items (via orders.participant_id) can propose
// sharing them.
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

// Same helpers as link-personal-account-members/respond-to-personal-account-link —
// addresses the CALLER (the orderer proposing the share) by their real
// gender when set, same slash-notation fallback otherwise.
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

  // Same opportunistic sweep as link-personal-account-members — called
  // before this function's own reads so an already-expired item share
  // elsewhere never wrongly counts toward the ITEM_ALREADY_SHARED check
  // below.
  await admin.rpc("expire_stale_item_share_requests");

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse("MISSING_REQUIRED_FIELD", "Request body must be valid JSON", 400);
  }
  const body = rawBody as Record<string, unknown>;
  const sessionId = body?.session_id;
  const orderItemIds = body?.order_item_ids;
  const inviteeParticipantIds = body?.invitee_participant_ids;
  if (typeof sessionId !== "string" || sessionId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: session_id", 400);
  }
  if (!Array.isArray(orderItemIds) || orderItemIds.length === 0 || !orderItemIds.every((id) => typeof id === "string")) {
    return errorResponse("MISSING_REQUIRED_FIELD", "order_item_ids must be a non-empty array of strings", 400);
  }
  if (!Array.isArray(inviteeParticipantIds) || inviteeParticipantIds.length === 0 || !inviteeParticipantIds.every((id) => typeof id === "string")) {
    return errorResponse("MISSING_REQUIRED_FIELD", "invitee_participant_ids must be a non-empty array of strings", 400);
  }

  const dedupedOrderItemIds = Array.from(new Set(orderItemIds as string[]));
  const dedupedInviteeIds = Array.from(new Set(inviteeParticipantIds as string[]));

  // Caller must be a real, still-active participant of this exact session —
  // same shape as leave-session/link-personal-account-members's own check.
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

  if (dedupedInviteeIds.includes(caller.id)) {
    return errorResponse("CANNOT_SHARE_WITH_SELF", "You cannot invite yourself to share your own item", 422);
  }

  // The caller must actually OWN every order_item being shared (via
  // orders.participant_id), it must belong to this exact session, and it
  // must not be cancelled — same ownership-check shape as
  // link-personal-account-members validating its own targets.
  const { data: orderItemRows, error: orderItemsError } = await admin
    .from("order_items")
    .select("id, status, orders!inner(participant_id, session_id)")
    .in("id", dedupedOrderItemIds);
  if (orderItemsError) {
    console.error("propose-item-share: order_items lookup failed", orderItemsError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up the selected items", 500);
  }
  if (!orderItemRows || orderItemRows.length !== dedupedOrderItemIds.length) {
    return errorResponse("NOT_FOUND", "One or more selected items were not found", 404);
  }
  const notOwnedByCaller = orderItemRows.find((row) => (row as any).orders?.participant_id !== caller.id || (row as any).orders?.session_id !== sessionId);
  if (notOwnedByCaller) {
    return errorResponse("FORBIDDEN", "You can only share items you ordered yourself", 403);
  }
  const cancelledItem = orderItemRows.find((row) => row.status === "cancelled");
  if (cancelledItem) {
    return errorResponse("ITEM_CANCELLED", "One or more selected items have been cancelled", 409);
  }

  // Invitees must be real, still-active participants of this exact session.
  const { data: inviteeRows, error: inviteesError } = await admin
    .from("session_participants")
    .select("id, session_id, left_at, user_id")
    .in("id", dedupedInviteeIds);
  if (inviteesError) {
    console.error("propose-item-share: invitee lookup failed", inviteesError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up the selected table members", 500);
  }
  if (!inviteeRows || inviteeRows.length !== dedupedInviteeIds.length) {
    return errorResponse("NOT_FOUND", "One or more selected table members were not found", 404);
  }
  if (inviteeRows.some((row) => row.session_id !== sessionId)) {
    return errorResponse("FORBIDDEN", "One or more selected table members are not part of this session", 403);
  }
  if (inviteeRows.some((row) => row.left_at !== null)) {
    return errorResponse("PARTICIPANT_ALREADY_LEFT", "One or more selected table members have already paid and left", 409);
  }

  // Real gap this guards against: an item already mid-way through being
  // shared (a still-pending request) or already shared-and-accepted by at
  // least one invitee (a resolved request with ≥1 acceptance) can't be
  // proposed again — the whole batch is rejected, not partially applied,
  // so the orderer always gets one clear error to resolve rather than a
  // silently-partial share. An item whose only prior request(s) resolved
  // with every invitee declining is NOT locked — it reverted to fully the
  // orderer's own, so it's free to re-propose.
  const { data: existingLinks, error: existingLinksError } = await admin
    .from("item_share_request_items")
    .select("order_item_id, item_share_requests!inner(status, item_share_invites(status))")
    .in("order_item_id", dedupedOrderItemIds);
  if (existingLinksError) {
    console.error("propose-item-share: existing-share lookup failed", existingLinksError);
    return errorResponse("INTERNAL_ERROR", "Failed to check whether these items are already shared", 500);
  }
  const alreadyShared = (existingLinks ?? []).some((row) => {
    const request = (row as any).item_share_requests;
    if (!request) return false;
    if (request.status === "pending") return true;
    const invites = (request.item_share_invites ?? []) as { status: string }[];
    return request.status === "resolved" && invites.some((invite) => invite.status === "accepted");
  });
  if (alreadyShared) {
    return errorResponse("ITEM_ALREADY_SHARED", "One or more selected items are already shared", 409);
  }

  // Captured once and written explicitly to BOTH rows below (2026-12-15,
  // real bug found live: the 60-second countdown shown to the orderer
  // reads item_share_requests.created_at, while the one shown to each
  // invitee reads item_share_invites.requested_at — two separate columns
  // that, left to their own `default now()`, each get a DIFFERENT now()
  // from two sequential INSERT statements, so the two sides were never
  // actually counting down from the same instant). Same "one timestamp,
  // written explicitly" shape link-personal-account-members already uses
  // for pending_billing_request_at — that feature has no desync here only
  // because both sides read the one column of the one row it updates.
  const requestedAt = new Date().toISOString();

  const { data: newRequest, error: requestError } = await admin
    .from("item_share_requests")
    .insert({ session_id: sessionId, orderer_participant_id: caller.id, status: "pending", created_at: requestedAt })
    .select("id")
    .single();
  if (requestError || !newRequest) {
    console.error("propose-item-share: request insert failed", requestError);
    return errorResponse("INTERNAL_ERROR", "Failed to create the share request", 500);
  }

  const { error: itemsInsertError } = await admin
    .from("item_share_request_items")
    .insert(dedupedOrderItemIds.map((orderItemId) => ({ share_request_id: newRequest.id, order_item_id: orderItemId })));
  if (itemsInsertError) {
    console.error("propose-item-share: request items insert failed", itemsInsertError);
    return errorResponse("INTERNAL_ERROR", "Failed to attach the selected items to the share request", 500);
  }

  const { error: invitesInsertError } = await admin
    .from("item_share_invites")
    .insert(dedupedInviteeIds.map((participantId) => ({ share_request_id: newRequest.id, invitee_participant_id: participantId, status: "pending", requested_at: requestedAt })));
  if (invitesInsertError) {
    console.error("propose-item-share: invites insert failed", invitesInsertError);
    return errorResponse("INTERNAL_ERROR", "Failed to invite the selected table members", 500);
  }

  // Best-effort — the share request itself already succeeded above; a
  // failure to notify is logged, not surfaced (same "don't fail an
  // already-successful action over its own notification" rule every
  // function in this family follows). The real approve/decline UI is the
  // live global modal (GlobalItemShareListener, driven by realtime on these
  // same tables) — this notification is only the mail-icon fallback for a
  // diner who wasn't actively looking at the app when the request landed.
  const { data: callerProfile } = await admin.from("user_profiles").select("display_name, gender").eq("user_id", callerId).maybeSingle();
  const callerName = (callerProfile?.display_name ?? "").trim() || "חבר לשולחן";
  const callerGender = normalizeGender(callerProfile?.gender);
  const askVerb = pickGendered(callerGender, "מבקש", "מבקשת", "מבקש/ת");
  const inviteeUserIds = (inviteeRows ?? []).map((row) => row.user_id).filter((id): id is string => Boolean(id));
  if (inviteeUserIds.length > 0) {
    const notifyRows = inviteeUserIds.map((userId) => ({
      user_id: userId,
      type: "item_share_requested",
      title: `${callerName} ${askVerb} לשתף פריט`,
      body: `${callerName} ${askVerb} לחלק איתך שווה בשווה פריט מההזמנה. לאשר או לסרב?`,
      session_id: sessionId,
    }));
    const { error: notifyError } = await admin.from("notifications").insert(notifyRows);
    if (notifyError) {
      console.error("propose-item-share: notification insert failed", notifyError);
    }
  }

  return jsonResponse({ share_request_id: newRequest.id, order_item_ids: dedupedOrderItemIds, invitee_participant_ids: dedupedInviteeIds }, 200);
});
