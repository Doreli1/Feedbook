import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { extractEdgeFunctionErrorCode } from './edgeFunctionError';

// 'cancelled' (2026-12-23, real feature — see cancel-waiter-call/index.ts's
// own comment): a manager voided a mistaken/no-longer-needed OPEN
// cash_payment/cash_tip_sweep call — permanent, never deleted, since every
// cash declaration is meant to be kept for documentation.
export type WaiterCallStatus = 'open' | 'resolved' | 'cancelled';

export interface KitchenWaiterCall {
  id: string;
  reason: string | null;
  createdAt: string;
  resolvedAt: string | null;
  tableNumber: string;
  // The physical table's own billing account number (2026-12-23, explicit
  // user request) — lets a waiter tell apart two cash declarations on the
  // same table that actually belong to two different visits/accounts
  // (e.g. one left over from an earlier, already-closed account) from two
  // that genuinely belong to the SAME still-open account, instead of
  // having to re-verify identities from scratch each time out of caution.
  accountNumber: string;
  status: WaiterCallStatus;
  // 'cash_payment' (2026-11-08, real feature — see
  // 20261108100000_cash_payment_confirmation.sql): the diner selected
  // "מזומן" on the mobile app's bill-summary screen, not a plain call-
  // waiter press. ServiceScreen.tsx shows this distinctly and resolves it
  // through confirmCashPayment (confirm-cash-payment Edge Function), never
  // the generic resolve — that function also records the real payment and
  // notifies the diner, which a plain resolve must never do.
  // 'cash_tip_sweep' (2026-12-20, real feature — see 20261220150000_
  // cash_tip_sweep.sql's own comment): a system-generated call, never
  // filed by a diner — created once a whole table session closes with some
  // still-unverified cash tip left over from a CARD payment, the one case
  // the 'cash_payment' flow above never covered. Resolved through
  // confirmCashTipSweep (confirm-cash-tip-sweep Edge Function), a
  // completely separate function/table from the real per-diner cash-
  // payment flow (explicit user decision to keep the two apart).
  callType: 'general' | 'cash_payment' | 'cash_tip_sweep';
  // Set for a cash_payment/cash_tip_sweep call (2026-12-15/20, see
  // get-waiter-call-amounts/index.ts's own comment): the general-bill
  // subtotal and the tip, split apart so ServiceScreen.tsx can show cash
  // tips separately from the till — they go into a physically separate tip
  // box. For a cash_tip_sweep call there's no "bill" component at all
  // (generalAmount is always 0 — the whole swept figure lives in
  // tipAmount, its own origin). null while that fetch is still in flight
  // or failed; a 'general' call never has either (there's nothing to
  // charge).
  generalAmount: number | null;
  tipAmount: number | null;
  // The session's own opening time (2026-12-23, explicit user request) —
  // feeds the cash-declarations account-group's date column, mirroring
  // useAccounts.ts's own identical opened_at fetch/mapping. null only if the
  // join itself comes back empty (shouldn't happen for a real call, same as
  // the accountNumber/tableNumber fallbacks above).
  sessionOpenedAt: string | null;
  // Only ever set for a 'cash_tip_sweep' call (2026-12-24, explicit user
  // request — a "diners paid / total" count on the account-hierarchy parent
  // row). Each id is a distinct payments.id whose card-paid cash tip this
  // sweep bundles, so its length is the real number of diners behind one
  // swept record.
  cashTipSweepPaymentIds: string[] | null;
  // The owning table_sessions row's own status (2026-12-24, explicit user
  // request — gates the cash_tip_sweep "collect" action: a sweep is only
  // ever created once its session has already fully closed, so this is a
  // defensive guard rather than a state that changes in practice today; see
  // ServiceScreen.tsx's own comment on the disabled-button condition).
  sessionStatus: string | null;
  // The staff member who confirmed this cash_payment/cash_tip_sweep call
  // (2026-12-24, explicit user request — shown next to the "טופלה" status
  // once verified). Fetched server-side alongside generalAmount/tipAmount
  // (get-waiter-call-amounts/index.ts's own comment explains why this can't
  // be a plain client embed on waiter_calls.resolved_by). null for an open
  // call, a 'general' call, or while the fetch is still in flight.
  resolvedByName: string | null;
  // Only ever meaningful for a 'cash_payment' call (2026-12-28, real bug,
  // live report — account #106674, "Dor paying in full for Uri"): the real
  // number of diners THIS call settles, fetched alongside generalAmount/
  // tipAmount above. A cash_payment call's own cash_payment_participant_id
  // is always exactly one diner's FILING, but under account_split_mode
  // 'full' that one call settles the whole billed-to group, not just the
  // filer — see get-waiter-call-amounts/index.ts's own comment for exactly
  // how this is derived (the real settled share count once resolved, a
  // live preview of the group size while still open). null while the fetch
  // is in flight/failed, for a 'general' call, or for a 'cash_tip_sweep'
  // call (which already has its own real count via
  // cashTipSweepPaymentIds.length above).
  cashPaymentDinerCount: number | null;
  // Same shape/lifecycle as cashPaymentDinerCount above (2026-12-28, direct
  // follow-up to it — user's own words: "באימות זה גם כן צריך להיות
  // מסונכרן"): the actual diner identities a cash_payment call settles, so
  // CashVerificationModal can show staff WHO is covered, not just how many.
  // null under the same conditions as cashPaymentDinerCount; [] for a
  // resolved cash_tip_sweep (consolidated, no single settlement list).
  cashPaymentDiners: { displayName: string; personalAccountDisplay: string }[] | null;
  // Real bug, live report (2026-12-28, account #106674, 6 identical
  // resolved rows summing to 768/48/720₪ and "12/12" diners instead of the
  // one real 128/8/120₪ payment): confirm-cash-payment's own ALREADY_PAID
  // guard already stops a diner being charged twice for real — a
  // duplicate cash_payment call filed after the account is settled gets
  // auto-resolved with no new real payment. But get-waiter-call-amounts'
  // resolved branch looks up "any paid cash share for this participant",
  // not the specific payment that resolved THIS call, so every stale
  // duplicate resolved call reports the SAME one real payment's amounts.
  // ServiceScreen.tsx's groupCashCallsByAccount uses this id to dedupe —
  // only the first resolved call seen for a given paymentId counts toward
  // the account's totals. null for a still-open call or a cash_tip_sweep
  // (never duplicated this way).
  cashPaymentPaymentId: string | null;
  // Set only when a diner cancelled their OWN open cash_payment request
  // from the mobile app (2026-12-27 — see cancel-cash-payment-request/
  // index.ts and 20261227210000_cash_payment_request_diner_cancel.sql):
  // server-written free text combining the diner's own typed reason with a
  // fixed explanatory prefix. A staff-side cancel (cancel-waiter-call/
  // index.ts) never sets this column, so it stays null for that path —
  // ServiceScreen.tsx only ever shows it when non-null, never a generic
  // fallback string for the staff-cancelled case.
  cancellationNote: string | null;
  // Real follow-up (2026-12-28, explicit user request): the "סועדים
  // ששילמו" parent-row column's own denominator used to be totalDinerCount
  // (a SUM of dinerCountForCall across this account's own cash-declaration
  // history) — coincidentally right only when every diner at the table
  // happens to pay through the SAME cash declaration(s); wrong the moment
  // someone pays by card, or never pays at all, since they'd never be
  // counted. First attempt filtered to currently-ACTIVE session_participants
  // (left_at is null) — WRONG, caught by the user's own follow-up question:
  // confirm-cash-payment/confirm-card-payment set left_at on every settled
  // diner the MOMENT their payment resolves (same "done with visit" signal
  // leave-session uses), so filtering to left_at IS NULL made the
  // denominator shrink to match the numerator right when people pay —
  // exactly backwards from "X out of Y diners paid". Fixed: count EVERY
  // session_participants row for this session (no left_at filter at all) —
  // the total number of diners who were ever part of this table visit,
  // regardless of whether they've since paid/left. null while the fetch is
  // in flight/failed, or for a 'general' call (ServiceScreen never shows
  // this column there).
  sessionDinerCount: number | null;
}

