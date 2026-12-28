import { Fragment, useEffect, useMemo, useState } from 'react';
import type { KitchenWaiterCall, WaiterCallStatus } from '../lib/useWaiterCalls';
import { SearchIcon, ChevronDownIcon, TeamTabIcon, CheckIcon } from '../components/Icons';
import { CashVerificationModal } from '../components/CashVerificationModal';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { useI18n } from '../lib/i18n';
import type { TranslationKey } from '../lib/translations';
import { formatPrice } from '../lib/formatPrice';
import { useAccordionScrollIntoView, ACCORDION_TRANSITION_MS } from '../lib/useAccordionScrollIntoView';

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
  // Table-wide cash-tip sweep (2026-12-20) — see CashVerificationModal.tsx's
  // own onConfirmCashTipSweep prop comment. Threaded straight through to
  // that modal, same as onConfirmCashPayment above.
  onConfirmCashTipSweep: (id: string, declarationId: string, coinsAmount: number, billsAmount: number) => Promise<{ success: true } | { success: false; code: string }>;
  // Per-account identity-verification reuse (2026-12-24, explicit user
  // request) — see CashVerificationModal.tsx's own onCheckAccountVerification
  // prop comment. Threaded straight through, same as the two confirm props
  // above.
  onCheckAccountVerification: (id: string, restaurantId: string) => Promise<{ alreadyVerified: boolean; declarationId?: string; staffFullName?: string }>;
  // Cancel for an open cash declaration only (2026-12-23, explicit user
  // request — see cancel-waiter-call Edge Function's own comment). Throws
  // on failure, same convention as onResolve above.
  onCancelCall: (id: string) => Promise<void>;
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
  if (status === 'resolved') return 'serviceCallStatusResolved';
  if (status === 'cancelled') return 'serviceCallStatusCancelled';
  return 'serviceCallStatusOpen';
}

