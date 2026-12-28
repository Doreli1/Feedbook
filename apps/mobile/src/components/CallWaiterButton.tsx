import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, Text, View } from 'react-native';
import { FontAwesome5, Ionicons } from '@expo/vector-icons';
import { useI18n, physicalReadingStart } from '../lib/i18n';
import type { TranslationKey } from '../lib/translations';
import { supabase } from '../lib/supabase';
import { useTableSessionStore } from '../lib/tableSessionStore';
import { extractFunctionError } from '../lib/functionError';
import { ConfirmModal } from './ConfirmModal';
import { ErrorModal } from './ErrorModal';
import { colors } from '../theme';

// A distinct, non-error confirmation — ErrorModal's title is always red
// (correctly, for the many real errors it's shared for), so "your call was
// sent" gets its own small modal rather than borrowing that red styling.
function WaiterCalledModal({ visible, onDismiss, t }: { visible: boolean; onDismiss: () => void; t: (key: TranslationKey) => string }) {
  const { isRTL } = useI18n();
  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onDismiss}>
      <View className="flex-1 items-center justify-center bg-black/40 px-6">
        <View className="w-full max-w-sm items-center rounded-2xl bg-white p-5">
          <View className="mb-3 h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: colors.successSoft }}>
            <Ionicons name="checkmark" size={26} color={colors.success} />
          </View>
          {/* Right-aligned, not centered (2026-10-28, per explicit request). */}
          <Text className="mb-2 w-full text-lg font-bold text-[#1B2430]" style={{ textAlign: physicalReadingStart(isRTL) }}>
            {t('callWaiterConfirmTitle')}
          </Text>
          <Text className="mb-5 w-full text-sm leading-5 text-[#6E6A61]" style={{ textAlign: physicalReadingStart(isRTL) }}>
            {t('callWaiterConfirmMessage')}
          </Text>
          <Pressable onPress={onDismiss} className="w-full items-center rounded-lg py-3" style={{ backgroundColor: colors.royalBlue }}>
            <Text className="font-semibold text-white">{t('gotIt')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
  );
}

// The call-waiter POST, loading/called/error state — shared by every trigger
// that renders CallWaiterInlineTrigger (one per ordering tab, see
// OrderingScreen.tsx and AccountScreen.tsx), nothing UI-specific.
export function useCallWaiter() {
  const sessionId = useTableSessionStore((s) => s.sessionId);
  const [calling, setCalling] = useState(false);
  const [called, setCalled] = useState(false);
  const [error, setError] = useState(false);
  // The real waiter_calls.id this call created (or, on the
  // CASH_PAYMENT_ALREADY_PENDING soft-success path, the already-open one —
  // 2026-12-27, needed so bill-summary.tsx's own cash-pending screen can
  // subscribe to and cancel this exact request instead of only reacting to
  // `called`/`error` booleans). null for every plain/general call — nothing
  // reads it there.
  const [waiterCallId, setWaiterCallId] = useState<string | null>(null);

  // `reason`/`callType` (2026-11-08, per explicit request): threaded
  // straight through to call-waiter's own `reason` (free text, shown as-is
  // to staff on ServiceScreen.tsx) and `call_type` fields (structured —
  // 'cash_payment' is a REAL feature now, see
  // 20261108100000_cash_payment_confirmation.sql and
  // confirm-cash-payment/index.ts). Both optional, defaulting to the
  // original plain "call a waiter, no topic" behavior, so every existing
  // no-arg call site keeps working unchanged.
  //
  // `tipPercent`/`tipAmount` (2026-12-15, real feature — see
  // 20261215130000_cash_payment_tip_capture.sql) — only meaningful
  // alongside callType: 'cash_payment'; bill-summary.tsx's own cash branch
  // passes the diner's current tip choice through so it's never lost by
  // the time a waiter confirms the payment (see confirm-cash-payment's own
  // comment).
  async function handlePress(options?: { reason?: string; callType?: 'cash_payment'; tipPercent?: number; tipAmount?: number }) {
    if (!sessionId || calling) return;
    setCalling(true);
    const { data, error: invokeError } = await supabase.functions.invoke<{ error?: { code: string }; waiter_call?: { id: string } }>(
      'call-waiter',
      {
        body: {
          session_id: sessionId,
          reason: options?.reason ?? null,
          call_type: options?.callType ?? 'general',
          tip_percent: options?.tipPercent ?? null,
          tip_amount: options?.tipAmount ?? null,
        },
      },
    );
    setCalling(false);
    if (invokeError || data?.error) {
      // Real gap found live (2026-12-19, screenshot report) — the same
      // cash-payment account could end up with two open requests at once,
      // with nothing stopping it. call-waiter now rejects a second one for
      // the same account outright (see its own comment) — treated here as
      // the same soft success ALREADY_PAID gets elsewhere in this app
      // (AccountScreen.tsx's own handleCloseAccount): a diner who re-taps
      // "בצעו תשלום" already has a real request on file either way, so
      // there's nothing to show as a failure.
      const { code, waiterCallId: existingId } = await extractFunctionError(invokeError);
      if (code === 'CASH_PAYMENT_ALREADY_PENDING') {
        setWaiterCallId(existingId ?? null);
        setCalled(true);
        return;
      }
      setError(true);
      return;
    }
    setWaiterCallId(data?.waiter_call?.id ?? null);
    setCalled(true);
  }

  return {
    calling,
    called,
    error,
    waiterCallId,
    handlePress,
    dismissCalled: () => setCalled(false),
    dismissError: () => setError(false),
  };
}

