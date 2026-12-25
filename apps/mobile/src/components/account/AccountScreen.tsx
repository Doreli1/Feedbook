import { useMemo, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { CallWaiterInlineTrigger } from '../CallWaiterButton';
import { ConfirmModal } from '../ConfirmModal';
import { ErrorModal } from '../ErrorModal';
import { ShareDishIcon } from '../ShareDishIcon';
import { useI18n, visualRowDirection, physicalReadingStart, physicalReadingEnd } from '../../lib/i18n';
import { formatPrice } from '../../lib/formatPrice';
import { supabase } from '../../lib/supabase';
import { extractFunctionErrorCode } from '../../lib/functionError';
import { computeEffectiveAmountComponents, computeEffectiveAmountDue } from '../../lib/itemShareMath';
import { formatCountdown, useCountdownSeconds } from '../../lib/useCountdownSeconds';
import { useTableSessionStore } from '../../lib/tableSessionStore';
import { colors } from '../../theme';
import type { AccountItem } from './useAccountItems';
import type { ItemShareRequest } from './useItemShares';
import type { SessionParticipant } from './useSessionParticipants';
import { EndVisitReasonModal } from './EndVisitReasonModal';
import { ItemSharePickerModal } from './ItemSharePickerModal';

type AccountSubTab = 'general' | 'personal';

// "Split this item with table-mates" (2026-12-03/06/07) — one dish row of
// the consolidated shared-items section (AccountScreen's own
// sharedOrdererGroups memo, below). Invitee-only (2026-12-06, explicit user
// request): the orderer's own side of a resolved share stays represented
// in the regular item row instead (its icon alone, green + an accepted-
// count badge) — see shareIconState/the icon's own render below — so this
// section and its groups exist only for the approving side's own view of
// what they picked up.
//
// requestId + orderItemIds are carried per ROW, not per group (2026-12-07,
// explicit follow-up request: "גם אם יש פיצול... הכל יוצג בתוך תבנית קיבוץ
// אחת שלצד כל מנה יש אפשרות לבטל ספציפית אותה") — a per-dish split (see
// respond-to-item-share's own resolveScopedRequest) can leave two dishes
// shared by the SAME orderer sitting on two different underlying request
// rows even though, from this diner's own point of view, nothing about
// either one changed; grouping by orderer here (not by request) re-merges
// them back into one card regardless, and each row's own requestId/
// orderItemIds is exactly what its own cancel button needs to withdraw
// from THAT dish alone (respond-to-item-share's 'cancel' splits further
// itself if this dish is still bundled with another one the diner HASN'T
// touched here).
interface SharedDishRow {
  requestId: string;
  orderItemIds: string[];
  dishName: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
  myShare: number;
}

interface SharedOrdererGroup {
  ordererParticipantId: string;
  otherLabel: string;
  dishRows: SharedDishRow[];
}

// Not Number.toLocaleString() — Hermes' grouping/locale behavior isn't
// guaranteed consistent across devices, and this only ever needs one fixed
// format (comma thousands, 2 decimals), not the user's device locale. No
// trailing ".00" (2026-10-11, user request, applied app-wide) — a
// whole-number total reads cleaner without it; a non-zero fractional part
// still keeps its two decimals, same rule as formatPrice, just with comma
// grouping layered on top for this screen's bigger totals.
function formatAmount(amount: number): string {
  const [whole, decimals] = amount.toFixed(2).split('.');
  const groupedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return decimals === '00' ? groupedWhole : `${groupedWhole}.${decimals}`;
}

// The host's "מנהל/ת חשבון" status moved onto a small badge overlaid on
// the avatar's own bottom edge, instead of a text line below it
// (2026-10-19, user request — no name label under the avatar either, on
// reconsideration) — a star pill with a white ring, the same "badge
// pinned to an avatar's corner" pattern used for online/unread indicators
// elsewhere.
// Exported (2026-11-08) — reused as-is by bill-summary.tsx's own "הוסיפו
// חבר לחשבון" teaser, so the two screens' avatars (host badge included) can
// never drift apart from each other.
export function ParticipantAvatar({
  participant,
  onRemove,
}: {
  participant: SessionParticipant;
  // Removal shortcut (2026-11-15, explicit request) — an X badge on the
  // avatar's lower corner, same exact styling/position as
  // add-participants.tsx's own deselect badge on its own selected-contacts
  // carousel (the real mockup reference named by the user). Only
  // bill-summary.tsx passes this (for a friend billed to the viewer's own
  // account, via ParticipantsRow's own removableParticipantIds) —
  // AccountScreen.tsx's own usage omits it, so its avatars are unaffected.
  onRemove?: () => void;
}) {
  const { isRTL } = useI18n();
  const initial = participant.displayName.trim().charAt(0).toUpperCase() || '?';
  return (
    <View className="items-center" style={{ width: 56 }}>
      <View style={{ position: 'relative' }}>
        {participant.photoUrl ? (
          <Image source={{ uri: participant.photoUrl }} style={{ height: 44, width: 44, borderRadius: 22 }} />
        ) : (
          <View className="items-center justify-center" style={{ height: 44, width: 44, borderRadius: 22, backgroundColor: colors.royalBlue }}>
            <Text className="text-sm font-bold text-white">{initial}</Text>
          </View>
        )}
        {onRemove && (
          <Pressable
            onPress={onRemove}
            hitSlop={8}
            style={{
              position: 'absolute',
              bottom: -4,
              [physicalReadingEnd(isRTL)]: -4,
              height: 22,
              width: 22,
              borderRadius: 11,
              borderWidth: 2,
              borderColor: '#FFFFFF',
              backgroundColor: '#D1D5DB',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Ionicons name="close" size={13} color="#4B5563" />
          </Pressable>
        )}
        {participant.isHost && (
          <View
            style={{
              position: 'absolute',
              bottom: -4,
              alignSelf: 'center',
              height: 16,
              width: 16,
              borderRadius: 8,
              alignItems: 'center',
              justifyContent: 'center',
              // Same green as the "+" add-participant button below
              // (2026-10-19, user request), not the royalBlue used
              // elsewhere for host/manager emphasis.
              backgroundColor: colors.success,
              borderWidth: 1.5,
              borderColor: '#FFFFFF',
            }}
          >
            <Ionicons name="star" size={9} color="#FFFFFF" />
          </View>
        )}
      </View>
    </View>
  );
}

// Exported (2026-11-08) — reused as-is by bill-summary.tsx (same avatar
// carousel, same right-to-left anchoring and ordering), per explicit user
// correction: that screen's own version used to center the avatars as one
// block instead of matching this row's actual alignment.
export function ParticipantsRow({
  participants,
  onAddPress,
  removableParticipantIds,
  onRemoveParticipant,
  hideAddButton,
}: {
  participants: SessionParticipant[];
  // Overrides the "+" button's default behavior (2026-11-15, explicit
  // request) — bill-summary.tsx uses this to open its own "add a friend to
  // my personal account" picker instead of the normal invite-a-new-diner
  // flow below. Omitted everywhere else (AccountScreen.tsx), which keeps
  // the original behavior unchanged.
  onAddPress?: () => void;
  // X-badge removal shortcut straight from the carousel (2026-11-15,
  // explicit request, styled exactly like add-participants.tsx's own
  // deselect badge) — only bill-summary.tsx passes these, for whichever
  // avatars are currently billed to the viewer's own account; both omitted
  // everywhere else, so ParticipantAvatar's own onRemove stays undefined
  // and no badge renders.
  removableParticipantIds?: Set<string>;
  onRemoveParticipant?: (participantId: string) => void;
  // Real bug found live (2026-11-25): a friend viewing their OWN
  // bill-summary.tsx (once let in to pay their even-split share) must not
  // get a "+"/membership-management affordance at all — only the account
  // OWNER manages who's on it. onAddPress alone can't express "no button",
  // only "a different action" (it still falls back to the default
  // invite-a-new-diner flow when omitted) — this hides the whole control.
  hideAddButton?: boolean;
}) {
  const { isRTL } = useI18n();
  const rowDirection = visualRowDirection(isRTL);
  const router = useRouter();
  const sessionId = useTableSessionStore((s) => s.sessionId);
  const restaurantId = useTableSessionStore((s) => s.restaurantId);
  const restaurantName = useTableSessionStore((s) => s.restaurantName);
  const tableId = useTableSessionStore((s) => s.tableId);
  const tableNumber = useTableSessionStore((s) => s.tableNumber);
  const tableType = useTableSessionStore((s) => s.tableType);
  const sessionAccountNumber = useTableSessionStore((s) => s.sessionAccountNumber);
  const qrToken = useTableSessionStore((s) => s.qrToken);

  // Fit/scroll-hint pass (2026-11-15, real issue found on a second physical
  // device — a narrower screen clipped the last avatar at the edge with
  // nothing suggesting it was scrollable, not shown). Two independent
  // pieces: the gap below was gently tightened (12→8) so the common case —
  // up to 4 participants + "+" — now fits inside ~324px of content, comfortably
  // within even a ~360px-wide phone; and the chevron hint below only
  // appears once content genuinely overflows the row's own width, via a
  // real measured comparison (not a guess at device size), so it never
  // misleads a solo diner with nothing to scroll to.
  const [rowWidth, setRowWidth] = useState(0);
  const [contentWidth, setContentWidth] = useState(0);
  const isScrollable = contentWidth > rowWidth;

  return (
    <View
      style={{ height: 76, borderBottomWidth: 1, borderColor: colors.border, backgroundColor: '#FFFFFF' }}
      onLayout={(e) => setRowWidth(e.nativeEvent.layout.width)}
    >
      {/* Real bug (2026-10-28, per explicit request): this ScrollView never
          set its own flexDirection at all, relying entirely on RN's
          horizontal-ScrollView default (a plain, never-mirrored 'row') to
          achieve the "+ renders last (leftmost under native RTL)" ordering
          described below — the exact native-mirroring assumption already
          disproven everywhere else in this app (see i18n.tsx's
          visualRowDirection comment): oldest participant was rendering
          physically LEFTMOST, "+" physically RIGHTMOST, the reverse of the
          intended order. Driven explicitly instead, same as every other
          row in this app. */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        onContentSizeChange={(w) => setContentWidth(w)}
        contentContainerStyle={{ flexDirection: rowDirection, flexGrow: 1, alignItems: 'center', gap: 8, paddingHorizontal: 16 }}
      >
        {/* "+" renders last (leftmost, via rowDirection) — user request
            2026-10-10: "+" on the left of the list, oldest participant
            rightmost, each newly-added participant appearing just left of
            the existing list (i.e. closest to "+"). Relies on
            useSessionParticipants returning oldest-first. */}
        {participants.map((p) => (
          <ParticipantAvatar
            key={p.participantId}
            participant={p}
            onRemove={removableParticipantIds?.has(p.participantId) ? () => onRemoveParticipant?.(p.participantId) : undefined}
          />
        ))}
        {!hideAddButton && (
          <Pressable
            onPress={
              onAddPress ??
              (() =>
                router.push({
                  pathname: '/add-participants',
                  params: { restaurantId, restaurantName, tableId, tableNumber, tableType: tableType ?? '', sessionId, sessionAccountNumber, qrToken },
                }))
            }
            className="items-center justify-center rounded-full"
            style={{ height: 44, width: 44, backgroundColor: colors.success }}
          >
            {/* A distinct "add a person" glyph (2026-11-15, explicit request,
                reference: a WhatsApp group's own "צירוף חברים" icon) only when
                onAddPress is overridden — that's bill-summary.tsx's "add to my
                personal account" flow specifically, a different action from
                the plain "+" AccountScreen.tsx still uses for its own
                invite-a-new-diner flow below. */}
            <Ionicons name={onAddPress ? 'person-add' : 'add'} size={onAddPress ? 22 : 26} color="#FFFFFF" />
          </Pressable>
        )}
      </ScrollView>
      {/* Carousel hint (2026-11-15, explicit request) — a small chevron at
          the edge where the list actually overflows (physicalReadingStart:
          the oldest participant's own side, opposite "+" — see this row's
          own ordering comment above), only while isScrollable is true, so a
          solo diner with nothing to scroll never sees a misleading hint.
          pointerEvents="none" so it never steals the swipe gesture from the
          ScrollView underneath it. */}
      {isScrollable && (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', top: 0, bottom: 0, [physicalReadingStart(isRTL)]: 2, width: 22, alignItems: 'center', justifyContent: 'center' }}
        >
          <Ionicons name={physicalReadingStart(isRTL) === 'right' ? 'chevron-forward' : 'chevron-back'} size={14} color="#C7CCD1" />
        </View>
      )}
    </View>
  );
}

interface MergedAccountItem {
  id: string;
  participantId: string;
  dishName: string;
  quantity: number;
  unitPrice: number;
  // Carried over from whichever item first opened this merge bucket
  // (2026-11-29) — every item sharing a bucket's key already shares the
  // same unitPrice, and unitPrice is what the discount actually produced,
  // so they necessarily share the same discountPercent too; nothing to
  // reconcile across items within one bucket.
  discountPercent: number | null;
  kind: 'dish' | 'addon';
  // Every real order_items.id folded into this bucket (2026-12-03, "split
  // this item with table-mates") — only meaningful for kind:'dish' (an
  // 'addon' row's own AccountItem.id is a synthetic composite string, never
  // a real order_items id, so sharing isn't offered for it; see
  // itemShareMath.ts's own comment on this same limitation). Lets the share
  // icon propose/look up a share across every underlying row this merged
  // display row actually represents, not just the one whose id happened to
  // open the bucket.
  orderItemIds: string[];
}

// Real request (2026-11-29): a dish ordered more than once (even across
// separate placed orders, even by different diners on the general tab) used
// to show one row per raw order_item — "2 כל אחת בכמות 1" instead of "1 בכמות
// 2". Mirrors the Web Admin's own mergeAccountItemsByDish exactly
// (apps/web/src/screens/AccountsScreen.tsx) — same merge key shape (kind +
// dish name + size option + unit price), same "price is part of the
// identity" rule (a genuine price difference — e.g. one-time discount —
// stays its own row, not silently folded into another), and participant is
// deliberately NOT part of the key so the general tab correctly combines the
// same dish across diners too, not just within one diner's own repeats. Kept
// local to this table (not exported) since nothing else in the mobile app
// needs it; the web side's own version stays the source of truth for the
// shape of this rule.
function mergeAccountItems(items: AccountItem[]): MergedAccountItem[] {
  const merged = new Map<string, MergedAccountItem>();
  for (const item of items) {
    const key = `${item.kind}:${item.dishName}__${item.sizeOptionName ?? ''}__${item.unitPrice}`;
    const existing = merged.get(key);
    if (existing) {
      existing.quantity += item.quantity;
      if (item.kind === 'dish') existing.orderItemIds.push(item.id);
    } else {
      merged.set(key, {
        id: item.id,
        participantId: item.participantId,
        dishName: item.dishName,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        discountPercent: item.discountPercent,
        kind: item.kind,
        orderItemIds: item.kind === 'dish' ? [item.id] : [],
      });
    }
  }
  return [...merged.values()];
}

// Any one of a merged row's underlying order_items ids resolves the same
// share request in practice (propose-item-share always submits a merged
// row's whole orderItemIds bucket together as one request) — first match
// wins rather than requiring every id to agree, so a row stays usable even
// if a future edit ever lets only part of a bucket be shared.
function requestForMergedItem(item: MergedAccountItem, requestByOrderItemId: Map<string, ItemShareRequest>): ItemShareRequest | null {
  for (const orderItemId of item.orderItemIds) {
    const request = requestByOrderItemId.get(orderItemId);
    if (request) return request;
  }
  return null;
}

// Real bug found live (2026-12-06, user report): the icon stayed the same
// "has a request" blue regardless of HOW a request resolved — including a
// request every invitee declined (or that auto-expired as a decline before
// anyone responded), which left the orderer's own icon looking identically
// "shared" even though nobody actually accepted anything and the item is,
// in every real sense, back to being fully their own again — propose-item-
// share's own ITEM_ALREADY_SHARED check already treats exactly this case as
// free to re-share, the icon just never reflected that. 'pending' (still
// awaiting a response) and 'shared' (resolved with a real acceptance) are
// now visually distinct too, not collapsed into one blue state.
function shareIconState(request: ItemShareRequest | null): 'none' | 'pending' | 'shared' {
  if (!request) return 'none';
  if (request.status === 'pending') return 'pending';
  return request.invites.some((invite) => invite.status === 'accepted') ? 'shared' : 'none';
}

// "Select several dishes, one combined request" (2026-12-06, explicit user
// choice — see ItemSharePickerModal's own comment) — the label shown above
// the people-picker, same join-up-to-2-names-else-count shape as
// GlobalItemShareListener.tsx's own itemsLabel (that one reads dish names
// off AccountItem by id; this one already has them on the merged rows
// themselves, so no lookup is needed).
function selectionLabel(items: MergedAccountItem[], t: (key: 'itemShareMultipleItemsLabel') => string): string {
  const names = items.map((item) => item.dishName);
  if (names.length <= 2) return names.join(', ');
  return t('itemShareMultipleItemsLabel').replace('{count}', String(names.length));
}

// Real request (2026-11-29): a discount badge was tried here (pricetag icon
// + "הנחה X%" inside a colored chip) across three rounds of visual tweaks,
// then removed outright per explicit final correction — it kept crowding
// the dish name's own text in this table's narrower columns regardless of
// shape/wording. AccountItem.discountPercent (useAccountItems.ts) and
// order_items.discount_percent_at_order (20261129120000) are left in place,
// unused by any UI right now — real, harmless data a future, better-fitted
// display could still read from, not something worth unwinding along with
// the badge component itself.

function AccountItemsTable({
  scope,
  items,
  participants,
  sessionId,
  viewerParticipantId,
  itemShareRequestByOrderItemId,
  sharingItemIds,
  onToggleSharing,
}: {
  scope: AccountSubTab;
  items: AccountItem[];
  participants: SessionParticipant[];
  sessionId: string | null;
  viewerParticipantId: string | null;
  itemShareRequestByOrderItemId: Map<string, ItemShareRequest>;
  // "Make the pending-selection bar impossible to miss" (2026-12-07,
  // explicit user request: selecting dishes to share didn't make it obvious
  // a confirm bar had appeared below the table, requiring a scroll to find
  // it). Lifted up to AccountScreen so that bar can render as a true
  // sibling of this screen's own ScrollView — RN's position:'absolute'
  // does not escape a ScrollView's scroll transform when nested as a
  // child, so a sibling of the ScrollView is the only way to pin it to the
  // screen regardless of scroll position, matching this screen's own
  // existing fixed bottom pay panel. This table only still owns the icon's
  // own onPress (toggling selection) and its visual 'selected' tint.
  sharingItemIds: Set<string>;
  onToggleSharing: (itemId: string) => void;
}) {
  const { t, isRTL } = useI18n();
  const rowDirection = visualRowDirection(isRTL);
  const participantById = useMemo(() => new Map(participants.map((p) => [p.participantId, p])), [participants]);
  const mergedItems = useMemo(() => mergeAccountItems(items), [items]);
  const [statusPopoverItem, setStatusPopoverItem] = useState<MergedAccountItem | null>(null);
  // "ניהול שיתוף" (2026-12-06, explicit user request): tapping the orderer's
  // own ACTIVE ('shared') icon now opens the same table-mates picker the
  // propose flow uses (ItemSharePickerModal, mode="edit"), pre-checked for
  // whoever already accepted, instead of the read-only status popover below
  // — see that modal's own comment for why unchecking someone there calls
  // respond-to-item-share's new 'remove_invitees' action, not a brand new
  // propose-item-share call. 'pending' still opens statusPopoverItem below,
  // unchanged.
  const [editingShareItem, setEditingShareItem] = useState<MergedAccountItem | null>(null);
  // "Split this item with table-mates" — orderer-side cancel for a still-
  // pending request (2026-12-06, explicit user report: "to differ from the
  // add-member-to-personal-account feature, the sender side doesn't show an
  // option to cancel the request if they changed their mind, under a
  // proper '!' notice"). The item is ALWAYS the viewer's own here — this
  // popover only ever opens from an item row the viewer themselves ordered
  // (see the icon's own ownership check below) — so whoever can open it is
  // always the request's orderer, no extra role check needed.
  const [cancellingShareRequest, setCancellingShareRequest] = useState(false);
  const [cancelShareErrorMessage, setCancelShareErrorMessage] = useState<string | null>(null);
  const popoverRequest = statusPopoverItem ? requestForMergedItem(statusPopoverItem, itemShareRequestByOrderItemId) : null;
  const popoverIsPending = popoverRequest?.status === 'pending';
  // Same 1-minute countdown as every other pending-request notice in this
  // app (billSummaryPendingRequestBlocksPaymentMessage,
  // GlobalBillingLinkListener) — hook called unconditionally every render
  // regardless of whether the popover is actually open (React's rules of
  // hooks), fed null (renders nothing) whenever there's no pending request
  // to count down.
  const popoverCountdown = useCountdownSeconds(popoverIsPending ? (popoverRequest?.createdAt ?? null) : null, 60);

  async function handleCancelMyShareRequest() {
    if (!popoverRequest || !sessionId || cancellingShareRequest) return;
    setCancellingShareRequest(true);
    const { error } = await supabase.functions.invoke('respond-to-item-share', {
      body: { session_id: sessionId, share_request_id: popoverRequest.id, action: 'cancel' },
    });
    setCancellingShareRequest(false);
    setStatusPopoverItem(null);
    if (error) {
      setCancelShareErrorMessage(t('sharedItemsCancelFailedMessage'));
    }
    // On success the realtime update on item_share_invites/item_share_requests
    // flips this item's own shareIconState back to 'none' — no local state
    // to flip here.
  }

  // Its own card now (2026-10-10, user request) — rounded/bordered/white,
  // matching the info-strip card above it, instead of sitting bare on the
  // screen's own background. The header row gets colors.background (the
  // screen's own tone) as its fill, so it reads as a distinct band within
  // the white card without introducing a new color. Each row gets its own
  // px-4 (rather than one shared padded wrapper) so the header's background
  // spans the card's full width, flush to its rounded corners.
  return (
    <>
    <View className="overflow-hidden rounded-xl bg-white" style={{ borderColor: colors.border, borderWidth: 1 }}>
      {items.length === 0 ? (
        <View className="items-center px-6 py-10">
          <Text className="text-sm text-[#9CA3AF]">{t('accountNoItemsYet')}</Text>
        </View>
      ) : (
        <>
          <View className="border-b px-4 py-2" style={{ flexDirection: rowDirection, borderColor: colors.border, backgroundColor: '#E6E6E6' }}>
            {/* Real bug (2026-10-28): the old comment here claimed 'left'
                was intentional because Android auto-mirrors textAlign
                gravity under forced RTL — but that auto-mirroring goes
                through the exact same I18nManager.isRTL flag this whole
                app's other RTL bugs this session trace back to being stuck
                on this device (see i18n.tsx's physicalReadingStart comment)
                — the same "assumes native mirroring works" mistake already
                found and fixed everywhere else (flexDirection, absolute
                position, even a horizontal ScrollView's own child order),
                just manifesting on textAlign instead. Computed explicitly
                instead, independent of that flag. */}
            <Text className="flex-[2] text-[12.5px] font-bold" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
              {t('accountColumnDescription')}
            </Text>
            {/* Share-icon column's own empty spacer (2026-12-06, explicit
                user request: "its own column, not sharing the description
                column") — personal tab only, matching the fixed width of
                the real icon column each row below renders in its place,
                so the header stays aligned to it. No label: it's an action
                column, not a data column. */}
            {scope === 'personal' && <View style={{ width: 40 }} />}
            {/* Column widths rebalanced + header text enlarged slightly
                (2026-12-06, explicit user request, third pass — a live
                screenshot showed the quantity column still reading as
                cramped/asymmetric, with "מחיר ליח'" sitting wider than its
                own short values ever need). Every data column stays on the
                SAME flex basis so they scale together proportionally:
                description still the dominant share (2), quantity widened
                a touch (0.6→0.75 — still just 1-2 digits, but with a
                little more breathing room), unit price narrowed on
                purpose (1→0.8) specifically so its own label wraps to two
                lines ("מחיר" / "ליח'") instead of staying on one — the
                opposite of the 2026-11-10 fix below, now explicitly
                wanted — freeing the width quantity just gained. Total
                price keeps the full flex-1 share (its own values can run
                bigger than a per-unit price). Same ratios applied to BOTH
                the 'general' and 'personal' row branches below, since they
                share this one header row and must stay aligned with it
                either way. */}
            <Text className="text-center text-[12.5px] font-bold" style={{ color: colors.ink, flex: 0.75 }}>{t('accountColumnQuantity')}</Text>
            {/* Shortened to "מחיר ליח'" (2026-11-10, user report): the full
                "מחיר ליחידה" used to wrap to two lines once the (now-
                removed, 2026-12-06) member column narrowed this column's
                share — adjustsFontSizeToFit was tried and rejected THERE
                (same report: made every header an inconsistent, too-small
                size). The shorter label stayed anyway — and is now,
                2026-12-06, deliberately let wrap again (see the comment
                above): a real two-line wrap reads fine, it was only the
                font-shrinking that didn't. */}
            <Text className="text-center text-[12.5px] font-bold" style={{ color: colors.ink, flex: 0.8 }}>{t('accountColumnUnitPrice')}</Text>
            <Text className="flex-1 text-center text-[12.5px] font-bold" style={{ color: colors.ink }}>{t('accountColumnTotalPrice')}</Text>
          </View>
          {scope === 'personal' ? (
            // Member avatar/name column removed (2026-12-06, explicit user
            // request) — every row here is already this one diner's own
            // item (visibleItems filters to participantId === the viewer,
            // AccountScreen.tsx), so it was pure repetition; rows now match
            // the 'general' branch's own plain px-4 row style below instead
            // of the old avatar-plus-items split layout.
            mergedItems.map((item, index) => {
              // Lifted up from the icon's own IIFE below (2026-12-07,
              // explicit user request: "the sender's own price column
              // should already show the real, post-split amount, not just
              // the correct total at the bottom") — both the icon's count
              // badge and this row's own price cell need the same
              // request/acceptedCount, so it's computed once per row
              // instead of twice. Mirrors itemShareMath.ts's own
              // acceptedDivisor/computeEffectiveAmountDue exactly (1 +
              // accepted invites, still billed in full while only
              // 'pending' — proration isn't final until resolved).
              const request = requestForMergedItem(item, itemShareRequestByOrderItemId);
              const state = shareIconState(request);
              const acceptedCount = request?.invites.filter((invite) => invite.status === 'accepted').length ?? 0;
              const rawTotal = item.unitPrice * item.quantity;
              const proratedTotal = state === 'shared' ? Math.round((rawTotal / (1 + acceptedCount)) * 100) / 100 : rawTotal;
              return (
              <View
                key={item.id}
                className="items-center px-4 py-2.5"
                style={{ flexDirection: rowDirection, borderColor: colors.border, borderBottomWidth: index < mergedItems.length - 1 ? 1 : 0 }}
              >
                <Text className="flex-[2] text-sm text-[#1B2430]" style={{ textAlign: physicalReadingStart(isRTL) }}>
                  {item.dishName}
                </Text>
                {/* "Split this item with table-mates" (2026-12-03) — dish
                    rows only (an addon's own id is synthetic, never a real
                    order_items id, see MergedAccountItem's own comment) and
                    only for an item the viewer themselves ordered (the
                    orderer is the only one who can propose sharing it,
                    propose-item-share's own ownership check). Three visual
                    states (shareIconState, above): not shared — muted
                    outline, including a request every invitee declined/let
                    expire, which is exactly as re-shareable as never having
                    tried (propose-item-share's own ITEM_ALREADY_SHARED
                    check already treats it that way — fixed 2026-12-06
                    after a live report that this used to stay blue);
                    pending — info-blue, still awaiting a response; shared —
                    filled royal blue, resolved with a real acceptance. A
                    fourth, purely local state — selected, success-green —
                    marks a 'none' row queued for the floating bar's own
                    combined request (below), not yet sent. Tapping 'none'
                    toggles that selection; tapping 'pending'/'shared' opens
                    a read-only status popover instead (editing an
                    in-flight/resolved request isn't supported yet).
                    Its own fixed-width column (2026-12-06, explicit user
                    request — "an column of its own, not sharing the
                    description column's space"), matching the header's own
                    same-width empty spacer above so rows stay aligned to
                    it regardless of whether any one row actually renders
                    an icon inside. */}
                <View style={{ width: 40, alignItems: 'center' }}>
                  {item.kind === 'dish' &&
                    item.participantId === viewerParticipantId &&
                    (() => {
                      const selected = sharingItemIds.has(item.id);
                      // Resolved-with-an-acceptance now reads as the SAME
                      // green as the local "queued to share" selection tint
                      // (2026-12-06, explicit user request: "the icon should
                      // STAY green" — it used to switch to royalBlue once
                      // resolved, which read as a totally different state
                      // rather than a continuation of the same one). The
                      // orderer's own view of an actively-shared item now
                      // lives entirely here (this icon + the count badge
                      // below) and in the price cell below (request/state/
                      // acceptedCount all computed once at the row level
                      // above) — it no longer also appears in the dedicated
                      // shared-items section (that section is invitee-only
                      // now, see sharedOrdererGroups' own comment).
                      return (
                        <Pressable
                          onPress={() =>
                            state === 'none'
                              ? onToggleSharing(item.id)
                              : state === 'shared'
                                ? setEditingShareItem(item)
                                : setStatusPopoverItem(item)
                          }
                          accessibilityLabel={t('itemShareIconAccessibilityLabel')}
                          hitSlop={8}
                          style={{ alignItems: 'center' }}
                        >
                          <View>
                            <ShareDishIcon
                              size={32}
                              color={
                                state === 'shared'
                                  ? colors.success
                                  : state === 'pending'
                                    ? '#38BDF8'
                                    : selected
                                      ? colors.success
                                      : colors.textMuted
                              }
                            />
                            {state === 'shared' && (
                              <View
                                style={{
                                  position: 'absolute',
                                  bottom: -3,
                                  alignSelf: 'center',
                                  minWidth: 16,
                                  height: 16,
                                  borderRadius: 8,
                                  paddingHorizontal: 3,
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  backgroundColor: colors.success,
                                }}
                              >
                                <Text style={{ color: '#FFFFFF', fontSize: 10, fontWeight: 'bold' }}>{acceptedCount}</Text>
                              </View>
                            )}
                          </View>
                        </Pressable>
                      );
                    })()}
                </View>
                <Text className="text-center text-sm text-[#1B2430]" style={{ flex: 0.75 }}>{item.quantity}</Text>
                <Text className="text-center text-sm text-[#1B2430]" style={{ flex: 0.8 }} numberOfLines={1} adjustsFontSizeToFit>
                  ₪{formatPrice(item.unitPrice)}
                </Text>
                {/* Real-charge price cell (2026-12-07, explicit user
                    request): once resolved with a real acceptance, this is
                    no longer just the raw line total — it's genuinely
                    cheaper for the orderer now, and showing only the full
                    price here (while the correct, prorated amount only
                    shows up in the screen's bottom total) left the row
                    itself silently wrong/misleading. Mirrors the invitee's
                    own "shared items" section below, which already shows
                    both the full price and the accepting member's own
                    share side by side — here the two numbers stack inside
                    the same cell instead of two columns, since this is the
                    main table's existing narrow flex-1 slot, not a
                    dedicated shared-items table. Unshared rows render
                    exactly as before (a single plain Text, same markup). */}
                <View style={{ flex: 1, alignItems: 'center' }}>
                  {state === 'shared' ? (
                    <>
                      <Text className="text-center text-[11px]" style={{ color: colors.textMuted, textDecorationLine: 'line-through' }} numberOfLines={1}>
                        ₪{formatPrice(rawTotal)}
                      </Text>
                      <Text className="text-center text-sm font-bold text-[#1B2430]" numberOfLines={1} adjustsFontSizeToFit>
                        ₪{formatPrice(proratedTotal)}
                      </Text>
                    </>
                  ) : (
                    <Text className="text-center text-sm text-[#1B2430]" numberOfLines={1} adjustsFontSizeToFit>
                      ₪{formatPrice(rawTotal)}
                    </Text>
                  )}
                </View>
              </View>
              );
            })
          ) : (
            mergedItems.map((item, index) => (
              <View
                key={item.id}
                className="items-center px-4 py-2.5"
                style={{ flexDirection: rowDirection, borderColor: colors.border, borderBottomWidth: index < mergedItems.length - 1 ? 1 : 0 }}
              >
                {/* Real bug (2026-10-28): same textAlign:'auto' issue as
                    this table's own header above. */}
                <Text className="flex-[2] text-sm text-[#1B2430]" style={{ textAlign: physicalReadingStart(isRTL) }}>
                  {item.dishName}
                </Text>
                <Text className="text-center text-sm text-[#1B2430]" style={{ flex: 0.75 }}>{item.quantity}</Text>
                <Text className="text-center text-sm text-[#1B2430]" style={{ flex: 0.8 }} numberOfLines={1} adjustsFontSizeToFit>
                  ₪{formatPrice(item.unitPrice)}
                </Text>
                <Text className="flex-1 text-center text-sm text-[#1B2430]" numberOfLines={1} adjustsFontSizeToFit>
                  ₪{formatPrice(item.unitPrice * item.quantity)}
                </Text>
              </View>
            ))
          )}
        </>
      )}
    </View>
    {editingShareItem &&
      sessionId &&
      viewerParticipantId &&
      (() => {
        // "Each dish manages itself" (2026-12-07, explicit user request):
        // requestForMergedItem resolves to whichever request CURRENTLY
        // covers this dish's own order_item_ids — before any split, that's
        // still the whole bundle's combined invite list (accurately
        // reflecting this dish's real current state, since nothing has
        // diverged yet); after one, it's the dish's own independent
        // request. Either way, orderItemIds below is always just THIS
        // dish's own ids, never the other dish(es) that may still be
        // bundled alongside it — respond-to-item-share's own
        // remove_invitees/add_invitees decide whether that means a split
        // is needed, not this screen.
        const request = requestForMergedItem(editingShareItem, itemShareRequestByOrderItemId);
        if (!request) return null;
        const acceptedIds = request.invites.filter((invite) => invite.status === 'accepted').map((invite) => invite.inviteeParticipantId);
        return (
          <ItemSharePickerModal
            visible
            onClose={() => setEditingShareItem(null)}
            sessionId={sessionId}
            orderItemIds={editingShareItem.orderItemIds}
            itemLabel={editingShareItem.dishName}
            participants={participants}
            viewerParticipantId={viewerParticipantId}
            mode="edit"
            shareRequestId={request.id}
            initialAcceptedParticipantIds={acceptedIds}
          />
        );
      })()}
    {/* Status view for a still-PENDING share request only now (2026-12-06 —
        an already-resolved/'shared' request routes to the edit picker
        above instead, see editingShareItem's own comment) — who was asked
        and how each one has responded so far, plus the orderer's own
        cancel (2026-12-06, explicit user report: "the sender side doesn't
        show an option to cancel if they changed their mind, under a
        proper '!' notice") — same alert-circle/#38BDF8/#EAF6FD/#BAE6FD "!"
        notice recipe as bill-summary.tsx's own pending-request notice, not
        an invented style. Once resolved, this popover is purely
        informational again — there's nothing left here to cancel (a
        resolved-with-accepts item already moved to the dedicated shared-
        items section above, which has its own cancel button). */}
    <Modal
      visible={statusPopoverItem !== null}
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="fade"
      onRequestClose={() => setStatusPopoverItem(null)}
    >
      <View className="flex-1 items-center justify-center bg-black/40 px-6">
        <View className="w-full max-w-sm rounded-2xl bg-white p-5">
          <Text className="mb-3 text-lg font-bold text-[#1B2430]" style={{ textAlign: physicalReadingStart(isRTL) }}>
            {popoverIsPending
              ? t('itemShareStatusPendingLabel').replace('{waitingVerb}', 'ממתין')
              : t('itemShareStatusResolvedLabel').replace('{sharedVerb}', 'משותף')}
          </Text>
          <View className="mb-3" style={{ gap: 4 }}>
            {(popoverRequest?.invites ?? []).map((invite) => {
              const name = participantById.get(invite.inviteeParticipantId)?.displayName ?? '?';
              const inviteeGender = participantById.get(invite.inviteeParticipantId)?.gender;
              const statusLabel =
                invite.status === 'accepted'
                  ? t('itemShareStatusResolvedLabel').replace(
                      '{sharedVerb}',
                      inviteeGender === 'male' ? 'משותף' : inviteeGender === 'female' ? 'משותפת' : 'משותף/ת',
                    )
                  : invite.status === 'declined'
                    ? t('itemShareStatusDeclinedLabel').replace(
                        '{declineVerb}',
                        inviteeGender === 'male' ? 'סירב' : inviteeGender === 'female' ? 'סירבה' : 'סירב/ה',
                      )
                    : t('itemShareStatusPendingLabel').replace(
                        '{waitingVerb}',
                        inviteeGender === 'male' ? 'ממתין' : inviteeGender === 'female' ? 'ממתינה' : 'ממתין/ה',
                      );
              return (
                <Text key={invite.id} className="text-sm" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
                  {name} — {statusLabel}
                </Text>
              );
            })}
          </View>
          {popoverIsPending && (
            <View className="mb-3 items-center rounded-xl border px-3 py-2.5" style={{ backgroundColor: '#EAF6FD', borderColor: '#BAE6FD', position: 'relative' }}>
              {popoverCountdown !== null && (
                <View
                  className="items-center rounded-full"
                  style={{ position: 'absolute', bottom: 8, left: 8, flexDirection: 'row', gap: 3, backgroundColor: colors.royalBlue, paddingHorizontal: 8, paddingVertical: 3 }}
                >
                  <Ionicons name="timer-outline" size={12} color="#FFFFFF" />
                  <Text className="text-[11px] font-bold text-white">{formatCountdown(popoverCountdown)}</Text>
                </View>
              )}
              <View className="w-full items-start" style={{ flexDirection: rowDirection, gap: 6 }}>
                <Ionicons name="alert-circle" size={18} color="#38BDF8" style={{ marginTop: 1 }} />
                <Text className="flex-1 text-xs leading-4" style={{ color: '#1B2430', textAlign: physicalReadingStart(isRTL) }}>
                  {t('itemSharePendingCancelNoticeMessage')}
                </Text>
              </View>
              <Pressable
                onPress={() => void handleCancelMyShareRequest()}
                disabled={cancellingShareRequest}
                className="mt-2.5 items-center rounded-lg border px-4 py-2"
                style={{ borderColor: colors.danger, opacity: cancellingShareRequest ? 0.6 : 1 }}
              >
                <Text className="text-sm font-semibold" style={{ color: colors.danger }}>
                  {t('cancelPendingRequestButton')}
                </Text>
              </Pressable>
            </View>
          )}
          {/* No resolved-state cancel action here anymore (2026-12-06) — an
              ALREADY-resolved-with-an-acceptance request now routes its own
              icon tap to the edit picker above instead of this popover at
              all (see editingShareItem's own comment), so this popover only
              ever opens for a still-PENDING request in practice; the title/
              per-invite labels above stay conditional anyway as a harmless
              safety net for the (timing-only) edge case where a request
              resolves in the instant between the tap and this render. */}
          <Pressable onPress={() => setStatusPopoverItem(null)} className="items-center rounded-lg bg-[#1B3FA8] py-3">
            <Text className="font-semibold text-white">{t('gotIt')}</Text>
          </Pressable>
        </View>
      </View>
    </Modal>
    <ErrorModal
      visible={cancelShareErrorMessage !== null}
      title={t('sharedItemsCancelFailedTitle')}
      message={cancelShareErrorMessage ?? ''}
      dismissLabel={t('gotIt')}
      onDismiss={() => setCancelShareErrorMessage(null)}
    />
  </>
  );
}

// Exported (2026-11-08) — reused as-is by bill-summary.tsx's own account/
// table/guest-name card, per explicit request to style it "like it's styled
// in ניהול חשבון" rather than approximate it with a different layout.
export function StripCell({ label, value, icon }: { label: string; value: string; icon?: keyof typeof Ionicons.glyphMap }) {
  const { isRTL } = useI18n();
  return (
    <View className="flex-1 items-center py-3">
      {/* Bumped from text-[11px] to text-sm (2026-11-10, explicit request)
          — shared by every screen that uses this cell (AccountScreen.tsx's
          own strip, bill-summary.tsx's account/table/guest-name strip), so
          the increase applies everywhere, not just one of them. */}
      <Text className="text-sm text-[#9CA3AF]" numberOfLines={1} adjustsFontSizeToFit style={{ textAlign: 'center' }}>
        {label}
      </Text>
      <View className="mt-1 items-center gap-1" style={{ flexDirection: visualRowDirection(isRTL) }}>
        <Text className="text-base font-semibold text-[#1B2430]">{value}</Text>
        {icon && <Ionicons name={icon} size={12} color="#9CA3AF" />}
      </View>
    </View>
  );
}

// ניהול חשבון (מוקאפים 10.1/10.2, 2026-10-10) — replaces the placeholder
// AccountTabBody that only ever showed the number strip + "coming soon".
// The strip itself, and its info modal, are untouched from that placeholder
// per explicit instruction — only wrapped with the new content around it.
//
// onRequestBillSummary (2026-11-29) — owned by OrderingScreen.tsx, not this
// screen itself. BillSummaryModal (app/bill-summary.tsx) already imports
// ParticipantsRow/StripCell FROM this file; importing it back here too
// would make the two files circularly depend on each other. OrderingScreen
// already imports both AccountScreen and BillSummaryModal with no such
// cycle, so it owns the open/close boolean and this screen just asks for it
// through a plain callback, same as any other "tell my parent" prop.
//
// participants/items (2026-11-30, explicit user request/usability finding)
// — also owned by OrderingScreen.tsx now, for the same reason: this screen
// used to run its own useAccountItems/useSessionParticipants instance that
// started fetching from scratch every time the account tab was entered
// (it fully unmounts/remounts on every tab switch, same conditional-render
// pattern as BillSummaryModal's own open/close), which visibly looked like
// the screen "rebuilding itself" each time. OrderingScreen now owns ONE
// long-lived instance of both hooks, shared with BillSummaryModal, so
// switching back to this tab shows already-fresh data instantly.
export function AccountScreen({
  onRequestBillSummary,
  participants,
  items,
  itemShareRequests,
  itemShareRequestByOrderItemId,
}: {
  onRequestBillSummary: () => void;
  participants: SessionParticipant[];
  items: AccountItem[];
  // "Split this item with table-mates" (2026-12-03) — lifted into
  // OrderingScreen.tsx alongside items/participants above, same "one
  // shared long-lived instance" reasoning. Money totals below don't read
  // these yet (that lands with calculate_participant_amount_due in Phase
  // 2) — for now they only drive the share icon's own state per item.
  itemShareRequests: ItemShareRequest[];
  itemShareRequestByOrderItemId: Map<string, ItemShareRequest>;
}) {
  const { t, isRTL } = useI18n();
  const rowDirection = visualRowDirection(isRTL);
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const clearTableSession = useTableSessionStore((s) => s.clearTableSession);
  const isBarTable = useTableSessionStore((s) => s.tableType === 'bar');
  // A bar session is shared by any number of unrelated diners (no capacity
  // cap, no relationship between them — see scan-qr/index.ts's own
  // comment), so "חשבון כללי" (everyone's items together) never applies to
  // it the way it does a real table of friends (2026-10-15, user decision):
  // always start on — and stay locked to — the personal view.
  const [subTab, setSubTab] = useState<AccountSubTab>(isBarTable ? 'personal' : 'general');
  const [infoOpen, setInfoOpen] = useState(false);
  // "Split this item with table-mates" — cancel/withdraw flow for the
  // consolidated shared-items section (2026-12-06, explicit user request;
  // narrowed to a single dish row 2026-12-07 — see SharedDishRow's own
  // comment).
  const [cancellingRow, setCancellingRow] = useState<SharedDishRow | null>(null);
  const [cancellingBusy, setCancellingBusy] = useState(false);
  const [cancelErrorMessage, setCancelErrorMessage] = useState<string | null>(null);
  // "Split this item with table-mates" multi-select (2026-12-06) — lifted up
  // from AccountItemsTable (2026-12-07, explicit user request: the floating
  // "X מנות נבחרו" confirm bar scrolled with the table and was easy to miss
  // below the fold). Owned here so the confirm bar below can render as a
  // true sibling of this screen's own ScrollView, inside its existing fixed
  // bottom panel — the only way to pin it to the screen regardless of scroll
  // position (RN's position:'absolute' doesn't escape a ScrollView's scroll
  // transform when nested as a child). Keyed by MergedAccountItem.id, same
  // as AccountItemsTable's own icon onPress below it toggles into this set.
  const [sharingItemIds, setSharingItemIds] = useState<Set<string>>(new Set());
  const [shareModalOpen, setShareModalOpen] = useState(false);
  const tableNumber = useTableSessionStore((s) => s.tableNumber);
  const sessionAccountNumber = useTableSessionStore((s) => s.sessionAccountNumber);
  const subAccountNumber = useTableSessionStore((s) => s.subAccountNumber);
  // The bar's personal "account" is its running pickup-ticket number
  // (0001-9999), not the usual random 6-digit sub_account_number — see
  // tableSessionStore.ts's own comment.
  const barTicketNumber = useTableSessionStore((s) => s.barTicketNumber);
  const personalAccountDisplay = isBarTable ? (barTicketNumber != null ? String(barTicketNumber).padStart(4, '0') : '—') : (subAccountNumber ?? '—');
  const reviewVerificationCode = useTableSessionStore((s) => s.reviewVerificationCode);
  const sessionId = useTableSessionStore((s) => s.sessionId);
  const participantId = useTableSessionStore((s) => s.participantId);

  // Real bug found live (2026-11-17, user report): a diner who already paid
  // and left (left_at set, by confirm-card-payment) kept showing up in this
  // screen's own avatar carousel as if still an active table-mate. Scoped
  // to just the carousel — AccountItemsTable below still gets the full,
  // unfiltered `participants` so a departed diner's own past order rows
  // keep resolving to their real name/avatar instead of "?".
  const activeParticipants = participants.filter((p) => p.leftAt === null);
  // "Split this item with table-mates" (2026-12-03/06/07) — every dish the
  // viewer is an ACCEPTED INVITEE on, grouped by orderer rather than by
  // request (2026-12-07, explicit follow-up user request) — the orderer's
  // own side no longer moves here either way (their item stays in the
  // regular table, see the icon's own render below for how that side shows
  // the same "actively shared" fact instead). Grouping by orderer, not
  // request, is what re-merges a dish that's been split into its own
  // independent request (see respond-to-item-share's resolveScopedRequest)
  // back into the SAME card as its sibling dish(es) from the same orderer
  // — from this diner's own point of view a split changes nothing about
  // dishes they haven't touched, so the display shouldn't fragment either.
  // Each row still merges its own request's underlying order_items by
  // dish, same as the regular table's own mergeAccountItems, so a dish
  // ordered more than once shows one row with a real quantity instead of
  // its name repeated.
  // Moved up from further below (unchanged otherwise) so sharedOrdererGroups
  // can read combinedGroupParticipantIds — see that useMemo's own new
  // containment-filter comment for why.
  const me = participants.find((p) => p.participantId === participantId);
  const billedToParticipantId = me?.billedToParticipantId ?? null;
  const groupAnchorId = billedToParticipantId ?? participantId;
  // Both memoized (2026-12-13) — a plain derived array/filter here gave
  // sharedOrdererGroups' own useMemo below a dependency that's a new array
  // reference every render, defeating its memoization entirely (caught by
  // eslint's react-hooks/exhaustive-deps).
  const billingGroupMembers = useMemo(
    () => participants.filter((p) => p.billedToParticipantId === groupAnchorId && p.leftAt === null),
    [participants, groupAnchorId],
  );
  const hasBillingGroup = billingGroupMembers.length > 0;
  const combinedGroupParticipantIds = useMemo(
    () => [groupAnchorId, ...billingGroupMembers.map((m) => m.participantId)],
    [groupAnchorId, billingGroupMembers],
  );

  const sharedOrdererGroups = useMemo(() => {
    const groups = new Map<string, SharedOrdererGroup>();
    // Real bug found live (2026-12-14, explicit user report): the
    // containment filter below used to check only group.ordererParticipantId
    // (see its own comment, now corrected) — on a 3+-party share this wrongly
    // ignores sibling invitees who never joined the group. partyIdsByOrderer
    // accumulates the REAL full party set per orderer's card — the orderer
    // plus every accepted invitee across every request merged into that
    // card (a dish split into multiple requests, per this memo's own
    // top-of-file comment, can merge several requests into one card) — so
    // the filter can require ALL of them, not just the orderer, to be in
    // the viewer's group.
    const partyIdsByOrderer = new Map<string, Set<string>>();
    for (const request of itemShareRequests) {
      if (request.status !== 'resolved') continue;
      const acceptedInvites = request.invites.filter((invite) => invite.status === 'accepted');
      if (acceptedInvites.length === 0) continue;
      const myInvite = acceptedInvites.find((invite) => invite.inviteeParticipantId === participantId);
      if (!myInvite) continue;
      const divisor = 1 + acceptedInvites.length;
      const requestItems = items.filter((item) => request.orderItemIds.includes(item.id));
      const dishRows: SharedDishRow[] = mergeAccountItems(requestItems).map((merged) => {
        const lineTotal = merged.unitPrice * merged.quantity;
        return {
          requestId: request.id,
          orderItemIds: merged.orderItemIds,
          dishName: merged.dishName,
          quantity: merged.quantity,
          unitPrice: merged.unitPrice,
          lineTotal,
          myShare: Math.round((lineTotal / divisor) * 100) / 100,
        };
      });
      const existing = groups.get(request.ordererParticipantId);
      if (existing) {
        existing.dishRows.push(...dishRows);
      } else {
        groups.set(request.ordererParticipantId, {
          ordererParticipantId: request.ordererParticipantId,
          otherLabel: participants.find((p) => p.participantId === request.ordererParticipantId)?.displayName ?? '?',
          dishRows,
        });
      }
      const partyIds = partyIdsByOrderer.get(request.ordererParticipantId) ?? new Set<string>();
      partyIds.add(request.ordererParticipantId);
      for (const invite of acceptedInvites) partyIds.add(invite.inviteeParticipantId);
      partyIdsByOrderer.set(request.ordererParticipantId, partyIds);
    }
    // Real bug found live (2026-12-12, explicit user report): a group
    // stayed in this list with an empty dishRows array once every dish it
    // ever held got cancelled on the restaurant's side — `items` (above)
    // already excludes cancelled order_items by design (useAccountItems.ts's
    // own comment: "this is a live running bill, not the ... audit
    // history"), so requestItems/dishRows for that request collapses to []
    // without this request itself ever leaving itemShareRequests. The
    // outer render only ever checked sharedOrdererGroups.length > 0, so the
    // now-empty card rendered anyway — a "פריטים משותפים" section with its
    // table header and caption but zero rows underneath.
    //
    // Real bug found live (2026-12-13, explicit user report): once this
    // diner and the orderer of a resolved share both end up in the SAME
    // even-split combined account (one of them added the other to their
    // personal account AFTER the share), this card kept showing the share
    // as if it were still a separate thing on top of the combined split —
    // "אין היגיון... אם שני החברים החליטו להתחלק על הכל שווה בשווה אז
    // החלוקה הזו ספציפית בטלה". It never is actually charged twice (the
    // combined group's own myShareOfCombined/AccountScreen's myPayableAmount
    // below already fold this participant's itemShareLocked into their real
    // payable total exactly once, group or no group — see
    // computeEffectiveAmountComponents's own comment) — this was a display-
    // only bug. bill-summary.tsx already excludes a share this same way via
    // its own containedItemShareLines (every other party already inside the
    // viewer's combinedGroupParticipantIds); this list never had the
    // equivalent check.
    //
    // Real bug found live (2026-12-14, explicit user report, live test):
    // the fix above wrongly assumed "ordererParticipantId is the only
    // 'other party' a card like this can have" — true only for a 2-party
    // share (orderer + 1 invitee). On a 3-party share (Dor orders a dish,
    // both Uri and Shimon accept), once Uri alone adds Dor to his personal
    // account, this check saw only "is Dor (the orderer) in my group?" —
    // yes — and hid the card from Uri's own table, even though Shimon,
    // still outside the group, has a live, un-contained obligation on the
    // exact same dish. Now checks partyIdsByOrderer's full accumulated set
    // (orderer + every accepted invitee, siblings included) instead of
    // just the orderer, matching bill-summary.tsx's own allOtherPartyIds fix
    // for the identical bug.
    return Array.from(groups.values()).filter((group) => {
      if (group.dishRows.length === 0) return false;
      const partyIds = partyIdsByOrderer.get(group.ordererParticipantId);
      return !(partyIds && Array.from(partyIds).every((id) => combinedGroupParticipantIds.includes(id)));
    });
  }, [itemShareRequests, items, participants, participantId, combinedGroupParticipantIds]);
  // Forced personal-only for a bar regardless of subTab state (defensive —
  // subTab is never actually set to 'general' for a bar since that tab
  // isn't rendered below, but this keeps the filter itself the single
  // source of truth rather than relying only on hidden UI). No longer
  // excludes a resolved-shared item (2026-12-06, explicit user request —
  // the orderer's own side keeps seeing it in this regular list; it never
  // excluded anything for an INVITEE in the first place, since this
  // filter only ever intersects with the viewer's OWN order_items).
  const personalItems = items.filter((i) => i.participantId === participantId);
  const visibleItems = isBarTable || subTab === 'personal' ? personalItems : items;

  // Mirrors AccountItemsTable's own mergeAccountItems(items) call one level
  // up — same input (visibleItems is exactly what's passed down as its
  // `items` prop below), so the resulting MergedAccountItem.id values match
  // exactly, which is all sharingItemIds needs to key off correctly.
  const mergedItemsForSharing = useMemo(() => mergeAccountItems(visibleItems), [visibleItems]);
  const selectedForSharing = mergedItemsForSharing.filter((item) => sharingItemIds.has(item.id));

  function toggleSharingSelection(itemId: string) {
    setSharingItemIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  }

  function closeShareModal() {
    setShareModalOpen(false);
    setSharingItemIds(new Set());
  }
  // Personal-scoped total reads computeEffectiveAmountDue (2026-12-06) —
  // a resolved share still prorates correctly even though the item stays
  // visible in visibleItems now too (computeEffectiveAmountDue is itself
  // the one source of truth for what's actually owed, independent of
  // which rows the UI happens to render it through). General tab keeps
  // its own plain whole-table sum, which isn't about any one person's
  // obligation.
  const total =
    isBarTable || subTab === 'personal'
      ? computeEffectiveAmountDue(items, participantId ?? '', itemShareRequests)
      : visibleItems.reduce((sum, i) => sum + i.unitPrice * i.quantity, 0);

  // Independent of subTab (2026-10-19, user request) — the bottom button's
  // own "can this diner leave with nothing owed" state is about *their*
  // personal balance specifically, not whichever total the table above
  // happens to be showing (viewing "חשבון כללי" with other participants'
  // unpaid items shouldn't make the button act as if this diner owes
  // something themselves). Reads computeEffectiveAmountDue for the same
  // reason as `total` above — a diner who shared away every item they
  // personally ordered, or who only owes a share of someone ELSE's item,
  // still has something real to pay.
  const personalTotal = computeEffectiveAmountDue(items, participantId ?? '', itemShareRequests);

  // "Split this item with table-mates" — cancel/withdraw (2026-12-06,
  // explicit user request: "אפשרות גם לבטל את השיתוף... ולחזור לחשבון
  // המקורי שלו"). Same action, same Edge Function, regardless of which
  // side is cancelling — respond-to-item-share itself branches on whether
  // the caller is the request's own orderer (reverts the whole share) or
  // an accepted invitee (withdraws just their own acceptance).
  async function handleConfirmCancelShare() {
    if (!cancellingRow || !sessionId || cancellingBusy) return;
    setCancellingBusy(true);
    // order_item_ids scopes this to just the ONE dish row being cancelled
    // (2026-12-07) — respond-to-item-share splits cancellingRow.requestId
    // first if it's still bundled with a sibling dish this diner hasn't
    // touched here, same as the orderer's own remove_invitees/add_invitees.
    const { error } = await supabase.functions.invoke('respond-to-item-share', {
      body: { session_id: sessionId, share_request_id: cancellingRow.requestId, action: 'cancel', order_item_ids: cancellingRow.orderItemIds },
    });
    setCancellingBusy(false);
    setCancellingRow(null);
    if (error) {
      setCancelErrorMessage(t('sharedItemsCancelFailedMessage'));
    }
    // On success the realtime update on item_share_invites/item_share_requests
    // drops this row out of sharedOrdererGroups — no local state to flip.
  }

  // Real consent flow (2026-11-17, explicit request): once this diner has
  // approved someone else's request to add them, THEIR "סגרו חשבון" button
  // here stops meaning "go pay" — tapping it now explains who's paying and
  // offers a way back to paying independently, instead of pushing
  // bill-summary for a bill that isn't this diner's own to settle anymore.
  //
  // Real bug found live (2026-11-25): that used to apply unconditionally —
  // the button stayed blocked even when the owner had picked an even split,
  // where the friend paying their own share (or either side completing the
  // one combined transaction) is exactly the point, not something to block.
  // billedToPayer.accountSplitMode is the owner's own live choice (synced
  // from bill-summary.tsx via set_account_split_mode) — only 'full' means
  // "someone else is covering this for me," so only that blocks the button;
  // 'even' (the default) sends this diner into bill-summary.tsx same as
  // anyone else, where it resolves and pays their own share of the SAME
  // combined group (see that screen's own groupAnchorId comment). me/
  // billedToParticipantId themselves now declared earlier, alongside
  // groupAnchorId/combinedGroupParticipantIds — see sharedOrdererGroups'
  // own comment for why.
  const billedToPayer = billedToParticipantId ? (participants.find((p) => p.participantId === billedToParticipantId) ?? null) : null;
  const billedToSomeoneInFullMode = billedToParticipantId !== null && billedToPayer?.accountSplitMode === 'full';

  // Real feature (2026-11-30, explicit user request/usability finding): the
  // bottom button's own badge used to show `total` — on the "חשבון כללי" tab
  // that's literally everyone's combined order at the WHOLE table (a much
  // bigger number than this diner's own payment), and random-user testing
  // found diners read it as "this is what I'm about to pay" the moment it
  // sat on top of the pay/close-account button. Mirrors bill-summary.tsx's
  // exact formulas (see its own groupAnchorId/combinedSubtotal/
  // effectiveSplitMode comments) so the two screens never show two
  // different "what you'll actually pay" numbers for the same diner —
  // groupAnchorId is the account OWNER either way (this diner's own
  // billedToParticipantId when they're a dependent, or just themselves),
  // and effectiveSplitMode reads whichever side's own synced
  // account_split_mode actually applies (billedToPayer's for a dependent,
  // this diner's own for an owner/solo diner). groupAnchorId/
  // billingGroupMembers/hasBillingGroup/combinedGroupParticipantIds
  // themselves now declared earlier too, same reason.
  // Real correction (2026-12-09, explicit user request, live report): this
  // used to be a raw items.reduce — every member's FULL unitPrice*quantity,
  // with zero item-share awareness — the exact same bug bill-summary.tsx's
  // own combinedSubtotal/otherGroupMembers already went through earlier the
  // same day (see those comments). A locked item-share with someone OUTSIDE
  // this billing group (Uri's own bread with Dor) silently inflated what
  // Shimon saw himself about to pay (240.5 instead of the real 228.5).
  // combinedPoolable mirrors bill-summary.tsx's own identical variable
  // exactly: the group's own pool, split evenly; each member's own locked
  // amount (in either direction) is added back only to THAT member, never
  // pooled. combinedGroupSubtotal keeps its own old meaning (the TRUE full
  // combined total, every member's own locked amount included) — still
  // correct and still needed for 'full' mode below, where the owner really
  // is covering everyone's whole bill, locked amounts included.
  const myComponents = computeEffectiveAmountComponents(items, participantId ?? '', itemShareRequests);
  const combinedGroupComponents = hasBillingGroup
    ? combinedGroupParticipantIds.map((id) => computeEffectiveAmountComponents(items, id ?? '', itemShareRequests))
    : [myComponents];
  const combinedPoolable = combinedGroupComponents.reduce((sum, c) => sum + c.poolable, 0);
  const combinedLockedTrue = combinedGroupComponents.reduce((sum, c) => sum + c.itemShareLocked, 0);
  const combinedGroupSubtotal = hasBillingGroup ? combinedPoolable + combinedLockedTrue : personalTotal;
  const myShareOfCombined = hasBillingGroup ? combinedPoolable / combinedGroupParticipantIds.length + myComponents.itemShareLocked : personalTotal;
  const effectiveSplitMode: 'even' | 'full' = billedToParticipantId ? (billedToPayer?.accountSplitMode ?? 'even') : (me?.accountSplitMode ?? 'even');
  // What this diner will actually pay once they tap the button below, shown
  // identically on BOTH tabs (2026-11-30, explicit user request) — their own
  // even-split share once a billing group exists under 'even' mode, or just
  // their own order when there's no group at all. Real bug found live
  // (2026-11-30): an OWNER who picked 'full' themselves used to still fall
  // back to personalTotal here — showing only their own order's amount, as
  // if they had no group at all, even though they'd just committed to
  // paying the WHOLE combined bill (own + every added friend's order).
  // billedToSomeoneInFullMode above already diverts a DEPENDENT whose owner
  // is in 'full' mode to a completely different button/branch before this
  // value is ever rendered, so the remaining 'full' case reaching here is
  // always the owner themselves — combinedGroupSubtotal is their real
  // payable amount.
  const myPayableAmount = !hasBillingGroup ? personalTotal : effectiveSplitMode === 'even' ? myShareOfCombined : combinedGroupSubtotal;

  // Real bug found live (2026-12-23, account #392089): a dependent added to
  // an even split who never ordered anything personally (Uri ordered the
  // shared dish himself, quantity 2, "for both of us") kept hasNothingToPay
  // based on personalTotal alone — true for them (0) even once joining the
  // split gave them a real 117 ₪ share — so the button offered "סיום ביקור"
  // instead of "בקשו חשבון" despite the badge beside it (myPayableAmount)
  // already showing the correct amount. Explicit user request: the action
  // must follow the same number the badge displays, not a separate,
  // narrower total. hasNothingToPay now reads myPayableAmount — which
  // already folds in personalTotal for a diner with no billing group at
  // all, so a genuinely independent account with no orders is unaffected.
  const hasNothingToPay = myPayableAmount === 0;

  // "End visit without an order" flow (2026-10-19, user request): confirm
  // → pick a reason → personalized success — see leave-session Edge
  // Function for the real server-side action and its own zero-orders
  // guard (never trust this screen's own hasNothingToPay alone for
  // something that ends a diner's presence at the table).
  const [endVisitConfirmOpen, setEndVisitConfirmOpen] = useState(false);
  const [endVisitReasonOpen, setEndVisitReasonOpen] = useState(false);
  const [endVisitBusy, setEndVisitBusy] = useState(false);
  const [endVisitDoneOpen, setEndVisitDoneOpen] = useState(false);
  const [endVisitErrorMessage, setEndVisitErrorMessage] = useState<string | null>(null);
  const myFirstName = participants.find((p) => p.participantId === participantId)?.displayName.trim().split(/\s+/)[0] || null;

  async function handleEndVisitReasonConfirm(reason: string, reasonOther: string | null) {
    if (!sessionId || endVisitBusy) return;
    setEndVisitBusy(true);
    const { error } = await supabase.functions.invoke('leave-session', {
      body: { session_id: sessionId, reason, reason_other: reasonOther },
    });
    setEndVisitBusy(false);
    if (error) {
      const code = await extractFunctionErrorCode(error);
      setEndVisitReasonOpen(false);
      setEndVisitErrorMessage(
        code === 'HAS_PENDING_ORDERS'
          ? t('endVisitHasPendingOrdersMessage')
          : code === 'HAS_UNPAID_BALANCE'
            ? t('endVisitHasUnpaidBalanceMessage')
            : t('endVisitFailedMessage'),
      );
      return;
    }
    setEndVisitReasonOpen(false);
    setEndVisitDoneOpen(true);
  }

  function handleEndVisitDone() {
    setEndVisitDoneOpen(false);
    clearTableSession();
    router.replace('/profile');
  }

  const infoRows: {
    labelKey: 'accountStripTableLabel' | 'accountStripGeneralLabel' | 'personalAccountNumberLabel' | 'lockedReviewCodeLabel';
    explanationKey: 'accountInfoTableExplanation' | 'accountInfoGeneralExplanation' | 'personalAccountNumberExplanation' | 'lockedReviewCodeExplanation';
  }[] = [
    { labelKey: 'accountStripTableLabel', explanationKey: 'accountInfoTableExplanation' },
    // Dropped on the personal tab (2026-12-06, explicit user request) — the
    // strip itself no longer shows "חשבון כללי" there (replaced by the
    // diner's own name, see the strip's own comment above), so explaining a
    // number this view doesn't even display would be confusing.
    ...(subTab === 'general' ? [{ labelKey: 'accountStripGeneralLabel' as const, explanationKey: 'accountInfoGeneralExplanation' as const }] : []),
    { labelKey: 'personalAccountNumberLabel', explanationKey: 'personalAccountNumberExplanation' },
    { labelKey: 'lockedReviewCodeLabel', explanationKey: 'lockedReviewCodeExplanation' },
  ];

  return (
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <ParticipantsRow participants={activeParticipants} />

      {/* The general/personal toggle itself is meaningless for a bar — only
          personal ever applies (see isBarTable comments above) — so it's
          hidden entirely rather than shown with one dead/disabled option. */}
      {!isBarTable && (
      <View className="border-b bg-white" style={{ flexDirection: rowDirection, borderColor: colors.border }}>
        {(
          // Order matters: first JSX child renders rightmost via
          // visualRowDirection (real bug 2026-10-27: native RTL mirroring
          // alone can't be trusted — see i18n.tsx). User request 2026-10-10:
          // "חשבון אישי" on the right.
          [
            { key: 'personal' as const, labelKey: 'personalAccountTab' as const, icon: 'receipt-outline' as const },
            { key: 'general' as const, labelKey: 'generalAccountTab' as const, icon: 'reader-outline' as const },
          ]
        ).map((tab) => {
          const active = subTab === tab.key;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setSubTab(tab.key)}
              className="flex-1 items-center justify-center gap-1.5 py-3"
              style={{ flexDirection: rowDirection, borderBottomWidth: active ? 2 : 0, borderColor: colors.royalBlue }}
            >
              <Ionicons name={tab.icon} size={16} color={active ? colors.royalBlue : '#9CA3AF'} />
              <Text className="text-sm font-semibold" style={{ color: active ? colors.royalBlue : '#9CA3AF' }}>
                {t(tab.labelKey)}
              </Text>
            </Pressable>
          );
        })}
      </View>
      )}

      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 24 }}>
        <View className="px-4 pt-4">
          <View className="overflow-hidden rounded-xl bg-white" style={{ borderColor: colors.border, borderWidth: 1 }}>
            <View className="items-center justify-end px-3 pt-2" style={{ flexDirection: rowDirection }}>
              <Pressable
                onPress={() => setInfoOpen(true)}
                hitSlop={10}
                className="h-6 w-6 items-center justify-center rounded-full"
                style={{ backgroundColor: '#38BDF8' }}
              >
                <Ionicons name="information-outline" size={14} color="#FFFFFF" />
              </Pressable>
            </View>
            <View className="items-stretch px-1 pb-3" style={{ flexDirection: rowDirection }}>
              {/* Personal tab only (2026-12-06, explicit user request —
                  includes a bar, which is always subTab 'personal': see
                  isBarTable above): the diner's own name is more useful to
                  see at a glance than "חשבון כללי" while looking at their
                  OWN items specifically, so it takes that slot's position
                  (first) and "חשבון כללי" itself is dropped from view here
                  (it stays exactly as before on the 'general' tab, where a
                  combined account number is actually relevant). */}
              {subTab === 'personal' ? (
                <StripCell label={t('accountStripNameLabel')} value={myFirstName ?? '—'} />
              ) : (
                <StripCell label={t('accountStripTableLabel')} value={tableNumber ?? '—'} />
              )}
              <View className="w-px" style={{ backgroundColor: colors.border }} />
              {subTab === 'personal' ? (
                <StripCell label={t('accountStripTableLabel')} value={tableNumber ?? '—'} />
              ) : (
                <StripCell label={t('accountStripGeneralLabel')} value={sessionAccountNumber ?? '—'} />
              )}
              <View className="w-px" style={{ backgroundColor: colors.border }} />
              <StripCell label={t('accountStripPersonalLabel')} value={personalAccountDisplay} />
              <View className="w-px" style={{ backgroundColor: colors.border }} />
              <StripCell label={t('accountStripCodeLabel')} value={reviewVerificationCode ?? '—'} icon="lock-closed" />
            </View>
          </View>
        </View>

        <View className="mt-4 px-4">
          <AccountItemsTable
            scope={subTab}
            items={visibleItems}
            participants={participants}
            sessionId={sessionId}
            viewerParticipantId={participantId}
            itemShareRequestByOrderItemId={itemShareRequestByOrderItemId}
            sharingItemIds={sharingItemIds}
            onToggleSharing={toggleSharingSelection}
          />
        </View>

        {/* Consolidated shared-items area (2026-12-03, explicit user request:
            "כל המנות השיתופיות או השתייה יוצגו בטאב החשבון האישי מאזור
            מרוכז") — below the regular table now, not above it (2026-12-06,
            explicit user request). Invitee-only (see sharedOrdererGroups'
            own comment) — grouped by orderer (2026-12-07), so a dish that's
            been split into its own independent request (a per-dish cancel
            on a SIBLING dish, see respond-to-item-share's own
            resolveScopedRequest) still shows in the SAME card as every
            other dish shared by that same person, not a separate one.
            Within one card: a real table, one row per distinct dish
            (merged by quantity, same as the regular table's own
            mergeAccountItems — a dish ordered twice is one row with
            quantity 2, not listed twice), each with its own full price,
            this diner's own prorated share of it, and its own cancel
            column — withdrawing from one dish never touches any other
            dish in the same card, even if they currently still share one
            underlying request behind the scenes. Personal-tab/bar only,
            same scoping as the regular list. */}
        {(isBarTable || subTab === 'personal') && sharedOrdererGroups.length > 0 && (
          <View className="mt-4 px-4">
            <Text className="mb-2 text-sm font-bold" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
              {t('sharedItemsSectionTitle')}
            </Text>
            <View style={{ gap: 12 }}>
              {sharedOrdererGroups.map((group) => (
                <View key={group.ordererParticipantId} className="overflow-hidden rounded-xl bg-white" style={{ borderColor: colors.border, borderWidth: 1 }}>
                  <Text className="px-4 pt-3 text-xs" style={{ color: colors.textMuted, textAlign: physicalReadingStart(isRTL) }}>
                    {/* Real fix (2026-12-08, explicit user request): gendered
                        from the orderer's own real gender, not a hardcoded
                        slash-notation placeholder — see sharedItemsFromLabel's
                        own comment in translations.ts. */}
                    {t('sharedItemsFromLabel')
                      .replace(
                        '{sharedVerb}',
                        (() => {
                          const gender = participants.find((p) => p.participantId === group.ordererParticipantId)?.gender;
                          return gender === 'male' ? 'שותף' : gender === 'female' ? 'שותפה' : 'שותף/ה';
                        })(),
                      )
                      .replace('{name}', group.otherLabel)}
                  </Text>
                  <View className="mt-2 border-b px-4 py-2" style={{ flexDirection: rowDirection, borderColor: colors.border, backgroundColor: '#E6E6E6' }}>
                    <Text className="text-[11px] font-bold" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL), flex: 1.6 }}>
                      {t('accountColumnDescription')}
                    </Text>
                    <Text className="text-center text-[11px] font-bold" style={{ color: colors.ink, flex: 0.5 }}>
                      {t('accountColumnQuantity')}
                    </Text>
                    <Text className="text-center text-[11px] font-bold" style={{ color: colors.ink, flex: 0.9 }}>
                      {t('sharedItemsFullPriceLabel')}
                    </Text>
                    <Text className="text-center text-[11px] font-bold" style={{ color: colors.ink, flex: 0.9 }}>
                      {t('sharedItemsMyShareLabel')}
                    </Text>
                    {/* Cancel action's own empty header cell (2026-12-06,
                        explicit user request: "its own column, with the
                        app's own design lines — a red frame around it"),
                        same width as the real button each row below
                        renders in its place — no label, an action column
                        rather than a data column, same convention as the
                        regular table's own share-icon column. */}
                    <View style={{ width: 64 }} />
                  </View>
                  {group.dishRows.map((row, i) => (
                    <View
                      key={`${row.requestId}-${i}`}
                      className="items-center px-4 py-2.5"
                      style={{ flexDirection: rowDirection, borderColor: colors.border, borderBottomWidth: i < group.dishRows.length - 1 ? 1 : 0 }}
                    >
                      <Text className="text-sm" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL), flex: 1.6 }}>
                        {row.dishName}
                      </Text>
                      <Text className="text-center text-sm" style={{ color: colors.ink, flex: 0.5 }}>
                        {row.quantity}
                      </Text>
                      <Text className="text-center text-sm" style={{ color: colors.ink, flex: 0.9 }} numberOfLines={1} adjustsFontSizeToFit>
                        ₪{formatPrice(row.lineTotal)}
                      </Text>
                      <Text className="text-center text-sm font-bold" style={{ color: colors.ink, flex: 0.9 }} numberOfLines={1} adjustsFontSizeToFit>
                        ₪{formatPrice(row.myShare)}
                      </Text>
                      {/* Per-dish-row cancel (2026-12-07, explicit follow-up
                          request — this used to open the same confirm for
                          every row in the card; now it's scoped to just
                          THIS row's own requestId/orderItemIds, splitting a
                          still-bundled request server-side if needed, same
                          as the sender's own per-dish icon). Own column,
                          same bordered-danger-button convention as the
                          pending-share "!" notice's own cancel button
                          above. */}
                      <View style={{ width: 64, alignItems: 'center' }}>
                        <Pressable
                          onPress={() => setCancellingRow(row)}
                          hitSlop={6}
                          className="items-center justify-center rounded-lg border px-1.5 py-1.5"
                          style={{ borderColor: colors.danger }}
                        >
                          <Text className="text-center text-[10px] font-semibold" style={{ color: colors.danger }}>
                            {t('sharedItemsCancelButton')}
                          </Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}
                </View>
              ))}
            </View>
          </View>
        )}
      </ScrollView>

      <ConfirmModal
        visible={cancellingRow !== null}
        title={t('sharedItemsCancelConfirmTitle')}
        message={cancellingRow ? t('sharedItemsCancelConfirmMessageInvitee') : ''}
        cancelLabel={t('back')}
        confirmLabel={t('sharedItemsCancelButton')}
        danger
        onCancel={() => setCancellingRow(null)}
        onConfirm={() => void handleConfirmCancelShare()}
      />
      <ErrorModal
        visible={cancelErrorMessage !== null}
        title={t('sharedItemsCancelFailedTitle')}
        message={cancelErrorMessage ?? ''}
        dismissLabel={t('gotIt')}
        onDismiss={() => setCancelErrorMessage(null)}
      />
      {shareModalOpen && sessionId && participantId && (
        <ItemSharePickerModal
          visible
          onClose={closeShareModal}
          sessionId={sessionId}
          orderItemIds={selectedForSharing.flatMap((item) => item.orderItemIds)}
          itemLabel={selectionLabel(selectedForSharing, t)}
          multiple={selectedForSharing.length > 1}
          participants={participants}
          viewerParticipantId={participantId}
        />
      )}

      {/* Unified bottom panel (2026-10-10 redesign) — call-waiter trigger,
          the current total, the service-fee disclaimer, and the "הזמינו
          חשבון" CTA all live in one block, no separate background/border
          from the screen (kept from the previous round: colors.background,
          no border-top). */}
      <View className="px-4 pt-3" style={{ backgroundColor: colors.background, paddingBottom: insets.bottom + 16 }}>
        {/* Pending multi-select confirm bar (2026-12-07, explicit user
            request — moved here, out of AccountItemsTable's own scrollable
            content, so it's impossible to miss: this whole panel is
            already a fixed sibling of the screen's ScrollView, never
            affected by scroll position, exactly like the pay button below
            it. Only the explicit "המשך"/Continue tap opens the picker, so
            selecting a second or third dish doesn't get interrupted by an
            early popup. */}
        {sharingItemIds.size > 0 && (
          <View
            className="mb-3 items-center rounded-xl border px-4 py-3"
            style={{ flexDirection: rowDirection, gap: 10, backgroundColor: colors.successSoft, borderColor: colors.success }}
          >
            <Text className="flex-1 text-sm font-semibold" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
              {t('itemShareSelectionCountLabel').replace('{count}', String(sharingItemIds.size))}
            </Text>
            <Pressable onPress={() => setSharingItemIds(new Set())} className="items-center rounded-lg border px-3 py-2" style={{ borderColor: colors.border }}>
              <Text className="text-sm font-semibold" style={{ color: colors.ink }}>
                {t('cancel')}
              </Text>
            </Pressable>
            <Pressable onPress={() => setShareModalOpen(true)} className="items-center rounded-lg px-4 py-2" style={{ backgroundColor: colors.success }}>
              <Text className="text-sm font-semibold text-white">{t('continueLabel')}</Text>
            </Pressable>
          </View>
        )}
        {/* The total used to live in this row too (2026-11-10, user
            request: moved into the button below instead, as a white
            counter-style badge) — this row is now only the call-waiter
            trigger, so it's skipped entirely at the bar, where that trigger
            never renders either.
            Real feature (2026-11-30, explicit user request): on the "חשבון
            כללי" tab specifically, the whole table's own combined total
            (extracted off the button below — see myPayableAmount's own
            comment) reappears here instead, mirrored on the opposite side
            of this same row from the call-waiter trigger — a genuinely
            symmetric line, not a new row of its own. justify-content
            switches to 'space-between' only once there are really two
            things to split across the row; on "חשבון אישי" it stays
            'flex-end' so the trigger sits exactly where it always has. */}
        {!isBarTable && (
          <View
            className="items-center"
            style={{ flexDirection: rowDirection, justifyContent: subTab === 'general' ? 'space-between' : 'flex-end' }}
          >
            {subTab === 'general' && (
              // Emphasized (2026-11-30, explicit user request, follow-up) —
              // the label bumped to font-semibold and the amount itself
              // bumped to text-lg + colors.royalBlue, the same "this is a
              // real figure" weight/color the button's own badge number
              // uses, so this line reads as a genuine total and not a
              // throwaway caption next to the call-waiter trigger.
              <View className="items-center" style={{ flexDirection: rowDirection, gap: 6 }}>
                <Text className="text-sm font-semibold" style={{ color: colors.ink }}>
                  {t('accountGeneralTotalLabel')}
                </Text>
                <View className="items-center" style={{ flexDirection: rowDirection, gap: 4 }}>
                  <Text className="text-lg font-bold" style={{ color: colors.royalBlue }}>
                    {formatAmount(total)}
                  </Text>
                  <Text className="text-lg font-bold" style={{ color: colors.royalBlue }}>
                    ₪
                  </Text>
                </View>
              </View>
            )}
            <CallWaiterInlineTrigger />
          </View>
        )}
        {/* Plain static label, always shown, no conditional logic at all
            (2026-10-19, user request — explicitly not gated on balance or
            order history, unlike every earlier version of this line).
            Centered, not right-aligned, per explicit request (2026-10-28). */}
        <Text className="mb-1 text-xs leading-4 text-center" style={{ color: colors.ink }}>
          {t('endVisitFreeTooltip')}
        </Text>

        {/* minHeight 48, not py-4 (2026-10-11, user request, follow-up: an
            interim py-3 then py-2 still didn't actually match the cart-
            summary bar's thickness — padding alone can't, since this
            button's text-lg label sits taller than that bar's text-sm one;
            an explicit shared height is what makes them line up) — matches
            CartBarInlineTrigger/placeOrderButton (MenuBrowser.tsx) exactly.
            The total (2026-11-10, user request) sits in here as a white
            counter-style badge, same shape as CartBarInlineTrigger's own
            item-count badge — absolutely positioned on the physical left
            (hardcoded `left`, not a logical start/end prop — see i18n.tsx's
            own comment on why those are unreliable here) so the label stays
            truly centered in the button instead of sharing a flex row with
            it (2026-11-10, user correction: justify-between pushed the
            label off-center). Badge text color matches the button's own
            background (colors.royalBlue), not green, per explicit request. */}
        <Pressable
          // Temporary stand-in for Stage 6's real payment flow (2026-11-08,
          // explicit user request): pushes the real bill-summary screen —
          // see that screen's own top comment — instead of a plain "coming
          // soon" modal, which used to render here unconditionally.
          // Real consent flow (2026-11-17, widened 2026-11-30 per explicit
          // user request) — once billedToSomeoneInFullMode is true, this
          // diner approved someone else paying everything for them; tapping
          // the button now opens bill-summary.tsx itself (same screen as the
          // normal pay flow), which already has its own complete
          // ownerCoversInFull notice + "cancel and pay myself" button for
          // exactly this state — no need for a second, separate explanation
          // modal here that duplicated a subset of it.
          onPress={() => {
            if (billedToSomeoneInFullMode) {
              onRequestBillSummary();
              return;
            }
            hasNothingToPay ? setEndVisitConfirmOpen(true) : onRequestBillSummary();
          }}
          className="items-center justify-center rounded-xl"
          style={
            billedToSomeoneInFullMode
              ? // Real bug found live (2026-11-25): a flat opacity-0.5 on the
                // SAME blue button read as plainly disabled, not "tap for an
                // explanation" — switched to this app's own established
                // informational style instead (light fill, royalBlue border +
                // text + a real information icon, same language as this
                // screen's own "!" info buttons elsewhere), at full opacity.
                { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.royalBlue, minHeight: 48, flexDirection: rowDirection, gap: 8 }
              : { backgroundColor: colors.royalBlue, minHeight: 48 }
          }
        >
          {billedToSomeoneInFullMode && <Ionicons name="information-circle" size={20} color={colors.royalBlue} />}
          <Text className="text-lg font-semibold" style={{ color: billedToSomeoneInFullMode ? colors.royalBlue : '#FFFFFF' }}>
            {t(billedToSomeoneInFullMode ? 'billedToSomeoneElseButton' : hasNothingToPay ? 'endVisitButton' : 'requestBillButton')}
          </Text>
          {/* top:0/bottom:0 (2026-11-10, user report) stretched this to the
              button's full 48px height instead of a compact chip — a fixed
              height + top:'50%'/marginTop:-half is the deterministic RN way
              to center an absolutely-positioned element without stretching
              it to fill its positioned ancestor.
              Real bug found live (2026-11-25): this badge used to render
              unconditionally and "crushed" into the long billedToSomeoneElse
              text on the physical left — there's nothing for THIS diner to
              pay while someone else covers it in full, so the badge (and its
              overlap risk) is simply skipped in that state instead of
              fighting the text for room.
              Value is myPayableAmount, not total (2026-11-30, explicit user
              request/usability finding) — see that const's own comment: on
              "חשבון כללי" this used to show the WHOLE TABLE's combined
              order, which random-user testing showed diners misread as "the
              amount I'm about to pay" the moment it sat on this exact
              button. Same value now on both tabs, so pressing this button
              never shows a bigger number than what it actually charges. */}
          {!billedToSomeoneInFullMode && (
          <View
            className="items-center justify-center rounded-full bg-white px-3"
            style={{ position: 'absolute', left: 12, top: '50%', height: 24, marginTop: -12 }}
          >
            {/* Split into two Text runs with a gap, not a literal "₪
                {price}" space (2026-11-10, user request for spacing) — same
                real bidi bug CartBarInlineTrigger's own price already hit
                and fixed this exact way (see its comment): a space
                character between ₪ and the number lets the bidi algorithm
                reorder them wrong. Number first in source, ₪ second. */}
            <View className="items-center" style={{ flexDirection: rowDirection, gap: 4 }}>
              <Text className="text-base font-bold" style={{ color: colors.royalBlue }}>
                {formatAmount(myPayableAmount)}
              </Text>
              <Text className="text-base font-bold" style={{ color: colors.royalBlue }}>
                ₪
              </Text>
            </View>
          </View>
          )}
          {/* Combined-account signal (2026-11-30, explicit user request,
              replaces an earlier text-notice attempt the user found visually
              off) — a plain people glyph, no background, mirrored on the
              button's OTHER physical side from the amount badge above
              (`right: 12`, not `left` — hardcoded physical, same reasoning
              as that badge's own comment on why start/end props aren't used
              here), white like the button's own label text. Shown whenever
              myPayableAmount reflects more than just this diner's own raw
              order — a combined account, whether split evenly (their own
              share) or this diner is the owner covering the whole thing in
              'full' mode (real bug found live 2026-11-30: this used to be
              gated to 'even' only, so an owner in 'full' mode got neither
              the right total NOR this icon — see myPayableAmount's own
              comment, same underlying fix). billedToSomeoneInFullMode above
              already diverts a dependent covered by someone else to a
              completely different branch before this renders. */}
          {hasBillingGroup && (
            <View style={{ position: 'absolute', right: 12, top: '50%', height: 24, marginTop: -12, justifyContent: 'center' }}>
              <Ionicons name="people" size={22} color="#FFFFFF" />
            </View>
          )}
        </Pressable>
      </View>

      <ConfirmModal
        visible={endVisitConfirmOpen}
        title={t('endVisitConfirmTitle')}
        message={t('endVisitConfirmMessage')}
        cancelLabel={t('endVisitConfirmBackButton')}
        confirmLabel={t('endVisitConfirmContinueButton')}
        onCancel={() => setEndVisitConfirmOpen(false)}
        onConfirm={() => {
          setEndVisitConfirmOpen(false);
          setEndVisitReasonOpen(true);
        }}
      />

      <EndVisitReasonModal
        visible={endVisitReasonOpen}
        busy={endVisitBusy}
        onBack={() => setEndVisitReasonOpen(false)}
        onConfirm={handleEndVisitReasonConfirm}
      />

      <Modal visible={endVisitDoneOpen} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={handleEndVisitDone}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-sm items-center rounded-2xl bg-white p-5">
            <View className="mb-3 h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: colors.successSoft }}>
              <Ionicons name="checkmark" size={26} color={colors.success} />
            </View>
            <Text className="mb-2 text-center text-lg font-bold text-[#1B2430]">
              {myFirstName ? `${t('endVisitDoneGreetingPrefix')}${myFirstName}!` : t('endVisitDoneGreetingFallback')}
            </Text>
            <Text className="mb-5 text-center text-sm leading-5 text-[#6E6A61]">{t('endVisitDoneMessage')}</Text>
            <Pressable onPress={handleEndVisitDone} className="w-full items-center rounded-lg py-3" style={{ backgroundColor: colors.royalBlue }}>
              <Text className="font-semibold text-white">{t('gotIt')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <ErrorModal
        visible={endVisitErrorMessage !== null}
        title={t('endVisitFailedTitle')}
        message={endVisitErrorMessage ?? ''}
        dismissLabel={t('gotIt')}
        onDismiss={() => setEndVisitErrorMessage(null)}
      />

      <Modal visible={infoOpen} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => setInfoOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-sm rounded-2xl bg-white p-5">
            {/* Real bug (2026-10-28): plain full-width Texts, same
                textAlign:'auto' issue found across the rest of the app —
                see i18n.tsx's physicalReadingStart comment. */}
            <Text className="mb-4 text-lg font-bold text-[#1B2430]" style={{ textAlign: physicalReadingStart(isRTL) }}>
              {t('accountInfoModalTitle')}
            </Text>
            {infoRows.map((row, i) => (
              <View key={row.labelKey} className={i > 0 ? 'mt-3.5' : ''}>
                <Text className="text-sm font-semibold text-[#1B2430]" style={{ textAlign: physicalReadingStart(isRTL) }}>
                  {t(row.labelKey)}
                </Text>
                <Text className="mt-0.5 text-xs leading-5 text-[#6E6A61]" style={{ textAlign: physicalReadingStart(isRTL) }}>
                  {t(row.explanationKey)}
                </Text>
              </View>
            ))}
            <Pressable onPress={() => setInfoOpen(false)} className="mt-5 items-center rounded-lg py-3" style={{ backgroundColor: colors.royalBlue }}>
              <Text className="font-semibold text-white">{t('closeModal')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}
