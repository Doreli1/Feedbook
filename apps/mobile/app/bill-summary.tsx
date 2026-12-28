import { useEffect, useRef, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import * as LocalAuthentication from 'expo-local-authentication';
import { AppHeader, HeaderBackButton, HeaderMailIcon, HeaderMenu } from '../src/components/AppHeader';
import { FeedbookWordmark } from '../src/components/FeedbookWordmark';
import { ErrorModal } from '../src/components/ErrorModal';
import { ConfirmModal } from '../src/components/ConfirmModal';
import { CallWaiterModals, useCallWaiter } from '../src/components/CallWaiterButton';
import { ParticipantsRow, StripCell } from '../src/components/account/AccountScreen';
import { useAccountItems, type AccountItem } from '../src/components/account/useAccountItems';
import { useSessionParticipants, type SessionParticipant } from '../src/components/account/useSessionParticipants';
import { useItemShares, type ItemShareRequest } from '../src/components/account/useItemShares';
import { extractFunctionErrorCode } from '../src/lib/functionError';
import { goBackOrHome } from '../src/lib/goBackOrHome';
import { useI18n, visualRowDirection, physicalReadingStart } from '../src/lib/i18n';
import {
  computeEffectiveAmountComponents,
  computeItemShareLines,
  findSharesVoidedByContainment,
  hasUnresolvedItemShare,
  type ItemShareLine,
} from '../src/lib/itemShareMath';
import { formatPrice } from '../src/lib/formatPrice';
import { supabase } from '../src/lib/supabase';
import { useTableSessionStore } from '../src/lib/tableSessionStore';
import { formatCountdown, useCountdownSeconds } from '../src/lib/useCountdownSeconds';
import { colors } from '../src/theme';

// Bill summary — real mockup supplied 2026-11-08, revised the same day after
// a first round of feedback (card/avatar styling parity with AccountScreen,
// rectangular split button, a real tip card instead of a flat service-fee
// line, card-brand wording, symmetric payment-preference rows, and a real
// waiter-call trigger on "מזומן"). Temporary, explicit stand-in for Stage
// 6's real payment flow (per the diner-app owner's own framing: "להגדיר
// זמנית... כדימוי לסגירת חשבון הכוללת ביצוע תשלום"), so the rest of the
// manual QA checklist can exercise a close-the-bill path without waiting on
// real payment integration. Pushed from AccountScreen.tsx's "סגרו חשבון"
// button (in place of the earlier plain "coming soon" modal) whenever this
// diner has a real personal balance to pay.
//
// Two pieces are honest placeholders, not hidden gaps (same "show the
// real state, don't fake what isn't built" approach as add-participants.tsx):
// the SMS-receipt checkbox is local UI state only — no real SMS sending; and
// the card-on-file label below (billSummaryCardLabel) is a fixed placeholder
// string, not read from any real stored-payment-method record — nothing
// like that exists anywhere in this schema yet (checked repo-wide), so
// there is nothing real to source it from until Stage 6 defines one. The
// bottom "בצעו תשלום" button is the one real trigger either way (2026-11-08,
// explicit correction — selecting "מזומן" used to fire the waiter call by
// itself; the radio is now a plain selection, nothing more): with "כרטיס
// אשראי" selected it calls confirm-card-payment (2026-11-09 — used to call
// plain close-session, a real gap: that never wrote any real payment
// record, so the account's own status on the Web Admin side never actually
// became "שולם" — see confirm-card-payment/index.ts's own comment for the
// full diagnosis); with "מזומן" selected it instead fires a real
// call-waiter request carrying this account's own details as its reason —
// see handlePayButtonPress below.
//
// Tip replaces a flat "service fee" line from the first draft of this
// screen (2026-11-08 same-day correction) — this app pools tips rather than
// charging a mandatory service fee (project_payments_and_cancellation_rules
// memory), and a flat fee line also directly contradicted AccountScreen's
// own standing disclaimer one screen back ("דמי השירות אינם כלולים בחשבון").
// A real tip, diner-controlled, doesn't have that problem. Redesigned
// 2026-11-10 (explicit user decision) from a restaurant-configured on/off
// policy (minimum_tip_percent/tip_policy_enabled, both removed from
// restaurants) to a fixed, app-wide 0/5/10/15/20/25% choice every diner
// makes for themselves, with no pre-selected default — see tipMode's own
// comment below for why 0% has to be an explicit tap, not an implicit
// starting state.
// Exported separately from the default route below (2026-11-29, explicit
// user request/correction) — this screen used to be reachable ONLY as a
// pushed route (router.push('/bill-summary')), and every attempt to make
// its OWN pop transition slide down at the same speed as its push-in
// (native-stack animation/gestureDirection tweaks, presentation: 'modal'
// with or without a wrapping RN <Modal>, a fully custom Reanimated-driven
// slide) either didn't animate the pop at all, left a blank gap, or
// animated both directions at visibly different speeds — confirmed for
// real on-device, with full app restarts ruling out Metro staleness, and
// on both the header back button and the hardware back button. The
// screen the user pointed to as "this already works perfectly" —
// MenuBrowser.tsx's own DishDetailModal — never goes through router
// push/pop AT ALL: it's a plain component, conditionally rendered from a
// boolean in its ALREADY-MOUNTED parent (MenuBrowser's own `{selectedDish
// && <DishDetailModal .../>}`), wrapped in exactly one native <Modal
// animationType="slide">, which handles both directions symmetrically by
// itself with zero JS-side timing code. This component now matches that
// exact shape: OrderingScreen.tsx renders it the same way (a boolean +
// this component, not a route push), passing onClose to close it —
// OrderingScreen rather than AccountScreen.tsx itself, since this file
// already imports FROM AccountScreen.tsx (ParticipantsRow/StripCell
// below) and importing back the other way would make the two circular;
// AccountScreen instead just calls an onRequestBillSummary prop
// OrderingScreen passes it. The default export below is a thin fallback
// for the one case that still needs a real route — goBackOrHome's own
// doc comment: an OS process resume landing directly on this screen with
// no stack behind it.
// Real feature (2026-12-02, explicit user request): every tip figure on this
// screen is always a whole number — standard round-half-up (below .5 down,
// .5-and-above up) — EXCEPT an exact half-shekel, which stays as-is (₪6.50
// shows as ₪6.50, not rounded to ₪6 or ₪7, per explicit follow-up). Shared
// by the chosen tipAmount itself and the minimum-tip-amount hints below, so
// both always agree on the same rounded figure. The half-shekel check runs
// off the amount rounded to the nearest AGORA first, not the raw float —
// ordinary floating-point noise from a percent multiplication (0.1 + 0.2-
// class imprecision) must never produce a false "exact half" match.
function roundTipAmount(raw: number): number {
  const cents = Math.round(raw * 100);
  return cents % 100 === 50 ? cents / 100 : Math.round(raw);
}

export function BillSummaryModal({
  onClose,
  participants: participantsProp,
  items: itemsProp,
  refreshParticipants: refreshParticipantsProp,
  itemShareRequests: itemShareRequestsProp,
}: {
  onClose?: () => void;
  // Normally supplied by OrderingScreen.tsx (2026-11-30, explicit user
  // request/usability finding), which owns ONE long-lived instance of both
  // hooks shared with AccountScreen.tsx — this screen used to run its own
  // separate instance that started fetching from scratch on every single
  // open, which visibly looked like the screen "rebuilding itself" each
  // time, even though the data it landed on was always correct. All three
  // stay optional so the thin BillSummaryScreen route fallback below (OS
  // resume landing directly on this screen with no OrderingScreen mounted
  // to supply them from) still works standalone — see the fallback hooks
  // just below, which only actually fetch in that case.
  participants?: SessionParticipant[];
  items?: AccountItem[];
  refreshParticipants?: () => Promise<void> | void;
  // "Split this item with table-mates" Phase 2 (2026-12-08) — same
  // optional/fallback shape as participants/items above: normally supplied
  // by OrderingScreen.tsx's own long-lived useItemShares instance (already
  // shared with AccountScreen.tsx); the standalone-route fallback below
  // only actually fetches when this is missing.
  itemShareRequests?: ItemShareRequest[];
}) {
  const router = useRouter();
  const dismiss = onClose ?? (() => goBackOrHome(router));
  const { t, isRTL } = useI18n();
  const rowDirection = visualRowDirection(isRTL);
  const insets = useSafeAreaInsets();

  const sessionId = useTableSessionStore((s) => s.sessionId);
  const participantId = useTableSessionStore((s) => s.participantId);
  const restaurantId = useTableSessionStore((s) => s.restaurantId);
  const tableNumber = useTableSessionStore((s) => s.tableNumber);
  const sessionAccountNumber = useTableSessionStore((s) => s.sessionAccountNumber);
  const subAccountNumber = useTableSessionStore((s) => s.subAccountNumber);
  const reviewVerificationCode = useTableSessionStore((s) => s.reviewVerificationCode);
  const isBarTable = useTableSessionStore((s) => s.tableType === 'bar');
  const barTicketNumber = useTableSessionStore((s) => s.barTicketNumber);
  const clearTableSession = useTableSessionStore((s) => s.clearTableSession);
  const setSuppressGlobalPaidNotice = useTableSessionStore((s) => s.setSuppressGlobalPaidNotice);
  // Same fallback as AccountScreen.tsx's own personalAccountDisplay — a bar
  // diner's "personal account" is their pickup-ticket number, not
  // subAccountNumber (see tableSessionStore.ts's own comment).
  const personalAccountDisplay = isBarTable ? (barTicketNumber != null ? String(barTicketNumber).padStart(4, '0') : '—') : (subAccountNumber ?? '—');

  // Passing null once a real prop value exists short-circuits each hook's
  // own fetch/subscribe to a no-op (see their own early-return on a null
  // sessionId) — the normal (OrderingScreen-driven) path never pays for a
  // second, redundant subscription; only the standalone-route fallback ever
  // exercises these.
  const fallbackItems = useAccountItems(itemsProp ? null : sessionId);
  const items = itemsProp ?? fallbackItems.items;
  const fallbackParticipants = useSessionParticipants(participantsProp ? null : sessionId);
  const participants = participantsProp ?? fallbackParticipants.participants;
  const refreshParticipants = refreshParticipantsProp ?? fallbackParticipants.refresh;
  const fallbackItemShares = useItemShares(itemShareRequestsProp ? null : sessionId, participantId);
  const itemShareRequests = itemShareRequestsProp ?? fallbackItemShares.requests;
  const me = participants.find((p) => p.participantId === participantId);

  // Real bug found live (2026-11-25): a diner ADDED to someone else's
  // personal account always found their own payment blocked entirely on
  // AccountScreen.tsx, even when the owner had chosen an even split, where
  // this diner paying their own share (or either side completing the one
  // combined transaction) is exactly the point. AccountScreen.tsx now only
  // blocks them when the owner's own account_split_mode is 'full' (see its
  // own comment) — once let through, THIS screen must correctly show/settle
  // the OWNER's group, not assume the viewer always IS the owner.
  // groupAnchorId is the owner either way: the viewer's own
  // billedToParticipantId when they're a dependent, or just themselves when
  // they're not (or haven't been added to anyone). Every combined-group
  // computation below keys off this, not participantId directly, so this
  // screen renders identically for the owner and for a dependent.
  const groupAnchorId = me?.billedToParticipantId ?? participantId;
  const isDependent = me?.billedToParticipantId != null;

  // Real feature (2026-11-15, explicit request): who's currently billed to
  // THIS diner's own account (see session_participants.billed_to_participant_id,
  // 20261115090000_personal_account_members.sql) vs. who's still eligible to
  // be added (not self, and not already part of someone ELSE's account —
  // the link-personal-account-members Edge Function enforces the same rule
  // server-side, this is just what the picker below offers). Gates
  // billSummarySplitEquallyButton's own visibility below — a real
  // precondition now instead of the (incorrect, per user correction)
  // "anyone else at the whole table" check this used to have.
  // leftAt !== null excludes a diner who already paid and left (2026-11-17,
  // real bug found live: someone who'd already settled their own bill kept
  // showing up as an addable/already-added table-mate here, since nothing
  // checked this before — session_participant_profiles() didn't even
  // expose left_at until now). A departed diner has nothing left to
  // combine; both lists below are scoped to who's still actually there.
  // Kept participantId-based (not groupAnchorId) deliberately — membership
  // management (this section) is owner-only; a dependent never manages
  // anyone's membership, including their own, so this is always empty for
  // them regardless, and every UI entry point below is hidden via
  // isDependent anyway (defense in depth, not load-bearing on its own).
  const myAccountMembers = participants.filter((p) => p.billedToParticipantId === participantId && p.leftAt === null);
  // The real combined group for PRICING/display purposes — anchored on the
  // owner (groupAnchorId) so this is identical whichever side is viewing.
  const groupMembers = participants.filter((p) => p.billedToParticipantId === groupAnchorId && p.leftAt === null);
  const hasGroup = groupMembers.length > 0;
  // Real consent flow (2026-11-17, explicit request): adding a friend no
  // longer takes effect unilaterally — it sends a request (pendingBillingRequestFrom)
  // that the friend must approve themselves (the global listener in
  // app/_layout.tsx shows them that prompt) before they become a real
  // member above. Tracked separately so the picker can show "ממתין לאישור"
  // for someone already asked, distinct from someone not yet asked at all.
  const myPendingRequests = participants.filter((p) => p.pendingBillingRequestFrom === participantId && p.leftAt === null);
  // Real bug found live (2026-11-25): nothing here ever blocked payment
  // while a sent request was still unanswered — picking a tip and paying
  // went straight through on just the caller's own share, leaving the
  // friend with a dangling approve/decline prompt (GlobalBillingLinkListener)
  // for a request that's now moot. See hasPendingRequest's own use below
  // (disables the pay button) and handleCancelPendingRequests (the explicit
  // way out, short of waiting for the friend to actually respond).
  const hasPendingRequest = myPendingRequests.length > 0;
  // Countdown badge, sender's side (2026-11-25, explicit user request,
  // bottom-left of the notice box below) — same pendingBillingRequestAt the
  // target's own row carries (set once, read from both sides), same
  // 1-minute window expire_stale_billing_requests enforces server-side.
  const pendingRequestCountdown = useCountdownSeconds(myPendingRequests[0]?.pendingBillingRequestAt ?? null, 60);
  // Real gap found live (2026-12-02, explicit user request): myPendingRequests
  // above is deliberately scoped to participantId — correct for the OWNER's
  // own cancel-able notice below, but always empty for a DEPENDENT (they
  // never send requests themselves), so hasPendingRequest never blocked a
  // dependent's own payment while the OWNER was mid-way through adding yet
  // ANOTHER friend to the group. That's a real fairness bug: an already-
  // approved member could pay their even share of the CURRENT group right
  // before a new member joins and the fair share changes out from under
  // them. groupAnchorId-scoped instead of participantId, so this is the
  // owner's own outgoing requests when the viewer IS the owner (identical to
  // myPendingRequests in that case) and the OWNER's outgoing requests when
  // the viewer is a dependent — blocks payment for every current member of
  // the group, not just whoever happens to be mid-request themselves.
  const ownerPendingRequests = participants.filter((p) => p.pendingBillingRequestFrom === groupAnchorId && p.leftAt === null);
  const paymentBlockedByPendingRequest = ownerPendingRequests.length > 0;
  // Dependent's own read-only countdown for the notice below — can't reuse
  // pendingRequestCountdown (myPendingRequests-based, always empty for a
  // dependent); a dependent never sees the sender's own cancel button either
  // way, just this informational timer.
  const ownerPendingRequestCountdown = useCountdownSeconds(ownerPendingRequests[0]?.pendingBillingRequestAt ?? null, 60);
  // The combined group this diner is actually paying for once at least one
  // friend has been added — just themself when myAccountMembers is empty
  // (the common/default case), so combinedSubtotal below collapses back to
  // plain subtotal and nothing downstream changes for a solo diner. Only
  // approved members count here — a still-pending request isn't part of the
  // bill yet, matching confirm-card-payment's own billed_to_participant_id-
  // only group fetch.
  const combinedGroupParticipantIds = [groupAnchorId, ...groupMembers.map((m) => m.participantId)];
  // "Split this item with table-mates" Phase 2 (2026-12-08) — mirrors the
  // same rule confirm-card-payment/confirm-cash-payment now enforce
  // server-side (has_unresolved_item_share): a split can't lock in while
  // it's still changeable, for ANY member of this combined group, not just
  // the viewer's own item-shares. Reuses the already-built TS helper so
  // client-disable and server-block can never drift.
  const paymentBlockedByPendingItemShare = hasUnresolvedItemShare(combinedGroupParticipantIds.map((id) => id ?? ''), itemShareRequests);
  const paymentBlocked = paymentBlockedByPendingRequest || paymentBlockedByPendingItemShare;
  // Real bug found live (2026-11-27, two rounds): ParticipantsRow's own
  // ordering convention ("oldest participant rightmost, '+' rendered last so
  // RTL's row-reverse puts it leftmost" — see that component's own comment)
  // assumes array order already puts whoever should anchor the row first —
  // true for the plain session-join order AccountScreen.tsx's own carousel
  // uses, but not for this one, where a table-mate can have joined the
  // session long before being added to this personal account. First attempt
  // anchored on groupAnchorId (the account OWNER) always first — wrong per
  // explicit correction: on a DEPENDENT's own screen, it put the OWNER
  // rightmost/primary and the viewer's own avatar second, when the viewer
  // wants to see THEMSELF first regardless of which role they hold (owner or
  // dependent) — "this is MY screen" outranks "who's the billing anchor".
  // Explicitly reordered to always put the viewer's own participantId first,
  // then everyone else in the combined group, instead of trusting either
  // session join order or the anchor/member distinction.
  const combinedGroupParticipantsOrdered = [participantId, ...combinedGroupParticipantIds.filter((id) => id !== participantId)]
    .map((id) => participants.find((p) => p.participantId === id))
    .filter((p): p is (typeof participants)[number] => p != null);
  // Real bug found live (2026-12-13, explicit user report): the
  // already-linked-elsewhere detection below used to look only at a
  // candidate's OWN billedToParticipantId — i.e. only caught tapping a
  // DEPENDENT. Tapping the OWNER of an existing group directly (not one of
  // their dependents) looked like a perfectly free target, since the
  // owner's own billedToParticipantId is null — that silently routed
  // through the plain link flow instead of the merge flow and never
  // notified the owner's existing dependent at all. ownersWithDependents
  // maps an owner's participantId to their (single, per this feature's own
  // narrow scope) existing dependent, so both directions can be detected.
  const ownersWithDependents = new Map<string, SessionParticipant>();
  for (const p of participants) {
    if (p.billedToParticipantId !== null && p.leftAt === null) {
      const owner = participants.find((o) => o.participantId === p.billedToParticipantId);
      if (owner) ownersWithDependents.set(owner.participantId, p);
    }
  }
  const eligibleFriends = participants.filter(
    (p) =>
      p.participantId !== participantId &&
      p.leftAt === null &&
      !ownersWithDependents.has(p.participantId) &&
      ((p.billedToParticipantId === null && p.pendingBillingRequestFrom === null) ||
        p.billedToParticipantId === participantId ||
        p.pendingBillingRequestFrom === participantId),
  );
  // "Already linked elsewhere" (2026-12-08) — the picker used to hide these
  // candidates entirely (eligibleFriends' own filter above excludes them on
  // purpose, unchanged). Shown here instead, in their own informational
  // section of the same picker, each with a note naming who they're
  // already linked to. Tapping one shows why it's blocked (see
  // handleAlreadyLinkedTap below) — no merge offer, per the 2026-12-13
  // "no group merging, ever" rule. Covers both directions (see
  // ownersWithDependents above): a dependent of someone else, or an owner
  // who already has a dependent of their own.
  const alreadyLinkedElsewhereFriends = participants.filter(
    (p) =>
      p.participantId !== participantId &&
      p.leftAt === null &&
      ((p.billedToParticipantId !== null && p.billedToParticipantId !== participantId) || ownersWithDependents.has(p.participantId)),
  );
  const [friendPickerOpen, setFriendPickerOpen] = useState(false);
  const [selectedFriendIds, setSelectedFriendIds] = useState<Set<string>>(new Set());
  const [linkingFriends, setLinkingFriends] = useState(false);
  const [linkFriendsErrorMessage, setLinkFriendsErrorMessage] = useState<string | null>(null);
  // "Warn before an item-share gets auto-voided" (2026-12-13, explicit user
  // request) — non-null (even an empty-seeming array never actually gets
  // stored here, see handleConfirmFriendPicker's own early-return) holds
  // the dish name(s) findSharesVoidedByContainment found, shown in the
  // ConfirmModal below. null means that warning isn't up right now.
  const [containedShareWarningDishNames, setContainedShareWarningDishNames] = useState<string[] | null>(null);
  // "!" info button next to the heading above the carousel (2026-11-15,
  // explicit request) — same pattern as AccountScreen.tsx's own infoOpen.
  const [addFriendInfoOpen, setAddFriendInfoOpen] = useState(false);

  // "No group merging, ever" (2026-12-13, explicit user request — replaces
  // the earlier 2026-12-08 "propose a merge" flow entirely) — tapping an
  // already-linked-elsewhere candidate below now shows a hard blocking
  // message instead of offering a merge. mergeBlockedMessage holds that
  // message's text; null means it isn't up.
  const [mergeBlockedMessage, setMergeBlockedMessage] = useState<string | null>(null);

  // Two distinct phrasings, same as the inline label just above each
  // candidate already distinguishes: a plain dependent of someone else
  // (only that owner may add further members to their group — this diner
  // has to leave it first to join another) vs. a candidate who is itself
  // an owner of its own group (two existing groups never combine directly
  // — the group must split, every member back to their own personal
  // account, before any of them can be added elsewhere one at a time).
  function handleAlreadyLinkedTap(friend: SessionParticipant) {
    if (ownersWithDependents.has(friend.participantId)) {
      const managesVerb = friend.gender === 'male' ? 'מנהל' : friend.gender === 'female' ? 'מנהלת' : 'מנהל/ת';
      setMergeBlockedMessage(t('addMemberBlockedMessageOwner').replace('{name}', friend.displayName).replace('{managesVerb}', managesVerb));
    } else {
      const linkedVerb = friend.gender === 'male' ? 'מקושר' : friend.gender === 'female' ? 'מקושרת' : 'מקושר/ת';
      const ownerName = participants.find((p) => p.participantId === friend.billedToParticipantId)?.displayName ?? '';
      setMergeBlockedMessage(t('addMemberBlockedMessageDependent').replace('{name}', friend.displayName).replace('{linkedVerb}', linkedVerb).replace('{ownerName}', ownerName));
    }
  }

  function openFriendPicker() {
    setSelectedFriendIds(new Set([...myAccountMembers, ...myPendingRequests].map((p) => p.participantId)));
    setFriendPickerOpen(true);
  }

  function toggleFriendSelected(id: string) {
    setSelectedFriendIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  // Sends the FULL desired set (members + still-pending requests), not just
  // additions (2026-11-15, real gap found live — reopening this picker after
  // adding someone had no way to undo it, since every checkbox for an
  // already-added member was disabled). The Edge Function reconciles both
  // directions itself: anyone newly checked gets a real request sent to
  // them (2026-11-17, real consent flow — no longer an instant link, see
  // link-personal-account-members's own comment), anyone unchecked that was
  // previously a member/pending request gets cleared back to paying for
  // themself. A no-op (nothing actually changed) just closes the modal
  // without a network call. Shared by the picker's own "אישור" and the
  // carousel's direct X-badge removal below.
  async function submitAccountMembership(memberIds: string[]) {
    if (!sessionId) return;
    setLinkingFriends(true);
    const { error } = await supabase.functions.invoke('link-personal-account-members', {
      body: { session_id: sessionId, member_participant_ids: memberIds },
    });
    setLinkingFriends(false);
    if (error) {
      setLinkFriendsErrorMessage(t('addAccountMembersFailedMessage'));
      return;
    }
    void refreshParticipants();
  }

  async function handleConfirmFriendPicker() {
    if (!sessionId) {
      setFriendPickerOpen(false);
      return;
    }
    const currentMemberIds = new Set([...myAccountMembers, ...myPendingRequests].map((m) => m.participantId));
    const unchanged = selectedFriendIds.size === currentMemberIds.size && Array.from(selectedFriendIds).every((id) => currentMemberIds.has(id));
    if (unchanged) {
      setFriendPickerOpen(false);
      return;
    }
    // Real feature (2026-12-13, explicit user request): warn BEFORE
    // committing to this selection if it would make an already-accepted
    // item-share fully redundant — see findSharesVoidedByContainment's own
    // comment.
    //
    // Real bug found live (2026-12-13, same day, visual follow-up): the
    // friend picker itself used to stay open UNDERNEATH this warning (a
    // modal-on-modal look the user explicitly flagged as not reading well)
    // — closed here now instead, selectedFriendIds left untouched so
    // "חזרה" below can reopen the SAME picker with the same selection
    // still checked, rather than losing it.
    const voidedDishNames = findSharesVoidedByContainment([participantId ?? '', ...Array.from(selectedFriendIds)], itemShareRequests, items);
    if (voidedDishNames.length > 0) {
      setFriendPickerOpen(false);
      setContainedShareWarningDishNames(voidedDishNames);
      return;
    }
    await submitAccountMembership(Array.from(selectedFriendIds));
    setFriendPickerOpen(false);
  }

  async function handleConfirmDespiteContainedShare() {
    setContainedShareWarningDishNames(null);
    await submitAccountMembership(Array.from(selectedFriendIds));
    setFriendPickerOpen(false);
  }

  // X-badge removal straight from the carousel (2026-11-15, explicit
  // request, same badge styling as add-participants.tsx's own deselect
  // badge) — an alternative to reopening the "+" picker and unchecking,
  // not a replacement for it. Posts the remaining membership (everyone
  // currently billed to me, minus this one).
  function handleRemoveAccountMember(removeParticipantId: string) {
    void submitAccountMembership(myAccountMembers.filter((m) => m.participantId !== removeParticipantId).map((m) => m.participantId));
  }

  // Routes the carousel's X badge to the right action for who's viewing
  // (2026-11-29, explicit user request, corrected same day after live
  // testing: the X must sit on the OTHER person's avatar on BOTH sides, not
  // on the viewer's own — the owner's X already sat on the friend's avatar
  // to remove them; the first version of this put the dependent's X on
  // their OWN avatar instead of on the owner's, backwards from that same
  // "X is on the other party" convention). removableParticipantIds below
  // only ever contains groupAnchorId (the owner) while isDependent, so any
  // click here is unambiguously "cancel my own link" — same
  // handleCancelBillingLink the even-split button above already uses.
  function handleRemoveParticipantFromCarousel(removeParticipantId: string) {
    if (isDependent) {
      void handleCancelBillingLink();
      return;
    }
    handleRemoveAccountMember(removeParticipantId);
  }

  // The explicit "cancel" action next to the pending-request payment-block
  // notice below (2026-11-25, user request) — posts only the already-
  // APPROVED members as the desired set, so link-personal-account-members
  // clears every still-pending request (not in that list) while leaving any
  // already-approved member untouched. Clearing pending_billing_request_from
  // server-side is also what makes the friend's own approve/decline modal
  // (GlobalBillingLinkListener, driven by that same column via realtime)
  // disappear on their device — no separate "withdraw the notification"
  // step needed, it's the same signal both sides already watch.
  function handleCancelPendingRequests() {
    void submitAccountMembership(myAccountMembers.map((m) => m.participantId));
  }

  // Real request (2026-11-25): the background sweep (GlobalBillingLinkListener's
  // own 5s poll + both Edge Functions' own opportunistic call) is the
  // server-side source of truth for expiry, but proved unreliable to observe
  // actually firing during testing — this is a deterministic client-side
  // backup, tied directly to the same countdown the diner is watching: the
  // instant it visibly reaches 0 on the SENDER's own screen, cancel for
  // real, same action as tapping "ביטול הבקשה" by hand. Only fires once per
  // expiry (pendingRequestCountdown going from >0 to exactly 0 is a single
  // state transition — React doesn't re-render for a value that didn't
  // change, so this doesn't re-fire every second while it sits at 0), and
  // only while there's still something to cancel.
  useEffect(() => {
    // Triggers a real external action (the link-personal-account-members
    // call) in response to the countdown's own expiry — handleCancelPendingRequests
    // sets linkingFriends synchronously only as the start of that call's own
    // loading-flag convention, not as derived render state.
    if (pendingRequestCountdown === 0 && hasPendingRequest) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      handleCancelPendingRequests();
    }
  }, [pendingRequestCountdown, hasPendingRequest]);

  const myFirstName = me?.displayName.trim().split(/\s+/)[0] || null;

  // "Split this item with table-mates" Phase 2 (2026-12-08) — subtotal/
  // combinedSubtotal switch from a raw order_items reduce to the
  // two-component canonical preview (itemShareMath.ts, mirroring
  // calculate_participant_amount_components server-side). Only these two
  // variables change — myShareOfCombined/amountIOwe/tipBaseAmount/
  // myTipShare/total below are all already defined purely in terms of
  // them, so fixing exactly these two is the whole fix for this screen.
  const myAmountComponents = computeEffectiveAmountComponents(items, participantId ?? '', itemShareRequests);
  const subtotal = myAmountComponents.poolable + myAmountComponents.itemShareLocked;
  // Real report (2026-12-08, explicit user request, live test): the "ההזמנה
  // האישית שלך" line showed the lumped total (e.g. 132) with no visible
  // connection to the 120 (own items) + 12 (this diner's own locked slice
  // of a shared dish) that actually make it up — on BOTH sides of a share
  // (the orderer AND the invitee who accepted it). Rendered as its own
  // "פריטים משותפים" section below, one row per dish — see its own JSX
  // comment for why that reads better than cramming "120 + 12" into one
  // line.
  const myItemShareLines = computeItemShareLines(items, participantId ?? '', itemShareRequests);
  // Real refinement (2026-12-08, explicit user request, right after the
  // breakdown above was first tested live): once the SAME two people a
  // share is between also decide to even-split their WHOLE combined bill
  // together, the share is fully "contained" inside that split — showing
  // it as a separate line would just explain something the lump sum
  // already fully accounts for (proven mathematically identical earlier
  // this session: layering an item-share inside a group that already
  // contains every one of its participants changes nothing about the
  // final number). Only a share with a party OUTSIDE the current group
  // (the 5-diner case: P1 shares with P2/P3/P4, then groups with P5 alone)
  // is still worth calling out separately — it reflects money this
  // specific group's own split doesn't cover. "No group at all" (solo
  // diner) means combinedGroupParticipantIds is just [self], so a share's
  // other-party ids — never the diner's own — can never be a subset of
  // it, and the line always shows: nothing to be "contained" by yet.
  // Real bug found live (2026-12-14, explicit user report, live test): this
  // used to check line.otherParticipantIds here — correct for a
  // 'shared_out' line (every accepted invitee), but an 'accepted_in' line's
  // otherParticipantIds deliberately holds ONLY the orderer, never this
  // participant's fellow accepted invitees (see ItemShareLine's own
  // comment). On a 3-party share (Dor orders, Uri+Shimon both accept), once
  // Uri alone groups with Dor, this wrongly saw Uri's own line as "every
  // other party is in my group" (its one-element otherParticipantIds=[Dor]
  // trivially passed .every()) and hid it — even though Shimon, still
  // outside the group, has a live, un-contained obligation on the exact
  // same dish. allOtherPartyIds always carries the real full party set
  // (orderer + every accepted invitee, siblings included), so this now
  // requires ALL of them in the group, matching the original design intent
  // described below.
  const containedItemShareLines = myItemShareLines.filter((line) => line.allOtherPartyIds.every((id) => combinedGroupParticipantIds.includes(id)));
  const shownItemShareLines = myItemShareLines.filter((line) => !line.allOtherPartyIds.every((id) => combinedGroupParticipantIds.includes(id)));
  const myOwnLineAmount = myAmountComponents.poolable + containedItemShareLines.reduce((sum, line) => sum + line.myShare, 0);
  const participantNameById = new Map(participants.map((p) => [p.participantId, p.displayName]));
  // Shared by the viewer's own "פריטים משותפים" section AND the 'full'-mode
  // "כלול בתשלום" section on another member's row (2026-12-10, explicit user
  // request — "תציג גם עם מי זה משותף... כמו שמוצג אצל אורי") — same
  // parenthetical, same gendering, so the two can never drift apart.
  function sharedWithParenthetical(line: ItemShareLine) {
    return (
      <Text style={{ color: colors.textMuted }}>
        {' '}
        (
        {line.direction === 'shared_out'
          ? t('billSummaryItemShareSharedWithLabel').replace(
              '{name}',
              line.otherParticipantIds.map((id) => participantNameById.get(id) ?? '').join(', '),
            )
          : t('sharedItemsFromLabel')
              .replace(
                '{sharedVerb}',
                (() => {
                  const gender = participants.find((p) => p.participantId === line.otherParticipantIds[0])?.gender;
                  return gender === 'male' ? 'שותף' : gender === 'female' ? 'שותפה' : 'שותף/ה';
                })(),
              )
              .replace('{name}', line.otherParticipantIds.map((id) => participantNameById.get(id) ?? '').join(', '))}
        )
      </Text>
    );
  }
  // Real split/full-payment choice (2026-11-15, explicit request) — once at
  // least one friend is on this diner's own personal account, the automatic
  // default is an even split of the COMBINED order across the whole group
  // (this diner + every added friend), with full payment for the group as
  // the alternative. combinedSubtotal reads every member's own order_items
  // from the same `items` list AccountScreen's items hook already pulls for
  // the whole session — no separate fetch needed. The server (confirm-card-
  // payment) recomputes all of this itself from order_items and never
  // trusts these client-side numbers; they're preview-only.
  // Real bug found live (2026-11-30, user report): this screen unmounts and
  // remounts every time it's closed and reopened (BillSummaryModal,
  // conditionally rendered by OrderingScreen.tsx), so a hardcoded 'even'
  // default used to win again on every single re-open, discarding whatever
  // the owner had genuinely chosen last time (now correctly persisted
  // server-side — see the removed reset-on-unmount effect that used to undo
  // this). 'even' is only the honest default the very first time a friend is
  // added (set_account_split_mode's own column default,
  // 20261125190000_account_split_mode_sync.sql) — on every later re-open,
  // the real default is "whatever the owner picked last", read the exact
  // same way a dependent's own effectiveSplitMode already reads it
  // (me.accountSplitMode). Seeded lazily from `me` (already real data as of
  // this render now that participants arrive as a prop from the always-
  // mounted OrderingScreen, not a fresh per-mount fetch) instead of via a
  // post-mount effect — reading it one render late is exactly the "flash
  // back to even, then snap to full" rebuild look the user reported for the
  // 'full' case specifically (invisible for 'even' only because that already
  // matched the hardcoded default).
  const [splitMode, setSplitMode] = useState<'even' | 'full'>(() => (me?.accountSplitMode === 'full' ? 'full' : 'even'));
  // Still needed for the standalone-route fallback path (no props — the
  // internal useSessionParticipants hook starts empty and fetches), where
  // `me` genuinely isn't known yet on first render. Guarded to run only ONCE
  // per mount, the moment the owner's own row actually loads — never again
  // afterward, so it never fights the owner's own very next tap on the
  // toggle below (which is what keeps accountSplitMode in sync going
  // forward).
  const splitModeInitializedRef = useRef(false);
  useEffect(() => {
    if (isDependent || splitModeInitializedRef.current || !me) return;
    splitModeInitializedRef.current = true;
    setSplitMode(me.accountSplitMode === 'full' ? 'full' : 'even');
  }, [isDependent, me]);
  // combinedPoolable is the ONLY thing an even/full split may pool across
  // members — each member's own itemShareLocked amount (their 1/divisor
  // slice of a resolved item-share, in either direction) is added back
  // individually, never pooled, no matter who else is in this group. See
  // itemShareMath.ts's own EffectiveAmountComponents comment for the full
  // worked-example proof of why this split is necessary.
  const combinedGroupComponents = hasGroup
    ? combinedGroupParticipantIds.map((id) => computeEffectiveAmountComponents(items, id ?? '', itemShareRequests))
    : [myAmountComponents];
  const combinedPoolable = combinedGroupComponents.reduce((sum, c) => sum + c.poolable, 0);
  const combinedLocked = combinedGroupComponents.reduce((sum, c) => sum + c.itemShareLocked, 0);
  const combinedSubtotal = combinedPoolable + combinedLocked;
  const myShareOfCombined = hasGroup ? combinedPoolable / combinedGroupParticipantIds.length + myAmountComponents.itemShareLocked : subtotal;
  // Real request (2026-11-26, explicit user request): the combined line used
  // to show just one lumped "הזמנה משותפת (X סועדים)" figure — itemized per
  // member instead (each one's own name + their own order's subtotal), so a
  // diner can see exactly who ordered what before the combined total below
  // it. Scoped to combinedGroupParticipantIds minus the viewer's own id —
  // their own order already has its own line above this, via `subtotal`.
  // 2026-12-08: switched from a raw per-item reduce to this member's own
  // real even-split figure (their poolable share + their own locked
  // amount) — the same fix pattern already shipped on AccountScreen.tsx's
  // main table, so this line shows what they actually owe, not just what
  // they ordered.
  // Real bug found live (2026-12-08, explicit user report): this used to
  // show combinedPoolable / groupSize + their own locked amount — the
  // EVEN-SPLIT SHARE formula (what they'd pay AFTER the group divides the
  // bill), not their own real personal order. Uri's own row showed 185.50
  // (his even share of the combined 371) instead of his own real 239
  // (227 own items + 12 his locked slice of the shared bread) — this row's
  // own label ("ה­הזמנה של {name}", not "החלק של {name}") always meant the
  // latter; the even-split share itself only ever belongs further down,
  // in the combined-group/"your share" lines. Fixed to each member's own
  // raw total (poolable + ALL their locked amounts, contained or not —
  // containment only affects how the VIEWER's OWN row above splits into
  // visible sub-lines, never the total itself), same shape as `subtotal`
  // above but for that member instead of the viewer. Same computation
  // regardless of which side is looking (Dor's screen showing Uri's row,
  // or Uri's own screen showing Dor's row) — fixing it here fixes both.
  // Real correction (2026-12-09, explicit user request, live report, final
  // pass): this used to add the member's FULL itemShareLocked on top of
  // their poolable — correct for the VIEWER's own row (they already know
  // every detail of their own shares), wrong for an OTHER member's row
  // shown to someone who isn't a party to all of them. A locked item-share
  // with someone OUTSIDE this combined group (Uri's bread with Dor, Shimon
  // grouped with Uri only) isn't this viewer's business, isn't part of
  // their own bill — under 'even' split, showing even a hint of it (an
  // amount, a dish name, a "not included" note) only invited questions
  // about money that was never this viewer's to begin with, and was
  // explicitly dropped for that mode. Only a CONTAINED share (every other
  // party already inside this same combined group) still adds to the
  // shown subtotal — that one genuinely is relevant, since it's part of
  // what this combined group is actually splitting together.
  //
  // Real re-addition (2026-12-10, explicit user request, live report): a
  // 'full'-split owner's own combined total (displayedCombinedTotal, the
  // TRUE sum, every member's own locked amount included — see that
  // variable's own comment) genuinely DOES include an external lock like
  // Uri's own 12₪ with Dor, since the owner really is paying it. Unlike
  // 'even' mode, there the itemized rows above the total (230 + 227 = 457)
  // no longer add up to it (469) without an explanation — so, 'full' mode
  // only, externalItemShareLines is surfaced again right below the row it
  // belongs to, same one-row-per-dish shape as the viewer's own "פריטים
  // משותפים" section, amount only, never the other party's identity. See
  // this screen's own JSX for the effectiveSplitMode gate.
  const otherGroupMembers = combinedGroupParticipantIds
    .filter((id) => id !== participantId)
    .map((id) => {
      const components = computeEffectiveAmountComponents(items, id ?? '', itemShareRequests);
      const memberItemShareLines = computeItemShareLines(items, id ?? '', itemShareRequests);
      // Same allOtherPartyIds fix as containedItemShareLines above — this
      // member's own 'accepted_in' lines need the full party set, not just
      // the orderer, to correctly detect a sibling invitee left outside the
      // group.
      const containedLocked = memberItemShareLines
        .filter((line) => line.allOtherPartyIds.every((pid) => combinedGroupParticipantIds.includes(pid)))
        .reduce((sum, line) => sum + line.myShare, 0);
      const externalItemShareLines = memberItemShareLines.filter(
        (line) => !line.allOtherPartyIds.every((pid) => combinedGroupParticipantIds.includes(pid)),
      );
      return {
        participantId: id,
        displayName: participants.find((p) => p.participantId === id)?.displayName ?? '',
        subtotal: components.poolable + containedLocked,
        externalItemShareLines,
      };
    });
  // Real bug found live (2026-11-25): a dependent's own rendering here never
  // actually read the owner's LIVE account_split_mode at all — it just
  // assumed 'even', since that's the only way AccountScreen.tsx lets a
  // dependent reach this screen in the first place. The owner can flip to
  // 'full' AFTER a dependent already has this screen open (their own
  // splitMode toggle right below), so a dependent's effective mode has to
  // track the owner's synced field live, not a one-time gate check made on
  // a different screen before this one ever mounted.
  const ownerParticipant = participants.find((p) => p.participantId === groupAnchorId);
  const effectiveSplitMode: 'even' | 'full' = isDependent ? (ownerParticipant?.accountSplitMode ?? 'even') : splitMode;
  // Once the owner is covering the whole combined bill, this dependent owes
  // nothing — amountIOwe below goes to 0 — and the rest of this screen's
  // own pay flow (tip choice, payment method, "בצעו תשלום") no longer
  // applies to them; replaced further down by a single "סיום ביקור"
  // notice + button, mirroring AccountScreen.tsx's own hasNothingToPay flow
  // (same leave-session call, same confirm→reason→done modals).
  const ownerCoversInFull = isDependent && effectiveSplitMode === 'full';
  const amountIOwe = !hasGroup ? subtotal : ownerCoversInFull ? 0 : isDependent ? myShareOfCombined : splitMode === 'even' ? myShareOfCombined : combinedSubtotal;

  // Real correction (2026-12-09, explicit user request, live report): the
  // "סך הכל מחיר (X סועדים)" row used to always render combinedSubtotal —
  // correct in 'full' mode (the owner really is covering every member's
  // locked amount too, combinedSubtotal's own true sum), but wrong in
  // 'even' mode, where it silently folded in OTHER members' private locked
  // amounts (Uri's own 12₪ with Dor) into a number Shimon has no reason to
  // see, inflating a figure labeled as "the two of us" with money that was
  // never part of what the two of them are actually splitting. In 'even'
  // mode this is viewer-relative on purpose — the group's own pool plus
  // ONLY the viewer's own locked amount (otherGroupMembers's own contained/
  // external split above shows everyone else's privately, via its own
  // note) — so Shimon sees 457 and Uri sees 469, each their own real
  // relevant total, same two numbers the user's own worked example gave.
  const displayedCombinedTotal = effectiveSplitMode === 'full' ? combinedSubtotal : combinedPoolable + myAmountComponents.itemShareLocked;

  // Real feature (2026-11-25, explicit user request): the owner's own split-
  // mode choice used to be purely local, invisible state — nothing told a
  // dependent's own AccountScreen whether paying was blocked (owner chose
  // 'full') or fine (owner chose 'even'). Synced live via
  // set_account_split_mode whenever the OWNER (never a dependent — they
  // don't make this choice) changes it, so every other participant's own
  // read of the owner's row (session_participant_profiles) reflects it
  // within one realtime round-trip.
  useEffect(() => {
    if (isDependent || !hasGroup || !sessionId) return;
    void supabase.rpc('set_account_split_mode', { p_session_id: sessionId, p_split_mode: splitMode }).then(({ error }) => {
      if (error) console.error('set_account_split_mode failed', error);
    });
  }, [splitMode, hasGroup, isDependent, sessionId]);

  // Real bug found live (2026-11-30, user report — same symptom a 2026-11-26
  // diagnostic console.log, removed below, was left in place to chase):
  // this used to also reset the synced choice back to 'even' the instant
  // this screen unmounted for ANY reason, unconditionally, whenever the
  // owner wasn't a dependent and had a group — including the owner
  // genuinely picking "תשלום מלא עליי" and then just closing this screen to
  // check something on AccountScreen.tsx before coming back to actually
  // pay. That wiped the choice before a dependent's own live-synced read of
  // it (AccountScreen.tsx's own effectiveSplitMode/billedToSomeoneInFullMode)
  // could ever show anything — "nothing changes on the approving side" even
  // though the owner genuinely chose 'full'. The original worry this
  // guarded against (a dependent stuck blocked forever if the owner merely
  // glanced at 'full' and abandoned) is now already covered by a BETTER,
  // more direct fix shipped the same day: the dependent's own self-service
  // "cancel the link" button (handleCancelBillingLink, used by both
  // ownerCoversInFull below and the X badge on the owner's avatar) — they
  // are never actually stuck, with no need for this screen to silently
  // second-guess a choice the owner never un-made themselves.

  // Tip redesign (2026-11-10, explicit user decision — replaces the
  // 2026-11-09 restaurant-configured policy entirely): no more per-
  // restaurant enable toggle or minimum-percent floor — every diner picks
  // their own percentage from a fixed, app-wide 0/5/10/15/20/25% range (or
  // a free amount), every time, with no restaurant-side control over it at
  // all. tipMode starts at 'percent' — that's the view shown on load (the
  // chips row, not the free-amount field) — but tipPercent starts at null:
  // no specific percentage is pre-selected, so the diner still has to tap
  // one explicitly (even "0%" counts as one) before the pay button below
  // unlocks, see hasChosenTip. Two different things: which VIEW shows by
  // default vs. whether a VALUE is already chosen for them.
  const [tipMode, setTipMode] = useState<'percent' | 'custom'>('percent');
  const [tipPercent, setTipPercent] = useState<number | null>(null);
  const [tipCustomAmount, setTipCustomAmount] = useState('');
  // Real feature (2026-12-02, explicit user request): lets the diner declare
  // the tip will be handed to the staff in cash at the table instead of
  // riding along with the card charge below — common real-world practice
  // ("charge the food, I'll leave cash for the team") this screen had no way
  // to represent before. Self-declared only, never enforced — see
  // 20261202120000_tip_payment_method.sql's own comment for why that's an
  // honest limitation, not an oversight: there is no technical way to verify
  // a diner actually leaves cash on a table. Only shown/meaningful once
  // there's a real tip and the bill itself is being paid by card (paying
  // the whole bill in cash already means the tip is handled in person
  // regardless — see paymentMethod's own picker further down).
  const [tipGivenInCash, setTipGivenInCash] = useState(false);
  const customTipAmount = Number(tipCustomAmount.replace(',', '.')) || 0;
  // Real bug found live (2026-11-25): every tip calculation below used to
  // read `subtotal` (this diner's OWN order only) unconditionally, even once
  // a friend was added — a 5% tip on a 60₪/70₪ combined 130₪ account came
  // out to 3₪ (5% of 60) instead of the diner's own intended 6.5₪ (5% of
  // 130), and the restaurant's own tip records only ever reflected one
  // diner's personal slice, never the pair's real combined total.
  // Narrowed the same day (second user report), then REVERSED a week later
  // (2026-12-03, explicit user report): this was narrowed to "full" mode
  // only, on the reasoning that under 'even' split each member only pays
  // their own even share, so the tip should track that diner's own personal
  // subtotal. Live testing showed that reasoning was wrong — a diner who
  // added a friend and chose even split still intuitively expects the tip
  // to track the whole table's spending (e.g. 5% of a combined ₪173.50, not
  // 5% of just their own ₪90 slice), and BOTH diners contributing an equal
  // tip is exactly the point of an even split in the first place. The tip
  // base is a combined-group concept again, now for 'even' too — myTipShare
  // below is what actually divides the resulting tip fairly, mirroring how
  // myShareOfCombined already divides the food itself.
  // Real bug found live (2026-12-09, explicit user report): this read
  // combinedSubtotal (the TRUE full total, including every member's own
  // locked item-share amount, even one with a party OUTSIDE this billing
  // group) instead of combinedPoolable (the actual shared pool —
  // myShareOfCombined's own denominator just above). Shimon added a 10% tip
  // on what should have been the group's real 457₪ pool (→₪46, his own
  // share ₪23) and instead got a tip based on 469₪ (which silently folded
  // in Uri's own private 12₪ share with Dor), landing on ₪23.5 — the same
  // "a member's private locked amount leaked into a number it has no
  // business being in" bug class as combinedSubtotal's own display-row fix
  // earlier today, just reached through the tip instead of the total.
  const tipBaseAmount = hasGroup ? combinedPoolable : subtotal;
  // Free-amount floor (2026-11-10, explicit request): a diner who wants to
  // name their own amount still has to mean it as a real tip, not a token
  // few agorot — 5% of the chosen tip base, the same floor the percent chips
  // themselves start from. Doesn't apply to the chips (0% is a real,
  // offered choice on its own).
  // Real feature (2026-12-02, explicit user request): the floor itself,
  // rounded the same way the chosen tip amount is (roundTipAmount) — shown
  // alongside "5%" in both the too-low note below and the custom-mode pay-
  // button hint further down, so a diner typing their own amount always
  // sees the real ₪ figure, not just the bare percentage.
  const minimumTipAmount = roundTipAmount(tipBaseAmount * 0.05);
  const customTipMeetsMinimum = customTipAmount >= tipBaseAmount * 0.05;
  const hasChosenTip =
    tipMode === 'percent' ? tipPercent !== null : tipMode === 'custom' ? tipCustomAmount.trim() !== '' && customTipMeetsMinimum : false;
  // Real correction (2026-12-09, explicit user request, live report, third
  // pass): a PERCENT tip is now computed directly on THIS diner's own real
  // final amount (amountIOwe) — not on the shared pool, then divided. The
  // 2026-12-03 "round once on the combined total, divide evenly" design
  // (see tipAmount/myTipShare's own comments just below) was built to
  // guarantee two symmetric diners contribute an equal tip — but it
  // achieves that by coincidence (same pool, same divisor), and silently
  // breaks the moment one member's own real amount is bigger than the
  // other's for a real reason (Uri's own 12₪ locked share with Dor,
  // outside this group): Uri actually pays more (240.5 vs Shimon's 228.5),
  // and a 10% tip should scale with that (24 vs 23), not flatten both to
  // the exact same figure. Computing it per-diner on amountIOwe still gives
  // two EQUAL diners the exact same tip (same input, same rounding) — the
  // 2026-12-03 goal is preserved in the symmetric case, and now also
  // correctly diverges in the asymmetric one. A CUSTOM (freely typed)
  // amount isn't a percentage of anything — it stays a single group-level
  // figure the group splits evenly, unchanged from before.
  const rawTipAmount =
    tipMode === 'percent' && tipPercent !== null
      ? amountIOwe * (tipPercent / 100)
      : tipMode === 'custom' && customTipMeetsMinimum
        ? customTipAmount
        : 0;
  // Real feature (2026-12-02, explicit user request): a percent-based tip
  // used to carry whatever decimal the raw math produced (e.g. 10% of ₪63 =
  // ₪6.30) — rounded to a whole number now (roundTipAmount, see its own
  // comment above), applied uniformly to both the percent and custom-amount
  // paths.
  const tipAmount = roundTipAmount(rawTipAmount);
  // Real feature (2026-12-03, explicit user request — "שניהם צריכים גם לתת
  // טיפ שווה") — still applies to CUSTOM mode only now (see rawTipAmount's
  // own comment above): under even split, a typed-in tip is the WHOLE
  // group's figure, split evenly, same divisor myShareOfCombined already
  // uses for the food itself. A PERCENT tip needs no further division at
  // all — tipAmount already IS this diner's own share, computed directly
  // from their own amountIOwe above. 'full' mode (or no group at all) is
  // unchanged either way: the active payer covers the entire tip
  // themselves. confirm-card-payment mirrors this same per-member shape
  // server-side when recording each member's own tip_amount — this is
  // DISPLAY-ONLY here; the server never trusts a client-computed share for
  // money.
  // Real bug found live (2026-12-04, user report): a dependent whose owner
  // switches to 'full' AFTER this diner already chose a tip percentage (back
  // when the account was still even-split) kept seeing that stale tip amount
  // in the breakdown/Total below, even though ownerCoversInFull already
  // zeroes amountIOwe and hides this diner's own tip-choice card entirely —
  // there was simply no payment action left for them to take, tip included.
  const myTipShare = ownerCoversInFull
    ? 0
    : tipMode === 'percent'
      ? tipAmount
      : hasGroup && effectiveSplitMode === 'even'
        ? tipAmount / combinedGroupParticipantIds.length
        : tipAmount;
  const total = amountIOwe + myTipShare;

  // "X סועדים נתנו טיפ היום" (2026-11-10, explicit request) — real social-
  // proof count, same "real data only, hide entirely at zero" rule AND the
  // same live-refresh shape as MenuBrowser.tsx's own dish order-activity
  // line (useDishOrderStats): subscribe unfiltered to the table whose
  // change actually drives this number (payment_participant_shares has no
  // restaurant_id column of its own to filter by at the subscription level
  // — same reasoning as that hook's own order_items channel), then refetch
  // the restaurant-scoped RPC on every change, letting the function's own
  // query (not the subscription) narrow it down. Corrected 2026-11-10 from
  // an earlier one-time-fetch version — a diner sitting on this screen
  // while someone else tips should see the count update live, same as
  // every other "today" counter in this app already does.
  const [tippersToday, setTippersToday] = useState<number | null>(null);
  useEffect(() => {
    if (!restaurantId) return;
    const rid = restaurantId;
    let cancelled = false;

    async function refreshTippersToday() {
      const { data } = await supabase.rpc('get_tippers_today_count', { p_restaurant_id: rid });
      if (!cancelled) setTippersToday((data as number | null) ?? null);
    }

    void refreshTippersToday();
    // Reconnect-on-close (2026-12-12, explicit user request, app-wide
    // sweep) — see useAccountItems.ts's own identical fix for the full
    // story on a dropped socket (CLOSED/CHANNEL_ERROR/TIMED_OUT) left dead
    // with no reconnect.
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<typeof supabase.channel>;
    function connect() {
      channel = supabase
        .channel(`bill-summary-tippers-today-${rid}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'payment_participant_shares' }, () => void refreshTippersToday())
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') {
            void refreshTippersToday();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            console.warn('bill-summary-tippers-today realtime subscribe failed', status, err);
            void refreshTippersToday();
            if (!cancelled) {
              void supabase.removeChannel(channel);
              retryTimer = setTimeout(connect, 3000);
            }
          }
        });
    }
    connect();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      void supabase.removeChannel(channel);
    };
  }, [restaurantId]);

  const [paymentMethod, setPaymentMethod] = useState<'card' | 'cash'>('card');
  // A cash-declared tip is only ever excluded from the CARD charge — paying
  // the whole bill in cash already means the tip is settled in person
  // regardless, so chargeNow === total there (see tipGivenInCash's own
  // comment above for the full feature).
  const chargeNow = tipGivenInCash && paymentMethod === 'card' ? amountIOwe : total;
  const [smsReceipt, setSmsReceipt] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeFailedMessage, setCloseFailedMessage] = useState<string | null>(null);
  const [closeDoneOpen, setCloseDoneOpen] = useState(false);
  // Real feature (2026-12-27, explicit user request): neither payment path
  // used to surface the receipt_number confirm-card-payment/confirm-cash-
  // payment already compute and return — thrown away client-side on both
  // paths. Shown now in the closeDoneOpen modal below, alongside a real
  // link to /order-history (same destination + copy, reviewInviteLink, as
  // the mail-icon's own existing "write a review" link for this exact
  // payment_completed notification — see AppHeader.tsx's own comment).
  const [paymentReceiptNumber, setPaymentReceiptNumber] = useState<string | null>(null);
  // Cash-payment confirmation procedure (2026-12-27, explicit user request,
  // live report): tapping "בצעו תשלום" with "מזומן" selected used to fire
  // the waiter call immediately, with no explanation of what happens next.
  // This is just the dedicated explain-first "are you sure" step — the
  // actual pending-state lifecycle (waiting for a waiter to verify+confirm
  // the cash) was globalized out of this screen into
  // GlobalCashPaymentPendingListener.tsx (2026-12-28, see that file's own
  // top comment for why).
  const [cashConfirmOpen, setCashConfirmOpen] = useState(false);

  // Real bug found live (2026-11-26, third report): a dependent whose group
  // owner is covering the whole bill ("תשלום מלא עליי") must be able to
  // undo that and go back to paying their OWN share independently — not
  // end their visit (the earlier "סיימו ביקור" version of this was the
  // wrong action entirely, per explicit user correction). Calls the SAME
  // respond-to-personal-account-link endpoint AccountScreen.tsx's own
  // billedToInfoOpen modal already uses for this (its "decline" action
  // already handles clearing an ALREADY-APPROVED link, not just a pending
  // request — see that function's own comment) — this is just a second,
  // narrower entry point to the same real capability, reachable from this
  // exact screen instead of only from AccountScreen.tsx. Only ever shown
  // while ownerCoversInFull (see that const's own comment) — ends there,
  // never mixed with myAccountMembers/handleRemoveAccountMember above,
  // which is the OWNER's own, unrelated membership management.
  const [cancellingBillingLink, setCancellingBillingLink] = useState(false);
  const [cancelBillingLinkErrorMessage, setCancelBillingLinkErrorMessage] = useState<string | null>(null);

  async function handleCancelBillingLink() {
    if (!sessionId || cancellingBillingLink) return;
    setCancellingBillingLink(true);
    const { error } = await supabase.functions.invoke('respond-to-personal-account-link', {
      body: { session_id: sessionId, action: 'decline' },
    });
    setCancellingBillingLink(false);
    if (error) {
      setCancelBillingLinkErrorMessage(t('billingLinkCancelFailedMessage'));
      return;
    }
    void refreshParticipants();
  }

  const {
    calling: cashCalling,
    error: cashError,
    handlePress: triggerCashWaiterCall,
    dismissCalled: dismissCashCalled,
    dismissError: dismissCashError,
  } = useCallWaiter();

  // The radio button itself is just a plain selection, nothing more
  // (2026-11-08, explicit correction — it used to fire the waiter call
  // immediately on selection). The real trigger is the bottom "בצעו תשלום"
  // button, see handlePayButtonPress below.

  // Real gap found live (2026-11-09): this used to call ONLY close-session
  // (just flips table_sessions.status) — it never wrote any real payment
  // record, so the diner's own personal share never actually became
  // 'paid', and the Web Admin's Accounts module correctly never showed the
  // account as "שולם" (useAccounts.ts's bottom-up computation requires a
  // real settled participant, not just a closed session — see
  // confirm-card-payment/index.ts's own comment for the full diagnosis).
  // Now calls confirm-card-payment, which settles THIS diner's own share
  // for real (server-computed subtotal + the tip chosen above) and
  // deliberately does NOT touch table_sessions.status — same reasoning as
  // the cash path's confirm-cash-payment: the account becomes "שולם" once
  // every real participant is paid, closing the physical table is a
  // separate, already-existing concern.
  async function handleCloseAccount() {
    if (!sessionId || closing) return;
    setClosing(true);
    // Real feature (2026-11-17): this diner's own left_at is about to be
    // set by this very call — the global "someone else paid for you"
    // listener (app/_layout.tsx) watches that exact signal, and without
    // this flag it would show its own modal on top of this screen's own
    // local one for the diner who's actually the one paying right now.
    // tableSessionStore resets this back to false on the next
    // setTableSession/clearTableSession, so it can never leak into a later
    // visit.
    setSuppressGlobalPaidNotice(true);
    // Real correction (2026-12-09, explicit user request, live report): a
    // PERCENT tip now sends the chosen percentage itself (tip_percent) —
    // tipAmount, this screen's own local variable, already holds THIS
    // diner's own per-member amount (see its own comment above), not a
    // single group-wide figure, so sending it as the old flat tip_amount
    // would make the server divide an already-personal number by the group
    // size again. A CUSTOM typed amount has no percentage to send — it
    // stays the flat ₪ figure it always was, split server-side exactly as
    // before.
    const { data, error } = await supabase.functions.invoke<{ receipt_number?: string }>('confirm-card-payment', {
      body: {
        session_id: sessionId,
        ...(tipMode === 'percent' ? { tip_percent: tipPercent ?? 0 } : { tip_amount: customTipMeetsMinimum ? customTipAmount : 0 }),
        split_mode: splitMode,
        tip_given_in_cash: tipGivenInCash,
      },
    });
    setClosing(false);
    if (error) {
      // Real duplicate-payment bug found live (2026-11-09): a second
      // "בצעו תשלום" tap after an already-successful payment (e.g. the
      // diner never dismissed the first success modal, or the app reloaded
      // before they did) used to write a whole second payment record —
      // see confirm-card-payment/index.ts's own comment. The server now
      // rejects it with ALREADY_PAID instead of silently duplicating it;
      // treated here as the same soft success the diner would have gotten
      // the first time, not an error, so re-tapping pay always ends with
      // the same "you're done" flow and gets them off this now-settled
      // account either way.
      const code = await extractFunctionErrorCode(error);
      if (code === 'ALREADY_PAID') {
        // left_at really is already set for this diner (that's exactly what
        // ALREADY_PAID means) — suppressGlobalPaidNotice must stay true so
        // the global listener doesn't ALSO fire for this same, already-
        // locally-handled completion.
        setCloseDoneOpen(true);
        return;
      }
      // A genuine failure — the payment never went through, so left_at was
      // never set and there is nothing for the global listener to suppress.
      setSuppressGlobalPaidNotice(false);
      setCloseFailedMessage(t('billSummaryCloseFailedMessage'));
      return;
    }
    setPaymentReceiptNumber(data?.receipt_number ?? null);
    setCloseDoneOpen(true);
  }

  function handleCloseDone() {
    setCloseDoneOpen(false);
    clearTableSession();
    router.replace('/profile');
  }

  // The closeDoneOpen modal's own review-invite link (2026-12-27) — same
  // destination + copy (reviewInviteLink) as the mail icon's existing
  // "write a review" link for a payment_completed notification (see
  // AppHeader.tsx's own comment); this is just a second, more immediate
  // entry point to the exact same place, right when the payment itself
  // completes instead of only later from a notification. Ends the visit
  // exactly like handleCloseDone (same clearTableSession) — this diner's
  // account really is settled either way, review or not.
  function handleGoToReviewFromDone() {
    setCloseDoneOpen(false);
    clearTableSession();
    router.replace('/order-history');
  }

  // "בצעו תשלום" (2026-11-08, explicit correction — this used to always
  // call close-session regardless of the chosen payment method). With
  // "מזומן" selected, this is the one real trigger for the cash-payment
  // waiter call. `reason` only carries the account details ServiceScreen.tsx
  // has no dedicated column for (general/personal account number) — the
  // table number and the amount (now split general bill vs. tip) are real
  // structured columns there now (2026-12-19 correction: this used to also
  // repeat the table number and a pre-tip total in this free text, showing
  // up as a literal duplicate next to ServiceScreen's own table-number
  // column, and a stale, now-superseded number next to its own real
  // general/tip/total columns — see get-waiter-call-amounts/index.ts's own
  // comment).
  // close-session is NOT called here, since cash isn't actually
  // collected yet; the account only closes once staff confirms the cash
  // payment (confirm-cash-payment), which settles just this diner's own
  // share (see that function's own comment). With "כרטיס אשראי" selected,
  // this stays the original instant "payment succeeded" stand-in — now
  // gated behind a biometric/device-PIN check first (2026-12-08, explicit
  // user request, same established pattern as profile.tsx's own
  // handleChangePasswordPress — see that function's own comment for the
  // "no hardware/nothing enrolled skips the gate" reasoning, unchanged
  // here). This is the real charge itself (even though it's a STAGE 6
  // stand-in with no actual processor behind it yet, per confirm-card-
  // payment's own disclaimer) — matching apps/mobile/CLAUDE.md's own
  // standing rule ("Payment confirmation requires biometric auth... never
  // skip this even in dev builds"), which this flow never actually
  // implemented until now. The cash path above is deliberately NOT gated
  // the same way — tapping "בצעו תשלום" there only files a request for a
  // waiter to come collect cash in person; the real money-moving step is
  // the WAITER's own confirm-cash-payment tap, not this one.
  async function handlePayButtonPress() {
    if (paymentMethod === 'cash') {
      // Real feature (2026-12-27, explicit user request, live report): used
      // to fire the waiter call straight from this tap — now opens the
      // explain-first dialog instead (see handleConfirmCashPaymentDialog
      // below for the actual trigger).
      setCashConfirmOpen(true);
      return;
    }
    const [hasHardware, isEnrolled] = await Promise.all([LocalAuthentication.hasHardwareAsync(), LocalAuthentication.isEnrolledAsync()]);
    if (hasHardware && isEnrolled) {
      const result = await LocalAuthentication.authenticateAsync({ promptMessage: t('paymentAuthPrompt'), cancelLabel: t('cancel') });
      if (!result.success) return;
    }
    void handleCloseAccount();
  }

  // "אישור" on the new cash-payment explain dialog (2026-12-27) — the real
  // trigger moved here from handlePayButtonPress's own cash branch, body
  // otherwise unchanged. This diner's account isn't settled by this call
  // itself (only the WAITER's own later confirm-cash-payment tap does that,
  // same as before) — suppressGlobalPaidNotice=true keeps GlobalBillingLink
  // Listener's generic "paid by friend" modal from reacting to that
  // transition later. Globalized (2026-12-28) — the pending state itself
  // (timeline, cancel, completion) is no longer local to this screen; see
  // GlobalCashPaymentPendingListener.tsx's own top comment for why. That
  // listener discovers this exact call on its own via realtime, scoped to
  // the whole billing group — nothing further needs to happen here once the
  // call below succeeds.
  function handleConfirmCashPaymentDialog() {
    setCashConfirmOpen(false);
    if (cashCalling) return;
    setSuppressGlobalPaidNotice(true);
    const reasonParts = [
      t('billSummaryCashReasonSubject'),
      `${t('accountStripGeneralLabel')} ${sessionAccountNumber ?? '—'}`,
      `${t('accountStripPersonalLabel')} ${personalAccountDisplay}`,
    ];
    // Real bug, live report (2026-12-28, account #106674, "Dor paying in
    // full for Uri") — this reason string used to say nothing about who
    // else a 'full'-split request covers, so ServiceScreen.tsx's details
    // column read as an ordinary single-diner request with no hint it
    // actually clears every linked diner too, not just the filer.
    // effectiveSplitMode/groupMembers mirror confirm-cash-payment's own
    // settleTargetMembers exactly (splitMode==='full' ? allMembers : [self]),
    // so this only ever appends when the real settlement is about to cover
    // more than just this one filer.
    if (effectiveSplitMode === 'full' && groupMembers.length > 0) {
      reasonParts.push(t('billSummaryCashReasonCoversGroup').replace('{names}', groupMembers.map((m) => m.displayName).join(', ')));
    }
    const reason = reasonParts.join(' · ');
    // Real gap found live (2026-12-15) — the diner's own tip choice used
    // to exist only on this screen; confirm-cash-payment had nowhere to
    // read it from by the time a waiter actually confirmed the payment,
    // so it was silently dropped (hardcoded to 0 — see that function's
    // own former comment). Threaded through now exactly like
    // handleCloseAccount's own card-payment body below: a PERCENT chip
    // sends the percentage itself, a CUSTOM typed amount sends the flat
    // ₪ figure (0 if it never cleared the 5% floor — same rule as the
    // card path).
    void triggerCashWaiterCall({
      reason,
      callType: 'cash_payment',
      ...(tipMode === 'percent' ? { tipPercent: tipPercent ?? 0 } : { tipAmount: customTipMeetsMinimum ? customTipAmount : 0 }),
    });
  }

  // Rolls suppressGlobalPaidNotice back on a genuine failure of the
  // call-waiter request itself (2026-12-27) — e.g. a network error. Nothing
  // was ever actually left_at for this diner in that case, so there's
  // nothing for GlobalBillingLinkListener to (incorrectly) stay suppressed
  // for. (CASH_PAYMENT_ALREADY_PENDING — see useCallWaiter's own comment —
  // still sets `called`, never `error`, so it's NOT handled here;
  // suppressGlobalPaidNotice staying true is actually correct for it, since
  // there really is a real request already in flight for this account
  // either way, from an earlier tap.)
  useEffect(() => {
    if (!cashError) return;
    setSuppressGlobalPaidNotice(false);
  }, [cashError, setSuppressGlobalPaidNotice]);

  // Fixed, app-wide range — 0% through 25% in steps of 5 (2026-11-10,
  // explicit request, replacing the restaurant-configured floor this used
  // to generate from). 0% is a real, equally-weighted option, not a
  // disabled/hidden state — choosing it is exactly how a diner who doesn't
  // want to tip satisfies hasChosenTip. All six always share one row (see
  // the flex-1 chips below) — "סכום" (free amount) is its own separate
  // control underneath, not a seventh chip in this same row anymore (two
  // "tabs": tipMode==='percent' shows this row, tipMode==='custom' hides it
  // in favor of the free-amount input — see the JSX below).
  const tipPercentOptions = [0, 5, 10, 15, 20, 25];

  // Real bug found live (2026-12-21, explicit user report): switching the
  // tip-delivery toggle from "בתשלום" to "במזומן" while scrolled all the way
  // down (pay button visible) made the screen appear to "jump" back up to
  // the tip card — with NO scroll call anywhere in this file to explain it.
  // Root cause is plain ScrollView reflow, not any explicit scroll: the cash
  // note just below (billSummaryTipDeliveryCashNote) only renders once
  // tipGivenInCash is true, adding real height ABOVE wherever the viewport
  // currently sits. React Native never auto-adjusts an existing scroll
  // offset when content above it grows or shrinks — the offset (in content
  // pixels) stays exactly what it was, so content that used to start at
  // that exact pixel keeps starting there, but everything below the newly
  // inserted block has physically shifted down by its height. For someone
  // already scrolled to the very bottom, that shift pushes the pay button
  // out of the viewport's fixed window and pulls part of the tip card back
  // into it — reads exactly like an unwanted jump upward, even though the
  // scroll offset itself never changed. The reverse direction (note
  // disappearing) doesn't have this problem: removing height above an
  // already-visible button just leaves it visible, nothing needs to shift
  // back into view. scrollYRef mirrors the ScrollView's own live offset
  // (there's no public getter on this library's ref, so this is the
  // straightforward way to know it); the note's own onLayout below measures
  // its real rendered height the moment it mounts and nudges the scroll
  // position down by exactly that much, instantly (animated: false) so
  // nothing is visibly seen to move — canceling the reflow out rather than
  // guessing a fixed offset. Guarded to fire once per appearance (not on
  // every relayout, e.g. the note's own text rewrapping if tipAmount
  // changes) — hasNudgedForCashNoteRef resets the moment tipGivenInCash
  // goes back to false, ready for the next time it's chosen again.
  const scrollViewRef = useRef<KeyboardAwareScrollView>(null);
  const scrollYRef = useRef(0);
  const hasNudgedForCashNoteRef = useRef(false);
  useEffect(() => {
    if (!tipGivenInCash) hasNudgedForCashNoteRef.current = false;
  }, [tipGivenInCash]);

  return (
    <>
    <Modal
      visible
      transparent
      statusBarTranslucent
      navigationBarTranslucent
      animationType="slide"
      onRequestClose={dismiss}
    >
    <View className="flex-1" style={{ backgroundColor: colors.background }}>
      <AppHeader
        insideModal
        right={
          <>
            <HeaderBackButton onPress={dismiss} />
            <FeedbookWordmark size={24} />
          </>
        }
        left={
          <>
            {/* Envelope icon (2026-11-29, explicit user request) — same
                HeaderMailIcon OrderingHeader.tsx already uses, added here so
                the billing_link_cancelled notice (link-personal-account-
                members/respond-to-personal-account-link's own cancellation
                notifications) has somewhere to actually surface on this
                screen; this screen had no mail icon at all before. Ordered
                before HeaderMenu, same convention as OrderingHeader's own
                left cluster (that file's own comment: closer-to-center item
                listed first, "⋮" always last/outermost) — reads as mail
                sitting physically to the right of "⋮", exactly as asked. */}
            <HeaderMailIcon />
            <HeaderMenu />
          </>
        }
      />

      {/* Real bug (2026-11-10, user report, on a real Android device): the
          free-amount TextInput sits well down the page and the keyboard
          covered it with no way to see what was typed. Two earlier attempts
          failed: KeyboardAvoidingView behavior="height" on Android double-
          resized the screen (on top of Expo's own default window-resize)
          and squeezed everything into a sliver; a manual scrollToEnd() on
          focus overshot past the input (it isn't the last thing in this
          scroll view — the payment-preference section and SMS row still
          follow it) and left it just as cut off. KeyboardAwareScrollView
          (already the established, proven pattern for exactly this in
          email-auth.tsx/forgot-password.tsx/etc. — pure JS, no native
          module, so it works in plain Expo Go) measures the actually-
          focused input and scrolls precisely to it instead of guessing.
          The pay button moved inside it (was a separate fixed bar below the
          scroll area) so the library's own math accounts for it the same
          way email-auth.tsx's submit button already does, rather than
          risking the two fighting over how much room the keyboard leaves. */}
      <KeyboardAwareScrollView
        ref={scrollViewRef}
        style={{ flex: 1 }}
        contentContainerStyle={{ padding: 16, paddingBottom: 24 + insets.bottom }}
        keyboardShouldPersistTaps="handled"
        enableOnAndroid
        extraScrollHeight={80}
        keyboardOpeningTime={0}
        onScroll={(e) => {
          scrollYRef.current = e.nativeEvent.contentOffset.y;
        }}
        scrollEventThrottle={16}
      >
        {/* No longer fixed above this scroll area (2026-11-10, explicit
            request — both the account-info strip and the avatar carousel
            now scroll away with the rest of the content instead of staying
            pinned). Same StripCell + card chrome as AccountScreen.tsx's own
            number strip (2026-11-08, explicit request to match its styling
            exactly, not approximate it) — widened 2026-12-06 (explicit
            request) to match that strip's PERSONAL-tab content and order
            exactly too, not just its chrome: name, table, personal
            account, code — same accountStrip* keys/values AccountScreen.tsx
            itself uses (myFirstName, not the full displayName this used to
            show), replacing this screen's own now-removed, slightly
            differently-worded label keys. */}
        <View className="overflow-hidden rounded-xl bg-white" style={{ borderColor: colors.border, borderWidth: 1 }}>
          <View className="items-stretch px-1 py-2" style={{ flexDirection: rowDirection }}>
            <StripCell label={t('accountStripNameLabel')} value={myFirstName ?? '—'} />
            <View className="w-px" style={{ backgroundColor: colors.border }} />
            <StripCell label={t('accountStripTableLabel')} value={tableNumber ?? '—'} />
            <View className="w-px" style={{ backgroundColor: colors.border }} />
            <StripCell label={t('accountStripPersonalLabel')} value={personalAccountDisplay} />
            <View className="w-px" style={{ backgroundColor: colors.border }} />
            <StripCell label={t('accountStripCodeLabel')} value={reviewVerificationCode ?? '—'} icon="lock-closed" />
          </View>
        </View>

        {/* Moved above the carousel (2026-11-15, explicit request), styled
            as a dominant section heading — same text-lg font-bold treatment
            as billSummaryTipTitle/billSummaryPaymentPreferenceTitle below —
            instead of the small centered muted caption it used to be. "!"
            info button beside it (same spot) explains the add-member
            feature's own logic — same small light-blue circle +
            information-outline icon convention as AccountScreen.tsx's own
            info button (which explains the account-strip terms instead). */}
        {/* Real bug found live (2026-11-25): membership management (add/
            remove a friend) is the account OWNER's call alone — a dependent
            who reached this screen to pay their own share must not see it
            at all, hence hidden entirely for isDependent rather than just
            disabled. */}
        {!isDependent && (
        <View className="mt-4 items-center" style={{ flexDirection: rowDirection, gap: 8 }}>
          <Text className="text-lg font-bold" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
            {t('billSummaryAddFriendCaption')}
          </Text>
          <Pressable
            onPress={() => setAddFriendInfoOpen(true)}
            hitSlop={10}
            className="h-6 w-6 items-center justify-center rounded-full"
            style={{ backgroundColor: '#38BDF8' }}
          >
            <Ionicons name="information-outline" size={14} color="#FFFFFF" />
          </Pressable>
        </View>
        )}

        {/* ParticipantsRow renders its own edge-to-edge white strip with a
            border-bottom spanning the full screen width (see its own
            definition, AccountScreen.tsx) — the negative horizontal margin
            cancels out this ScrollView's own 16px side padding so it still
            reaches both edges now that it scrolls with everything else
            instead of sitting outside the padded area.
            Scoped to just this diner's own personal-account group — me plus
            whoever's actually been added (combinedGroupParticipantIds) —
            not the whole table (2026-11-15, explicit correction: this used
            to pass every session participant, the same full roster
            AccountScreen.tsx's general-account tab shows; this carousel is
            "who's in my account right now", which is just me until someone
            is actually added, not everyone sharing the table).
            removableParticipantIds/onRemoveParticipant (2026-11-15, explicit
            request) — an X badge on each added friend's own avatar, same
            styling as add-participants.tsx's own deselect badge; never
            includes participantId itself, so my own avatar never shows it.
            Real extension (2026-11-29, explicit user request, corrected same
            day — see handleRemoveParticipantFromCarousel's own comment): a
            dependent gets this SAME X badge on the OWNER's avatar (groupAnchorId),
            not their own — consistent with "the X always sits on the other
            party", the same rule the owner's side already follows — wired to
            handleCancelBillingLink rather than handleRemoveAccountMember,
            which stays the owner-only membership action it always was. Not
            conditioned on ownerCoversInFull/even-split: handleCancelBillingLink
            already handles cancelling either kind of active link, so this X
            works the same regardless of which mode the owner currently has
            selected, exactly like the owner's own X isn't split-mode-gated
            either. */}
        <View style={{ marginHorizontal: -16, marginTop: 8 }}>
          <ParticipantsRow
            participants={combinedGroupParticipantsOrdered}
            onAddPress={openFriendPicker}
            removableParticipantIds={isDependent ? new Set(groupAnchorId ? [groupAnchorId] : []) : new Set(myAccountMembers.map((m) => m.participantId))}
            onRemoveParticipant={handleRemoveParticipantFromCarousel}
            hideAddButton={isDependent}
          />
        </View>

        {/* Price breakdown — no row dividers, bigger text (2026-11-08,
            explicit request). */}
        <View className="mt-4 overflow-hidden rounded-xl bg-white px-4" style={{ borderColor: colors.border, borderWidth: 1 }}>
          {/* Real fix (2026-12-08, explicit user request, second pass) —
              the card's own title, same text TYPE and SIZE as
              billSummaryTipTitle's own real CARD-title usage below
              (text-lg font-bold — not its plain-row usage inside this
              same card, which stays unbolded on purpose). No border under
              it (third pass, explicit user request) — plain spacing only,
              no divider line directly below the title itself. */}
          <View className="items-center justify-between py-3" style={{ flexDirection: rowDirection }}>
            <Text className="text-lg font-bold" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
              {t('billSummaryBreakdownTitle')}
            </Text>
          </View>
          {/* Real fix (2026-12-13, explicit user request): with NO item-share
              at all touching this diner's own order, this row used to show
              anyway — poolable (the WHOLE order, since nothing is locked)
              under a label literally meaning "not shared", immediately
              followed by billSummaryOverallTotalLabel showing that exact
              same number again with no "פריטים משותפים" breakdown in
              between to explain the repeat. Reads like a display bug on its
              own. This row (and its sibling breakdown section below) now
              only renders when there's an actual share to explain — either
              shown separately or folded ("contained") into myOwnLineAmount
              — same condition either way: myItemShareLines.length, checked
              before either filter narrows it. A solo diner with zero shares
              now goes straight from the card title to the one real total.
              Real bug found live (2026-12-13, same day, follow-up report):
              that condition alone also hid this row for a diner WHO DOES
              have a combined billing group once their only share(s) with
              that group got void_item_shares_contained_in_group's own
              auto-cancel treatment (every share now fully contained in an
              even-split group, so myItemShareLines genuinely goes to zero)
              — the per-member breakdown right below (otherGroupMembers)
              still rendered unconditionally, so every member's OWN summary
              showed everyone else's amount but never their own first row.
              `|| hasGroup` restores it whenever a group exists regardless
              of whether any share remains to explain — myOwnLineAmount
              already collapses to plain poolable with zero contained share
              lines, so this is still always the diner's own real total. */}
          {(myItemShareLines.length > 0 || hasGroup) && (
            <View className="items-center justify-between py-3.5" style={{ flexDirection: rowDirection }}>
              <Text className="text-base" style={{ color: colors.ink }}>
                {/* Real fix (2026-12-13, explicit user report, same-day
                    follow-up): billSummaryMyOwnOrderLabel ("הסכום שלא
                    שותף") was worded specifically to contrast with an
                    item-share breakdown sitting right below it — wrong the
                    moment `|| hasGroup` above started rendering this row
                    with NO share involved at all (just friends added to a
                    personal account, nothing shared). Picks the
                    share-aware wording only when there's an actual share
                    to contrast against; otherwise the plain "your amount"
                    label, same "{name}'s amount" convention
                    billSummaryMemberOrderLabel already uses for everyone
                    else in this same list. */}
                {t(myItemShareLines.length > 0 ? 'billSummaryMyOwnOrderLabel' : 'billSummaryMyOwnAmountLabel')}
              </Text>
              <Text className="text-base font-semibold" style={{ color: colors.ink }}>
                {/* 2026-12-08: shows the poolable portion PLUS any item-share
                    line fully contained within this combined group (see
                    myOwnLineAmount's own comment) — only a share with an
                    outside party gets its own "פריטים משותפים" line below
                    instead. Still always sums to exactly `subtotal` either
                    way. */}
                ₪{formatPrice(myOwnLineAmount)}
              </Text>
            </View>
          )}
          {/* "Split this item with table-mates" Phase 2 continued
              (2026-12-08, explicit user request, live report: "132 should
              visibly show as 120 + 12") — one row per dish behind this
              diner's own itemShareLocked amount, in EITHER direction: a
              dish they ordered and shared out, or one someone else ordered
              that they accepted into. Same section title/shape works for
              both sides of a share, since it's always framed from THIS
              diner's own point of view ("your own share of this dish"),
              never the other party's. Sits directly under the viewer's own
              line above — together the two always sum to exactly
              `subtotal`, never double-counted. */}
          {shownItemShareLines.length > 0 && (
            // Top border dropped (2026-12-10, explicit user request) — this
            // section is a breakdown OF the "ההזמנה שלך" row right above it,
            // not a new, separate one; a divider line there read as
            // introducing something new instead of explaining what's
            // already there.
            <View className="py-2">
              <Text className="text-xs font-semibold" style={{ color: colors.textMuted, textAlign: physicalReadingStart(isRTL) }}>
                {/* Reuses AccountScreen.tsx's own exact title (same key,
                    not a new one) — same concept, same established term,
                    not worth inventing alternate phrasing for. */}
                {t('sharedItemsSectionTitle')}
              </Text>
              {shownItemShareLines.map((line, i) => (
                <View key={`${line.dishName}-${i}`} className="items-center justify-between py-1.5" style={{ flexDirection: rowDirection }}>
                  <Text className="flex-1 text-sm" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
                    {line.dishName}
                    {sharedWithParenthetical(line)}
                  </Text>
                  <Text className="text-sm font-semibold" style={{ color: colors.ink }}>
                    ₪{formatPrice(line.myShare)}
                  </Text>
                </View>
              ))}
            </View>
          )}
          {/* Per-member breakdown (2026-11-26, explicit user request) — one
              line per OTHER group member (name + their own order's
              subtotal), directly under the viewer's own line above, so it
              reads as one itemized list before the combined total — not a
              single lumped "X סועדים" figure with no way to see who ordered
              what. */}
          {otherGroupMembers.map((member) => (
            <View key={member.participantId} className="py-3.5">
              <View className="items-center justify-between" style={{ flexDirection: rowDirection }}>
                <Text className="text-base" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
                  {t('billSummaryMemberOrderLabel').replace('{name}', member.displayName)}
                </Text>
                <Text className="text-base font-semibold" style={{ color: colors.ink }}>
                  ₪{formatPrice(member.subtotal)}
                </Text>
              </View>
              {/* 'full' mode only (2026-12-10, explicit user request, live
                  report) — the owner's own combined total genuinely
                  includes this external lock (they're paying it), so the
                  itemized rows above it need this to add up transparently.
                  'even' mode deliberately stays silent about it (see
                  otherGroupMembers's own comment above) — there the final
                  total was fixed to never include it in the first place.
                  One row per dish, same shape as the viewer's own "פריטים
                  משותפים" section. Title corrected + rows enlarged
                  (2026-12-10, explicit user request, second pass): unlike
                  the removed 'even'-mode version, this amount really IS
                  part of what's being charged here (the owner is paying
                  it) — "not included" was the wrong claim; renamed to say
                  so, and given more visual weight since it's real, owed
                  money, not a footnote. Now also names the other party
                  (third pass, explicit user request — "כמו שמוצג אצל
                  אורי") — unlike 'even' mode, where that identity was
                  deliberately withheld (irrelevant money that was never
                  this viewer's business), 'full' mode means the OWNER is
                  the one actually paying it, same legitimate "what exactly
                  am I paying for" reason the viewer's own section already
                  names it for. sharedWithParenthetical is the exact same
                  helper that section uses, so the two can never phrase
                  this differently. */}
              {effectiveSplitMode === 'full' && member.externalItemShareLines.length > 0 && (
                <View className="mt-1.5">
                  <Text className="text-sm font-semibold" style={{ color: colors.textMuted, textAlign: physicalReadingStart(isRTL) }}>
                    {t('includedItemShareSectionTitle')}
                  </Text>
                  {member.externalItemShareLines.map((line, i) => (
                    <View key={`${member.participantId}-${line.dishName}-${i}`} className="items-center justify-between py-1" style={{ flexDirection: rowDirection }}>
                      <Text className="flex-1 text-sm" style={{ color: colors.textMuted, textAlign: physicalReadingStart(isRTL) }}>
                        {line.dishName}
                        {sharedWithParenthetical(line)}
                      </Text>
                      <Text className="text-sm font-semibold" style={{ color: colors.textMuted }}>₪{formatPrice(line.myShare)}</Text>
                    </View>
                  ))}
                </View>
              )}
            </View>
          ))}
          {/* Separator before the combined total (2026-11-26, explicit user
              request) — marks where the itemized per-diner list ends and the
              combined figure begins, same hairline convention as every other
              divider in this app (colors.border). Unconditional as of
              2026-12-08 (explicit user request) — hasGroup's own combined-
              order row and the solo-only "הסכום הכללי" row below are
              mutually exclusive, so this now sits right before whichever
              of the two actually renders, instead of only the group one. */}
          <View className="h-px" style={{ backgroundColor: colors.border }} />
          {/* Combined-group lines (2026-11-15, real feature) — only once a
              friend has actually been added. "Your share" only applies in
              even-split mode; in full-payment mode amountIOwe already equals
              combinedSubtotal, so showing both would just repeat the same
              number twice. Bolded (2026-11-26, explicit user request) — it's
              the sum closing out the itemized per-diner list above it, so it
              should read heavier than those regular-weight lines. */}
          {hasGroup && (
            <View className="items-center justify-between py-3.5" style={{ flexDirection: rowDirection }}>
              <Text className="text-base font-bold" style={{ color: colors.ink }}>
                {t('billSummaryGroupOrderLabel').replace('{n}', String(combinedGroupParticipantIds.length))}
              </Text>
              <Text className="text-lg font-bold" style={{ color: colors.ink }}>
                ₪{formatPrice(displayedCombinedTotal)}
              </Text>
            </View>
          )}
          {/* "Your share" shows whenever this diner's own amount due is the
              even share, not the combined total — always true for a
              dependent (they never pay "full for everyone", see
              amountIOwe's own comment), same as the owner's own even-split
              choice. */}
          {/* Value is amountIOwe, not myShareOfCombined (2026-11-25, second
              user report) — identical to myShareOfCombined in every case
              below EXCEPT ownerCoversInFull, where this diner's own real
              share is 0 (the owner is covering it), not their even slice. */}
          {hasGroup && (isDependent || splitMode === 'even') && (
            <View className="items-center justify-between py-3.5" style={{ flexDirection: rowDirection }}>
              <Text className="text-base" style={{ color: colors.ink }}>
                {t('billSummaryYourShareLabel')}
              </Text>
              <Text className="text-base font-semibold" style={{ color: colors.ink }}>
                ₪{formatPrice(amountIOwe)}
              </Text>
            </View>
          )}
          {/* Real fix (2026-12-08, explicit user request): the solo (no
              personal-account-group) case had no explicit "amount before
              tip" row at all — it jumped straight from the itemized own-
              order/shared-items lines above to the tip row below. Mirrors
              the group case's own "ההזמנה המשותפת"/"החלק שלך" pair just
              above — amountIOwe already equals subtotal for a solo diner,
              so this is the same real figure, just finally given its own
              visible line. */}
          {!hasGroup && (
            <View className="items-center justify-between py-3.5" style={{ flexDirection: rowDirection }}>
              <Text className="text-base font-bold" style={{ color: colors.ink }}>
                {t('billSummaryOverallTotalLabel')}
              </Text>
              <Text className="text-lg font-bold" style={{ color: colors.ink }}>
                ₪{formatPrice(amountIOwe)}
              </Text>
            </View>
          )}
          {/* myTipShare, not tipAmount (2026-12-03, explicit user request) —
              this row sits right under "Your share" (the food portion), so
              it shows this diner's own fair slice of the tip too, the same
              way "Your share" already does for the food — the two rows add
              up to this diner's own real Total below, not the whole
              group's. */}
          {tipAmount > 0 && (
            <View className="items-center justify-between py-3.5" style={{ flexDirection: rowDirection }}>
              <Text className="text-base" style={{ color: colors.ink }}>
                {t('billSummaryTipTitle')}
              </Text>
              <Text className="text-base font-semibold" style={{ color: colors.ink }}>
                ₪{formatPrice(myTipShare)}
              </Text>
            </View>
          )}
          {/* `total` (includes a cash-declared tip), not `chargeNow`
              (2026-12-21, explicit user request/correction — this row used
              to show chargeNow, so a diner who chose to hand the tip over
              in cash saw a "מחיר" line that silently left it out entirely).
              This breakdown line is now always the diner's real full amount
              — food plus tip, regardless of how the tip gets paid; only the
              bottom "בצעו תשלום" button itself (chargeNow, unchanged) still
              excludes a cash-declared tip from the actual card charge, now
              flagged there directly via its own "ללא טיפ" sticker. */}
          <View className="items-center justify-between py-3.5" style={{ flexDirection: rowDirection }}>
            <Text className="text-lg font-bold" style={{ color: colors.ink }}>
              {t('billSummaryTotalLabel')}
            </Text>
            <Text className="text-lg font-bold" style={{ color: colors.success }}>
              ₪{formatPrice(total)}
            </Text>
          </View>
          {/* Real feature (2026-12-02), reworded 2026-12-21 (see the row
              above's own comment) — the breakdown's "מחיר" row above now
              already includes a cash-declared tip, so this no longer
              explains an exclusion THERE; it explains the real remaining
              gap instead, between that full figure and what the card charge
              below actually collects right now. */}
          {chargeNow !== total && (
            // myTipShare, not tipAmount (2026-12-03) — the actual gap between
            // this diner's own total above and chargeNow is their own tip
            // share, not the whole group's tip (see myTipShare's own
            // comment); the cash-delivery note elsewhere still tells whoever
            // is physically at the table to leave the FULL tipAmount, since
            // that's a real one-time cash handoff, not a per-diner split.
            <Text className="pb-1 text-xs" style={{ color: colors.textMuted, textAlign: physicalReadingStart(isRTL) }}>
              {t('billSummaryTipExcludedFromChargeNote').replace('{amount}', formatPrice(myTipShare))}
            </Text>
          )}
          {/* 2026-11-08, explicit request — directly under the total line. */}
          <Text className="pb-3 text-xs" style={{ color: colors.textMuted, textAlign: physicalReadingStart(isRTL) }}>
            {t('billSummaryVatNote')}
          </Text>
        </View>

        {/* Real split/full-payment choice (2026-11-15, explicit request,
            replaces the earlier "coming soon" placeholder). Hidden entirely,
            not just dimmed, while no one has been added to THIS diner's own
            personal account yet (2026-11-15, user correction — the original
            version checked "anyone else at the whole table," which is
            wrong: a shared table can seat several unrelated parties, each
            with their own untouched personal account, see
            session_participants.billed_to_participant_id's own comment).
            Equal split is the default/pre-selected value (explicit
            request). Sitting directly on the screen's own background now,
            no card/title wrapper (2026-11-15, explicit correction — the
            "אופן התשלום" card itself is gone, just the two buttons), same
            visual language as the tip card's own percent chips: selected =
            filled royalBlue, unselected = white with a border. */}
        {/* Owner-only (2026-11-25, see groupAnchorId's own comment) — a
            dependent never chooses full-vs-even; they always pay their own
            even share, and only ever reach this screen when the owner's own
            live choice already is 'even' (AccountScreen.tsx blocks them
            entirely otherwise). */}
        {!isDependent && hasGroup && (
          <View className="mt-4" style={{ flexDirection: rowDirection, gap: 8 }}>
            <Pressable
              onPress={() => setSplitMode('even')}
              className="flex-1 items-center rounded-lg border py-3"
              style={{ borderColor: splitMode === 'even' ? colors.royalBlue : colors.border, backgroundColor: splitMode === 'even' ? colors.royalBlue : '#FFFFFF' }}
            >
              <Text className="text-center text-sm font-medium" style={{ color: splitMode === 'even' ? '#FFFFFF' : colors.ink }}>
                {t('billSummarySplitEquallyButton')}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setSplitMode('full')}
              className="flex-1 items-center rounded-lg border py-3"
              style={{ borderColor: splitMode === 'full' ? colors.royalBlue : colors.border, backgroundColor: splitMode === 'full' ? colors.royalBlue : '#FFFFFF' }}
            >
              <Text className="text-center text-sm font-medium" style={{ color: splitMode === 'full' ? '#FFFFFF' : colors.ink }}>
                {t('billSummaryPayFullForGroupButton')}
              </Text>
            </Pressable>
          </View>
        )}

        {/* Tip card + payment-preference card below (2026-11-25, second user
            report): both hidden entirely once ownerCoversInFull — there is
            nothing for this dependent to tip or choose a payment method
            for anymore; the pay-button section further down replaces them
            with a single end-visit notice + button instead. */}
        {!ownerCoversInFull && (
        <>
        {/* Tip — its own card, redesigned 2026-11-10 (explicit user
            decision, replacing the 2026-11-09 restaurant-policy version):
            no more on/off switch — the card is always offered, and the
            diner always makes an explicit choice (0% included) rather than
            starting from a restaurant-set default. Percent chips fixed at
            0/5/10/15/20/25 plus a free-amount option, same chip visual
            language as MenuBrowser.tsx's own FilterChip. */}
        <View className="mt-4 overflow-hidden rounded-xl bg-white px-4 py-3" style={{ borderColor: colors.border, borderWidth: 1 }}>
          {/* Bumped from text-sm to a dominant text-lg (2026-11-10, explicit
              request), same as billSummaryPaymentPreferenceTitle below. */}
          <Text className="text-lg font-bold" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
            {t('billSummaryTipTitle')}
          </Text>
          {/* Encouraging explanation (2026-11-10, explicit request) in place
              of the old toggle-adjacent question — this app pools tips
              across the whole team (project_payments_and_cancellation_rules),
              so the copy speaks to that directly rather than a generic
              "want to tip?" prompt. "!" alert-circle in #38BDF8 (2026-11-10,
              explicit request) — this app's own established attention-mark
              convention for an informational note, not an error (same
              icon/color pairing this screen's own too-low-amount note uses
              further down, and AvailabilityNoticeBanner.tsx/MenuBrowser.tsx
              elsewhere). */}
          <View className="mt-1 items-start" style={{ flexDirection: rowDirection, gap: 5 }}>
            <Ionicons name="alert-circle" size={16} color="#38BDF8" style={{ marginTop: 1 }} />
            <Text className="flex-1 text-xs leading-4" style={{ color: colors.textMuted, textAlign: physicalReadingStart(isRTL) }}>
              {t('billSummaryTipEncouragementMessage')}
            </Text>
          </View>
          {/* "X סועדים נתנו טיפ היום" (2026-11-10, explicit request) — same
              real-data-only rule and exact styling as MenuBrowser.tsx's own
              dish order-activity line (colors.bottleGreen), never shown at
              zero. */}
          {tippersToday !== null && tippersToday > 0 && (
            <Text
              className="mt-1.5 text-[11px] font-medium"
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.75}
              style={{ color: colors.bottleGreen, textAlign: physicalReadingStart(isRTL) }}
            >
              {tippersToday === 1 ? t('billSummaryTipperCountSingularLabel') : t('billSummaryTipperCountLabel').replace('{count}', String(tippersToday))}
            </Text>
          )}
          <View className="mt-3">
            {/* Two "tabs" (2026-11-10, explicit request): tipMode==='percent'
                (the default) shows this one-row strip of all six chips —
                flex-1 each, not flexWrap, so all six always share exactly
                one row regardless of screen width, never wrapping to a
                second line. Tapping "סכום" below switches tipMode to
                'custom', which hides this whole row — not just visually
                dims it — in favor of the free-amount input underneath. */}
            {tipMode === 'percent' && (
              <View style={{ flexDirection: rowDirection, gap: 6 }}>
                {tipPercentOptions.map((percent) => {
                  const selected = tipPercent === percent;
                  return (
                    <Pressable
                      key={percent}
                      onPress={() => setTipPercent(percent)}
                      className="flex-1 items-center rounded-lg border py-2"
                      style={{ borderColor: selected ? colors.royalBlue : colors.border, backgroundColor: selected ? colors.royalBlue : '#FFFFFF' }}
                    >
                      <Text className="text-sm font-medium" style={{ color: selected ? '#FFFFFF' : colors.ink }}>{percent}%</Text>
                    </Pressable>
                  );
                })}
              </View>
            )}
            {/* The "סכום" tab itself — its own row below the percent strip
                (2026-11-10, explicit request), not a seventh chip mixed into
                that row. Sized to its own content (not full-width), aligned
                to the row's own reading-start side via a single-child flex
                row container — same technique already used elsewhere in
                this app for a non-stretching flex child (see i18n.tsx's own
                comment on why a literal alignSelf isn't trusted here).
                Tapping it while already selected used to toggle back to the
                percent tab (2026-11-10, user correction: not obvious to a
                diner — a double-tap-to-undo isn't a real affordance). A
                dedicated "אחוז טיפ" chip now appears alongside it once
                selected instead, an explicit, visible way back. */}
            <View className="mt-2" style={{ flexDirection: rowDirection, gap: 6 }}>
              {tipMode === 'custom' && (
                <Pressable
                  onPress={() => setTipMode('percent')}
                  className="items-center rounded-lg border px-3 py-2"
                  style={{ borderColor: colors.border, backgroundColor: '#FFFFFF' }}
                >
                  <Text className="text-sm font-medium" style={{ color: colors.ink }}>{t('billSummaryTipPercentChip')}</Text>
                </Pressable>
              )}
              <Pressable
                onPress={() => setTipMode('custom')}
                className="items-center rounded-lg border px-3 py-2"
                style={{ borderColor: tipMode === 'custom' ? colors.royalBlue : colors.border, backgroundColor: tipMode === 'custom' ? colors.royalBlue : '#FFFFFF' }}
              >
                <Text className="text-sm font-medium" style={{ color: tipMode === 'custom' ? '#FFFFFF' : colors.ink }}>
                  {t('billSummaryTipCustomAmountChip')}
                </Text>
              </Pressable>
            </View>
            {tipMode === 'custom' && (
              <TextInput
                value={tipCustomAmount}
                onChangeText={setTipCustomAmount}
                placeholder={t('billSummaryTipCustomAmountPlaceholder')}
                placeholderTextColor="#9CA3AF"
                keyboardType="decimal-pad"
                className="mt-3 rounded-xl border px-4 py-3 text-sm"
                style={{ borderColor: colors.border, color: colors.ink, textAlign: physicalReadingStart(isRTL) }}
              />
            )}
            {/* Friendly, warm floor message (2026-11-10, explicit request) —
                shown only once the diner has actually typed something that
                doesn't clear the 5%-of-subtotal floor, not as a blocking
                error but as a quiet explanation; the pay button simply
                stays disabled underneath it in the meantime (hasChosenTip).
                "!" alert-circle in #38BDF8, this app's own established
                attention-mark convention for an informational note, not an
                error (see AvailabilityNoticeBanner.tsx/MenuBrowser.tsx's own
                addon-group hint for the same icon/color pairing). */}
            {tipMode === 'custom' && tipCustomAmount.trim() !== '' && !customTipMeetsMinimum && (
              <View className="mt-3 items-start" style={{ flexDirection: rowDirection, gap: 5 }}>
                <Ionicons name="alert-circle" size={18} color="#38BDF8" style={{ marginTop: 1 }} />
                <Text className="flex-1 text-[11px] leading-4" style={{ color: colors.textMuted, textAlign: physicalReadingStart(isRTL) }}>
                  {t('billSummaryTipCustomAmountTooLowMessage').replace('{amount}', formatPrice(minimumTipAmount))}
                </Text>
              </View>
            )}
          </View>
          {/* Real feature (2026-12-02, explicit user request) — lets the
              diner declare the tip will be handed to staff in cash at the
              table instead of riding along with the card charge. See
              tipGivenInCash's own comment above for why this is shown only
              once there's a real tip and the bill is being paid by card, and
              for the honest limitation (self-declared, never enforced). */}
          {tipAmount > 0 && paymentMethod === 'card' && (
            <View className="mt-4 border-t pt-3" style={{ borderColor: colors.border }}>
              <Text className="mb-1.5 text-xs font-semibold" style={{ color: colors.textMuted, textAlign: physicalReadingStart(isRTL) }}>
                {t('billSummaryTipDeliveryLabel')}
              </Text>
              <View style={{ flexDirection: rowDirection, gap: 8 }}>
                <Pressable
                  onPress={() => setTipGivenInCash(false)}
                  className="flex-1 items-center rounded-lg border py-2.5"
                  style={{ borderColor: !tipGivenInCash ? colors.royalBlue : colors.border, backgroundColor: !tipGivenInCash ? colors.royalBlue : '#FFFFFF' }}
                >
                  <Text className="text-center text-sm font-medium" style={{ color: !tipGivenInCash ? '#FFFFFF' : colors.ink }}>
                    {t('billSummaryTipDeliveryWithPaymentButton')}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={() => setTipGivenInCash(true)}
                  className="flex-1 items-center rounded-lg border py-2.5"
                  style={{ borderColor: tipGivenInCash ? colors.royalBlue : colors.border, backgroundColor: tipGivenInCash ? colors.royalBlue : '#FFFFFF' }}
                >
                  <Text className="text-center text-sm font-medium" style={{ color: tipGivenInCash ? '#FFFFFF' : colors.ink }}>
                    {t('billSummaryTipDeliveryCashButton')}
                  </Text>
                </Pressable>
              </View>
              {tipGivenInCash && (
                <View
                  className="mt-2.5 items-start"
                  style={{ flexDirection: rowDirection, gap: 5 }}
                  onLayout={(e) => {
                    if (hasNudgedForCashNoteRef.current) return;
                    hasNudgedForCashNoteRef.current = true;
                    const height = e.nativeEvent.layout.height;
                    scrollViewRef.current?.scrollToPosition(0, scrollYRef.current + height, false);
                  }}
                >
                  <Ionicons name="alert-circle" size={16} color="#38BDF8" style={{ marginTop: 1 }} />
                  <Text className="flex-1 text-xs leading-4" style={{ color: colors.textMuted, textAlign: physicalReadingStart(isRTL) }}>
                    {t('billSummaryTipDeliveryCashNote').replace('{amount}', formatPrice(tipAmount))}
                  </Text>
                </View>
              )}
            </View>
          )}
        </View>

        {/* Payment preference — no row dividers, equal padding on every row
            (2026-11-08, explicit "symmetric spacing" request). Title moved
            inside the card itself (2026-11-10, explicit request — was a
            separate heading floating above it), matching how
            billSummaryTipTitle sits inside its own card above. */}
        <View className="mt-6 overflow-hidden rounded-xl bg-white px-4" style={{ borderColor: colors.border, borderWidth: 1 }}>
          <Text className="pt-3 text-lg font-bold" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
            {t('billSummaryPaymentPreferenceTitle')}
          </Text>
          <Pressable onPress={() => setPaymentMethod('card')} className="items-center py-3.5" style={{ flexDirection: rowDirection, gap: 10 }}>
            <Ionicons
              name={paymentMethod === 'card' ? 'radio-button-on' : 'radio-button-off'}
              size={20}
              color={paymentMethod === 'card' ? colors.royalBlue : colors.textMuted}
            />
            <Text className="flex-1 text-sm" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
              {t('billSummaryCardLabel')}
            </Text>
          </Pressable>
          {/* pt-3.5 pb-1, not the symmetric py-3.5 every other row here
              uses (2026-11-08, explicit request to tighten the gap to the
              note right below it — this row's own bottom padding was the
              entire gap). */}
          <Pressable onPress={() => setPaymentMethod('cash')} className="items-center pb-1 pt-3.5" style={{ flexDirection: rowDirection, gap: 10 }}>
            <Ionicons
              name={paymentMethod === 'cash' ? 'radio-button-on' : 'radio-button-off'}
              size={20}
              color={paymentMethod === 'cash' ? colors.royalBlue : colors.textMuted}
            />
            <Text className="flex-1 text-sm" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
              {t('billSummaryCashOption')}
            </Text>
          </Pressable>
          {/* Permanently visible (2026-11-08, explicit correction — no
              longer conditional on "מזומן" actually being selected).
              Indented to align with the "מ" of "מזומן" right above it, not
              the row's own edge: the radio row's icon (20) + its gap (10)
              is exactly how far that text starts from the edge, so this
              note gets the same inset instead of its own flush margin
              (2026-11-08, second explicit correction). Darker green
              (discountGreenDark, same shade as the discount badges'
              background elsewhere in this app) — plain `success` read as
              too light once it was no longer paired with a checkmark icon. */}
          <Text
            className="pb-3.5 text-xs font-semibold leading-4"
            style={{ color: colors.discountGreenDark, textAlign: physicalReadingStart(isRTL), [physicalReadingStart(isRTL) === 'right' ? 'marginRight' : 'marginLeft']: 30 }}
          >
            {t('billSummaryCashNote')}
          </Text>
          {/* pt-6, not the plain py-3.5 every other row here uses
              (2026-11-08, explicit request for more separation from the
              radio buttons/cash note above it). */}
          <Pressable onPress={() => setSmsReceipt((v) => !v)} className="items-center pb-3.5 pt-6" style={{ flexDirection: rowDirection, gap: 10 }}>
            <Ionicons name={smsReceipt ? 'checkbox' : 'square-outline'} size={20} color={smsReceipt ? colors.royalBlue : colors.textMuted} />
            <Text className="flex-1 text-sm" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
              {t('billSummarySmsReceiptLabel')}
            </Text>
          </Pressable>
        </View>
        </>
        )}

        {/* Pay button (2026-11-10, moved in here from a separate fixed bar
            below the scroll area — see KeyboardAwareScrollView's own
            comment above for why) — mt-4 fills in for that bar's own pt-3,
            insets.bottom already folded into the outer contentContainerStyle's
            own paddingBottom instead of repeated here. */}
        <View className="mt-4">
          {/* Real bug found live (2026-11-25, second report): a dependent
              whose group owner picked "תשלום מלא עליי" used to still see
              the regular tip-required hint and an ACTIVE "בצעו תשלום"
              button for a bill that's no longer theirs to pay — the owner
              can flip to 'full' live, AFTER this diner already has this
              screen open (see effectiveSplitMode's own comment above), so
              this has to branch on that live state, not on what
              AccountScreen.tsx checked before this screen ever mounted.
              Real correction (2026-11-26, third report): the action here is
              "cancel the link and pay my own share" (handleCancelBillingLink,
              see its own comment above), not "end visit" — an earlier
              version of this wrongly used leave-session/EndVisitReasonModal
              for this exact state, since removed. */}
          {ownerCoversInFull ? (
            <>
              <View className="mb-3 items-center rounded-xl border px-3 py-2.5" style={{ backgroundColor: '#EAF6FD', borderColor: '#BAE6FD' }}>
                <View className="w-full items-start" style={{ flexDirection: rowDirection, gap: 6 }}>
                  <Ionicons name="alert-circle" size={18} color="#38BDF8" style={{ marginTop: 1 }} />
                  <Text className="flex-1 text-xs leading-4" style={{ color: '#1B2430', textAlign: physicalReadingStart(isRTL) }}>
                    {t('billSummaryOwnerCoversInFullMessage')
                      .replace('{name}', ownerParticipant?.displayName ?? '')
                      .replace('{chooseVerb}', ownerParticipant?.gender === 'male' ? 'בחר' : ownerParticipant?.gender === 'female' ? 'בחרה' : 'בחר/ה')}
                  </Text>
                </View>
              </View>
              <Pressable
                onPress={() => void handleCancelBillingLink()}
                disabled={cancellingBillingLink}
                className="items-center justify-center rounded-xl border"
                style={{ borderColor: colors.danger, minHeight: 48, opacity: cancellingBillingLink ? 0.6 : 1 }}
              >
                <Text className="text-lg font-semibold" style={{ color: colors.danger }}>
                  {t('billingLinkCancelButton')}
                </Text>
              </Pressable>
            </>
          ) : (
            <>
          {/* Required-choice hint (2026-11-10, explicit request): the button
              below stays disabled until the diner has picked a tip chip or a
              valid free amount — no default is ever pre-selected for them,
              0% included, so this explains why rather than leaving a
              disabled button unexplained. */}
          {/* Real bug found live (2026-11-25): see hasPendingRequest's own
              comment above — this is the explanation + way out, same "!"
              notice recipe as AvailabilityNoticeBanner.tsx/this screen's own
              tip-floor note (#38BDF8/#EAF6FD/#BAE6FD, never an invented
              color). Shown instead of the tip-required hint below when both
              would otherwise apply — the pending request is the one that
              actually needs acting on. */}
          {!isDependent && hasPendingRequest && (
            <View className="mb-3 items-center rounded-xl border px-3 py-2.5" style={{ backgroundColor: '#EAF6FD', borderColor: '#BAE6FD', position: 'relative' }}>
              {/* Countdown badge (2026-11-25, explicit user request) — fixed
                  physical bottom-left corner, not reading-direction-relative
                  (same "physical, not logical" choice as the approver's own
                  badge in GlobalBillingLinkListener). */}
              {pendingRequestCountdown !== null && (
                <View
                  className="items-center rounded-full"
                  style={{ position: 'absolute', bottom: 8, left: 8, flexDirection: 'row', gap: 3, backgroundColor: colors.royalBlue, paddingHorizontal: 8, paddingVertical: 3 }}
                >
                  <Ionicons name="timer-outline" size={12} color="#FFFFFF" />
                  <Text className="text-[11px] font-bold text-white">{formatCountdown(pendingRequestCountdown)}</Text>
                </View>
              )}
              <View className="w-full items-start" style={{ flexDirection: rowDirection, gap: 6 }}>
                <Ionicons name="alert-circle" size={18} color="#38BDF8" style={{ marginTop: 1 }} />
                <Text className="flex-1 text-xs leading-4" style={{ color: '#1B2430', textAlign: physicalReadingStart(isRTL) }}>
                  {t('billSummaryPendingRequestBlocksPaymentMessage')}
                </Text>
              </View>
              <Pressable
                onPress={handleCancelPendingRequests}
                disabled={linkingFriends}
                className="mt-2.5 items-center rounded-lg border px-4 py-2"
                style={{ borderColor: colors.danger, opacity: linkingFriends ? 0.6 : 1 }}
              >
                <Text className="text-sm font-semibold" style={{ color: colors.danger }}>
                  {t('cancelPendingRequestButton')}
                </Text>
              </Pressable>
            </View>
          )}
          {/* Real gap found live (2026-12-02, explicit user request): the
              dependent's own counterpart to the owner's notice above — same
              "!" notice recipe, no cancel button (only the owner can cancel
              their own request, not a dependent) and no sender-countdown-
              badge styling conflict, just the informational timer. Blocks
              payment for the exact same reason: the owner is mid-way through
              adding ANOTHER member, and this diner's own fair even-share
              would change the moment that request is approved — paying now,
              before it resolves, would settle at a stale split. */}
          {isDependent && paymentBlockedByPendingRequest && (
            // Real fix (2026-12-02, explicit user report): no cancel button
            // here (unlike the owner's own box above) to naturally push
            // content above the absolute-positioned countdown badge, so a
            // generous bottom padding reserves room for it explicitly —
            // without this, a 2-line message (this one runs longer than the
            // owner's own) had its own last line sit right under the badge.
            <View className="mb-3 items-center rounded-xl border px-3 pb-12 pt-2.5" style={{ backgroundColor: '#EAF6FD', borderColor: '#BAE6FD', position: 'relative' }}>
              {ownerPendingRequestCountdown !== null && (
                <View
                  className="items-center rounded-full"
                  style={{ position: 'absolute', bottom: 8, left: 8, flexDirection: 'row', gap: 3, backgroundColor: colors.royalBlue, paddingHorizontal: 8, paddingVertical: 3 }}
                >
                  <Ionicons name="timer-outline" size={12} color="#FFFFFF" />
                  <Text className="text-[11px] font-bold text-white">{formatCountdown(ownerPendingRequestCountdown)}</Text>
                </View>
              )}
              <View className="w-full items-start" style={{ flexDirection: rowDirection, gap: 6 }}>
                <Ionicons name="alert-circle" size={18} color="#38BDF8" style={{ marginTop: 1 }} />
                {/* Real fix (2026-12-02, explicit user report): "הבעלים" read
                    too formal/impersonal — named by their real display name
                    instead, same convention as billSummaryOwnerCoversInFullMessage
                    right above (which already does this). Verb gendered from
                    ownerParticipant's own real gender when set (same data
                    this session's gender feature already carries on every
                    participant), falling back to the slash-notation neutral
                    otherwise — same convention as GlobalBillingLinkListener's
                    own Hebrew-only gendering. */}
                <Text className="flex-1 text-xs leading-4" style={{ color: '#1B2430', textAlign: physicalReadingStart(isRTL) }}>
                  {t('billSummaryOwnerAddingMemberBlocksPaymentMessage')
                    .replace('{name}', ownerParticipant?.displayName ?? '')
                    .replace('{addingVerb}', ownerParticipant?.gender === 'male' ? 'מוסיף' : ownerParticipant?.gender === 'female' ? 'מוסיפה' : 'מוסיף/ה')}
                </Text>
              </View>
            </View>
          )}
          {/* Real fix (2026-12-02, explicit user request): the generic
              "pick a percentage" hint made no sense once the diner is
              already in custom-amount mode — there's no percentage chip to
              pick. Tailored message instead, stating the real minimum in
              both forms (percentage and the actual rounded ₪ amount), same
              figures as the tip card's own too-low note above. */}
          {/* "Split this item with table-mates" Phase 2 (2026-12-08) — same
              alert-circle/#38BDF8/#EAF6FD/#BAE6FD "!" notice recipe as the
              pending-add-member boxes above, but a single read-only box
              regardless of owner/dependent role: whoever in this combined
              group has the unresolved share, it's not an action this
              screen can offer to cancel (that lives on AccountScreen.tsx's
              own per-dish icon) — just an explanation for why paying is
              blocked right now. */}
          {paymentBlockedByPendingItemShare && (
            <View className="mb-3 items-center rounded-xl border px-3 py-2.5" style={{ backgroundColor: '#EAF6FD', borderColor: '#BAE6FD' }}>
              <View className="w-full items-start" style={{ flexDirection: rowDirection, gap: 6 }}>
                <Ionicons name="alert-circle" size={18} color="#38BDF8" style={{ marginTop: 1 }} />
                <Text className="flex-1 text-xs leading-4" style={{ color: '#1B2430', textAlign: physicalReadingStart(isRTL) }}>
                  {t('billSummaryItemSharePendingBlocksPaymentMessage')}
                </Text>
              </View>
            </View>
          )}
          {!paymentBlocked && !hasChosenTip && (
            <Text className="mb-2 text-center text-xs" style={{ color: colors.textMuted }}>
              {tipMode === 'custom'
                ? t('billSummaryCustomTipMinimumRequiredHint').replace('{amount}', formatPrice(minimumTipAmount))
                : t('billSummaryTipRequiredHint')}
            </Text>
          )}
          {/* Reverted the 3-slot flex-row redesign (2026-12-21, explicit
              user report): flex:1-centering "בצעו תשלום" only within the
              space left over after the (now variable-width) side slots
              visibly shifted the label off the button's own true center —
              worse than the overlap it was meant to fix. Back to the
              original scheme: the label is plain-centered across the WHOLE
              button (items-center/justify-center below), and the price
              badge + people glyph are each independently position:absolute
              on top of it (left:12 / right:12, physical sides regardless of
              RTL/LTR). The "ללא טיפ" sticker (2026-12-21, explicit user
              request, second correction) is no longer a same-row neighbor of
              the price pill at all — a neighbor only ever re-opens the same
              overlap/centering problem once it's wide enough. Anchored
              instead as a small corner badge hanging off the price pill's
              own bottom-right corner (bottom:-8, right:-6 relative to the
              pill's own box — the wrapping View below has no other
              in-flow child, so its box exactly matches the pill's, and
              nothing here clips an absolutely-positioned child that extends
              past it), so it adds zero width to anything and can never
              shift the centered label again. */}
          <Pressable
            onPress={() => void handlePayButtonPress()}
            disabled={!hasChosenTip || closing || cashCalling || paymentBlocked}
            className="items-center justify-center rounded-xl"
            style={{ backgroundColor: colors.royalBlue, minHeight: 48, opacity: !hasChosenTip || closing || cashCalling || paymentBlocked ? 0.7 : 1 }}
          >
            <Text className="text-lg font-semibold text-white">{t('billSummaryPayButton')}</Text>
            {/* Real feature (2026-12-02, explicit user request) — same badge/
                icon convention as AccountScreen.tsx's own "סגרו חשבון" button
                (see that file's own comments for the full history: bidi-safe
                number-then-₪ order, physical left/right rather than
                start/end, people glyph only for a real combined account).
                chargeNow, not total — the amount this exact button press
                actually charges right now (already excludes a cash-declared
                tip when relevant, see chargeNow's own comment above). */}
            <View style={{ position: 'absolute', left: 12, top: '50%', height: 24, marginTop: -12 }}>
              <View className="items-center justify-center rounded-full bg-white px-3" style={{ height: 24 }}>
                <View className="items-center" style={{ flexDirection: rowDirection, gap: 4 }}>
                  <Text className="text-base font-bold" style={{ color: colors.royalBlue }}>
                    {formatPrice(chargeNow)}
                  </Text>
                  <Text className="text-base font-bold" style={{ color: colors.royalBlue }}>
                    ₪
                  </Text>
                </View>
              </View>
              {/* Corner badge (2026-12-21) — same small green-sticker/
                  white-text recipe as MenuBrowser.tsx's own discount-saved
                  badge (colors.discountGreenDark), reused here rather than
                  invented fresh. Only while the card charge genuinely
                  excludes a cash-declared tip (same condition as the
                  breakdown's own explanatory note above it).
                  Resized three times (2026-12-21): 9px (too big, covered
                  the "301" price text) → 7px (explicit user report: too
                  small/illegible) → 8px → 9px again, a touch smaller than
                  the very first try (px-1, not px-1.5) with the offset below
                  growing to match each time, so a slightly bigger badge
                  still only has its innermost sliver touching the pill's
                  corner rather than sitting back on top of the digits.
                  `bottom` nudged up afterward (2026-12-21, explicit user
                  request) — `right` untouched, this only lifts the badge a
                  bit closer to the pill's own vertical center. */}
              {chargeNow !== total && (
                <View
                  className="items-center justify-center rounded px-1"
                  style={{ position: 'absolute', bottom: -9, right: -13, paddingVertical: 1, backgroundColor: colors.discountGreenDark }}
                >
                  <Text className="text-[9px] font-bold leading-tight text-white">{t('billSummaryNoTipChargeBadge')}</Text>
                </View>
              )}
            </View>
            {hasGroup && (
              <View style={{ position: 'absolute', right: 12, top: '50%', height: 24, marginTop: -12, justifyContent: 'center' }}>
                <Ionicons name="people" size={22} color="#FFFFFF" />
              </View>
            )}
          </Pressable>
          {/* Even-split dependent self-cancel (2026-11-29, explicit user
              request): the approving side can also change their mind under
              even-split, not just under ownerCoversInFull — reuses the same
              handleCancelBillingLink/billingLinkCancelButton as that branch
              above. isDependent alone is enough to gate this: a dependent
              reaching this ELSE branch (not the ownerCoversInFull one above)
              is, by definition, in even mode (see ownerCoversInFull's own
              comment). De-emphasized vs. the primary pay button above — this
              is a secondary, optional action here, unlike in the
              ownerCoversInFull branch where it's the only action. */}
          {isDependent && (
            <Pressable
              onPress={() => void handleCancelBillingLink()}
              disabled={cancellingBillingLink}
              className="mt-2.5 items-center justify-center"
              style={{ opacity: cancellingBillingLink ? 0.6 : 1 }}
            >
              <Text className="text-sm font-semibold" style={{ color: colors.danger }}>
                {t('billingLinkCancelButton')}
              </Text>
            </Pressable>
          )}
            </>
          )}
        </View>
      </KeyboardAwareScrollView>

      <Modal visible={closeDoneOpen} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={handleCloseDone}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-sm items-center rounded-2xl bg-white p-5">
            <View className="mb-3 h-12 w-12 items-center justify-center rounded-full" style={{ backgroundColor: colors.successSoft }}>
              <Ionicons name="checkmark" size={26} color={colors.success} />
            </View>
            <Text className="mb-2 text-center text-lg font-bold text-[#1B2430]">
              {myFirstName ? `${t('endVisitDoneGreetingPrefix')}${myFirstName}!` : t('endVisitDoneGreetingFallback')}
            </Text>
            {/* Real bug found live (2026-11-09): this used to reuse
                endVisitDoneMessage ("your visit has ended") — the exact
                "end visit without ordering" copy, wrong for a payment
                confirmation. Dedicated message now, same as this screen's
                own real payment-completed notification (see
                confirm-card-payment/index.ts's own comment). */}
            <Text className="mb-5 text-center text-sm leading-5 text-[#6E6A61]">{t('billSummaryPaymentDoneMessage')}</Text>
            {paymentReceiptNumber && (
              <Text className="mb-4 text-center text-sm font-semibold text-[#1B2430]">
                {t('billSummaryReceiptNumberLabel')} {paymentReceiptNumber}
              </Text>
            )}
            {/* Dedicated "אישור" label (2026-12-21, explicit user request),
                not the shared `gotIt` ("הבנתי") every other modal in this app
                uses — this is the one real payment-confirmation moment on
                this screen, singled out on purpose; every other dismiss
                button here is untouched. */}
            <Pressable onPress={handleCloseDone} className="w-full items-center rounded-lg py-3" style={{ backgroundColor: colors.royalBlue }}>
              <Text className="font-semibold text-white">{t('billSummaryPaymentDoneConfirmButton')}</Text>
            </Pressable>
            <Pressable onPress={handleGoToReviewFromDone} className="mt-3 items-center py-1">
              <Text className="text-sm font-semibold" style={{ color: colors.royalBlue }}>{t('reviewInviteLink')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      <ErrorModal
        visible={closeFailedMessage !== null}
        title={t('billSummaryCloseFailedTitle')}
        message={closeFailedMessage ?? ''}
        dismissLabel={t('gotIt')}
        onDismiss={() => setCloseFailedMessage(null)}
      />

      {/* Cancel-the-link flow for ownerCoversInFull (2026-11-26, third user
          report) — handleCancelBillingLink's own call succeeds or fails
          silently into a live re-render (participants refresh is what
          actually takes this diner out of ownerCoversInFull), so the only
          modal needed here is the failure case; same copy as
          AccountScreen.tsx's own billedToInfoOpen cancel button for the
          exact same underlying action. */}
      <ErrorModal
        visible={cancelBillingLinkErrorMessage !== null}
        title={t('billingLinkCancelFailedTitle')}
        message={cancelBillingLinkErrorMessage ?? ''}
        dismissLabel={t('gotIt')}
        onDismiss={() => setCancelBillingLinkErrorMessage(null)}
      />

      {/* "הוספת חבר לחשבון האישי" (2026-11-15, real feature, replaces the
          carousel's own default "invite a new diner" behavior on this
          screen specifically — see ParticipantsRow's own onAddPress
          comment). Already-added members are fully interactive now (real
          bug found live: they used to be checked and disabled, so reopening
          this picker after adding someone had no way to undo it) —
          unchecking one removes them, see handleConfirmFriendPicker's own
          comment for how that's sent. */}
      <Modal visible={friendPickerOpen} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => setFriendPickerOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-sm rounded-2xl bg-white p-5">
            <Text className="mb-1 text-lg font-bold text-[#1B2430]" style={{ textAlign: physicalReadingStart(isRTL) }}>
              {t('addAccountMembersTitle')}
            </Text>
            <Text className="mb-4 text-sm leading-5 text-[#6E6A61]" style={{ textAlign: physicalReadingStart(isRTL) }}>
              {t('addAccountMembersInstruction')}
            </Text>
            {eligibleFriends.length === 0 ? (
              <Text className="mb-2 py-4 text-center text-sm text-[#9CA3AF]">{t('addAccountMembersEmpty')}</Text>
            ) : (
              <>
                {/* "בחרו את כולם" (2026-11-15, explicit request) — only once
                    there's actually more than one friend to choose between;
                    a single eligible friend makes a select-all shortcut
                    meaningless. Acts as a master checkbox: checked (and
                    tapping it clears everyone) once every eligible friend is
                    already selected, otherwise selects everyone. */}
                {eligibleFriends.length > 1 &&
                  (() => {
                    const allSelected = eligibleFriends.every((f) => selectedFriendIds.has(f.participantId));
                    return (
                      <Pressable
                        onPress={() => setSelectedFriendIds(allSelected ? new Set() : new Set(eligibleFriends.map((f) => f.participantId)))}
                        className="items-center gap-3 pb-2.5"
                        style={{ flexDirection: rowDirection, borderBottomWidth: 1, borderColor: colors.border, marginBottom: 4 }}
                      >
                        <Ionicons name={allSelected ? 'checkbox' : 'square-outline'} size={22} color={allSelected ? colors.royalBlue : colors.textMuted} />
                        <Text className="flex-1 text-sm font-semibold" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
                          {t('addAccountMembersSelectAll')}
                        </Text>
                      </Pressable>
                    );
                  })()}
                <ScrollView style={{ maxHeight: 280 }}>
                {eligibleFriends.map((friend) => {
                  const checked = selectedFriendIds.has(friend.participantId);
                  return (
                    <Pressable
                      key={friend.participantId}
                      onPress={() => toggleFriendSelected(friend.participantId)}
                      className="items-center gap-3 py-2.5"
                      style={{ flexDirection: rowDirection }}
                    >
                      <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color={checked ? colors.royalBlue : colors.textMuted} />
                      {friend.photoUrl ? (
                        <Image source={{ uri: friend.photoUrl }} style={{ height: 32, width: 32, borderRadius: 16 }} />
                      ) : (
                        <View className="items-center justify-center rounded-full" style={{ height: 32, width: 32, backgroundColor: colors.royalBlue }}>
                          <Text className="text-xs font-bold text-white">{(friend.displayName ?? '?').charAt(0)}</Text>
                        </View>
                      )}
                      <Text className="flex-1 text-sm" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
                        {friend.displayName}
                      </Text>
                      {/* Real consent flow (2026-11-17) — a friend already
                          asked but who hasn't approved/declined yet reads
                          differently from one not asked at all, so a
                          re-opened picker doesn't look like nothing
                          happened. Unchecking this still cancels the
                          request, same as any other removal here. */}
                      {friend.pendingBillingRequestFrom === participantId && (
                        <Text className="text-xs" style={{ color: colors.textMuted }}>
                          {t('addAccountMembersPendingLabel')}
                        </Text>
                      )}
                    </Pressable>
                  );
                })}
                </ScrollView>
              </>
            )}
            {/* "Already linked elsewhere" (2026-12-08; blocking behavior
                replaced 2026-12-13, explicit user request — see
                mergeBlockedMessage's own comment) — a dedicated,
                informational section, not checkboxes: tapping one of these
                shows why it can't be added, it never joins a batch
                selection or offers a merge. */}
            {alreadyLinkedElsewhereFriends.length > 0 && (
              <View className="mt-3 border-t pt-3" style={{ borderColor: colors.border }}>
                {alreadyLinkedElsewhereFriends.map((friend) => (
                  <Pressable
                    key={friend.participantId}
                    onPress={() => handleAlreadyLinkedTap(friend)}
                    className="items-center gap-3 py-2.5"
                    style={{ flexDirection: rowDirection }}
                  >
                    {friend.photoUrl ? (
                      <Image source={{ uri: friend.photoUrl }} style={{ height: 32, width: 32, borderRadius: 16 }} />
                    ) : (
                      <View className="items-center justify-center rounded-full" style={{ height: 32, width: 32, backgroundColor: colors.textMuted }}>
                        <Text className="text-xs font-bold text-white">{(friend.displayName ?? '?').charAt(0)}</Text>
                      </View>
                    )}
                    <View className="flex-1">
                      <Text className="text-sm" style={{ color: colors.ink, textAlign: physicalReadingStart(isRTL) }}>
                        {friend.displayName}
                      </Text>
                      <Text className="text-xs" style={{ color: colors.textMuted, textAlign: physicalReadingStart(isRTL) }}>
                        {ownersWithDependents.has(friend.participantId)
                          ? t('addAccountMembersAlreadyLinkedLabelOwner')
                              .replace('{managesVerb}', friend.gender === 'male' ? 'מנהל' : friend.gender === 'female' ? 'מנהלת' : 'מנהל/ת')
                              .replace('{name}', ownersWithDependents.get(friend.participantId)?.displayName ?? '')
                          : t('addAccountMembersAlreadyLinkedLabel')
                              .replace('{linkedVerb}', friend.gender === 'male' ? 'מקושר' : friend.gender === 'female' ? 'מקושרת' : 'מקושר/ת')
                              .replace('{name}', participants.find((p) => p.participantId === friend.billedToParticipantId)?.displayName ?? '')}
                      </Text>
                    </View>
                  </Pressable>
                ))}
              </View>
            )}
            <View className="mt-4" style={{ flexDirection: rowDirection, gap: 10 }}>
              <Pressable
                onPress={() => setFriendPickerOpen(false)}
                disabled={linkingFriends}
                className="flex-1 items-center rounded-lg border py-3"
                style={{ borderColor: colors.border }}
              >
                <Text className="font-semibold" style={{ color: colors.ink }}>
                  {t('back')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void handleConfirmFriendPicker()}
                disabled={linkingFriends || eligibleFriends.length === 0}
                className="flex-1 items-center rounded-lg py-3"
                style={{ backgroundColor: colors.royalBlue, opacity: linkingFriends || eligibleFriends.length === 0 ? 0.6 : 1 }}
              >
                <Text className="font-semibold text-white">{t('addAccountMembersConfirm')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <ErrorModal
        visible={linkFriendsErrorMessage !== null}
        title={t('addAccountMembersFailedTitle')}
        message={linkFriendsErrorMessage ?? ''}
        dismissLabel={t('gotIt')}
        onDismiss={() => setLinkFriendsErrorMessage(null)}
      />

      {/* "Warn before an item-share gets auto-voided" (2026-12-13, explicit
          user request) — same ConfirmModal/"חזרה"+"המשך" shape as the merge
          warning above, surfaced BEFORE the owner commits to this friend
          selection instead of only via the notification
          void_item_shares_contained_in_group sends once the add is actually
          approved server-side. */}
      <ConfirmModal
        visible={containedShareWarningDishNames !== null}
        title={t('itemShareWillBeVoidedTitle')}
        message={containedShareWarningDishNames ? t('itemShareWillBeVoidedMessage').replace('{dishes}', containedShareWarningDishNames.join(', ')) : ''}
        cancelLabel={t('back')}
        confirmLabel={t('continueLabel')}
        onCancel={() => {
          // Reopens the SAME friend picker, selection still intact
          // (handleConfirmFriendPicker's own closing of it left
          // selectedFriendIds untouched) — "חזרה" means "let me reconsider
          // this selection", not "cancel everything and start over".
          setContainedShareWarningDishNames(null);
          setFriendPickerOpen(true);
        }}
        onConfirm={() => void handleConfirmDespiteContainedShare()}
      />
      {/* "No group merging, ever" (2026-12-13, explicit user request) — the
          single blocking message handleAlreadyLinkedTap sets, replacing
          the earlier propose-a-merge dialog and its three outcome modals. */}
      <ErrorModal
        visible={mergeBlockedMessage !== null}
        title={t('addMemberBlockedTitle')}
        message={mergeBlockedMessage ?? ''}
        dismissLabel={t('gotIt')}
        onDismiss={() => setMergeBlockedMessage(null)}
      />

      {/* "!" explanation for the add-members feature (2026-11-15, explicit
          request) — same modal shape as AccountScreen.tsx's own info modal
          (title + explanation + a single close button), just one topic
          instead of that one's four. */}
      <Modal visible={addFriendInfoOpen} transparent statusBarTranslucent navigationBarTranslucent animationType="fade" onRequestClose={() => setAddFriendInfoOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-sm rounded-2xl bg-white p-5">
            <Text className="mb-2 text-lg font-bold text-[#1B2430]" style={{ textAlign: physicalReadingStart(isRTL) }}>
              {t('addAccountMembersInfoTitle')}
            </Text>
            <Text className="text-sm leading-5 text-[#6E6A61]" style={{ textAlign: physicalReadingStart(isRTL) }}>
              {t('addAccountMembersInfoExplanation')}
            </Text>
            <Pressable onPress={() => setAddFriendInfoOpen(false)} className="mt-5 items-center rounded-lg py-3" style={{ backgroundColor: colors.royalBlue }}>
              <Text className="font-semibold text-white">{t('closeModal')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* The generic "call sent" success modal no longer applies here
          (2026-12-27) — the moment the call succeeds,
          GlobalCashPaymentPendingListener's own pending Modal already tells
          the diner their payment is being processed, so `called` never
          surfaces visibly. The error modal stays real: a genuine
          call-waiter failure (not CASH_PAYMENT_ALREADY_PENDING, which
          useCallWaiter treats as a soft success) still needs to be shown,
          and the cashError rollback effect above already resets
          suppressGlobalPaidNotice for that case. */}
      <CallWaiterModals called={false} error={cashError} onDismissCalled={dismissCashCalled} onDismissError={dismissCashError} t={t} />

      <ConfirmModal
        visible={cashConfirmOpen}
        title={t('billSummaryCashConfirmTitle')}
        message={t('billSummaryCashConfirmMessage')}
        cancelLabel={t('back')}
        confirmLabel={t('continueLabel')}
        onCancel={() => setCashConfirmOpen(false)}
        onConfirm={() => void handleConfirmCashPaymentDialog()}
      />
    </View>
    </Modal>

    </>
  );
}

// Thin route fallback (see BillSummaryModal's own comment above) — only
// reached if this screen is somehow opened as a real route (an OS process
// resume landing directly here with no stack behind it); the normal path
// from AccountScreen.tsx renders BillSummaryModal directly, never this.
export default function BillSummaryScreen() {
  return <BillSummaryModal />;
}