// The confirmation + error modals, shared by every trigger instance so none
// of them copy/paste the pair. Exported (2026-11-08) — bill-summary.tsx's
// own "מזומן" option reuses these directly (via useCallWaiter, above)
// instead of building its own copy of the same two modals.
export function CallWaiterModals({
  called,
  error,
  onDismissCalled,
  onDismissError,
  t,
}: {
  called: boolean;
  error: boolean;
  onDismissCalled: () => void;
  onDismissError: () => void;
  t: (key: TranslationKey) => string;
}) {
  return (
    <>
      <WaiterCalledModal visible={called} onDismiss={onDismissCalled} t={t} />
      <ErrorModal visible={error} title={t('placeOrderFailedTitle')} message={t('callWaiterFailedMessage')} dismissLabel={t('gotIt')} onDismiss={onDismissError} />
    </>
  );
}

// App Flow §3.6: "האפליקציה מקצה לחצן קריאת שירות הזמין בכל שלב במהלך
// הביקור" — available at every stage of the visit. Originally a single
// screen-wide floating pill (see git history, removed 2026-10-10); now one
// instance per ordering tab, each embedded in that tab's own bottom strip
// (OrderingScreen.tsx for menu/orders, AccountScreen.tsx for account) rather
// than floating over whatever the tab renders at its own bottom — the
// floating version kept colliding with each tab's own bottom content
// (MenuBrowser's cart bar, AccountScreen's bill panel) with no reliable way
// for this component to know another screen's layout. Icon choice (round 3
// of 4, 2026-09-14, real-device feedback): a literal hotel concierge/
// reception bell — FontAwesome5's "concierge-bell" — after "hand-left-
// outline" read as a "stop" gesture and "megaphone-outline" didn't read as
// "call a waiter" specifically. A dedicated "waiter carrying a tray" glyph
// was requested in round 4 but doesn't exist in any bundled icon set
// (Ionicons, MaterialCommunityIcons, MaterialIcons, FontAwesome5/6, Feather,
// AntDesign, Octicons, Fontisto — checked all of them directly against the
// installed glyph maps), so concierge-bell stays. Label removed (2026-11-10,
// user request) — the icon-only circle grew instead (36→44) to read as more
// clearly tappable on its own, accessibilityLabel carries the spoken name
// the visible text used to provide.
export function CallWaiterInlineTrigger() {
  const { t } = useI18n();
  const { calling, called, error, handlePress, dismissCalled, dismissError } = useCallWaiter();
  // Accidental-tap guard (2026-10-11, user request): a real-world miss-tap
  // sends a waiter across the restaurant for nothing. ConfirmModal is the
  // same reusable "explain + undo route" component already used for sign-out
  // (profile.tsx) — not a one-off built just for this.
  const [confirmOpen, setConfirmOpen] = useState(false);

  return (
    <>
      <Pressable
        onPress={() => setConfirmOpen(true)}
        disabled={calling}
        accessibilityRole="button"
        accessibilityLabel={t('callWaiterButton')}
        className="items-center justify-center rounded-full"
        style={{ height: 44, width: 44, backgroundColor: colors.royalBlueDark }}
      >
        {calling ? <ActivityIndicator color="#FFFFFF" size="small" /> : <FontAwesome5 name="concierge-bell" size={18} color="#FFFFFF" />}
      </Pressable>

      <ConfirmModal
        visible={confirmOpen}
        title={t('callWaiterConfirmPromptTitle')}
        message={t('callWaiterConfirmPromptMessage')}
        cancelLabel={t('cancel')}
        confirmLabel={t('continueLabel')}
        onCancel={() => setConfirmOpen(false)}
        onConfirm={() => {
          setConfirmOpen(false);
          void handlePress();
        }}
      />

      <CallWaiterModals called={called} error={error} onDismissCalled={dismissCalled} onDismissError={dismissError} t={t} />
    </>
  );
}
