// POST /functions/v1/leave-session
//
// Auth: the calling participant themselves (not staff, not the host on
// someone else's behalf) — a self-service "end my visit" action for a
// diner who placed no order this session (2026-10-19, user request).
// Unlike close-session, this never touches the whole table_session for
// everyone else UNLESS this caller turns out to be the last active
// participant remaining, in which case it runs the same close as
// close-session so the table doesn't stay stuck "occupied" for no one.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.112.4";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const VALID_REASONS = ["menu_not_suitable", "prices_not_suitable", "joined_by_mistake", "just_browsing", "changed_mind", "other"];

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
  });
}

function errorResponse(code: string, message: string, status: number) {
  return jsonResponse({ error: { code, message } }, status);
}

interface ParticipantAmountComponents {
  poolable: number;
  locked: number;
}

// Mirrors confirm-card-payment's/confirm-cash-payment's own identical
// helper exactly (duplicated per-function, same convention already used
// between those two — no shared module path between Edge Functions here).
async function computeParticipantAmountComponents(
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  admin: any,
  participantId: string,
): Promise<ParticipantAmountComponents | null> {
  const { data, error } = await admin.rpc("calculate_participant_amount_components", { p_participant_id: participantId }).maybeSingle();
  if (error || !data) {
    console.error("leave-session: calculate_participant_amount_components failed", error);
    return null;
  }
  return { poolable: Number(data.poolable_amount), locked: Number(data.item_share_locked_amount) };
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
  const reason = body?.reason;
  const reasonOther = body?.reason_other;
  if (typeof sessionId !== "string" || sessionId === "") {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: session_id", 400);
  }
  if (typeof reason !== "string" || !VALID_REASONS.includes(reason)) {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: reason", 400);
  }
  if (reason === "other" && (typeof reasonOther !== "string" || reasonOther.trim() === "")) {
    return errorResponse("MISSING_REQUIRED_FIELD", "Missing or invalid field: reason_other", 400);
  }

  const { data: session, error: sessionError } = await admin
    .from("table_sessions")
    .select("id, table_id, restaurant_id, status, tables(table_type)")
    .eq("id", sessionId)
    .maybeSingle();
  if (sessionError || !session) {
    return errorResponse("NOT_FOUND", "Session not found", 404);
  }

  // Must be an active (not already departed) participant of THIS session —
  // deliberately no host/staff escape hatch, unlike close-session: this is
  // "I am leaving", not "I am closing this out for the table".
  const { data: participant } = await admin
    .from("session_participants")
    .select("id, billed_to_participant_id, account_split_mode")
    .eq("session_id", sessionId)
    .eq("user_id", callerId)
    .is("left_at", null)
    .maybeSingle();
  if (!participant) {
    return errorResponse("FORBIDDEN", "You are not an active participant of this session", 403);
  }

  // Server-side mirror of the mobile client's own hasNothingToPay gate
  // (AccountScreen.tsx) — never trust a stale client state for something
  // that ends a diner's presence at the table.
  //
  // Real gap found live (2026-12-23, account #392089): this guard used to
  // check ONLY order_items where THIS participant is the orderer — a
  // dependent added to someone else's combined account under 'even' split
  // mode, who never placed an order themselves (a table-mate ordered a
  // dish "for both of us"), sailed straight through with zero rows found,
  // even though joining the split gave them a real, nonzero share of the
  // combined bill. They could tap "סיום ביקור" and leave with left_at set,
  // never generating a payment for their share — the group's own pool
  // (confirm-card-payment/confirm-cash-payment) would then just resettle
  // onto whoever's left, silently shifting the cost onto a table-mate who
  // never agreed to cover it. Fixed: mirrors confirm-card-payment's own
  // group-pooling math exactly (groupAnchorId/allMembers/combinedPoolable/
  // effectiveSplitMode — see that function's own comments for the full
  // reasoning) instead of a bare order_items lookup, so the real payable
  // amount — not just "did I personally place an order" — gates leaving.
  const groupAnchorId = participant.billed_to_participant_id ?? participant.id;
  const { data: groupMembers, error: groupMembersError } = await admin
    .from("session_participants")
    .select("id")
    .eq("session_id", sessionId)
    .eq("billed_to_participant_id", groupAnchorId)
    .is("left_at", null);
  if (groupMembersError) {
    console.error("leave-session: group members lookup failed", groupMembersError);
    return errorResponse("INTERNAL_ERROR", "Failed to look up the combined account's members", 500);
  }
  let anchorSplitMode: string | null = participant.account_split_mode ?? null;
  if (participant.billed_to_participant_id) {
    const { data: anchorRow, error: anchorError } = await admin
      .from("session_participants")
      .select("account_split_mode")
      .eq("id", groupAnchorId)
      .maybeSingle();
    if (anchorError || !anchorRow) {
      console.error("leave-session: anchor lookup failed", anchorError);
      return errorResponse("INTERNAL_ERROR", "Failed to look up the account owner", 500);
    }
    anchorSplitMode = anchorRow.account_split_mode ?? null;
  }
  const hasBillingGroup = (groupMembers?.length ?? 0) > 0;
  const isDependent = participant.billed_to_participant_id !== null;
  const effectiveSplitMode: "even" | "full" = anchorSplitMode === "full" ? "full" : "even";

  const ownComponents = await computeParticipantAmountComponents(admin, participant.id);
  if (ownComponents === null) {
    return errorResponse("INTERNAL_ERROR", "Failed to compute the amount due", 500);
  }

  let payableAmount: number;
  if (!hasBillingGroup) {
    payableAmount = ownComponents.poolable + ownComponents.locked;
  } else {
    // groupAnchorId must be added explicitly: when the caller is a
    // dependent, the anchor's own row has billed_to_participant_id = null,
    // so it never matches the groupMembers query above (which only ever
    // returns the anchor's dependents) — omitting it here silently dropped
    // the anchor's own order total from combinedPoolable/combinedLocked
    // whenever a dependent (not the owner) was the one being evaluated,
    // recreating this exact bug one level down. A Set dedups the owner
    // case, where groupAnchorId === participant.id already.
    const memberIds = Array.from(
      new Set([groupAnchorId, participant.id, ...(groupMembers ?? []).map((m: { id: string }) => m.id)]),
    );
    const componentsById = new Map<string, ParticipantAmountComponents>([[participant.id, ownComponents]]);
    for (const id of memberIds) {
      if (componentsById.has(id)) continue;
      const components = await computeParticipantAmountComponents(admin, id);
      if (components === null) {
        return errorResponse("INTERNAL_ERROR", "Failed to compute the amount due", 500);
      }
      componentsById.set(id, components);
    }
    const combinedPoolable = memberIds.reduce((sum, id) => sum + (componentsById.get(id)?.poolable ?? 0), 0);
    const combinedLocked = memberIds.reduce((sum, id) => sum + (componentsById.get(id)?.locked ?? 0), 0);
    if (isDependent && effectiveSplitMode === "full") {
      // The owner explicitly covers this dependent's whole share under
      // 'full' mode — same as bill-summary.tsx's own ownerCoversInFull —
      // so leaving early costs the dependent nothing real; the owner still
      // owes the full combined total regardless of when they leave.
      payableAmount = 0;
    } else if (effectiveSplitMode === "full") {
      // Caller is the owner — their real payable amount is the whole
      // combined bill, every member's orders included.
      payableAmount = combinedPoolable + combinedLocked;
    } else {
      // 'even' — caller's fair share of the pooled subtotal, plus their
      // own locked amount, same formula as AccountScreen.tsx's own
      // myShareOfCombined and confirm-card-payment's own perSharePoolable.
      payableAmount = combinedPoolable / memberIds.length + ownComponents.locked;
    }
  }
  if (payableAmount > 0.005) {
    return errorResponse(
      hasBillingGroup ? "HAS_UNPAID_BALANCE" : "HAS_PENDING_ORDERS",
      hasBillingGroup ? "This participant has an unpaid balance in this combined account" : "An order already exists for this participant in this session",
      409,
    );
  }

  const leftAt = new Date().toISOString();
  const { error: leaveError } = await admin
    .from("session_participants")
    .update({
      left_at: leftAt,
      left_reason: reason,
      left_reason_other: reason === "other" ? (reasonOther as string).trim() : null,
    })
    .eq("id", participant.id);
  if (leaveError) {
    console.error("leave-session update failed", leaveError);
    return errorResponse("INTERNAL_ERROR", "Failed to record leaving the session", 500);
  }

  let sessionClosed = false;
  if (session.status === "open") {
    const { data: remaining } = await admin
      .from("session_participants")
      .select("id")
      .eq("session_id", sessionId)
      .is("left_at", null)
      .limit(1);

    if (!remaining || remaining.length === 0) {
      // Same close-session gate (Backend Schema §4) — if some other,
      // already-settled part of the table still has an unpaid share on
      // record, leave the session open for staff to resolve manually
      // rather than silently closing out from underneath it.
      const { data: unpaidShares } = await admin
        .from("payment_participant_shares")
        .select("id, payments!inner(session_id)")
        .eq("payments.session_id", sessionId)
        .eq("status", "pending")
        .limit(1);

      if (!unpaidShares || unpaidShares.length === 0) {
        const { error: closeError } = await admin
          .from("table_sessions")
          .update({ status: "closed", closed_at: leftAt })
          .eq("id", sessionId);
        if (!closeError) {
          sessionClosed = true;
          if (session.tables?.table_type !== "bar") {
            await admin.from("tables").update({ status: "awaiting_cleaning" }).eq("id", session.table_id);
          }
        } else {
          console.error("leave-session auto-close failed", closeError);
        }
      }
    }
  }

  return jsonResponse({ status: "left", session_closed: sessionClosed }, 200);
});
