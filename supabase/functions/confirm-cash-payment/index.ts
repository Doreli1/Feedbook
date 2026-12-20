// POST /functions/v1/confirm-cash-payment
// 2026-11-08, real feature — see 20261108100000_cash_payment_confirmation.sql
//
// Auth: an ACTIVE staff member with role 'waiter' OR 'manager' for the
// restaurant this call belongs to (2026-12-19, explicit user instruction —
// widened from the original waiter-only gate from PRD §5.1.4: a restaurant
// manager/head of the waitstaff genuinely does confirm cash payments too in
// practice, not just the literal "waiter" role). Same widening applied to
// resolve-waiter-call/index.ts's own identical gate, and to
// get-waiter-call-amounts/index.ts's own read-only gate. Still excludes
// 'kitchen' — unrelated to front-of-house cash handling.
//
// Combined personal-account billing (2026-12-08, real bug found while
// building "split this item with table-mates" Phase 2 — this function had
// ZERO group concept at all until now, a pre-existing gap independent of
// item-sharing: an owner who asked to cash-cover a dependent charged only
// their own raw total, and the dependent was never settled at all — no
// payment_participant_shares row, no left_at). Ported the exact same
// groupAnchorId/allMembers shape confirm-card-payment already has: every
// participant whose billed_to_participant_id points at the anchor
// (call.cash_payment_participant_id, itself already resolved through
// call-waiter's own groupAnchorId fix) is pulled in and settled together,
// in one payments row. Unlike confirm-card-payment, there is no diner-
// supplied request body here at all (a WAITER invokes this, not the
// diner) — split_mode is read from the anchor's own
// session_participants.account_split_mode column instead, which is always
// trustworthy (the diner already wrote it themselves via
// set_account_split_mode on bill-summary.tsx):
//   - 'even' (the default): the combined POOLABLE subtotal (never
//     anything already locked into a specific item-share — see
//     20261208090000_item_share_amount_due.sql's own comment) is divided
//     evenly across every group member (anchor included); each member's
//     own locked amount, if any, is added back individually afterward.
//   - 'full': the anchor's own share covers the ENTIRE combined amount
//     (poolable + every member's own locked amount); every other member's
//     share records their own real consumption for transparency but
//     amount_paid stays 0.
// An anchor with no group (the common/default case) hits neither branch
// meaningfully: allMembers is just [anchor], collapsing back to exactly
// the original single-participant amount.
//
// The real settlement amount is computed server-side via
// calculate_participant_amount_components — never trusted from the
// client (there is no client input here regardless).
//
// Cash tip (2026-12-15, real gap found live — see
// 20261215130000_cash_payment_tip_capture.sql): a diner-chosen tip used to
// be dropped entirely the moment a waiter confirmed a cash payment —
// tip_amount was hardcoded to 0 for every row, because this function had
// no server-side record of the diner's in-progress UI choice by the time a
// waiter actually confirms. call-waiter now persists that choice
// (cash_tip_percent/cash_tip_amount) onto the waiter_calls row itself at
// the moment the diner files the request, so it survives until this
// function runs — read below and used the exact same per-member math as
// confirm-card-payment's own tipByParticipantId (see that file's own
// comment for the full reasoning: a PERCENT tip scales each member's OWN
// pre-tip amount; a CUSTOM flat ₪ figure is one group-level number, split
// evenly in 'even' mode or paid in full by the anchor in 'full' mode).
//
// receipt_number is a random placeholder standing in for a real invoice
// number from an actual clearing/payment-gateway integration (Stage 6) —
// there is no such system yet.
//
// Cash verification procedure, phase 1 (2026-12-19, real feature — see
// 20261219100000_cash_payment_declarations.sql's own comment for the full
// story): the body now REQUIRES declaration_id plus a coins/notes breakdown
// for both the bill and the tip. declaration_id comes from
// verify-cash-verification-code, which already proved — via a one-time
// email code, independent of whoever is logged into this browser session —
// which specific staff member physically counted this cash. This function
// re-validates that declaration (exists, belongs to THIS call, not already
// used, not stale) and that the submitted coins+notes actually sum to the
// real server-computed bill/tip totals, before ever touching payments —
// never trusting the client's own arithmetic, same rule as every other
// money path here. This is accountability ON TOP OF the existing waiter/
// manager auth gate above, not a replacement for it — the two are
// deliberately independent (see the migration's own comment).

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

