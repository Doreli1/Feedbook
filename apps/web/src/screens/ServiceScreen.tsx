import { useEffect, useMemo, useState } from 'react';
import type { KitchenWaiterCall, WaiterCallStatus } from '../lib/useWaiterCalls';
import { SearchIcon } from '../components/Icons';
import { CashVerificationModal } from '../components/CashVerificationModal';
import { useI18n } from '../lib/i18n';
import type { TranslationKey } from '../lib/translations';
import { formatPrice } from '../lib/formatPrice';

interface Props {
  calls: KitchenWaiterCall[];
  restaurantId: string;
  restaurantName: string;
  restaurantAddress?: string;
  onResolve: (id: string) => Promise<void>;
  // 2026-11-08, real feature — see useWaiterCalls.ts's own comment on
  // KitchenWaiterCall.callType/confirmCashPayment. Cash verification
  // procedure, phase 1 (2026-12-19) widened its contract — see that
  // function's own comment — to take the verified declaration plus a
  // coins/notes breakdown, and to return a result object instead of
  // throwing, since this screen now needs the server's error CODE (shown by
  // CashVerificationModal) rather than one generic message.
  onConfirmCashPayment: (
    id: string,
    declarationId: string,
    billCoinsAmount: number,
    billBillsAmount: number,
    tipCoinsAmount: number,
    tipBillsAmount: number,
  ) => Promise<{ success: true } | { success: false; code: string }>;
}

const PAGE_SIZE_OPTIONS = [10, 25, 50] as const;

// Minutes under an hour, hours once it crosses that line (2026-10-11, user
// request) — a history card can be many hours old, and "לפני 245 דק'" reads
// far worse than "לפני 4 שעות".
function formatElapsed(createdAt: string, t: (key: TranslationKey) => string): string {
  const totalMinutes = Math.max(0, Math.round((Date.now() - new Date(createdAt).getTime()) / 60000));
  if (totalMinutes < 60) {
    return t('kitchenElapsedMinutes').replace('{minutes}', String(totalMinutes));
  }
  const hours = Math.floor(totalMinutes / 60);
  return t('serviceElapsedHours').replace('{hours}', String(hours));
}

function statusLabelKey(status: WaiterCallStatus): TranslationKey {
  return status === 'resolved' ? 'serviceCallStatusResolved' : 'serviceCallStatusOpen';
}

function statusPillClasses(status: WaiterCallStatus): string {
  return status === 'resolved' ? 'bg-success-soft text-success' : 'bg-danger-soft text-danger';
}

// Real feature (2026-12-15, explicit user request) — redesigned from a
// card list into a proper table, with the general bill split from the tip
// as their own columns, including for cash_payment calls (cash tips go
// into a physically separate tip box, not the till — see
// get-waiter-call-amounts/index.ts's own comment for how these two figures
// are computed/read back). A 'general' call has nothing to charge, so its
// amount columns just show the "not applicable" dash.
function AmountCell({ amount }: { amount: number | null }) {
  const { t } = useI18n();
  if (amount === null) {
    return <span className="text-muted-foreground">{t('serviceAmountNotApplicable')}</span>;
  }
  return <span className="tabular-nums">₪{formatPrice(amount)}</span>;
}

