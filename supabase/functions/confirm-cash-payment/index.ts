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
// groupAnchorId/allMembers shape confirm-card-payment already has. Unlike
// confirm-card-payment, there is no diner-supplied request body here at all
// (a WAITER invokes this, not the diner) — split_mode is read from the real
// group OWNER's own session_participants.account_split_mode column, which
// is always trustworthy (the diner already wrote it themselves via
// set_account_split_mode on bill-summary.tsx). The owner may not be the
// same row as call.cash_payment_participant_id — see callAnchorParticipant/
// ownerParticipant's own comments below for why — but the split rule itself
// is unchanged:
//   - 'even' (the default): the combined POOLABLE subtotal (never
//     anything already locked into a specific item-share — see
//     20261208090000_item_share_amount_due.sql's own comment) is divided
//     evenly across every group member (owner included); each member's
//     own locked amount, if any, is added back individually afterward.
//     Real bug found live 2026-12-20 (account #306126): this function used
//     to settle the WHOLE group the moment ANY member's cash call was
//     confirmed, silently marking a fellow member paid even though they
//     never filed their own cash request. Fixed: this function now settles
//     ONLY callAnchorParticipant — whoever this specific call is actually
//     about — never the rest of the group, in 'even' mode.
//   - 'full': the owner's own share covers the ENTIRE combined amount
//     (poolable + every member's own locked amount); every other member's
//     share records their own real consumption for transparency but
//     amount_paid stays 0. UNCHANGED by the 2026-12-20 fix — call-waiter
//     always anchors a cash call at the real owner under 'full' mode, so
//     callAnchorParticipant IS the owner here, and this really does settle
//     the whole group in one go, by explicit design.
// An anchor with no group (the common/default case) hits neither branch
// meaningfully: allMembers is just [owner], collapsing back to exactly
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
  // Only ever populated on the row fetched for call.cash_payment_
  // participant_id or the real group owner — see ownerParticipant's own
  // comment below. Absent on plain group-member rows.
  billed_to_participant_id?: string | null;
  account_split_mode?: string | null;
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

// Real gap found live (2026-12-23, account #392089, explicit user report)
// — see confirm-card-payment/index.ts's own identically-named function for
// the full story: the "everyone else settled" loop below used to read a
// participant's bare personal order/item-share total
// (calculate_participant_amount_due) to decide whether they owe anything
// at all, so a dependent added to someone else's combined account under
// 'even' split mode, who never placed an order themselves, always read as
// owing 0 and skipped the real paid-share check entirely — closing the
// WHOLE table session while that dependent's real, nonzero pooled share
// was still completely unpaid. Duplicated verbatim from confirm-card-
// payment/index.ts, same as every other helper shared between these two
// files.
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
    console.error("confirm-cash-payment: computeRealPayableAmount participant lookup failed", rowError);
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
    console.error("confirm-cash-payment: computeRealPayableAmount group lookup failed", groupMembersError);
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
      console.error("confirm-cash-payment: computeRealPayableAmount anchor lookup failed", anchorError);
      return null;
    }
    anchorSplitMode = anchorRow.account_split_mode ?? null;
  }
  const effectiveSplitMode: "even" | "full" = anchorSplitMode === "full" ? "full" : "even";
  if (isDependent && effectiveSplitMode === "full") return 0;

  // groupAnchorId must be added explicitly — see confirm-card-payment's own
  // identically-named function for the full story: when participantId is a
  // dependent, the anchor's own row has billed_to_participant_id = null,
  // so it never matches the groupMembers query above, silently dropping
  // the anchor's own order total. A Set dedups the owner case, where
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
    const combinedLocked = memberIds.reduce((sum, id) => sum + (componentsById.get(id)?.locked ?? 0), 0);
    return combinedPoolable + combinedLocked;
  }
  return combinedPoolable / memberIds.length + ownComponents.locked;
}

// Table-wide cash-tip sweep (2026-12-20) — see confirm-card-payment/
// index.ts's own identically-named function for the full story. Duplicated
// verbatim, not imported — this codebase has no shared Edge Function module
// convention, same as every other helper duplicated between these two
// files already.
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

