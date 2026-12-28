import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { useI18n } from '../lib/i18n';
import { formatPrice } from '../lib/formatPrice';
import { useCashDiscrepancyReports, type CashDiscrepancyReport } from '../lib/useCashDiscrepancyReports';
import type { TranslationKey } from '../lib/translations';

interface Props {
  session: Session;
  restaurantId: string;
}

type StaffRole = 'manager' | 'waiter' | 'kitchen';

function AmountCell({ amount }: { amount: number }) {
  return <span className="tabular-nums">₪{formatPrice(amount)}</span>;
}

function CloseReportModal({ open, onCancel, onConfirm }: { open: boolean; onCancel: () => void; onConfirm: (notes: string) => Promise<void> }) {
  const { t, dir } = useI18n();
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) {
      setNotes('');
      setError(null);
      setSubmitting(false);
    }
  }, [open]);

  if (!open) return null;

  async function handleSubmit() {
    if (notes.trim() === '') {
      setError(t('controlScreenCloseDialogRequired'));
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onConfirm(notes.trim());
    } catch {
      setError(t('controlScreenCloseDialogError'));
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onCancel}>
      <div dir={dir} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-lg bg-surface p-6 shadow-lg">
        <h2 className="mb-3 text-base font-bold text-ink">{t('controlScreenCloseDialogTitle')}</h2>
        <label className="mb-1 block text-xs font-medium text-muted-foreground">{t('controlScreenCloseDialogLabel')}</label>
        <textarea
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={t('controlScreenCloseDialogPlaceholder')}
          autoFocus
          rows={4}
          className="mb-2 w-full rounded border border-border px-3 py-2 text-sm text-ink"
        />
        {error && <p className="mb-2 text-xs text-danger">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded border border-border px-4 py-2 text-sm font-medium text-ink hover:bg-surface-2">
            {t('controlScreenCloseDialogCancel')}
          </button>
          <button
            type="button"
            disabled={submitting}
            onClick={() => void handleSubmit()}
            className="rounded bg-accent px-4 py-2 text-sm font-medium text-white hover:bg-accent/90 disabled:opacity-50"
          >
            {submitting ? t('controlScreenCloseDialogSubmitting') : t('controlScreenCloseDialogSubmit')}
          </button>
        </div>
      </div>
    </div>
  );
}

