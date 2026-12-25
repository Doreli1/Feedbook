import { useCallback, useEffect, useState } from 'react';
import { splitSharedItemCost } from '@feedbook/item-share-math';
import { supabase } from './supabase';

export interface AccountOrderItem {
  id: string;
  dishName: string;
  // Dish's own serving-size choice, e.g. "350 גרם" vs "700 גרם" (Backend
  // Schema §3.1 dish_size_options — order_items.dish_size_option_id) —
  // null for a dish with no size options. Distinct from modifiers below:
  // picking a size changes which variant of the dish this IS and sets
  // unitPrice itself; a modifier is an optional customization layered on
  // top of whichever size was picked.
  sizeOptionName: string | null;
  quantity: number;
  unitPrice: number;
  modifierTotal: number;
  // Per-modifier breakdown (2026-10-21, per explicit request) — a modifier
  // with priceDelta > 0 is a paid add-on (e.g. a drink); 0 means it's a
  // free customization bundled into the dish price (dish_modifier_options'
  // own "0 = included, positive = paid add-on" convention). Used by the
  // master row to pull paid add-ons into their own separate list instead
  // of folding them into the dish's merged price. servingVariantName
  // mirrors sizeOptionName above but for a modifier's own serving format
  // (e.g. a beer add-on offered "שליש חבית" vs "חצי חבית" at different
  // prices — Backend Schema modifier_option_serving_variants).
  modifiers: { name: string; priceDelta: number; servingVariantName: string | null }[];
  status: 'in_progress' | 'ready' | 'served' | 'cancelled';
  cancellationReason: string | null;
  // Set when a waiter opened a cancellation request for this item that a
  // manager hasn't decided yet (request-order-item-cancellation's pending
  // path) — surfaced so the manager sees it needs a decision.
  pendingCancellationRequestId: string | null;
  // "Split this item with table-mates" sync (2026-12-10, real feature —
  // closes the Web Admin item-sharing gap flagged earlier this session).
  // Set only on the ORDERER's own row, only once the share is RESOLVED with
  // >=1 real acceptance (a still-pending or fully-declined request is
  // exactly as poolable as one never proposed — same rule
  // calculate_participant_amount_components itself uses, mirrored here).
  // displayNumbers are the other diners' own AccountParticipant.displayNumber
  // (a sub_account_number/ticket number) — staff identify diners by account
  // number here, never by personal name (no name field exists on this
  // surface at all, confirmed directly: AccountsScreen.tsx never reads
  // user_profiles anywhere).
  sharedWithDisplayNumbers: string[] | null;
  // This diner's own prorated slice of lineTotal+modifierTotal once shared
  // — null means "not shared, full lineTotal stands." The table renders the
  // same struck-through-full/bold-prorated treatment mobile's own
  // AccountScreen.tsx already ships.
  proratedAmount: number | null;
}

// Synthetic row (2026-12-10) — a dish someone ELSE ordered and THIS
// participant accepted into never appears in `participant.items` (that
// array is built straight from order_items.participant_id, which is always
// the orderer's own). Surfaced as its own list instead of forcing it into
// the real per-item array, so ParticipantItemTable can render it with its
// own distinct "(הוזמן ע״י X)" framing rather than pretending it's one of
// this diner's own orders.
export interface AcceptedSharedItem {
  id: string;
  dishName: string;
  orderedByDisplayNumber: string;
  myShare: number;
}

export interface AccountParticipant {
  participantId: string;
  // Table: the diner's own sub_account_number. Bar: the pickup-ticket
  // number instead, per PRD §5.1.5/App Flow §3.10 ("שורת בר מוצגת לפי
  // מספרי כרטיסי האיסוף... במקום מספרי חשבון-משנה אישיים").
  displayNumber: string;
  // Real feature (2026-12-10, explicit user request) — the diner's own
  // real name, as the level-2 table's new first column. Fetched via
  // get_participant_display_names (user_profiles is owner-only RLS; this
  // surface otherwise never reads it at all, by design — see that
  // function's own migration comment). null while unresolved or for a bar
  // ticket whose diner never signed in with a real profile.
  displayName: string | null;
  items: AccountOrderItem[];
  // This diner's own REAL share of the bill (2026-12-14, explicit user
  // report/question — see the live Dor/Uri/Shimon test below) — same
  // group-aware figure confirm-card-payment/confirm-cash-payment would
  // actually charge, not just this diner's own raw order total. Starts as
  // the raw sum of their own non-cancelled items (same exclusion rule as
  // AccountRow.totalCost), same as always, 2026-10-21 per explicit request
  // ("נתח של סך התשלום לכל סועד") — but once a real personal-account group
  // exists (session_participants.billed_to_participant_id), this is
  // overwritten below by the real even/full-split math, mirroring
  // confirm-card-payment's own perSharePoolable/combinedSubtotal exactly
  // (locked item-share amounts are always added back individually, never
  // pooled — same separation as everywhere else in this codebase). Real
  // bug found live: this screen never read billed_to_participant_id/
  // account_split_mode at all before this fix — a diner who joined another
  // diner's personal account with an even split still showed their own
  // unpooled raw total here, which could differ substantially from what a
  // real card charge would actually be (confirmed live: 165/122 shown here
  // for two diners actually grouped "even", vs. the real 143.50/143.50 a
  // real charge would produce).
  totalCost: number;
  // This diner's own tip (payment_participant_shares.tip_amount, keyed by
  // participant_id this time instead of summed per-session) — 2026-10-21,
  // per explicit request for a standalone, per-diner tip data point feeding
  // a future "קופת טיפים" (shared tip pool) aggregate and analytics. Real
  // since confirm-card-payment/confirm-cash-payment started writing these
  // rows (2026-11-08/09) — resolved via order.session_participants.id,
  // which is now real and stable for a bar diner too (bar_ticket_number
  // lives on session_participants as of 2026-10-15, assigned once at
  // join-session and reused by every order), not bar-excluded anymore.
  tipAmount: number;
  // Real feature (2026-12-02, explicit user request/concern) — a diner can
  // declare a tip will be handed to staff in cash at the table instead of
  // riding along with their card charge (payment_participant_shares.
  // tip_payment_method, 20261202120000_tip_payment_method.sql). This is
  // SELF-DECLARED, never verified: there's no technical way to confirm cash
  // actually changes hands. Surfaced here specifically so the UI can mark a
  // cash-declared tip as unconfirmed instead of folding it silently into
  // tipAmount as if it were as certain as a card tip — a real, serious gap
  // found live: an end-of-shift mismatch between a diner's declared cash tip
  // and what staff actually collected could otherwise look like unreported
  // cash or theft, when the honest explanation may simply be that the diner
  // never left it. null when tipAmount is 0 (nothing declared either way).
  tipPaymentMethod: 'cash' | 'card' | null;
  // How THIS diner settled their own share (payments.payment_method,
  // resolved through their own payment_participant_shares row) — moved
  // here from AccountRow 2026-10-22, per explicit request: payment method
  // is naturally a per-diner fact (each participant can settle separately,
  // by_item or even), not a session-wide one. Real for the bar too — see
  // tipAmount's own comment above.
  paymentMethod: 'credit_card' | 'cash' | null;
  // This diner's own share status (payment_participant_shares.status) —
  // 2026-10-22, per explicit request to show "פתוח"/"שולם" per personal
  // account, not just at the session level. 'open' when there's no share
  // row yet (nothing paid) or it's still 'pending'; 'paid' once their share
  // is settled. Real for the bar too — see tipAmount's own comment above.
  paymentStatus: 'open' | 'paid';
  // Cash verification procedure sync (2026-12-19, explicit user request) —
  // only meaningful when paymentMethod is 'cash' (always false otherwise).
  // A cash payment is collected (paymentStatus 'paid') the moment confirm-
  // cash-payment runs, but that's a DIFFERENT fact from whether the physical
  // cash was actually counted and verified against the real amount due — see
  // 20261219100000_cash_payment_declarations.sql's own comment. True once
  // this payment's own cash_payment_declarations row has payment_id set
  // (confirm-cash-payment sets it together with finalized_at, atomically —
  // see that function's own comment). AccountsScreen.tsx uses this to flip
  // the "מזומן, לא מאומת" badges to a verified one, and to show "שולם, לא
  // מאומת" instead of a plain "שולם" status while it's still false — a cash
  // payment's own tipPaymentMethod is covered by the exact same flag too
  // (confirm-cash-payment always collects the bill and any cash tip as one
  // combined handoff, never two separate declarations).
  cashVerified: boolean;
  // Real feature (2026-12-20, explicit user report/request) — live example
  // that prompted this: Uri (908070) showing ₪469 and Shimon (514473)
  // showing ₪0 in the same session looked to the user like a calculation
  // bug. It wasn't — session_participants.billed_to_participant_id joined
  // Shimon to Uri's personal account under account_split_mode 'full', and
  // the grouping math below (totalCost's own comment) correctly folded
  // Shimon's bill into Uri's and zeroed Shimon's own. That real math was
  // already right (fixed 2026-12-14) but gave staff no visual cue that a
  // ₪0 row is an intentional shared-billing outcome, not a glitch — this
  // field is that cue. 1 for a solo diner (the common case); the real
  // group size (>= 2) for every member of a billed_to_participant_id group,
  // regardless of split mode ('even' or 'full') or which member is the
  // anchor — set in the SAME groupsByAnchorId loop that computes totalCost,
  // from that same `members.length`. AccountsScreen.tsx shows a small
  // "N סועדים" users-icon badge next to the account id whenever this is > 1.
  groupMemberCount: number;
  // Real feature (2026-12-20, explicit follow-up request) — the badge's
  // tooltip must name WHY this participant's own amount is what it is, not
  // just that a group exists: "Uri paid for Shimon's account", not a generic
  // "accounts are grouped" line. Same 'even'/'full' meaning as
  // session_participants.account_split_mode; null for a solo diner
  // (groupMemberCount === 1 — these three fields always travel together).
  groupSplitMode: 'even' | 'full' | null;
  // True only for the one member whose totalCost absorbed everyone else's
  // under 'full' mode (the group's anchor — the one whose own row holds the
  // real split-mode choice, see splitMode's own comment below) — always
  // false under 'even' mode, where nobody is "the payer". Lets the UI pick
  // "you paid for X" vs "X paid for you" without re-deriving who's who from
  // billed_to_participant_id itself.
  isGroupPayer: boolean;
  // Every OTHER member's own displayName (falling back to their account
  // label when unresolved) joined for display — e.g. "אורי" — so the
  // tooltip can read "X שילם עבורך" / "שילמת עבור X" / "מחולק שווה בשווה עם
  // X" instead of naming no one. Empty string for a solo diner.
  groupOtherMembersLabel: string;
  // Synthetic rows for every item this diner accepted into on someone
  // ELSE's order (2026-12-10) — see AcceptedSharedItem's own comment.
  acceptedSharedItems: AcceptedSharedItem[];
}