function statusPillClasses(status: WaiterCallStatus): string {
  if (status === 'resolved') return 'bg-success-soft text-success';
  if (status === 'cancelled') return 'bg-surface-2 text-muted-foreground';
  return 'bg-danger-soft text-danger';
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
  onCancel,
}: {
  call: KitchenWaiterCall;
  onResolve: (id: string) => void;
  onOpenCashVerification: (call: KitchenWaiterCall) => void;
  // Only ever passed for the open cash-declarations table (2026-12-23,
  // explicit user request) — undefined everywhere else, so the button
  // below simply doesn't render for regular calls or for any history table.
  onCancel?: (call: KitchenWaiterCall) => void;
}) {
  const { t } = useI18n();
  const isCashPayment = call.callType === 'cash_payment';
  // Table-wide cash-tip sweep (2026-12-20) — a system-generated call,
  // never filed by a diner (see useWaiterCalls.ts's own comment on
  // KitchenWaiterCall.callType). Routes to the same verification-modal
  // button and shows the same amount columns as a real cash_payment call
  // — CashVerificationModal.tsx itself branches on the call type for its
  // own single-vs-split amount breakdown.
  const isCashTipSweep = call.callType === 'cash_tip_sweep';
  const isCashRelated = isCashPayment || isCashTipSweep;
  // generalAmount stays null (shown as the "not applicable" dash) for a
  // sweep call — there's no real bill component to it — so the total is
  // computed off tipAmount alone rather than requiring both to be non-null.
  const totalAmount = isCashRelated && call.tipAmount !== null ? (call.generalAmount ?? 0) + call.tipAmount : null;
  return (
    <tr className={`border-b border-border last:border-b-0 ${call.status !== 'open' ? 'opacity-60' : ''}`}>
      {/* Account-number column (2026-12-23, explicit user request) — added
          alongside the table/topic columns, not instead of them: a table can
          carry several unrelated billing accounts/visits, so the account
          number is the only thing that actually tells two same-table records
          apart. */}
      <td className="px-3 py-2 text-sm font-bold text-ink">#{call.accountNumber}</td>
      <td className="px-3 py-2 text-sm font-bold text-ink">{call.tableNumber}</td>
      <td className="min-w-0 px-3 py-2 text-center">
        {isCashPayment && (
          <span className="inline-block rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-bold text-warning">{t('serviceCallTypeCashPayment')}</span>
        )}
        {isCashTipSweep && (
          <span className="inline-block rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-bold text-warning">{t('serviceCallTypeCashTipSweep')}</span>
        )}
      </td>
      <td className="min-w-0 px-3 py-2">{call.reason && <span className="text-xs text-muted-foreground">{call.reason}</span>}</td>
      <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{formatElapsed(call.createdAt, t)}</td>
      <td className="px-3 py-2 text-sm">
        <AmountCell amount={isCashRelated ? call.generalAmount : null} />
      </td>
      <td className="px-3 py-2 text-sm">
        <AmountCell amount={isCashRelated ? call.tipAmount : null} />
      </td>
      <td className="px-3 py-2 text-sm font-semibold">
        <AmountCell amount={totalAmount} />
      </td>
      <td className="px-3 py-2">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusPillClasses(call.status)}`}>{t(statusLabelKey(call.status))}</span>
      </td>
      <td className="px-3 py-2">
        {call.status === 'open' && (
          <div className="flex flex-wrap items-center gap-1.5">
            {isCashRelated ? (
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
            )}
            {onCancel && (
              <button
                type="button"
                onClick={() => onCancel(call)}
                className="shrink-0 rounded border border-danger px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft"
              >
                {t('serviceCallCancelAction')}
              </button>
            )}
          </div>
        )}
      </td>
    </tr>
  );
}

function CallsTable({
  calls,
  onResolve,
  onOpenCashVerification,
  onCancel,
}: {
  calls: KitchenWaiterCall[];
  onResolve: (id: string) => void;
  onOpenCashVerification: (call: KitchenWaiterCall) => void;
  onCancel?: (call: KitchenWaiterCall) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="overflow-x-auto rounded border border-border bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-[#002D86]">
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnAccountNumber')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnTable')}</th>
            <th className="px-3 py-2 text-center text-sm font-bold text-white">{t('serviceColumnTopic')}</th>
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
            <CallRow key={call.id} call={call} onResolve={onResolve} onOpenCashVerification={onOpenCashVerification} onCancel={onCancel} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Merges duplicate same-account cash_tip_sweep records into one displayed
// row with a SUMMED tip amount (2026-12-23, explicit user request — a
// per-table accordion wrapper was tried first and rejected as redundant:
// "ניתן לראות ששתי הרשומות הן זהות לחלוטין ואפשר לקבץ אותן לרשומה אחת
// שסוכם את הסכום... ל-12 במקום 6/6", with the account/table/topic columns
// kept as plain columns instead of a wrapper). Only ever merges within the
// same accountNumber+status — never across two different accounts/visits,
// and never a cash_payment call (that flow stays exactly one record per
// diner, per the earlier, separate user decision). Root cause of the
// duplicate itself: createCashTipSweepCallIfNeeded fires once per session-
// close event, and the since-fixed premature-session-close bug let that
// happen twice for the same session before its own fix landed — going
// forward a session only ever closes once, so new duplicates should be
// rare, but merging is the right DISPLAY behavior regardless, since the
// feature's whole point is one consolidated collection per account. The
// oldest call in a group is kept as the representative (its id drives the
// action, its createdAt drives "open since") — confirm-cash-tip-sweep/
// index.ts was widened to resolve every open sibling on the same session
// together, so acting on the representative alone still resolves the
// whole group correctly.
function mergeCashTipSweepDuplicates(calls: KitchenWaiterCall[]): KitchenWaiterCall[] {
  const merged: KitchenWaiterCall[] = [];
  const sweepGroups = new Map<string, KitchenWaiterCall[]>();
  for (const call of calls) {
    if (call.callType !== 'cash_tip_sweep') {
      merged.push(call);
      continue;
    }
    const key = `${call.accountNumber}:${call.status}`;
    const group = sweepGroups.get(key);
    if (group) group.push(call);
    else sweepGroups.set(key, [call]);
  }
  for (const group of sweepGroups.values()) {
    const [first, ...rest] = group;
    if (!first) continue;
    if (rest.length === 0) {
      merged.push(first);
      continue;
    }
    const sorted = [...group].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
    const [primary] = sorted;
    if (!primary) continue;
    // Shows "—" (null) rather than a partial sum while any sibling's own
    // amount is still mid-flight from get-waiter-call-amounts, instead of
    // flashing a too-small total for a moment.
    const combinedTip = sorted.some((c) => c.tipAmount === null) ? null : sorted.reduce((sum, c) => sum + (c.tipAmount ?? 0), 0);
    // Union, not a plain sum (2026-12-24) — the duplicate sweep calls this
    // merge exists for are two CALLS for the same underlying event (a stale
    // one from the now-fixed bug, plus the real one), so their payment-id
    // arrays can overlap; summing their lengths would double-count the same
    // diner. A Set keeps the diner-count column correct even in that case.
    const unionPaymentIds = new Set<string>();
    for (const c of sorted) for (const id of c.cashTipSweepPaymentIds ?? []) unionPaymentIds.add(id);
    merged.push({ ...primary, tipAmount: combinedTip, cashTipSweepPaymentIds: Array.from(unionPaymentIds) });
  }
  return merged.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

// Real diner count behind one call (2026-12-24, explicit user request — the
// account-hierarchy parent row's new "paid/total" diners column). A
// cash_tip_sweep call bundles however many diners' card-paid cash tips it
// covers, one payments.id per diner, into cashTipSweepPaymentIds.
//
// A cash_payment call used to be hardcoded to exactly 1 ("DB constraint:
// cash_payment_participant_id is never null for this type") — true of who
// FILED it, wrong the moment account_split_mode is 'full': real bug, live
// report (2026-12-28, account #106674, "Dor paying in full for Uri") — one
// such call settles the whole billed-to group, not just the filer, so the
// parent row read "1 diner cleared" for a payment that actually cleared 2.
// cashPaymentDinerCount (get-waiter-call-amounts/index.ts's own comment)
// now carries the real figure; ?? 1 is only a fallback for the brief
// window before that fetch resolves.
function dinerCountForCall(call: KitchenWaiterCall): number {
  if (call.callType === 'cash_tip_sweep') return call.cashTipSweepPaymentIds?.length ?? 0;
  if (call.callType === 'cash_payment') return call.cashPaymentDinerCount ?? 1;
  return 0;
}

function formatDateOnly(iso: string): string {
  return new Date(iso).toLocaleDateString('he-IL');
}

// Account-level hierarchy for the cash declarations tab (2026-12-23,
// explicit user request: "שמבנה ההיררכתי של הצהרת המזומנים יהיה דומה למבנה
// ההיררכתי של חשבונות" — the parent/child row pattern AccountsScreen.tsx's
// own AccountSummaryRows/AccountRowGroup already established, reused here
// rather than invented fresh). One parent row per account, summing every
// child record's own general/tip amount across BOTH topics; expanding it
// reveals the real per-record rows grouped by topic (cash_tip_sweep vs.
// cash_payment — see CashAccountDetailPanel below). Built on top of
// mergeCashTipSweepDuplicates's own output, so a same-account sweep-
// duplicate is still collapsed into one record before grouping here.
interface CashAccountGroup {
  accountNumber: string;
  tableNumber: string;
  openedAt: string | null;
  totalGeneralAmount: number;
  totalTipAmount: number;
  // "X/Y diners paid" (2026-12-24, explicit user request — "כמות הסועדים
  // ששילמו מתוך הכלל", summed across both topics).
  // totalDinerCount (2026-12-28, real follow-up, explicit user request —
  // "הצד הימני... אמור להאזין... לכמות החברים בשולחן"): used to be a SUM of
  // dinerCountForCall across this account's own cash-declaration history —
  // coincidentally right only when every diner at the table pays through
  // the SAME cash declaration(s); wrong the moment someone pays by card, or
  // never pays at all. A first attempt set this from a currently-ACTIVE
  // (left_at IS NULL) participant count — WRONG, caught by the user's own
  // follow-up question: paying itself sets left_at (see sessionDinerCount's
  // own comment on KitchenWaiterCall), so the denominator shrank to match
  // the numerator exactly when people pay. Now set directly from a call's
  // own sessionDinerCount (every participant who was ever part of this
  // account's session, regardless of paid/left status), taken once per
  // group rather than accumulated — every call in the same account group
  // shares the same session, so any one of them carries the same real
  // count.
  totalDinerCount: number;
  totalPaidDinerCount: number;
  sweepCalls: KitchenWaiterCall[];
  paymentCalls: KitchenWaiterCall[];
}

// `calls` arrives already sorted newest-first (mergeCashTipSweepDuplicates's
// own final sort), so the first call seen for a given account is always its
// most recent one — a plain Map preserves correct recency order across
// groups with no extra sort needed here.
function groupCashCallsByAccount(calls: KitchenWaiterCall[]): CashAccountGroup[] {
  const groups = new Map<string, CashAccountGroup>();
  // Real bug, live report (2026-12-28, account #106674, "ההיסטוריה ביצעה
  // סכימה במקום להציג את התשלום העדכני האחרון"): confirm-cash-payment's
  // own ALREADY_PAID guard already stops a diner being charged twice for
  // real — filing a new cash_payment request after the account is already
  // settled just auto-resolves that stale duplicate with no new payment.
  // But get-waiter-call-amounts' resolved branch has no way to tell which
  // specific payment resolved THIS specific call, so it looks up "any
  // paid cash share for this participant" — every stale duplicate reports
  // back the exact same one real payment's amounts. 6 such duplicates
  // (same 128/8/120₪ each) summed below into a phantom 768/48/720₪ and
  // "12/12" diners. Fix: track which real payment_id this account has
  // already counted, and only count a resolved cash_payment call's
  // amounts/diners once per distinct payment — a second, third... resolved
  // call pointing at the SAME payment still shows up in the history list
  // below (it genuinely happened, as a declaration), just doesn't add to
  // the account's real totals again.
  const countedPaymentIds = new Map<string, Set<string>>();
  for (const call of calls) {
    let group = groups.get(call.accountNumber);
    if (!group) {
      group = {
        accountNumber: call.accountNumber,
        tableNumber: call.tableNumber,
        openedAt: call.sessionOpenedAt,
        totalGeneralAmount: 0,
        totalTipAmount: 0,
        totalDinerCount: 0,
        totalPaidDinerCount: 0,
        sweepCalls: [],
        paymentCalls: [],
      };
      groups.set(call.accountNumber, group);
    }
    // Real bug, live report (2026-12-28, account #106674): this used to add
    // every call's amount unconditionally, including cancelled ones — so a
    // diner who cancelled a cash-payment attempt and retried (changing the
    // tip, or splitting with a friend) a few times got EVERY abandoned
    // attempt's amount summed into the parent row, instead of only the
    // actual current charge. A cancelled call was never a second real
    // charge, just a voided attempt at the same one — at most one
    // open/resolved call exists per diner/topic at a time (a new call
    // while one is still open returns CASH_PAYMENT_ALREADY_PENDING instead
    // of creating a second), so excluding cancelled calls here (same guard
    // already used below for the diner counts) naturally leaves only the
    // single real, current amount, never a sum of retries.
    if (call.sessionDinerCount !== null) group.totalDinerCount = call.sessionDinerCount;
    if (call.status !== 'cancelled') {
      const paymentId = call.cashPaymentPaymentId;
      let seenPaymentIds = countedPaymentIds.get(call.accountNumber);
      const alreadyCounted = paymentId !== null && (seenPaymentIds?.has(paymentId) ?? false);
      if (!alreadyCounted) {
        group.totalGeneralAmount += call.generalAmount ?? 0;
        group.totalTipAmount += call.tipAmount ?? 0;
        const diners = dinerCountForCall(call);
        if (call.status === 'resolved') group.totalPaidDinerCount += diners;
      }
      if (paymentId !== null) {
        if (!seenPaymentIds) {
          seenPaymentIds = new Set();
          countedPaymentIds.set(call.accountNumber, seenPaymentIds);
        }
        seenPaymentIds.add(paymentId);
      }
    }
    if (call.callType === 'cash_tip_sweep') group.sweepCalls.push(call);
    else group.paymentCalls.push(call);
  }
  return Array.from(groups.values());
}

// Parent-table status column (2026-12-24, explicit user request, item 5 —
// "לפי שני הנושאים: אם שניהם קיימים בחשבון — אחד מאומת/אחד לא←חלקית"),
// directly extending useAccounts.ts's own anyCashUnverified/
// anyCashTipUnverified convention ("at least one unverified ⇒ the whole
// thing reads unverified, never averaged") from a binary flag to three
// states at the per-topic level, then combining the two topics.
//
// 'cancelled' added 2026-12-27 (real bug, live report) — a topic whose
// every record was voided used to collapse into 'absent' (see the old
// comment this replaces), which made accountVerificationStatus fall
// through to its 'unverified' default: a cancelled-only account read as
// "לא מאומת" at the parent row, indistinguishable from a real pending
// problem, even though the child table's own per-record pill already said
// "בוטלה" correctly. 'absent' now means ONLY "no record of this topic at
// all"; "every record of this topic exists but was voided" is its own
// state, kept apart so it never falsely reads as something still needing
// staff attention.
type TopicVerificationState = 'absent' | 'verified' | 'unverified' | 'cancelled';

function topicVerificationState(calls: KitchenWaiterCall[]): TopicVerificationState {
  if (calls.length === 0) return 'absent';
  const relevant = calls.filter((call) => call.status !== 'cancelled');
  if (relevant.length === 0) return 'cancelled';
  return relevant.every((call) => call.status === 'resolved') ? 'verified' : 'unverified';
}

type AccountVerificationStatus = 'verified' | 'partial' | 'unverified' | 'cancelled';

// A cancelled topic is ignored when combined with a real verified/
// unverified one (same spirit as 'absent' — it contributes nothing
// needing attention): verified+cancelled still reads 'verified',
// unverified+cancelled still reads 'unverified' (the real problem must
// still surface). Only when NEITHER topic has a real verified/unverified
// record, but at least one was cancelled, does the whole account read
// 'cancelled'.
function accountVerificationStatus(group: CashAccountGroup): AccountVerificationStatus {
  const topicStates = [topicVerificationState(group.sweepCalls), topicVerificationState(group.paymentCalls)];
  const real = topicStates.filter((state): state is 'verified' | 'unverified' => state === 'verified' || state === 'unverified');
  if (real.length > 0) {
    if (real.every((state) => state === 'verified')) return 'verified';
    if (real.every((state) => state === 'unverified')) return 'unverified';
    return 'partial';
  }
  return topicStates.some((state) => state === 'cancelled') ? 'cancelled' : 'unverified';
}

function accountVerificationStatusLabelKey(status: AccountVerificationStatus): TranslationKey {
  if (status === 'verified') return 'serviceAccountStatusVerified';
  if (status === 'partial') return 'serviceAccountStatusPartial';
  if (status === 'cancelled') return 'serviceAccountStatusCancelled';
  return 'serviceAccountStatusUnverified';
}

function accountVerificationStatusPillClasses(status: AccountVerificationStatus): string {
  if (status === 'verified') return 'bg-success-soft text-success';
  if (status === 'partial') return 'bg-warning-soft text-warning';
  // Same neutral/gray treatment as a per-record cancelled pill
  // (statusPillClasses above) — deliberately not the danger-red used for
  // 'unverified', since a cancelled account isn't a pending problem.
  if (status === 'cancelled') return 'bg-surface-2 text-muted-foreground';
  return 'bg-danger-soft text-danger';
}

// Leaf/record row inside a CashAccountGroup's expanded detail panel — every
// record here is already known to be cash_payment/cash_tip_sweep (never
// 'general'), so unlike CallRow above this always routes to the
// verification modal, never a plain resolve. The account number/table/topic
// columns are already shown once, either at the parent row (CashAccountSummaryRow)
// or as this sub-table's own topic heading, so this only repeats the
// columns that actually vary record to record.
function CashRecordRow({
  call,
  topicLabel,
  onOpenCashVerification,
  onCancel,
}: {
  call: KitchenWaiterCall;
  // 2026-12-24, explicit user request — the topic (already shown once as
  // this sub-table's own heading) is now ALSO repeated as this row's own
  // first column, passed down from CashRecordsTable since every row in one
  // table instance shares the same topic.
  topicLabel: string;
  onOpenCashVerification: (call: KitchenWaiterCall) => void;
  // Only ever passed for the open section (2026-12-23) — mirrors CallRow's
  // own onCancel, which only ever applied to open cash declarations.
  onCancel?: (call: KitchenWaiterCall) => void;
}) {
  const { t } = useI18n();
  const totalAmount = call.tipAmount !== null ? (call.generalAmount ?? 0) + call.tipAmount : null;
  // Table-wide cash-tip sweep button dimming (2026-12-24, explicit user
  // request, item 4): while the physical table still has an open session,
  // tips can keep accumulating, so collecting now would be premature —
  // never applies to a real cash_payment call, which is always immediate.
  // In practice this guard is already unreachable today: a sweep call is
  // only ever created (confirm-card-payment/confirm-cash-payment) once
  // everyoneElseSettled has already closed the session — kept anyway as a
  // defensive, correctness-first guard rather than relying on that
  // invariant holding forever.
  const sweepAwaitingSessionClose = call.callType === 'cash_tip_sweep' && call.sessionStatus !== 'closed';
  // Dimming non-open rows only makes sense where it differentiates them
  // from a real open one still sitting in the same account/topic sub-
  // table (the open-accounts section, where onCancel is passed — same
  // onCancel-presence check already used above/below for the action
  // column). The history section's own call site never passes onCancel
  // because EVERY record there is already resolved/cancelled by
  // definition — dimming there greyed out every row with nothing left to
  // contrast against, just washing out otherwise-legible content
  // (including the red cancellation-reason text) for no visual payoff.
  const dimRow = !!onCancel && call.status !== 'open';
  return (
    <tr className={`border-b border-border last:border-b-0 ${dimRow ? 'opacity-60' : ''}`}>
      <td className="whitespace-nowrap px-3 py-2 text-sm font-bold text-ink">{topicLabel}</td>
      <td className="min-w-0 px-3 py-2">
        {call.reason && <div className="text-xs text-muted-foreground">{call.reason}</div>}
        {/* Cancellation reason (2026-12-27, real bug, live report) — the
            row's own status pill already said "בוטלה" correctly, but
            nothing anywhere showed WHY. cancellation_note is only ever set
            by cancel-cash-payment-request/index.ts (the diner's own typed
            reason, wrapped in a fixed explanatory prefix); cancel-waiter-
            call/index.ts's own staff-side cancel path never writes it, so
            this is simply absent for a staff-cancelled record. */}
        {call.status === 'cancelled' && call.cancellationNote && <div className="mt-1 text-xs text-danger">{call.cancellationNote}</div>}
      </td>
      <td className="whitespace-nowrap px-3 py-2 text-xs text-muted-foreground">{formatElapsed(call.createdAt, t)}</td>
      <td className="px-3 py-2 text-sm">
        <AmountCell amount={call.generalAmount} />
      </td>
      <td className="px-3 py-2 text-sm">
        <AmountCell amount={call.tipAmount} />
      </td>
      <td className="px-3 py-2 text-sm font-semibold">
        <AmountCell amount={totalAmount} />
      </td>
      <td className="px-3 py-2">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${statusPillClasses(call.status)}`}>{t(statusLabelKey(call.status))}</span>
      </td>
      {/* Resolver-name column (2026-12-24, explicit user request, item 1) —
          moved out of the status-pill cell into its own separate column;
          "פעולה" stays exactly as it was. Only ever set once a waiter has
          actually confirmed this declaration; see
          get-waiter-call-amounts/index.ts's own comment for why this can't
          just be a client-side embed on waiter_calls.resolved_by. */}
      <td className="whitespace-nowrap px-3 py-2 text-sm text-muted-foreground">
        {call.status === 'resolved' && call.resolvedByName ? call.resolvedByName : '—'}
      </td>
      {/* "פעולה" column itself (2026-12-25, explicit user request) — dropped
          entirely in the history section, which only ever reaches this row
          with onCancel left undefined (CashAccountsTable's own history call
          site never passes it): every history record is already resolved/
          cancelled, so this column was always empty dead space there. The
          open section's own call site DOES pass onCancel, so this still
          renders (with real confirm/cancel buttons) there, unchanged. */}
      {onCancel && (
        <td className="px-3 py-2">
          {call.status === 'open' && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => onOpenCashVerification(call)}
                disabled={sweepAwaitingSessionClose}
                title={sweepAwaitingSessionClose ? t('serviceCashTipSweepAwaitingSessionClose') : undefined}
                className={`shrink-0 rounded px-3 py-1.5 text-xs font-medium text-white ${
                  sweepAwaitingSessionClose ? 'cursor-not-allowed bg-warning opacity-40' : 'bg-warning hover:opacity-90'
                }`}
              >
                {t('serviceConfirmCashPaymentAction')}
              </button>
              <button
                type="button"
                onClick={() => onCancel(call)}
                className="shrink-0 rounded border border-danger px-2.5 py-1.5 text-xs font-medium text-danger hover:bg-danger-soft"
              >
                {t('serviceCallCancelAction')}
              </button>
            </div>
          )}
        </td>
      )}
    </tr>
  );
}

