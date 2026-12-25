// POST /functions/v1/edit-waiter-call-reason
// Real feature (2026-12-23, explicit user request) — see
// 20261223100000_cash_declaration_cancel_and_edit.sql's own header comment.
// Corrects the free-text `reason` on an OPEN cash_payment/cash_tip_sweep
// call (ServiceScreen.tsx's own "הצהרת מזומנים" tab) — never a 'general'
// call, never an already-resolved/cancelled one. The declared amounts
// themselves are deliberately NOT editable here: a cash_payment call's
// amount is a live, server-computed preview (see get-waiter-call-amounts/
// index.ts's own comment) with nothing stored to edit, and a
// cash_tip_sweep call's amount is frozen at creation from already-settled
// payment rows — editing it to an arbitrary figure would desync it from
// the real underlying payments it represents.
//
// Waiter OR manager (2026-12-23 correction, explicit user decision, same
// day as cancel-waiter-call's own identical widening) — started
// manager-only, then explicitly widened: a waiter who simply mistyped/
// mixed up the free-text details while filing the call needs to fix it
// themselves, no manager approval needed for a plain typo. Same gate as
// cancel-waiter-call and resolve-waiter-call.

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
  if (typeof reason !== "string") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: reason", 400);
  }
  const trimmedReason = reason.trim();
  if (trimmedReason === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "reason cannot be empty", 400);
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
    return errorResponse("FORBIDDEN", "Only an active waiter or manager on this restaurant can edit a cash declaration", 403);
  }

  if (call.call_type !== "cash_payment" && call.call_type !== "cash_tip_sweep") {
    return errorResponse("NOT_A_CASH_DECLARATION", "Only a cash declaration call can be edited", 409);
  }
  if (call.status !== "open") {
    return errorResponse("NOT_OPEN", "Only an open cash declaration can be edited", 409);
  }

  const { data: updated, error: updateError } = await admin
    .from("waiter_calls")
    .update({ reason: trimmedReason })
    .eq("id", waiterCallId)
    .select("id, reason")
    .single();
  if (updateError || !updated) {
    console.error("edit-waiter-call-reason update failed", updateError);
    return errorResponse("INTERNAL_ERROR", "Failed to edit the call", 500);
  }

  return jsonResponse({ waiter_call: updated }, 200);
});
