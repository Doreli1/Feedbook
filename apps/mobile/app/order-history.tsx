import { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons, MaterialCommunityIcons } from '@expo/vector-icons';
import { AppHeader, HeaderBackButton, HeaderMenu } from '../src/components/AppHeader';
import { FeedbookWordmark } from '../src/components/FeedbookWordmark';
import { ReviewVerificationModal } from '../src/components/account/ReviewVerificationModal';
import { useMyOrderHistory, type MyOrderHistoryItem } from '../src/components/account/useMyOrderHistory';
import { useI18n, visualRowDirection, physicalReadingStart } from '../src/lib/i18n';
import { useSession } from '../src/lib/useSession';
import { goBackOrHome } from '../src/lib/goBackOrHome';
import { formatPrice } from '../src/lib/formatPrice';
import { colors } from '../src/theme';

// "הזמנות עבר" (image 61, 2026-12-09 explicit user request) — every dish
// this diner has ever personally ordered, across every restaurant and every
// past visit, split into the same מנות/שתייה tabs MenuBrowser.tsx already
// uses for menu browsing (menu_categories.section). Reached from the now-
// unlocked profile.tsx tile and from the mail icon's payment_completed link
// (AppHeader.tsx's HeaderMailIcon).
export default function OrderHistoryScreen() {
  const router = useRouter();
  const { t, isRTL } = useI18n();
  const rowDirection = visualRowDirection(isRTL);
  const insets = useSafeAreaInsets();
  const { session } = useSession();
  const { items, loading } = useMyOrderHistory(session?.user.id);
  const [section, setSection] = useState<'food' | 'drink'>('food');
  const [selectedItem, setSelectedItem] = useState<MyOrderHistoryItem | null>(null);

  const visibleItems = items.filter((i) => i.section === section);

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

      <Text className="px-4 pt-4 text-xl font-bold text-[#1B2430]" style={{ textAlign: physicalReadingStart(isRTL) }}>
        {t('pastOrders')}
      </Text>

      <View className="mt-3 px-4" style={{ flexDirection: rowDirection, gap: 20, borderBottomWidth: 1, borderColor: colors.border }}>
        {(['food', 'drink'] as const).map((s) => (
          <Pressable
            key={s}
            onPress={() => setSection(s)}
            className="items-center pb-2.5"
            style={{ flexDirection: rowDirection, gap: 6, borderBottomWidth: section === s ? 2 : 0, borderColor: colors.royalBlue }}
          >
            {s === 'food' ? (
              <MaterialCommunityIcons name="room-service-outline" size={17} color={section === s ? colors.royalBlue : colors.textMuted} />
            ) : (
              <Ionicons name="wine-outline" size={16} color={section === s ? colors.royalBlue : colors.textMuted} />
            )}
            <Text className="text-sm font-semibold" style={{ color: section === s ? colors.royalBlue : colors.textMuted }}>
              {s === 'food' ? t('menuSectionFood') : t('menuSectionDrink')}
            </Text>
          </Pressable>
        ))}
      </View>

      {loading ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator color={colors.royalBlue} />
        </View>
      ) : visibleItems.length === 0 ? (
        <View className="flex-1 items-center justify-center px-6">
          <Text className="text-center text-sm text-[#9CA3AF]">{t('pastOrdersEmpty')}</Text>
        </View>
      ) : (
        <ScrollView className="flex-1 px-4 pt-4" contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
          {visibleItems.map((item) => (
            <View
              key={item.orderItemId}
              className="mb-3 overflow-hidden rounded-xl bg-white p-3"
              style={{ borderColor: colors.border, borderWidth: 1, flexDirection: rowDirection, gap: 12 }}
            >
              {item.photoUrl ? (
                <Image source={{ uri: item.photoUrl }} style={{ height: 64, width: 64, borderRadius: 10 }} />
              ) : (
                <View style={{ height: 64, width: 64, borderRadius: 10, backgroundColor: '#EFEBE2' }} />
              )}
              <View className="flex-1 justify-center">
                <Text className="text-base font-semibold text-[#1B2430]" numberOfLines={1} style={{ textAlign: physicalReadingStart(isRTL) }}>
                  {item.dishName}
                </Text>
                <Text className="mt-0.5 text-xs text-[#6E6A61]" style={{ textAlign: physicalReadingStart(isRTL) }}>
                  {item.restaurantName} · {new Date(item.placedAt).toLocaleDateString()}
                </Text>
                <Text className="mt-1 text-sm font-semibold text-[#1B2430]" style={{ textAlign: physicalReadingStart(isRTL) }}>
                  ₪{formatPrice(item.unitPrice * item.quantity)}
                </Text>
              </View>
              {item.existingRating !== null ? (
                <View className="items-center justify-center gap-1" style={{ flexDirection: rowDirection }}>
                  <Ionicons name="checkmark-circle" size={16} color={colors.success} />
                  <Text className="text-xs font-semibold" style={{ color: colors.success }}>
                    {t('reviewAlreadySubmittedBadge')}
                  </Text>
                </View>
              ) : (
                <Pressable onPress={() => setSelectedItem(item)} className="items-center justify-center rounded-lg px-3 py-2" style={{ backgroundColor: colors.royalBlue }}>
                  <Text className="text-xs font-semibold text-white">{t('writeReviewButton')}</Text>
                </Pressable>
              )}
            </View>
          ))}
        </ScrollView>
      )}

      <ReviewVerificationModal item={selectedItem} onClose={() => setSelectedItem(null)} />
    </View>
  );
}
