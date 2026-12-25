import { Fragment, useEffect, useMemo, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import { useAccordionScrollIntoView, ACCORDION_TRANSITION_MS } from '../lib/useAccordionScrollIntoView';
import { useAccounts, fetchPaymentEvents, isAccountSettled, type AccountRow, type AccountOrderItem, type PaymentEvent } from '../lib/useAccounts';
import { useI18n } from '../lib/i18n';
import type { TranslationKey } from '../lib/translations';
import { ChevronDownIcon, CheckIcon, CloseIcon, AlertIcon, ClockIcon, SearchIcon, UsersIcon } from '../components/Icons';
import { Tooltip } from '../components/Tooltip';
import type { RestaurantTable } from '@feedbook/types';

interface Props {
  session: Session;
  restaurantId: string;
  // Passed down from Dashboard.tsx's own useTables(restaurant.id) call
  // (2026-10-25, fixed) — this screen used to call useTables itself too,
  // which opened a SECOND independent Realtime subscription on the exact
  // same channel name (tables-${restaurantId}) as Dashboard.tsx's own
  // already-running one, same mistake the rest of this app's screens
  // deliberately avoid (see useOrders.ts/useOrderHistory.ts's own comments
  // on this exact centralized-fetch convention).
  tables: RestaurantTable[];
}

type StaffRole = 'manager' | 'waiter' | 'kitchen';

const EVENT_TYPE_LABEL_KEYS: Record<PaymentEvent['eventType'], TranslationKey> = {
  charge: 'accountsEventCharge',
  refund: 'accountsEventRefund',
  tip_added: 'accountsEventTipAdded',
  tip_adjusted: 'accountsEventTipAdjusted',
  cancellation_refund: 'accountsEventCancellationRefund',
};

const ITEM_STATUS_LABEL_KEYS: Record<AccountOrderItem['status'], TranslationKey> = {
  in_progress: 'accountsItemStatusInProgress',
  ready: 'accountsItemStatusReady',
  served: 'accountsItemStatusServed',
  cancelled: 'accountsItemStatusCancelled',
};

function formatAmount(amount: number): string {
  return amount.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

// Accounting notation for a cancelled line (2026-10-21, per explicit
// request): parentheses, not a minus sign — the conventional way to mark a
// reduction from the account total, distinct from a plain negative number.
function formatCancelledAmount(amount: number): string {
  return `(₪${formatAmount(amount)})`;
}

// Forced 'he-IL' (2026-10-27, per explicit request) — DD/MM/YYYY date order
// and 24-hour time regardless of the viewer's own browser/OS locale, which
// otherwise defaults to whatever that machine is set to (e.g. US-style
// MM/DD/YYYY + AM/PM) and silently varies per viewer. Matches the existing
// precedent in KitchenScreen.tsx's own toLocaleString('he-IL') call.
function formatDate(iso: string): string {
  return new Date(iso).toLocaleString('he-IL');
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
}

function formatDateOnly(iso: string): string {
  return new Date(iso).toLocaleDateString('he-IL');
}

// Period filter (2026-10-25, per explicit request — Feedbook's own
// cross-restaurant monthly settlement is an explicitly separate, future
// module; this is the restaurant owner's own period/sort/search on their
// live accounts table). Dates are kept as plain 'YYYY-MM-DD' strings — the
// exact value <input type="date"> both reads and writes — converted to
// day-boundary Date objects only at filter time.
function toYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function startOfDay(ymd: string): Date {
  return new Date(`${ymd}T00:00:00`);
}

function endOfDay(ymd: string): Date {
  return new Date(`${ymd}T23:59:59.999`);
}

function formatYMDDisplay(ymd: string): string {
  return startOfDay(ymd).toLocaleDateString('he-IL');
}

const PAYMENT_METHOD_LABEL_KEYS: Record<'credit_card' | 'cash', TranslationKey> = {
  credit_card: 'accountsPaymentMethodCreditCard',
  cash: 'accountsPaymentMethodCash',
};

// "משך ביקור" (session duration, 2026-10-21 — for operational analysis, per
// explicit request) — open/closed) both compute against "now" as the end
// point until closed_at exists, mirroring the open-ended-elapsed pattern
// already used in ServiceScreen.tsx's own formatElapsed.
function formatDuration(openedAt: string, closedAt: string | null, t: (key: TranslationKey) => string): string {
  const start = new Date(openedAt).getTime();
  const end = closedAt ? new Date(closedAt).getTime() : Date.now();
  const totalMinutes = Math.max(0, Math.round((end - start) / 60000));
  if (totalMinutes < 60) {
    return t('accountsDurationMinutesOnly').replace('{minutes}', String(totalMinutes));
  }
  const hours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;
  return t('accountsDurationHoursMinutes').replace('{hours}', String(hours)).replace('{minutes}', String(minutes));
}

// Small reason-prompt modal — same backdrop+card language as
// ConfirmDialog.tsx, but with a required free-text field (the Edge Function
// rejects an empty reason), so built separately rather than overloading
// that component's fixed title+description shape.
function CancelReasonModal({
  open,
  onCancel,
  onConfirm,
}: {
  open: boolean;
  onCancel: () => void;
  onConfirm: (reason: string) => void;
}) {
  const { t, dir } = useI18n();
  const [reason, setReason] = useState('');

  useEffect(() => {
    // Resets the draft each time the modal reopens — not computed during
    // render since `reason` must still track typing while open.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (open) setReason('');
  }, [open]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onCancel}>
      <div dir={dir} onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-lg bg-surface p-6 shadow-lg">
        <h2 className="mb-3 text-base font-bold text-ink">{t('accountsCancelItemTitle')}</h2>
        <textarea
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t('accountsCancelReasonPlaceholder')}
          autoFocus
          rows={3}
          className="mb-4 w-full rounded border border-border px-3 py-2 text-sm text-ink"
        />
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className="rounded border border-border px-4 py-2 text-sm font-medium text-ink hover:bg-surface-2">
            {t('cancel')}
          </button>
          <button
            type="button"
            disabled={reason.trim() === ''}
            onClick={() => onConfirm(reason.trim())}
            className="rounded bg-danger px-4 py-2 text-sm font-medium text-white hover:bg-danger/90 disabled:opacity-50"
          >
            {t('accountsCancelItemConfirm')}
          </button>
        </div>
      </div>
    </div>
  );
}

function ItemStatusBadge({ status }: { status: AccountOrderItem['status'] }) {
  const { t } = useI18n();
  const classes = status === 'cancelled' ? 'bg-danger-soft text-danger' : status === 'ready' || status === 'served' ? 'bg-success-soft text-success' : 'bg-accent-soft text-accent';
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${classes}`}>{t(ITEM_STATUS_LABEL_KEYS[status])}</span>;
}

// "סטטוס חשבון" column (master row) — distinct from ItemStatusBadge (per-
// dish prep status, shown only inside the expanded sub-account detail).
// Takes the real settlement status ('open' | 'paid'), not the raw
// table_sessions.status — see AccountRow.paymentStatus's own comment for
// why those two are deliberately different values.
// The 'closed' paymentStatus value renders as "טרם שולם" (2026-11-05 — went
// "סגור" in green → "פתוח" in yellow → this, each an explicit user
// correction; "פתוח" still read as confusing/ambiguous once it sat next to
// the row-level 'open' meaning, so it was retired too, converging on the
// same wording already used one level down — see accountsSessionNotYetPaid
// just below) — for the bar: hours ended but a real balance is still
// outstanding and not every pickup ticket is paid. For a table (added
// 2026-11-08, same bug shape as the bar's own 2026-11-04 fix): the session
// itself was closed (close-session has no real payment gate yet — see
// AccountRow.paymentStatus's own comment) but a real participant is still
// unpaid (see isAccountSettled/AccountRow.paymentStatus). bg-warning-soft/
// text-warning + AlertIcon is this app's own established "needs staff
// attention" treatment (same pairing as TableStatusBoard.tsx's own
// 'awaiting_cleaning' badge). For the bar this renders in AccountsScreen's
// dedicated "pending, for the restaurant to review" block; for a table
// (locationTab !== 'bar' skips that two-block split entirely) it renders
// inline in the plain open-tab list — isAccountSettled already keeps it out
// of history either way, so no further branching was needed for tables to
// behave correctly.
// `level` (2026-11-05, explicit user request — real confusion found live):
// 'row' (the default) is the GENERAL account's own status, where 'open'
// genuinely means "today's account, live by the clock" — "accountsSessionOpen"
// ("פעיל") fits. 'participant' is one diner's/ticket's own row inside it,
// where 'open' only ever means "hasn't paid their own share yet" — reusing
// the exact same word there as the clock-driven account-level meaning is
// what caused the original confusion (a ticket inside an already-CLOSED
// general account still read "פעיל", looking like it was somehow still
// live by the clock) — "accountsSessionNotYetPaid" ("טרם שולם") says what's
// actually true at that level instead. Same color/icon either way — this is
// a label fix only, not a new semantic state.
// cashUnverified (2026-12-19, explicit user request) — only ever meaningful
// at level='participant' with status='paid': a cash payment is genuinely
// collected the instant confirm-cash-payment runs (paymentStatus itself
// never changes), but the physical cash isn't verified against the real
// amount due until a staff member separately finishes CashVerificationModal
// (see AccountParticipant.cashVerified's own comment in useAccounts.ts).
// Renders "שולם, לא מאומת" in the same warning color as the 'closed' state
// instead of a plain green "שולם" while that gap exists, so staff never
// reads a cash payment as fully reconciled before it actually is.
function PaymentStatusBadge({ status, level = 'row', cashUnverified = false }: { status: 'open' | 'paid' | 'closed'; level?: 'row' | 'participant'; cashUnverified?: boolean }) {
  const { t } = useI18n();
  const showCashUnverified = status === 'paid' && cashUnverified;
  const classes = status === 'open' ? 'bg-accent-soft text-accent' : showCashUnverified ? 'bg-warning-soft text-warning' : status === 'paid' ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning';
  const openLabelKey = level === 'participant' ? 'accountsSessionNotYetPaid' : 'accountsSessionOpen';
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold ${classes}`}>
      {status === 'open' ? <ClockIcon className="h-3 w-3" /> : showCashUnverified ? <AlertIcon className="h-3 w-3" /> : status === 'paid' ? <CheckIcon className="h-3 w-3" /> : <AlertIcon className="h-3 w-3" />}
      {t(status === 'open' ? openLabelKey : showCashUnverified ? 'accountsSessionPaidCashUnverified' : status === 'paid' ? 'accountsSessionClosed' : 'accountsSessionPending')}
    </span>
  );
}

