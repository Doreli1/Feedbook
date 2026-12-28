// POST /functions/v1/call-waiter
// API Specification §10.1 — App Flow §3.6
//
// Auth: any signed-in registered session participant. waiter_calls' own RLS
// already permits a participant to insert directly (for all, scoped via
// current_participant_session_ids()), but this project's convention wraps
// every diner-facing mutation in an Edge Function regardless (join-session,
// scan-qr, place-order) — kept here too so table_id is resolved server-side
// from the session rather than trusted from the client, which doesn't
// necessarily have it cached at this point in the flow.
//
// Optional `call_type: 'cash_payment'` (2026-11-08, real feature — see
// 20261108100000_cash_payment_confirmation.sql) marks this call as the
// diner's own request to pay by cash, selected on the mobile app's bill-
// summary screen; any other/missing value is the plain 'general' call this
// function has always made. ServiceScreen.tsx (Web Admin) shows a
// cash-payment call with a distinct badge and action
// (confirm-cash-payment, not the generic resolve-waiter-call).
//
// Optional `tip_percent`/`tip_amount` (2026-12-15, real feature — see
// 20261215130000_cash_payment_tip_capture.sql) — only meaningful alongside
// `call_type: 'cash_payment'`; captures the diner's own tip choice on
// bill-summary.tsx at the moment they file the request, the same
// tip_percent/tip_amount duality confirm-card-payment's request body
// already has (a PERCENT chip vs. a CUSTOM typed ₪ figure — see that
// function's own comment). Without this, confirm-cash-payment has no way
// to know the diner's intended tip by the time a waiter actually confirms
// the payment — see that function's own comment for how it's used.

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

  const sessionId = body?.session_id;
  if (typeof sessionId !== "string" || sessionId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: session_id", 400);
  }
  const reason = body?.reason;
  if (reason !== undefined && reason !== null && typeof reason !== "string") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Invalid field: reason", 400);
  }
  // call_type (2026-11-08, real feature, not a cosmetic tag): any value
  // other than the literal 'cash_payment' is treated as 'general' — never
  // trusted blindly from the client either way. cash_payment_participant_id
  // is never taken from the request body: it's resolved below the same way
  // it already is for the RLS-equivalent check, so there is no way for one
  // diner to file a cash-payment request that names someone else at the
  // table.
  const callType = body?.call_type === "cash_payment" ? "cash_payment" : "general";

  // Same validation shape as confirm-card-payment's own tip_percent/
  // tip_amount parsing — only ever stored when this is actually a
  // cash-payment call (see the insert below).
  const rawTipPercent = body?.tip_percent;
  const tipPercent =
    typeof rawTipPercent === "number" && Number.isFinite(rawTipPercent) && rawTipPercent >= 0 && rawTipPercent <= 100 ? rawTipPercent : null;
  const rawTipAmount = body?.tip_amount;
  const tipAmount = typeof rawTipAmount === "number" && Number.isFinite(rawTipAmount) && rawTipAmount >= 0 ? rawTipAmount : null;

  // Caller must actually be a participant of this session — same pattern as
  // place-order's participant check.
  const { data: participant, error: participantError } = await admin
    .from("session_participants")
    .select("id, billed_to_participant_id")
    .eq("session_id", sessionId)
    .eq("user_id", callerId)
    .maybeSingle();
  if (participantError || !participant) {
    return errorResponse("FORBIDDEN", "Caller is not a participant of this session", 403);
  }
  // "Split this item with table-mates" Phase 2 (2026-12-08, real bug found
  // while building confirm-cash-payment's own group-settlement fix): a
  // dependent (billed_to_participant_id set) requesting cash payment used
  // to file the call against their own literal row — but confirm-cash-
  // payment used to always settle the GROUP ANCHOR (the owner), same as
  // confirm-card-payment used to, so a dependent's own cash request never
  // reached their real combined account at all under 'full' mode.
  //
  // Real bug found live 2026-12-20 (account #306126, follow-up): anchoring
  // EVERY dependent's cash request at the owner was only ever correct under
  // 'full' mode (the owner explicitly covers everyone). Under 'even' mode,
  // each member is supposed to pay their own equal share independently —
  // see confirm-card-payment/confirm-cash-payment's own 2026-12-20 fix
  // comments — so a dependent's own cash request must anchor at THEMSELVES,
  // not the owner, or a waiter confirming it would settle the whole group
  // instead of just this one diner. Only matters when the caller IS a
  // dependent: when they're the owner, the anchor is always their own id
  // either way.
  let cashPaymentAnchorId = participant.id;
  if (callType === "cash_payment" && participant.billed_to_participant_id) {
    const { data: ownerRow } = await admin
      .from("session_participants")
      .select("account_split_mode")
      .eq("id", participant.billed_to_participant_id)
      .maybeSingle();
    const ownerSplitMode = ownerRow?.account_split_mode === "full" ? "full" : "even";
    cashPaymentAnchorId = ownerSplitMode === "full" ? participant.billed_to_participant_id : participant.id;
  }

  const { data: session, error: sessionError } = await admin
    .from("table_sessions")
    .select("id, table_id, status")
    .eq("id", sessionId)
    .maybeSingle();
  if (sessionError || !session || session.status !== "open") {
    return errorResponse("SESSION_NOT_OPEN", "Cannot call a server for a closed table", 409);
  }

  // Real gap found live (2026-12-19, screenshot report) — nothing ever
  // stopped the same anchor (cashPaymentAnchorId, resolved above — this
  // already covers every member of a combined personal account, not just
  // the literal caller) from filing a SECOND cash-payment request while an
  // earlier one is still open/acknowledged: ServiceScreen.tsx ended up
  // showing two separate "תשלום במזומן" rows for the exact same account,
  // each with its own (possibly different) declared tip. confirm-cash-
  // payment's own existing-paid guard only ever catches a SECOND call after
  // the FIRST has already been confirmed — it does nothing while both are
  // still merely open. Rejected here instead, at the source, the same way
  // every other "this is already in motion" case in this app is — the
  // client treats this exact code as a soft success (see
  // CallWaiterButton.tsx's own handlePress), since a diner who re-taps
  // "בצעו תשלום" genuinely already has a request on file; nothing was lost.
  if (callType === "cash_payment") {
    // status = 'open' specifically, not merely != 'resolved' (real bug
    // found 2026-12-27 while adding the diner's own cancel action,
    // cancel-cash-payment-request/index.ts): a 'cancelled' call would
    // otherwise still match here and permanently block this same account
    // from ever filing a new cash-payment request again for the rest of
    // the visit — this check predates 'cancelled' being reachable from a
    // diner's own action at all (it used only to result from a rare,
    // staff-mediated cancel), so that case was never actually intended.
    const { data: existingCall } = await admin
      .from("waiter_calls")
      .select("id")
      .eq("call_type", "cash_payment")
      .eq("cash_payment_participant_id", cashPaymentAnchorId)
      .eq("status", "open")
      .limit(1)
      .maybeSingle();
    if (existingCall) {
      return jsonResponse(
        { error: { code: "CASH_PAYMENT_ALREADY_PENDING", message: "A cash-payment request for this account is already open" }, waiter_call_id: existingCall.id },
        409,
      );
    }
  }

  const { data: waiterCall, error: insertError } = await admin
    .from("waiter_calls")
    .insert({
      session_id: sessionId,
      table_id: session.table_id,
      reason: (reason as string | null) ?? null,
      call_type: callType,
      cash_payment_participant_id: callType === "cash_payment" ? cashPaymentAnchorId : null,
      cash_tip_percent: callType === "cash_payment" ? tipPercent : null,
      cash_tip_amount: callType === "cash_payment" ? tipAmount : null,
    })
    .select("id, status, created_at")
    .single();

  if (insertError || !waiterCall) {
    console.error("call-waiter insert failed", insertError);
    return errorResponse("INTERNAL_ERROR", "Failed to call a server", 500);
  }

  return jsonResponse({ waiter_call: waiterCall }, 201);
});