function ReportRow({ report, onClose }: { report: CashDiscrepancyReport; onClose: (report: CashDiscrepancyReport) => void }) {
  const { t } = useI18n();
  const multiDinerPlaceholder = t('controlScreenMultiDinerPlaceholder');
  return (
    <tr className="border-b border-border last:border-b-0">
      <td className="px-3 py-2 text-sm font-bold text-ink">{report.generalAccountNumber ?? '—'}</td>
      <td className="px-3 py-2 text-sm text-ink">{report.personalAccountNumber ?? multiDinerPlaceholder}</td>
      <td className="min-w-0 px-3 py-2 text-sm text-ink">{report.dinerName ?? multiDinerPlaceholder}</td>
      <td className="whitespace-nowrap px-3 py-2 text-sm font-semibold text-ink">{report.subject}</td>
      <td className="min-w-0 px-3 py-2 text-xs text-muted-foreground">{report.details}</td>
      <td className="px-3 py-2 text-sm">
        <AmountCell amount={report.declaredAmount} />
      </td>
      <td className="px-3 py-2 text-sm">
        <AmountCell amount={report.actualAmount} />
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-sm text-ink">{report.declaringStaffName}</td>
      <td className="px-3 py-2">
        <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${report.status === 'open' ? 'bg-danger-soft text-danger' : 'bg-success-soft text-success'}`}>
          {t(report.status === 'open' ? 'controlScreenStatusOpen' : 'controlScreenStatusClosed')}
        </span>
      </td>
      <td className="px-3 py-2">
        {report.status === 'open' && (
          <button type="button" onClick={() => onClose(report)} className="rounded border border-border px-3 py-1 text-xs font-medium text-ink hover:bg-surface-2">
            {t('controlScreenCloseAction')}
          </button>
        )}
      </td>
    </tr>
  );
}

const COLUMN_KEYS: TranslationKey[] = [
  'controlScreenColGeneralAccount',
  'controlScreenColPersonalAccount',
  'controlScreenColDinerName',
  'controlScreenColSubject',
  'controlScreenColDetails',
  'controlScreenColDeclared',
  'controlScreenColActual',
  'controlScreenColStaff',
  'controlScreenColStatus',
  'controlScreenColAction',
];

function ReportsTable({ reports, emptyKey, onClose }: { reports: CashDiscrepancyReport[]; emptyKey: TranslationKey; onClose: (report: CashDiscrepancyReport) => void }) {
  const { t } = useI18n();
  if (reports.length === 0) {
    return <p className="rounded border border-border bg-surface px-4 py-6 text-center text-sm text-muted-foreground">{t(emptyKey)}</p>;
  }
  return (
    <div className="overflow-x-auto rounded border border-border bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-[#002D86]">
            {COLUMN_KEYS.map((key) => (
              <th key={key} className="px-3 py-2 text-start text-sm font-bold text-white">
                {t(key)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {reports.map((report) => (
            <ReportRow key={report.id} report={report} onClose={onClose} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Cash-discrepancy reports (2026-12-27, explicit user request: owners/
// managers only, real-time, tabular, with a closing action that records
// investigation findings). Embedded as its own section inside the
// "בקרת מסעדה" (overview) module — not a separate dashboard tab (changed
// 2026-12-27, same day, per explicit follow-up request). There is no
// separate "owner" role in this schema — role = 'manager' is the only
// tier above waiter/kitchen (staff.role check, 20260830145832_tenant_and_
// identity.sql) — see the Implementation Plan's own 2026-12-27 entry for
// the full reasoning. Dashboard.tsx already only mounts this component at
// all when isManager; this own myRole check is the same belt-and-
// suspenders every other sensitive action in this app already has on top
// of its real RLS boundary (CLAUDE.md's own rule).
export function ControlScreen({ session, restaurantId }: Props) {
  const { t } = useI18n();
  const { loading, reports, closeReport } = useCashDiscrepancyReports(restaurantId);
  const [myRole, setMyRole] = useState<StaffRole | null>(null);
  const [myStaffId, setMyStaffId] = useState<string | null>(null);
  const [subTab, setSubTab] = useState<'open' | 'closed'>('open');
  const [closingReport, setClosingReport] = useState<CashDiscrepancyReport | null>(null);

  useEffect(() => {
    let cancelled = false;
    void supabase
      .from('staff')
      .select('id, role')
      .eq('user_id', session.user.id)
      .eq('restaurant_id', restaurantId)
      .eq('is_active', true)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setMyRole((data?.role as StaffRole) ?? null);
        setMyStaffId(data?.id ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [session.user.id, restaurantId]);

  if (myRole !== 'manager') {
    return (
      <div className="card p-6">
        <p className="text-sm text-muted-foreground">{t('controlScreenNoAccess')}</p>
      </div>
    );
  }

  const openReports = reports.filter((r) => r.status === 'open');
  const closedReports = reports.filter((r) => r.status === 'closed');

  async function handleConfirmClose(notes: string) {
    if (!closingReport || !myStaffId) return;
    const result = await closeReport(closingReport.id, notes, myStaffId, restaurantId);
    if (!result.success) throw new Error('close failed');
    setClosingReport(null);
  }

  return (
    <div className="space-y-4">
      <div className="card p-6">
        <h2 className="mb-1 text-sm font-semibold text-ink">{t('cashDiscrepancySectionTitle')}</h2>

        <div className="mb-4 mt-4 flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('open')}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              subTab === 'open' ? 'border-accent bg-accent text-white' : 'border-border bg-white text-ink hover:bg-surface-2'
            }`}
          >
            {t('controlScreenSubtabOpen')} ({openReports.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('closed')}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              subTab === 'closed' ? 'border-accent bg-accent text-white' : 'border-border bg-white text-ink hover:bg-surface-2'
            }`}
          >
            {t('controlScreenSubtabClosed')} ({closedReports.length})
          </button>
        </div>

        {!loading &&
          (subTab === 'open' ? (
            <ReportsTable reports={openReports} emptyKey="controlScreenEmptyOpen" onClose={setClosingReport} />
          ) : (
            <ReportsTable reports={closedReports} emptyKey="controlScreenEmptyClosed" onClose={setClosingReport} />
          ))}
      </div>

      <CloseReportModal open={closingReport !== null} onCancel={() => setClosingReport(null)} onConfirm={handleConfirmClose} />
    </div>
  );
}