interface RawRow {
  id: string;
  reason: string | null;
  created_at: string;
  resolved_at: string | null;
  status: WaiterCallStatus;
  call_type: 'general' | 'cash_payment' | 'cash_tip_sweep';
  cash_tip_sweep_payment_ids: string[] | null;
  cancellation_note: string | null;
  table_sessions: { id: string; restaurant_id: string; session_account_number: string; opened_at: string; status: string } | null;
  tables: { table_number: string } | null;
}

// Per PRD §5.1.4 / API Specification §10.2 (confirmed 2026-10-11, superseding
// the earlier 'acknowledged' middle state this hook briefly had): the
// documented flow is a direct open → resolved transition only, done through
// resolve-waiter-call (role='waiter' only, see that function's own comment).
// 'acknowledged' stays a valid DB status value (nothing drops the column/
// check constraint) but nothing in this app sets it anymore.
//
// Fetches full history (no date cutoff) — same convention as
// useOrderHistory.ts ("fetches every order_item ever placed... regardless of
// status"), since ServiceScreen.tsx now groups resolved calls by day itself
// (2026-10-11, user request) rather than this hook silently hiding anything
// older than today.
export function useWaiterCalls(restaurantId: string | undefined) {
  const [calls, setCalls] = useState<KitchenWaiterCall[]>([]);

  const refresh = useCallback(async () => {
    if (!restaurantId) {
      setCalls([]);
      return;
    }
    const { data } = await supabase
      .from('waiter_calls')
      .select(
        'id, reason, created_at, resolved_at, status, call_type, cash_tip_sweep_payment_ids, cancellation_note, table_sessions!inner(id, restaurant_id, session_account_number, opened_at, status), tables(table_number)',
      )
      .eq('table_sessions.restaurant_id', restaurantId)
      .order('created_at', { ascending: false })
      .returns<RawRow[]>();

    const rows: KitchenWaiterCall[] = (data ?? []).map((row) => ({
      id: row.id,
      reason: row.reason,
      createdAt: row.created_at,
      resolvedAt: row.resolved_at,
      tableNumber: row.tables?.table_number ?? '—',
      accountNumber: row.table_sessions?.session_account_number ?? '—',
      status: row.status === 'resolved' ? 'resolved' : row.status === 'cancelled' ? 'cancelled' : 'open',
      callType: row.call_type === 'cash_payment' || row.call_type === 'cash_tip_sweep' ? row.call_type : 'general',
      generalAmount: null,
      tipAmount: null,
      sessionOpenedAt: row.table_sessions?.opened_at ?? null,
      sessionStatus: row.table_sessions?.status ?? null,
      cashTipSweepPaymentIds: row.cash_tip_sweep_payment_ids,
      resolvedByName: null,
      cashPaymentDinerCount: null,
      cashPaymentDiners: null,
      cashPaymentPaymentId: null,
      cancellationNote: row.cancellation_note,
      sessionDinerCount: null,
    }));
    setCalls(rows);

    // 2026-12-15, real feature — see get-waiter-call-amounts/index.ts's own
    // comment. A second round-trip, not folded into the select above:
    // waiter_calls itself carries no amount columns, and computing them
    // (group-aware, staff-only) needs the same auth gate every other
    // amount-revealing call in this app already goes through.
    if (rows.some((row) => row.callType === 'cash_payment' || row.callType === 'cash_tip_sweep')) {
      const { data: amountsData, error: amountsError } = await supabase.functions.invoke<{
        amounts?: Record<
          string,
          {
            generalAmount: number;
            tipAmount: number;
            resolvedByName: string | null;
            dinerCount: number;
            diners: { displayName: string; personalAccountDisplay: string }[];
            paymentId: string | null;
          }
        >;
      }>('get-waiter-call-amounts', { body: { restaurant_id: restaurantId } });
      if (!amountsError && amountsData?.amounts) {
        const amounts = amountsData.amounts;
        setCalls((prev) =>
          prev.map((row) => {
            const found = amounts[row.id];
            return found
              ? {
                  ...row,
                  generalAmount: found.generalAmount,
                  tipAmount: found.tipAmount,
                  resolvedByName: found.resolvedByName,
                  cashPaymentDinerCount: found.dinerCount,
                  cashPaymentDiners: found.diners,
                  cashPaymentPaymentId: found.paymentId,
                }
              : row;
          }),
        );
      } else if (amountsError) {
        // Real bug found live (2026-12-19) — this used to fail silently, so
        // a 403 (e.g. a manager account, before that gate was widened — see
        // get-waiter-call-amounts/index.ts's own comment) left both amount
        // columns stuck on "—" forever with nothing in the UI or the
        // console explaining why.
        console.error('useWaiterCalls: get-waiter-call-amounts failed', amountsError);
      }

      // Real follow-up (2026-12-28, explicit user request — see
      // sessionDinerCount's own comment on KitchenWaiterCall): a direct
      // client read, not folded into get-waiter-call-amounts, since it's
      // not staff-only derived data — the participant count for a session
      // a waiter can already see is no more sensitive than the session
      // itself (session_participants RLS already allows this). Deliberately
      // NO `.is('left_at', null)` filter — see the field's own comment for
      // why "active only" was wrong (payment completion itself sets
      // left_at, so it would shrink the denominator exactly when people pay).
      const sessionIdByCallId = new Map<string, string>();
      for (const row of data ?? []) {
        if ((row.call_type === 'cash_payment' || row.call_type === 'cash_tip_sweep') && row.table_sessions?.id) {
          sessionIdByCallId.set(row.id, row.table_sessions.id);
        }
      }
      const distinctSessionIds = [...new Set(sessionIdByCallId.values())];
      if (distinctSessionIds.length > 0) {
        const { data: allParticipants, error: participantsError } = await supabase
          .from('session_participants')
          .select('session_id')
          .in('session_id', distinctSessionIds);
        if (!participantsError && allParticipants) {
          const countBySessionId = new Map<string, number>();
          for (const p of allParticipants) {
            countBySessionId.set(p.session_id, (countBySessionId.get(p.session_id) ?? 0) + 1);
          }
          setCalls((prev) =>
            prev.map((row) => {
              const sessionId = sessionIdByCallId.get(row.id);
              const count = sessionId ? (countBySessionId.get(sessionId) ?? 0) : null;
              return count === null ? row : { ...row, sessionDinerCount: count };
            }),
          );
        } else if (participantsError) {
          console.error('useWaiterCalls: session_participants count fetch failed', participantsError);
        }
      }
    }
  }, [restaurantId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Role-gated server-side (resolve-waiter-call: role='waiter' only) and at
  // the RLS layer (waiter_resolve_own_restaurant_waiter_calls) — a non-
  // waiter calling this just gets a 403 back, surfaced as a thrown error for
  // the caller to show.
  async function resolve(id: string) {
    const { data, error } = await supabase.functions.invoke<{ error?: { code: string; message: string } }>('resolve-waiter-call', {
      body: { waiter_call_id: id },
    });
    if (error || data?.error) {
      throw new Error(data?.error?.message ?? 'Failed to resolve the call');
    }
    void refresh();
  }

  // 2026-11-08, real feature — a cash_payment call is never resolved
  // through plain `resolve` above: this records the diner's actual payment
  // (real order_items-derived amount, server-computed) and sends them the
  // real "paid and closed" notification, same role gate (waiter/manager) as
  // resolve-waiter-call.
  //
  // Cash verification procedure, phase 1 (2026-12-19) — confirm-cash-payment
  // now REQUIRES a declaration_id (from verify-cash-verification-code) plus
  // a coins/notes breakdown for both the bill and the tip; see that
  // function's own header comment. Returns a result object instead of
  // throwing (unlike every other call in this hook) because its one caller,
  // CashVerificationModal.tsx, needs the server's error CODE to show the
  // right translated message (declaration expired/mismatch/etc.), not just
  // one generic fallback string.
  async function confirmCashPayment(
    id: string,
    declarationId: string,
    billCoinsAmount: number,
    billBillsAmount: number,
    tipCoinsAmount: number,
    tipBillsAmount: number,
  ): Promise<{ success: true } | { success: false; code: string }> {
    const { error } = await supabase.functions.invoke<{ error?: { code: string; message: string } }>('confirm-cash-payment', {
      body: {
        waiter_call_id: id,
        declaration_id: declarationId,
        bill_coins_amount: billCoinsAmount,
        bill_bills_amount: billBillsAmount,
        tip_coins_amount: tipCoinsAmount,
        tip_bills_amount: tipBillsAmount,
      },
    });
    if (error) {
      return { success: false, code: await extractEdgeFunctionErrorCode(error) };
    }
    void refresh();
    return { success: true };
  }

  // Table-wide cash-tip sweep (2026-12-20) — resolves a 'cash_tip_sweep'
  // call, never a real 'cash_payment' one (confirmCashPayment above stays
  // untouched). Same result-object shape for the same reason: its one
  // caller, CashVerificationModal.tsx, needs the server's error CODE.
  async function confirmCashTipSweep(
    id: string,
    declarationId: string,
    coinsAmount: number,
    billsAmount: number,
  ): Promise<{ success: true } | { success: false; code: string }> {
    const { error } = await supabase.functions.invoke<{ error?: { code: string; message: string } }>('confirm-cash-tip-sweep', {
      body: {
        waiter_call_id: id,
        declaration_id: declarationId,
        coins_amount: coinsAmount,
        bills_amount: billsAmount,
      },
    });
    if (error) {
      return { success: false, code: await extractEdgeFunctionErrorCode(error) };
    }
    void refresh();
    return { success: true };
  }

  // Per-account identity-verification reuse (2026-12-24, explicit user
  // request) — CashVerificationModal.tsx calls this the moment it opens for
  // any call, before ever showing the email step. See check-cash-account-
  // verification/index.ts's own header comment for the full story; this
  // never throws (a failed check just means the modal falls back to the
  // normal email/code flow, same as if nothing had ever been verified).
  // Wrapped in useCallback, same reason as refresh above (this hook's one
  // other function a caller puts in its own effect dependency array —
  // CashVerificationModal.tsx's check-on-open effect) — a fresh function
  // identity every render would re-run that effect on every unrelated
  // Dashboard re-render, not just when the modal's own call.id changes.
  const checkAccountVerification = useCallback(
    async (id: string, restaurantIdForCheck: string): Promise<{ alreadyVerified: boolean; declarationId?: string; staffFullName?: string }> => {
      const { data, error } = await supabase.functions.invoke<{ already_verified: boolean; declaration_id?: string; staff_full_name?: string }>(
        'check-cash-account-verification',
        { body: { restaurant_id: restaurantIdForCheck, waiter_call_id: id } },
      );
      if (error || !data?.already_verified) return { alreadyVerified: false };
      return { alreadyVerified: true, declarationId: data.declaration_id, staffFullName: data.staff_full_name };
    },
    [],
  );

  // Real feature (2026-12-23) — see cancel-waiter-call/index.ts's own
  // comment. Manager-only, scoped server-side to an OPEN cash_payment/
  // cash_tip_sweep call; throws on failure same as plain resolve above
  // (ServiceScreen.tsx's own cancelError mirrors resolveError's pattern).
  async function cancelCall(id: string) {
    const { data, error } = await supabase.functions.invoke<{ error?: { code: string; message: string } }>('cancel-waiter-call', {
      body: { waiter_call_id: id },
    });
    if (error || data?.error) {
      throw new Error(data?.error?.message ?? 'Failed to cancel the call');
    }
    void refresh();
  }

  return { calls, refresh, resolve, confirmCashPayment, confirmCashTipSweep, cancelCall, checkAccountVerification };
}
