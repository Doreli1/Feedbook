// POST /functions/v1/check-cash-account-verification
// 2026-12-24, real feature, explicit user request — "שכל אימות של עובד
// לאישור להצהרות מזומנים תתבצע פעם אחת פר מספר חשבון כללי": if a staff
// member already proved their identity (send/verify-cash-verification-code)
// for ANY cash_payment/cash_tip_sweep call on the SAME billing account
// within the last 30 minutes (same window as a declaration's own validity —
// confirm-cash-payment/confirm-cash-tip-sweep's own DECLARATION_VALIDITY_
// MINUTES), every other pending record on that same account can skip
// straight to the coins/notes breakdown for the rest of that window,
// without re-sending/re-entering a code. CashVerificationModal.tsx calls
// this once, right when it opens for any call, before ever showing the
// email step.
//
// Deliberately does NOT skip the amount-entry step itself — only the
// identity check. The actual cash still has to be counted and confirmed
// per record (confirm-cash-payment/confirm-cash-tip-sweep), since each
// record's own amount differs; this function only ever creates an
// UNFINALIZED declaration (finalized_at/breakdown columns left null), the
// exact same shape verify-cash-verification-code itself produces.
//
// Auth: same "any active staff member of this restaurant" gate as
// send/verify-cash-verification-code — this never widens who may actually
// finalize a payment (confirm-cash-payment/confirm-cash-tip-sweep's own
// waiter/manager gate is untouched).

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.112.4";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

// Same window as confirm-cash-payment/confirm-cash-tip-sweep's own
// DECLARATION_VALIDITY_MINUTES — the account-wide exemption is anchored to
// the ORIGINAL verification's own timestamp (never slid forward on reuse),
// so it naturally expires at the same moment a lone declaration would.
const DECLARATION_VALIDITY_MINUTES = 30;

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function errorResponse(code: string, message: string, status: number) {
  return jsonResponse({ error: { code, message } }, status);
}

interface DeclarationRow {
  id: string;
  verified_staff_id: string;
  verified_at: string;
  finalized_at: string | null;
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
  const restaurantId = body?.restaurant_id;
  const waiterCallId = body?.waiter_call_id;
  if (typeof restaurantId !== "string" || restaurantId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: restaurant_id", 400);
  }
  if (typeof waiterCallId !== "string" || waiterCallId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: waiter_call_id", 400);
  }

  const { data: callerStaffRow } = await admin
    .from("staff")
    .select("id")
    .eq("user_id", callerId)
    .eq("restaurant_id", restaurantId)
    .eq("is_active", true)
    .maybeSingle();
  if (!callerStaffRow) {
    return errorResponse("FORBIDDEN", "Only an active staff member on this restaurant can check a verification", 403);
  }

  const { data: call, error: callError } = await admin
    .from("waiter_calls")
    .select("id, status, call_type, session_id, table_sessions!inner(restaurant_id)")
    .eq("id", waiterCallId)
    .eq("table_sessions.restaurant_id", restaurantId)
    .maybeSingle();
  if (callError || !call) {
    return errorResponse("NOT_FOUND", "Waiter call not found for this restaurant", 404);
  }
  if ((call.call_type !== "cash_payment" && call.call_type !== "cash_tip_sweep") || call.status === "resolved") {
    return errorResponse("NOT_A_PENDING_CASH_PAYMENT_CALL", "This call is not an open cash-payment request", 409);
  }

  const declarationTable = call.call_type === "cash_tip_sweep" ? "cash_tip_sweep_declarations" : "cash_payment_declarations";
  const cutoffIso = new Date(Date.now() - DECLARATION_VALIDITY_MINUTES * 60000).toISOString();

  // Step 1 — this exact call may already have its own still-valid,
  // not-yet-finalized declaration (e.g. the modal was closed mid-breakdown
  // and reopened) — reuse it directly rather than creating a second one.
  const { data: ownDeclaration } = await admin
    .from(declarationTable)
    .select("id, verified_staff_id, verified_at, finalized_at")
    .eq("waiter_call_id", waiterCallId)
    .is("finalized_at", null)
    .gte("verified_at", cutoffIso)
    .order("verified_at", { ascending: false })
    .limit(1)
    .maybeSingle<DeclarationRow>();

