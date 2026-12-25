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
// bill can still change until a waiter actually confirms): under 'full'
// mode, the general amount is the whole group's combined poolable+locked
// sum, same as before. Real bug found live 2026-12-20 (follow-up to account
// #306126's fix in confirm-cash-payment/confirm-card-payment): under 'even'
// mode this used to also preview the WHOLE group's sum regardless of which
// individual member's cash call this actually is — wrong the moment an
// owner files their own 'even'-mode cash request (groupMembers billed to a
// dependent is always empty, so a dependent's own call happened to preview
// correctly by coincidence, but the owner's own call did not). Fixed: this
// now resolves the real group owner first (the call's own anchor may be a
// dependent, not the owner, under 'even' mode — see call-waiter's own
// 2026-12-20 fix) and, under 'even' mode, previews only that one anchor's
// own fair share — an equal slice of the POOLABLE pool plus their own
// locked amount — mirroring confirm-cash-payment's own settleAmountDue for
// the exact same call once it's actually confirmed. This preview can still
// differ from the final confirmed figure by at most a few agorot (rounding)
// and if any order changes before confirmation — never the real settled
// record (the RESOLVED branch above).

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
  // The staff member who actually confirmed this declaration (2026-12-24,
  // explicit user request — shown next to the "טופלה" status once
  // resolved). Looked up here, via service_role, rather than a plain client
  // embed on waiter_calls.resolved_by: staff_read_own_row's own RLS only
  // ever lets a staff member read THEIR OWN row, so any other colleague's
  // name would silently come back null for every other viewer.
  resolvedByName: string | null;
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
    .select(
      "id, status, call_type, session_id, cash_payment_participant_id, cash_tip_percent, cash_tip_amount, cash_tip_sweep_amount, resolved_by, table_sessions!inner(restaurant_id)",
    )
    .in("call_type", ["cash_payment", "cash_tip_sweep"])
    .eq("table_sessions.restaurant_id", restaurantId);
  if (callsError) {
    console.error("get-waiter-call-amounts: waiter_calls lookup failed", callsError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up cash-payment calls", 500);
  }

  // Resolver names (2026-12-24) — one batched lookup for every distinct
  // resolved_by id instead of a per-call round-trip; see CallAmounts'
  // own comment for why this can't just be a client-side embed.
  const resolverIds = Array.from(new Set((calls ?? []).map((c) => c.resolved_by).filter((id): id is string => id !== null)));
  const resolverNames = new Map<string, string>();
  if (resolverIds.length > 0) {
    const { data: staffRows } = await admin.from("staff").select("id, first_name, last_name").in("id", resolverIds);
    for (const s of staffRows ?? []) {
      const name = [s.first_name, s.last_name].filter(Boolean).join(" ").trim();
      if (name) resolverNames.set(s.id, name);
    }
  }

  const amounts: Record<string, CallAmounts> = {};

  for (const call of calls ?? []) {
    const resolvedByName = call.resolved_by ? (resolverNames.get(call.resolved_by) ?? null) : null;
    // Table-wide cash-tip sweep (2026-12-20) — see 20261220150000_cash_tip_
    // sweep.sql's own comment. Its amount is frozen at creation time, from
    // already-settled, immutable payment rows — unlike a 'cash_payment'
    // call (below), nothing can change it before or after it's resolved,
    // so there's no separate resolved/open branch needed here at all.
    if (call.call_type === "cash_tip_sweep") {
      amounts[call.id] = { generalAmount: 0, tipAmount: Number(call.cash_tip_sweep_amount), resolvedByName };
      continue;
    }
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
      amounts[call.id] = { generalAmount, tipAmount, resolvedByName };
      continue;
    }

    // Still open — live preview. Owner-resolution mirrors confirm-cash-
    // payment's own 2026-12-20 fix: this call's own anchor
    // (call.cash_payment_participant_id) may now be a dependent, not
    // necessarily the group owner, under 'even' mode (call-waiter's own
    // 2026-12-20 fix) — the real split_mode and the group-wide totals must
    // still come from the real owner's own row, never a dependent's (whose
    // own account_split_mode column is never meaningfully set).
    const { data: callAnchorRow } = await admin
      .from("session_participants")
      .select("id, billed_to_participant_id, account_split_mode")
      .eq("id", call.cash_payment_participant_id)
      .maybeSingle();
    if (!callAnchorRow) continue;
    const realOwnerId = callAnchorRow.billed_to_participant_id ?? callAnchorRow.id;
    let ownerSplitMode: "even" | "full" = callAnchorRow.account_split_mode === "full" ? "full" : "even";
    if (callAnchorRow.billed_to_participant_id) {
      const { data: ownerRow } = await admin.from("session_participants").select("account_split_mode").eq("id", realOwnerId).maybeSingle();
      ownerSplitMode = ownerRow?.account_split_mode === "full" ? "full" : "even";
    }

    const { data: groupMembers } = await admin
      .from("session_participants")
      .select("id")
      .eq("session_id", call.session_id)
      .eq("billed_to_participant_id", realOwnerId);
    const memberIds: string[] = [realOwnerId, ...((groupMembers ?? []).map((m: { id: string }) => m.id))];

    let combinedPoolable = 0;
    let combinedLocked = 0;
    let anchorLocked = 0;
    let anyFailed = false;
    for (const participantId of memberIds) {
      const { data: components, error: componentsError } = await admin
        .rpc("calculate_participant_amount_components", { p_participant_id: participantId })
        .maybeSingle();
      if (componentsError || !components) {
        anyFailed = true;
        break;
      }
      const poolable = Number(components.poolable_amount);
      const locked = Number(components.item_share_locked_amount);
      combinedPoolable += poolable;
      combinedLocked += locked;
      if (participantId === call.cash_payment_participant_id) anchorLocked = locked;
    }
    if (anyFailed) continue;

    // 'full': the whole group's combined total (identical to before this
    // fix — the anchor is always the real owner under 'full' mode).
    // 'even' (2026-12-20 fix): just this call's own anchor's fair share —
    // an equal slice of the POOLABLE pool plus their own locked amount —
    // never the whole group's total, mirroring confirm-cash-payment's own
    // settleAmountDue for the exact same call once it's actually confirmed.
    const perSharePoolable = combinedPoolable / memberIds.length;
    const generalAmount = ownerSplitMode === "full" ? combinedPoolable + combinedLocked : perSharePoolable + anchorLocked;

    const tipPercent = typeof call.cash_tip_percent === "number" ? call.cash_tip_percent : null;
    const flatTipAmount = typeof call.cash_tip_amount === "number" ? call.cash_tip_amount : 0;
    const tipAmount =
      tipPercent !== null ? Math.round(generalAmount * (tipPercent / 100)) : ownerSplitMode === "full" ? flatTipAmount : flatTipAmount / memberIds.length;
    amounts[call.id] = { generalAmount, tipAmount, resolvedByName };
  }

  return jsonResponse({ amounts }, 200);
});
