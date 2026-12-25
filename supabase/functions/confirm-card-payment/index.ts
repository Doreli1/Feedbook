// POST /functions/v1/confirm-card-payment
// 2026-11-09, real feature — closes a real gap found live: the mobile app's
// bill-summary "בצעו תשלום" button, with "כרטיס אשראי" selected, used to
// call ONLY close-session (just flips table_sessions.status) — it never
// wrote any real payment/payment_participant_shares row, the same way the
// cash path's confirm-cash-payment does. That's why a diner who "paid" by
// card never saw their account's own status become "שולם" on the Web
// Admin side: useAccounts.ts's bottom-up computation (correctly) only
// calls an account genuinely settled once every real participant's own
// paymentStatus is 'paid' — a closed table_sessions row with zero real
// payment records behind it proves nothing (this exact "closed session ≠
// actually paid" shape of bug was already found and fixed twice this same
// week for the bar's general account and for ordinary tables — see
// project_general_bar_account_closed_by_schedule_bug memory).
//
// Auth: any signed-in registered session participant (same as call-waiter/
// leave-session) — unlike confirm-cash-payment, this is genuinely
// self-service: a real card charge completes instantly, with no waiter
// needing to physically confirm anything, so there's no staff-only gate
// here. Settles the caller's own personal share directly, and ALSO closes
// the general account (2026-11-09, explicit user correction/addition) once
// a real check confirms every OTHER real sub-account on the session is
// also genuinely settled (a paid share, or genuinely nothing ordered) —
// see that check's own comment below. Never applies to the bar, whose
// shared account is governed purely by its own operating hours
// (bar_close_if_inactive), not by individual diners paying.
//
// Combined personal-account billing (2026-11-15, real feature — see
// 20261115090000_personal_account_members.sql): a diner can add other real
// table-mates to their own personal account (link-personal-account-members).
// How much of the group this function actually settles depends on the real
// account_split_mode on the group ANCHOR's own row (never a client-supplied
// value — see splitMode's own comment below):
//   - 'even' (the default): each member, caller included, owes an equal
//     slice of the combined POOLABLE subtotal (never anything already
//     locked into a specific item-share) plus their own locked amount —
//     see combinedPoolable/perSharePoolable's own comments. Real bug found
//     live 2026-12-20 (account #306126): this used to settle the WHOLE
//     group in one call the moment ANY member tapped pay, silently marking
//     every other member paid too even though they'd chosen a different
//     payment method and never tapped anything themselves. Fixed: this
//     function now settles ONLY the caller's own share in 'even' mode —
//     see settleTargetMembers/settleTargetIds below — while still computing
//     every member's fair share from the whole group, so each member can
//     independently pay their own slice whenever they tap their own pay
//     button, by whichever method they choose.
//   - 'full': the caller's own share covers the ENTIRE combined subtotal
//     (+ tip); every other member's share records their own real order
//     value for transparency but amount_paid stays 0 — they were treated,
//     not separately charged. UNCHANGED by the 2026-12-20 fix above — this
//     really is one payment settling the whole group, by explicit design
//     (the owner chose to cover everyone), and only the owner can ever
//     trigger it (see the FULL_MODE_REQUIRES_OWNER guard below).
// A caller with no group (the common/default case — nobody added) hits
// neither branch meaningfully: allMembers is just [caller], so every sum
// below collapses back to exactly the original single-participant amounts.
//
// STAGE 6 DISCLAIMER (carried over from this function's own original header,
// lost during the 2026-11-15 group-billing rewrite above — see
// confirm-cash-payment/index.ts for the same note, still intact there):
// there is NO real card charge anywhere in this function. receipt_number is
// a random placeholder, not a real clearing reference, and everything below
// — writing payments/payment_participant_shares, marking left_at, closing
// the session — runs unconditionally the moment this function is invoked,
// standing in for "a real charge just succeeded" without ever verifying one
// actually did. When Tranzila (or any real processor) is wired in, that real
// charge-and-confirm step MUST be inserted and MUST succeed before any of
// this function's own DB writes run (or this logic moves into a webhook
// handler Tranzila calls back on success) — everything else here (auth,
// the server-computed subtotal, the combined-group split math, the
// settlement side effects) is payment-rail-agnostic and can stay as-is.
// Skipping that gate would mark an account "שולם" with zero money ever
// actually collected.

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

