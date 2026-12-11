import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { ErrorModal } from './ErrorModal';
import { useSessionParticipants, type SessionParticipant } from './account/useSessionParticipants';
import { useAccountItems, type AccountItem } from './account/useAccountItems';
import { useItemShares, type ItemShareInvite, type ItemShareRequest } from './account/useItemShares';
import { useI18n } from '../lib/i18n';
import { supabase } from '../lib/supabase';
import { useTableSessionStore } from '../lib/tableSessionStore';
import { formatCountdown, useCountdownSeconds } from '../lib/useCountdownSeconds';
import { colors } from '../theme';

type Gender = 'male' | 'female' | null;

function pickGendered(gender: Gender, male: string, female: string, neutral: string): string {
  return gender === 'male' ? male : gender === 'female' ? female : neutral;
}

function itemsLabel(orderItemIds: string[], items: AccountItem[], t: (key: 'itemShareUnknownItemLabel' | 'itemShareMultipleItemsLabel') => string): string {
  const names = orderItemIds.map((id) => items.find((item) => item.id === id)?.dishName).filter((name): name is string => Boolean(name));
  if (names.length === 0) return t('itemShareUnknownItemLabel');
  if (names.length <= 2) return names.join(', ');
  return t('itemShareMultipleItemsLabel').replace('{count}', String(names.length));
}