function CashRecordsTable({
  calls,
  topicLabel,
  onOpenCashVerification,
  onCancel,
}: {
  calls: KitchenWaiterCall[];
  topicLabel: string;
  onOpenCashVerification: (call: KitchenWaiterCall) => void;
  onCancel?: (call: KitchenWaiterCall) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="overflow-hidden rounded border border-border bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-[#002D86]">
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnTopic')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnDetails')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnElapsed')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnGeneralAmount')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnTipAmount')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnTotalAmount')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnStatus')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnVerifiedBy')}</th>
            {/* Dropped in the history section (2026-12-25, explicit user
                request) — see CashRecordRow's own comment on this same
                onCancel-presence check. */}
            {onCancel && <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnAction')}</th>}
          </tr>
        </thead>
        <tbody>
          {calls.map((call) => (
            <CashRecordRow key={call.id} call={call} topicLabel={topicLabel} onOpenCashVerification={onOpenCashVerification} onCancel={onCancel} />
          ))}
        </tbody>
      </table>
    </div>
  );
}

// Grouped by topic (2026-12-23, explicit user request: "לפני נושאים טיפ
// מזומן מצטבר או תשלום מזומן") — each topic gets its own labeled sub-table,
// omitted entirely when that account has no record of that topic, instead
// of one flat list with a per-row topic badge (that badge lived at the
// per-record level before this account-hierarchy existed; the topic is now
// implicit in which sub-table a record sits under).
function CashAccountDetailPanel({
  group,
  onOpenCashVerification,
  onCancel,
}: {
  group: CashAccountGroup;
  onOpenCashVerification: (call: KitchenWaiterCall) => void;
  onCancel?: (call: KitchenWaiterCall) => void;
}) {
  const { t } = useI18n();
  return (
    <div className="space-y-3 p-4">
      {group.sweepCalls.length > 0 && (
        <div>
          <h4 className="mb-2 text-xs font-bold text-ink">{t('serviceCallTypeCashTipSweep')}</h4>
          <CashRecordsTable
            calls={group.sweepCalls}
            topicLabel={t('serviceCallTypeCashTipSweep')}
            onOpenCashVerification={onOpenCashVerification}
            onCancel={onCancel}
          />
        </div>
      )}
      {group.paymentCalls.length > 0 && (
        <div>
          <h4 className="mb-2 text-xs font-bold text-ink">{t('serviceCallTypeCashPayment')}</h4>
          <CashRecordsTable
            calls={group.paymentCalls}
            topicLabel={t('serviceCallTypeCashPayment')}
            onOpenCashVerification={onOpenCashVerification}
            onCancel={onCancel}
          />
        </div>
      )}
    </div>
  );
}

