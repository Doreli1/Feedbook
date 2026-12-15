// POST /functions/v1/confirm-cash-payment
// 2026-11-08, real feature — see 20261108100000_cash_payment_confirmation.sql
//
// Auth: an ACTIVE staff member with role='waiter' for the restaurant this
// call belongs to — same restriction, same reasoning, as
// resolve-waiter-call/index.ts (PRD §5.1.4: the waiter who actually
// approaches the table and takes the cash, not "any staff").
//
// Combined personal-account billing (2026-12-08, real bug found while
// building "split this item with table-mates" Phase 2 — this function had
// ZERO group concept at all until now, a pre-existing gap independent of
// item-sharing: an owner who asked to cash-cover a dependent charged only
// their own raw total, and the dependent was never settled at all — no
// payment_participant_shares row, no left_at). Ported the exact same
// groupAnchorId/allMembers shape confirm-card-payment already has: every
// participant whose billed_to_participant_id points at the anchor
// (call.cash_payment_participant_id, itself already resolved through
// call-waiter's own groupAnchorId fix) is pulled in and settled together,
// in one payments row. Unlike confirm-card-payment, there is no diner-
// supplied request body here at all (a WAITER invokes this, not the
// diner) — split_mode is read from the anchor's own
// session_participants.account_split_mode column instead, which is always
// trustworthy (the diner already wrote it themselves via
// set_account_split_mode on bill-summary.tsx):
//   - 'even' (the default): the combined POOLABLE subtotal (never
//     anything already locked into a specific item-share — see
//     20261208090000_item_share_amount_due.sql's own comment) is divided
//     evenly across every group member (anchor included); each member's
//     own locked amount, if any, is added back individually afterward.
//   - 'full': the anchor's own share covers the ENTIRE combined amount
//     (poolable + every member's own locked amount); every other member's
//     share records their own real consumption for transparency but
//     amount_paid stays 0.
// An anchor with no group (the common/default case) hits neither branch
// meaningfully: allMembers is just [anchor], collapsing back to exactly
// the original single-participant amount.
//
// The real settlement amount is computed server-side via
// calculate_participant_amount_components — never trusted from the
// client (there is no client input here regardless). A diner-chosen tip is
// NOT carried through from the bill-summary screen into this settlement
// amount: there is no persisted server-side record of that in-progress UI
// choice by the time a waiter actually confirms (it could change on the
// diner's screen in the meantime), so it stays 0 for every member here
// rather than trusting a stale or re-fetched client value for real money —
// an honest, documented gap, not a silent rounding error, unchanged by the
// group-settlement fix above.
//
// receipt_number is a random placeholder standing in for a real invoice
// number from an actual clearing/payment-gateway integration (Stage 6) —
// there is no such system yet.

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

function generatePlaceholderReceiptNumber(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}

interface GroupMember {
  id: string;
  user_id: string | null;
  sub_account_number: string | null;
  bar_ticket_number: number | null;
  review_verification_code: string | null;
}

interface ParticipantAmountComponents {
  poolable: number;
  locked: number;
}

// Same two-component canonical function confirm-card-payment's own
// identically-named helper calls — see that file's own comment, and
// 20261208090000_item_share_amount_due.sql's comment for the full
// worked-example proof of why a group must only ever pool the POOLABLE
// component, never anything already locked into a specific item-share.
async function computeParticipantAmountComponents(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  participantId: string,
): Promise<ParticipantAmountComponents | null> {
  const { data, error } = await admin.rpc("calculate_participant_amount_components", { p_participant_id: participantId }).maybeSingle();
  if (error || !data) {
    console.error("confirm-cash-payment: calculate_participant_amount_components failed", error);
    return null;
  }
  return { poolable: Number(data.poolable_amount), locked: Number(data.item_share_locked_amount) };
}