function CallRow({
  call,
  onResolve,
  onOpenCashVerification,
}: {
  call: KitchenWaiterCall;
  onResolve: (id: string) => void;
  onOpenCashVerification: (call: KitchenWaiterCall) => void;
}) {
  const { t } = useI18n();
  const isCashPayment = call.callType === 'cash_payment';
  const totalAmount = isCashPayment && call.generalAmount !== null && call.tipAmount !== null ? call.generalAmount + call.tipAmount : null;
  return (
    <tr className={`border-b border-border last:border-b-0 ${call.status === 'resolved' ? 'opacity-60' : ''}`}>
      <td className="px-3 py-2 text-sm font-bold text-ink">{call.tableNumber}</td>
      <td className="min-w-0 px-3 py-2">
        {isCashPayment && (
          <span className="me-2 rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-bold text-warning">{t('serviceCallTypeCashPayment')}</span>
        )}
        {call.reason && <span className="text-xs text-muted-foreground">{call.reason}</span>}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{formatElapsed(call.createdAt, t)}</td>
      <td className="px-3 py-2 text-sm">
        <AmountCell amount={isCashPayment ? call.generalAmount : null} />
      </td>
      <td className="px-3 py-2 text-sm">
        <AmountCell amount={isCashPayment ? call.tipAmount : null} />
      </td>
      <td className="px-3 py-2 text-sm font-semibold">
        <AmountCell amount={totalAmount} />
      </td>
      <td className="px-3 py-2">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusPillClasses(call.status)}`}>{t(statusLabelKey(call.status))}</span>
      </td>
      <td className="px-3 py-2">
        {call.status === 'open' &&
          (isCashPayment ? (
            <button
              type="button"
              onClick={() => onOpenCashVerification(call)}
              className="shrink-0 rounded bg-warning px-3 py-1.5 text-xs font-medium text-white hover:opacity-90"
            >
              {t('serviceConfirmCashPaymentAction')}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onResolve(call.id)}
              className="shrink-0 rounded bg-accent px-3 py-1.5 text-xs font-medium text-white hover:bg-accent-hover"
            >
              {t('serviceCallResolveAction')}
            </button>
          ))}
      </td>
    </tr>
  );
}

function CallsTable({
  calls,
  onResolve,
  onOpenCashVerification,
}: {
  calls: KitchenWaiterCall[];
  onResolve: (id: string) => void;
  onOpenCashVerification: (call: KitchenWaiterCall) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="overflow-x-auto rounded border border-border bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-[#002D86]">
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnTable')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnDetails')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnElapsed')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnGeneralAmount')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnTipAmount')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnTotalAmount')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnStatus')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnAction')}</th>
          </tr>
        </thead>
        <tbody>
          {calls.map((call) => (
            <CallRow key={call.id} call={call} onResolve={onResolve} onOpenCashVerification={onOpenCashVerification} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Local (not UTC) YYYY-MM-DD — matches what <input type="date"> reads/writes,
// so comparing a call's resolved-day against the picked filter day lines up
// with the restaurant's own clock, not a UTC day boundary that could put a
// late-evening resolution in "tomorrow".
function localDateKey(iso: string): string {
  const d = new Date(iso);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function todayDateKey(): string {
  return localDateKey(new Date().toISOString());
}

// אי-התאמות ושירות (2026-10-11) — real "קריאות שירות" tab, wired to the
// real waiter_calls table via useWaiterCalls (lifted out of KitchenScreen,
// which only ever showed open calls inline; this screen is the single place
// all service-call notifications now live). Split into an always-visible
// open-calls section and a resolved-calls history (2026-10-11 follow-up,
// user request). The history view always shows today's resolved calls only
// — it resets fresh at the start of each new work day and never keeps a
// browsable past-day archive (2026-10-11 clarification: a date picker had
// nothing real to filter between), with a table-number filter and
// page-size pagination for days with many records. "אי-התאמות" stays an
// honest placeholder: the
// non_conformances table exists in the schema but nothing anywhere creates a
// row in it yet — building real management for it is a separate, unscoped
// feature, not part of this request.
export function ServiceScreen({ calls, restaurantId, restaurantName, restaurantAddress, onResolve, onConfirmCashPayment }: Props) {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<'calls' | 'nc'>('calls');
  // resolve-waiter-call can 403 for a non-waiter staff member (role='waiter'
  // only, per PRD §5.1.4) — the one action here that can meaningfully fail
  // in a way the staff member needs to see, unlike KitchenScreen's status
  // advances, so unlike that screen this gets a minimal inline error.
  const [resolveError, setResolveError] = useState<string | null>(null);
  // Cash verification procedure, phase 1 (2026-12-19) — the cash-payment
  // button no longer settles directly; it opens CashVerificationModal for
  // this specific call, which owns its own error display internally.
  const [verifyingCall, setVerifyingCall] = useState<KitchenWaiterCall | null>(null);

  const [tableFilter, setTableFilter] = useState('');
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZE_OPTIONS)[number]>(10);
  const [page, setPage] = useState(0);

  const openCalls = useMemo(() => calls.filter((c) => c.status === 'open'), [calls]);
  // Always today only, no way to pick another date (2026-10-11, user
  // clarification: history is per work day and isn't kept into the next one
  // — a date filter had nothing real to filter between).
  const historyForDate = useMemo(() => {
    const today = todayDateKey();
    const needle = tableFilter.trim().toLowerCase();
    return calls.filter(
      (c) =>
        c.status === 'resolved' &&
        c.resolvedAt &&
        localDateKey(c.resolvedAt) === today &&
        (needle === '' || c.tableNumber.toLowerCase().includes(needle)),
    );
  }, [calls, tableFilter]);
  const pageCount = Math.max(1, Math.ceil(historyForDate.length / pageSize));
  const pagedHistory = historyForDate.slice(page * pageSize, page * pageSize + pageSize);

  // Changing the filter or page size restarts at page 1 — a stale page
  // index from the previous filter would otherwise silently show an empty
  // page past the new result count.
  useEffect(() => {
    setPage(0);
  }, [tableFilter, pageSize]);

  async function handleResolve(id: string) {
    setResolveError(null);
    try {
      await onResolve(id);
    } catch (err) {
      setResolveError(t('serviceCallResolveForbidden'));
    }
  }

  return (
    <div className="space-y-4">
      <div className="card p-6">
        <h1 className="mb-1 text-lg font-bold text-ink">{t('serviceTitle')}</h1>
        <p className="mb-4 text-sm text-muted-foreground">{t('serviceSubtitle')}</p>

        <div className="mb-4 flex gap-2">
          <button
            type="button"
            onClick={() => setSubTab('calls')}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              subTab === 'calls' ? 'border-accent bg-accent text-white' : 'border-border bg-white text-ink hover:bg-surface-2'
            }`}
          >
            {t('serviceCallsSubTab')} ({openCalls.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('nc')}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              subTab === 'nc' ? 'border-accent bg-accent text-white' : 'border-border bg-white text-ink hover:bg-surface-2'
            }`}
          >
            {t('nonConformancesSubTab')}
          </button>
        </div>

        {subTab === 'nc' && (
          <div className="rounded bg-surface-2 px-4 py-8 text-center">
            <p className="mb-1 text-sm font-semibold text-ink">{t('nonConformancesComingSoonTitle')}</p>
            <p className="text-xs text-muted-foreground">{t('nonConformancesComingSoonMessage')}</p>
          </div>
        )}
      </div>

      {/* Open calls and history as two separate cards (2026-10-11, user
          request) — the screen's own background (not another white surface)
          now shows between them, and each card's own bottom border serves as
          the "separator line" at its bottom, reinforced with border-b-2
          border-border-strong just inside each card's own content for extra
          visual weight. */}
      {subTab === 'calls' && (
        <>
          {resolveError && <p className="rounded bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{resolveError}</p>}

          <div className="card border-b-2 border-border-strong p-6">
            <h2 className="mb-4 text-xl font-bold text-ink">{t('serviceOpenCallsHeading')}</h2>
            {openCalls.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('kitchenWaiterCallsEmpty')}</p>
            ) : (
              <CallsTable calls={openCalls} onResolve={handleResolve} onOpenCashVerification={setVerifyingCall} />
            )}
          </div>

          <div className="card border-b-2 border-border-strong p-6">
            <h2 className="text-xl font-bold text-ink">{t('serviceHistoryHeading')}</h2>
            <div className="mb-4 mt-3 flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">{t('serviceHistoryTableFilterLabel')}</span>
                <div className="relative">
                  <SearchIcon className="pointer-events-none absolute end-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={tableFilter}
                    onChange={(e) => setTableFilter(e.target.value)}
                    placeholder={t('serviceHistoryTableFilterPlaceholder')}
                    className="rounded border border-border py-1.5 ps-2 pe-8 text-sm text-ink"
                  />
                </div>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">{t('serviceHistoryPageSizeLabel')}</span>
                <select
                  value={pageSize}
                  onChange={(e) => setPageSize(Number(e.target.value) as (typeof PAGE_SIZE_OPTIONS)[number])}
                  className="rounded border border-border px-2 py-1.5 text-sm text-ink"
                >
                  {PAGE_SIZE_OPTIONS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {historyForDate.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('serviceHistoryEmpty')}</p>
            ) : (
              <>
                <CallsTable calls={pagedHistory} onResolve={handleResolve} onOpenCashVerification={setVerifyingCall} />
                {pageCount > 1 && (
                  <div className="mt-3 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={page === 0}
                      onClick={() => setPage((p) => Math.max(0, p - 1))}
                      className="rounded border border-border px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-40"
                    >
                      {t('serviceHistoryPrevPage')}
                    </button>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {t('serviceHistoryPageLabel')
                        .replace('{page}', String(page + 1))
                        .replace('{total}', String(pageCount))}
                    </span>
                    <button
                      type="button"
                      disabled={page >= pageCount - 1}
                      onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
                      className="rounded border border-border px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-40"
                    >
                      {t('serviceHistoryNextPage')}
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </>
      )}

      {verifyingCall && (
        <CashVerificationModal
          call={verifyingCall}
          restaurantId={restaurantId}
          restaurantName={restaurantName}
          restaurantAddress={restaurantAddress}
          onConfirm={onConfirmCashPayment}
          onClose={() => setVerifyingCall(null)}
        />
      )}
    </div>
  );
}
