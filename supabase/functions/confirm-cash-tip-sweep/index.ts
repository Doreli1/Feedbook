// POST /functions/v1/confirm-cash-tip-sweep
// 2026-12-20, real feature — see 20261220150000_cash_tip_sweep.sql's own
// comment, and confirm-card-payment/index.ts's own createCashTipSweepCall
// IfNeeded for the full story. A 'cash_tip_sweep' waiter call is created
// automatically (never by a diner) once a table session fully closes with
// some still-unverified cash tip left over from a CARD payment
// (tipGivenInCash) — the one case the EXISTING "diner pays the whole bill
// in cash" flow (call-waiter -> confirm-cash-payment) never covered at all.
// This function is this new call's own confirm step, deliberately separate
// from confirm-cash-payment (different data shape, and the existing flow's
// own table/function must stay completely untouched per explicit user
// decision):
//
// - There is no per-diner settlement left to do here — every diner at the
//   table already paid their own share and was already notified by
//   whichever of confirm-card-payment/confirm-cash-payment actually settled
//   them. This call is pure physical-cash reconciliation: the waiter
//   already has this cash in hand (it was handed over at the table,
//   outside the app, same as every cash tip always has been) and is simply
//   declaring the one consolidated total now that the whole table is done.
//   So, unlike confirm-cash-payment: no payments row, no payment_
//   participant_shares, no left_at update, no table_sessions touch, no
//   diner-facing notification.
// - The real amount is the call's own FROZEN cash_tip_sweep_amount (set at
//   creation from already-settled, immutable payment rows) — never
//   recomputed here, there is nothing left that could change it.
//
// Auth: same active waiter/manager gate as confirm-cash-payment.
//
// Cash verification procedure (2026-12-19/20) — same two-step identity
// check as the existing cash-payment flow (send/verify-cash-verification-
// code, both now widened to also accept call_type='cash_tip_sweep'), but
// writing into the SEPARATE cash_tip_sweep_declarations table, with ONE
// consolidated coins/notes pair (explicit user decision — a waiter
// collecting accumulated cash from several diners' card payments declares
// one combined total, never a declaration per diner).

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
  const coinsAmountRaw = body?.coins_amount;
  const billsAmountRaw = body?.bills_amount;
  if (typeof coinsAmountRaw !== "number" || !Number.isFinite(coinsAmountRaw) || coinsAmountRaw < 0) {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: coins_amount", 400);
  }
  if (typeof billsAmountRaw !== "number" || !Number.isFinite(billsAmountRaw) || billsAmountRaw < 0) {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: bills_amount", 400);
  }
  const coinsAmount = coinsAmountRaw;
  const billsAmount = billsAmountRaw;

  const { data: call, error: callError } = await admin
    .from("waiter_calls")
    .select("id, status, call_type, session_id, cash_tip_sweep_amount, table_sessions!inner(restaurant_id)")
    .eq("id", waiterCallId)
    .maybeSingle();
  if (callError || !call) {
    return errorResponse("NOT_FOUND", "Waiter call not found", 404);
  }
  const restaurantId = (call.table_sessions as unknown as { restaurant_id: string }).restaurant_id;

  const { data: callerStaffRow } = await admin
    .from("staff")
    .select("id")
    .eq("user_id", callerId)
    .eq("restaurant_id", restaurantId)
    .in("role", ["waiter", "manager"])
    .eq("is_active", true)
    .maybeSingle();
  if (!callerStaffRow) {
    return errorResponse("FORBIDDEN", "Only an active waiter or manager on this restaurant can confirm a cash-tip sweep", 403);
  }

  if (call.call_type !== "cash_tip_sweep") {
    return errorResponse("NOT_A_CASH_TIP_SWEEP_CALL", "This call is not a cash-tip-sweep request", 409);
  }
  if (call.status === "resolved") {
    return errorResponse("ALREADY_RESOLVED", "This call has already been resolved", 409);
  }

  const { data: declaration, error: declarationError } = await admin
    .from("cash_tip_sweep_declarations")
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
  // Same 30-minute validity window as confirm-cash-payment's own identical
  // check.
  const DECLARATION_VALIDITY_MINUTES = 30;
  const declarationAgeMinutes = (Date.now() - new Date(declaration.verified_at).getTime()) / 60000;
  if (declarationAgeMinutes > DECLARATION_VALIDITY_MINUTES) {
    return errorResponse("DECLARATION_EXPIRED", "This verification has expired — please verify identity again", 409);
  }

  // Duplicate-sweep merge (2026-12-23, explicit user request) — the Web
  // Admin's ServiceScreen.tsx now displays every still-OPEN cash_tip_sweep
  // call for the same billing account as ONE merged row with a summed
  // amount (see mergeCashTipSweepDuplicates's own comment for why
  // duplicates exist at all — a now-fixed session-close race, not an
  // ongoing pattern), and only ever sends this function the oldest/
  // representative call's id. So the real amount to validate against, and
  // to resolve, is every still-open 'cash_tip_sweep' call on this SAME
  // session — not just this one row — otherwise a waiter who hands over
  // the full combined cash would have it validated against only one of the
  // two frozen amounts and get a false DECLARATION_AMOUNT_MISMATCH, and the
  // sibling call would be left open forever with nothing left to collect
  // for it.
  const { data: siblingCalls, error: siblingsError } = await admin
    .from("waiter_calls")
    .select("id, cash_tip_sweep_amount")
    .eq("session_id", call.session_id)
    .eq("call_type", "cash_tip_sweep")
    .eq("status", "open");
  if (siblingsError) {
    return errorResponse("INTERNAL_ERROR", "Failed to look up related cash-tip-sweep calls", 500);
  }
  const callGroup = siblingCalls && siblingCalls.length > 0 ? siblingCalls : [{ id: waiterCallId, cash_tip_sweep_amount: call.cash_tip_sweep_amount }];
  const sweepAmount = callGroup.reduce((sum, c) => sum + Number(c.cash_tip_sweep_amount), 0);
  const AMOUNT_EPSILON = 0.005;
  if (Math.abs(coinsAmount + billsAmount - sweepAmount) > AMOUNT_EPSILON) {
    return errorResponse("DECLARATION_AMOUNT_MISMATCH", "Coins + notes do not add up to the real swept amount", 409);
  }

  const nowIso = new Date().toISOString();

  const { error: declarationFinalizeError } = await admin
    .from("cash_tip_sweep_declarations")
    .update({ coins_amount: coinsAmount, bills_amount: billsAmount, finalized_at: nowIso })
    .eq("id", declarationId);
  if (declarationFinalizeError) {
    console.error("confirm-cash-tip-sweep: declaration finalize failed", declarationFinalizeError);
  }

  const { error: resolveError } = await admin
    .from("waiter_calls")
    .update({ status: "resolved", resolved_at: nowIso, resolved_by: callerStaffRow.id })
    .in(
      "id",
      callGroup.map((c) => c.id),
    );
  if (resolveError) {
    console.error("confirm-cash-tip-sweep: waiter_calls resolve failed", resolveError);
    return errorResponse("INTERNAL_ERROR", "Failed to resolve the call", 500);
  }

  return jsonResponse({ amount: sweepAmount }, 200);
});