async function computeParticipantAmountDue(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  participantId: string,
): Promise<number | null> {
  const { data, error } = await admin.rpc("calculate_participant_amount_due", { p_participant_id: participantId });
  if (error || data === null) {
    console.error("confirm-cash-payment: calculate_participant_amount_due failed", error);
    return null;
  }
  return Number(data);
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

  // Real gap found live (2026-12-14/15, follow-up to
  // 20261214130000_item_share_pending_invite_blocks_payment.sql) — see
  // confirm-card-payment/index.ts's own matching comment for the full
  // trace: without this sweep, a forgotten pending invite nobody answers
  // would block this group's payment indefinitely instead of just the one
  // minute the expiry window implies.
  await admin.rpc("expire_stale_item_share_requests");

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
    .select("id, status, call_type, cash_payment_participant_id, session_id, table_sessions!inner(restaurant_id, table_id, tables(table_type))")
    .eq("id", waiterCallId)
    .maybeSingle();
  if (callError || !call) {
    return errorResponse("NOT_FOUND", "Waiter call not found", 404);
  }
  const callSession = call.table_sessions as unknown as { restaurant_id: string; table_id: string; tables: { table_type: string | null } | null };
  const restaurantId = callSession.restaurant_id;
  const isBarSession = callSession.tables?.table_type === "bar";

  const { data: callerStaffRow } = await admin
    .from("staff")
    .select("id")
    .eq("user_id", callerId)
    .eq("restaurant_id", restaurantId)
    .eq("role", "waiter")
    .eq("is_active", true)
    .maybeSingle();
  if (!callerStaffRow) {
    return errorResponse("FORBIDDEN", "Only an active waiter on this restaurant can confirm a cash payment", 403);
  }

  if (call.call_type !== "cash_payment" || !call.cash_payment_participant_id) {
    return errorResponse("NOT_A_CASH_PAYMENT_CALL", "This call is not a cash-payment request", 409);
  }
  if (call.status === "resolved") {
    return errorResponse("ALREADY_RESOLVED", "This call has already been resolved", 409);
  }

  const { data: anchorParticipant, error: anchorError } = await admin
    .from("session_participants")
    .select("id, user_id, sub_account_number, bar_ticket_number, review_verification_code, account_split_mode")
    .eq("id", call.cash_payment_participant_id)
    .maybeSingle();
  if (anchorError || !anchorParticipant) {
    console.error("confirm-cash-payment: anchor lookup failed", anchorError);
    return errorResponse("INTERNAL_ERROR", "Could not find the diner this call is about", 500);
  }

  // Combined personal-account members (2026-12-08) — same groupAnchorId/
  // allMembers shape as confirm-card-payment's own (see that file's own
  // comment). call.cash_payment_participant_id is already the anchor
  // itself (call-waiter's own fix), never a literal dependent's row.
  const { data: groupMembers, error: groupMembersError } = await admin
    .from("session_participants")
    .select("id, user_id, sub_account_number, bar_ticket_number, review_verification_code")
    .eq("session_id", call.session_id)
    .eq("billed_to_participant_id", anchorParticipant.id);
  if (groupMembersError) {
    console.error("confirm-cash-payment: group members lookup failed", groupMembersError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up the combined account's members", 500);
  }
  const allMembers: GroupMember[] = [anchorParticipant, ...(groupMembers ?? [])];
  const allMemberIds = allMembers.map((m) => m.id);
  const splitMode: "even" | "full" = anchorParticipant.account_split_mode === "full" ? "full" : "even";

  // "Split this item with table-mates" Phase 2 (2026-12-08) — same new
  // guards as confirm-card-payment's own (see that file's own comment for
  // the full reasoning): a split can't lock in while it's still
  // changeable, and a pending add-member request (previously enforced only
  // client-side) must block payment here too.
  const { data: hasUnresolvedItemShare, error: itemShareGuardError } = await admin.rpc("has_unresolved_item_share", { p_participant_ids: allMemberIds });
  if (itemShareGuardError) {
    console.error("confirm-cash-payment: has_unresolved_item_share failed", itemShareGuardError);
    return errorResponse("INTERNAL_ERROR", "Failed to check for a pending item share", 500);
  }
  if (hasUnresolvedItemShare) {
    return errorResponse("ITEM_SHARE_PENDING", "A shared item in this account is still awaiting a response", 409);
  }
  const { data: hasUnresolvedBillingRequest, error: billingGuardError } = await admin.rpc("has_unresolved_billing_request", { p_participant_ids: allMemberIds });
  if (billingGuardError) {
    console.error("confirm-cash-payment: has_unresolved_billing_request failed", billingGuardError);
    return errorResponse("INTERNAL_ERROR", "Failed to check for a pending billing request", 500);
  }
  if (hasUnresolvedBillingRequest) {
    return errorResponse("BILLING_REQUEST_PENDING", "A pending request to add a member to this account is still awaiting a response", 409);
  }

  // Same duplicate-payment guard as confirm-card-payment's own (real bug
  // found live 2026-11-09) — the waiter_calls.status==='resolved' check
  // above already blocks re-confirming THIS SAME call, but nothing stopped
  // a diner from filing a brand-new cash-payment call after already being
  // settled (e.g. by card) and a waiter confirming that one too. Widened
  // (2026-12-08) to the whole combined group, same reasoning as
  // confirm-card-payment's own identical check.
  const { data: existingPaidShares, error: existingPaidError } = await admin
    .from("payment_participant_shares")
    .select("id")
    .in("participant_id", allMemberIds)
    .eq("status", "paid")
    .limit(1);
  if (existingPaidError) {
    console.error("confirm-cash-payment: existing-paid lookup failed", existingPaidError);
    return errorResponse("INTERNAL_ERROR", "Failed to check for an existing payment", 500);
  }
  if (existingPaidShares && existingPaidShares.length > 0) {
    return errorResponse("ALREADY_PAID", "This account has already been paid", 409);
  }

  // Real amount, computed server-side via the canonical two-component
  // function for every member — never trusted from the client (there's no
  // client input here regardless). See confirm-card-payment's own identical
  // block for the full reasoning on why only the POOLABLE component is
  // ever divided across the group.
  const componentsByParticipantId = new Map<string, ParticipantAmountComponents>();
  for (const member of allMembers) {
    const components = await computeParticipantAmountComponents(admin, member.id);
    if (components === null) {
      return errorResponse("INTERNAL_ERROR", "Failed to compute the amount due", 500);
    }
    componentsByParticipantId.set(member.id, components);
  }
  const combinedPoolable = Array.from(componentsByParticipantId.values()).reduce((sum, c) => sum + c.poolable, 0);
  const combinedLocked = Array.from(componentsByParticipantId.values()).reduce((sum, c) => sum + c.locked, 0);
  const combinedSubtotal = combinedPoolable + combinedLocked;

  const receiptNumber = generatePlaceholderReceiptNumber();
  const nowIso = new Date().toISOString();

  const { data: payment, error: paymentError } = await admin
    .from("payments")
    .insert({
      session_id: call.session_id,
      split_type: "even",
      total_amount: combinedSubtotal,
      service_fee: 0,
      status: "completed",
      payment_method: "cash",
      receipt_number: receiptNumber,
      paid_at: nowIso,
    })
    .select("id")
    .single();
  if (paymentError || !payment) {
    console.error("confirm-cash-payment: payments insert failed", paymentError);
    return errorResponse("INTERNAL_ERROR", "Failed to record the payment", 500);
  }

  // One share per group member (just the anchor in the common solo case).
  // tip_amount stays 0 for every row — unrelated, pre-existing, documented
  // limitation of cash payment (see this file's own header comment), not
  // touched by the group-settlement fix.
  const perSharePoolable = combinedPoolable / allMembers.length;
  const shareRows = allMembers.map((member) => {
    const isAnchor = member.id === anchorParticipant.id;
    const memberLocked = componentsByParticipantId.get(member.id)?.locked ?? 0;
    if (splitMode === "full") {
      if (!isAnchor) {
        return {
          payment_id: payment.id,
          participant_id: member.id,
          amount_due: (componentsByParticipantId.get(member.id)?.poolable ?? 0) + memberLocked,
          amount_paid: 0,
          status: "paid",
          paid_at: nowIso,
          tip_amount: 0,
        };
      }
      return {
        payment_id: payment.id,
        participant_id: member.id,
        amount_due: combinedSubtotal,
        amount_paid: combinedSubtotal,
        status: "paid",
        paid_at: nowIso,
        tip_amount: 0,
      };
    }
    const amount = perSharePoolable + memberLocked;
    return {
      payment_id: payment.id,
      participant_id: member.id,
      amount_due: amount,
      amount_paid: amount,
      status: "paid",
      paid_at: nowIso,
      tip_amount: 0,
    };
  });

  const { error: shareError } = await admin.from("payment_participant_shares").insert(shareRows);
  if (shareError) {
    console.error("confirm-cash-payment: payment_participant_shares insert failed", shareError);
    return errorResponse("INTERNAL_ERROR", "Failed to record the diner's share", 500);
  }

  // Marks every settled diner as done with their own visit — same left_at
  // signal confirm-card-payment's own identical update uses (real
  // infinite-loop bug found live 2026-11-09, see that function's own
  // comment for the full story). Widened (2026-12-08) to the whole
  // combined group.
  const { error: leftError } = await admin.from("session_participants").update({ left_at: nowIso }).in("id", allMemberIds);
  if (leftError) {
    console.error("confirm-cash-payment: failed to mark participants left_at", leftError);
  }

  const { error: resolveError } = await admin
    .from("waiter_calls")
    .update({ status: "resolved", resolved_at: nowIso, resolved_by: callerStaffRow.id })
    .eq("id", waiterCallId);
  if (resolveError) {
    console.error("confirm-cash-payment: waiter_calls resolve failed", resolveError);
    return errorResponse("INTERNAL_ERROR", "Payment was recorded, but failed to resolve the call", 500);
  }

  // Closes the GENERAL account too, once every real sub-account on it is
  // settled (2026-11-09, explicit user request/correction — this used to
  // never touch table_sessions at all, leaving a fully-paid table sitting
  // "open" forever with no real close event). Table only, never the bar
  // (isBarSession) — same reasoning as confirm-card-payment's own comment:
  // the bar's shared account spans its own operating hours regardless of
  // which individual diners have paid, governed exclusively by
  // bar_close_if_inactive. "Settled" mirrors useAccounts.ts's own
  // bottom-up rule: a real paid share, OR genuinely nothing ordered.
  if (!isBarSession) {
    const { data: otherParticipants } = await admin
      .from("session_participants")
      .select("id")
      .eq("session_id", call.session_id)
      .not("id", "in", `(${allMemberIds.join(",")})`);
    let everyoneElseSettled = true;
    for (const other of otherParticipants ?? []) {
      // 2026-12-08: swapped for the item-share-aware canonical function —
      // same fix as confirm-card-payment's own identical loop (see that
      // file's own comment).
      const theirSubtotal = await computeParticipantAmountDue(admin, other.id);
      if (theirSubtotal === null) {
        everyoneElseSettled = false;
        break;
      }
      if (theirSubtotal === 0) continue;
      const { data: theirPaidShare } = await admin
        .from("payment_participant_shares")
        .select("id, payments!inner(session_id)")
        .eq("participant_id", other.id)
        .eq("payments.session_id", call.session_id)
        .eq("status", "paid")
        .limit(1)
        .maybeSingle();
      if (!theirPaidShare) {
        everyoneElseSettled = false;
        break;
      }
    }
    if (everyoneElseSettled) {
      const { error: closeError } = await admin.from("table_sessions").update({ status: "closed", closed_at: nowIso }).eq("id", call.session_id);
      if (closeError) {
        console.error("confirm-cash-payment: failed to close the fully-settled session", closeError);
      } else {
        await admin.from("tables").update({ status: "awaiting_cleaning" }).eq("id", callSession.table_id);
      }
    }
  }

  // Same diner-facing "paid and closed" notification as confirm-card-
  // payment's own, sent to every settled group member (2026-12-08) — a
  // friend cash-covered under 'full' mode needs the same signal or they'd
  // hit the "open visit" reminder loop the left_at fix above exists to
  // prevent (same reasoning as confirm-card-payment's own identical loop).
  const { data: restaurant } = await admin.from("restaurants").select("name").eq("id", restaurantId).maybeSingle();
  for (const member of allMembers) {
    if (!member.user_id) continue;
    const { data: profile } = await admin.from("user_profiles").select("display_name").eq("user_id", member.user_id).maybeSingle();
    const firstName = (profile?.display_name ?? "").trim().split(/\s+/)[0] || "אורח";
    const personalAccountDisplay = member.bar_ticket_number != null ? String(member.bar_ticket_number).padStart(4, "0") : member.sub_account_number;
    const title = `${restaurant?.name ?? ""} - חשבונית תשלום מס' ${receiptNumber}`;
    const notificationBody = `תודה ${firstName}!,\nחשבונך מספר ${personalAccountDisplay} שולם ונסגר, הקוד האישי שלך ${member.review_verification_code}\nאנו נשמח לשמוע איך הייתה החוויה שלכם`;

    const { error: notificationError } = await admin.from("notifications").insert({
      user_id: member.user_id,
      type: "payment_completed",
      title,
      body: notificationBody,
      session_id: call.session_id,
    });
    if (notificationError) {
      // Payment + call resolution already succeeded — the diner's own
      // account already shows "שולם" either way (useAccounts.ts's
      // bottom-up computation), so this is logged, not surfaced as a
      // failure to the waiter who already did their job correctly.
      console.error("confirm-cash-payment: notification insert failed", notificationError);
    }
  }

  return jsonResponse({ receipt_number: receiptNumber, amount: combinedSubtotal }, 200);
});