// One card per pending invite — its own component, not inlined into a
// .map() in the parent, specifically so useCountdownSeconds (a hook) is
// called once per real component instance rather than a variable number of
// times inside a loop, which would violate React's rules of hooks the
// moment the list of pending invites changes size between renders.
function InviteCard({
  invite,
  request,
  orderer,
  items,
  onRespond,
  responding,
}: {
  invite: ItemShareInvite;
  request: ItemShareRequest;
  orderer: SessionParticipant | null;
  items: AccountItem[];
  onRespond: (shareRequestId: string, action: 'accept' | 'decline') => void;
  responding: boolean;
}) {
  const { t, lang } = useI18n();
  const countdown = useCountdownSeconds(invite.requestedAt, 60);
  const ordererInitial = (orderer?.displayName ?? '?').trim().charAt(0).toUpperCase() || '?';
  const ordererGender: Gender = orderer?.gender ?? null;
  const askVerb = pickGendered(ordererGender, 'מבקש', 'מבקשת', 'מבקש/ת');

  return (
    <View className="mb-4 w-full max-w-sm items-center rounded-2xl bg-white p-5" style={{ position: 'relative' }}>
      {countdown !== null && (
        <View
          className="items-center rounded-full"
          style={{ position: 'absolute', top: 10, left: 10, flexDirection: 'row', gap: 4, backgroundColor: colors.royalBlue, paddingHorizontal: 10, paddingVertical: 4 }}
        >
          <Ionicons name="timer-outline" size={13} color="#FFFFFF" />
          <Text className="text-xs font-bold text-white">{formatCountdown(countdown)}</Text>
        </View>
      )}
      {orderer?.photoUrl ? (
        <Image source={{ uri: orderer.photoUrl }} style={{ height: 56, width: 56, borderRadius: 28, marginBottom: 12 }} />
      ) : (
        <View className="mb-3 items-center justify-center rounded-full" style={{ height: 56, width: 56, backgroundColor: colors.royalBlue }}>
          <Text className="text-lg font-bold text-white">{ordererInitial}</Text>
        </View>
      )}
      <Text className="mb-2 text-center text-lg font-bold text-[#1B2430]">{t('itemShareRequestTitle')}</Text>
      <Text className="mb-1 text-center text-sm font-semibold" style={{ color: colors.royalBlue }}>
        {itemsLabel(request.orderItemIds, items, t)}
      </Text>
      <Text className="mb-5 text-center text-sm leading-5 text-[#6E6A61]">
        {lang === 'he'
          ? `${orderer?.displayName ?? ''} ${askVerb} לחלק איתך שווה בשווה פריט מההזמנה. לאשר?`
          : t('itemShareRequestMessage').replace('{name}', orderer?.displayName ?? '')}
      </Text>
      <View className="w-full flex-row" style={{ gap: 10 }}>
        <Pressable
          onPress={() => onRespond(request.id, 'accept')}
          disabled={responding}
          className="flex-1 items-center rounded-lg py-3"
          style={{ backgroundColor: colors.royalBlue, opacity: responding ? 0.6 : 1 }}
        >
          <Text className="font-semibold text-white">{t('personalAccountLinkApproveButton')}</Text>
        </Pressable>
        <Pressable
          onPress={() => onRespond(request.id, 'decline')}
          disabled={responding}
          className="flex-1 items-center rounded-lg border py-3"
          style={{ borderColor: colors.danger, opacity: responding ? 0.6 : 1 }}
        >
          <Text className="font-semibold" style={{ color: colors.danger }}>
            {t('personalAccountLinkDeclineButton')}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

// "Split this item with table-mates" (2026-12-03, explicit user request):
// the invitee's own side of the consent flow, mounted once at the root
// (app/_layout.tsx) — same reasoning as GlobalBillingLinkListener, so an
// invite can land while this diner is anywhere in the app. The one real
// divergence from that listener's own shape: pendingBillingRequestFrom is a
// single scalar field (personal-account-linking is strictly 1:1), but a
// diner here can have MORE THAN ONE simultaneous pending item-share invite
// from different orderers — this renders a scrollable stack of cards
// (InviteCard, above), not one single modal body.
export function GlobalItemShareListener() {
  const { t } = useI18n();
  const sessionId = useTableSessionStore((s) => s.sessionId);
  const participantId = useTableSessionStore((s) => s.participantId);
  const { participants } = useSessionParticipants(sessionId);
  const { items } = useAccountItems(sessionId);
  const { pendingInvitesForMe } = useItemShares(sessionId, participantId);

  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Real gap found live (2026-12-06, user report): expire_stale_item_share_requests
  // was only ever called from inside propose-item-share/respond-to-item-share
  // themselves — with no periodic sweep of its own, a stale invite just sat
  // there as 'pending' until SOME other item-share call happened to run
  // (anyone's, not just this request's own side), which is exactly why a
  // real pending invite only flipped to 'declined' several minutes late,
  // confusingly, once unrelated testing activity incidentally triggered it.
  // Same fix shape as GlobalBillingLinkListener's own identical gap/fix
  // (expire_stale_billing_requests polled every 5s) — this is the one place
  // mounted for the whole app session that reliably expires a stale invite
  // for both sides even if neither of them takes any action.
  useEffect(() => {
    if (!sessionId) return;
    const interval = setInterval(() => {
      void supabase.rpc('expire_stale_item_share_requests');
    }, 5000);
    return () => clearInterval(interval);
  }, [sessionId]);

  async function handleRespond(shareRequestId: string, action: 'accept' | 'decline') {
    if (!sessionId || respondingId) return;
    setRespondingId(shareRequestId);
    const { error } = await supabase.functions.invoke('respond-to-item-share', {
      body: { session_id: sessionId, share_request_id: shareRequestId, action },
    });
    setRespondingId(null);
    if (error) {
      setErrorMessage(t('itemShareRequestFailedMessage'));
    }
    // On success the realtime update on item_share_invites clears this
    // invite from pendingInvitesForMe — no local state to flip here.
  }

  return (
    <>
      <Modal visible={pendingInvitesForMe.length > 0} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => {}}>
        <View className="flex-1 items-center justify-center bg-black/60 px-6">
          {/* Real bug found live (2026-12-06, user report): a ScrollView's
              contentContainerStyle doesn't inherit the outer flex-1/
              justify-center centering on its own — without flexGrow:1 +
              justifyContent:'center' here too, one short card (the common
              case, a single pending invite) rendered pinned to the top of
              the screen instead of centered. Only ever matters when the
              cards are shorter than maxHeight; once there are enough to
              fill/exceed it, flexGrow has no effect and it scrolls normally
              from the top, same as before. */}
          <ScrollView
            style={{ maxHeight: '85%', width: '100%' }}
            contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', alignItems: 'center' }}
          >
            {pendingInvitesForMe.map(({ invite, request }) => (
              <InviteCard
                key={invite.id}
                invite={invite}
                request={request}
                orderer={participants.find((p) => p.participantId === request.ordererParticipantId) ?? null}
                items={items}
                onRespond={(id, action) => void handleRespond(id, action)}
                responding={respondingId === request.id}
              />
            ))}
          </ScrollView>
        </View>
      </Modal>

      <ErrorModal
        visible={errorMessage !== null}
        title={t('itemShareRequestFailedTitle')}
        message={errorMessage ?? ''}
        dismissLabel={t('gotIt')}
        onDismiss={() => setErrorMessage(null)}
      />
    </>
  );
}