  let reuse: { declarationId: string; staffId: string } | null = ownDeclaration
    ? { declarationId: ownDeclaration.id, staffId: ownDeclaration.verified_staff_id }
    : null;

  // Step 2 — otherwise, look for the earliest still-valid identity
  // verification on ANY other call of the SAME session (= same billing
  // account; table_sessions.session_account_number is 1:1 with session_id),
  // across BOTH declaration tables. The earliest (not latest) survivor is
  // the original anchor — reusing its own verified_at keeps the 30-minute
  // window fixed to that first verification, never extended by later reuse.
  if (!reuse) {
    const [paymentAnchor, sweepAnchor] = await Promise.all([
      admin
        .from("cash_payment_declarations")
        .select("verified_staff_id, verified_at, waiter_calls!inner(session_id)")
        .eq("waiter_calls.session_id", call.session_id)
        .not("verified_staff_id", "is", null)
        .gte("verified_at", cutoffIso)
        .order("verified_at", { ascending: true })
        .limit(1)
        .maybeSingle<{ verified_staff_id: string; verified_at: string }>(),
      admin
        .from("cash_tip_sweep_declarations")
        .select("verified_staff_id, verified_at, waiter_calls!inner(session_id)")
        .eq("waiter_calls.session_id", call.session_id)
        .not("verified_staff_id", "is", null)
        .gte("verified_at", cutoffIso)
        .order("verified_at", { ascending: true })
        .limit(1)
        .maybeSingle<{ verified_staff_id: string; verified_at: string }>(),
    ]);
    const candidates = [paymentAnchor.data, sweepAnchor.data].filter((c): c is { verified_staff_id: string; verified_at: string } => c !== null);
    candidates.sort((a, b) => new Date(a.verified_at).getTime() - new Date(b.verified_at).getTime());
    const anchor = candidates[0];
    if (anchor) {
      const { data: newDeclaration, error: insertError } = await admin
        .from(declarationTable)
        .insert({ waiter_call_id: waiterCallId, restaurant_id: restaurantId, verified_staff_id: anchor.verified_staff_id, verified_at: anchor.verified_at })
        .select("id")
        .single();
      if (insertError || !newDeclaration) {
        // Concurrent double-fire of this same check (e.g. React 19
        // StrictMode's dev-only double-invoke of CashVerificationModal's own
        // mount effect — found live while testing this function) can lose
        // the race against itself: two requests both pass the "no own
        // declaration yet" check above before either one's insert commits.
        // cash_payment_declarations_one_unfinalized_per_call /
        // cash_tip_sweep_declarations_one_unfinalized_per_call (2026-12-24)
        // make that a unique-violation (23505) rather than a silent
        // duplicate row — re-fetch and reuse whichever request actually won,
        // instead of surfacing an error to a request that didn't really fail.
        if (insertError?.code === "23505") {
          const { data: winner } = await admin
            .from(declarationTable)
            .select("id, verified_staff_id")
            .eq("waiter_call_id", waiterCallId)
            .is("finalized_at", null)
            .maybeSingle<{ id: string; verified_staff_id: string }>();
          if (winner) {
            reuse = { declarationId: winner.id, staffId: winner.verified_staff_id };
          }
        }
        if (!reuse) {
          console.error("check-cash-account-verification: declaration insert failed", insertError);
          return errorResponse("INTERNAL_ERROR", "Failed to reuse the existing verification", 500);
        }
      } else {
        reuse = { declarationId: newDeclaration.id, staffId: anchor.verified_staff_id };
      }
    }
  }

  if (!reuse) {
    return jsonResponse({ already_verified: false }, 200);
  }

  const { data: staffRow } = await admin.from("staff").select("first_name, last_name").eq("id", reuse.staffId).maybeSingle();
  const staffFullName = staffRow ? [staffRow.first_name, staffRow.last_name].filter(Boolean).join(" ") : "";

  return jsonResponse({ already_verified: true, declaration_id: reuse.declarationId, staff_full_name: staffFullName }, 200);
});