// Mirrors confirm-card-payment's own roundTipAmount exactly (2026-12-15) —
// a percent-based tip is a whole number, standard round-half-up, except an
// exact half-shekel which stays as-is.
function roundTipAmount(raw: number): number {
  const cents = Math.round(raw * 100);
  return cents % 100 === 50 ? cents / 100 : Math.round(raw);
}

interface GroupMember {
  id: string;
  user_id: string | null;
  sub_account_number: string | null;
  bar_ticket_number: number | null;
  review_verification_code: string | null;
}

interface ParticipantAmountComponents {
  poolable: number;
  locked: number;
}

// Same two-component canonical function confirm-card-payment's own
// identically-named helper calls — see that file's own comment, and
// 20261208090000_item_share_amount_due.sql's comment for the full
// worked-example proof of why a group must only ever pool the POOLABLE
// component, never anything already locked into a specific item-share.
async function computeParticipantAmountComponents(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  participantId: string,
): Promise<ParticipantAmountComponents | null> {
  const { data, error } = await admin.rpc("calculate_participant_amount_components", { p_participant_id: participantId }).maybeSingle();
  if (error || !data) {
    console.error("confirm-cash-payment: calculate_participant_amount_components failed", error);
    return null;
  }
  return { poolable: Number(data.poolable_amount), locked: Number(data.item_share_locked_amount) };
}

