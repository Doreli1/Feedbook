import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';
import { extractEdgeFunctionErrorCode } from '../lib/edgeFunctionError';
import { useI18n } from '../lib/i18n';
import type { TranslationKey } from '../lib/translations';
import { formatPrice } from '../lib/formatPrice';
import { CloseIcon, UsersIcon } from './Icons';
import type { KitchenWaiterCall } from '../lib/useWaiterCalls';

interface Props {
  call: KitchenWaiterCall;
  restaurantId: string;
  restaurantName: string;
  restaurantAddress?: string;
  onConfirm: (
    id: string,
    declarationId: string,
    billCoinsAmount: number,
    billBillsAmount: number,
    tipCoinsAmount: number,
    tipBillsAmount: number,
  ) => Promise<{ success: true } | { success: false; code: string }>;
  // Table-wide cash-tip sweep (2026-12-20) — see this component's own
  // isSweep branch below. A completely separate confirm path from
  // onConfirm above: a sweep call has no bill component and takes only
  // ONE consolidated coins/notes pair, never the bill+tip pair onConfirm
  // takes.
  onConfirmCashTipSweep: (id: string, declarationId: string, coinsAmount: number, billsAmount: number) => Promise<{ success: true } | { success: false; code: string }>;
  // Per-account identity-verification reuse (2026-12-24, explicit user
  // request) — called once, right on open, before this modal ever shows the
  // email step. See check-cash-account-verification/index.ts's own header
  // comment for the full story.
  onCheckAccountVerification: (id: string, restaurantId: string) => Promise<{ alreadyVerified: boolean; declarationId?: string; staffFullName?: string }>;
  onClose: () => void;
}

type Step = 'checking' | 'email' | 'code' | 'breakdown';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const AMOUNT_EPSILON = 0.005;

// Maps every error code the three cash-verification Edge Functions can
// return (send-cash-verification-code, verify-cash-verification-code,
// confirm-cash-payment's own new declaration checks) to a translated,
// user-facing message — see this feature's migration/Edge Functions for
// the full list of codes each one can actually produce.
function mapErrorCode(code: string): TranslationKey {
  switch (code) {
    case 'STAFF_NOT_FOUND':
      return 'cashVerificationStaffNotFoundError';
    case 'SEND_CODE_FAILED':
      return 'cashVerificationSendCodeFailedError';
    case 'INVALID_CODE':
      return 'cashVerificationInvalidCodeError';
    case 'NOT_FOUND':
    case 'NOT_A_PENDING_CASH_PAYMENT_CALL':
    case 'NOT_A_CASH_PAYMENT_CALL':
    case 'NOT_A_CASH_TIP_SWEEP_CALL':
    case 'ALREADY_RESOLVED':
    case 'ALREADY_PAID':
      return 'cashVerificationNotPendingCallError';
    case 'DECLARATION_NOT_FOUND':
    case 'DECLARATION_ALREADY_USED':
    case 'DECLARATION_EXPIRED':
      return 'cashVerificationDeclarationExpiredError';
    case 'DECLARATION_AMOUNT_MISMATCH':
      return 'cashVerificationMismatchError';
    default:
      return 'cashVerificationGenericError';
  }
}

