import { Fragment, useEffect, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CancelReasonModal } from './orders/CancelReasonModal';
import { ErrorModal } from './ErrorModal';
import { useSessionParticipants } from './account/useSessionParticipants';
import { extractFunctionErrorCode } from '../lib/functionError';
import { useI18n, visualRowDirection } from '../lib/i18n';
import { supabase } from '../lib/supabase';
import { useTableSessionStore } from '../lib/tableSessionStore';
import type { TranslationKey } from '../lib/translations';
import { colors } from '../theme';

// Horizontal 3-stage timeline, moved here verbatim from bill-summary.tsx
// (2026-12-28 — see this file's own top comment for why). Mirrors
// OrderTracker.tsx's own private HorizontalStatusTimeline (same circle+icon+
// label-per-stage layout, checkmark override once a stage is reached,
// visualRowDirection so stage 1 renders at the physical reading start). The
// 3 stages are the only real, grounded states this flow ever actually has —
// "confirmed" is always shown as the upcoming final step, never actually
// reached while this modal itself is still visible (it closes the instant
// that happens).
const CASH_PENDING_STAGES: { labelKey: TranslationKey; icon: keyof typeof Ionicons.glyphMap }[] = [
  { labelKey: 'billSummaryCashStageSent', icon: 'paper-plane-outline' },
  { labelKey: 'billSummaryCashStageVerifying', icon: 'cash-outline' },
  { labelKey: 'billSummaryCashStageConfirmed', icon: 'receipt-outline' },
];

function CashPendingTimeline({ currentIndex, isRTL, t }: { currentIndex: number; isRTL: boolean; t: (key: TranslationKey) => string }) {
  return (
    <View className="items-start" style={{ flexDirection: visualRowDirection(isRTL) }}>
      {CASH_PENDING_STAGES.map((stage, index) => {
        const completed = index <= currentIndex;
        return (
          <Fragment key={stage.labelKey}>
            <View className="items-center" style={{ flex: 1 }}>
              <View className="items-center justify-center rounded-full" style={{ width: 26, height: 26, backgroundColor: completed ? colors.royalBlue : '#EFEBE2' }}>
                <Ionicons name={completed ? 'checkmark' : stage.icon} size={14} color={completed ? '#FFFFFF' : '#9CA3AF'} />
              </View>
              <Text className="mt-1 text-center text-[10px] font-medium" numberOfLines={2} style={{ color: completed ? '#1B2430' : '#9CA3AF' }}>
                {t(stage.labelKey)}
              </Text>
            </View>
            {index < CASH_PENDING_STAGES.length - 1 && (
              <View style={{ flex: 0.6, height: 2, marginTop: 12, backgroundColor: index + 1 <= currentIndex ? colors.royalBlue : '#EFEBE2' }} />
            )}
          </Fragment>
        );
      })}
    </View>
  );
}