export interface AccountRow {
  sessionId: string;
  isBar: boolean;
  tableNumber: string;
  sessionAccountNumber: string;
  // Raw table_sessions.status — reflects whether the session itself can
  // still take orders, nothing more. NOT what the "סטטוס חשבון" badge
  // displays or what gates the cancel-item action — see paymentStatus below
  // for why those two are deliberately different things.
  sessionStatus: 'open' | 'closed';
  // The account's real settlement status — computed bottom-up from its own
  // participants ('paid' only once EVERY participant's own paymentStatus is
  // 'paid'; 'open' otherwise, including when there are no participants at
  // all) — 2026-10-22, per explicit correction: the previous version let
  // sessionStatus (a raw DB flag close-session can set to 'closed' with
  // zero real payment confirmation — see close-session's own gate, which
  // only blocks on an explicit 'pending' share and has nothing to block on
  // when no share rows exist at all) flow DOWN into each participant as a
  // fallback. That's backwards: the parent's status must be an aggregate of
  // its children, never the other way around — two diners at one table, one
  // paid and one still mid-meal, must never show the whole account as
  // "שולם" just because the session row happens to be flagged closed. This
  // is the field the "סטטוס חשבון" badge renders, and what AccountDetailPanel
  // uses to gate the cancel-item action (not sessionStatus) — "paid" is the
  // real reason a credit has to go through the clearing system instead.
  //
  // For a table (non-bar), this is a real bottom-up aggregate even once
  // sessionStatus is 'closed' — NOT a blind "closed ⇒ paid" stamp (that was
  // the 2026-11-03 version of this field; found wrong and fixed 2026-11-08,
  // the same shape of bug as the bar's own 2026-11-04 fix above). The
  // assumption behind the old stamp — that close-session only ever closes a
  // session with real proof every share is paid, or no share data at all —
  // turns out false today: close-session's own unpaid-shares check only
  // ever queries real payment_participant_shares rows, and nothing writes
  // those yet (Stage 6), so it NEVER blocks a close in practice, no matter
  // what a participant's own (locally-tracked) paymentStatus says. A closed
  // table session with a real, still-unpaid participant is a genuine,
  // observed case (not hypothetical) — it shows 'closed' here (renders
  // "טרם שולם", same as the bar's pending state), not 'paid'.
  //
  // The bar is a DIFFERENT model entirely (2026-11-04, explicit user
  // correction, four rounds): there is exactly ONE general shared account
  // per trading day (the one `table_sessions` row scan-qr reuses for every
  // bar diner — see that function's own comment), governed purely by the
  // bar's (or, unconfigured, the restaurant's) operating HOURS, not by
  // individual pickup tickets:
  //   1. 'open' — within hours (sessionStatus 'open'). This is the single
  //      "today's active account" AccountsScreen.tsx renders in its own
  //      primary block at the top of the open tab, regardless of what
  //      bar_close_if_inactive's schedule check will eventually do.
  //   2. 'closed' — hours ended (sessionStatus flips to 'closed' purely on
  //      the clock, via bar_close_if_inactive) with a REAL balance
  //      (totalCost > 0) still outstanding and not every pickup ticket
  //      individually paid. NOT history-eligible (see isAccountSettled
  //      below) — AccountsScreen.tsx renders these in a second "pending,
  //      for the restaurant to review" block, still under the open tab, not
  //      the primary one (there's never more than one 'open' row, but there
  //      can be any number of these).
  //   3. 'paid' — either every real pickup ticket is individually paid
  //      (bottom-up, same shape as the table model below — unreachable
  //      today with a real balance, since bar pseudo-participants have no
  //      real per-diner payment tracking yet, see
  //      AccountParticipant.paymentStatus's own comment: always 'open'; this
  //      starts resolving naturally once Stage 6 lands real per-ticket
  //      payment), OR totalCost is exactly 0 (nothing was ever ordered —
  //      vacuously nothing left to collect, so it's "paid" even though no
  //      real payment ever happened). Either way, history-eligible —
  //      "only status 'שולם' moves to history" is the whole rule.
  paymentStatus: 'open' | 'paid' | 'closed';
  openedAt: string;
  closedAt: string | null;
  participants: AccountParticipant[];
  // Live total — sum of non-cancelled items only (no real payment exists
  // yet, so this is always computed from order_items, never from
  // payment_events — see 12.Feedbook_Accounts_Module_Spec v3 §2/§4).
  totalCost: number;
  cancelledCount: number;
  // Sum of payment_participant_shares.tip_amount for this session (PRD
  // §5.1.5 lists "סך טיפ כולל" alongside the account total) — 0 today for
  // the same reason as paymentMethod above. Includes BOTH confirmed
  // (card) and self-declared (cash) tips — see totalDeclaredCashTip below
  // for the unconfirmed subset that's already counted inside this number.
  totalTip: number;
  // Real feature (2026-12-02) — the portion of totalTip that's a
  // self-declared cash tip (AccountParticipant.tipPaymentMethod === 'cash'),
  // not yet confirmed by any staff action. A SUBSET of totalTip, not
  // additional to it. Surfaced separately so the account total never reads
  // as "this much cash is guaranteed to be in the tip pool" — see
  // tipPaymentMethod's own comment for why that distinction matters.
  totalDeclaredCashTip: number;
  // Cash verification procedure sync, row-level (2026-12-19, explicit user
  // request) — true the moment ANY participant in this account has a cash
  // tip (tipPaymentMethod === 'cash') that isn't yet verified (see
  // AccountParticipant.cashVerified's own comment). AccountsScreen.tsx's
  // master-row tip cell uses this to show "שולם, לא מאומת" instead of
  // "מאומת" for the whole account the moment even one diner's cash tip
  // still needs a staff member to run CashVerificationModal — mirrors the
  // "at least one unverified ⇒ the whole row reads unverified" rule the
  // user gave explicitly, rather than averaging/hiding a partial gap.
  anyCashTipUnverified: boolean;
  // Credit/cash split of totalCost (2026-10-25, per explicit request) —
  // computed bottom-up same as paymentStatus: sum of each participant's own
  // totalCost, grouped by THEIR OWN paymentMethod (a per-diner fact, not a
  // session-wide one — see AccountParticipant.paymentMethod's own comment).
  // A participant with no payment method yet (null) contributes to neither.
  // Always 0/0 today for the same reason as totalTip.
  totalCredit: number;
  totalCash: number;
  // Cash verification procedure sync, row-level, mirrors
  // anyCashTipUnverified above but for the BILL itself rather than the tip
  // (2026-12-19, explicit user request) — true the moment ANY participant
  // in this account paid their own bill in cash (paymentMethod === 'cash')
  // and that payment isn't yet verified (see AccountParticipant.cashVerified's
  // own comment). AccountsScreen.tsx's master-row totalCash cell uses this to
  // show "מאומת"/"לא מאומת" under ₪totalCash, same "at least one unverified
  // ⇒ the whole row reads unverified" rule.
  anyCashUnverified: boolean;
}