// Parses a coins/notes input the same lenient way for every one of the four
// fields: an empty or otherwise invalid string reads as 0, never NaN, so the
// mismatch check below always compares real numbers.
function parseAmountInput(raw: string): number {
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

// Cash verification procedure, phase 1 (2026-12-19, real feature — see
// 20261219100000_cash_payment_declarations.sql's own comment for the full
// story). Opened from ServiceScreen.tsx's cash-payment button instead of
// settling immediately: first proves WHICH staff member is physically
// counting this cash (shared-kiosk email OTP, any active staff role — not
// tied to whoever is logged into the browser), then collects a coins/notes
// breakdown for both the bill and the tip, validated against the real
// server-computed amounts, before confirm-cash-payment ever runs.
export function CashVerificationModal({
  call,
  restaurantId,
  restaurantName,
  restaurantAddress,
  onConfirm,
  onConfirmCashTipSweep,
  onCheckAccountVerification,
  onClose,
}: Props) {
  const { t } = useI18n();
  const [step, setStep] = useState<Step>('checking');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [errorKey, setErrorKey] = useState<TranslationKey | null>(null);
  const [declarationId, setDeclarationId] = useState<string | null>(null);
  const [staffFullName, setStaffFullName] = useState<string | null>(null);
  // True once the breakdown step was reached via the account-wide reuse
  // (2026-12-24) rather than a fresh email/code pair this modal instance
  // itself just ran — drives the "זוהה אימות קיים" note below.
  const [reusedVerification, setReusedVerification] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setStep('checking');
    void onCheckAccountVerification(call.id, restaurantId).then((result) => {
      if (cancelled) return;
      if (result.alreadyVerified && result.declarationId) {
        setDeclarationId(result.declarationId);
        setStaffFullName(result.staffFullName ?? null);
        setReusedVerification(true);
        setStep('breakdown');
      } else {
        setStep('email');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [call.id, restaurantId, onCheckAccountVerification]);

  const [billCoinsInput, setBillCoinsInput] = useState('');
  const [billBillsInput, setBillBillsInput] = useState('');
  const [tipCoinsInput, setTipCoinsInput] = useState('');
  const [tipBillsInput, setTipBillsInput] = useState('');
  // Table-wide cash-tip sweep (2026-12-20) — its own single coins/notes
  // pair, never the bill+tip pair above (see isSweep's own comment below).
  const [sweepCoinsInput, setSweepCoinsInput] = useState('');
  const [sweepBillsInput, setSweepBillsInput] = useState('');

  // A 'cash_tip_sweep' call has no real "bill" component at all — see
  // get-waiter-call-amounts/index.ts's own comment: generalAmount is
  // always 0 for this call type, and the whole swept figure lives in
  // tipAmount. Shows ONE consolidated amount section below instead of the
  // existing bill+tip two-section layout (explicit user decision: the
  // waiter declares one combined total for the whole sweep, never a
  // per-diner breakdown).
  const isSweep = call.callType === 'cash_tip_sweep';
  const billAmount = call.generalAmount ?? 0;
  const tipAmount = call.tipAmount ?? 0;
  const billCoins = parseAmountInput(billCoinsInput);
  const billBills = parseAmountInput(billBillsInput);
  const tipCoins = parseAmountInput(tipCoinsInput);
  const tipBills = parseAmountInput(tipBillsInput);
  const billMismatch = Math.abs(billCoins + billBills - billAmount) > AMOUNT_EPSILON;
  const tipMismatch = Math.abs(tipCoins + tipBills - tipAmount) > AMOUNT_EPSILON;
  const sweepAmount = call.tipAmount ?? 0;
  const sweepCoins = parseAmountInput(sweepCoinsInput);
  const sweepBills = parseAmountInput(sweepBillsInput);
  const sweepMismatch = Math.abs(sweepCoins + sweepBills - sweepAmount) > AMOUNT_EPSILON;

  async function handleSendCode() {
    setErrorKey(null);
    if (!EMAIL_PATTERN.test(email.trim())) {
      setErrorKey('cashVerificationEmailInvalid');
      return;
    }
    setSending(true);
    try {
      const { error } = await supabase.functions.invoke('send-cash-verification-code', {
        body: { restaurant_id: restaurantId, waiter_call_id: call.id, email: email.trim() },
      });
      if (error) {
        setErrorKey(mapErrorCode(await extractEdgeFunctionErrorCode(error)));
        return;
      }
      setStep('code');
    } finally {
      setSending(false);
    }
  }

  async function handleVerifyCode() {
    setErrorKey(null);
    setVerifying(true);
    try {
      const { data, error } = await supabase.functions.invoke<{ declaration_id: string; staff_full_name: string }>('verify-cash-verification-code', {
        body: { restaurant_id: restaurantId, waiter_call_id: call.id, email: email.trim(), code: code.trim() },
      });
      if (error || !data) {
        setErrorKey(mapErrorCode(error ? await extractEdgeFunctionErrorCode(error) : 'UNKNOWN'));
        return;
      }
      setDeclarationId(data.declaration_id);
      setStaffFullName(data.staff_full_name);
      setReusedVerification(false);
      setStep('breakdown');
    } finally {
      setVerifying(false);
    }
  }

  // A bill mismatch is still a hard block (2026-12-27, unchanged design
  // decision — see confirm-cash-payment's own comment): the diner is
  // genuinely held at the table until the real charge is settled. A tip
  // mismatch (here, or the sweep's own single amount below) is NOT a
  // block, on either side — confirm-cash-payment/confirm-cash-tip-sweep
  // both already finalize using whatever was actually counted and record
  // a cash_discrepancy_reports row for later review; this modal used to
  // disable the button on ANY mismatch, bill or tip, which meant a waiter
  // who entered the true counted tip simply had no way to submit at all —
  // the one and only way to "report" a tip discrepancy is to just submit
  // the real count, exactly as entered below.
  async function handleConfirm() {
    if (!declarationId || (isSweep ? false : billMismatch)) return;
    setErrorKey(null);
    setConfirming(true);
    try {
      const result = isSweep
        ? await onConfirmCashTipSweep(call.id, declarationId, sweepCoins, sweepBills)
        : await onConfirm(call.id, declarationId, billCoins, billBills, tipCoins, tipBills);
      if (!result.success) {
        const key = mapErrorCode(result.code);
        setErrorKey(key);
        if (key === 'cashVerificationDeclarationExpiredError' || key === 'cashVerificationNotPendingCallError') {
          // The declaration this breakdown was tied to is no longer usable
          // (expired / already used / the call moved on) — nothing left to
          // do with it but verify identity again from scratch.
          setStep('email');
          setDeclarationId(null);
          setStaffFullName(null);
          setReusedVerification(false);
          setCode('');
        }
        return;
      }
      onClose();
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-lg bg-surface p-6">
        <div className="mb-4 flex items-start justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink">{t('cashVerificationModalTitle')}</h2>
            {/* Restaurant name + address (2026-12-19, explicit user request) —
                a chain's monthly cash-reconciliation report needs to tell
                which branch each declaration belongs to. cash_payment_
                declarations.restaurant_id already carries this for the
                report itself (a plain join); showing it here is so the
                employee counting the cash sees it too, on a shared kiosk
                that could in principle serve more than one branch. */}
            <p className="truncate text-xs text-muted-foreground">
              {restaurantName}
              {restaurantAddress && ` · ${restaurantAddress}`}
            </p>
          </div>
          <button type="button" onClick={onClose} className="shrink-0 rounded p-1 text-muted-foreground hover:bg-surface-2" aria-label={t('cashVerificationCancelAction')}>
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>

        {errorKey && <div className="mb-4 rounded border-l-4 border-danger bg-danger-soft px-3 py-2 text-sm text-danger">{t(errorKey)}</div>}

        {step === 'checking' && <p className="text-sm text-muted-foreground">{t('cashVerificationCheckingNote')}</p>}

        {step === 'email' && (
          <div className="space-y-3">
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{t('cashVerificationEmailLabel')}</span>
              <input
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={t('cashVerificationEmailPlaceholder')}
                className="rounded border border-border px-3 py-2 text-sm text-ink"
                autoFocus
              />
            </label>
            <button
              type="button"
              onClick={() => void handleSendCode()}
              disabled={sending || email.trim() === ''}
              className="w-full rounded bg-accent py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:bg-border disabled:text-muted-foreground"
            >
              {sending ? t('cashVerificationSendingCode') : t('cashVerificationSendCodeAction')}
            </button>
          </div>
        )}

        {step === 'code' && (
          <div className="space-y-3">
            <p className="text-xs text-muted-foreground">{t('cashVerificationCodeSentNote')}</p>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-muted-foreground">{t('cashVerificationCodeLabel')}</span>
              <input
                type="text"
                inputMode="numeric"
                value={code}
                onChange={(e) => setCode(e.target.value)}
                className="rounded border border-border px-3 py-2 text-center text-lg tracking-widest text-ink"
                autoFocus
              />
            </label>
            <button
              type="button"
              onClick={() => void handleVerifyCode()}
              disabled={verifying || code.trim() === ''}
              className="w-full rounded bg-accent py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:bg-border disabled:text-muted-foreground"
            >
              {verifying ? t('cashVerificationVerifying') : t('cashVerificationVerifyAction')}
            </button>
            <button
              type="button"
              onClick={() => void handleSendCode()}
              disabled={sending}
              className="w-full rounded border border-border py-2 text-sm text-ink hover:bg-surface-2 disabled:opacity-50"
            >
              {t('cashVerificationResendAction')}
            </button>
          </div>
        )}

        {step === 'breakdown' && (
          <div className="space-y-4">
            <div className="rounded bg-surface-2 px-3 py-2">
              <span className="text-xs text-muted-foreground">{t('cashVerificationVerifiedStaffLabel')}: </span>
              <span className="text-sm font-semibold text-ink">{staffFullName}</span>
            </div>
            {reusedVerification && <p className="text-xs text-muted-foreground">{t('cashVerificationReusedNote')}</p>}

            {/* Diner-identity transparency (2026-12-28, explicit user
                request — account #106674: "Dor paying in full for Uri",
                staff had no way to see Uri was covered at all). Mirrors
                get-waiter-call-amounts/index.ts's own diners field — same
                set dinerCount counts, just shown by name here instead of a
                bare number. Empty for cash_tip_sweep (isSweep), which has
                no single settlement list to show. */}
            {!isSweep && call.cashPaymentDiners && call.cashPaymentDiners.length > 0 && (
              <div className="space-y-1.5 rounded border border-accent/30 bg-accent/5 px-3 py-2">
                <div className="flex items-center gap-1.5 text-xs font-medium text-accent">
                  <UsersIcon className="h-3.5 w-3.5" />
                  <span>{t('cashVerificationDinersLabel').replace('{count}', String(call.cashPaymentDiners.length))}</span>
                </div>
                <ul className="space-y-0.5">
                  {call.cashPaymentDiners.map((diner, i) => (
                    <li key={i} className="flex items-center justify-between text-sm text-ink">
                      <span>{diner.displayName}</span>
                      <span className="tabular-nums text-muted-foreground">#{diner.personalAccountDisplay}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {isSweep ? (
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-sm text-ink">{t('cashVerificationSweepAmountLabel')}</span>
                  <span className="rounded bg-surface-2 px-2 py-1 text-sm tabular-nums text-muted-foreground">₪{formatPrice(sweepAmount)}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-muted-foreground">{t('cashVerificationCoinsLabel')}</span>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={sweepCoinsInput}
                      onChange={(e) => setSweepCoinsInput(e.target.value)}
                      className="rounded border border-border px-3 py-2 text-sm tabular-nums text-ink"
                    />
                  </label>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-muted-foreground">{t('cashVerificationBillsLabel')}</span>
                    <input
                      type="number"
                      min={0}
                      step="0.1"
                      value={sweepBillsInput}
                      onChange={(e) => setSweepBillsInput(e.target.value)}
                      className="rounded border border-border px-3 py-2 text-sm tabular-nums text-ink"
                    />
                  </label>
                </div>
              </div>
            ) : (
              <>
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-ink">{t('cashVerificationBillAmountLabel')}</span>
                    <span className="rounded bg-surface-2 px-2 py-1 text-sm tabular-nums text-muted-foreground">₪{formatPrice(billAmount)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">{t('cashVerificationCoinsLabel')}</span>
                      <input
                        type="number"
                        min={0}
                        step="0.1"
                        value={billCoinsInput}
                        onChange={(e) => setBillCoinsInput(e.target.value)}
                        className="rounded border border-border px-3 py-2 text-sm tabular-nums text-ink"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">{t('cashVerificationBillsLabel')}</span>
                      <input
                        type="number"
                        min={0}
                        step="0.1"
                        value={billBillsInput}
                        onChange={(e) => setBillBillsInput(e.target.value)}
                        className="rounded border border-border px-3 py-2 text-sm tabular-nums text-ink"
                      />
                    </label>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-ink">{t('cashVerificationTipAmountLabel')}</span>
                    <span className="rounded bg-surface-2 px-2 py-1 text-sm tabular-nums text-muted-foreground">₪{formatPrice(tipAmount)}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">{t('cashVerificationCoinsLabel')}</span>
                      <input
                        type="number"
                        min={0}
                        step="0.1"
                        value={tipCoinsInput}
                        onChange={(e) => setTipCoinsInput(e.target.value)}
                        className="rounded border border-border px-3 py-2 text-sm tabular-nums text-ink"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-xs text-muted-foreground">{t('cashVerificationBillsLabel')}</span>
                      <input
                        type="number"
                        min={0}
                        step="0.1"
                        value={tipBillsInput}
                        onChange={(e) => setTipBillsInput(e.target.value)}
                        className="rounded border border-border px-3 py-2 text-sm tabular-nums text-ink"
                      />
                    </label>
                  </div>
                </div>
              </>
            )}

            {isSweep ? (
              sweepMismatch && (sweepCoinsInput !== '' || sweepBillsInput !== '') && <p className="text-xs text-warning">{t('cashVerificationTipMismatchNotice')}</p>
            ) : (
              <>
                {billMismatch && (billCoinsInput !== '' || billBillsInput !== '') && <p className="text-xs text-danger">{t('cashVerificationMismatchError')}</p>}
                {tipMismatch && (tipCoinsInput !== '' || tipBillsInput !== '') && <p className="text-xs text-warning">{t('cashVerificationTipMismatchNotice')}</p>}
              </>
            )}

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void handleConfirm()}
                disabled={confirming || (isSweep ? false : billMismatch)}
                className="flex-1 rounded bg-accent py-2 text-sm font-medium text-white hover:bg-accent-hover disabled:bg-border disabled:text-muted-foreground"
              >
                {confirming ? t('cashVerificationConfirming') : t('cashVerificationConfirmAction')}
              </button>
              <button type="button" onClick={onClose} className="rounded border border-border px-4 py-2 text-sm text-ink hover:bg-surface-2">
                {t('cashVerificationCancelAction')}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