// Globalized (2026-12-28, explicit user request/live bug investigation) —
// this used to be local state inside bill-summary.tsx, so the pending modal
// (and its blocking, cancel-only-exit behavior) only ever showed up while
// that one screen happened to be mounted. Real consequence found live: a
// diner who signs out and back in mid-visit lands on /menu (app/_layout.tsx's
// own SIGNED_IN fix), not on bill-summary — with the old local-only design
// they'd see no sign at all that a cash-payment request was still open and
// waiting on staff, which is very plausibly what led one diner to think
// nothing was happening and scan in again (see the table-session-duplication
// investigation this same day). Mounted once at the root (app/_layout.tsx),
// same pattern as GlobalBillingLinkListener/GlobalItemShareListener: this
// diner's own open cash_payment call can now surface no matter which screen
// they're actually on, including right after a reconnect — by design, not
// tied to bill-summary being mounted at all. Discovery is fully independent
// of whichever screen (if any) actually triggered the request — a mount-time
// query plus a realtime subscription scoped to the whole billing group
// (cash_payment_participant_id), not a single already-known call id — so
// this never needs bill-summary.tsx to push anything into it.
export function GlobalCashPaymentPendingListener() {
  const router = useRouter();
  const { t, isRTL } = useI18n();
  const sessionId = useTableSessionStore((s) => s.sessionId);
  const participantId = useTableSessionStore((s) => s.participantId);
  const clearTableSession = useTableSessionStore((s) => s.clearTableSession);
  const setSuppressGlobalPaidNotice = useTableSessionStore((s) => s.setSuppressGlobalPaidNotice);
  const { participants } = useSessionParticipants(sessionId);
  const me = participants.find((p) => p.participantId === participantId) ?? null;
  // Same anchor concept as bill-summary.tsx's own groupAnchorId — the group
  // owner either way, so this is identical whichever member is viewing.
  const groupAnchorId = me?.billedToParticipantId ?? participantId;

  const [cashWaiterCallId, setCashWaiterCallId] = useState<string | null>(null);
  // True while an unfinalized cash_payment_declarations row exists for
  // cashWaiterCallId — the one real, grounded "staff is currently counting
  // the cash" middle state (verified_at set, finalized_at still null).
  const [cashDeclarationPending, setCashDeclarationPending] = useState(false);
  const [cashCancelReasonOpen, setCashCancelReasonOpen] = useState(false);
  const [cashCancelling, setCashCancelling] = useState(false);
  // 'already_resolved' vs. a generic 'failed' pick different title+message
  // pairs below — kept as a kind rather than a pre-picked message string so
  // the JSX is the only place that maps it to copy.
  const [cashCancelErrorKind, setCashCancelErrorKind] = useState<'already_resolved' | 'failed' | null>(null);
  // Set when the realtime subscription below sees status flip to
  // 'cancelled' while this diner did NOT just cancel it themselves (a
  // self-cancel always clears cashWaiterCallId first, which tears the
  // subscription down before this could ever fire for that same action) —
  // i.e. staff cancelled it independently.
  const [cashCancelledByStaffNotice, setCashCancelledByStaffNotice] = useState(false);
  const [closeDoneOpen, setCloseDoneOpen] = useState(false);
  const [paymentReceiptNumber, setPaymentReceiptNumber] = useState<string | null>(null);

  // Discovery: mount + whenever the billing group changes, reconnecting on
  // drop (same reconnect-with-backoff convention OrderTracker.tsx's own
  // realtime subscription already uses app-wide). Scoped to the whole group
  // (cash_payment_participant_id), not one already-known call id, so a
  // brand-new call this diner's own bill-summary screen just created is
  // picked up immediately via the subscription — this component never needs
  // that screen to push anything into it directly.
  useEffect(() => {
    if (!sessionId || !groupAnchorId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCashWaiterCallId(null);
      return;
    }
    // Narrowed aliases (same convention as the declaration-tracking effect's
    // own `callId` below) — nested function declarations don't retain the
    // guard's narrowing on the outer string | null variables directly.
    const sid = sessionId;
    const anchorId = groupAnchorId;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function refetchOpenCall() {
      const { data } = await supabase
        .from('waiter_calls')
        .select('id')
        .eq('session_id', sid)
        .eq('call_type', 'cash_payment')
        .eq('status', 'open')
        .eq('cash_payment_participant_id', anchorId)
        .limit(1)
        .maybeSingle();
      if (cancelled) return;
      if (data) {
        setCashWaiterCallId(data.id);
        // Defensive re-assert, not just set-on-initiate (2026-12-28) — this
        // runs on every mount/reconnect, including after a sign-out+sign-in
        // cycle or a full app relaunch, where the in-memory flag may have
        // reset to false even though a real request is still open.
        setSuppressGlobalPaidNotice(true);
      } else {
        setCashWaiterCallId(null);
      }
    }

    function connect() {
      channel = supabase
        .channel(`cash-payment-pending-${anchorId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'waiter_calls', filter: `cash_payment_participant_id=eq.${anchorId}` }, () => void refetchOpenCall())
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            void refetchOpenCall();
          } else if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') && !cancelled) {
            if (channel) void supabase.removeChannel(channel);
            retryTimer = setTimeout(connect, 3000);
          }
        });
    }
    connect();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [sessionId, groupAnchorId, setSuppressGlobalPaidNotice]);

  // Declaration-pending + independent-staff-cancellation tracking, moved
  // verbatim from bill-summary.tsx's own equivalent effect.
  useEffect(() => {
    if (!cashWaiterCallId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setCashDeclarationPending(false);
      return;
    }
    const callId = cashWaiterCallId;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function refetchDeclaration() {
      const { data } = await supabase
        .from('cash_payment_declarations')
        .select('id')
        .eq('waiter_call_id', callId)
        .is('finalized_at', null)
        .limit(1)
        .maybeSingle();
      if (!cancelled) setCashDeclarationPending(!!data);
    }
    async function refetchCallStatus() {
      const { data } = await supabase.from('waiter_calls').select('status').eq('id', callId).maybeSingle();
      if (!cancelled && data?.status === 'cancelled') {
        setSuppressGlobalPaidNotice(false);
        setCashWaiterCallId(null);
        setCashCancelledByStaffNotice(true);
      }
    }

    function connect() {
      channel = supabase
        .channel(`cash-payment-request-${callId}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'cash_payment_declarations', filter: `waiter_call_id=eq.${callId}` }, () => void refetchDeclaration())
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'waiter_calls', filter: `id=eq.${callId}` }, () => void refetchCallStatus())
        .subscribe((status) => {
          if (status === 'SUBSCRIBED') {
            void refetchDeclaration();
            void refetchCallStatus();
          } else if ((status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') && !cancelled) {
            if (channel) void supabase.removeChannel(channel);
            retryTimer = setTimeout(connect, 3000);
          }
        });
    }
    connect();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (channel) void supabase.removeChannel(channel);
    };
  }, [cashWaiterCallId, setSuppressGlobalPaidNotice]);

  // Completion: staff actually confirmed the cash payment (left_at set for
  // this diner) — moved verbatim from bill-summary.tsx's own equivalent
  // effect, now firing no matter which screen this diner is actually on.
  useEffect(() => {
    if (!cashWaiterCallId || me?.leftAt == null) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCashWaiterCallId(null);
    setCashDeclarationPending(false);
    void (async () => {
      const { data } = await supabase
        .from('payment_participant_shares')
        .select('payments!inner(receipt_number)')
        .eq('participant_id', participantId ?? '')
        .eq('status', 'paid')
        .order('paid_at', { ascending: false })
        .limit(1)
        .maybeSingle<{ payments: { receipt_number: string | null } }>();
      setPaymentReceiptNumber(data?.payments?.receipt_number ?? null);
      setCloseDoneOpen(true);
    })();
  }, [cashWaiterCallId, me?.leftAt, participantId]);

  // "ביטול" on the cash-pending modal — moved verbatim from bill-summary.tsx
  // own handleConfirmCashCancel. Handles the two real races: the payment may
  // have already been confirmed (ALREADY_RESOLVED — the completion effect
  // above takes over on its own the moment `participants` reflects that) or
  // already cancelled by staff independently in the meantime
  // (ALREADY_CANCELLED).
  async function handleConfirmCashCancel(reason: string) {
    if (!cashWaiterCallId || cashCancelling) return;
    setCashCancelReasonOpen(false);
    setCashCancelling(true);
    const { error } = await supabase.functions.invoke('cancel-cash-payment-request', {
      body: { waiter_call_id: cashWaiterCallId, reason },
    });
    setCashCancelling(false);
    if (error) {
      const code = await extractFunctionErrorCode(error);
      if (code === 'ALREADY_RESOLVED') {
        setCashCancelErrorKind('already_resolved');
        return;
      }
      if (code === 'ALREADY_CANCELLED') {
        setSuppressGlobalPaidNotice(false);
        setCashWaiterCallId(null);
        setCashDeclarationPending(false);
        return;
      }
      setCashCancelErrorKind('failed');
      return;
    }
    setSuppressGlobalPaidNotice(false);
    setCashWaiterCallId(null);
    setCashDeclarationPending(false);
  }

  // Mirrors bill-summary.tsx's own handleCloseDone/handleGoToReviewFromDone
  // for a diner who paid themself in cash, now reachable from wherever they
  // actually are when staff confirms it.
  function handleCloseDone() {
    setCloseDoneOpen(false);
    clearTableSession();
    router.replace('/profile');
  }

  function handleGoToReviewFromDone() {
    setCloseDoneOpen(false);
    clearTableSession();
    router.replace('/order-history');
  }

  const myFirstName = me?.displayName.trim().split(/\s+/)[0] || null;

  return (
    <>
      {/* Always its own dedicated top-level Modal — a React Native <Modal>
          always renders as a new native overlay regardless of nesting, so
          this covers the AppHeader and every other screen automatically, on
          top of whatever screen is currently showing underneath. onRequestClose
          is a no-op — the diner can't just back out of a commitment
          mid-flight; the real exit is the "ביטול" button below, which
          actually does something server-side, not just a silent close. */}
      <Modal visible={cashWaiterCallId !== null} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => {}}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-sm rounded-2xl bg-white p-5" style={{ maxHeight: '85%' }}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text className="mb-1 text-center text-lg font-bold text-[#1B2430]">{t('billSummaryCashPendingTitle')}</Text>
              <Text className="mb-5 text-center text-sm leading-5 text-[#6E6A61]">{t('billSummaryCashPendingMessage')}</Text>

              <CashPendingTimeline currentIndex={cashDeclarationPending ? 1 : 0} isRTL={isRTL} t={t} />

              <Pressable
                onPress={() => setCashCancelReasonOpen(true)}
                disabled={cashCancelling}
                className="mt-6 items-center justify-center rounded-lg border py-3"
                style={{ borderColor: '#DC2626', opacity: cashCancelling ? 0.6 : 1 }}
              >
                {cashCancelling ? <ActivityIndicator color="#DC2626" /> : <Text className="text-sm font-semibold" style={{ color: '#DC2626' }}>{t('billSummaryCashCancelButton')}</Text>}
              </Pressable>
            </ScrollView>
          </View>
        </View>
      </Modal>

      <CancelReasonModal
        visible={cashCancelReasonOpen}
        onBack={() => setCashCancelReasonOpen(false)}
        onConfirm={(reason) => void handleConfirmCashCancel(reason)}
        titleKey="billSummaryCashCancelReasonTitle"
        reasonKeys={['billSummaryCashCancelReasonOption1', 'billSummaryCashCancelReasonOption2', 'billSummaryCashCancelReasonOption3']}
        placeholders={{ waitingVerb: me?.gender === 'male' ? 'ממתין' : me?.gender === 'female' ? 'ממתינה' : 'ממתין/ה' }}
      />

      {/* 'info' tone — staff cancelling isn't a failure on this diner's part,
          just an outcome they need to know about before choosing a payment
          method again. */}
      <ErrorModal
        visible={cashCancelledByStaffNotice}
        tone="info"
        title={t('billSummaryCashCancelledByStaffTitle')}
        message={t('billSummaryCashCancelledByStaffMessage')}
        dismissLabel={t('gotIt')}
        onDismiss={() => setCashCancelledByStaffNotice(false)}
      />

      {/* 'info' tone for ALREADY_RESOLVED — that outcome actually means the
          payment went through, which is good news being delivered as "you
          can't cancel this", not a real failure; 'failed' keeps the default
          red/error styling, a genuine blocked action. */}
      <ErrorModal
        visible={cashCancelErrorKind != null}
        tone={cashCancelErrorKind === 'already_resolved' ? 'info' : 'error'}
        title={cashCancelErrorKind === 'already_resolved' ? t('billSummaryCashCancelAlreadyResolvedTitle') : t('billSummaryCashCancelFailedTitle')}
        message={cashCancelErrorKind === 'already_resolved' ? t('billSummaryCashCancelAlreadyResolvedMessage') : t('billSummaryCashCancelFailedMessage')}
        dismissLabel={t('gotIt')}
        onDismiss={() => setCashCancelErrorKind(null)}
      />

      <Modal visible={closeDoneOpen} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={handleCloseDone}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-sm items-center rounded-2xl bg-white p-5">
            <View className="mb-3 h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: colors.successSoft }}>
              <Ionicons name="checkmark" size={26} color={colors.success} />
            </View>
            <Text className="mb-2 text-center text-lg font-bold text-[#1B2430]">
              {myFirstName ? `${t('endVisitDoneGreetingPrefix')}${myFirstName}!` : t('endVisitDoneGreetingFallback')}
            </Text>
            <Text className="mb-5 text-center text-sm leading-5 text-[#6E6A61]">{t('billSummaryPaymentDoneMessage')}</Text>
            {paymentReceiptNumber && (
              <Text className="mb-4 text-center text-sm font-semibold text-[#1B2430]">
                {t('billSummaryReceiptNumberLabel')} {paymentReceiptNumber}
              </Text>
            )}
            <Pressable onPress={handleCloseDone} className="w-full items-center rounded-lg py-3" style={{ backgroundColor: colors.royalBlue }}>
              <Text className="font-semibold text-white">{t('billSummaryPaymentDoneConfirmButton')}</Text>
            </Pressable>
            <Pressable onPress={handleGoToReviewFromDone} className="mt-3 items-center py-1">
              <Text className="text-sm font-semibold" style={{ color: colors.royalBlue }}>{t('reviewInviteLink')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}
