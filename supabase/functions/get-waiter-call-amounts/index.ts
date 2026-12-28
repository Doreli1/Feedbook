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

// Mirrors confirm-cash-payment's own roundTipAmount exactly (2026-12-27 fix
// — this preview used to do a plain Math.round, which rounds an exact
// half-shekel UP (e.g. 5% of ₪150 = ₪7.5 shown here as ₪8) while the real
// settlement functions (confirm-cash-payment/confirm-card-payment) keep an
// exact half-shekel as-is. That mismatch meant this preview — the figure
// ServiceScreen's table AND CashVerificationModal both show the waiter as
// the amount to collect/verify against — disagreed with what the app
// itself showed the diner and with what the server actually verifies
// against, found live (2026-12-27): a real ₪150 bill, 5% tip, showed ₪8
// here but ₪7.5 everywhere else.
function roundTipAmount(raw: number): number {
  const cents = Math.round(raw * 100);
  return cents % 100 === 50 ? cents / 100 : Math.round(raw);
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
  // Real bug, live report (2026-12-28, account #106674, "Dor paying in
  // full for Uri"): ServiceScreen.tsx's own dinerCountForCall hardcoded a
  // cash_payment call to always settle exactly 1 diner ("DB constraint:
  // cash_payment_participant_id is never null") — true of the call's own
  // FILING, but wrong the moment account_split_mode is 'full': one such
  // call settles the whole billed-to group (every dependent too), not just
  // the filer. Only ever meaningful for a cash_payment call — left at 0
  // for cash_tip_sweep below, which ServiceScreen.tsx already counts
  // correctly itself from the call's own cash_tip_sweep_payment_ids.
  dinerCount: number;
  // Real follow-up to dinerCount above (2026-12-28, explicit user request
  // — "איך צוות המסעדה יכול לוודא שהתשלום כולל גם את החלק של אורי?"): a
  // bare count doesn't let staff actually VERIFY who's covered — the
  // mobile app's own free-text reason line is the only place that ever
  // said anything, and a waiter confirming payment through
  // CashVerificationModal never saw it at all. One entry per diner this
  // specific call settles (same "whole group under full, just the filer
  // under even" set as dinerCount above), name + personal-account display
  // mirroring confirm-cash-payment's own firstName/personalAccountDisplay
  // notification block exactly. Empty for cash_tip_sweep — a consolidated
  // multi-diner figure with no single settlement list to show here.
  diners: { displayName: string; personalAccountDisplay: string }[];
  // Real bug, live report (2026-12-28, account #106674, 6 identical "טופלה"
  // rows all reading 128/8/120₪, parent row summed to 768/48/720 and
  // "12/12" diners): confirm-cash-payment's own ALREADY_PAID guard already
  // stops a diner being charged twice for real — a duplicate cash_payment
  // call filed after the account is already settled gets auto-resolved
  // with NO new payment, not a real second charge. But this RESOLVED
  // branch below looks up "any paid cash share for this participant in
  // this session", with nothing tying a specific call to the specific
  // payment that actually resolved it — so every one of those stale
  // duplicate resolved calls independently finds and reports the SAME one
  // real payment's amounts. ServiceScreen.tsx's groupCashCallsByAccount
  // then sums across every resolved call in the account's history,
  // multiply-counting one real payment N times. null for a still-open
  // cash_payment call (no payment exists yet) and for cash_tip_sweep
  // (never duplicated this way — each sweep is its own distinct
  // consolidated collection, not a per-account repeatable declaration).
  // Lets the caller dedupe: count each distinct real payment_id once.
  paymentId: string | null;
}

