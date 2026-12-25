// POST /functions/v1/send-cash-verification-code
// 2026-12-19, real feature — phase 1 of the "cash declaration mechanism"
// (see 20261219100000_cash_payment_declarations.sql's own comment for the
// full story). First half of a two-step identity check that runs BEFORE
// confirm-cash-payment: a shared kiosk station where any staff member
// (not just waiter/manager — per the user's own explicit instruction, this
// is accountability for who physically counted the cash, independent of
// whichever account happens to be logged into the browser) types their own
// email, gets a one-time code, and types it back in verify-cash-
// verification-code to prove it's really them.
//
// Auth: the caller (whoever's logged into the kiosk's browser) must be an
// ACTIVE staff member of restaurant_id, any role — just an anti-abuse gate
// so an unrelated account can't spam-trigger OTP emails through this
// function. This is NOT the identity being verified; it never touches
// confirm-cash-payment's own waiter/manager gate, which is unchanged.
//
// Sends via Supabase Auth's own signInWithOtp (type 'email'/magic-link —
// see supabase/config.toml's own comment on reusing that email type purely
// for its {{ .Token }} code), through a THROWAWAY client created fresh
// inside this request and discarded at the end of it. Deliberately never
// done on the real browser's own Supabase client: that would silently
// replace whoever is logged into the browser with the verified staff
// member's own session the moment verifyOtp succeeds later. shouldCreateUser
// is false — a typo'd or non-staff email never gets a new account created,
// and find_active_staff_by_email below already blocks sending anything
// unless the email matches a real, active staff row for this restaurant.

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
  if (typeof restaurantId !== "string" || restaurantId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: restaurant_id", 400);
  }
  if (typeof waiterCallId !== "string" || waiterCallId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: waiter_call_id", 400);
  }
  if (typeof email !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: email", 400);
  }

  const { data: callerStaffRow } = await admin
    .from("staff")
    .select("id")
    .eq("user_id", callerId)
    .eq("restaurant_id", restaurantId)
    .eq("is_active", true)
    .maybeSingle();
  if (!callerStaffRow) {
    return errorResponse("FORBIDDEN", "Only an active staff member on this restaurant can request a verification code", 403);
  }

  // Fail fast, before sending any email, if the call itself isn't a valid
  // target — same shape of check verify-cash-verification-code repeats
  // independently right before it writes the declaration row.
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
  // never a separate one.
  if ((call.call_type !== "cash_payment" && call.call_type !== "cash_tip_sweep") || call.status === "resolved") {
    return errorResponse("NOT_A_PENDING_CASH_PAYMENT_CALL", "This call is not an open cash-payment request", 409);
  }

  const { data: targetStaff, error: targetStaffError } = await admin.rpc("find_active_staff_by_email", { p_restaurant_id: restaurantId, p_email: email }).maybeSingle();
  if (targetStaffError) {
    console.error("send-cash-verification-code: find_active_staff_by_email failed", targetStaffError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up the staff member", 500);
  }
  if (!targetStaff) {
    return errorResponse("STAFF_NOT_FOUND", "No active staff member with this email was found for this restaurant", 404);
  }

  // Throwaway client, never the real browser's own — see this function's
  // own header comment for why.
  const throwaway = createClient(supabaseUrl, anonKey);
  const { error: otpError } = await throwaway.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (otpError) {
    console.error("send-cash-verification-code: signInWithOtp failed", otpError);
    return errorResponse("SEND_CODE_FAILED", "Failed to send the verification code", 500);
  }

  return jsonResponse({ sent: true }, 200);
});
