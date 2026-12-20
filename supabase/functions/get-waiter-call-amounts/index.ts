// POST /functions/v1/get-waiter-call-amounts
// 2026-12-15, real feature — see 20261215130000_cash_payment_tip_capture.sql
// and confirm-cash-payment/index.ts's own matching comment for the full
// story: ServiceScreen.tsx's "קריאות שירות" table needs to show the general
// bill split from the tip, for every cash_payment call — because cash tips
// physically go into a separate tip box, not the till. waiter_calls itself
// carries no amount columns (just the free-text `reason` a diner's app
// composes client-side), so this is computed server-side here instead.
//
// Auth: an ACTIVE staff member with role 'waiter' OR 'manager' for the given
// restaurant (2026-12-19, real bug found live — doreli125@gmail.com's own
// staff row for this restaurant is 'manager', not 'waiter', so the original
// waiter-only gate below silently 403'd every single call from this
// function with no error surfaced anywhere in the UI, and ServiceScreen.tsx
// just kept showing "—" for both amount columns forever). This function
// only ever READS — never resolves a call or moves money, unlike
// confirm-cash-payment/resolve-waiter-call (still correctly waiter-only,
// unchanged) — a manager already sees equivalent or more sensitive
// per-diner totals elsewhere in this same dashboard (useAccounts.ts), so
// there is no new exposure in letting one view this too. 'kitchen' staff
// are still excluded — front-of-house cash/tip figures aren't their
// concern — calculate_participant_amount_components has no
// restaurant-scoping of its own to rely on, which is why this stays a
// dedicated staff-gated Edge Function rather than a plain RLS-backed client
// select.
//
// For a RESOLVED cash_payment call, the real recorded amounts (what was
// actually confirmed) are read back from payment_participant_shares via the
// payment that settled the anchor — exact, never recomputed.
//
// For a still-OPEN cash_payment call, both figures are computed live (the
// bill can still change until a waiter actually confirms): the general
// amount is the same combined poolable+locked sum confirm-cash-payment
// itself will charge; the tip is derived from the percent/flat figure
// call-waiter already persisted (cash_tip_percent/cash_tip_amount) — a
// PERCENT tip's group TOTAL always equals combinedSubtotal * percent/100
// regardless of split_mode (each member's own per-member share is a
// percentage of their own pre-tip amount, and those sum back to exactly
// that — see confirm-cash-payment's own tipByParticipantId for the
// per-member math this collapses from), so no per-member loop is needed
// just to preview the group total here. This preview can differ from the
// final confirmed figure by at most a few agorot (per-member rounding vs.
// rounding the total once) and if any order changes before confirmation —
// never the real settled record.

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

interface CallAmounts {
  generalAmount: number;
  tipAmount: number;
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
  const restaurantId = (rawBody as Record<string, unknown>)?.restaurant_id;
  if (typeof restaurantId !== "string" || restaurantId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: restaurant_id", 400);
  }

  const { data: callerStaffRow } = await admin
    .from("staff")
    .select("id")
    .eq("user_id", callerId)
    .eq("restaurant_id", restaurantId)
    .in("role", ["waiter", "manager"])
    .eq("is_active", true)
    .maybeSingle();
  if (!callerStaffRow) {
    return errorResponse("FORBIDDEN", "Only an active waiter or manager on this restaurant can view call amounts", 403);
  }

  const { data: calls, error: callsError } = await admin
    .from("waiter_calls")
    .select("id, status, session_id, cash_payment_participant_id, cash_tip_percent, cash_tip_amount, table_sessions!inner(restaurant_id)")
    .eq("call_type", "cash_payment")
    .eq("table_sessions.restaurant_id", restaurantId);
  if (callsError) {
    console.error("get-waiter-call-amounts: waiter_calls lookup failed", callsError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up cash-payment calls", 500);
  }

  const amounts: Record<string, CallAmounts> = {};

  for (const call of calls ?? []) {
    if (call.status === "resolved") {
      // The real recorded amounts — read back from the payment that
      // actually settled this call's anchor, never recomputed.
      const { data: anchorShare } = await admin
        .from("payment_participant_shares")
        .select("payment_id, payments!inner(session_id, payment_method)")
        .eq("participant_id", call.cash_payment_participant_id)
        .eq("payments.session_id", call.session_id)
        .eq("payments.payment_method", "cash")
        .eq("status", "paid")
        .limit(1)
        .maybeSingle();
      if (!anchorShare) continue;
      const { data: groupShares } = await admin
        .from("payment_participant_shares")
        .select("amount_due, tip_amount")
        .eq("payment_id", anchorShare.payment_id);
      const generalAmount = (groupShares ?? []).reduce((sum, s) => sum + Number(s.amount_due), 0);
      const tipAmount = (groupShares ?? []).reduce((sum, s) => sum + Number(s.tip_amount ?? 0), 0);
      amounts[call.id] = { generalAmount, tipAmount };
      continue;
    }

    // Still open — live preview. Same anchor + billed-to-anchor group shape
    // as confirm-cash-payment's own pre-payment computation.
    const { data: groupMembers } = await admin
      .from("session_participants")
      .select("id")
      .eq("session_id", call.session_id)
      .eq("billed_to_participant_id", call.cash_payment_participant_id);
    const memberIds: string[] = [call.cash_payment_participant_id, ...((groupMembers ?? []).map((m: { id: string }) => m.id))];

    let combinedSubtotal = 0;
    let anyFailed = false;
    for (const participantId of memberIds) {
      const { data: components, error: componentsError } = await admin
        .rpc("calculate_participant_amount_components", { p_participant_id: participantId })
        .maybeSingle();
      if (componentsError || !components) {
        anyFailed = true;
        break;
      }
      combinedSubtotal += Number(components.poolable_amount) + Number(components.item_share_locked_amount);
    }
    if (anyFailed) continue;

    const tipPercent = typeof call.cash_tip_percent === "number" ? call.cash_tip_percent : null;
    const flatTipAmount = typeof call.cash_tip_amount === "number" ? call.cash_tip_amount : 0;
    const tipAmount = tipPercent !== null ? Math.round(combinedSubtotal * (tipPercent / 100)) : flatTipAmount;
    amounts[call.id] = { generalAmount: combinedSubtotal, tipAmount };
  }

  return jsonResponse({ amounts }, 200);
});