async function dinersForParticipantIds(
  admin: ReturnType<typeof createClient>,
  participantIds: string[],
): Promise<{ displayName: string; personalAccountDisplay: string }[]> {
  if (participantIds.length === 0) return [];
  const { data: memberRows } = await admin
    .from("session_participants")
    .select("user_id, sub_account_number, bar_ticket_number")
    .in("id", participantIds);
  const userIds = Array.from(new Set((memberRows ?? []).map((m) => m.user_id).filter((id): id is string => id !== null)));
  const displayNameByUserId = new Map<string, string>();
  if (userIds.length > 0) {
    const { data: profileRows } = await admin.from("user_profiles").select("user_id, display_name").in("user_id", userIds);
    for (const p of profileRows ?? []) {
      if (p.display_name) displayNameByUserId.set(p.user_id, p.display_name);
    }
  }
  return (memberRows ?? []).map((m) => ({
    displayName: (m.user_id ? displayNameByUserId.get(m.user_id) : null)?.trim() || "אורח",
    personalAccountDisplay: m.bar_ticket_number != null ? String(m.bar_ticket_number).padStart(4, "0") : (m.sub_account_number ?? "—"),
  }));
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
      "id, status, call_type, session_id, cash_payment_participant_id, cash_tip_percent, cash_tip_amount, cash_tip_sweep_amount, resolved_by, created_at, table_sessions!inner(restaurant_id)",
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
      amounts[call.id] = { generalAmount: 0, tipAmount: Number(call.cash_tip_sweep_amount), resolvedByName, dinerCount: 0, diners: [], paymentId: null };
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
        .select("amount_paid, tip_amount, participant_id")
        .eq("payment_id", anchorShare.payment_id);
      // Real bug, live report (2026-12-28, account #106674: two diners,
      // one glass of wine each at ₪40 = ₪80 real total, showed ₪120).
      // confirm-cash-payment's own shareRows (its own comment, 'full' split
      // mode): the PAYING anchor's row gets amount_due = amount_paid =
      // combinedSubtotal (the whole group's real total, ₪80 here) — but
      // every OTHER member's row gets amount_due = their OWN individual
      // order cost (₪40, for THEIR OWN account-breakdown bookkeeping, e.g.
      // the Accounts module's own per-diner view) while amount_paid stays
      // 0 (they personally paid nothing — the anchor covered it). Summing
      // amount_due across the group double-counts: the anchor's number
      // already includes every dependent's own share. amount_paid is the
      // one column that's only ever non-zero for whoever actually paid,
      // so summing IT gives the real collected total exactly once — same
      // reasoning tip_amount already followed correctly (only the anchor's
      // tip_amount is ever non-zero under 'full' mode).
      const generalAmount = (groupShares ?? []).reduce((sum, s) => sum + Number(s.amount_paid), 0);
      const tipAmount = (groupShares ?? []).reduce((sum, s) => sum + Number(s.tip_amount ?? 0), 0);
      // The real, final count of diners this payment actually settled —
      // one payment_participant_shares row per diner, so its length is
      // exact, never recomputed from split mode after the fact.
      const diners = await dinersForParticipantIds(admin, (groupShares ?? []).map((s) => s.participant_id));
      amounts[call.id] = { generalAmount, tipAmount, resolvedByName, dinerCount: (groupShares ?? []).length, diners, paymentId: anchorShare.payment_id };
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

    // Real bug, live report (2026-12-28, account #106674): a CANCELLED
    // call's own "live preview" used to pull in whoever is CURRENTLY
    // billed_to realOwnerId, with no regard for when this call was
    // actually filed — so 5 real, genuinely cancelled cash_payment calls
    // (declared hours apart, each at its own tip%) all showed today's
    // combined ₪80 (Dor's own glass + Uri's), even though 4 of the 5
    // predate Uri even JOINING the table (session_participants.joined_at)
    // by hours, and the 5th predates Uri specifically being billed to Dor.
    // There's no "linked_at" history to replay exactly, but joined_at is a
    // hard lower bound — a participant who joined AFTER this call was
    // filed cannot possibly have been part of the group it was requesting
    // payment for. Filters group members (and the owner) down to whoever
    // had already joined by call.created_at — a no-op for any genuinely
    // still-open call (every current member necessarily already joined
    // before "now"), and exactly what fixes this live bug for a
    // cancelled/stale historical one.
    const { data: ownerJoinRow } = await admin.from("session_participants").select("joined_at").eq("id", realOwnerId).maybeSingle();
    const ownerAlreadyJoined = !!ownerJoinRow && ownerJoinRow.joined_at <= call.created_at;
    const { data: groupMembers } = await admin
      .from("session_participants")
      .select("id, joined_at")
      .eq("session_id", call.session_id)
      .eq("billed_to_participant_id", realOwnerId);
    const memberIds: string[] = [
      ...(ownerAlreadyJoined ? [realOwnerId] : []),
      ...((groupMembers ?? []).filter((m: { joined_at: string }) => m.joined_at <= call.created_at).map((m: { id: string }) => m.id)),
    ];
    if (memberIds.length === 0) continue;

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
      tipPercent !== null ? roundTipAmount(generalAmount * (tipPercent / 100)) : ownerSplitMode === "full" ? flatTipAmount : flatTipAmount / memberIds.length;
    // Mirrors confirm-cash-payment's own settleTargetMembers exactly: under
    // 'full' this one call settles the whole group once confirmed; under
    // 'even' each member always files their own separate call, so this
    // specific one only ever settles its own anchor (1), never the group's
    // memberIds.length (which is the group's SIZE, not what THIS call
    // settles).
    const dinerCount = ownerSplitMode === "full" ? memberIds.length : 1;
    const diners = await dinersForParticipantIds(admin, ownerSplitMode === "full" ? memberIds : [call.cash_payment_participant_id]);
    amounts[call.id] = { generalAmount, tipAmount, resolvedByName, dinerCount, diners, paymentId: null };
  }

  return jsonResponse({ amounts }, 200);
});