// Single source of truth for "is this account really done" (2026-11-04,
// explicit user request, simplified the same day once the bar's third state
// settled into its final shape) — AccountsScreen.tsx's open/history tab
// split and AccountDetailPanel's cancel-item gate both defer to this instead
// of each re-deriving it from paymentStatus separately. Exactly 'paid': for
// a table that's the existing bottom-up/Stage-6-placeholder meaning; for the
// bar it's "nothing left to collect" (either genuinely all paid, or nothing
// was ever owed) — see AccountRow.paymentStatus's own comment. A bar
// account that's merely 'closed' (hours ended, real balance still
// outstanding) is explicitly NOT settled — it stays visible for the
// restaurant to act on, not history.
export function isAccountSettled(row: AccountRow): boolean {
  return row.paymentStatus === 'paid';
}

interface ItemShareRequestRow {
  id: string;
  orderer_participant_id: string;
  status: 'pending' | 'resolved';
  created_at: string;
  item_share_request_items: { order_item_id: string }[];
  item_share_invites: { invitee_participant_id: string; status: 'pending' | 'accepted' | 'declined' }[];
}

interface RawRow {
  id: string;
  status: AccountOrderItem['status'];
  quantity: number;
  unit_price: number;
  cancellation_reason: string | null;
  dishes: { name: string } | null;
  dish_size_options: { name: string } | null;
  order_item_modifiers:
    | { price_delta_at_order: number; dish_modifier_options: { name: string } | null; modifier_option_serving_variants: { name: string } | null }[]
    | null;
  orders: {
    id: string;
    bar_ticket_number: number | null;
    session_participants: { id: string; user_id: string | null; sub_account_number: string } | null;
    table_sessions: {
      id: string;
      status: 'open' | 'closed';
      session_account_number: string;
      opened_at: string;
      closed_at: string | null;
      tables: { table_number: string; table_type: string | null } | null;
    } | null;
  } | null;
}

