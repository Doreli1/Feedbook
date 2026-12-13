import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, TextInput, View } from 'react-native';
import * as LocalAuthentication from 'expo-local-authentication';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ErrorModal } from '../ErrorModal';
import { useI18n, visualRowDirection, physicalReadingStart } from '../../lib/i18n';
import { colors } from '../../theme';
import type { MyOrderHistoryItem } from './useMyOrderHistory';

interface Props {
  item: MyOrderHistoryItem | null;
  onClose: () => void;
}

// Image 62's verification modal (2026-12-09, explicit user request) — both
// fields are prefilled from the tapped dish's own session/participant (the
// app already knows them, no need to ask a diner to go look them up), but
// the secret code stays masked behind a biometric/device-PIN reveal — same
// `hasHardwareAsync`/`isEnrolledAsync`/`authenticateAsync` gate already
// built in profile.tsx's `handleChangePasswordPress` (no hardware/nothing
// enrolled skips the gate; an enrolled device that cancels/fails the prompt
// stays masked). Both fields stay editable even once revealed — this check
// is a UX confirmation, not the real security boundary (that's RLS + the
// device gate), so a hand-edited mismatch is just rejected, not logged as
// an attack.
export function ReviewVerificationModal({ item, onClose }: Props) {
  const router = useRouter();
  const { t, isRTL } = useI18n();
  const [accountInput, setAccountInput] = useState('');
  const [codeInput, setCodeInput] = useState('');
  const [codeRevealed, setCodeRevealed] = useState(false);
  const [mismatch, setMismatch] = useState(false);

  useEffect(() => {
    if (!item) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setAccountInput(item.subAccountNumber);
    setCodeInput(item.reviewVerificationCode);
    setCodeRevealed(false);
    setMismatch(false);
  }, [item]);

  async function handleReveal() {
    const [hasHardware, isEnrolled] = await Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync()]);
    if (hasHardware && isEnrolled) {
      const result = await LocalAuthentication.authenticateAsync({ promptMessage: t('reviewVerificationRevealPrompt'), cancelLabel: t('cancel') });
      if (!result.success) return;
    }
    setCodeRevealed(true);
  }

  function handleSubmit() {
    if (!item) return;
    if (accountInput.trim() !== item.subAccountNumber || codeInput.trim() !== item.reviewVerificationCode) {
      setMismatch(true);
      return;
    }
    onClose();
    router.push({
      pathname: '/write-review',
      params: { sessionId: item.sessionId, participantId: item.participantId, dishId: item.dishId, restaurantId: item.restaurantId },
    });
  }

  const canSubmit = accountInput.trim().length > 0 && codeInput.trim().length > 0;

  return (
    <>
      <Modal visible={item !== null} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={onClose}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-sm rounded-2xl bg-white p-5">
            <Text className="mb-4 text-lg font-bold text-[#1B2430]" style={{ textAlign: physicalReadingStart(isRTL) }}>
              {t('reviewVerificationTitle')}
            </Text>

            <Text className="mb-1.5 text-xs font-semibold text-[#6E6A61]" style={{ textAlign: physicalReadingStart(isRTL) }}>
              {t('reviewVerificationAccountLabel')}
            </Text>
            <TextInput
              value={accountInput}
              onChangeText={setAccountInput}
              keyboardType="number-pad"
              className="mb-4 rounded-xl border border-[#E3DED2] bg-white px-4 py-3.5 text-base text-[#1B2430]"
              style={{ textAlign: physicalReadingStart(isRTL) }}
            />

            <Text className="mb-1.5 text-xs font-semibold text-[#6E6A61]" style={{ textAlign: physicalReadingStart(isRTL) }}>
              {t('reviewVerificationCodeLabel')}
            </Text>
            <View className="relative mb-1">
              <TextInput
                value={codeRevealed ? codeInput : '••••'}
                onChangeText={codeRevealed ? setCodeInput : undefined}
                editable={codeRevealed}
                keyboardType="number-pad"
                className="rounded-xl border border-[#E3DED2] bg-white py-3.5 pe-12 ps-4 text-base text-[#1B2430]"
                style={{ textAlign: physicalReadingStart(isRTL) }}
              />
              <Pressable
                onPress={() => void handleReveal()}
                hitSlop={12}
                disabled={codeRevealed}
                className="absolute inset-y-0 end-3 items-center justify-center"
              >
                <Ionicons name={codeRevealed ? 'lock-open-outline' : 'finger-print-outline'} size={20} color={colors.royalBlue} />
              </Pressable>
            </View>
            <View className="mb-5" />

            <View className="gap-3" style={{ flexDirection: visualRowDirection(!isRTL) }}>
              <Pressable
                onPress={handleSubmit}
                disabled={!canSubmit}
                className="flex-1 items-center rounded-lg py-3"
                style={{ backgroundColor: colors.royalBlue, opacity: canSubmit ? 1 : 0.6 }}
              >
                <Text className="font-semibold text-white">{t('reviewVerificationSubmit')}</Text>
              </Pressable>
              <Pressable onPress={onClose} className="flex-1 items-center rounded-lg border py-3" style={{ borderColor: colors.border }}>
                <Text className="font-semibold text-[#1B2430]">{t('cancel')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <ErrorModal
        visible={mismatch}
        title={t('reviewVerificationMismatchTitle')}
        message={t('reviewVerificationMismatch')}
        dismissLabel={t('gotIt')}
        onDismiss={() => setMismatch(false)}
      />
    </>
  );
}