const CASH_MASTER_COL_COUNT = 9;

// Parent-level row (2026-12-23, explicit user request) — shows the
// aggregated sum across every child record of this account, both topics
// combined, plus the account's date — not a per-record preview; the real
// records only ever appear once this row is expanded (CashAccountDetailPanel).
function CashAccountSummaryRow({ group, expanded, onToggle }: { group: CashAccountGroup; expanded: boolean; onToggle: () => void }) {
  const { t, dir } = useI18n();
  // Shared JS hover state (2026-12-23) — same reason as AccountSummaryRows's
  // own isHovered: this is a single plain <tr> here (no rowSpan to fight),
  // but kept consistent with that established convention for every
  // expandable summary row in this app, not a plain CSS hover:bg-surface-2.
  const [isHovered, setIsHovered] = useState(false);
  const totalAmount = group.totalGeneralAmount + group.totalTipAmount;
  const verificationStatus = accountVerificationStatus(group);
  return (
    <tr
      className={`cursor-pointer border-b border-border ${isHovered ? 'bg-[#F2F9FE]' : ''}`}
      onClick={onToggle}
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => setIsHovered(false)}
    >
      <td className="px-3 py-3 text-sm font-bold text-ink">#{group.accountNumber}</td>
      <td className="whitespace-nowrap px-3 py-3 text-sm text-ink">{group.openedAt ? formatDateOnly(group.openedAt) : '—'}</td>
      <td className="px-3 py-3 text-center text-sm font-bold text-ink">{group.tableNumber}</td>
      <td className="whitespace-nowrap px-3 py-3 text-sm text-ink">
        {/* People icon (2026-12-24, explicit user request, item 6; repositioned
            twice more, 2026-12-25, explicit user requests). First attempt
            pinned the icon to the cell's own logical "end" side via absolute
            positioning — landed on the visual LEFT, not the right: this
            app's RTL context makes logical "end" map to the physical left,
            the opposite of what that attempt assumed. Second attempt
            centered the icon+count TOGETHER as one flex group — correct
            side, but centers the PAIR's combined box, so the count itself
            sits off-center (shifted toward the count's own side of that
            pair). This version centers the count ALONE (an inline-block
            sized to its own content, centered by the outer flex) and
            overlays the icon with physical `left-full` positioning relative
            to that inline-block — plain physical left/right, deliberately
            NOT a logical start/end property again, given the first attempt's
            direction flip. Same glyph as DashboardShell.tsx's own "צוות" tab
            icon (TeamTabIcon, Icons.tsx) — explicit user request to match
            that exact icon, not the AccountsScreen.tsx badge icon used here
            before. */}
        <span className="flex w-full justify-center">
          <span className="relative inline-block">
            {group.totalPaidDinerCount}/{group.totalDinerCount}
            <TeamTabIcon className="absolute left-full top-1/2 ml-1 h-3.5 w-3.5 shrink-0 -translate-y-1/2 text-muted-foreground" />
          </span>
        </span>
      </td>
      <td className="px-3 py-3 text-center text-sm">
        <AmountCell amount={group.totalGeneralAmount} />
      </td>
      <td className="px-3 py-3 text-sm">
        <AmountCell amount={group.totalTipAmount} />
      </td>
      <td className="px-3 py-3 text-sm font-semibold">
        <AmountCell amount={totalAmount} />
      </td>
      <td className="px-3 py-3">
        <span
          className={`inline-flex w-fit items-center gap-0.5 rounded-full px-2.5 py-0.5 text-xs font-bold ${accountVerificationStatusPillClasses(verificationStatus)}`}
        >
          {verificationStatus === 'verified' && <CheckIcon className="h-2.5 w-2.5" />}
          {t(accountVerificationStatusLabelKey(verificationStatus))}
        </span>
      </td>
      <td className="px-2 py-3">
        <ChevronDownIcon
          aria-label={t('serviceCashAccountExpandLabel')}
          className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${expanded ? '' : dir === 'rtl' ? 'rotate-90' : '-rotate-90'}`}
        />
      </td>
    </tr>
  );
}

// Summary row + animated expand-detail pairing — same CSS-grid
// grid-template-rows '0fr'/'1fr' technique as AccountsScreen.tsx's own
// AccountRowGroup (see useAccordionScrollIntoView's own comment for the full
// mechanics), including the detail <tr>/<td> always being rendered (never
// conditionally mounted) so there's something present to animate between.
function CashAccountRowGroup({
  group,
  expanded,
  onToggle,
  onOpenCashVerification,
  onCancel,
}: {
  group: CashAccountGroup;
  expanded: boolean;
  onToggle: () => void;
  onOpenCashVerification: (call: KitchenWaiterCall) => void;
  onCancel?: (call: KitchenWaiterCall) => void;
}) {
  const { ref: detailWrapperRef, everExpanded } = useAccordionScrollIntoView(expanded);
  return (
    <Fragment key={group.accountNumber}>
      <CashAccountSummaryRow group={group} expanded={expanded} onToggle={onToggle} />
      {/* Level 2 of the nested row-hierarchy background convention (Design
          System, 2026-10-28) — var(--bg), not a diluted --surface-2, same as
          AccountRowGroup's own detail row. */}
      <tr className="border-b border-border bg-background">
        <td colSpan={CASH_MASTER_COL_COUNT} className="p-0">
          <div
            ref={detailWrapperRef}
            style={{ display: 'grid', gridTemplateRows: expanded ? '1fr' : '0fr', transition: `grid-template-rows ${ACCORDION_TRANSITION_MS}ms ease` }}
          >
            <div style={{ overflow: 'hidden' }}>
              {everExpanded && (
                <CashAccountDetailPanel group={group} onOpenCashVerification={onOpenCashVerification} onCancel={onCancel} />
              )}
            </div>
          </div>
        </td>
      </tr>
    </Fragment>
  );
}

// Top-level table for the cash declarations tab (2026-12-23) — replaces the
// flat CallsTable (kept, unchanged, for the plain "קריאות שירות" tab) with
// one parent row per account. Single-expand-at-a-time, same convention as
// AccountsScreen.tsx's own expandedSessionId — a separate instance (and
// state) per section, since the open and history sections are both always
// visible together here (two stacked cards, not two mutually exclusive
// tabs the way AccountsScreen's own open/history split works), so each
// needs its own independent expand state.
function CashAccountsTable({
  groups,
  onOpenCashVerification,
  onCancel,
}: {
  groups: CashAccountGroup[];
  onOpenCashVerification: (call: KitchenWaiterCall) => void;
  onCancel?: (call: KitchenWaiterCall) => void;
}) {
  const { t } = useI18n();
  const [expandedAccount, setExpandedAccount] = useState<string | null>(null);
  return (
    <div className="overflow-x-auto rounded border border-border bg-surface">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border bg-[#002D86]">
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnAccountNumber')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnAccountDate')}</th>
            {/* Centered (2026-12-25, explicit user request, extended to
                this column and serviceColumnGeneralAmount below) — matches
                the data cells beneath each; every other header in this row
                stays text-start, deliberately left untouched. */}
            <th className="px-3 py-2 text-center text-sm font-bold text-white">{t('serviceColumnTable')}</th>
            <th className="px-3 py-2 text-center text-sm font-bold text-white">{t('serviceColumnDinersPaid')}</th>
            <th className="px-3 py-2 text-center text-sm font-bold text-white">{t('serviceColumnGeneralAmount')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnTipAmount')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnTotalAmount')}</th>
            <th className="px-3 py-2 text-start text-sm font-bold text-white">{t('serviceColumnVerificationStatus')}</th>
            <th className="px-2 py-2"></th>
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <CashAccountRowGroup
              key={group.accountNumber}
              group={group}
              expanded={expandedAccount === group.accountNumber}
              onToggle={() => setExpandedAccount((prev) => (prev === group.accountNumber ? null : group.accountNumber))}
              onOpenCashVerification={onOpenCashVerification}
              onCancel={onCancel}
            />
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
function isCashRelatedCall(c: KitchenWaiterCall): boolean {
  return c.callType === 'cash_payment' || c.callType === 'cash_tip_sweep';
}

export function ServiceScreen({
  calls,
  restaurantId,
  restaurantName,
  restaurantAddress,
  onResolve,
  onConfirmCashPayment,
  onConfirmCashTipSweep,
  onCheckAccountVerification,
  onCancelCall,
}: Props) {
  const { t } = useI18n();
  const [subTab, setSubTab] = useState<'calls' | 'nc' | 'cash'>('calls');
  // resolve-waiter-call can 403 for a non-waiter staff member (role='waiter'
  // only, per PRD §5.1.4) — the one action here that can meaningfully fail
  // in a way the staff member needs to see, unlike KitchenScreen's status
  // advances, so unlike that screen this gets a minimal inline error.
  const [resolveError, setResolveError] = useState<string | null>(null);
  // Cash verification procedure, phase 1 (2026-12-19) — the cash-payment
  // button no longer settles directly; it opens CashVerificationModal for
  // this specific call, which owns its own error display internally.
  const [verifyingCall, setVerifyingCall] = useState<KitchenWaiterCall | null>(null);
  // Cancel for an open cash declaration (2026-12-23, explicit user
  // request) — cancellingCall holds the ConfirmDialog's own target (a
  // destructive-ish, permanent action gets an explicit confirm step, unlike
  // plain resolve). The edit button/modal that used to sit alongside this
  // was removed again the same day, per explicit user request — only
  // cancel stays for an open cash declaration.
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancellingCall, setCancellingCall] = useState<KitchenWaiterCall | null>(null);

  const [tableFilter, setTableFilter] = useState('');
  const [pageSize, setPageSize] = useState<(typeof PAGE_SIZE_OPTIONS)[number]>(10);
  const [page, setPage] = useState(0);

  // Cash declarations tab (2026-12-23, explicit user request) — every
  // cash_payment/cash_tip_sweep call moved out of the regular calls tab
  // entirely, with its own filter/pagination state so switching tabs never
  // resets the other tab's filter.
  const [cashTableFilter, setCashTableFilter] = useState('');
  const [cashPageSize, setCashPageSize] = useState<(typeof PAGE_SIZE_OPTIONS)[number]>(10);
  const [cashPage, setCashPage] = useState(0);

  const openCalls = useMemo(() => calls.filter((c) => c.status === 'open' && !isCashRelatedCall(c)), [calls]);
  const openCashCalls = useMemo(() => mergeCashTipSweepDuplicates(calls.filter((c) => c.status === 'open' && isCashRelatedCall(c))), [calls]);
  // Account-level hierarchy (2026-12-23, explicit user request) — see
  // groupCashCallsByAccount's own comment. openCashCalls itself stays as the
  // flat per-record list (still used for the sub-tab's own record count
  // badge below), grouped only for the table that actually renders it.
  const openCashGroups = useMemo(() => groupCashCallsByAccount(openCashCalls), [openCashCalls]);
  // Always today only, no way to pick another date (2026-10-11, user
  // clarification: history is per work day and isn't kept into the next one
  // — a date filter had nothing real to filter between). Cash-related calls
  // are excluded here (2026-12-23) — they live exclusively in the cash
  // declarations tab's own full, never-restricted history below.
  const historyForDate = useMemo(() => {
    const today = todayDateKey();
    const needle = tableFilter.trim().toLowerCase();
    return calls.filter(
      (c) =>
        c.status === 'resolved' &&
        !isCashRelatedCall(c) &&
        c.resolvedAt &&
        localDateKey(c.resolvedAt) === today &&
        (needle === '' || c.tableNumber.toLowerCase().includes(needle)),
    );
  }, [calls, tableFilter]);
  const pageCount = Math.max(1, Math.ceil(historyForDate.length / pageSize));
  const pagedHistory = historyForDate.slice(page * pageSize, page * pageSize + pageSize);

  // Deliberately NOT restricted to today (2026-12-23, explicit user
  // request) — every tip collection and cash verification record is kept
  // for documentation purposes, unlike the regular calls history above.
  // Includes 'cancelled' alongside 'resolved' (2026-12-23) — a cancelled
  // declaration is still a real record that must stay visible somewhere,
  // and this is its only home once it's off the open list.
  const cashHistory = useMemo(() => {
    const needle = cashTableFilter.trim().toLowerCase();
    return mergeCashTipSweepDuplicates(
      calls.filter((c) => c.status !== 'open' && isCashRelatedCall(c) && (needle === '' || c.tableNumber.toLowerCase().includes(needle))),
    );
  }, [calls, cashTableFilter]);
  // Paginated by ACCOUNT now, not by flat record (2026-12-23) — a natural
  // consequence of making the account the primary row: cashPageSize now
  // means "accounts per page", not "records per page".
  const cashHistoryGroups = useMemo(() => groupCashCallsByAccount(cashHistory), [cashHistory]);
  const cashPageCount = Math.max(1, Math.ceil(cashHistoryGroups.length / cashPageSize));
  const pagedCashHistoryGroups = cashHistoryGroups.slice(cashPage * cashPageSize, cashPage * cashPageSize + cashPageSize);

  // Changing the filter or page size restarts at page 1 — a stale page
  // index from the previous filter would otherwise silently show an empty
  // page past the new result count.
  useEffect(() => {
    setPage(0);
  }, [tableFilter, pageSize]);

  useEffect(() => {
    setCashPage(0);
  }, [cashTableFilter, cashPageSize]);

  async function handleResolve(id: string) {
    setResolveError(null);
    try {
      await onResolve(id);
    } catch (err) {
      setResolveError(t('serviceCallResolveForbidden'));
    }
  }

  async function handleConfirmCancel() {
    if (!cancellingCall) return;
    const target = cancellingCall;
    setCancellingCall(null);
    setCancelError(null);
    try {
      await onCancelCall(target.id);
    } catch {
      setCancelError(t('serviceCallCancelForbidden'));
    }
  }

  return (
    <div className="space-y-4">
      <div className="card p-6">
        <h1 className="mb-1 text-lg font-bold text-ink">{t('serviceTitle')}</h1>
        {/* Cash sub-tab swaps the generic subtitle for its own warm,
            feature-specific blurb (2026-12-25, explicit user request) —
            dropped the separate "welcome" card in favor of reusing this
            existing slot. */}
        <p className="mb-4 text-sm text-muted-foreground">{subTab === 'cash' ? t('cashDeclarationsIntroBody') : t('serviceSubtitle')}</p>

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
          <button
            type="button"
            onClick={() => setSubTab('cash')}
            className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors ${
              subTab === 'cash' ? 'border-accent bg-accent text-white' : 'border-border bg-white text-ink hover:bg-surface-2'
            }`}
          >
            {t('cashDeclarationsSubTab')} ({openCashCalls.length})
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

      {/* Cash declarations tab (2026-12-23, explicit user request): every
          cash_payment/cash_tip_sweep call, open or resolved, lives only
          here now — its own history section is deliberately never
          restricted to today, unlike serviceHistoryHeading above, since
          every tip-collection and cash-verification record is meant to be
          kept for documentation. */}
      {subTab === 'cash' && (
        <>

          {cancelError && <p className="rounded bg-danger-soft px-3 py-2 text-xs font-medium text-danger">{cancelError}</p>}

          <div className="card border-b-2 border-border-strong p-6">
            <h2 className="mb-4 text-xl font-bold text-ink">{t('cashDeclarationsOpenHeading')}</h2>
            {openCashCalls.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('cashDeclarationsOpenEmpty')}</p>
            ) : (
              <CashAccountsTable groups={openCashGroups} onOpenCashVerification={setVerifyingCall} onCancel={setCancellingCall} />
            )}
          </div>

          <div className="card border-b-2 border-border-strong p-6">
            <h2 className="text-xl font-bold text-ink">{t('cashDeclarationsHistoryHeading')}</h2>
            <div className="mb-4 mt-3 flex flex-wrap items-end gap-3">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">{t('serviceHistoryTableFilterLabel')}</span>
                <div className="relative">
                  <SearchIcon className="pointer-events-none absolute end-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <input
                    type="text"
                    value={cashTableFilter}
                    onChange={(e) => setCashTableFilter(e.target.value)}
                    placeholder={t('serviceHistoryTableFilterPlaceholder')}
                    className="rounded border border-border py-1.5 ps-2 pe-8 text-sm text-ink"
                  />
                </div>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-muted-foreground">{t('serviceHistoryPageSizeLabel')}</span>
                <select
                  value={cashPageSize}
                  onChange={(e) => setCashPageSize(Number(e.target.value) as (typeof PAGE_SIZE_OPTIONS)[number])}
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

            {cashHistory.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('cashDeclarationsHistoryEmpty')}</p>
            ) : (
              <>
                <CashAccountsTable groups={pagedCashHistoryGroups} onOpenCashVerification={setVerifyingCall} />
                {cashPageCount > 1 && (
                  <div className="mt-3 flex items-center justify-center gap-3">
                    <button
                      type="button"
                      disabled={cashPage === 0}
                      onClick={() => setCashPage((p) => Math.max(0, p - 1))}
                      className="rounded border border-border px-3 py-1.5 text-xs font-medium text-ink disabled:opacity-40"
                    >
                      {t('serviceHistoryPrevPage')}
                    </button>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      {t('serviceHistoryPageLabel')
                        .replace('{page}', String(cashPage + 1))
                        .replace('{total}', String(cashPageCount))}
                    </span>
                    <button
                      type="button"
                      disabled={cashPage >= cashPageCount - 1}
                      onClick={() => setCashPage((p) => Math.min(cashPageCount - 1, p + 1))}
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
          onConfirmCashTipSweep={onConfirmCashTipSweep}
          onCheckAccountVerification={onCheckAccountVerification}
          onClose={() => setVerifyingCall(null)}
        />
      )}

      <ConfirmDialog
        open={cancellingCall !== null}
        title={t('serviceCallCancelConfirmTitle')}
        description={t('serviceCallCancelConfirmDescription')}
        confirmLabel={t('serviceCallCancelConfirmAction')}
        cancelLabel={t('cancel')}
        confirmVariant="danger"
        onConfirm={() => void handleConfirmCancel()}
        onCancel={() => setCancellingCall(null)}
      />
    </div>
  );
}