// Mirrors useOrderHistory.ts's shape (fetch + refresh, no internal
// Realtime subscription — the consuming screen owns that channel, same
// split as every other screen's own hook in this app) — but grouped into
// session/table rows instead of a flat item list, per PRD §5.1.5 / App
// Flow §3.10 ("חשבונות" module).
export function useAccounts(restaurantId: string | undefined) {
  const [rows, setRows] = useState<AccountRow[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!restaurantId) {
      setRows([]);
      setLoading(false);
      return;
    }
    // EOD sweep for ordinary tables (2026-11-21, real feature — see
    // close_zero_balance_table_sessions' own migration comment) — same
    // "piggyback on whichever staff screen happens to be open" pattern as
    // bar_close_if_inactive just below, not a real cron (none exists in
    // this project). Awaited on its own, before the main fetch, so a
    // session it just closed is immediately reflected as 'paid'/history-
    // eligible in THIS refresh, not one cycle later. A no-op whenever
    // restaurant_is_active() is still true, so this never fires mid-service.
    if (restaurantId) {
      await supabase.rpc('close_zero_balance_table_sessions', { p_restaurant_id: restaurantId });
    }

    const [
      { data },
      { data: pendingRequests },
      { data: paymentRows },
      { data: zeroOrderBarSessions },
      { data: allTableParticipants },
      { data: itemShareRequests },
      { data: cashDeclarations },
      { data: cashTipSweepCalls },
    ] = await Promise.all([
      supabase
        .from('order_items')
        .select(
          'id, status, quantity, unit_price, cancellation_reason, dishes(name), dish_size_options(name), order_item_modifiers(price_delta_at_order, dish_modifier_options(name), modifier_option_serving_variants(name)), orders!inner(id, bar_ticket_number, session_participants(id, user_id, sub_account_number), table_sessions!inner(id, restaurant_id, status, session_account_number, opened_at, closed_at, tables(table_number, table_type)))',
        )
        .eq('orders.table_sessions.restaurant_id', restaurantId)
        .returns<RawRow[]>(),
      supabase
        .from('order_item_cancellation_requests')
        .select('id, order_item_id, order_items!inner(orders!inner(table_sessions!inner(restaurant_id)))')
        .eq('status', 'pending')
        .eq('order_items.orders.table_sessions.restaurant_id', restaurantId)
        .returns<{ id: string; order_item_id: string }[]>(),
      supabase
        .from('payments')
        .select(
          'id, session_id, payment_method, payment_participant_shares(participant_id, tip_amount, tip_payment_method, status), table_sessions!inner(restaurant_id)',
        )
        .eq('table_sessions.restaurant_id', restaurantId)
        .returns<
          {
            id: string;
            session_id: string;
            payment_method: string | null;
            payment_participant_shares: {
              participant_id: string;
              tip_amount: number;
              tip_payment_method: 'cash' | 'card' | null;
              status: 'pending' | 'paid';
            }[];
          }[]
        >(),
      // Real bug found 2026-11-05: the order_items-driven query above can
      // never produce a row for a session with zero orders — exactly what
      // today's freshly (proactively) opened bar account looks like before
      // its first order. Fetched separately and merged in below so the
      // bar's own general account shows up — at ₪0 — the moment it exists.
      //
      // NOT scoped to status='open' (2026-11-05, second real bug found the
      // same day): a zero-order account that then CLOSES (bar hours ended
      // with nobody ordering — a completely ordinary day) fell into a gap
      // between the two queries — no orders to be found by the one above,
      // no longer 'open' for an earlier version of this one — and simply
      // vanished from both the open tab and history entirely. Every bar
      // session with zero orders, open or closed, is fetched here; the
      // existing client-side date filter in AccountsScreen.tsx (same one
      // that already bounds the order_items-driven rows — this query is no
      // less bounded than that one) keeps history from accumulating
      // unboundedly, same as it's always worked for every other row. Still
      // scoped to the bar specifically, not every zero-order table scan
      // ever — that's out of scope here, same as it's always been.
      //
      // bar_close_if_inactive is also called here (2026-11-05, real gap
      // found live) — there's no cron, and until now nothing on this
      // screen ever triggered the proactive-open/schedule-close check
      // (only BarOrdersScreen/TableStatusBoard's own polling, or a diner's
      // scan, did), so simply opening the Accounts screen before any of
      // those had happened could show nothing at all even well past the
      // bar's own opening hour.
      supabase.rpc('bar_close_if_inactive', { p_restaurant_id: restaurantId }).then(() =>
        supabase
          .from('table_sessions')
          .select('id, session_account_number, status, opened_at, closed_at, tables!inner(table_number, table_type)')
          .eq('restaurant_id', restaurantId)
          .eq('tables.table_type', 'bar')
          .returns<
            { id: string; session_account_number: string; status: 'open' | 'closed'; opened_at: string; closed_at: string | null; tables: { table_number: string } | null }[]
          >(),
      ),
      // Real gap found 2026-11-08, same user request that surfaced the
      // closed-table-paid-status bug above: a diner who scans in and joins
      // a table (a real session_participants row) but never places an
      // order has no order_items at all — the main query above is driven
      // entirely by order_items, so such a diner never produces a
      // participant entry and simply never appears in the account's own
      // breakdown, even though the restaurant may want it on record that
      // they were there. Fetched separately (every table-type
      // session_participant for this restaurant, not scoped to any one
      // session) and merged in below, once per session that the main query
      // already produced a row for. Table-only, like zeroOrderBarSessions
      // above — the bar deliberately has no per-diner identity to merge in
      // (AccountRow.isBar's own participants are keyed by pickup ticket,
      // not session_participants; see scan-qr's own comment on why).
      // billed_to_participant_id/account_split_mode added (2026-12-14) —
      // see AccountParticipant.totalCost's own comment for why this query
      // (already fetching every table session_participant for the
      // restaurant, unscoped to one session) is the natural single place to
      // source the personal-account group lookup used by the real-charge
      // pass further below.
      supabase
        .from('session_participants')
        .select('id, session_id, user_id, sub_account_number, left_at, billed_to_participant_id, account_split_mode, table_sessions!inner(restaurant_id)')
        .eq('table_sessions.restaurant_id', restaurantId)
        .returns<
          {
            id: string;
            session_id: string;
            user_id: string | null;
            sub_account_number: string;
            left_at: string | null;
            billed_to_participant_id: string | null;
            account_split_mode: 'even' | 'full';
          }[]
        >(),
      // "Split this item with table-mates" sync (2026-12-10) — Web Admin had
      // ZERO awareness of this feature until now (confirmed directly: no
      // query anywhere in this app ever touched these three tables).
      // created_at is fetched for the same reason mobile's own
      // itemShareMath.ts fetches it (findLiveOrdererRequestForItem's own
      // comment there): a dish re-shared after an earlier fully-declined
      // attempt leaves the dead request's own row sitting in the data
      // forever (nothing ever deletes it) — picking the latest LIVE one by
      // createdAt is what keeps that from being ambiguous.
      supabase
        .from('item_share_requests')
        .select(
          'id, orderer_participant_id, status, created_at, item_share_request_items(order_item_id), item_share_invites(invitee_participant_id, status), table_sessions!inner(restaurant_id)',
        )
        .eq('table_sessions.restaurant_id', restaurantId)
        .returns<ItemShareRequestRow[]>(),
      // Cash verification procedure sync (2026-12-19, explicit user request)
      // — see AccountParticipant.cashVerified's own comment below for the
      // full story. A declaration only ever gets payment_id set at the same
      // moment it's finalized (confirm-cash-payment's own declaration-
      // finalize update sets both together) — so payment_id not null is
      // exactly "this cash payment's physical count was verified".
      supabase
        .from('cash_payment_declarations')
        .select('payment_id')
        .eq('restaurant_id', restaurantId)
        .not('payment_id', 'is', null)
        .returns<{ payment_id: string | null }[]>(),
      // Table-wide cash-tip sweep (2026-12-20) — see
      // AccountParticipant.cashVerified's own comment below. A swept
      // payment's cash tip only counts as verified once the sweep call
      // that claims it is actually RESOLVED by a waiter, not merely
      // created — mirrors cash_payment_declarations.payment_id only ever
      // being set at finalize time above, just reached by filtering on the
      // call's own status instead (a 'cash_tip_sweep' call has no
      // payment_id/finalized_at of its own — see 20261220150000_cash_tip_
      // sweep.sql's own comment).
      supabase
        .from('waiter_calls')
        .select('cash_tip_sweep_payment_ids, table_sessions!inner(restaurant_id)')
        .eq('call_type', 'cash_tip_sweep')
        .eq('status', 'resolved')
        .eq('table_sessions.restaurant_id', restaurantId)
        .returns<{ cash_tip_sweep_payment_ids: string[] | null }[]>(),
    ]);

    const pendingByItemId = new Map((pendingRequests ?? []).map((r) => [r.order_item_id, r.id]));
    const totalTipBySessionId = new Map<string, number>();
    const totalDeclaredCashTipBySessionId = new Map<string, number>();
    const tipByParticipantId = new Map<string, number>();
    const tipPaymentMethodByParticipantId = new Map<string, 'cash' | 'card' | null>();
    const paymentMethodByParticipantId = new Map<string, 'credit_card' | 'cash' | null>();
    const paymentStatusByParticipantId = new Map<string, 'open' | 'paid'>();
    // Cash verification procedure sync (2026-12-19) — see
    // AccountParticipant.cashVerified's own comment below.
    const verifiedPaymentIds = new Set((cashDeclarations ?? []).map((d) => d.payment_id).filter((id): id is string => id !== null));
    // Table-wide cash-tip sweep (2026-12-20) — a SEPARATE source of
    // "verified", for a card payment's own cash-declared tip (never
    // covered by cash_payment_declarations above at all — see
    // 20261220150000_cash_tip_sweep.sql's own comment).
    const verifiedSweptPaymentIds = new Set((cashTipSweepCalls ?? []).flatMap((c) => c.cash_tip_sweep_payment_ids ?? []));
    const cashVerifiedByParticipantId = new Map<string, boolean>();
    // Diner name column (2026-12-10) — participantKey -> user_id, resolved
    // to a real display_name in one batched RPC call once every row has
    // been processed (see get_participant_display_names's own call below).
    const userIdByParticipantKey = new Map<string, string>();
    for (const p of paymentRows ?? []) {
      // Safe to apply uniformly per payment row: a credit-card payment's
      // cashVerified only ever matters for its tip_payment_method==='cash'
      // check (anyCashTipUnverified below) — its own paymentMethod is
      // 'credit_card', so anyCashUnverified (which requires paymentMethod
      // ==='cash') never reads this flag for that row either way.
      const isVerifiedCashPayment =
        (p.payment_method === 'cash' && verifiedPaymentIds.has(p.id)) || (p.payment_method === 'credit_card' && verifiedSweptPaymentIds.has(p.id));
      for (const share of p.payment_participant_shares ?? []) {
        totalTipBySessionId.set(p.session_id, (totalTipBySessionId.get(p.session_id) ?? 0) + Number(share.tip_amount));
        tipByParticipantId.set(share.participant_id, (tipByParticipantId.get(share.participant_id) ?? 0) + Number(share.tip_amount));
        tipPaymentMethodByParticipantId.set(share.participant_id, share.tip_payment_method);
        if (share.tip_payment_method === 'cash') {
          totalDeclaredCashTipBySessionId.set(p.session_id, (totalDeclaredCashTipBySessionId.get(p.session_id) ?? 0) + Number(share.tip_amount));
        }
        paymentMethodByParticipantId.set(share.participant_id, p.payment_method as 'credit_card' | 'cash' | null);
        paymentStatusByParticipantId.set(share.participant_id, share.status === 'paid' ? 'paid' : 'open');
        cashVerifiedByParticipantId.set(share.participant_id, isVerifiedCashPayment);
      }
    }
    // Real bug found live (2026-11-21, general account #635287): a diner
    // added to someone else's personal account in 'full' split mode, with
    // ZERO order value of their own, genuinely IS settled the moment
    // confirm-card-payment runs — it writes them a real
    // payment_participant_shares row (status 'paid', amount_paid 0) AND
    // sets their own left_at, same as every other member of that payment.
    // But neither signal was ever consulted below for a participant who has
    // no order_items at all (the allTableParticipants merge-in path, just
    // below, used to hardcode 'open'/0/null unconditionally) — so this
    // diner's own badge stayed "טרם שולם" forever, even though their phone
    // had already shown "שולם ונסגר" and kicked them back to their profile.
    // left_at is the more authoritative of the two (set by every real
    // settlement path, including the new close_zero_balance_table_sessions
    // EOD sweep, which writes no payment_participant_shares row at all) —
    // checked as an OR alongside the real share status, never instead of it.
    const leftAtByParticipantId = new Set((allTableParticipants ?? []).filter((sp) => sp.left_at !== null).map((sp) => sp.id));
    function resolvedPaymentStatus(participantId: string | null | undefined): 'open' | 'paid' {
      if (!participantId) return 'open';
      return paymentStatusByParticipantId.get(participantId) === 'paid' || leftAtByParticipantId.has(participantId) ? 'paid' : 'open';
    }
    // Personal-account group lookup (2026-12-14) — see
    // AccountParticipant.totalCost's own comment for the full story. Read
    // once here from allTableParticipants (every real table
    // session_participant for this restaurant), applied below once every
    // participant's raw totalCost is final.
    const billedToByParticipantId = new Map((allTableParticipants ?? []).map((sp) => [sp.id, sp.billed_to_participant_id]));
    const splitModeByParticipantId = new Map((allTableParticipants ?? []).map((sp) => [sp.id, sp.account_split_mode]));

    // Diner display names for bar pickup tickets aren't needed here (the
    // row shows the ticket number itself, same as useOrders.ts's kitchen
    // queue) — unlike that screen, this one has no per-diner name to batch.
    const bySession = new Map<string, AccountRow>();
    for (const row of data ?? []) {
      const order = row.orders;
      const session = order?.table_sessions;
      if (!order || !session) continue;
      const isBar = order.bar_ticket_number !== null;

      let sessionRow = bySession.get(session.id);
      if (!sessionRow) {
        sessionRow = {
          sessionId: session.id,
          isBar,
          tableNumber: session.tables?.table_number ?? '—',
          sessionAccountNumber: session.session_account_number,
          sessionStatus: session.status,
          // Recomputed below from the final participants list once every
          // row has been processed — these starting values are never read.
          paymentStatus: 'open',
          totalCredit: 0,
          totalCash: 0,
          openedAt: session.opened_at,
          closedAt: session.closed_at,
          participants: [],
          totalCost: 0,
          cancelledCount: 0,
          totalTip: totalTipBySessionId.get(session.id) ?? 0,
          totalDeclaredCashTip: totalDeclaredCashTipBySessionId.get(session.id) ?? 0,
          // Recomputed below from the final participants list, same as
          // totalCredit/totalCash above — this starting value is never read.
          anyCashTipUnverified: false,
          anyCashUnverified: false,
        };
        bySession.set(session.id, sessionRow);
      }

      // Table: one participant row per diner (sub_account_number). Bar: one
      // participant "row" per order's own ticket number — a bar order has
      // no session_participants link worth grouping by (see scan-qr's own
      // comment on why the bar never tracks per-diner identity).
      const participantKey = isBar ? `bar-${order.id}` : (order.session_participants?.id ?? order.id);
      const displayNumber = isBar ? String(order.bar_ticket_number).padStart(4, '0') : (order.session_participants?.sub_account_number ?? '—');
      let participant = sessionRow.participants.find((p) => p.participantId === participantKey);
      if (!participant) {
        // The row itself is still keyed per order for the bar (participantKey
        // above) — unchanged. But the real payment lookup below is NOT
        // bar-excluded anymore (real bug found live 2026-11-09, same shape
        // as the closed-session-≠-paid fix: a bar diner paid for real via
        // confirm-card-payment/confirm-cash-payment — a genuine
        // payment_participant_shares row exists, keyed to their real
        // session_participants.id — yet this row stayed hardcoded 'open'/0/
        // null forever). The "bar has no stable per-diner identity" reasoning
        // this used to rely on stopped being true on 2026-10-15
        // (bar_ticket_as_personal_account): a bar diner's ticket number is
        // assigned once at join-session and reused by every order they
        // place, so order.session_participants?.id is exactly as real and
        // stable for the bar as it already is for a table.
        const realParticipantId = order.session_participants?.id;
        const tipAmount = !realParticipantId ? 0 : (tipByParticipantId.get(realParticipantId) ?? 0);
        const tipPaymentMethod = !realParticipantId ? null : (tipPaymentMethodByParticipantId.get(realParticipantId) ?? null);
        const paymentMethod = !realParticipantId ? null : (paymentMethodByParticipantId.get(realParticipantId) ?? null);
        const paymentStatus = resolvedPaymentStatus(realParticipantId);
        const cashVerified = !realParticipantId ? false : (cashVerifiedByParticipantId.get(realParticipantId) ?? false);
        if (order.session_participants?.user_id) userIdByParticipantKey.set(participantKey, order.session_participants.user_id);
        participant = {
          participantId: participantKey,
          displayNumber,
          displayName: null,
          items: [],
          totalCost: 0,
          tipAmount,
          tipPaymentMethod,
          paymentMethod,
          paymentStatus,
          cashVerified,
          // Overwritten with the real group size/split-mode/other-members
          // label below (groupsByAnchorId) once every participant row for
          // this session exists — these starting values are never read for
          // a table; a bar order never enters that loop at all (isBar is
          // skipped there), so they're the real, final values there.
          groupMemberCount: 1,
          groupSplitMode: null,
          isGroupPayer: false,
          groupOtherMembersLabel: '',
          acceptedSharedItems: [],
        };
        sessionRow.participants.push(participant);
      }

      const modifiers = (row.order_item_modifiers ?? []).map((m) => ({
        name: m.dish_modifier_options?.name ?? '',
        priceDelta: Number(m.price_delta_at_order),
        servingVariantName: m.modifier_option_serving_variants?.name ?? null,
      }));
      const modifierTotal = modifiers.reduce((sum, m) => sum + m.priceDelta, 0);
      participant.items.push({
        id: row.id,
        dishName: row.dishes?.name ?? '',
        sizeOptionName: row.dish_size_options?.name ?? null,
        quantity: row.quantity,
        unitPrice: Number(row.unit_price),
        modifierTotal,
        modifiers,
        status: row.status,
        cancellationReason: row.cancellation_reason,
        pendingCancellationRequestId: pendingByItemId.get(row.id) ?? null,
        // Filled in by the item-share pass below, once every item_items
        // row has been pushed and every participant exists to attribute a
        // synthetic row to.
        sharedWithDisplayNumbers: null,
        proratedAmount: null,
      });

      if (row.status === 'cancelled') {
        sessionRow.cancelledCount += 1;
      } else {
        const itemTotal = (Number(row.unit_price) + modifierTotal) * row.quantity;
        sessionRow.totalCost += itemTotal;
        participant.totalCost += itemTotal;
      }
    }

    // Merge in any bar session (open OR closed) the loop above never
    // touched because it has zero orders — see zeroOrderBarSessions's own
    // fetch comment above for why this isn't scoped to open-only. Empty on
    // purpose: no participants, ₪0 — exactly what "general account for a
    // day nobody ordered from" honestly looks like, whether it's today's
    // still-open account or a past, fully-uneventful day in history.
    for (const session of zeroOrderBarSessions ?? []) {
      if (bySession.has(session.id)) continue;
      bySession.set(session.id, {
        sessionId: session.id,
        isBar: true,
        tableNumber: session.tables?.table_number ?? '—',
        sessionAccountNumber: session.session_account_number,
        sessionStatus: session.status,
        // Recomputed below from the final participants list, same as every
        // other sessionRow — this starting value is never read.
        paymentStatus: 'open',
        openedAt: session.opened_at,
        closedAt: session.closed_at,
        participants: [],
        totalCost: 0,
        cancelledCount: 0,
        totalTip: 0,
        totalDeclaredCashTip: 0,
        anyCashTipUnverified: false,
        totalCredit: 0,
        totalCash: 0,
        anyCashUnverified: false,
      });
    }

    // Merge in a diner who joined a table (a real session_participants row)
    // but never placed an order — real gap found 2026-11-08, same report
    // that surfaced the closed-table-paid-status bug above. Only added to a
    // session the main query already produced a row for (never creates a
    // session on its own, unlike zeroOrderBarSessions above — a table
    // session with ZERO orders from anyone is still out of scope here, same
    // as it's always been) and only when that participant doesn't already
    // have a real entry from an actual order. ₪0 here, but NOT a blind
    // 'open' (real bug found live 2026-11-21, general account #635287 —
    // see resolvedPaymentStatus's own comment above): this diner may well
    // already be genuinely settled (a real payment_participant_shares row,
    // or left_at) despite having zero order_items of their own — a zero-
    // order diner added to someone else's account in 'full' split mode is
    // exactly that case, and this is the ONLY path that ever builds their
    // participant entry at all, so it must resolve the real status itself,
    // not assume a later normalization pass will fix it up (that pass only
    // ever runs once the whole SESSION is no longer 'open', which a diner
    // who left early from an otherwise still-active table never waits for).
    for (const sp of allTableParticipants ?? []) {
      const sessionRow = bySession.get(sp.session_id);
      if (!sessionRow || sessionRow.isBar) continue;
      if (sessionRow.participants.some((p) => p.participantId === sp.id)) continue;
      if (sp.user_id) userIdByParticipantKey.set(sp.id, sp.user_id);
      sessionRow.participants.push({
        participantId: sp.id,
        displayNumber: sp.sub_account_number,
        displayName: null,
        items: [],
        totalCost: 0,
        tipAmount: tipByParticipantId.get(sp.id) ?? 0,
        tipPaymentMethod: tipPaymentMethodByParticipantId.get(sp.id) ?? null,
        paymentMethod: paymentMethodByParticipantId.get(sp.id) ?? null,
        paymentStatus: resolvedPaymentStatus(sp.id),
        cashVerified: cashVerifiedByParticipantId.get(sp.id) ?? false,
        // Recomputed below from the final participants list, same as
        // totalCost — these starting values are never read.
        groupMemberCount: 1,
        groupSplitMode: null,
        isGroupPayer: false,
        groupOtherMembersLabel: '',
        acceptedSharedItems: [],
      });
    }

    // Diner name column (2026-12-10, explicit user request) — one batched
    // RPC call for every real diner across every session this refresh just
    // built, instead of per-row lookups. get_participant_display_names
    // itself re-checks the caller is genuinely staff at a restaurant this
    // user has participated in — never a blind "look up any name" lookup.
    const uniqueUserIds = [...new Set(userIdByParticipantKey.values())];
    if (uniqueUserIds.length > 0) {
      const { data: nameRows, error: nameError } = await supabase.rpc('get_participant_display_names', { p_user_ids: uniqueUserIds });
      if (nameError) {
        console.error('useAccounts: get_participant_display_names failed', nameError);
      } else {
        const displayNameByUserId = new Map((nameRows ?? []).map((r) => [r.user_id, r.display_name]));
        for (const sessionRow of bySession.values()) {
          for (const participant of sessionRow.participants) {
            const userId = userIdByParticipantKey.get(participant.participantId);
            participant.displayName = userId ? (displayNameByUserId.get(userId) ?? null) : null;
          }
        }
      }
    }

    // "Split this item with table-mates" money sync (2026-12-10, real
    // feature — Web Admin had ZERO awareness of this feature before this
    // point, confirmed directly: no query anywhere in this app ever
    // touched item_share_requests/item_share_invites). Mirrors mobile's own
    // itemShareMath.ts exactly: a request only locks money in once
    // 'resolved' with >=1 real acceptance (a still-pending or fully-
    // declined request is exactly as poolable as one never proposed — same
    // rule calculate_participant_amount_components itself uses
    // server-side); the LATEST live (pending or has an acceptance) request
    // per order_item wins, so a dish re-shared after an earlier fully-
    // declined attempt doesn't fall back to that dead row (nothing ever
    // deletes it — see mobile's own findLiveOrdererRequestForItem comment
    // for the full story). Runs after every participant and every raw item
    // exists (including zero-order ones from the merge above), so an
    // accepted invitee can always be found regardless of fetch order.
    const liveShareRequestByOrderItemId = new Map<string, ItemShareRequestRow>();
    for (const req of itemShareRequests ?? []) {
      const isLive = req.status === 'pending' || req.item_share_invites.some((i) => i.status === 'accepted');
      if (!isLive) continue;
      for (const { order_item_id } of req.item_share_request_items) {
        const existing = liveShareRequestByOrderItemId.get(order_item_id);
        if (!existing || new Date(req.created_at).getTime() > new Date(existing.created_at).getTime()) {
          liveShareRequestByOrderItemId.set(order_item_id, req);
        }
      }
    }
    // Each participant's own locked amount (2026-12-14) — the slice of
    // totalCost that comes from a resolved item-share, in EITHER direction,
    // tracked separately from totalCost itself so the real-charge pass
    // below can pool only the REMAINING, non-locked ("poolable") portion
    // across a personal-account group — same poolable/locked separation
    // confirm-card-payment and mobile's own itemShareMath.ts already use.
    // Keyed by participantId, same keys as sessionRow.participants.
    const lockedAmountByParticipantId = new Map<string, number>();
    for (const sessionRow of bySession.values()) {
      const displayNumberByParticipantId = new Map(sessionRow.participants.map((p) => [p.participantId, p.displayNumber]));
      for (const participant of sessionRow.participants) {
        for (const item of participant.items) {
          if (item.status === 'cancelled') continue;
          const liveRequest = liveShareRequestByOrderItemId.get(item.id);
          const acceptedInvites = (liveRequest?.item_share_invites ?? []).filter((i) => i.status === 'accepted');
          if (!liveRequest || liveRequest.status !== 'resolved' || acceptedInvites.length === 0) continue;
          // Base dish price only — modifierCost: 0 because this screen
          // never merges a paid modifier into the dish row's own math
          // (AccountsScreen.tsx's lineTotal is base-only too — a paid
          // modifier always renders as its own, never-shared sub-row, so
          // there's nothing of it for splitSharedItemCost to touch here).
          const baseTotal = item.unitPrice * item.quantity;
          const { inviteeShare: proratedAmount } = splitSharedItemCost({
            baseCost: baseTotal,
            modifierCost: 0,
            acceptedInviteeCount: acceptedInvites.length,
          });
          // This item's BASE portion was already added at its full value in
          // the main loop above (the common, unshared case) — replace that
          // with the orderer's own prorated slice now that we know it's
          // locked. The modifier portion (already folded into that same
          // main-loop total) is untouched, so it stays fully the orderer's.
          participant.totalCost += proratedAmount - baseTotal;
          lockedAmountByParticipantId.set(participant.participantId, (lockedAmountByParticipantId.get(participant.participantId) ?? 0) + proratedAmount);
          item.proratedAmount = proratedAmount;
          item.sharedWithDisplayNumbers = acceptedInvites.map((i) => displayNumberByParticipantId.get(i.invitee_participant_id) ?? '—');
          for (const invite of acceptedInvites) {
            const inviteeParticipant = sessionRow.participants.find((p) => p.participantId === invite.invitee_participant_id);
            if (!inviteeParticipant) continue; // every real session_participant has a row by now — defensive only
            inviteeParticipant.totalCost += proratedAmount;
            lockedAmountByParticipantId.set(
              inviteeParticipant.participantId,
              (lockedAmountByParticipantId.get(inviteeParticipant.participantId) ?? 0) + proratedAmount,
            );
            inviteeParticipant.acceptedSharedItems.push({
              id: `${item.id}-${invite.invitee_participant_id}`,
              dishName: item.dishName,
              orderedByDisplayNumber: participant.displayNumber,
              myShare: proratedAmount,
            });
          }
        }
      }
    }

    // Real-charge personal-account group pass (2026-12-14, explicit user
    // report/question) — see AccountParticipant.totalCost's own comment for
    // the full story. Runs after every participant's raw totalCost AND
    // lockedAmountByParticipantId are both final, before the bottom-up
    // paymentStatus pass below (so a dependent correctly zeroed out under
    // 'full' mode here can still resolve to 'paid' there once the session
    // closes, same as confirm-card-payment's own real status: "paid",
    // amount_paid 0 for a 'full'-mode dependent).
    //
    // Table only — NOT run for the bar. A bar "participant" row here is
    // keyed per order (`bar-${order.id}`, see where participants are built
    // above), not per real diner (session_participants.id) the way a table
    // row is — the same diner's two separate rounds already produce two
    // separate rows today, a pre-existing identity gap unrelated to this
    // fix. Grouping math needs one row per real person, so attempting it
    // on the bar's per-order rows would silently double/under-count
    // whenever a diner orders more than once — out of scope here.
    for (const sessionRow of bySession.values()) {
      if (sessionRow.isBar) continue;
      const groupsByAnchorId = new Map<string, AccountParticipant[]>();
      for (const participant of sessionRow.participants) {
        const anchorId = billedToByParticipantId.get(participant.participantId) ?? participant.participantId;
        const group = groupsByAnchorId.get(anchorId) ?? [];
        group.push(participant);
        groupsByAnchorId.set(anchorId, group);
      }
      for (const [anchorId, members] of groupsByAnchorId) {
        // Solo diner (no one billed to them, and they're not billed to
        // anyone else either) — leave their already-correct raw totalCost
        // untouched, same as the common case has always behaved.
        if (members.length <= 1) continue;
        // groupMemberCount (2026-12-20) — real group size for every member,
        // regardless of split mode or which one is the anchor; drives the
        // "N סועדים" users-icon badge on the account id (AccountsScreen.tsx)
        // that tells staff a ₪0 or merged total here is a real shared-
        // billing outcome, not a miscalculation.
        for (const member of members) member.groupMemberCount = members.length;
        const locked = (id: string) => lockedAmountByParticipantId.get(id) ?? 0;
        const combinedPoolable = members.reduce((sum, m) => sum + (m.totalCost - locked(m.participantId)), 0);
        const combinedLocked = members.reduce((sum, m) => sum + locked(m.participantId), 0);
        // The owner's own row holds the real, live split-mode choice
        // (set_account_split_mode only ever updates the caller's own row —
        // see that migration's own comment) — defaults to 'even', same
        // default the mobile client and the DB column itself both use.
        const splitMode = splitModeByParticipantId.get(anchorId) ?? 'even';
        // groupSplitMode/isGroupPayer/groupOtherMembersLabel (2026-12-20,
        // explicit follow-up request) — lets the tooltip name WHY, not just
        // THAT: "X שילם עבורך" for a 'full'-mode dependent, "שילמת עבור X"
        // for the anchor, "מחולק שווה בשווה עם X" under 'even'. Falls back to
        // the raw displayNumber when displayName hasn't resolved (same
        // fallback AccountsScreen.tsx's own name column already uses).
        for (const member of members) {
          member.groupSplitMode = splitMode;
          member.isGroupPayer = splitMode === 'full' && member.participantId === anchorId;
          member.groupOtherMembersLabel = members
            .filter((other) => other.participantId !== member.participantId)
            .map((other) => other.displayName ?? other.displayNumber)
            .join(', ');
        }
        if (splitMode === 'full') {
          // Mirrors confirm-card-payment's own 'full' branch exactly: the
          // owner's real charge is the combined subtotal (everyone's
          // poolable + everyone's locked); every dependent's real charge is
          // 0 — no money actually moves on their behalf.
          for (const member of members) {
            member.totalCost = member.participantId === anchorId ? combinedPoolable + combinedLocked : 0;
          }
        } else {
          // 'even' — only the poolable pool is divided equally across every
          // member (owner included); each member's own locked amount is
          // added back individually, never pooled, no matter who else is in
          // the group — same perSharePoolable shape as confirm-card-payment
          // and bill-summary.tsx's own myShareOfCombined.
          const perSharePoolable = combinedPoolable / members.length;
          for (const member of members) {
            member.totalCost = perSharePoolable + locked(member.participantId);
          }
        }
      }
    }

    // Bottom-up, after every row has been processed and every participant's
    // own paymentStatus/totalCost is final — see AccountRow.paymentStatus's
    // own comment for why tables and the bar use two genuinely different
    // computations here, not one shared rule.
    for (const sessionRow of bySession.values()) {
      // Real bug found 2026-11-05: a participant whose every item got
      // cancelled has totalCost 0 but kept a hardcoded 'open'
      // paymentStatus forever (bar pseudo-participants always start 'open'
      // — see where they're built above; a table participant with no real
      // payment_participant_shares row falls back to 'open' the same way)
      // — showing "טרם שולם" on a ticket/sub-account with literally nothing
      // left to collect. Fixed here, before either paymentStatus
      // computation below reads it, so the table's own bottom-up aggregate
      // benefits the same way a bar account's vacuous zero-balance case
      // already did at the session level (see the isBar branch just below).
      //
      // Gated on the session no longer being 'open' (2026-11-21, real bug
      // found live — user report: a diner still physically seated, who
      // simply hadn't ordered anything yet, showed "שולם" on this screen).
      // An unconditional version of this normalization fed straight into
      // everyParticipantPaid below and made a still-active, nobody's-
      // ordered-yet table read as fully "שולם" the moment it was opened —
      // contradicting the 'open' branch's own stated intent a few lines
      // down ("a freshly-opened empty table must stay 'open'/'פעיל'").
      // Zero balance only means "nothing left to collect" once the account
      // itself is actually done (closed by a real payment, or by the new
      // close_zero_balance_table_sessions EOD sweep below) — not merely
      // "nothing owed at this exact moment" while the visit is still live.
      if (sessionRow.sessionStatus !== 'open') {
        for (const participant of sessionRow.participants) {
          if (participant.totalCost === 0) participant.paymentStatus = 'paid';
        }
      }

      if (sessionRow.isBar) {
        // Vacuously true with zero participants, and now also true whenever
        // every participant's own totalCost is 0 (fixed above) — kept as its
        // own explicit totalCost === 0 check on the session too, since a mix
        // of one zero-balance participant and one real unpaid one must still
        // resolve to "closed", not "paid".
        const everyTicketPaid = sessionRow.participants.every((p) => p.paymentStatus === 'paid');
        sessionRow.paymentStatus =
          sessionRow.sessionStatus === 'open' ? 'open' : sessionRow.totalCost === 0 || everyTicketPaid ? 'paid' : 'closed';
      } else {
        const everyParticipantPaid = sessionRow.participants.length > 0 && sessionRow.participants.every((p) => p.paymentStatus === 'paid');
        sessionRow.paymentStatus =
          sessionRow.sessionStatus === 'open'
            ? everyParticipantPaid
              ? 'paid'
              : 'open'
            : // Closed: real bottom-up check, not a blind 'paid' stamp (real
              // bug found 2026-11-08 — close-session has no real payment
              // integration yet, so it never actually blocks on a genuinely
              // pending share: a closed table session can and does still
              // have participants whose own paymentStatus is 'open'. Mirrors
              // the bar's own fix for the identical shape of bug).
              // totalCost === 0 covers a closed table nobody ever ordered
              // from (same vacuous case as the bar) — not needed on the
              // 'open' branch above, where a freshly-opened empty table must
              // stay 'open'/"פעיל", not read as already "done".
              sessionRow.totalCost === 0 || everyParticipantPaid
              ? 'paid'
              : 'closed';
      }
      for (const participant of sessionRow.participants) {
        if (participant.paymentMethod === 'credit_card') sessionRow.totalCredit += participant.totalCost;
        else if (participant.paymentMethod === 'cash') sessionRow.totalCash += participant.totalCost;
        // At least one unverified cash tip/bill ⇒ the whole row reads
        // unverified (2026-12-19, explicit user rule) — never averaged/
        // hidden away.
        if (participant.tipPaymentMethod === 'cash' && !participant.cashVerified) sessionRow.anyCashTipUnverified = true;
        if (participant.paymentMethod === 'cash' && !participant.cashVerified) sessionRow.anyCashUnverified = true;
      }
    }

    setRows(
      [...bySession.values()].sort((a, b) => {
        // 'open' always first; 'paid' vs 'closed' are both just "not open"
        // and have no defined relative order here — historyRows below
        // re-sorts by closedAt anyway, so this only needs to be a consistent
        // (non-contradictory) ordering, not a meaningful one.
        const rank = (s: AccountRow['paymentStatus']) => (s === 'open' ? 0 : 1);
        if (rank(a.paymentStatus) !== rank(b.paymentStatus)) return rank(a.paymentStatus) - rank(b.paymentStatus);
        return a.tableNumber.localeCompare(b.tableNumber, undefined, { numeric: true });
      }),
    );
    setLoading(false);
  }, [restaurantId]);

  useEffect(() => {
    // Initial fetch on mount/restaurantId change — refresh() sets rows/
    // loading(false) only after its own await resolves, not synchronously
    // in this effect body.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    void refresh();
  }, [refresh]);

  // Self-contained, unlike useOrders.ts's own convention (that hook leaves
  // the channel to Dashboard.tsx, which stays mounted for every tab) —
  // AccountsScreen is only mounted while its own tab is active, so owning
  // the subscription here means it's created/torn down with the screen
  // itself, no wiring needed in Dashboard.tsx.
  useEffect(() => {
    if (!restaurantId) return;
    // Reconnect-on-close (2026-12-12, explicit user request, app-wide
    // sweep) — a bare .subscribe() with no status callback left a dropped
    // socket (CLOSED/CHANNEL_ERROR/TIMED_OUT — a tab backgrounded, brief
    // network loss) silently dead until the next 15s poll tick, same class
    // of bug as mobile's own useAccountItems.ts fix (that hook's own
    // comment has the full story on why CLOSED specifically was never
    // handled anywhere in this codebase before this sweep). Channel name
    // gets a random suffix per connect() attempt — reusing the exact same
    // stable name immediately after removeChannel risks supabase-js
    // handing back the still-tearing-down instance and throwing on .on().
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<typeof supabase.channel>;
    function connect() {
      channel = supabase
        .channel(`accounts-${restaurantId}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, () => void refresh())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'order_item_cancellation_requests' }, () => void refresh())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'table_sessions' }, () => void refresh())
        // Item-sharing + payment sync (2026-12-10, real feature) — this
        // screen used to only ever refresh on an order_items change, so a
        // diner accepting a share, a payment completing, or a priced add-on
        // getting added to an EXISTING item (order_item_modifiers — the same
        // gap found live in mobile's own useAccountItems.ts realtime channel
        // this same day) all sat stale here until the 15s poll below caught
        // up. session_participants is included too — account_split_mode/
        // billed_to_participant_id changes affect totalCost indirectly even
        // though neither is displayed directly.
        .on('postgres_changes', { event: '*', schema: 'public', table: 'item_share_requests' }, () => void refresh())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'item_share_invites' }, () => void refresh())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'order_item_modifiers' }, () => void refresh())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'payment_participant_shares' }, () => void refresh())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'session_participants' }, () => void refresh())
        // Cash verification procedure sync (2026-12-19) — a staff member
        // finalizing CashVerificationModal updates this table, not
        // payment_participant_shares, so without this the "מזומן, לא מאומת"
        // badges would only flip on the next 15s poll instead of live.
        .on('postgres_changes', { event: '*', schema: 'public', table: 'cash_payment_declarations' }, () => void refresh())
        // Table-wide cash-tip sweep (2026-12-20) — a sweep call's own
        // status flipping to 'resolved' is this flow's equivalent signal
        // (see cashTipSweepCalls' own comment above); without this it'd
        // only flip live via the already-subscribed payment_participant_
        // shares/order_items changes that happened to also be true at that
        // exact moment, not reliably.
        .on('postgres_changes', { event: '*', schema: 'public', table: 'waiter_calls' }, () => void refresh())
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') {
            void refresh();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            console.warn('accounts realtime subscribe failed', status, err);
            void refresh();
            if (!cancelled) {
              void supabase.removeChannel(channel);
              retryTimer = setTimeout(connect, 3000);
            }
          }
        });
    }
    connect();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      void supabase.removeChannel(channel);
    };
  }, [restaurantId, refresh]);

  // Periodic re-check (2026-11-05, real gap found live) — same reasoning as
  // useBarStatus.ts's own interval: the wall clock alone crossing the bar's
  // opening hour writes nothing to the DB by itself (nothing to subscribe
  // to above), so a screen left open straight through that moment would
  // otherwise never call refresh() again and never notice today's account
  // was supposed to appear. 15s, same interval as useBarStatus.ts, for the
  // same reason (far from "real time" at 60s, needless load below it).
  useEffect(() => {
    if (!restaurantId) return;
    const interval = setInterval(() => void refresh(), 15_000);
    return () => clearInterval(interval);
  }, [restaurantId, refresh]);

  // Role-gated server-side (request-order-item-cancellation: manager acts
  // immediately, waiter only opens a pending request, kitchen gets 403) —
  // see that function's own comment for why this never writes to
  // payment_events (not a refund — the account hasn't been charged yet).
  async function requestCancellation(orderItemId: string, reason: string) {
    const { data, error } = await supabase.functions.invoke<{ error?: { code: string; message: string } }>('request-order-item-cancellation', {
      body: { order_item_id: orderItemId, reason },
    });
    if (error || data?.error) {
      throw new Error(data?.error?.message ?? 'Failed to request the cancellation');
    }
    void refresh();
  }

  // Manager-only (decide-order-item-cancellation-request itself enforces
  // this server-side too).
  async function decideCancellation(requestId: string, decision: 'approve' | 'reject') {
    const { data, error } = await supabase.functions.invoke<{ error?: { code: string; message: string } }>('decide-order-item-cancellation-request', {
      body: { request_id: requestId, decision },
    });
    if (error || data?.error) {
      throw new Error(data?.error?.message ?? 'Failed to decide the request');
    }
    void refresh();
  }

  return { loading, rows, refresh, requestCancellation, decideCancellation };
}

export interface PaymentEvent {
  id: string;
  eventType: 'charge' | 'refund' | 'tip_added' | 'tip_adjusted' | 'cancellation_refund';
  amount: number;
  reason: string | null;
  createdAt: string;
}

// Lazy, per-row fetch for the "יומן אירועים" tab (opened only when a row is
// expanded, per 12.Feedbook_Accounts_Module_Spec v3 §3) — always empty
// today, since nothing writes to payment_events yet (no real payment flow,
// and the cancellation action deliberately doesn't — see §4). Wired up now
// so the tab works for free once Stage 6 payment lands.
export async function fetchPaymentEvents(sessionId: string): Promise<PaymentEvent[]> {
  const { data } = await supabase
    .from('payment_events')
    .select('id, event_type, amount, reason, created_at')
    .eq('session_id', sessionId)
    .order('created_at', { ascending: false });
  return (data ?? []).map((row) => ({
    id: row.id,
    eventType: row.event_type as PaymentEvent['eventType'],
    amount: Number(row.amount),
    reason: row.reason,
    createdAt: row.created_at,
  }));
}
