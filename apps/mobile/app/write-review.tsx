import { Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { AppHeader, HeaderBackButton, HeaderMenu } from '../src/components/AppHeader';
import { FeedbookWordmark } from '../src/components/FeedbookWordmark';
import { useI18n } from '../src/lib/i18n';
import { goBackOrHome } from '../src/lib/goBackOrHome';
import { colors } from '../src/theme';

// Stub only (2026-12-09) — reached once ReviewVerificationModal confirms
// the account number + secret code pair for this sessionId/participantId/
// dishId. The real rating-form content (image 63) is a deliberately
// deferred, separate design discussion — not built here on purpose. Params
// are read now so the eventual real screen doesn't need a routing change.
export default function WriteReviewScreen() {
  const router = useRouter();
  const { t } = useI18n();
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const { sessionId, participantId, dishId, restaurantId } = useLocalSearchParams<{
    sessionId?: string;
    participantId?: string;
    dishId?: string;
    restaurantId?: string;
  }>();

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <AppHeader
        right={
          <>
            <HeaderBackButton onPress={() => goBackOrHome(router)} />
            <FeedbookWordmark size={24} />
          </>
        }
        left={<HeaderMenu />}
      />
      <View className="flex-1 items-center justify-center px-6">
        <View className="mb-4 h-16 w-16 items-center justify-center rounded-full" style={{ backgroundColor: colors.royalBlueDark }}>
          <Ionicons name="star-outline" size={30} color="#FFFFFF" />
        </View>
        <Text className="mb-2 text-center text-2xl font-bold text-[#1B2430]">{t('writeReviewTitle')}</Text>
        <Text className="text-center text-base leading-6 text-[#6E6A61]">{t('writeReviewComingSoon')}</Text>
      </View>
    </View>
  );
}
