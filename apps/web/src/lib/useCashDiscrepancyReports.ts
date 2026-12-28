import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

export type CashDiscrepancyCategory = 'bill' | 'tip' | 'tip_sweep';
export type CashDiscrepancyStatus = 'open' | 'closed';

export interface CashDiscrepancyReport {
  id: string;
  category: CashDiscrepancyCategory;
  subject: string;
  details: string;
  declaredAmount: number;
  actualAmount: number;
  declaringStaffName: string;
  generalAccountNumber: string | null;
  personalAccountNumber: string | null;
  dinerName: string | null;
  status: CashDiscrepancyStatus;
  resolutionNotes: string | null;
  resolvedAt: string | null;
  createdAt: string;
}

interface RawRow {
  id: string;
  category: CashDiscrepancyCategory;
  subject: string;
  details: string;
  declared_amount: number;
  actual_amount: number;
  declaring_staff_name: string;
  general_account_number: string | null;
  personal_account_number: string | null;
  diner_name: string | null;
  status: CashDiscrepancyStatus;
  resolution_notes: string | null;
  resolved_at: string | null;
  created_at: string;
}

function mapRow(row: RawRow): CashDiscrepancyReport {
  return {
    id: row.id,
    category: row.category,
    subject: row.subject,
    details: row.details,
    declaredAmount: Number(row.declared_amount),
    actualAmount: Number(row.actual_amount),
    declaringStaffName: row.declaring_staff_name,
    generalAccountNumber: row.general_account_number,
    personalAccountNumber: row.personal_account_number,
    dinerName: row.diner_name,
    status: row.status,
    resolutionNotes: row.resolution_notes,
    resolvedAt: row.resolved_at,
    createdAt: row.created_at,
  };
}

// "מסך בקרה" — cash-discrepancy reports (2026-12-27, explicit user
// request). Manager-only by RLS (manager_manage_own_restaurant_cash_
// discrepancy_reports, 20261227100000_cash_discrepancy_reports.sql) — a
// non-manager's own fetch here simply returns an empty list, same as any
// other RLS-scoped hook in this app; ControlScreen.tsx additionally never
// mounts this hook for a non-manager at all (belt-and-suspenders).
//
// Realtime + reconnect-on-close + visibility-refresh: same hardened shape
// useBarStatus.ts's own connect()/retryTimer pattern already established
// app-wide (2026-12-12 sweep) — not a poll interval here, since there's no
// wall-clock-only change class the way bar hours have; a DB write is the
// only way a row here ever changes.
export function useCashDiscrepancyReports(restaurantId: string | undefined) {
  const [loading, setLoading] = useState(true);
  const [reports, setReports] = useState<CashDiscrepancyReport[]>([]);

  const refresh = useCallback(async () => {
    if (!restaurantId) {
      setReports([]);
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from('cash_discrepancy_reports')
      .select(
        'id, category, subject, details, declared_amount, actual_amount, declaring_staff_name, general_account_number, personal_account_number, diner_name, status, resolution_notes, resolved_at, created_at',
      )
      .eq('restaurant_id', restaurantId)
      .order('created_at', { ascending: false });
    setReports(((data as RawRow[] | null) ?? []).map(mapRow));
    setLoading(false);
  }, [restaurantId]);

  useEffect(() => {
    setLoading(true);
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!restaurantId) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<typeof supabase.channel>;
    function connect() {
      channel = supabase
        .channel(`cash-discrepancy-reports-${restaurantId}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'cash_discrepancy_reports', filter: `restaurant_id=eq.${restaurantId}` }, () => void refresh())
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') {
            void refresh();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            console.warn('cash-discrepancy-reports realtime subscribe failed', status, err);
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

  // Closing a report with findings is a sensitive action — logged to
  // audit_log in the same call, per CLAUDE.md's non-negotiable rule.
  // Direct-client update, gated by this table's own manager-only RLS —
  // same "RLS is the real boundary" posture as UsersScreen.tsx's own
  // direct staff mutations, no Edge Function needed (no cross-cutting
  // server-side computation here, just an authorized status change).
  const closeReport = useCallback(async (reportId: string, resolutionNotes: string, resolvingStaffId: string, restaurantIdForAudit: string) => {
    const nowIso = new Date().toISOString();
    const { error } = await supabase
      .from('cash_discrepancy_reports')
      .update({ status: 'closed', resolution_notes: resolutionNotes, resolved_by: resolvingStaffId, resolved_at: nowIso })
      .eq('id', reportId);
    if (error) return { success: false as const };
    const report = reports.find((r) => r.id === reportId);
    await supabase.from('audit_log').insert({
      restaurant_id: restaurantIdForAudit,
      staff_id: resolvingStaffId,
      action: 'cash_discrepancy_report_closed',
      entity_type: 'cash_discrepancy_report',
      entity_id: reportId,
      metadata: { resolution_notes: resolutionNotes, declared_amount: report?.declaredAmount, actual_amount: report?.actualAmount },
    });
    await refresh();
    return { success: true as const };
  }, [reports, refresh]);

  return { loading, reports, refresh, closeReport };
}