// Table-row layout (2026-10-21, per explicit request — replaces the earlier
// flex-row list, then flattened out of its own per-participant box after
// design feedback — see this function's own comment below). sessionClosed
// disables the cancel action entirely: once an account is closed it's
// already paid, and any credit from then on goes through the clearing
// system itself, not this module (see 12.Feedbook_Accounts_Module_Spec v3
// §4 and today's clarification).
//
// Real gap found live (2026-12-19, explicit user report): sessionClosed only
// ever reflects the WHOLE account (isAccountSettled — every participant
// paid). In a multi-diner account where one diner already paid their own
// share individually but the table overall hasn't settled yet, this used to
// still offer "cancel dish" for that already-paid diner's own items too —
// same nonsensical "credit should go through the clearing system, not this
// module" problem the session-level gate above exists to prevent, just not
// caught per-diner. Gated below on participant.paymentStatus too, not just
// the session-wide flag.
// Grandchild level (2026-10-21, per explicit request): one diner's own item
// detail, in its own self-contained table — reached by expanding that
// diner's row in ParticipantSummaryRow below. No longer a group-label row
// inside one shared cross-diner table (the previous design) — now that
// every diner owns a dedicated expand area, the table itself IS the
// separator between diners, so the earlier border-t-2 hack is gone too.
function ParticipantItemTable({
  participant,
  sessionClosed,
  myRole,
  onRequestCancel,
  onDecide,
}: {
  participant: AccountRow['participants'][number];
  sessionClosed: boolean;
  myRole: StaffRole | null;
  onRequestCancel: (itemId: string) => void;
  onDecide: (requestId: string, decision: 'approve' | 'reject') => void;
}) {
  const { t } = useI18n();
  // This diner's own share, not the whole account (2026-12-19 fix — see this
  // function's own comment above).
  const participantSettled = participant.paymentStatus === 'paid';
  const showActionColumn = !sessionClosed && !participantSettled;
  const canAct = showActionColumn && (myRole === 'manager' || myRole === 'waiter');
  const items = [...participant.items].sort((a, b) => a.dishName.localeCompare(b.dishName, 'he'));

  return (
    <div className="overflow-hidden rounded border border-border bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-[#002D86]">
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnDish')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnQuantity')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnUnitPrice')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnLineTotal')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnStatus')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnCancellationReason')}</th>
            {showActionColumn && <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnAction')}</th>}
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            // Dish's own row never includes a paid add-on's price anymore
            // (real request, 2026-11-09) — a priced modifier now gets its
            // own separate row right below its dish, same split
            // mergeAccountItemsByDish already does one level up for the
            // session-wide table; a FREE (priceDelta 0) modifier still has
            // nothing of its own to show and stays folded in, same as
            // everywhere else in this codebase.
            const lineTotal = item.unitPrice * item.quantity;
            const isCancelled = item.status === 'cancelled';
            const canCancelThis = canAct && !isCancelled && !item.pendingCancellationRequestId;
            const paidModifiers = item.modifiers.filter((m) => m.priceDelta > 0);
            const actionCell = showActionColumn && (
              <td className="px-3 py-2">
                {item.pendingCancellationRequestId ? (
                  myRole === 'manager' ? (
                    <div className="flex items-center gap-1">
                      <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-bold text-warning">{t('accountsPendingApprovalBadge')}</span>
                      <button type="button" onClick={() => onDecide(item.pendingCancellationRequestId!, 'approve')} aria-label={t('accountsApproveAction')} className="rounded p-1 text-success hover:bg-success-soft">
                        <CheckIcon className="h-4 w-4" />
                      </button>
                      <button type="button" onClick={() => onDecide(item.pendingCancellationRequestId!, 'reject')} aria-label={t('accountsRejectAction')} className="rounded p-1 text-danger hover:bg-danger-soft">
                        <CloseIcon className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <span className="rounded-full bg-warning-soft px-2 py-0.5 text-[11px] font-bold text-warning">{t('accountsPendingApprovalBadge')}</span>
                  )
                ) : canCancelThis ? (
                  <button type="button" onClick={() => onRequestCancel(item.id)} className="rounded border border-danger px-2 py-1 text-xs font-semibold text-danger hover:bg-danger-soft">
                    {t('accountsCancelItemTitle')}
                  </button>
                ) : null}
              </td>
            );
            return (
              <Fragment key={item.id}>
                <tr className="border-b border-border last:border-b-0">
                  <td className={`px-3 py-2 ${isCancelled ? 'text-muted-foreground line-through' : 'text-ink'}`}>
                    {item.dishName}
                    {item.sizeOptionName && <span className="text-muted-foreground"> ({item.sizeOptionName})</span>}
                    {/* "Split this item with table-mates" sync (2026-12-10)
                        — only ever set on the ORDERER's own row, once
                        resolved with >=1 real acceptance. Account/ticket
                        numbers only, same as the rest of this surface. */}
                    {item.sharedWithDisplayNumbers && (
                      <div className="text-xs text-muted-foreground">
                        {t('accountsSharedWithLabel').replace('{numbers}', item.sharedWithDisplayNumbers.join(', '))}
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 text-ink">{item.quantity}</td>
                  <td className="px-3 py-2 text-ink">₪{formatAmount(item.unitPrice)}</td>
                  <td className={`px-3 py-2 font-medium ${isCancelled ? 'text-danger' : 'text-ink'}`}>
                    {/* Struck-through full + bold prorated (2026-12-10) —
                        same treatment mobile's own AccountScreen.tsx
                        already ships for a resolved share. */}
                    {!isCancelled && item.proratedAmount !== null ? (
                      <>
                        <div className="text-xs text-muted-foreground line-through">₪{formatAmount(lineTotal)}</div>
                        <div>₪{formatAmount(item.proratedAmount)}</div>
                      </>
                    ) : isCancelled ? (
                      formatCancelledAmount(lineTotal)
                    ) : (
                      `₪${formatAmount(lineTotal)}`
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <ItemStatusBadge status={item.status} />
                  </td>
                  <td className="px-3 py-2 text-xs italic text-muted-foreground">{isCancelled ? (item.cancellationReason ?? '—') : '—'}</td>
                  {actionCell}
                </tr>
                {paidModifiers.map((modifier, i) => {
                  // A plain record, same weight as its dish's own row (real
                  // request, 2026-11-09 — a muted sub-row background read as
                  // "not really part of the order"). It shares the parent
                  // item's status/cancellation/action rather than having its
                  // own, since a modifier was never independently
                  // cancellable to begin with — cancelling either row here
                  // cancels the one real order_item underneath both.
                  const addOnLabel = modifier.servingVariantName ? `${modifier.name} (${modifier.servingVariantName})` : modifier.name;
                  const addOnLineTotal = modifier.priceDelta * item.quantity;
                  return (
                    <tr key={`${item.id}-${i}`} className="border-b border-border last:border-b-0">
                      <td className={`px-3 py-2 ${isCancelled ? 'text-muted-foreground line-through' : 'text-ink'}`}>{addOnLabel}</td>
                      <td className="px-3 py-2 text-ink">{item.quantity}</td>
                      <td className="px-3 py-2 text-ink">₪{formatAmount(modifier.priceDelta)}</td>
                      <td className={`px-3 py-2 font-medium ${isCancelled ? 'text-danger' : 'text-ink'}`}>
                        {isCancelled ? formatCancelledAmount(addOnLineTotal) : `₪${formatAmount(addOnLineTotal)}`}
                      </td>
                      <td className="px-3 py-2">
                        <ItemStatusBadge status={item.status} />
                      </td>
                      <td className="px-3 py-2 text-xs italic text-muted-foreground">{isCancelled ? (item.cancellationReason ?? '—') : '—'}</td>
                      {actionCell}
                    </tr>
                  );
                })}
              </Fragment>
            );
          })}
          {/* Synthetic rows (2026-12-10) — a dish someone ELSE ordered that
              this diner accepted into never appears in participant.items
              (that array is built straight from order_items.participant_id,
              always the orderer's own) — see AcceptedSharedItem's own
              comment in useAccounts.ts. Never independently cancellable
              from here (it isn't this diner's own order_item), so no
              action/status cell. */}
          {participant.acceptedSharedItems.map((shared) => (
            <tr key={shared.id} className="border-b border-border bg-background/40 last:border-b-0">
              <td className="px-3 py-2 text-ink">
                {shared.dishName}
                <div className="text-xs text-muted-foreground">{t('accountsOrderedByLabel').replace('{number}', shared.orderedByDisplayNumber)}</div>
              </td>
              <td className="px-3 py-2 text-muted-foreground">—</td>
              <td className="px-3 py-2 text-muted-foreground">—</td>
              <td className="px-3 py-2 font-medium text-ink">
                <span className="text-xs text-muted-foreground">{t('accountsYourShareLabel')}: </span>₪{formatAmount(shared.myShare)}
              </td>
              <td className="px-3 py-2 text-muted-foreground">—</td>
              <td className="px-3 py-2 text-muted-foreground">—</td>
              {showActionColumn && <td className="px-3 py-2" />}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Child level (2026-10-21, per explicit request): one row per diner,
// structured like a miniature version of the master row — a "מזהה חשבון
// אישי" identifier first, then that diner's own payment share and tip as
// their own columns (feeding a future "קופת טיפים" aggregate). Expanding a
// diner reveals ParticipantItemTable above — the grandchild level, in the
// same column shape as the master table's own item columns.
function ParticipantSummaryRow({
  participant,
  sessionId,
  isBar,
  expanded,
  onToggle,
  sessionClosed,
  myRole,
  onRequestCancel,
  onDecide,
}: {
  participant: AccountRow['participants'][number];
  sessionId: string;
  isBar: boolean;
  expanded: boolean;
  onToggle: () => void;
  sessionClosed: boolean;
  myRole: StaffRole | null;
  onRequestCancel: (itemId: string) => void;
  onDecide: (requestId: string, decision: 'approve' | 'reject') => void;
}) {
  const { t, dir } = useI18n();
  // "הזמנות"/"יומן אירועים" now live here, per-participant (2026-10-27) —
  // moved down from the account-level tab pair that used to sit above the
  // whole participants table (see AccountDetailPanel's own comment).
  const [subTab, setSubTab] = useState<'orders' | 'events'>('orders');
  return (
    <>
      {/* Hover: Booking.com-style pale blue (2026-10-28, per explicit
          request/reference) — the same "trustworthy blue" the Design
          System's own intro cites as this app's inspiration. */}
      <tr className="cursor-pointer border-b border-border last:border-b-0 hover:bg-[#F2F9FE]" onClick={onToggle}>
        <td className="px-3 py-2 text-sm text-ink">{participant.displayName ?? '—'}</td>
        <td className="px-3 py-2 text-sm font-bold text-ink">
          {isBar ? t('accountsBarTicketLabel') : t('accountsSubAccountLabel')} {participant.displayNumber}
          {/* Real feature (2026-12-20, explicit user report/request) — live
              example that prompted this: Uri showed ₪469 and Shimon ₪0 in
              the same session, which read to the user as a calculation
              bug. It wasn't — see AccountParticipant.groupMemberCount's own
              comment for the real grouping math behind it. This badge is
              the missing visual cue, shown on EVERY member of a grouped
              account (the one whose total absorbed the rest, and the one
              who now shows ₪0), not just the one that looks suspicious.
              Tooltip text names WHY (2026-12-20, explicit follow-up
              request), not just that a group exists — see
              AccountParticipant.groupOtherMembersLabel's own comment. */}
          {participant.groupMemberCount > 1 && (
            <Tooltip
              content={t(
                participant.groupSplitMode === 'full'
                  ? participant.isGroupPayer
                    ? 'accountsGroupedAccountYouPaidTooltip'
                    : 'accountsGroupedAccountPaidForYouTooltip'
                  : 'accountsGroupedAccountEvenSplitTooltip',
              ).replace('{others}', participant.groupOtherMembersLabel)}
            >
              <span className="ms-1.5 inline-flex items-center gap-0.5 rounded-full bg-accent-soft px-1.5 py-0.5 text-[10px] font-bold text-accent">
                <UsersIcon className="h-3.5 w-3.5" />
                {t('accountsGroupedAccountBadge').replace('{count}', String(participant.groupMemberCount))}
              </span>
            </Tooltip>
          )}
        </td>
        <td className="px-3 py-2 text-sm text-ink">
          ₪{formatAmount(participant.totalCost)}
          {/* Same "unconfirmed cash" badge as the tip column below
              (2026-12-19, explicit user request) — participant.paymentMethod
              is resolved from the real payments.payment_method row only
              once a staff member has actually confirmed the payment (see
              that field's own comment), but cash itself is never
              technically auditable the way a card charge is — the same gap
              AccountParticipant.tipPaymentMethod's own comment describes
              for the tip. Wrapped in the shared site-wide Tooltip bubble
              (2026-12-19, explicit user request) instead of a bare `title`
              — matches every other hover note on this site.
              Flips to the verified badge (2026-12-19, cash verification
              procedure sync — see AccountParticipant.cashVerified's own
              comment) once a staff member has actually counted this cash
              against the real amount due — with the same ✓ checkmark as the
              "שולם" status badge (explicit user request), not just a color
              change. */}
          {participant.paymentMethod === 'cash' && (
            <Tooltip content={t(participant.cashVerified ? 'accountsCashTotalVerifiedTooltip' : 'accountsCashTotalUnconfirmedTooltip')}>
              <span
                className={`ms-1.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${participant.cashVerified ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'}`}
              >
                {participant.cashVerified && <CheckIcon className="h-2.5 w-2.5" />}
                {t(participant.cashVerified ? 'accountsCashVerifiedBadge' : 'accountsCashTipUnconfirmedBadge')}
              </span>
            </Tooltip>
          )}
        </td>
        <td className="px-3 py-2 text-sm text-ink">
          ₪{formatAmount(participant.tipAmount)}
          {/* Same unconfirmed-cash-tip distinction as the session-level
              total below (see AccountParticipant.tipPaymentMethod's own
              comment) — a small badge here, since this cell has no room for
              a full sentence the way the session total's own note does.
              Wrapped in the shared site-wide Tooltip bubble (2026-12-19,
              explicit user request) instead of a bare `title`.
              cashVerified gates the verified badge here too — a cash
              payment always collects its own tip as part of the SAME
              physical handoff confirm-cash-payment settles (see that
              field's own comment), so one flag covers both columns. A cash
              TIP riding on an otherwise card-paid bill (tipPaymentMethod
              'cash' while paymentMethod isn't) now has a real verification
              path too, via the cash-tip-sweep feature (2026-12-20) — see
              useAccounts.ts's verifiedSweptPaymentIds.
              Badge text picks between two pairs of keys depending on
              whether the adjacent "אמצעי תשלום" column already says
              "מזומן" (2026-12-20, explicit user finding — a first attempt
              that always used the "מזומן,"-prefixed pair produced a visible
              double "מזומן" for a participant who paid their WHOLE bill in
              cash, since that column already says it there): when
              paymentMethod is itself 'cash' (the tip rode the same physical
              handoff as the full payment), use the shared
              accountsCashVerifiedBadge/accountsCashTipUnconfirmedBadge —
              same un-prefixed wording as the cash-total badge above and the
              two parent-level aggregates. Only when paymentMethod is NOT
              'cash' (a card-paid bill with a cash-declared tip — the
              cash-tip-sweep case) does "אמצעי תשלום" read "כרטיס אשראי"
              instead, so this badge needs its own
              accountsCashTipVerifiedBadge/accountsCashTipUnverifiedBadge
              pair that spells out "מזומן," itself, or a viewer can't tell
              what's being verified. */}
          {participant.tipPaymentMethod === 'cash' &&
            (() => {
              const tipRidesOnNonCashPayment = participant.paymentMethod !== 'cash';
              const verifiedKey = tipRidesOnNonCashPayment ? 'accountsCashTipVerifiedBadge' : 'accountsCashVerifiedBadge';
              const unverifiedKey = tipRidesOnNonCashPayment ? 'accountsCashTipUnverifiedBadge' : 'accountsCashTipUnconfirmedBadge';
              return (
                <Tooltip content={t(participant.cashVerified ? 'accountsCashTipVerifiedTooltip' : 'accountsCashTipUnconfirmedTooltip')}>
                  <span
                    className={`ms-1.5 inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${participant.cashVerified ? 'bg-success-soft text-success' : 'bg-warning-soft text-warning'}`}
                  >
                    {participant.cashVerified && <CheckIcon className="h-2.5 w-2.5" />}
                    {t(participant.cashVerified ? verifiedKey : unverifiedKey)}
                  </span>
                </Tooltip>
              );
            })()}
        </td>
        <td className="px-3 py-2 text-sm text-ink">{participant.paymentMethod ? t(PAYMENT_METHOD_LABEL_KEYS[participant.paymentMethod]) : '—'}</td>
        <td className="px-3 py-2">
          <PaymentStatusBadge status={participant.paymentStatus} level="participant" cashUnverified={participant.paymentMethod === 'cash' && !participant.cashVerified} />
        </td>
        {/* Expand chevron moved to the far side (2026-10-22, per explicit
            request) — was the first column, now the last. */}
        <td className="px-2 py-2">
          <ChevronDownIcon
            aria-label={t('accountsExpandDetailsLabel')}
            className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${expanded ? '' : dir === 'rtl' ? 'rotate-90' : '-rotate-90'}`}
          />
        </td>
      </tr>
      {expanded && (
        <tr className="border-b border-border last:border-b-0">
          {/* Level 3 of the nested row-hierarchy background convention
              (Design System, 2026-10-28) — var(--surface-2) at full
              opacity, one step further than level 2's var(--bg), so this
              deepest level (orders/event journal per diner) stays legible
              against the level-2 panel it sits inside instead of matching
              it exactly. */}
          <td colSpan={7} className="bg-surface-2 p-3" onClick={(e) => e.stopPropagation()}>
            <div className="mb-3 flex gap-1 border-b border-border">
              {/* Same hover/selection treatment as every other tab pair in
                  this module (border-accent bg-accent-soft selected). */}
              <button
                type="button"
                onClick={() => setSubTab('orders')}
                className={`rounded-t-md border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                  subTab === 'orders' ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-transparent text-muted-foreground hover:bg-surface-2 hover:text-ink'
                }`}
              >
                {t('accountsParticipantOrdersTab')}
              </button>
              <button
                type="button"
                onClick={() => setSubTab('events')}
                className={`rounded-t-md border-b-2 px-3 py-2 text-xs font-medium transition-colors ${
                  subTab === 'events' ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-transparent text-muted-foreground hover:bg-surface-2 hover:text-ink'
                }`}
              >
                {t('accountsEventJournalTab')}
              </button>
            </div>
            {subTab === 'orders' ? (
              <ParticipantItemTable
                participant={participant}
                sessionClosed={sessionClosed}
                myRole={myRole}
                onRequestCancel={onRequestCancel}
                onDecide={onDecide}
              />
            ) : (
              // Still queries by sessionId, not participantId — the DB has
              // no payment_events.participant_id column yet (Implementation
              // Plan §16, 2026-10-27 addendum). Always empty today either
              // way (nothing writes to payment_events at all yet), so this
              // isn't showing wrong data yet — it just needs a real
              // participant-scoped fetch once that column lands.
              <EventJournalTable sessionId={sessionId} />
            )}
          </td>
        </tr>
      )}
    </>
  );
}

function EventJournalTable({ sessionId }: { sessionId: string }) {
  const { t } = useI18n();
  const [events, setEvents] = useState<PaymentEvent[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    void fetchPaymentEvents(sessionId).then((data) => {
      if (!cancelled) setEvents(data);
    });
    return () => {
      cancelled = true;
    };
  }, [sessionId]);

  if (events === null) return <p className="py-3 text-sm text-muted-foreground">{t('loading')}</p>;
  if (events.length === 0) return <p className="py-3 text-sm text-muted-foreground">{t('accountsNoEventsYet')}</p>;

  return (
    <div className="overflow-hidden rounded border border-border bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-[#002D86]">
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnDate')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnEventType')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnAmount')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnReason')}</th>
          </tr>
        </thead>
        <tbody>
          {events.map((e) => (
            <tr key={e.id} className="border-b border-border last:border-b-0">
              <td className="px-3 py-2 text-xs text-muted-foreground">{formatDate(e.createdAt)}</td>
              <td className="px-3 py-2 text-ink">{t(EVENT_TYPE_LABEL_KEYS[e.eventType])}</td>
              <td className="px-3 py-2 font-medium text-ink">₪{formatAmount(e.amount)}</td>
              <td className="px-3 py-2 text-xs italic text-muted-foreground">{e.reason ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Number of columns in the master table's header row — the expand-detail
// row (AccountDetailPanel, below) spans all of them via colSpan.
const MASTER_COL_COUNT = 12;

// Full sub-account detail revealed by expanding a master row (2026-10-21,
// per explicit request: "בפתיחה של כל שורה, יוצגו פירוט מלא של תתי חשבונות
// אישיים") — same "לפי סועד"/"יומן אירועים" content the old per-session
// card used to own, now rendered as one wide row inside the shared master
// <table> instead of its own bordered card.
function AccountDetailPanel({
  row,
  myRole,
  onRequestCancellation,
  onDecideCancellation,
}: {
  row: AccountRow;
  myRole: StaffRole | null;
  onRequestCancellation: (orderItemId: string, reason: string) => void;
  onDecideCancellation: (requestId: string, decision: 'approve' | 'reject') => void;
}) {
  const { t } = useI18n();
  const [cancelTargetItemId, setCancelTargetItemId] = useState<string | null>(null);
  const [expandedParticipantId, setExpandedParticipantId] = useState<string | null>(null);
  // row.paymentStatus (the bottom-up aggregate), not row.sessionStatus (the
  // raw DB flag) — 2026-10-22, per explicit correction: the reason to hide
  // the cancel-item action is that the account was actually PAID, which
  // sessionStatus alone can't guarantee (see AccountRow.paymentStatus).
  // isAccountSettled, not a bare paymentStatus check (2026-11-04, fixed) —
  // a bar account that's 'closed' with a real balance still outstanding
  // isn't actually done yet (still visible in the open tab's "pending"
  // block), so the cancel action must stay available for it too, same as a
  // genuinely 'open' one — see isAccountSettled's own comment for why this
  // can't be derived
  // from paymentStatus alone.
  const sessionClosed = isAccountSettled(row);

  return (
    <div className="p-4">
      <div className="mb-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
        <span>{t('accountsParticipantCountLabel')}: {row.participants.length}</span>
        {/* Omitted for the bar (2026-11-05, same reasoning as the master
            row's own opening-time omission, 2026-11-01): "visit duration"
            means one diner's time at a table — the bar's general account
            isn't one diner's visit, it's the whole day's account, governed
            by the bar's/restaurant's defined operating-hours window, not by
            elapsed time since it happened to open. Showing "5 minutes" right
            after a fresh proactive open is accurate but means nothing
            operationally the way it does for a table. */}
        {!row.isBar && <span>{t('accountsDurationLabel')}: {formatDuration(row.openedAt, row.closedAt, t)}</span>}
        {row.cancelledCount > 0 && (
          <span className="rounded-full bg-danger-soft px-2 py-0.5 text-[11px] font-bold text-danger">
            {t('accountsCancelledCountLabel')} {row.cancelledCount}
          </span>
        )}
      </div>

      {/* Account-level "לפי סועד"/"יומן אירועים" tab choice removed
          (2026-10-27, per explicit request) — the personal-account table is
          now the only view here; the event journal moved one level down,
          into each participant row's own expansion, since every real
          payment_events row is always tied to exactly one diner, never the
          general account as a whole (see Implementation Plan §16). */}
      <div className="overflow-hidden rounded border border-border bg-surface">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border bg-[#002D86]">
              {/* Diner name column (2026-12-10, explicit user request) —
                  the FIRST column now, account/ticket number pushed one
                  over. See AccountParticipant.displayName's own comment in
                  useAccounts.ts for why this is the one place on this
                  surface that reads user_profiles at all. */}
              <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnDinerName')}</th>
              <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnPersonalAccountId')}</th>
              <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnPaymentShare')}</th>
              <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnTip')}</th>
              <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnPaymentMethod')}</th>
              <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnSessionStatus')}</th>
              <th className="px-2 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {/* Empty state (2026-11-05, real bug found live) — a zero-order
                bar general account (now a real, common case since the
                account opens proactively, before anyone's ordered — see
                useAccounts.ts) left this <tbody> completely empty: just the
                blue header bar with nothing under it, directly butting up
                against the NEXT top-level account's row right below in the
                outer table. Visually unreadable — looked like the next
                account's row belonged to THIS inner table. A real row
                (spanning all 6 columns) makes the boundary unambiguous. */}
            {row.participants.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-3 py-4 text-center text-sm text-muted-foreground">
                  {t('accountsNoParticipantsYet')}
                </td>
              </tr>
            ) : (
              row.participants.map((p) => (
                <ParticipantSummaryRow
                  key={p.participantId}
                  participant={p}
                  sessionId={row.sessionId}
                  isBar={row.isBar}
                  expanded={expandedParticipantId === p.participantId}
                  onToggle={() => setExpandedParticipantId(expandedParticipantId === p.participantId ? null : p.participantId)}
                  sessionClosed={sessionClosed}
                  myRole={myRole}
                  onRequestCancel={(itemId) => setCancelTargetItemId(itemId)}
                  onDecide={onDecideCancellation}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      <CancelReasonModal
        open={cancelTargetItemId !== null}
        onCancel={() => setCancelTargetItemId(null)}
        onConfirm={(reason) => {
          if (cancelTargetItemId) onRequestCancellation(cancelTargetItemId, reason);
          setCancelTargetItemId(null);
        }}
      />
    </div>
  );
}

// One master row per table/session (2026-10-21, per explicit request —
// replaces the earlier per-session card): dish/qty/unit-price/line-total
// render as an aligned stack of lines within their own cell — the full
// per-participant breakdown only appears in AccountDetailPanel once the row
// expands (child level).
//
// Parent-level merging, after three rounds of explicit correction:
// 1st attempt: one line per raw order_item — on a real table with several
//   diners this meant dozens of duplicate "סטייק..." lines.
// 2nd attempt: merged purely by name, dropping size/price from the key
//   entirely — overcorrected: a dish WITH real serving sizes (different
//   unit prices) needs those kept as separate records too, since the price
//   difference is real information, not noise to collapse away.
// Final (this round): a dish line merges on (dish name, dish_size_option —
// "350 גרם" vs "700 גרם" — unit price); an add-on line merges on (modifier
// name, its own serving-variant format — "שליש חבית" vs "חצי חבית",
// modifier_option_serving_variants — price). Two instances of the exact
// same dish/size/price combine into one row with summed quantity; two
// different prices for what's otherwise the same dish/size (e.g. a
// discount applied once but not the other time) stay on separate rows,
// each still reading correctly since quantity × unit price = that row's
// own total. Cancelled items are excluded entirely at this level (not
// shown struck-through, not shown at all — "רק את מה שהוזמן"); cancellation
// detail only lives in AccountDetailPanel. Add-ons are NOT split into their
// own sub-list (2026-10-22, per explicit correction reversing the earlier
// "רשימה בפני עצמה" attempt) — dishes and add-ons sort together into one
// combined, alphabetically-ascending list.
interface MergedAccountLine {
  key: string;
  label: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

function mergeAccountItemsByDish(participants: AccountRow['participants']): MergedAccountLine[] {
  const merged = new Map<string, MergedAccountLine>();

  for (const participant of participants) {
    for (const item of participant.items) {
      if (item.status === 'cancelled') continue;

      const dishLabel = item.sizeOptionName ? `${item.dishName} (${item.sizeOptionName})` : item.dishName;
      // "dish:"/"addon:" key prefixes keep the two Maps' entries from ever
      // colliding when a dish and an unrelated add-on happen to share the
      // same label+price — they still render together, sorted as one list.
      const dishKey = `dish:${dishLabel}__${item.unitPrice}`;
      const existingDish = merged.get(dishKey);
      if (existingDish) {
        existingDish.quantity += item.quantity;
        existingDish.lineTotal += item.unitPrice * item.quantity;
      } else {
        merged.set(dishKey, { key: dishKey, label: dishLabel, quantity: item.quantity, unitPrice: item.unitPrice, lineTotal: item.unitPrice * item.quantity });
      }

      for (const modifier of item.modifiers) {
        if (modifier.priceDelta <= 0) continue;
        const addOnLabel = modifier.servingVariantName ? `${modifier.name} (${modifier.servingVariantName})` : modifier.name;
        const addOnKey = `addon:${addOnLabel}__${modifier.priceDelta}`;
        const existingAddOn = merged.get(addOnKey);
        if (existingAddOn) {
          existingAddOn.quantity += item.quantity;
          existingAddOn.lineTotal += modifier.priceDelta * item.quantity;
        } else {
          merged.set(addOnKey, { key: addOnKey, label: addOnLabel, quantity: item.quantity, unitPrice: modifier.priceDelta, lineTotal: modifier.priceDelta * item.quantity });
        }
      }
    }
  }

  return [...merged.values()].sort((a, b) => a.label.localeCompare(b.label, 'he'));
}

// Real per-item <tr>s with rowSpan on the session-level cells (2026-10-22,
// per explicit correction) — replaces the single-<tr>-with-a-nested-<table>
// attempt. That nested table could keep its OWN rows aligned internally,
// but it was a second, independent table laid out inside one spanned <td>
// — its column widths had no relationship to the outer header's four
// separate <th> cells, so a value could land under the wrong-looking
// header purely from width drift between the two tables. Real sub-rows of
// the SAME outer <table> are the only construct where the header and the
// data are guaranteed to share column boundaries. The session-level cells
// (toggle, account id, table, status, payment method, tip, summary) use
// rowSpan to span every item row in the group, so the group still reads as
// one block per table/session.
function AccountSummaryRows({ row, expanded, onToggle, isHistory }: { row: AccountRow; expanded: boolean; onToggle: () => void; isHistory: boolean }) {
  const { t, dir } = useI18n();
  const lines = mergeAccountItemsByDish(row.participants);
  const rowCount = Math.max(lines.length, 1);
  // Plain CSS hover:bg-surface-2 only lights up the one <tr> under the
  // cursor — a rowSpanned cell (account id, table, status, etc.) belongs to
  // row 0's DOM node alone, so hovering any other item row in the group
  // left it (and every OTHER item row) white, even though the whole block
  // reads as one session visually (2026-10-22, per explicit report). JS
  // hover state shared across every row in this component instance is the
  // only way to highlight the group as a unit.
  const [isHovered, setIsHovered] = useState(false);

  return (
    <>
      {Array.from({ length: rowCount }, (_, i) => {
        const line = lines[i] as MergedAccountLine | undefined;
        return (
          <tr
            key={line?.key ?? 'empty'}
            // Same Booking.com-style pale-blue hover as
            // ParticipantSummaryRow's own row (2026-10-28).
            className={`cursor-pointer border-b border-border ${isHovered ? 'bg-[#F2F9FE]' : ''}`}
            onClick={onToggle}
            onMouseEnter={() => setIsHovered(true)}
            onMouseLeave={() => setIsHovered(false)}
          >
            {i === 0 && (
              <>
                {/* מזהה חשבון is the primary identifier (2026-10-22, per
                    explicit correction) — now comes before the table
                    number, not after it. */}
                <td className="px-3 py-3 text-sm font-bold text-ink" rowSpan={rowCount}>
                  #{row.sessionAccountNumber}
                </td>
                {/* History-tab only (2026-11-05, explicit user request) —
                    right after the account id. Date only (no hours range) —
                    dated by openedAt, same "trading day = opening day" rule
                    the history date filter/sort already use. Originally bar
                    only (tables showed "—", reasoning that their opening
                    TIME already appears in the table-number cell below) —
                    reversed 2026-12-19, explicit user request: that cell has
                    no date, only a time, which doesn't say which day a table
                    session was on once history spans more than one day. */}
                {isHistory && (
                  <td className="whitespace-nowrap px-3 py-3 text-sm text-ink" rowSpan={rowCount}>
                    {formatDateOnly(row.openedAt)}
                  </td>
                )}
                <td className="whitespace-nowrap px-3 py-3" rowSpan={rowCount}>
                  <div className="flex flex-col gap-0.5 text-xs">
                    <span className="text-sm text-ink">
                      {t('tableNumberLabel')} {row.tableNumber}
                      {row.isBar && <span className="text-muted-foreground"> ({t('accountsBarLabel')})</span>}
                    </span>
                    {/* Omitted for the bar (2026-11-01, per explicit
                        request): its "general account" is really the
                        whole day's cumulative open account across all
                        operating hours, not one session with a single
                        meaningful opening time the way a table's is. */}
                    {!row.isBar && <span className="text-muted-foreground">{t('accountsSummaryTimeLabel')}: {formatTime(row.openedAt)}</span>}
                  </div>
                </td>
              </>
            )}
            <td className="px-3 py-2 text-ink">{line?.label ?? '—'}</td>
            <td className="px-3 py-2 text-ink">{line?.quantity ?? ''}</td>
            <td className="px-3 py-2 text-ink">{line ? `₪${formatAmount(line.unitPrice)}` : ''}</td>
            <td className="px-3 py-2 text-ink">{line ? `₪${formatAmount(line.lineTotal)}` : ''}</td>
            {i === 0 && (
              <>
                {/* whitespace-nowrap (2026-11-08, explicit user request):
                    without it, "טרם שולם" (the only label with a space in
                    it — "פעיל"/"שולם" are single words that never wrap) can
                    break onto two lines under width pressure from other
                    columns in this auto-layout table (no table-layout:
                    fixed here) — matches the row's other rowSpan cells
                    above, which already carry this same class. */}
                <td className="whitespace-nowrap px-3 py-3" rowSpan={rowCount}>
                  <PaymentStatusBadge status={row.paymentStatus} />
                </td>
                <td className="px-3 py-3 text-sm text-ink" rowSpan={rowCount}>
                  ₪{formatAmount(row.totalCredit)}
                </td>
                <td
                  className="px-3 py-3 text-sm text-ink"
                  // Guards against the absolutely-positioned badge below
                  // overflowing past this merged cell's bottom edge
                  // (2026-12-19) — once it's absolutely positioned it no
                  // longer contributes to this row's own height, so a
                  // session with few order lines (a short row) would
                  // otherwise let the badge spill over the next session's
                  // row. `height`, not `minHeight` (2026-12-23 fix — see the
                  // totalTip cell below for why): on a rowSpan'd <td>,
                  // Chromium's table layout only treats `height` as a floor;
                  // `min-height` is measured as having zero effect at all.
                  // `height` still works as a floor, not a fixed size — a
                  // row with more order lines simply ends up taller than
                  // this regardless.
                  style={row.totalCash > 0 ? { height: 64 } : undefined}
                  rowSpan={rowCount}
                >
                  {/* The status badge below is absolutely positioned
                      (2026-12-19, explicit user request) rather than a
                      normal-flow sibling — a normal-flow badge adds a
                      second line to this cell's content, which shifts
                      where vertical-align:middle centers the ₪ amount
                      relative to the single-line totalCredit/totalCost
                      cells beside it (confirmed not-good by the user when
                      align-top was tried instead). Anchoring the badge to
                      this relatively-positioned inline-block wrapper keeps
                      the wrapper's own flow height down to just the one
                      number line — identical to its plain-text siblings —
                      so the amount lines up with them exactly, while the
                      badge still renders visually just below it. */}
                  <span className="relative inline-block">
                    ₪{formatAmount(row.totalCash)}
                    {/* Same cash-verification sync as the tip breakdown
                        below — one small badge under the amount, not a
                        labeled breakdown, since this column has only one
                        figure (not a cash/credit split) and the user asked
                        for just the status line here. Mirrors the
                        son-level (level 2) cash badges exactly: "מאומת" + ✓
                        only once every cash-paid participant in this
                        account has been verified, else "לא מאומת" — never
                        shown at all for a session with no cash payment at
                        all (row.totalCash === 0). */}
                    {row.totalCash > 0 && (
                      <span className="absolute start-0 top-full mt-0.5 block whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${row.anyCashUnverified ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success'}`}
                        >
                          {!row.anyCashUnverified && <CheckIcon className="h-2.5 w-2.5" />}
                          {t(row.anyCashUnverified ? 'accountsCashTipUnconfirmedBadge' : 'accountsCashVerifiedBadge')}
                        </span>
                      </span>
                    )}
                  </span>
                </td>
                <td className="px-3 py-3 text-sm font-bold text-ink" rowSpan={rowCount}>
                  ₪{formatAmount(row.totalCost)}
                </td>
                <td
                  className="px-3 py-3 text-sm text-ink"
                  // Same row-height guard as totalCash above — reported live
                  // 2026-12-23: the "לא מאומת" pill rendered ~17px past this
                  // cell's own bottom edge (and past the table's own bottom
                  // edge). Root-caused via a Puppeteer measurement against
                  // the real account rather than guessed: two compounding
                  // issues, not one. (1) `minHeight: 96` had ZERO effect —
                  // confirmed directly (getComputedStyle still read
                  // minHeight:96 while the rendered/offset height stayed at
                  // the content's natural 94px): Chromium's table-layout
                  // algorithm doesn't honor `min-height` on a rowSpan'd
                  // <td>, only plain `height` (verified live: swapping to
                  // `height` on the same element actually grew it). (2) this
                  // cell's default vertical-align:middle centers the
                  // one-line flow content (the ₪ amount) within the full
                  // rowSpan height, which eats into the room below it that
                  // the absolutely-positioned breakdown needs — so the
                  // needed cell height isn't just the breakdown's own
                  // measured height (~54px), it's 24 + 2× that (~131px),
                  // because half of any extra height added gets "spent"
                  // pushing the centered amount down rather than growing the
                  // room below it. 136 keeps a few px of slack.
                  style={row.totalDeclaredCashTip > 0 ? { height: 136 } : undefined}
                  rowSpan={rowCount}
                >
                  {/* Same absolute-positioning technique as totalCash above
                      (2026-12-19, explicit user request) — keeps this
                      wrapper's normal-flow height down to the one ₪ amount
                      line, so it lines up with totalCredit/totalCost
                      exactly, with the breakdown rendered as an overlay
                      below rather than a second in-flow line. */}
                  <span className="relative inline-block">
                    ₪{formatAmount(row.totalTip)}
                    {/* Real feature (2026-12-02, explicit user request/
                        concern) — a self-declared cash tip is already
                        counted inside totalTip above, but must never read
                        as guaranteed cash: a real end-of-shift mismatch
                        between what a diner declared and what staff
                        actually collected could otherwise look like
                        unreported cash or theft, when the diner may simply
                        never have left it.
                        Reworded from one sentence to a simpler labeled
                        breakdown (2026-12-19, explicit user request), then
                        tightened again same day per further explicit
                        request: each line's own whitespace-nowrap keeps its
                        ₪ amount on the same line as its label instead of
                        text-wrapping onto the line below in this narrow
                        cell; the status line's label is now visually
                        separate from its value, which is styled as the
                        exact same colored/backgrounded pill + ✓ used for
                        this same "מאומת"/"לא מאומת" wording on the
                        son/grandson (participant-level) rows just above —
                        "לא מאומת" the moment even ONE participant's own cash
                        tip isn't yet verified (row.anyCashTipUnverified —
                        see that field's own comment), never averaged
                        away. */}
                    {row.totalDeclaredCashTip > 0 && (
                      <div className="absolute start-0 top-full mt-0.5 flex flex-col gap-0.5 whitespace-nowrap text-[11px] font-normal text-muted-foreground">
                        <span className="whitespace-nowrap">
                          <span className="font-semibold">{t('accountsTipCashBreakdownLabel')}</span>: ₪{formatAmount(row.totalDeclaredCashTip)}
                        </span>
                        <span className="whitespace-nowrap">
                          <span className="font-semibold">{t('accountsTipCreditBreakdownLabel')}</span>: ₪{formatAmount(row.totalTip - row.totalDeclaredCashTip)}
                        </span>
                        <span
                          className={`inline-flex w-fit items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${row.anyCashTipUnverified ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success'}`}
                        >
                          {!row.anyCashTipUnverified && <CheckIcon className="h-2.5 w-2.5" />}
                          {t(row.anyCashTipUnverified ? 'accountsCashTipUnconfirmedBadge' : 'accountsCashVerifiedBadge')}
                        </span>
                      </div>
                    )}
                  </span>
                </td>
                {/* Expand chevron moved to the far side (2026-10-22, per
                    explicit request) — was the first column, now the last. */}
                <td className="px-2 py-3" rowSpan={rowCount}>
                  <ChevronDownIcon
                    aria-label={t('accountsExpandDetailsLabel')}
                    className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${expanded ? '' : dir === 'rtl' ? 'rotate-90' : '-rotate-90'}`}
                  />
                </td>
              </>
            )}
          </tr>
        );
      })}
    </>
  );
}

// Shared by both sections below ("פתוחים כעת" and "היסטוריה") so the
// summary-row + expand-detail pairing isn't duplicated — the only thing
// that differs between the two sections is which rows feed in.
function AccountRowGroup({
  row,
  expanded,
  onToggle,
  myRole,
  onRequestCancellation,
  onDecideCancellation,
  isHistory,
}: {
  row: AccountRow;
  expanded: boolean;
  onToggle: () => void;
  myRole: StaffRole | null;
  onRequestCancellation: (orderItemId: string, reason: string) => void;
  onDecideCancellation: (requestId: string, decision: 'approve' | 'reject') => void;
  isHistory: boolean;
}) {
  // Accordion open/close + auto-scroll-into-view, concurrent with the open
  // animation (2026-11-05, explicit user request — see
  // useAccordionScrollIntoView's own comment for the full mechanics; this
  // was the first place it was built, since reused everywhere else a click
  // expands content, e.g. MenuManager's category cards).
  //
  // The <tr>/<td> is now ALWAYS rendered (never conditionally mounted) so
  // there's something present to animate between — a CSS grid row sized
  // '0fr' collapsed / '1fr' expanded, transitioning smoothly either way,
  // is the standard technique for animating to/from an unknown content
  // height (a table detail panel's real height varies a lot row to row;
  // measuring it in JS would mean re-measuring on every data change).
  const { ref: detailWrapperRef, everExpanded } = useAccordionScrollIntoView(expanded);

  return (
    <Fragment key={row.sessionId}>
      <AccountSummaryRows row={row} expanded={expanded} onToggle={onToggle} isHistory={isHistory} />
      {/* Level 2 of the nested row-hierarchy background convention (Design
          System, 2026-10-28) — var(--bg), the platform's own page
          background, not a diluted --surface-2 — breaks this child-level
          panel from the white master row above it. */}
      <tr className="border-b border-border bg-background">
        {/* +1 on history (2026-11-05): matches the extra date/hours column
            AccountSummaryRows renders only there, so this spanned detail
            panel's own width still lines up with the header. */}
        <td colSpan={isHistory ? MASTER_COL_COUNT + 1 : MASTER_COL_COUNT} className="p-0">
          <div
            ref={detailWrapperRef}
            style={{ display: 'grid', gridTemplateRows: expanded ? '1fr' : '0fr', transition: `grid-template-rows ${ACCORDION_TRANSITION_MS}ms ease` }}
          >
            <div style={{ overflow: 'hidden' }}>
              {everExpanded && (
                <AccountDetailPanel
                  row={row}
                  myRole={myRole}
                  onRequestCancellation={onRequestCancellation}
                  onDecideCancellation={onDecideCancellation}
                />
              )}
            </div>
          </div>
        </td>
      </tr>
    </Fragment>
  );
}

// "חשבונות" module (PRD §5.1.5, App Flow §3.10, Backend Schema §6.5) —
// replaces the honest placeholder that lived here since 2026-10-13. See
// 12.Feedbook_Accounts_Module_Spec v3 for the full design.
export function AccountsScreen({ session, restaurantId, tables }: Props) {
  const { t } = useI18n();
  const { loading, rows, requestCancellation, decideCancellation } = useAccounts(restaurantId);
  const [myRole, setMyRole] = useState<StaffRole | null>(null);
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);

  // Two sub-tabs (2026-10-25, per explicit request — replaces the earlier
  // single-table/two-labeled-sections design) — "פתוחים כעת" is always
  // period-independent by definition, so splitting into real tabs instead
  // of stacked sections also made the status filter redundant (the tab
  // itself picks open vs. paid) — removed rather than kept alongside it.
  const [mainTab, setMainTab] = useState<'open' | 'history'>('open');

  // A second, independent sub-tab axis (2026-11-01, per explicit request,
  // same pattern as ServiceScreen's own "קריאות שירות"/"אי-התאמות" split) —
  // the bar's whole accounts flow (open + history both) gets its own tab,
  // instead of bar and table sessions being mixed into one list. Each
  // location tab keeps its own independent open/history choice above.
  const [locationTab, setLocationTab] = useState<'tables' | 'bar'>('tables');

  // Scroll back to the top on every mainTab/locationTab switch (2026-12-20,
  // real bug found live — the "app-wide" scroll-reset Dashboard.tsx's own
  // identical effect already applies on its OWN top-level tab switch (see
  // that component's own comment) never covered THIS screen's two nested
  // sub-tabs: switching from "פתוחים כעת" to "היסטוריה" (or between
  // "שולחנות"/"בר") is just a conditional re-render inside the same
  // mounted AccountsScreen, so the browser has no reason of its own to
  // reset scroll position — whatever scrollTop the previous sub-tab was
  // left at (e.g. scrolled deep into a long open-accounts list) carried
  // over into the next sub-tab's usually-shorter content, often landing
  // the browser's own scroll clamp at its new bottom instead of the top.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [mainTab, locationTab]);

  // Period filter — only shown/applied on the "היסטוריה" tab, by closed_at
  // (closing/payment date, not opened_at — per explicit correction: a
  // long-open session is a monitoring gap to fix elsewhere, not something
  // this filter should special-case). Defaults to "month" (this calendar
  // month so far — 2026-11-05, explicit user request, replacing the earlier
  // "today" default; the "today" preset button itself was dropped too, so
  // this is the only way in now).
  const today = toYMD(new Date());
  const [periodFrom, setPeriodFrom] = useState(toYMD(new Date(new Date().getFullYear(), new Date().getMonth(), 1)));
  const [periodTo, setPeriodTo] = useState(today);
  const [searchText, setSearchText] = useState('');
  // Shared by both tabs (2026-10-25, per explicit request — separates "find
  // a table" out of the free-text search entirely, on both "פתוחים כעת" and
  // "היסטוריה"): a closed list of this restaurant's own configured tables
  // (passed down from Dashboard.tsx's own useTables(restaurant.id) — see
  // Props.tables's own comment), not free text and not derived from which
  // tables happen to appear in the currently-filtered rows.
  const [tableFilter, setTableFilter] = useState('');
  // History-only (2026-10-25, per explicit request) — "אשראי" shows
  // accounts where totalCredit > 0, "מזומן" where totalCash > 0, per account
  // (an account can be both, if diners split by method — it then matches
  // either filter). Open accounts always have both at 0 (nothing paid yet),
  // so this filter is only meaningful, and only shown, on the history tab.
  const [paymentMethodFilter, setPaymentMethodFilter] = useState<'all' | 'credit' | 'cash'>('all');

  useEffect(() => {
    let cancelled = false;
    void supabase
      .from('staff')
      .select('role')
      .eq('user_id', session.user.id)
      .eq('restaurant_id', restaurantId)
      .eq('is_active', true)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setMyRole((data?.role as StaffRole) ?? null);
      });
    return () => {
      cancelled = true;
    };
  }, [session.user.id, restaurantId]);

  function setPreset(preset: 'week' | 'month' | 'lastMonth') {
    const now = new Date();
    if (preset === 'week') {
      const weekAgo = new Date(now);
      weekAgo.setDate(weekAgo.getDate() - 6);
      setPeriodFrom(toYMD(weekAgo));
      setPeriodTo(today);
    } else if (preset === 'lastMonth') {
      // The full previous calendar month (1st to last day) — 2026-11-03,
      // per explicit request — distinct from 'month' below, which is
      // "this month so far" (1st of the current month through today).
      const firstOfLastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
      const lastOfLastMonth = new Date(now.getFullYear(), now.getMonth(), 0);
      setPeriodFrom(toYMD(firstOfLastMonth));
      setPeriodTo(toYMD(lastOfLastMonth));
    } else {
      const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
      setPeriodFrom(toYMD(firstOfMonth));
      setPeriodTo(today);
    }
  }

  // Which preset button (if any) the current periodFrom/periodTo actually
  // match (2026-11-05, explicit user request: the default "month" range
  // needs to visibly read as selected, not just be some dates sitting in
  // the two inputs with no indication of what they mean). Derived from the
  // live period values, using the exact same date math as setPreset itself,
  // rather than a separate "which button did I last click" flag — a second
  // piece of state would drift out of sync the moment someone edits the
  // date inputs directly instead of clicking a preset, and silently keep
  // highlighting a button that no longer matches what's actually filtered.
  const activePreset = useMemo(() => {
    const now = new Date();
    const weekFrom = (() => {
      const d = new Date(now);
      d.setDate(d.getDate() - 6);
      return toYMD(d);
    })();
    const monthFrom = toYMD(new Date(now.getFullYear(), now.getMonth(), 1));
    const lastMonthFrom = toYMD(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    const lastMonthTo = toYMD(new Date(now.getFullYear(), now.getMonth(), 0));
    if (periodFrom === weekFrom && periodTo === today) return 'week';
    if (periodFrom === monthFrom && periodTo === today) return 'month';
    if (periodFrom === lastMonthFrom && periodTo === lastMonthTo) return 'lastMonth';
    return null;
  }, [periodFrom, periodTo, today]);

  const { openRows, openPrimaryRows, openPendingRows, historyRows } = useMemo(() => {
    const query = searchText.trim().toLowerCase();

    // Table number is deliberately left out of the free-text search
    // entirely, on both tabs (2026-10-25, per explicit correction) — the
    // dedicated tableFilter dropdown below is the one way to find a table,
    // on both "פתוחים כעת" and "היסטוריה", so the two controls never
    // overlap/conflict.
    const matchesCommonFilters = (row: AccountRow) => {
      if (row.isBar !== (locationTab === 'bar')) return false;
      // Guarded on locationTab === 'tables' (2026-11-05, explicit user
      // request — the table filter isn't relevant on the bar tab at all,
      // there's only ever the one shared bar "table"): without this guard,
      // a stale tableFilter value left over from the "שולחנות" tab (e.g.
      // "T1") would silently hide every bar row the moment locationTab
      // switches to 'bar', since no bar row's tableNumber ever matches a
      // real table's number. Guarding here (not just hiding the control,
      // and not resetting tableFilter on tab switch) means this can't
      // happen regardless of how locationTab changes.
      if (locationTab === 'tables' && tableFilter !== '' && row.tableNumber !== tableFilter) return false;
      if (query) {
        const matchesAccountId = row.sessionAccountNumber.toLowerCase().includes(query);
        // Personal account numbers live per diner (session_participants.sub_account_number
        // / the bar's own pickup-ticket number), not on the session row itself.
        const matchesPersonalAccount = row.participants.some((p) => p.displayNumber.toLowerCase().includes(query));
        if (!matchesAccountId && !matchesPersonalAccount) return false;
      }
      return true;
    };

    // isAccountSettled, not a bare paymentStatus check (2026-11-04, fixed) —
    // a bar account that's 'closed' purely because hours ended, but still
    // has a real balance outstanding, isn't done yet and belongs here, not
    // in history (see isAccountSettled's own comment).
    const open = rows.filter((r) => !isAccountSettled(r) && matchesCommonFilters(r));

    // Split for the bar only (2026-11-05, explicit user request): the one
    // 'open' row (today's single active general account, if hours are
    // currently active) renders in its own primary block; everything else
    // still open (every 'closed'-but-unsettled past day — see
    // AccountRow.paymentStatus) renders in a second "pending, for the
    // restaurant to review" block below it. For tables this split is a
    // no-op (a table row is never isBar, so openPrimaryRows is always empty
    // and openPendingRows is just `open` itself) — AccountsScreen only
    // reads these two for locationTab === 'bar'.
    const openPrimaryRows = open.filter((r) => r.isBar && r.paymentStatus === 'open');
    const openPendingRows = open.filter((r) => !(r.isBar && r.paymentStatus === 'open'));

    // History is dated by OPENING time for the bar, closing time for a
    // table (2026-11-04, explicit user request) — a bar's general account
    // can close well past midnight (e.g. hours 19:00–01:00), and its
    // "trading day" is the day it opened, not the calendar day its closing
    // timestamp happens to fall on. A table falls back to openedAt too
    // (2026-11-09, real bug found live) — not just a defensive `?? `: a
    // table can now be genuinely isAccountSettled (every real participant
    // paid, via confirm-card-payment/confirm-cash-payment) while
    // table_sessions.status is still 'open' and closedAt is still null —
    // those two functions deliberately never force-close the session (see
    // their own comments), so "paid" no longer implies "closed" the way it
    // always did before. The old `r.closedAt!` non-null assertion plus a
    // hard `!r.closedAt` filter gate below meant a row in exactly this
    // state matched neither tab: isAccountSettled() dropped it from "open",
    // and the missing closedAt dropped it from "history" too — it simply
    // vanished.
    const historyDate = (r: AccountRow) => (r.isBar ? r.openedAt : (r.closedAt ?? r.openedAt));
    const rangeStart = startOfDay(periodFrom).getTime();
    const rangeEnd = endOfDay(periodTo).getTime();
    const history = rows
      .filter((r) => {
        if (!isAccountSettled(r) || !matchesCommonFilters(r)) return false;
        if (paymentMethodFilter === 'credit' && r.totalCredit <= 0) return false;
        if (paymentMethodFilter === 'cash' && r.totalCash <= 0) return false;
        const dateTime = new Date(historyDate(r)).getTime();
        return dateTime >= rangeStart && dateTime <= rangeEnd;
      })
      .sort((a, b) => new Date(historyDate(b)).getTime() - new Date(historyDate(a)).getTime());

    return { openRows: open, openPrimaryRows, openPendingRows, historyRows: history };
  }, [rows, periodFrom, periodTo, searchText, tableFilter, paymentMethodFilter, locationTab]);

  const periodLabel = periodFrom === periodTo ? formatYMDDisplay(periodFrom) : `${formatYMDDisplay(periodFrom)}–${formatYMDDisplay(periodTo)}`;

  function renderRowGroup(row: AccountRow, isHistory = false) {
    const expanded = expandedSessionId === row.sessionId;
    return (
      <AccountRowGroup
        key={row.sessionId}
        row={row}
        expanded={expanded}
        onToggle={() => setExpandedSessionId(expanded ? null : row.sessionId)}
        myRole={myRole}
        onRequestCancellation={(itemId, reason) => void requestCancellation(itemId, reason)}
        onDecideCancellation={(requestId, decision) => void decideCancellation(requestId, decision)}
        isHistory={isHistory}
      />
    );
  }

  return (
    <div className="card p-6">
      <h1 className="mb-1 text-2xl font-bold tracking-tight text-ink">{t('accountsTitle')}</h1>
      <p className="mb-4 text-sm text-muted-foreground">{t('accountsSubtitle')}</p>

      {loading ? (
        <p className="text-sm text-muted-foreground">{t('loading')}</p>
      ) : rows.length === 0 ? (
        <div className="rounded bg-surface-2 px-4 py-8 text-center">
          <p className="text-sm text-muted-foreground">{t('accountsNoSessionsYet')}</p>
        </div>
      ) : (
        <>
          {/* Location sub-tabs (2026-11-01, per explicit request) — pill
              buttons, same style as ServiceScreen's own "קריאות
              שירות"/"אי-התאמות" split, deliberately distinct from the
              underline-style open/history tab bar right below so the two
              independent axes (location, then open/history within it)
              read as two separate tiers, not one flat row of four tabs. */}
          <div className="mb-4 flex gap-2">
            <button
              type="button"
              onClick={() => setLocationTab('tables')}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                locationTab === 'tables' ? 'border-accent bg-accent text-white' : 'border-border bg-white text-ink hover:bg-surface-2'
              }`}
            >
              {t('accountsLocationTablesTab')}
            </button>
            <button
              type="button"
              onClick={() => setLocationTab('bar')}
              className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
                locationTab === 'bar' ? 'border-accent bg-accent text-white' : 'border-border bg-white text-ink hover:bg-surface-2'
              }`}
            >
              {t('accountsLocationBarTab')}
            </button>
          </div>

          <div className="mb-4 flex gap-1 border-b border-border">
            {/* Hover/selection treatment matches DashboardShell's own main
                tab bar exactly (2026-10-25, per explicit request). */}
            <button
              type="button"
              onClick={() => setMainTab('open')}
              className={`rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                mainTab === 'open' ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-transparent text-muted-foreground hover:bg-surface-2 hover:text-ink'
              }`}
            >
              {/* Reverted to the shared "פתוחים כעת" label for both
                  locations (2026-11-05, explicit user request — a same-day
                  bar-only rename tried and then undone). The bar's own
                  "today's active account" distinction is now made inside
                  this tab instead, via the primary/pending block split
                  below. */}
              {t('accountsSectionOpenNow')} ({openRows.length})
            </button>
            <button
              type="button"
              onClick={() => setMainTab('history')}
              className={`rounded-t-md border-b-2 px-3 py-2 text-sm font-medium transition-colors ${
                mainTab === 'history' ? 'border-accent bg-accent-soft font-semibold text-accent' : 'border-transparent text-muted-foreground hover:bg-surface-2 hover:text-ink'
              }`}
            >
              {t('accountsSectionHistory')} ({historyRows.length})
            </button>
          </div>

          <div className="mb-4 flex flex-col gap-3">
            {/* Date-range row (history only) kept separate from the
                search+filter row below it (2026-11-03, aesthetic request) —
                previously both lived in one flex-wrap container, so which
                row the search box landed on depended on viewport width
                instead of being a deliberate choice; now it's always on its
                own row, directly before "סינון לפי:", regardless of width. */}
            {mainTab === 'history' && (
              <div className="flex flex-wrap items-end gap-3">
                <div className="flex gap-1">
                  {/* "היום" dropped (2026-11-05, explicit user request) —
                      "month" (below) is now the default on opening the
                      history tab, so these three presets are the only ones
                      offered. The matching preset is visibly marked as
                      selected (2026-11-05, explicit user request) — same
                      selected/unselected pill treatment as the location
                      tabs above (border-accent bg-accent text-white vs.
                      border-border bg-white text-ink), so "month" reads as
                      clearly chosen the moment the tab opens, not just two
                      quietly-filled date inputs. */}
                  <button
                    type="button"
                    onClick={() => setPreset('week')}
                    className={`rounded border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activePreset === 'week' ? 'border-accent bg-accent text-white' : 'border-border text-ink hover:bg-surface-2'
                    }`}
                  >
                    {t('accountsPeriodWeek')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreset('month')}
                    className={`rounded border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activePreset === 'month' ? 'border-accent bg-accent text-white' : 'border-border text-ink hover:bg-surface-2'
                    }`}
                  >
                    {t('accountsPeriodMonth')}
                  </button>
                  <button
                    type="button"
                    onClick={() => setPreset('lastMonth')}
                    className={`rounded border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      activePreset === 'lastMonth' ? 'border-accent bg-accent text-white' : 'border-border text-ink hover:bg-surface-2'
                    }`}
                  >
                    {t('accountsPeriodLastMonth')}
                  </button>
                </div>
                <label className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                  {t('accountsPeriodFromLabel')}
                  <input type="date" value={periodFrom} max={periodTo} onChange={(e) => setPeriodFrom(e.target.value)} className="rounded border border-border px-2 py-1 text-sm text-ink" />
                </label>
                <label className="flex flex-col gap-0.5 text-xs text-muted-foreground">
                  {t('accountsPeriodToLabel')}
                  <input type="date" value={periodTo} min={periodFrom} onChange={(e) => setPeriodTo(e.target.value)} className="rounded border border-border px-2 py-1 text-sm text-ink" />
                </label>
              </div>
            )}
            <div className="flex flex-wrap items-end gap-3">
            <div className="flex items-center gap-2">
              <span className="whitespace-nowrap text-sm font-bold text-ink">{t('accountsFilterSearchLabel')}</span>
              <div className="relative w-80">
                <SearchIcon className="pointer-events-none absolute end-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <input
                  type="text"
                  value={searchText}
                  onChange={(e) => setSearchText(e.target.value)}
                  placeholder={t('accountsFilterSearchPlaceholderOpen')}
                  className="w-full rounded border border-border py-1.5 ps-2 pe-8 text-sm text-ink"
                />
              </div>
            </div>
            {/* "סינון לפי:" governs the whole filter-field group (שולחן +
                on history, אמצעי תשלום too), the same way "חיפוש לפי:"
                governs its one search field (2026-10-25 follow-up).
                On history, the group is a 2-row CSS grid — captions in row
                1, controls (including the "סינון לפי:" label itself) in row
                2 — instead of nested flex, specifically so the label is
                centered against the CONTROLS row's own height only, not the
                full caption+select block or its bottom edge. Flexbox
                items-center/items-end here always centers/flushes against
                the whole sibling block (caption+select together), which
                pulls the single-line label up toward the captions or down
                to the very bottom — neither matches how "חיפוש לפי:" centers
                against its own plain, single-line field. Grid's per-row
                sizing fixes that: row 2's height is set by the selects, and
                the label (which has no row-1 content) centers inside that
                same row-2 height, landing on the selects' own vertical
                center exactly like "חיפוש לפי:" does for its input. */}
            {/* Table filter dropped entirely on the bar tab (2026-11-05,
                explicit user request) — there's no per-table concept to
                filter by there, just the one shared bar "table". History
                keeps its payment-method filter (still relevant to the
                bar), now alone in a 2-column grid instead of 3; "פתוחים
                כעת" had nothing else in this block to begin with, so for
                bar it renders nothing here at all rather than an empty
                "סינון לפי:" with no actual filter under it. */}
            {mainTab === 'history' ? (
              locationTab === 'bar' ? (
                <div className="grid grid-cols-[auto_auto] items-center gap-x-3 gap-y-0.5">
                  <div aria-hidden="true" />
                  <span className="text-xs text-muted-foreground">{t('accountsFilterPaymentMethodLabel')}</span>

                  <span className="whitespace-nowrap text-sm font-bold text-ink">{t('accountsFilterGenericLabel')}</span>
                  <select
                    value={paymentMethodFilter}
                    onChange={(e) => setPaymentMethodFilter(e.target.value as 'all' | 'credit' | 'cash')}
                    className="w-40 rounded border border-border py-1.5 ps-2 pe-6 text-sm text-ink"
                  >
                    <option value="all">{t('accountsFilterPaymentMethodAll')}</option>
                    <option value="credit">{t('accountsPaymentMethodCreditCard')}</option>
                    <option value="cash">{t('accountsPaymentMethodCash')}</option>
                  </select>
                </div>
              ) : (
                <div className="grid grid-cols-[auto_auto_auto] items-center gap-x-3 gap-y-0.5">
                  <div aria-hidden="true" />
                  <span className="text-xs text-muted-foreground">{t('accountsFilterTableLabel')}</span>
                  <span className="text-xs text-muted-foreground">{t('accountsFilterPaymentMethodLabel')}</span>

                  <span className="whitespace-nowrap text-sm font-bold text-ink">{t('accountsFilterGenericLabel')}</span>
                  <select value={tableFilter} onChange={(e) => setTableFilter(e.target.value)} className="w-40 rounded border border-border py-1.5 ps-2 pe-6 text-sm text-ink">
                    <option value="">{t('accountsFilterTableAll')}</option>
                    {tables.map((table) => (
                      <option key={table.id} value={table.table_number}>
                        {table.table_number}
                      </option>
                    ))}
                  </select>
                  <select
                    value={paymentMethodFilter}
                    onChange={(e) => setPaymentMethodFilter(e.target.value as 'all' | 'credit' | 'cash')}
                    className="w-40 rounded border border-border py-1.5 ps-2 pe-6 text-sm text-ink"
                  >
                    <option value="all">{t('accountsFilterPaymentMethodAll')}</option>
                    <option value="credit">{t('accountsPaymentMethodCreditCard')}</option>
                    <option value="cash">{t('accountsPaymentMethodCash')}</option>
                  </select>
                </div>
              )
            ) : (
              locationTab === 'tables' && (
                <div className="flex items-center gap-2">
                  <span className="whitespace-nowrap text-sm font-bold text-ink">{t('accountsFilterGenericLabel')}</span>
                  <select value={tableFilter} onChange={(e) => setTableFilter(e.target.value)} className="w-40 rounded border border-border py-1.5 ps-2 pe-6 text-sm text-ink">
                    <option value="">{t('accountsFilterTableAll')}</option>
                    {tables.map((table) => (
                      <option key={table.id} value={table.table_number}>
                        {table.table_number}
                      </option>
                    ))}
                  </select>
                </div>
              )
            )}
            </div>
          </div>

          <div className="overflow-x-auto rounded border border-border bg-surface">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border bg-[#002D86]">
                  <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnAccountId')}</th>
                  {/* History-tab only — matches AccountSummaryRows's own
                      conditional cell (see its comment there). Positioned
                      right after the account id (2026-11-05, explicit user
                      request — was after the table column). */}
                  {mainTab === 'history' && <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnAccountDate')}</th>}
                  <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnTable')}</th>
                  <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnItems')}</th>
                  <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnQuantity')}</th>
                  <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnUnitPrice')}</th>
                  <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnLineTotal')}</th>
                  <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnSessionStatus')}</th>
                  <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnCredit')}</th>
                  <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnCash')}</th>
                  <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnSummary')}</th>
                  <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('accountsColumnTip')}</th>
                  <th className="px-2 py-2"></th>
                </tr>
              </thead>
              <tbody>
                {mainTab === 'open' ? (
                  openRows.length === 0 ? (
                    <tr>
                      <td colSpan={MASTER_COL_COUNT} className="px-3 py-6 text-center text-sm text-muted-foreground">
                        {t('accountsNoOpenAccounts')}
                      </td>
                    </tr>
                  ) : locationTab === 'bar' ? (
                    // Two blocks (2026-11-05, explicit user request): the
                    // single current general account for today, in its own
                    // primary block up top, then every other still-open
                    // (closed-but-unsettled) account below it for the
                    // restaurant to review — see openPrimaryRows/
                    // openPendingRows's own comment. Either block is
                    // omitted entirely when empty, not shown with a
                    // "nothing here" placeholder — openRows.length === 0
                    // above already covers the true empty state.
                    <>
                      {openPrimaryRows.length > 0 && (
                        <>
                          <tr>
                            <td colSpan={MASTER_COL_COUNT} className="bg-accent-soft px-3 py-1.5 text-xs font-bold text-accent">
                              {t('accountsSectionActiveToday')}
                            </td>
                          </tr>
                          {openPrimaryRows.map((row) => renderRowGroup(row))}
                        </>
                      )}
                      {openPendingRows.length > 0 && (
                        <>
                          <tr>
                            <td colSpan={MASTER_COL_COUNT} className="bg-surface-2 px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                              {t('accountsBarPendingSectionLabel')}
                            </td>
                          </tr>
                          {openPendingRows.map((row) => renderRowGroup(row))}
                        </>
                      )}
                    </>
                  ) : (
                    openRows.map((row) => renderRowGroup(row))
                  )
                ) : (
                  <>
                    <tr>
                      {/* +1 (2026-11-05): the history-only date/hours column
                          AccountSummaryRows adds — see its own comment. */}
                      <td colSpan={MASTER_COL_COUNT + 1} className="bg-surface-2 px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                        {periodLabel}
                      </td>
                    </tr>
                    {historyRows.length === 0 ? (
                      <tr>
                        <td colSpan={MASTER_COL_COUNT + 1} className="px-3 py-6 text-center text-sm text-muted-foreground">
                          {t('accountsNoHistoryInPeriod')}
                        </td>
                      </tr>
                    ) : (
                      historyRows.map((row) => renderRowGroup(row, true))
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