interface DiscrepancySnapshot {
  restaurantId: string;
  sessionId: string;
  waiterCallId: string;
  generalAccountNumber: string;
  personalAccountNumber: string;
  dinerName: string;
  declaringStaffName: string;
}

// Cash-declaration discrepancy reporting (2026-12-27, explicit user
// request) — see 20261227100000_cash_discrepancy_reports.sql's own
// comment for the full story. Every display field is snapshotted here at
// write time (same convention this function's own diner-notification
// block already uses for firstName/personalAccountDisplay below), so the
// control screen never needs to join staff/user_profiles at read time.
async function buildDiscrepancySnapshot(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  restaurantId: string,
  sessionId: string,
  waiterCallId: string,
  generalAccountNumber: string,
  anchorParticipant: GroupMember,
  verifiedStaffId: string,
): Promise<DiscrepancySnapshot> {
  let dinerName = "אורח";
  if (anchorParticipant.user_id) {
    const { data: profile } = await admin.from("user_profiles").select("display_name").eq("user_id", anchorParticipant.user_id).maybeSingle();
    dinerName = (profile?.display_name ?? "").trim() || "אורח";
  }
  const personalAccountNumber =
    anchorParticipant.bar_ticket_number != null ? String(anchorParticipant.bar_ticket_number).padStart(4, "0") : (anchorParticipant.sub_account_number ?? "");
  const { data: staffRow } = await admin.from("staff").select("first_name, last_name").eq("id", verifiedStaffId).maybeSingle();
  const declaringStaffName = [staffRow?.first_name, staffRow?.last_name].filter(Boolean).join(" ") || "לא ידוע";
  return { restaurantId, sessionId, waiterCallId, generalAccountNumber, personalAccountNumber, dinerName, declaringStaffName };
}

function formatAmount(amount: number): string {
  return amount.toFixed(2);
}

// Tip-only mismatch (2026-12-27, explicit user decision: not critical —
// unlike a bill mismatch, this never blocks finalization, see the main
// handler's own comment). A single INSERT is correct here, never an
// upsert: once this runs, the payment finalizes immediately on the same
// request, so there's no retry window that could create a duplicate the
// way a blocked bill mismatch's own declaration_id can be resubmitted.
async function recordTipDiscrepancy(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  snapshot: DiscrepancySnapshot,
  declaredAmount: number,
  actualAmount: number,
): Promise<void> {
  const details = `הפרש של ₪${formatAmount(Math.abs(actualAmount - declaredAmount))} בין הטיפ המוצהר (₪${formatAmount(declaredAmount)}) לסכום שנספר בפועל (₪${formatAmount(actualAmount)})`;
  const { error } = await admin.from("cash_discrepancy_reports").insert({
    restaurant_id: snapshot.restaurantId,
    session_id: snapshot.sessionId,
    waiter_call_id: snapshot.waiterCallId,
    category: "tip",
    subject: "אי-התאמת טיפ במזומן",
    details,
    declared_amount: declaredAmount,
    actual_amount: actualAmount,
    declaring_staff_name: snapshot.declaringStaffName,
    general_account_number: snapshot.generalAccountNumber,
    personal_account_number: snapshot.personalAccountNumber,
    diner_name: snapshot.dinerName,
  });
  if (error) {
    console.error("confirm-cash-payment: failed to record tip discrepancy report", error);
  }
}

