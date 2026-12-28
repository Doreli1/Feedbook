import { useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useI18n, visualRowDirection } from '../../lib/i18n';
import type { TranslationKey } from '../../lib/translations';
import { colors } from '../../theme';

interface Props {
  visible: boolean;
  onBack: () => void;
  onConfirm: (reason: string) => void;
  // Both optional (2026-12-27, generalized for bill-summary.tsx's own cash-
  // payment-cancel reuse — see that screen's own comment) — every existing
  // call site (OrderTracker.tsx) omits them and keeps the original
  // item-cancellation title/reasons unchanged.
  titleKey?: TranslationKey;
  reasonKeys?: TranslationKey[];
  // Optional {token}→value substitutions applied to every reason label
  // (2026-12-28, explicit user request — bill-summary.tsx's own cash-cancel
  // reuse needs "{waitingVerb} יותר מדי זמן לצוות" gendered from the
  // cancelling diner's real gender, same `.replace('{...}', ...)` convention
  // used elsewhere in that screen). Applied both to what's shown AND to the
  // reason string actually sent on confirm, so the two never diverge.
  // Every existing call site omits this and keeps its reason labels as
  // plain, token-free text.
  placeholders?: Record<string, string>;
}

const DEFAULT_REASON_KEYS: TranslationKey[] = ['cancelReasonOption1', 'cancelReasonOption2', 'cancelReasonOption3', 'cancelReasonOption4'];

// Shown before a cancel request is actually sent (requested 2026-09-19) —
// a fixed reason list + free-text "אחר", "חזור"/"המשך" buttons matching the
// same two-button layout as ConfirmModal.tsx. The picked reason (or typed
// text) is stored server-side on the order_item and surfaced to staff, per
// the confirmed answer when this was scoped — not a client-only UX gate.
export function CancelReasonModal({
  visible,
  onBack,
  onConfirm,
  titleKey = 'cancelReasonTitle',
  reasonKeys = DEFAULT_REASON_KEYS,
  placeholders,
}: Props) {
  const { t, isRTL } = useI18n();
  const [selectedKey, setSelectedKey] = useState<TranslationKey | 'other' | null>(null);
  const [otherText, setOtherText] = useState('');

  function reasonLabel(key: TranslationKey): string {
    const raw = t(key);
    if (!placeholders) return raw;
    return Object.entries(placeholders).reduce((text, [token, value]) => text.replace(`{${token}}`, value), raw);
  }

  function reset() {
    setSelectedKey(null);
    setOtherText('');
  }

  function handleBack() {
    reset();
    onBack();
  }

  function handleConfirm() {
    if (selectedKey === null) return;
    const reason = selectedKey === 'other' ? otherText.trim() : reasonLabel(selectedKey);
    if (!reason) return;
    reset();
    onConfirm(reason);
  }

  const canContinue = selectedKey !== null && (selectedKey !== 'other' || otherText.trim().length > 0);

  return (
    <Modal visible={visible} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={handleBack}>
      <View className="flex-1 items-center justify-center bg-black/40 px-6">
        <View className="w-full max-w-sm rounded-2xl bg-white p-5">
          <Text className="mb-3 text-lg font-bold text-[#1B2430]">{t(titleKey)}</Text>

          <View className="mb-1">
            {/* Radio-button style, no row separators (2026-12-28, explicit
                user request — match SortSheet's own exact pattern in
                MenuBrowser.tsx, the "מיון בתפריט" window): a persistent
                radio-button-on/off icon instead of a checkmark that only
                appeared once selected, icon-then-text JSX order (SortSheet's
                own order — under this app's forced-RTL layout, the FIRST
                flex child lands on the physical right, so this is what
                actually puts the radio on the right and the label to its
                left, not just a cosmetic reordering), and borderBottomWidth
                dropped entirely rather than only on the last row. */}
            {[...reasonKeys, 'other' as const].map((key) => {
              const isSelected = selectedKey === key;
              return (
                <Pressable
                  key={key}
                  onPress={() => setSelectedKey(key)}
                  className="items-center py-3"
                  style={{ flexDirection: visualRowDirection(isRTL), gap: 10 }}
                >
                  <Ionicons name={isSelected ? 'radio-button-on' : 'radio-button-off'} size={20} color={isSelected ? colors.royalBlue : '#9CA3AF'} />
                  <Text className="flex-1 text-sm" style={{ color: isSelected ? colors.royalBlue : colors.ink, fontWeight: isSelected ? '700' : '400' }}>
                    {key === 'other' ? t('cancelReasonOther') : reasonLabel(key)}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          {selectedKey === 'other' && (
            <TextInput
              value={otherText}
              onChangeText={setOtherText}
              placeholder={t('cancelReasonOtherPlaceholder')}
              placeholderTextColor="#9CA3AF"
              className="mb-2 mt-2 rounded-xl border px-4 py-3 text-sm text-[#1B2430]"
              style={{ borderColor: colors.border, minHeight: 44 }}
              multiline
              autoFocus
            />
          )}

          <View className="mt-4" style={{ flexDirection: visualRowDirection(!isRTL), gap: 12 }}>
            <Pressable
              onPress={handleConfirm}
              disabled={!canContinue}
              className="flex-1 items-center rounded-lg py-3"
              style={{ backgroundColor: canContinue ? colors.royalBlue : '#C7C2B4' }}
            >
              <Text className="font-semibold text-white">{t('cancelReasonContinueButton')}</Text>
            </Pressable>
            <Pressable onPress={handleBack} className="flex-1 items-center rounded-lg border py-3" style={{ borderColor: colors.border }}>
              <Text className="font-semibold text-[#1B2430]">{t('cancelReasonBackButton')}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
