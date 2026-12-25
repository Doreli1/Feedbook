// POST /functions/v1/verify-cash-verification-code
// 2026-12-19, real feature — second half of the identity-verification step
// send-cash-verification-code starts (see that function's own header
// comment, and 20261219100000_cash_payment_declarations.sql's for the full
// story). Verifies the 6-digit code against Supabase Auth itself (never a
// custom OTP store), then writes the cash_payment_declarations row that
// records WHO physically counted this cash — independent of, and in
// addition to, whichever account is logged into the kiosk's browser.
//
// Auth: same "any active staff member of this restaurant" gate as
// send-cash-verification-code — the kiosk's own logged-in session, not the
// identity being verified here.
//
// verifyOtp runs through a THROWAWAY client created fresh inside this
// request, exactly like the send step — never the real browser's own
// client, which would otherwise silently adopt the verified staff member's
// session. The resulting session/tokens are read once (to resolve
// data.user.id) and then simply never used again; nothing is returned to
// the caller but the staff member's own name and a new declaration id.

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
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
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
  const restaurantId = body?.restaurant_id;
  const waiterCallId = body?.waiter_call_id;
  const email = body?.email;
  const code = body?.code;
  if (typeof restaurantId !== "string" || restaurantId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: restaurant_id", 400);
  }
  if (typeof waiterCallId !== "string" || waiterCallId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: waiter_call_id", 400);
  }
  if (typeof email !== "string" || email === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: email", 400);
  }
  if (typeof code !== "string" || code === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: code", 400);
  }

  const { data: callerStaffRow } = await admin
    .from("staff")
    .select("id")
    .eq("user_id", callerId)
    .eq("restaurant_id", restaurantId)
    .eq("is_active", true)
    .maybeSingle();
  if (!callerStaffRow) {
    return errorResponse("FORBIDDEN", "Only an active staff member on this restaurant can verify a code", 403);
  }

  const { data: call, error: callError } = await admin
    .from("waiter_calls")
    .select("id, status, call_type, table_sessions!inner(restaurant_id)")
    .eq("id", waiterCallId)
    .eq("table_sessions.restaurant_id", restaurantId)
    .maybeSingle();
  if (callError || !call) {
    return errorResponse("NOT_FOUND", "Waiter call not found for this restaurant", 404);
  }
  // Widened (2026-12-20) to also accept 'cash_tip_sweep' — see
  // 20261220150000_cash_tip_sweep.sql's own comment: the new table-wide
  // cash-tip-sweep call reuses this exact same identity-verification step,
  // never a separate one. Which declarations table the row below goes into
  // branches on call_type right after.
  if ((call.call_type !== "cash_payment" && call.call_type !== "cash_tip_sweep") || call.status === "resolved") {
    return errorResponse("NOT_A_PENDING_CASH_PAYMENT_CALL", "This call is not an open cash-payment request", 409);
  }

  // Throwaway client, never the real browser's own — see this function's
  // own header comment for why.
  const throwaway = createClient(supabaseUrl, anonKey);
  const { data: verifyData, error: verifyError } = await throwaway.auth.verifyOtp({ email, token: code, type: "email" });
  if (verifyError || !verifyData?.user) {
    return errorResponse("INVALID_CODE", "The verification code is incorrect or has expired", 400);
  }
  const verifiedUserId = verifyData.user.id;

  // Re-checked independently of send-cash-verification-code's own email
  // lookup (defense in depth — the two functions never trust each other's
  // prior check).
  const { data: targetStaff, error: targetStaffError } = await admin.rpc("find_active_staff_by_user_id", { p_restaurant_id: restaurantId, p_user_id: verifiedUserId }).maybeSingle();
  if (targetStaffError) {
    console.error("verify-cash-verification-code: find_active_staff_by_user_id failed", targetStaffError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up the staff member", 500);
  }
  if (!targetStaff) {
    return errorResponse("STAFF_NOT_FOUND", "This verified account is not an active staff member of this restaurant", 403);
  }

  // Branches by call_type (2026-12-20) — a real 'cash_payment' declaration
  // goes into cash_payment_declarations exactly as before (untouched); the
  // new 'cash_tip_sweep' call's declaration goes into the SEPARATE
  // cash_tip_sweep_declarations table instead (explicit user decision to
  // keep the two flows' data fully apart) — same row shape either way at
  // this step (the coins/notes breakdown is filled in later, by whichever
  // of confirm-cash-payment/confirm-cash-tip-sweep actually finalizes it).
  const declarationTable = call.call_type === "cash_tip_sweep" ? "cash_tip_sweep_declarations" : "cash_payment_declarations";
  const { data: declaration, error: insertError } = await admin
    .from(declarationTable)
    .insert({ waiter_call_id: waiterCallId, restaurant_id: restaurantId, verified_staff_id: targetStaff.staff_id })
    .select("id")
    .single();
  if (insertError || !declaration) {
    console.error("verify-cash-verification-code: declaration insert failed", insertError);
    return errorResponse("INTERNAL_ERROR", "Failed to record the verified identity", 500);
  }

  const staffFullName = [targetStaff.first_name, targetStaff.last_name].filter(Boolean).join(" ");
  return jsonResponse({ declaration_id: declaration.id, staff_full_name: staffFullName }, 200);
});
