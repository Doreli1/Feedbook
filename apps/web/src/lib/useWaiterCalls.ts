import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import { extractEdgeFunctionErrorCode } from './edgeFunctionError';

export type WaiterCallStatus = 'open' | 'resolved';

export interface KitchenWaiterCall {
  id: string;
  reason: string | null;
  createdAt: string;
  resolvedAt: string | null;
  tableNumber: string;
  status: WaiterCallStatus;
  // 'cash_payment' (2026-11-08, real feature — see
  // 20261108100000_cash_payment_confirmation.sql): the diner selected
  // "מזומן" on the mobile app's bill-summary screen, not a plain call-
  // waiter press. ServiceScreen.tsx shows this distinctly and resolves it
  // through confirmCashPayment (confirm-cash-payment Edge Function), never
  // the generic resolve — that function also records the real payment and
  // notifies the diner, which a plain resolve must never do.
  callType: 'general' | 'cash_payment';
  // Only ever set for a cash_payment call (2026-12-15, real feature — see
  // get-waiter-call-amounts/index.ts's own comment): the general-bill
  // subtotal and the tip, split apart so ServiceScreen.tsx can show cash
  // tips separately from the till — they go into a physically separate tip
  // box. null while that fetch is still in flight or failed; a 'general'
  // call never has either (there's nothing to charge).
  generalAmount: number | null;
  tipAmount: number | null;
}

interface RawRow {
  id: string;
  reason: string | null;
  created_at: string;
  resolved_at: string | null;
  status: WaiterCallStatus;
  call_type: 'general' | 'cash_payment';
  table_sessions: { restaurant_id: string } | null;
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
      .select('id, reason, created_at, resolved_at, status, call_type, table_sessions!inner(restaurant_id), tables(table_number)')
      .eq('table_sessions.restaurant_id', restaurantId)
      .order('created_at', { ascending: false })
      .returns<RawRow[]>();

    const rows: KitchenWaiterCall[] = (data ?? []).map((row) => ({
      id: row.id,
      reason: row.reason,
      createdAt: row.created_at,
      resolvedAt: row.resolved_at,
      tableNumber: row.tables?.table_number ?? '—',
      status: row.status === 'resolved' ? 'resolved' : 'open',
      callType: row.call_type === 'cash_payment' ? 'cash_payment' : 'general',
      generalAmount: null,
      tipAmount: null,
    }));
    setCalls(rows);

    // 2026-12-15, real feature — see get-waiter-call-amounts/index.ts's own
    // comment. A second round-trip, not folded into the select above:
    // waiter_calls itself carries no amount columns, and computing them
    // (group-aware, staff-only) needs the same auth gate every other
    // amount-revealing call in this app already goes through.
    if (rows.some((row) => row.callType === 'cash_payment')) {
      const { data: amountsData, error: amountsError } = await supabase.functions.invoke<{ amounts?: Record<string, { generalAmount: number; tipAmount: number }> }>(
        'get-waiter-call-amounts',
        { body: { restaurant_id: restaurantId } },
      );
      if (!amountsError && amountsData?.amounts) {
        const amounts = amountsData.amounts;
        setCalls((prev) =>
          prev.map((row) => {
            const found = amounts[row.id];
            return found ? { ...row, generalAmount: found.generalAmount, tipAmount: found.tipAmount } : row;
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

  return { calls, refresh, resolve, confirmCashPayment };
}