// Bill mismatch (critical case, explicit user decision: finalization
// still blocks below, unchanged) — the SAME declaration_id can be
// resubmitted without a new OTP cycle (finalized_at is only set on
// success), so a waiter correcting a typo across several attempts must
// update the one open report for this call, never insert a duplicate per
// attempt.
async function recordOrUpdateBillDiscrepancy(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  snapshot: DiscrepancySnapshot,
  declaredAmount: number,
  actualAmount: number,
): Promise<void> {
  const details = `הפרש של ₪${formatAmount(Math.abs(actualAmount - declaredAmount))} בין הסכום המוצהר (₪${formatAmount(declaredAmount)}) לסכום שנספר בפועל (₪${formatAmount(actualAmount)})`;
  const { data: existing } = await admin
    .from("cash_discrepancy_reports")
    .select("id")
    .eq("waiter_call_id", snapshot.waiterCallId)
    .eq("category", "bill")
    .eq("status", "open")
    .maybeSingle();
  if (existing) {
    const { error } = await admin.from("cash_discrepancy_reports").update({ actual_amount: actualAmount, details }).eq("id", existing.id);
    if (error) {
      console.error("confirm-cash-payment: failed to update bill discrepancy report", error);
    }
    return;
  }
  const { error } = await admin.from("cash_discrepancy_reports").insert({
    restaurant_id: snapshot.restaurantId,
    session_id: snapshot.sessionId,
    waiter_call_id: snapshot.waiterCallId,
    category: "bill",
    subject: "אי-התאמת תשלום על החשבון",
    details,
    declared_amount: declaredAmount,
    actual_amount: actualAmount,
    declaring_staff_name: snapshot.declaringStaffName,
    general_account_number: snapshot.generalAccountNumber,
    personal_account_number: snapshot.personalAccountNumber,
    diner_name: snapshot.dinerName,
  });
  if (error) {
    console.error("confirm-cash-payment: failed to record bill discrepancy report", error);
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
      "id, status, call_type, cash_payment_participant_id, cash_tip_percent, cash_tip_amount, session_id, table_sessions!inner(restaurant_id, table_id, session_account_number, tables(table_type))",
    )
    .eq("id", waiterCallId)
    .maybeSingle();
  if (callError || !call) {
    return errorResponse("NOT_FOUND", "Waiter call not found", 404);
  }
  const callSession = call.table_sessions as unknown as {
    restaurant_id: string;
    table_id: string;
    session_account_number: string;
    tables: { table_type: string | null } | null;
  };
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

  // callAnchorParticipant is whoever this SPECIFIC call is about — the
  // individual who actually filed it (call-waiter's own 2026-12-20 fix: in
  // 'even' mode that's no longer always the group owner, see that file's
  // own comment). Real bug found live 2026-12-20 (account #306126): this
  // used to settle the WHOLE group the moment ANY member's cash call was
  // confirmed. Fixed below via settleTargetMembers/settleTargetIds — this
  // function now settles ONLY callAnchorParticipant in 'even' mode.
  const { data: callAnchorParticipant, error: anchorError } = await admin
    .from("session_participants")
    .select("id, user_id, sub_account_number, bar_ticket_number, review_verification_code, billed_to_participant_id, account_split_mode")
    .eq("id", call.cash_payment_participant_id)
    .maybeSingle();
  if (anchorError || !callAnchorParticipant) {
    console.error("confirm-cash-payment: anchor lookup failed", anchorError);
    return errorResponse("INTERNAL_ERROR", "Could not find the diner this call is about", 500);
  }

  // The REAL group owner may differ from callAnchorParticipant now (a
  // dependent's own 'even'-mode cash call is anchored at themselves, not
  // the owner) — the group's fair-share math and the real, authoritative
  // split_mode must still come from the owner's own row, never a
  // dependent's (whose own account_split_mode column is never meaningfully
  // set). Mirrors confirm-card-payment's own groupAnchorId/anchorParticipant
  // resolution.
  const realOwnerId = callAnchorParticipant.billed_to_participant_id ?? callAnchorParticipant.id;
  let ownerParticipant: GroupMember = callAnchorParticipant;
  if (callAnchorParticipant.billed_to_participant_id) {
    const { data: ownerRow, error: ownerError } = await admin
      .from("session_participants")
      .select("id, user_id, sub_account_number, bar_ticket_number, review_verification_code, account_split_mode")
      .eq("id", realOwnerId)
      .maybeSingle();
    if (ownerError || !ownerRow) {
      console.error("confirm-cash-payment: owner lookup failed", ownerError);
      return errorResponse("INTERNAL_ERROR", "Failed to look up the account owner", 500);
    }
    ownerParticipant = ownerRow;
  }

  // Combined personal-account members (2026-12-08) — same groupAnchorId/
  // allMembers shape as confirm-card-payment's own (see that file's own
  // comment), now correctly keyed off the real owner (realOwnerId), not
  // necessarily call.cash_payment_participant_id.
  const { data: groupMembers, error: groupMembersError } = await admin
    .from("session_participants")
    .select("id, user_id, sub_account_number, bar_ticket_number, review_verification_code")
    .eq("session_id", call.session_id)
    .eq("billed_to_participant_id", realOwnerId);
  if (groupMembersError) {
    console.error("confirm-cash-payment: group members lookup failed", groupMembersError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up the combined account's members", 500);
  }
  const allMembers: GroupMember[] = [ownerParticipant, ...(groupMembers ?? [])];
  const allMemberIds = allMembers.map((m) => m.id);
  const splitMode: "even" | "full" = ownerParticipant.account_split_mode === "full" ? "full" : "even";

  // Who this call actually settles (2026-12-20 fix for the bug above) —
  // 'full' still settles the WHOLE group in one go (callAnchorParticipant
  // is always the owner there, call-waiter's 'full' branch is unchanged).
  // 'even' now settles ONLY callAnchorParticipant — the individual who
  // actually filed this specific cash-payment request — never a fellow
  // group member who hasn't filed (and had a waiter confirm) their own.
  const settleTargetMembers: GroupMember[] = splitMode === "full" ? allMembers : [callAnchorParticipant];
  const settleTargetIds = settleTargetMembers.map((m) => m.id);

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
  // (2026-12-08) to the whole combined group under 'full' mode, same
  // reasoning as confirm-card-payment's own identical check. Rescoped
  // (2026-12-20) to settleTargetIds under 'even' mode, so one group
  // member's own real, independent payment never blocks a fellow member's
  // own later, separate one.
  const { data: existingPaidShares, error: existingPaidError } = await admin
    .from("payment_participant_shares")
    .select("id")
    .in("participant_id", settleTargetIds)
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
  // comment for the full reasoning). ownerParticipant stands in for that
  // function's "caller": the one whose own percent-based tip is the only
  // one that counts under 'full' mode, and who alone covers a flat CUSTOM
  // amount under 'full' mode. (In 'full' mode callAnchorParticipant and
  // ownerParticipant are always the same row — call-waiter's 'full' branch
  // is unchanged — so this is only ever a real distinction under 'even'.)
  const preTipAmountByParticipantId = new Map<string, number>();
  for (const member of allMembers) {
    const isOwner = member.id === ownerParticipant.id;
    const memberLocked = componentsByParticipantId.get(member.id)?.locked ?? 0;
    const preTip = splitMode === "full" ? (isOwner ? combinedSubtotal : (componentsByParticipantId.get(member.id)?.poolable ?? 0) + memberLocked) : perSharePoolable + memberLocked;
    preTipAmountByParticipantId.set(member.id, preTip);
  }
  const tipPercent = typeof call.cash_tip_percent === "number" ? call.cash_tip_percent : null;
  const flatTipAmount = typeof call.cash_tip_amount === "number" ? call.cash_tip_amount : 0;
  const tipByParticipantId = new Map<string, number>();
  if (tipPercent !== null) {
    for (const member of allMembers) {
      const owesTip = splitMode !== "full" || member.id === ownerParticipant.id;
      tipByParticipantId.set(member.id, owesTip ? roundTipAmount(preTipAmountByParticipantId.get(member.id)! * (tipPercent / 100)) : 0);
    }
  } else if (flatTipAmount > 0) {
    if (splitMode === "full") {
      for (const member of allMembers) tipByParticipantId.set(member.id, member.id === ownerParticipant.id ? flatTipAmount : 0);
    } else {
      const perShareTip = flatTipAmount / allMembers.length;
      for (const member of allMembers) tipByParticipantId.set(member.id, perShareTip);
    }
  } else {
    for (const member of allMembers) tipByParticipantId.set(member.id, 0);
  }
  const totalTipAmount = Array.from(tipByParticipantId.values()).reduce((sum, t) => sum + t, 0);
  // The REAL amount this specific call settles (2026-12-20 fix for the bug
  // above) — the whole group's combined total under 'full' mode (unchanged:
  // callAnchorParticipant is always the owner there), or just
  // callAnchorParticipant's own slice under 'even' mode.
  const settleAmountDue = splitMode === "full" ? combinedSubtotal : (preTipAmountByParticipantId.get(callAnchorParticipant.id) ?? 0);
  const settleTipAmount = splitMode === "full" ? totalTipAmount : (tipByParticipantId.get(callAnchorParticipant.id) ?? 0);

  // Cash verification procedure, phase 1 (2026-12-19) — see this function's
  // own header comment. Re-validated here, AFTER the real amounts are known
  // server-side, never before: the declaration only proves WHO counted the
  // cash, not that what they counted matches reality.
  const { data: declaration, error: declarationError } = await admin
    .from("cash_payment_declarations")
    .select("id, waiter_call_id, verified_at, finalized_at, verified_staff_id")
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
  // Validated against settleAmountDue/settleTipAmount (2026-12-20), not the
  // whole group's combinedSubtotal/totalTipAmount — under 'even' mode this
  // call only ever settles callAnchorParticipant's own slice, so the cash
  // physically counted for it must match just that slice, not the group.
  const AMOUNT_EPSILON = 0.005;
  const billActualTotal = billCoinsAmount + billBillsAmount;
  const tipActualTotal = tipCoinsAmount + tipBillsAmount;
  const billMismatch = Math.abs(billActualTotal - settleAmountDue) > AMOUNT_EPSILON;
  const tipMismatch = Math.abs(tipActualTotal - settleTipAmount) > AMOUNT_EPSILON;

  // Cash-declaration discrepancy reporting (2026-12-27, explicit user
  // decision) — not every mismatch is equally serious. A bill mismatch is
  // critical (real revenue, not a tip) and still blocks below, exactly as
  // before. A tip-only mismatch is not critical and no longer blocks —
  // the real counted amount (tipActualTotal) is used instead of
  // settleTipAmount from here on. Both categories are always reported,
  // whichever path they take.
  if (billMismatch || tipMismatch) {
    const snapshot = await buildDiscrepancySnapshot(
      admin,
      restaurantId,
      call.session_id,
      waiterCallId,
      callSession.session_account_number,
      callAnchorParticipant,
      declaration.verified_staff_id,
    );
    if (billMismatch) {
      await recordOrUpdateBillDiscrepancy(admin, snapshot, settleAmountDue, billActualTotal);
    }
    if (tipMismatch) {
      await recordTipDiscrepancy(admin, snapshot, settleTipAmount, tipActualTotal);
    }
  }
  if (billMismatch) {
    return errorResponse("DECLARATION_AMOUNT_MISMATCH", "Coins + notes for the bill do not add up to the real amount due", 409);
  }
  const finalTipAmount = tipMismatch ? tipActualTotal : settleTipAmount;
  if (tipMismatch) {
    // Feeds straight into shareRows below (built from this same map) —
    // callAnchorParticipant.id is always the one non-zero entry
    // settleTipAmount itself was derived from (see that const's own
    // comment: the two are always the same row, in both split modes).
    tipByParticipantId.set(callAnchorParticipant.id, finalTipAmount);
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
      // being paid in cash). settleAmountDue/finalTipAmount (2026-12-20,
      // 2026-12-27) — the whole group's combined total under 'full' mode
      // (unchanged), or just callAnchorParticipant's own slice under
      // 'even' mode; finalTipAmount is the real counted tip, not
      // necessarily settleTipAmount, on a tip-only mismatch (see above).
      total_amount: settleAmountDue + finalTipAmount,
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

  // One share row per settleTargetMembers — just callAnchorParticipant in
  // both the common solo case AND, since 2026-12-20, every 'even'-mode
  // case (see settleTargetMembers' own comment above). tip_amount is the
  // real per-member figure computed above (2026-12-15 fix) — amount_due/
  // amount_paid stay food-only unconditionally, same "never derived from
  // another column" rule confirm-card-payment's own shareRows follows.
  const shareRows = settleTargetMembers.map((member) => {
    const isAnchor = member.id === ownerParticipant.id;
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
  // combined group under 'full' mode. Scoped to settleTargetIds, not
  // allMemberIds (2026-12-20) — under 'even' mode a fellow group member
  // who hasn't paid their own share yet is NOT done with their visit.
  const { error: leftError } = await admin.from("session_participants").update({ left_at: nowIso }).in("id", settleTargetIds);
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
  // even after this very payment settled the account. Proactively resolve
  // every OTHER still-open cash_payment call anchored to the exact same
  // individual (callAnchorParticipant.id, not the group owner — 2026-12-20:
  // a fellow group member's own separate, still-open cash call must stay
  // open, since nothing settled their own share here), since there is
  // genuinely nothing left to collect on any of callAnchorParticipant's own
  // duplicate calls either.
  //
  // Real bug, live report (2026-12-28, account #106674): this used to
  // filter `.neq("status", "resolved")`, matching 'open' AND 'cancelled' —
  // so a diner's own genuinely CANCELLED attempt (a real action, each one
  // possibly declaring a different tip%) got silently overwritten back to
  // 'resolved' the next time ANY real payment for this anchor went
  // through, as if it had been independently paid. ServiceScreen.tsx's
  // cash-declarations history then showed it as a real settled duplicate
  // instead of the cancelled attempt it actually was. The comment above
  // already only ever meant 'open' — restricted to match: a cancelled call
  // needs no cleanup here, it's already terminal and already correctly
  // excluded from every total (groupCashCallsByAccount's own
  // status !== 'cancelled' guard).
  const { error: siblingResolveError } = await admin
    .from("waiter_calls")
    .update({ status: "resolved", resolved_at: nowIso, resolved_by: callerStaffRow.id })
    .eq("call_type", "cash_payment")
    .eq("cash_payment_participant_id", callAnchorParticipant.id)
    .neq("id", waiterCallId)
    .eq("status", "open");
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
  // Excludes settleTargetIds, not the whole allMemberIds group (2026-12-20)
  // — under 'even' mode, a fellow group member who hasn't independently
  // paid their own share yet must still be found and correctly block the
  // close below.
  if (!isBarSession) {
    const { data: otherParticipants } = await admin
      .from("session_participants")
      .select("id")
      .eq("session_id", call.session_id)
      .not("id", "in", `(${settleTargetIds.join(",")})`);
    let everyoneElseSettled = true;
    for (const other of otherParticipants ?? []) {
      // 2026-12-08: swapped for the item-share-aware canonical function;
      // 2026-12-23: swapped again for the billing-group-aware wrapper —
      // same fix as confirm-card-payment's own identical loop (see that
      // file's own computeRealPayableAmount comment for the full story).
      const theirSubtotal = await computeRealPayableAmount(admin, call.session_id, other.id);
      if (theirSubtotal === null) {
        everyoneElseSettled = false;
        break;
      }
      if (theirSubtotal <= 0.005) continue;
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
        await createCashTipSweepCallIfNeeded(admin, call.session_id, callSession.table_id, "confirm-cash-payment");
      }
    }
  }

  // Same diner-facing "paid and closed" notification as confirm-card-
  // payment's own, sent to every settleTargetMembers row — the whole group
  // under 'full' mode (2026-12-08: a friend cash-covered needs the same
  // signal or they'd hit the "open visit" reminder loop the left_at fix
  // above exists to prevent), just callAnchorParticipant under 'even' mode
  // (2026-12-20) — a fellow group member who hasn't paid yet shouldn't be
  // told they have.
  const { data: restaurant } = await admin.from("restaurants").select("name").eq("id", restaurantId).maybeSingle();
  for (const member of settleTargetMembers) {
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

  // settleAmountDue/finalTipAmount (2026-12-20, 2026-12-27) — the real
  // amount this call actually settled (the whole group under 'full' mode,
  // unchanged; just callAnchorParticipant's own slice under 'even' mode),
  // not necessarily the whole group's combinedSubtotal/totalTipAmount;
  // finalTipAmount reflects what was really counted on a tip mismatch.
  return jsonResponse({ receipt_number: receiptNumber, amount: settleAmountDue + finalTipAmount, general_amount: settleAmountDue, tip_amount: finalTipAmount }, 200);
});