function generatePlaceholderReceiptNumber(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

// Mirrors bill-summary.tsx's own roundTipAmount exactly (2026-12-09) — a
// percent-based tip is a whole number, standard round-half-up, except an
// exact half-shekel which stays as-is. Kept server-side too now that a
// PERCENT tip is computed per-member here (see tip_percent's own comment
// below), not just client-side for the preview.
function roundTipAmount(raw: number): number {
  const cents = Math.round(raw * 100);
  return cents % 100 === 50 ? cents / 100 : Math.round(raw);
}

interface GroupMember {
  id: string;
  user_id: string;
  sub_account_number: string | null;
  bar_ticket_number: number | null;
  review_verification_code: string | null;
  // Only ever populated (and only ever meaningful) on the group ANCHOR's
  // own row — see splitMode's own comment below. Absent on plain group-
  // member rows fetched without this column.
  account_split_mode?: string | null;
}

// "Split this item with table-mates" Phase 2 (2026-12-08) — replaces the
// old raw order_items reduce with the two-component canonical function
// (20261208090000_item_share_amount_due.sql): poolable (a group's own
// even/full split math may touch this) vs. item_share_locked (fixed,
// individually attributed to this participant no matter what group they're
// in — see that migration's own comment for the full worked-example proof
// of why this split is necessary, not just a refactor).
interface ParticipantAmountComponents {
  poolable: number;
  locked: number;
}

async function computeParticipantAmountComponents(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  participantId: string,
): Promise<ParticipantAmountComponents | null> {
  const { data, error } = await admin.rpc("calculate_participant_amount_components", { p_participant_id: participantId }).maybeSingle();
  if (error || !data) {
    console.error("confirm-card-payment: calculate_participant_amount_components failed", error);
    return null;
  }
  return { poolable: Number(data.poolable_amount), locked: Number(data.item_share_locked_amount) };
}

// Real gap found live (2026-12-23, account #392089, explicit user report):
// the "everyone else settled" loop below used to read a participant's bare
// personal order/item-share total (calculate_participant_amount_due) to
// decide whether they owe anything at all — so a dependent added to
// someone else's combined account under 'even' split mode, who never
// placed an order themselves (a table-mate ordered a dish "for both of
// us"), always read as owing 0 and skipped the real paid-share check
// entirely. The caller's own payment (settling only their own slice under
// 'even' mode — see settleTargetIds's own comment above) then looked like
// "everyone else is settled" and closed the WHOLE table session while the
// dependent's real, nonzero pooled share was still completely unpaid —
// confirmed live: Uri paid his own share, the session closed and the
// table flipped to "awaiting_cleaning", and Dor was left with a real
// 117 ₪ + 6 ₪ tip debt and no way to even reconnect to the table. Fixed:
// mirrors AccountScreen.tsx's own myPayableAmount / leave-session's own
// identical fix exactly — each OTHER participant's real payable amount now
// accounts for whatever combined billing group THEY are in (which may be a
// completely different group than the caller's own), not just their bare
// personal order total.
async function computeRealPayableAmount(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  sessionId: string,
  participantId: string,
): Promise<number | null> {
  const { data: row, error: rowError } = await admin
    .from("session_participants")
    .select("id, billed_to_participant_id, account_split_mode")
    .eq("id", participantId)
    .maybeSingle();
  if (rowError || !row) {
    console.error("confirm-card-payment: computeRealPayableAmount participant lookup failed", rowError);
    return null;
  }
  const ownComponents = await computeParticipantAmountComponents(admin, participantId);
  if (ownComponents === null) return null;

  const groupAnchorId = row.billed_to_participant_id ?? row.id;
  const { data: groupMembers, error: groupMembersError } = await admin
    .from("session_participants")
    .select("id")
    .eq("session_id", sessionId)
    .eq("billed_to_participant_id", groupAnchorId);
  if (groupMembersError) {
    console.error("confirm-card-payment: computeRealPayableAmount group lookup failed", groupMembersError);
    return null;
  }
  const hasBillingGroup = (groupMembers?.length ?? 0) > 0;
  if (!hasBillingGroup) {
    return ownComponents.poolable + ownComponents.locked;
  }

  const isDependent = row.billed_to_participant_id !== null;
  let anchorSplitMode: string | null = row.account_split_mode ?? null;
  if (isDependent) {
    const { data: anchorRow, error: anchorError } = await admin
      .from("session_participants")
      .select("account_split_mode")
      .eq("id", groupAnchorId)
      .maybeSingle();
    if (anchorError || !anchorRow) {
      console.error("confirm-card-payment: computeRealPayableAmount anchor lookup failed", anchorError);
      return null;
    }
    anchorSplitMode = anchorRow.account_split_mode ?? null;
  }
  const effectiveSplitMode: "even" | "full" = anchorSplitMode === "full" ? "full" : "even";
  // Owner explicitly covers this dependent's whole share under 'full' mode
  // (same as bill-summary.tsx's own ownerCoversInFull) — they genuinely owe
  // nothing themselves, regardless of the group's combined total.
  if (isDependent && effectiveSplitMode === "full") return 0;

  // groupAnchorId must be added explicitly: when participantId is a
  // dependent, the anchor's own row has billed_to_participant_id = null, so
  // it never matches the groupMembers query above (which only ever returns
  // the anchor's dependents) — omitting it here silently dropped the
  // anchor's own order total from combinedPoolable/combinedLocked whenever
  // this function was asked about a dependent rather than the owner,
  // recreating this exact bug one level down (e.g. the everyoneElseSettled
  // loop below calling this for a dependent "other" participant would
  // still read their share as 0). A Set dedups the owner case, where
  // groupAnchorId === participantId already.
  const memberIds = Array.from(
    new Set([groupAnchorId, participantId, ...(groupMembers ?? []).map((m: { id: string }) => m.id)]),
  );
  const componentsById = new Map<string, ParticipantAmountComponents>([[participantId, ownComponents]]);
  for (const id of memberIds) {
    if (componentsById.has(id)) continue;
    const components = await computeParticipantAmountComponents(admin, id);
    if (components === null) return null;
    componentsById.set(id, components);
  }
  const combinedPoolable = memberIds.reduce((sum, id) => sum + (componentsById.get(id)?.poolable ?? 0), 0);
  if (effectiveSplitMode === "full") {
    // Caller is the owner — their real payable amount is the whole
    // combined bill, every member's orders included.
    const combinedLocked = memberIds.reduce((sum, id) => sum + (componentsById.get(id)?.locked ?? 0), 0);
    return combinedPoolable + combinedLocked;
  }
  // 'even' — this participant's fair share of the pooled subtotal, plus
  // their own locked amount, same formula as AccountScreen.tsx's own
  // myShareOfCombined and this function's own perSharePoolable above.
  return combinedPoolable / memberIds.length + ownComponents.locked;
}

// Table-wide cash-tip sweep (2026-12-20, real feature — see
// 20261220150000_cash_tip_sweep.sql's own comment for the full story).
// Called once, right after a table session's own "everyone else settled"
// check above just closed it — the only moment "the whole physical table is
// done" is well-defined. Sweeps up every still-unverified cash tip that
// rode along with a CARD payment on this session (tipGivenInCash, this
// function's own amountDue/shareRows above) into ONE consolidated waiter
// call, never a per-diner one — the existing "diner pays the whole bill in
// cash" flow (call-waiter -> confirm-cash-payment) is untouched and its own
// cash tips (payments.payment_method = 'cash') are deliberately excluded
// here, since those are already verified via cash_payment_declarations.
// Shared verbatim (same query, same shape) with confirm-cash-payment/
// index.ts's own identically-named function — this codebase has no shared
// Edge Function module convention to hang a single copy off of, same as
// every other helper duplicated between these two files already.
async function createCashTipSweepCallIfNeeded(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  sessionId: string,
  tableId: string,
  callerName: string,
): Promise<void> {
  const { data: unverifiedCashTipShares } = await admin
    .from("payment_participant_shares")
    .select("tip_amount, payment_id, payments!inner(session_id, payment_method)")
    .eq("payments.session_id", sessionId)
    .eq("payments.payment_method", "credit_card")
    .eq("tip_payment_method", "cash");
  const { data: existingSweepCalls } = await admin
    .from("waiter_calls")
    .select("cash_tip_sweep_payment_ids")
    .eq("session_id", sessionId)
    .eq("call_type", "cash_tip_sweep");
  const alreadySweptIds = new Set(
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    (existingSweepCalls ?? []).flatMap((c: any) => c.cash_tip_sweep_payment_ids ?? []),
  );
  const sweepPaymentIds = Array.from(new Set((unverifiedCashTipShares ?? []).map((s: { payment_id: string }) => s.payment_id))).filter(
    (id) => !alreadySweptIds.has(id),
  );
  const sweepAmount = (unverifiedCashTipShares ?? [])
    .filter((s: { payment_id: string }) => sweepPaymentIds.includes(s.payment_id))
    .reduce((sum: number, s: { tip_amount: number }) => sum + Number(s.tip_amount), 0);
  if (sweepPaymentIds.length === 0 || sweepAmount <= 0) return;
  const { error: sweepCallError } = await admin.from("waiter_calls").insert({
    session_id: sessionId,
    table_id: tableId,
    call_type: "cash_tip_sweep",
    reason: "טיפים במזומן שהצטברו לאיסוף",
    cash_tip_sweep_amount: sweepAmount,
    cash_tip_sweep_payment_ids: sweepPaymentIds,
  });
  if (sweepCallError) {
    console.error(`${callerName}: failed to create cash-tip-sweep call`, sweepCallError);
  }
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

  // Real gap found live (2026-12-14/15, follow-up to
  // 20261214130000_item_share_pending_invite_blocks_payment.sql): that
  // migration made has_unresolved_item_share block on a merely-PENDING
  // invite, not only an accepted one — but expire_stale_item_share_requests
  // (the function that actually turns a >1-minute-old pending invite into
  // 'declined') only ever runs as an opportunistic sweep inside
  // propose-item-share/respond-to-item-share. Neither payment function
  // called it, so a forgotten invite nobody ever responds to — and nobody
  // else happens to trigger that sweep for — would block this group's
  // payment INDEFINITELY, not just for the one minute the name implies.
  // Same sweep call as those two functions' own top-of-handler pattern.
  await admin.rpc("expire_stale_item_share_requests");

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse("MISSING_REQUIRED_FIELD", "Request body must be valid JSON", 400);
  }
  const body = rawBody as Record<string, unknown>;
  const sessionId = body?.session_id;
  if (typeof sessionId !== "string" || sessionId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: session_id", 400);
  }
  // Diner-chosen tip (2026-11-09) — same honest limitation as
  // confirm-cash-payment: there is no other server-side source for this,
  // it's a live UI choice with no persisted record of its own yet, so it's
  // trusted here the same way a real card-payment-provider's own "tip"
  // step would be, but validated as a real, non-negative number.
  // Real correction (2026-12-09, explicit user request, live report): a
  // PERCENT-chip tip now sends the chosen PERCENTAGE itself (tip_percent),
  // not a single pre-computed ₪ figure for the whole group — so each
  // member's own tip can be computed from THEIR OWN real pre-tip amount
  // (poolable share + their own locked item-share amount), mirroring
  // bill-summary.tsx's own identical correction. A flat equal per-head
  // split of one combined figure silently equalized Uri's and Shimon's tip
  // even though Uri's own real bill was genuinely bigger (his own locked
  // share with Dor, outside this billing group) — see tipByParticipantId's
  // own comment below for the actual per-member computation. tip_amount
  // (a single flat ₪ figure) is still accepted and still means exactly
  // what it always did, for a CUSTOM typed amount only — there's no
  // percentage to scale per member by for that case, so it stays a group-
  // level figure split evenly, unchanged.
  const rawTipPercent = body?.tip_percent;
  const tipPercent =
    typeof rawTipPercent === "number" && Number.isFinite(rawTipPercent) && rawTipPercent >= 0 && rawTipPercent <= 100 ? rawTipPercent : null;
  const rawTip = body?.tip_amount;
  const flatTipAmount = typeof rawTip === "number" && Number.isFinite(rawTip) && rawTip >= 0 ? rawTip : 0;
  // Real feature (2026-12-02, explicit user request) — the diner can declare
  // the tip will be handed over separately in cash at the table instead of
  // riding along with this card charge (20261202120000_tip_payment_method.sql
  // has the full reasoning, including why this can only ever be a
  // self-declared signal, never an enforced one). Only meaningful while
  // there's an actual tip to deliver one way or the other.
  const tipGivenInCash = body?.tip_given_in_cash === true && (tipPercent !== null ? tipPercent > 0 : flatTipAmount > 0);

  // Caller must be a real participant of this session — same pattern as
  // call-waiter's own check. This IS the "cash_payment_participant_id would
  // need validating" concern confirm-cash-payment's own comment raises,
  // except here there's nothing to validate against another party's claim:
  // the caller can only ever settle their own row (and, now, whoever is
  // genuinely billed to it — never an arbitrary id the client could pass).
  const { data: participant, error: participantError } = await admin
    .from("session_participants")
    .select("id, session_id, user_id, sub_account_number, bar_ticket_number, review_verification_code, billed_to_participant_id, account_split_mode")
    .eq("session_id", sessionId)
    .eq("user_id", callerId)
    .maybeSingle();
  if (participantError || !participant) {
    return errorResponse("FORBIDDEN", "Caller is not a participant of this session", 403);
  }

  // Real bug found live (2026-11-25): a dependent (billed_to_participant_id
  // set — added to someone else's personal account) calling this function
  // directly used to resolve an EMPTY group below (nobody is ever billed TO
  // a dependent), silently settling only their own order instead of the
  // real combined account — exactly backwards from the point of
  // AccountScreen.tsx now letting a dependent reach bill-summary.tsx at all
  // once the owner's own account_split_mode is 'even' (see that screen's
  // own comment): either side completing the ONE combined transaction must
  // produce the same result. The group anchor is always the account OWNER —
  // the caller's own billed_to_participant_id when they're a dependent, or
  // just themselves otherwise — never the literal caller when the two
  // differ.
  const groupAnchorId = participant.billed_to_participant_id ?? participant.id;

  const { data: session, error: sessionError } = await admin
    .from("table_sessions")
    .select("restaurant_id, table_id, tables(table_type)")
    .eq("id", sessionId)
    .maybeSingle();
  if (sessionError || !session) {
    return errorResponse("NOT_FOUND", "Session not found", 404);
  }
  const isBarSession = (session.tables as unknown as { table_type: string | null } | null)?.table_type === "bar";

  // Combined personal-account members (2026-11-15) — anyone billed to the
  // group ANCHOR (not necessarily the literal caller, see groupAnchorId's
  // own comment above) via link-personal-account-members. Empty for the
  // common/default case of a solo payer, in which case allMembers below is
  // just [participant] and every branch that follows behaves exactly as it
  // always did before this feature existed.
  const { data: groupMembers, error: groupMembersError } = await admin
    .from("session_participants")
    .select("id, user_id, sub_account_number, bar_ticket_number, review_verification_code")
    .eq("session_id", sessionId)
    .eq("billed_to_participant_id", groupAnchorId);
  if (groupMembersError) {
    console.error("confirm-card-payment: group members lookup failed", groupMembersError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up the combined account's members", 500);
  }
  // When the caller IS a dependent, groupMembers (everyone billed to the
  // anchor) already includes the caller's own row — only the anchor itself
  // needs fetching separately to avoid double-counting it.
  let anchorParticipant: GroupMember = participant;
  if (participant.billed_to_participant_id) {
    const { data: anchorRow, error: anchorError } = await admin
      .from("session_participants")
      .select("id, user_id, sub_account_number, bar_ticket_number, review_verification_code, account_split_mode")
      .eq("id", groupAnchorId)
      .maybeSingle();
    if (anchorError || !anchorRow) {
      console.error("confirm-card-payment: anchor lookup failed", anchorError);
      return errorResponse("INTERNAL_ERROR", "Failed to look up the account owner", 500);
    }
    anchorParticipant = anchorRow;
  }
  const allMembers: GroupMember[] = participant.billed_to_participant_id ? [anchorParticipant, ...(groupMembers ?? [])] : [participant, ...(groupMembers ?? [])];
  const allMemberIds = allMembers.map((m) => m.id);

  // Real bug found live 2026-12-20 (account #306126) — this used to trust
  // the client's own body.split_mode outright, the one place in this whole
  // feature that didn't read the authoritative session_participants.
  // account_split_mode column the way confirm-cash-payment's own identical
  // group logic already correctly does. Always the group ANCHOR's own
  // column (set only by them, via set_account_split_mode) — never the
  // literal caller's own row when the two differ, same as groupAnchorId
  // itself just above.
  const splitMode: "even" | "full" = anchorParticipant.account_split_mode === "full" ? "full" : "even";

  // Defense in depth (2026-12-20) — the client already hides the pay button
  // entirely for a dependent under 'full' mode (bill-summary.tsx's own
  // ownerCoversInFull), but this money path shouldn't rely on that alone: a
  // direct call from a non-owner while 'full' mode is active would
  // otherwise be treated as "the one who covers everyone," crediting THEM
  // with the full combined amount_paid instead of the real owner.
  if (splitMode === "full" && participant.id !== groupAnchorId) {
    return errorResponse("FULL_MODE_REQUIRES_OWNER", "Only the account owner can pay while full mode is active", 403);
  }

  // Who this call actually settles (2026-12-20 fix for the bug above) —
  // 'full' still settles the WHOLE group in one go, exactly as before (the
  // owner explicitly covers everyone). 'even' now settles ONLY the caller's
  // own row: allMembers/combinedPoolable/perSharePoolable/tipByParticipantId
  // etc. below are still computed across the WHOLE group (every member's
  // fair share depends on the group's combined total), but the actual
  // money/status side effects (payment row, shares, left_at, the
  // already-paid guard, the session-close check, notifications) apply only
  // to settleTargetMembers — never to a fellow member who hasn't tapped
  // pay themselves.
  const settleTargetMembers: GroupMember[] = splitMode === "full" ? allMembers : [participant];
  const settleTargetIds = settleTargetMembers.map((m) => m.id);

  // "Split this item with table-mates" Phase 2 (2026-12-08) — a split can
  // never lock in while it's still changeable: block payment for the WHOLE
  // group if any member has a pending item-share (as orderer, or as an
  // accepted invitee on a request someone else hasn't answered yet —
  // calculate_participant_amount_components already bills such a share in
  // full until it resolves, so this guard is what keeps that provisional
  // number from ever actually being charged). Checked against allMemberIds,
  // same shape as the existing-paid check right below.
  //
  // Bundled in the same migration (2026-12-08, found while building the
  // guard above): the EXISTING personal-account-link pending-request block
  // (bill-summary.tsx's own ownerPendingRequests) was enforced ONLY
  // client-side — a direct API call could already pay through a pending
  // add-member request today, a real pre-existing gap unrelated to
  // item-sharing, closed here since it's the identical kind of guard on the
  // identical call site.
  const { data: hasUnresolvedItemShare, error: itemShareGuardError } = await admin.rpc("has_unresolved_item_share", { p_participant_ids: allMemberIds });
  if (itemShareGuardError) {
    console.error("confirm-card-payment: has_unresolved_item_share failed", itemShareGuardError);
    return errorResponse("INTERNAL_ERROR", "Failed to check for a pending item share", 500);
  }
  if (hasUnresolvedItemShare) {
    return errorResponse("ITEM_SHARE_PENDING", "A shared item in this account is still awaiting a response", 409);
  }
  const { data: hasUnresolvedBillingRequest, error: billingGuardError } = await admin.rpc("has_unresolved_billing_request", { p_participant_ids: allMemberIds });
  if (billingGuardError) {
    console.error("confirm-card-payment: has_unresolved_billing_request failed", billingGuardError);
    return errorResponse("INTERNAL_ERROR", "Failed to check for a pending billing request", 500);
  }
  if (hasUnresolvedBillingRequest) {
    return errorResponse("BILLING_REQUEST_PENDING", "A pending request to add a member to this account is still awaiting a response", 409);
  }

  // Real duplicate-payment bug found live (2026-11-09): nothing here ever
  // checked whether this participant had already paid before writing a
  // brand-new payments/payment_participant_shares row — a second
  // "בצעו תשלום" tap (the bill-summary success modal's own "clear session
  // and leave" step depends on the diner actually dismissing it; if they
  // don't, or the screen reloads first, they stay on a now-already-paid
  // account with nothing stopping them from paying again) silently wrote a
  // full SECOND payment, double-counting totalTip/totalCredit on the Web
  // Admin side (confirmed live: a real diner showed a 32 ₪ tip for one real
  // 16 ₪ tip). The client treats this exact error code as a soft success
  // (see bill-summary.tsx's own comment) so a diner who re-taps pay after
  // already paying still gets the normal "you're done" flow, not a dead
  // end. Widened (2026-11-15) to the whole combined group under 'full' mode
  // (any member already paid blocks the entire call, since one payment
  // settles everyone there). Rescoped (2026-12-20) to settleTargetIds, not
  // the whole group, under 'even' mode — otherwise one member's own real,
  // independent payment would wrongly block a fellow group member's own
  // later, separate payment.
  const { data: existingPaidShares, error: existingPaidError } = await admin
    .from("payment_participant_shares")
    .select("id")
    .in("participant_id", settleTargetIds)
    .eq("status", "paid")
    .limit(1);
  if (existingPaidError) {
    console.error("confirm-card-payment: existing-paid lookup failed", existingPaidError);
    return errorResponse("INTERNAL_ERROR", "Failed to check for an existing payment", 500);
  }
  if (existingPaidShares && existingPaidShares.length > 0) {
    return errorResponse("ALREADY_PAID", "This account has already been paid", 409);
  }

  const componentsByParticipantId = new Map<string, ParticipantAmountComponents>();
  for (const member of allMembers) {
    const components = await computeParticipantAmountComponents(admin, member.id);
    if (components === null) {
      return errorResponse("INTERNAL_ERROR", "Failed to compute the amount due", 500);
    }
    componentsByParticipantId.set(member.id, components);
  }
  // combinedPoolable is the ONLY thing an even/full split may pool across
  // members — each member's own locked amount (their 1/divisor slice of a
  // resolved item-share, in either direction) is added back individually
  // below, never pooled, no matter who else is in this group. See the
  // migration's own comment for the full worked-example proof.
  const combinedPoolable = Array.from(componentsByParticipantId.values()).reduce((sum, c) => sum + c.poolable, 0);
  const combinedLocked = Array.from(componentsByParticipantId.values()).reduce((sum, c) => sum + c.locked, 0);
  const combinedSubtotal = combinedPoolable + combinedLocked;
  // perSharePoolable (2026-12-08) — only the POOLABLE pool is divided
  // evenly across members; each member's own locked amount is added back
  // on top individually, never pooled.
  const perSharePoolable = combinedPoolable / allMembers.length;
  // Each member's own real pre-tip amount — same shape 'even'/'full' below
  // already used for amount_due, computed once here so the per-member tip
  // (immediately below) and the actual food amount can never drift apart.
  const preTipAmountByParticipantId = new Map<string, number>();
  for (const member of allMembers) {
    const memberLocked = componentsByParticipantId.get(member.id)?.locked ?? 0;
    const preTip =
      splitMode === "full"
        ? member.id === participant.id
          ? combinedSubtotal
          : (componentsByParticipantId.get(member.id)?.poolable ?? 0) + memberLocked
        : perSharePoolable + memberLocked;
    preTipAmountByParticipantId.set(member.id, preTip);
  }
  // Real correction (2026-12-09, explicit user request, live report): each
  // member's own tip is now computed from THEIR OWN pre-tip amount above
  // when a PERCENTAGE was chosen (tip_percent) — Uri, whose own pre-tip
  // amount is genuinely bigger (his own locked share with Dor, outside
  // this group), now correctly owes more tip too, not an equal flat slice
  // of one combined figure. 'full' mode: only the caller (who covers
  // everyone) owes a percent-based tip, on their own full combinedSubtotal
  // — mirrors the existing full-mode food split exactly (every other
  // member's own tip stays 0 either way, see the shareRows loop below). A
  // CUSTOM typed amount (flatTipAmount) has no percentage to scale per
  // member by — it stays exactly what it always was, one group-level
  // figure split evenly ('even') or paid in full by the caller ('full').
  const tipByParticipantId = new Map<string, number>();
  if (tipPercent !== null) {
    for (const member of allMembers) {
      const owesTip = splitMode !== "full" || member.id === participant.id;
      tipByParticipantId.set(member.id, owesTip ? roundTipAmount(preTipAmountByParticipantId.get(member.id)! * (tipPercent / 100)) : 0);
    }
  } else if (flatTipAmount > 0) {
    if (splitMode === "full") {
      for (const member of allMembers) tipByParticipantId.set(member.id, member.id === participant.id ? flatTipAmount : 0);
    } else {
      const perShareTip = flatTipAmount / allMembers.length;
      for (const member of allMembers) tipByParticipantId.set(member.id, perShareTip);
    }
  } else {
    for (const member of allMembers) tipByParticipantId.set(member.id, 0);
  }
  const totalTipAmount = Array.from(tipByParticipantId.values()).reduce((sum, t) => sum + t, 0);
  // Real feature (2026-12-02): a cash-declared tip is never added to the
  // real card charge — see tipGivenInCash's own comment above. The food/
  // drink portion still goes through the card either way.
  // 'full': the one real card charge still covers the WHOLE group, exactly
  // as before. 'even' (2026-12-20 fix): this charge is only ever the
  // caller's OWN share now — preTipAmountByParticipantId/tipByParticipantId
  // already hold each member's own real slice.
  const amountDue =
    splitMode === "full"
      ? combinedSubtotal + (tipGivenInCash ? 0 : totalTipAmount)
      : preTipAmountByParticipantId.get(participant.id)! + (tipGivenInCash ? 0 : (tipByParticipantId.get(participant.id) ?? 0));

  const receiptNumber = generatePlaceholderReceiptNumber();
  const nowIso = new Date().toISOString();

  const { data: payment, error: paymentError } = await admin
    .from("payments")
    .insert({
      session_id: sessionId,
      split_type: "even",
      total_amount: amountDue,
      service_fee: 0,
      status: "completed",
      payment_method: "credit_card",
      receipt_number: receiptNumber,
      paid_at: nowIso,
    })
    .select("id")
    .single();
  if (paymentError || !payment) {
    console.error("confirm-card-payment: payments insert failed", paymentError);
    return errorResponse("INTERNAL_ERROR", "Failed to record the payment", 500);
  }

  // One share row per settleTargetMembers (just the caller in both the
  // common solo case AND, since 2026-12-20, every 'even'-mode case — see
  // settleTargetMembers' own comment above). 'even': this collapses to
  // exactly one row, the caller's own equal POOLABLE share (their own tip —
  // tipByParticipantId above — is their own real percent-based share, not a
  // flat equal slice of one combined figure, 2026-12-09 correction). 'full':
  // unchanged — settleTargetMembers is the whole group there, the caller's
  // share covers everyone's combined subtotal + their own full tip; every
  // other member's share keeps their own real subtotal as amount_due
  // (transparency — what they actually consumed) but amount_paid 0 (no
  // money moved on their behalf).
  const shareRows = settleTargetMembers.map((member) => {
    const isCaller = member.id === participant.id;
    const memberLocked = componentsByParticipantId.get(member.id)?.locked ?? 0;
    const memberTip = tipByParticipantId.get(member.id) ?? 0;
    if (splitMode === "full") {
      if (!isCaller) {
        return {
          payment_id: payment.id,
          participant_id: member.id,
          // Own real consumption (poolable + locked) for transparency —
          // not what they paid (0), what they'd otherwise owe. Unchanged
          // from before this fix, now item-share-aware too.
          amount_due: (componentsByParticipantId.get(member.id)?.poolable ?? 0) + memberLocked,
          amount_paid: 0,
          status: "paid",
          paid_at: nowIso,
          tip_amount: 0,
          tip_payment_method: null,
        };
      }
      // "Owner covers in full" is a true, unconditional override (explicit
      // user decision) — the owner absorbs EVERY member's poolable AND
      // locked amount, not just their own. combinedSubtotal already is
      // exactly that sum.
      //
      // Real correction (2026-12-10, explicit user request/live report):
      // amount_due/amount_paid are food-only now, same as every OTHER
      // member's row above — tip_amount is its own independent column and
      // must never be folded into these two, in either direction (no
      // column here is derived from another). Before this fix, the
      // owner's own amount_due included their tip too, which double-
      // counted it the moment Web Admin showed this column next to its
      // own separate tip column (a real report: 132 food + 7 tip showed as
      // 139). payments.total_amount (the session-level real card charge)
      // is a different field entirely and still correctly includes tip —
      // unchanged.
      return {
        payment_id: payment.id,
        participant_id: member.id,
        amount_due: combinedSubtotal,
        amount_paid: combinedSubtotal,
        status: "paid",
        paid_at: nowIso,
        tip_amount: memberTip,
        tip_payment_method: memberTip > 0 ? (tipGivenInCash ? "cash" : "card") : null,
      };
    }
    // even split — every member, caller included, gets an equal POOLABLE
    // share; their own locked amount (if any) is added back individually,
    // untouched by how many members are in this group. tip_amount is
    // recorded as its own independent column (2026-12-10 correction, see
    // the 'full'-mode branch's own comment above for the full story) —
    // amount_due/amount_paid are food-only unconditionally now, never
    // tip-inclusive even when the tip rides the same card charge; nothing
    // here is ever derived FROM another column.
    const amount = perSharePoolable + memberLocked;
    return {
      payment_id: payment.id,
      participant_id: member.id,
      amount_due: amount,
      amount_paid: amount,
      status: "paid",
      paid_at: nowIso,
      tip_amount: memberTip,
      tip_payment_method: memberTip > 0 ? (tipGivenInCash ? "cash" : "card") : null,
    };
  });

  const { error: shareError } = await admin.from("payment_participant_shares").insert(shareRows);
  if (shareError) {
    console.error("confirm-card-payment: payment_participant_shares insert failed", shareError);
    return errorResponse("INTERNAL_ERROR", "Failed to record the diner's share", 500);
  }

  // Marks every settled diner as done with their own visit (2026-11-09,
  // real infinite-loop bug found live, widened 2026-11-15 to the whole
  // combined group) — same left_at signal leave-session's own explicit
  // walkout already uses (left_reason stays null; none of its existing
  // values mean "paid", and this isn't the place to invent one). Without
  // this, get_my_open_session() kept finding this still-technically-'open'
  // session (the bar never auto-closes on an individual payment) even
  // after paying, so the mail icon's "open visit" reminder immediately
  // re-offered to resume the very session this diner just settled and left
  // — tapping it restored the same already-paid session, which on the next
  // disconnect re-triggered the same reminder: a real connect/kick-out loop.
  // A friend paid FOR under 'full' mode is just as done with their visit as
  // the caller, even though no money moved on their own share. Scoped to
  // settleTargetIds, not allMemberIds (2026-12-20) — under 'even' mode a
  // fellow group member who hasn't paid their own share yet is NOT done
  // with their visit just because the caller paid theirs.
  const { error: leftError } = await admin.from("session_participants").update({ left_at: nowIso }).in("id", settleTargetIds);
  if (leftError) {
    // The payment itself already succeeded — logged, not surfaced as a
    // failure to diners who already paid correctly.
    console.error("confirm-card-payment: failed to mark participants left_at", leftError);
  }

  // Closes the GENERAL account too, once every real sub-account on it is
  // settled (2026-11-09, explicit user request/correction — this used to
  // never touch table_sessions at all, leaving a fully-paid table sitting
  // "open" forever with no real close event). Table only, never the bar
  // (isBarSession) — the bar's shared account spans its own operating
  // hours regardless of which individual diners have paid (see
  // project_bar_general_account_spans_full_day memory); it is governed
  // exclusively by bar_close_if_inactive, never by an individual payment.
  // "Settled" mirrors useAccounts.ts's own bottom-up rule exactly: a real
  // paid share, OR genuinely nothing ordered (totalCost 0) — not just
  // "every participant has SOME share row". Excludes settleTargetIds, not
  // the whole allMemberIds group (2026-12-20) — under 'even' mode, a fellow
  // group member who hasn't independently paid their own share yet must
  // still be found and correctly block the close below, not be silently
  // skipped just because they share a combined account with the caller.
  if (!isBarSession) {
    const { data: otherParticipants } = await admin
      .from("session_participants")
      .select("id")
      .eq("session_id", sessionId)
      .not("id", "in", `(${settleTargetIds.join(",")})`);
    let everyoneElseSettled = true;
    for (const other of otherParticipants ?? []) {
      // 2026-12-08: swapped for the item-share-aware wrapper; 2026-12-23:
      // swapped again for the billing-group-aware wrapper — see
      // computeRealPayableAmount's own comment for the full story of why.
      const theirSubtotal = await computeRealPayableAmount(admin, sessionId, other.id);
      if (theirSubtotal === null) {
        everyoneElseSettled = false;
        break;
      }
      if (theirSubtotal <= 0.005) continue;
      const { data: theirPaidShare } = await admin
        .from("payment_participant_shares")
        .select("id, payments!inner(session_id)")
        .eq("participant_id", other.id)
        .eq("payments.session_id", sessionId)
        .eq("status", "paid")
        .limit(1)
        .maybeSingle();
      if (!theirPaidShare) {
        everyoneElseSettled = false;
        break;
      }
    }
    if (everyoneElseSettled) {
      const { error: closeError } = await admin.from("table_sessions").update({ status: "closed", closed_at: nowIso }).eq("id", sessionId);
      if (closeError) {
        console.error("confirm-card-payment: failed to close the fully-settled session", closeError);
      } else {
        await admin.from("tables").update({ status: "awaiting_cleaning" }).eq("id", session.table_id);
        await createCashTipSweepCallIfNeeded(admin, sessionId, session.table_id, "confirm-card-payment");
      }
    }
  }

  // Same diner-facing "paid and closed" notification as confirm-cash-
  // payment, added 2026-11-09 for parity (explicit user request — card
  // payment is instant and self-service, but the diner should see the
  // same confirmation in their own profile's mail icon either way, not
  // just after a waiter confirms cash). Sent to every settleTargetMembers
  // row — the whole group under 'full' mode (2026-11-15: a friend paid FOR
  // needs the same signal or they'd hit the exact same "open visit"
  // reminder loop the left_at fix above already exists to prevent), just
  // the caller under 'even' mode (2026-12-20) — a fellow group member who
  // hasn't paid yet hasn't actually settled anything and shouldn't be told
  // they have.
  const { data: restaurant } = await admin.from("restaurants").select("name").eq("id", session.restaurant_id).maybeSingle();
  for (const member of settleTargetMembers) {
    const { data: profile } = await admin.from("user_profiles").select("display_name").eq("user_id", member.user_id).maybeSingle();
    const firstName = (profile?.display_name ?? "").trim().split(/\s+/)[0] || "אורח";
    const personalAccountDisplay = member.bar_ticket_number != null ? String(member.bar_ticket_number).padStart(4, "0") : member.sub_account_number;
    const title = `${restaurant?.name ?? ""} - חשבונית תשלום מס' ${receiptNumber}`;
    const notificationBody = `תודה ${firstName}!,\nחשבונך מספר ${personalAccountDisplay} שולם ונסגר, הקוד האישי שלך ${member.review_verification_code}\nאנו נשמח לשמוע איך הייתה החוויה שלכם`;

    const { error: notificationError } = await admin.from("notifications").insert({
      user_id: member.user_id,
      type: "payment_completed",
      title,
      body: notificationBody,
      session_id: sessionId,
    });
    if (notificationError) {
      // The payment itself already succeeded — logged, not surfaced as a
      // failure to a diner who already paid correctly.
      console.error("confirm-card-payment: notification insert failed", notificationError);
    }
  }

  return jsonResponse({ receipt_number: receiptNumber, amount: amountDue }, 200);
});
