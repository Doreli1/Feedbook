// POST /functions/v1/cancel-cash-payment-request
//
// Diner-initiated cancellation of their OWN still-open cash-payment request
// (2026-12-27, explicit user request, live report) — the mobile app's
// bill-summary.tsx shows a real-time pending screen once "מזומן" is
// confirmed; this is its "ביטול" action. Deliberately separate from
// cancel-waiter-call/index.ts (staff-only, waiter or manager) rather than
// widening that function's own role gate: the two are reached from
// completely different screens/callers, and keeping them apart means
// neither one's authorization logic has to reason about the other's
// caller shape.
//
// Scope, matching cancel-waiter-call's own: only an OPEN cash_payment call
// (never cash_tip_sweep — that one has no single owning diner,
// cash_payment_participant_id is always null for it — and never an
// already-resolved one, since a real payment already exists by then).
// Also voids any still-unfinalized cash_payment_declarations row for this
// call (per the user's own words: "שיבטל את ההצהרה בצד צוות המסעדה") —
// staff may already be mid-verification; nothing has been finalized yet,
// so there is nothing to reverse other than the in-progress record itself.
//
// Documentation (explicit user request: "בהתאמה עם תיעוד והערה מותאמת"):
// cancelled_by_participant_id (not cancelled_by — that column is FK'd to
// staff(id) and can't represent a diner, see this migration's own
// comment: 20261227210000_cash_payment_request_diner_cancel.sql) plus a
// server-written cancellation_note combining the diner's own chosen
// reason with a fixed explanatory prefix, so a later read of this row
// never has to guess who cancelled it or why.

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
  const reason = body?.reason;
  if (typeof reason !== "string" || reason.trim() === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: reason", 400);
  }

  const { data: call, error: callError } = await admin
    .from("waiter_calls")
    .select("id, status, call_type, cash_payment_participant_id")
    .eq("id", waiterCallId)
    .maybeSingle();
  if (callError || !call) {
    return errorResponse("NOT_FOUND", "Request not found", 404);
  }
  if (call.call_type !== "cash_payment" || !call.cash_payment_participant_id) {
    return errorResponse("NOT_A_CASH_PAYMENT_REQUEST", "Only a diner's own cash-payment request can be cancelled this way", 409);
  }
  if (call.status === "resolved") {
    return errorResponse("ALREADY_RESOLVED", "This payment has already been confirmed and can no longer be cancelled", 409);
  }
  if (call.status === "cancelled") {
    return errorResponse("ALREADY_CANCELLED", "This request was already cancelled", 409);
  }

  // Caller must own the anchored participant — either directly, or as a
  // dependent sharing that same combined account (billed_to_participant_id
  // pointing at it) — the same two shapes call-waiter/index.ts's own
  // cashPaymentAnchorId resolution can produce. Never trusts a
  // client-supplied participant id. Resolves the caller's OWN participant
  // row either way (not the anchor's), so cancellation is attributed to
  // whoever actually acted, even when they're a dependent, not the owner.
  const { data: callerParticipant } = await admin
    .from("session_participants")
    .select("id")
    .eq("user_id", callerId)
    .or(`id.eq.${call.cash_payment_participant_id},billed_to_participant_id.eq.${call.cash_payment_participant_id}`)
    .maybeSingle();
  if (!callerParticipant) {
    return errorResponse("FORBIDDEN", "Caller does not own this cash-payment request", 403);
  }

  // Voids any still-unfinalized declaration for this call (per the user's
  // own request) — a finalized one can't exist here anyway, since that
  // would have already flipped call.status to 'resolved' above.
  const { error: declarationDeleteError } = await admin
    .from("cash_payment_declarations")
    .delete()
    .eq("waiter_call_id", waiterCallId)
    .is("finalized_at", null);
  if (declarationDeleteError) {
    console.error("cancel-cash-payment-request declaration cleanup failed", declarationDeleteError);
    return errorResponse("INTERNAL_ERROR", "Failed to cancel the request", 500);
  }

  const cancellationNote = `בוטל ע"י הסועד דרך האפליקציה לפני אישור התשלום. סיבה: ${reason.trim()}`;
  const { data: updated, error: updateError } = await admin
    .from("waiter_calls")
    .update({
      status: "cancelled",
      cancelled_at: new Date().toISOString(),
      cancelled_by_participant_id: callerParticipant.id,
      cancellation_note: cancellationNote,
    })
    .eq("id", waiterCallId)
    .select("id, status, cancelled_at")
    .single();
  if (updateError || !updated) {
    console.error("cancel-cash-payment-request update failed", updateError);
    return errorResponse("INTERNAL_ERROR", "Failed to cancel the request", 500);
  }

  return jsonResponse({ waiter_call: updated }, 200);
});
