// POST /functions/v1/cancel-waiter-call
// Real feature (2026-12-23, explicit user request) — see
// 20261223100000_cash_declaration_cancel_and_edit.sql's own header comment
// for the full story. Voids a mistaken/no-longer-needed OPEN
// cash_payment/cash_tip_sweep call — never a 'general' service call (those
// stay resolve-only; this is deliberately scoped to ServiceScreen.tsx's own
// "הצהרת מזומנים" tab) and never an already-resolved one (that already
// created a real payment — nothing here reverses it). Sets
// status='cancelled', cancelled_at, cancelled_by — never deletes the row,
// since the user explicitly wants every cash declaration kept for
// documentation.
//
// Waiter OR manager (2026-12-23 correction, explicit user decision) — was
// manager-only at first, then explicitly widened: a live example given —
// a diner who chose cash then changes their mind to card needs their
// stale open cash_payment call voided right away, with no need for a
// manager's approval. Same gate as resolve-waiter-call's own. Editing a
// declaration's reason text (edit-waiter-call-reason) stays manager-only
// — the user only widened cancel, not edit.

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
  const waiterCallId = (rawBody as Record<string, unknown>)?.waiter_call_id;
  if (typeof waiterCallId !== "string" || waiterCallId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: waiter_call_id", 400);
  }

  const { data: call, error: callError } = await admin
    .from("waiter_calls")
    .select("id, status, call_type, session_id, table_sessions!inner(restaurant_id)")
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
    return errorResponse("FORBIDDEN", "Only an active waiter or manager on this restaurant can cancel a cash declaration", 403);
  }

  if (call.call_type !== "cash_payment" && call.call_type !== "cash_tip_sweep") {
    return errorResponse("NOT_A_CASH_DECLARATION", "Only a cash declaration call can be cancelled", 409);
  }
  if (call.status === "resolved") {
    return errorResponse("ALREADY_RESOLVED", "An already-resolved cash declaration cannot be cancelled", 409);
  }
  if (call.status === "cancelled") {
    return errorResponse("ALREADY_CANCELLED", "This cash declaration was already cancelled", 409);
  }

  const { data: updated, error: updateError } = await admin
    .from("waiter_calls")
    .update({ status: "cancelled", cancelled_at: new Date().toISOString(), cancelled_by: callerStaffRow.id })
    .eq("id", waiterCallId)
    .select("id, status, cancelled_at")
    .single();
  if (updateError || !updated) {
    console.error("cancel-waiter-call update failed", updateError);
    return errorResponse("INTERNAL_ERROR", "Failed to cancel the call", 500);
  }

  return jsonResponse({ waiter_call: updated }, 200);
});