async function computeParticipantAmountDue(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  participantId: string,
): Promise<number | null> {
  const { data, error } = await admin.rpc("calculate_participant_amount_due", { p_participant_id: participantId });
  if (error || data === null) {
    console.error("confirm-cash-payment: calculate_participant_amount_due failed", error);
    return null;
  }
  return Number(data);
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
  // 20261214130000_item_share_pending_invite_blocks_payment.sql) — see
  // confirm-card-payment/index.ts's own matching comment for the full
  // trace: without this sweep, a forgotten pending invite nobody answers
  // would block this group's payment indefinitely instead of just the one
  // minute the expiry window implies.
  await admin.rpc("expire_stale_item_share_requests");

  let rawBody: unknown;
  try {
    rawBody = await req.json();
  } catch {
    return errorResponse("MISSING_REQUIRED_FIELD", "Request body must be valid JSON", 400);
  }
  const body = rawBody as Record<string, unknown>;
  const waiterCallId = body?.waiter_call_id;
  if (typeof waiterCallId !== "string" || waiterCallId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: waiter_call_id", 400);
  }
  const declarationId = body?.declaration_id;
  if (typeof declarationId !== "string" || declarationId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: declaration_id", 400);
  }
  const billCoinsAmountRaw = body?.bill_coins_amount;
  const billBillsAmountRaw = body?.bill_bills_amount;
  const tipCoinsAmountRaw = body?.tip_coins_amount;
  const tipBillsAmountRaw = body?.tip_bills_amount;
  if (typeof billCoinsAmountRaw !== "number" || !Number.isFinite(billCoinsAmountRaw) || billCoinsAmountRaw < 0) {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: bill_coins_amount", 400);
  }
  if (typeof billBillsAmountRaw !== "number" || !Number.isFinite(billBillsAmountRaw) || billBillsAmountRaw < 0) {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: bill_bills_amount", 400);
  }
  if (typeof tipCoinsAmountRaw !== "number" || !Number.isFinite(tipCoinsAmountRaw) || tipCoinsAmountRaw < 0) {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: tip_coins_amount", 400);
  }
  if (typeof tipBillsAmountRaw !== "number" || !Number.isFinite(tipBillsAmountRaw) || tipBillsAmountRaw < 0) {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: tip_bills_amount", 400);
  }
  const billCoinsAmount = billCoinsAmountRaw;
  const billBillsAmount = billBillsAmountRaw;
  const tipCoinsAmount = tipCoinsAmountRaw;
  const tipBillsAmount = tipBillsAmountRaw;

  const { data: call, error: callError } = await admin
    .from("waiter_calls")
    .select(
      "id, status, call_type, cash_payment_participant_id, cash_tip_percent, cash_tip_amount, session_id, table_sessions!inner(restaurant_id, table_id, tables(table_type))",
    )
    .eq("id", waiterCallId)
    .maybeSingle();
  if (callError || !call) {
    return errorResponse("NOT_FOUND", "Waiter call not found", 404);
  }
  const callSession = call.table_sessions as unknown as { restaurant_id: string; table_id: string; tables: { table_type: string | null } | null };
  const restaurantId = callSession.restaurant_id;
  const isBarSession = callSession.tables?.table_type === "bar";

  const { data: callerStaffRow } = await admin
    .from("staff")
    .select("id")
    .eq("user_id", callerId)
    .eq("restaurant_id", restaurantId)
    .in("role", ["waiter", "manager"])
    .eq("is_active", true)
    .maybeSingle();
  if (!callerStaffRow) {
    return errorResponse("FORBIDDEN", "Only an active waiter or manager on this restaurant can confirm a cash payment", 403);
  }

  if (call.call_type !== "cash_payment" || !call.cash_payment_participant_id) {
    return errorResponse("NOT_A_CASH_PAYMENT_CALL", "This call is not a cash-payment request", 409);
  }
  if (call.status === "resolved") {
    return errorResponse("ALREADY_RESOLVED", "This call has already been resolved", 409);
  }

  const { data: anchorParticipant, error: anchorError } = await admin
    .from("session_participants")
    .select("id, user_id, sub_account_number, bar_ticket_number, review_verification_code, account_split_mode")
    .eq("id", call.cash_payment_participant_id)
    .maybeSingle();
  if (anchorError || !anchorParticipant) {
    console.error("confirm-cash-payment: anchor lookup failed", anchorError);
    return errorResponse("INTERNAL_ERROR", "Could not find the diner this call is about", 500);
  }

  // Combined personal-account members (2026-12-08) — same groupAnchorId/
  // allMembers shape as confirm-card-payment's own (see that file's own
  // comment). call.cash_payment_participant_id is already the anchor
  // itself (call-waiter's own fix), never a literal dependent's row.
  const { data: groupMembers, error: groupMembersError } = await admin
    .from("session_participants")
    .select("id, user_id, sub_account_number, bar_ticket_number, review_verification_code")
    .eq("session_id", call.session_id)
    .eq("billed_to_participant_id", anchorParticipant.id);
  if (groupMembersError) {
    console.error("confirm-cash-payment: group members lookup failed", groupMembersError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up the combined account's members", 500);
  }
  const allMembers: GroupMember[] = [anchorParticipant, ...(groupMembers ?? [])];
  const allMemberIds = allMembers.map((m) => m.id);
  const splitMode: "even" | "full" = anchorParticipant.account_split_mode === "full" ? "full" : "even";

  // "Split this item with table-mates" Phase 2 (2026-12-08) — same new
  // guards as confirm-card-payment's own (see that file's own comment for
  // the full reasoning): a split can't lock in while it's still
  // changeable, and a pending add-member request (previously enforced only
  // client-side) must block payment here too.
  const { data: hasUnresolvedItemShare, error: itemShareGuardError } = await admin.rpc("has_unresolved_item_share", { p_participant_ids: allMemberIds });
  if (itemShareGuardError) {
    console.error("confirm-cash-payment: has_unresolved_item_share failed", itemShareGuardError);
    return errorResponse("INTERNAL_ERROR", "Failed to check for a pending item share", 500);
  }
  if (hasUnresolvedItemShare) {
    return errorResponse("ITEM_SHARE_PENDING", "A shared item in this account is still awaiting a response", 409);
  }
  const { data: hasUnresolvedBillingRequest, error: billingGuardError } = await admin.rpc("has_unresolved_billing_request", { p_participant_ids: allMemberIds });
  if (billingGuardError) {
    console.error("confirm-cash-payment: has_unresolved_billing_request failed", billingGuardError);
    return errorResponse("INTERNAL_ERROR", "Failed to check for a pending billing request", 500);
  }
  if (hasUnresolvedBillingRequest) {
    return errorResponse("BILLING_REQUEST_PENDING", "A pending request to add a member to this account is still awaiting a response", 409);
  }

  // Same duplicate-payment guard as confirm-card-payment's own (real bug
  // found live 2026-11-09) — the waiter_calls.status==='resolved' check
  // above already blocks re-confirming THIS SAME call, but nothing stopped
  // a diner from filing a brand-new cash-payment call after already being
  // settled (e.g. by card) and a waiter confirming that one too. Widened
  // (2026-12-08) to the whole combined group, same reasoning as
  // confirm-card-payment's own identical check.
  const { data: existingPaidShares, error: existingPaidError } = await admin
    .from("payment_participant_shares")
    .select("id")
    .in("participant_id", allMemberIds)
    .eq("status", "paid")
    .limit(1);
  if (existingPaidError) {
    console.error("confirm-cash-payment: existing-paid lookup failed", existingPaidError);
    return errorResponse("INTERNAL_ERROR", "Failed to check for an existing payment", 500);
  }
  if (existingPaidShares && existingPaidShares.length > 0) {
    // Real gap found live (2026-12-19, screenshot report) — before
    // call-waiter's own new guard (20261215130000_cash_payment_tip_capture's
    // follow-up fix) existed, the SAME account could end up with two open
    // cash_payment calls; confirming one correctly settles the whole group,
    // but confirming the LEFTOVER duplicate afterward used to just error
    // out right here and leave it stuck 'open' forever — nothing else in
    // this app can ever resolve a cash_payment call except this very
    // function. Resolved here too instead: there's genuinely nothing left
    // to collect, so this call is done either way. Still reports
    // ALREADY_PAID below so the waiter isn't told a second real payment
    // just happened.
    await admin
      .from("waiter_calls")
      .update({ status: "resolved", resolved_at: new Date().toISOString(), resolved_by: callerStaffRow.id })
      .eq("id", waiterCallId);
    return errorResponse("ALREADY_PAID", "This account has already been paid", 409);
  }

  // Real amount, computed server-side via the canonical two-component
  // function for every member — never trusted from the client (there's no
  // client input here regardless). See confirm-card-payment's own identical
  // block for the full reasoning on why only the POOLABLE component is
  // ever divided across the group.
  const componentsByParticipantId = new Map<string, ParticipantAmountComponents>();
  for (const member of allMembers) {
    const components = await computeParticipantAmountComponents(admin, member.id);
    if (components === null) {
      return errorResponse("INTERNAL_ERROR", "Failed to compute the amount due", 500);
    }
    componentsByParticipantId.set(member.id, components);
  }
  const combinedPoolable = Array.from(componentsByParticipantId.values()).reduce((sum, c) => sum + c.poolable, 0);
  const combinedLocked = Array.from(componentsByParticipantId.values()).reduce((sum, c) => sum + c.locked, 0);
  const combinedSubtotal = combinedPoolable + combinedLocked;
  const perSharePoolable = combinedPoolable / allMembers.length;

  // Real per-member tip (2026-12-15) — same shape as confirm-card-payment's
  // own preTipAmountByParticipantId/tipByParticipantId (see that file's own
  // comment for the full reasoning). anchorParticipant stands in for that
  // function's "caller": the one whose own percent-based tip is the only
  // one that counts under 'full' mode, and who alone covers a flat CUSTOM
  // amount under 'full' mode.
  const preTipAmountByParticipantId = new Map<string, number>();
  for (const member of allMembers) {
    const isAnchor = member.id === anchorParticipant.id;
    const memberLocked = componentsByParticipantId.get(member.id)?.locked ?? 0;
    const preTip = splitMode === "full" ? (isAnchor ? combinedSubtotal : (componentsByParticipantId.get(member.id)?.poolable ?? 0) + memberLocked) : perSharePoolable + memberLocked;
    preTipAmountByParticipantId.set(member.id, preTip);
  }
  const tipPercent = typeof call.cash_tip_percent === "number" ? call.cash_tip_percent : null;
  const flatTipAmount = typeof call.cash_tip_amount === "number" ? call.cash_tip_amount : 0;
  const tipByParticipantId = new Map<string, number>();
  if (tipPercent !== null) {
    for (const member of allMembers) {
      const owesTip = splitMode !== "full" || member.id === anchorParticipant.id;
      tipByParticipantId.set(member.id, owesTip ? roundTipAmount(preTipAmountByParticipantId.get(member.id)! * (tipPercent / 100)) : 0);
    }
  } else if (flatTipAmount > 0) {
    if (splitMode === "full") {
      for (const member of allMembers) tipByParticipantId.set(member.id, member.id === anchorParticipant.id ? flatTipAmount : 0);
    } else {
      const perShareTip = flatTipAmount / allMembers.length;
      for (const member of allMembers) tipByParticipantId.set(member.id, perShareTip);
    }
  } else {
    for (const member of allMembers) tipByParticipantId.set(member.id, 0);
  }
  const totalTipAmount = Array.from(tipByParticipantId.values()).reduce((sum, t) => sum + t, 0);

  // Cash verification procedure, phase 1 (2026-12-19) — see this function's
  // own header comment. Re-validated here, AFTER the real amounts are known
  // server-side, never before: the declaration only proves WHO counted the
  // cash, not that what they counted matches reality.
  const { data: declaration, error: declarationError } = await admin
    .from("cash_payment_declarations")
    .select("id, waiter_call_id, verified_at, finalized_at")
    .eq("id", declarationId)
    .maybeSingle();
  if (declarationError || !declaration) {
    return errorResponse("DECLARATION_NOT_FOUND", "The cash-verification declaration was not found", 404);
  }
  if (declaration.waiter_call_id !== waiterCallId) {
    return errorResponse("DECLARATION_NOT_FOUND", "This declaration does not belong to this call", 404);
  }
  if (declaration.finalized_at !== null) {
    return errorResponse("DECLARATION_ALREADY_USED", "This declaration has already been used to confirm a payment", 409);
  }
  const DECLARATION_VALIDITY_MINUTES = 30;
  const declarationAgeMinutes = (Date.now() - new Date(declaration.verified_at).getTime()) / 60000;
  if (declarationAgeMinutes > DECLARATION_VALIDITY_MINUTES) {
    return errorResponse("DECLARATION_EXPIRED", "This verification has expired — please verify identity again", 409);
  }
  // Small epsilon for float safety — never exact equality on money math.
  const AMOUNT_EPSILON = 0.005;
  if (Math.abs(billCoinsAmount + billBillsAmount - combinedSubtotal) > AMOUNT_EPSILON) {
    return errorResponse("DECLARATION_AMOUNT_MISMATCH", "Coins + notes for the bill do not add up to the real amount due", 409);
  }
  if (Math.abs(tipCoinsAmount + tipBillsAmount - totalTipAmount) > AMOUNT_EPSILON) {
    return errorResponse("DECLARATION_AMOUNT_MISMATCH", "Coins + notes for the tip do not add up to the real tip amount", 409);
  }

  const receiptNumber = generatePlaceholderReceiptNumber();
  const nowIso = new Date().toISOString();

  const { data: payment, error: paymentError } = await admin
    .from("payments")
    .insert({
      session_id: call.session_id,
      split_type: "even",
      // Real total cash collected (2026-12-15) — food/drink subtotal AND
      // the tip, since both ride the exact same cash handoff here (unlike
      // confirm-card-payment, there is no tipGivenInCash split to carve
      // out: this whole function only ever runs because everything is
      // being paid in cash).
      total_amount: combinedSubtotal + totalTipAmount,
      service_fee: 0,
      status: "completed",
      payment_method: "cash",
      receipt_number: receiptNumber,
      paid_at: nowIso,
    })
    .select("id")
    .single();
  if (paymentError || !payment) {
    console.error("confirm-cash-payment: payments insert failed", paymentError);
    return errorResponse("INTERNAL_ERROR", "Failed to record the payment", 500);
  }

  // Finalizes the declaration now that the real payment it was validated
  // against actually exists — logged, not surfaced as a failure, since the
  // payment itself already succeeded (same "don't fail the whole request
  // over a secondary write" posture as the notification insert below).
  const { error: declarationFinalizeError } = await admin
    .from("cash_payment_declarations")
    .update({
      bill_coins_amount: billCoinsAmount,
      bill_bills_amount: billBillsAmount,
      tip_coins_amount: tipCoinsAmount,
      tip_bills_amount: tipBillsAmount,
      payment_id: payment.id,
      finalized_at: nowIso,
    })
    .eq("id", declarationId);
  if (declarationFinalizeError) {
    console.error("confirm-cash-payment: declaration finalize failed", declarationFinalizeError);
  }

  // One share per group member (just the anchor in the common solo case).
  // tip_amount is now the real per-member figure computed above (2026-12-15
  // fix) — amount_due/amount_paid stay food-only unconditionally, same
  // "never derived from another column" rule confirm-card-payment's own
  // shareRows already follows (see that file's own comment).
  const shareRows = allMembers.map((member) => {
    const isAnchor = member.id === anchorParticipant.id;
    const memberLocked = componentsByParticipantId.get(member.id)?.locked ?? 0;
    const memberTip = tipByParticipantId.get(member.id) ?? 0;
    if (splitMode === "full") {
      if (!isAnchor) {
        return {
          payment_id: payment.id,
          participant_id: member.id,
          amount_due: (componentsByParticipantId.get(member.id)?.poolable ?? 0) + memberLocked,
          amount_paid: 0,
          status: "paid",
          paid_at: nowIso,
          tip_amount: memberTip,
          tip_payment_method: memberTip > 0 ? "cash" : null,
        };
      }
      return {
        payment_id: payment.id,
        participant_id: member.id,
        amount_due: combinedSubtotal,
        amount_paid: combinedSubtotal,
        status: "paid",
        paid_at: nowIso,
        tip_amount: memberTip,
        tip_payment_method: memberTip > 0 ? "cash" : null,
      };
    }
    const amount = perSharePoolable + memberLocked;
    return {
      payment_id: payment.id,
      participant_id: member.id,
      amount_due: amount,
      amount_paid: amount,
      status: "paid",
      paid_at: nowIso,
      tip_amount: memberTip,
      tip_payment_method: memberTip > 0 ? "cash" : null,
    };
  });

  const { error: shareError } = await admin.from("payment_participant_shares").insert(shareRows);
  if (shareError) {
    console.error("confirm-cash-payment: payment_participant_shares insert failed", shareError);
    return errorResponse("INTERNAL_ERROR", "Failed to record the diner's share", 500);
  }

  // Marks every settled diner as done with their own visit — same left_at
  // signal confirm-card-payment's own identical update uses (real
  // infinite-loop bug found live 2026-11-09, see that function's own
  // comment for the full story). Widened (2026-12-08) to the whole
  // combined group.
  const { error: leftError } = await admin.from("session_participants").update({ left_at: nowIso }).in("id", allMemberIds);
  if (leftError) {
    console.error("confirm-cash-payment: failed to mark participants left_at", leftError);
  }

  const { error: resolveError } = await admin
    .from("waiter_calls")
    .update({ status: "resolved", resolved_at: nowIso, resolved_by: callerStaffRow.id })
    .eq("id", waiterCallId);
  if (resolveError) {
    console.error("confirm-cash-payment: waiter_calls resolve failed", resolveError);
    return errorResponse("INTERNAL_ERROR", "Payment was recorded, but failed to resolve the call", 500);
  }

  // Real gap found live (2026-12-19, follow-up to the ALREADY_PAID
  // auto-resolve above) — that fix only cleans up a leftover duplicate
  // WHEN SOMEONE ACTUALLY TRIES TO CONFIRM IT. A stale sibling cash_payment
  // call that nobody ever clicks on (e.g. a pre-existing duplicate filed
  // before call-waiter's own duplicate guard existed) stayed open forever
  // even after this very payment settled the whole account. Proactively
  // resolve every OTHER still-open cash_payment call for this same account
  // right now, since there is genuinely nothing left to collect on any of
  // them either.
  const { error: siblingResolveError } = await admin
    .from("waiter_calls")
    .update({ status: "resolved", resolved_at: nowIso, resolved_by: callerStaffRow.id })
    .eq("call_type", "cash_payment")
    .eq("cash_payment_participant_id", anchorParticipant.id)
    .neq("id", waiterCallId)
    .neq("status", "resolved");
  if (siblingResolveError) {
    console.error("confirm-cash-payment: failed to resolve sibling duplicate calls", siblingResolveError);
  }

  // Closes the GENERAL account too, once every real sub-account on it is
  // settled (2026-11-09, explicit user request/correction — this used to
  // never touch table_sessions at all, leaving a fully-paid table sitting
  // "open" forever with no real close event). Table only, never the bar
  // (isBarSession) — same reasoning as confirm-card-payment's own comment:
  // the bar's shared account spans its own operating hours regardless of
  // which individual diners have paid, governed exclusively by
  // bar_close_if_inactive. "Settled" mirrors useAccounts.ts's own
  // bottom-up rule: a real paid share, OR genuinely nothing ordered.
  if (!isBarSession) {
    const { data: otherParticipants } = await admin
      .from("session_participants")
      .select("id")
      .eq("session_id", call.session_id)
      .not("id", "in", `(${allMemberIds.join(",")})`);
    let everyoneElseSettled = true;
    for (const other of otherParticipants ?? []) {
      // 2026-12-08: swapped for the item-share-aware canonical function —
      // same fix as confirm-card-payment's own identical loop (see that
      // file's own comment).
      const theirSubtotal = await computeParticipantAmountDue(admin, other.id);
      if (theirSubtotal === null) {
        everyoneElseSettled = false;
        break;
      }
      if (theirSubtotal === 0) continue;
      const { data: theirPaidShare } = await admin
        .from("payment_participant_shares")
        .select("id, payments!inner(session_id)")
        .eq("participant_id", other.id)
        .eq("payments.session_id", call.session_id)
        .eq("status", "paid")
        .limit(1)
        .maybeSingle();
      if (!theirPaidShare) {
        everyoneElseSettled = false;
        break;
      }
    }
    if (everyoneElseSettled) {
      const { error: closeError } = await admin.from("table_sessions").update({ status: "closed", closed_at: nowIso }).eq("id", call.session_id);
      if (closeError) {
        console.error("confirm-cash-payment: failed to close the fully-settled session", closeError);
      } else {
        await admin.from("tables").update({ status: "awaiting_cleaning" }).eq("id", callSession.table_id);
      }
    }
  }

  // Same diner-facing "paid and closed" notification as confirm-card-
  // payment's own, sent to every settled group member (2026-12-08) — a
  // friend cash-covered under 'full' mode needs the same signal or they'd
  // hit the "open visit" reminder loop the left_at fix above exists to
  // prevent (same reasoning as confirm-card-payment's own identical loop).
  const { data: restaurant } = await admin.from("restaurants").select("name").eq("id", restaurantId).maybeSingle();
  for (const member of allMembers) {
    if (!member.user_id) continue;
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
      session_id: call.session_id,
    });
    if (notificationError) {
      // Payment + call resolution already succeeded — the diner's own
      // account already shows "שולם" either way (useAccounts.ts's
      // bottom-up computation), so this is logged, not surfaced as a
      // failure to the waiter who already did their job correctly.
      console.error("confirm-cash-payment: notification insert failed", notificationError);
    }
  }

  return jsonResponse({ receipt_number: receiptNumber, amount: combinedSubtotal + totalTipAmount, general_amount: combinedSubtotal, tip_amount: totalTipAmount }, 200);
});
