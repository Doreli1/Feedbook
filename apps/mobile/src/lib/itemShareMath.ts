import { splitSharedItemCost } from '@feedbook/item-share-math';
import type { AccountItem } from '../components/account/useAccountItems';
import type { ItemShareRequest } from '../components/account/useItemShares';

// Preview-only mirror of calculate_participant_amount_due (PL/pgSQL,
// 20261203100000_item_share_amount_due.sql, added in Phase 2) — the same
// kind of "client preview only, server never trusts it" exception
// bill-summary.tsx's own existing subtotal math already documents itself as
// (confirm-card-payment recomputes everything server-side from order_items
// and never reads these numbers). Structured as the same two-pass shape as
// the SQL function on purpose, so preview and truth can't structurally
// drift apart even if one gets edited without the other.
//
// Known preview-only limitation: a priced modifier/add-on is its own
// separate AccountItem row (useAccountItems.ts's own 'addon' kind, a
// synthetic id, not a real order_items id) — it's never looked up in
// requestByOrderItemId here, so an add-on attached to a shared dish always
// previews as billed in full to whoever added it, even once the dish
// itself resolves as shared. The real server-side function has no such gap
// (it sums order_item_modifiers as part of the SAME order_item's cost
// before dividing), so this only ever affects the preview number shown
// before payment, never the real charge.
// Real bug found live (2026-12-08): a dish that gets re-proposed after
// every invitee declined the first time (explicitly supported —
// propose-item-share's own ITEM_ALREADY_SHARED check treats a fully-
// declined request as freely re-shareable) leaves BOTH the dead,
// fully-declined request AND the new, accepted one referencing the SAME
// order_item_id — nothing ever deletes the old row. A map keyed by
// order_item_id built naively from an unfiltered list silently picks
// whichever request happened to be LAST in array order, which can be the
// long-dead one — the orderer's own breakdown then saw "nobody accepted
// this" and folded the item back to fully poolable, even though a LATER
// request on the exact same dish was genuinely resolved-with-an-accept.
// "Live" here means this request can still affect money: still pending
// (not yet resolved either way), or resolved with >=1 real acceptance.
// The app's own ITEM_ALREADY_SHARED rule guarantees at most one live
// request per order_item at a time, so this is never actually ambiguous
// in practice — the createdAt tie-break below is only a defensive
// backstop, mirroring the SQL function's own `order by created_at desc
// limit 1` in its lateral join (20261208100000_item_share_amount_due_fix.sql).
function isLiveRequest(request: ItemShareRequest): boolean {
  return request.status === 'pending' || request.invites.some((invite) => invite.status === 'accepted');
}

// Shared by computeEffectiveAmountComponents and computeItemShareLines so
// they can never drift from each other on which request "counts" for a
// given order_item + orderer.
function findLiveOrdererRequestForItem(orderItemId: string, ordererParticipantId: string, requests: ItemShareRequest[]): ItemShareRequest | null {
  const candidates = requests.filter(
    (r) => r.ordererParticipantId === ordererParticipantId && r.orderItemIds.includes(orderItemId) && isLiveRequest(r),
  );
  if (candidates.length === 0) return null;
  return candidates.reduce((latest, r) => (new Date(r.createdAt).getTime() > new Date(latest.createdAt).getTime() ? r : latest));
}

// Confirmed scenario (2026-12-15): in a one-orderer-vs-many-invitees share
// where only SOME invitees accept and others decline — explicitly, or via
// expire_stale_item_share_requests()'s 1-minute "no response = decline"
// sweep — this divisor only ever counts the ones who actually accepted. A
// declined/never-responded invitee is fully excluded from the split, not
// absorbed into the orderer's share: the remaining parties end up splitting
// evenly among themselves, exactly as if the declined invitee had never
// been invited at all. Live-computed on every read, so the split updates
// automatically the moment an invite's status flips — no separate
// "finalize the split" step exists.
function acceptedDivisor(request: ItemShareRequest): number {
  return 1 + request.invites.filter((invite) => invite.status === 'accepted').length;
}

export interface EffectiveAmountComponents {
  // A personal-account group's own even-split/full-cover math may only
  // ever pool THIS component — never anything already locked into a
  // specific item-share agreement with specific people (see
  // 20261208090000_item_share_amount_due.sql's own comment for the full
  // worked-example proof: without this split, an outsider to an item-share
  // ends up subsidizing, or escaping, part of it the moment they form an
  // unrelated group with one of its participants).
  poolable: number;
  // Fixed, individually attributed to this participant no matter what
  // group they're in — added back on top of their own poolable share,
  // untouched.
  itemShareLocked: number;
}

// Mirrors calculate_participant_amount_components (PL/pgSQL) exactly — see
// that function's own comment for the full reasoning on the 'resolved'
// AND '>=1 accepted' condition (a resolved-with-zero-accepts request is
// exactly as poolable as one never proposed at all, same as
// shareIconState()'s own 'none' vs 'shared' distinction).
export function computeEffectiveAmountComponents(items: AccountItem[], participantId: string, requests: ItemShareRequest[]): EffectiveAmountComponents {
  let poolable = 0;
  let itemShareLocked = 0;

  // Own items: poolable at full price unless part of a RESOLVED request
  // (with >=1 real acceptance) this participant is the ORDERER of — a
  // still-pending share, or one every invitee declined, is poolable too,
  // same as the SQL function (the pay button itself is expected to be
  // disabled while unresolved, see hasUnresolvedItemShare). Uses the LIVE
  // request specifically (findLiveOrdererRequestForItem's own comment) —
  // a dish re-shared after an earlier fully-declined attempt must not
  // fall back to looking poolable just because that dead attempt still
  // sits in the data.
  for (const item of items) {
    if (item.participantId !== participantId) continue;
    const itemCost = item.unitPrice * item.quantity;
    const request = findLiveOrdererRequestForItem(item.id, participantId, requests);
    const acceptedCount = request?.invites.filter((invite) => invite.status === 'accepted').length ?? 0;
    if (request && request.status === 'resolved' && acceptedCount > 0) {
      // modifierCost: 0 — a modifier is always its own separate,
      // never-divided AccountItem here (see this file's own top comment),
      // so there's nothing of it for splitSharedItemCost to touch.
      itemShareLocked += splitSharedItemCost({ baseCost: itemCost, modifierCost: 0, acceptedInviteeCount: acceptedCount }).ordererShare;
    } else {
      poolable += itemCost;
    }
  }

  // Items someone ELSE owns, where this participant accepted a RESOLVED
  // share — always locked, never poolable (it was never this
  // participant's own item to begin with). A pending or declined invite
  // contributes nothing.
  for (const request of requests) {
    if (request.status !== 'resolved') continue;
    const myInvite = request.invites.find((invite) => invite.inviteeParticipantId === participantId && invite.status === 'accepted');
    if (!myInvite) continue;
    const divisor = acceptedDivisor(request);
    for (const orderItemId of request.orderItemIds) {
      const item = items.find((candidate) => candidate.id === orderItemId);
      if (!item || item.participantId === participantId) continue;
      itemShareLocked += splitSharedItemCost({ baseCost: item.unitPrice * item.quantity, modifierCost: 0, acceptedInviteeCount: divisor - 1 }).inviteeShare;
    }
  }

  return { poolable, itemShareLocked };
}

// Thin wrapper (poolable + itemShareLocked) for every call site that only
// ever wants ONE person's own total, group-agnostic — AccountScreen.tsx's
// own per-row/per-tab totals, which never need the breakdown.
export function computeEffectiveAmountDue(items: AccountItem[], participantId: string, requests: ItemShareRequest[]): number {
  const { poolable, itemShareLocked } = computeEffectiveAmountComponents(items, participantId, requests);
  return poolable + itemShareLocked;
}

// "Split this item with table-mates" Phase 2 continued (2026-12-08,
// explicit user request, live report: bill-summary.tsx's own breakdown
// showed Dor's total as one lumped 132 ₪, with no visible connection to
// the 120 (his own) + 12 (his locked slice of the shared bread) that
// actually make it up) — the per-dish detail behind itemShareLocked above,
// for rendering as its own breakdown section rather than one opaque
// number. One line per dish whose cost this participant's own
// itemShareLocked includes, in EITHER direction: a dish they ordered and
// shared out (otherParticipantIds = every accepted invitee), or a dish
// someone else ordered that they accepted into (otherParticipantIds =
// just the orderer). The caller resolves participant ids to display names
// — this stays name-agnostic, same separation as the rest of this file.
export interface ItemShareLine {
  dishName: string;
  myShare: number;
  otherParticipantIds: string[];
  // 'shared_out' — this participant ordered it and shared it with
  // otherParticipantIds (the accepted invitees). 'accepted_in' — someone
  // else (otherParticipantIds[0], always exactly one) ordered it and this
  // participant is one of the accepted invitees. Lets the caller phrase
  // each line correctly ("משותף עם X" vs. "הוזמן ע\"י X") without
  // re-deriving which direction it is from the data itself.
  direction: 'shared_out' | 'accepted_in';
  // Real bug found live (2026-12-14, explicit user report): the "is this
  // share fully contained inside my billing group" check (bill-summary.tsx's
  // own containedItemShareLines) was built against otherParticipantIds —
  // correct for 'shared_out' (it already lists every accepted invitee), but
  // for 'accepted_in' otherParticipantIds deliberately holds ONLY the
  // orderer (see above), never this participant's fellow accepted
  // invitees. On a 3+-party share (orderer + 2 invitees), the invitee who
  // groups with ONLY the orderer then had their own line wrongly treated as
  // "fully contained" — the OTHER invitee, left outside the group, was
  // silently dropped from the containment check even though their own
  // obligation on the same dish is still live and un-contained. This field
  // always carries the REAL full party set — orderer + every accepted
  // invitee, siblings included — so a containment check can require ALL of
  // them to be in the group, not just whichever single id this direction
  // happens to put in otherParticipantIds. Display code must keep using
  // otherParticipantIds (it still correctly names just the orderer for
  // 'accepted_in'); only a containment/voiding check should read this.
  allOtherPartyIds: string[];
}

export function computeItemShareLines(items: AccountItem[], participantId: string, requests: ItemShareRequest[]): ItemShareLine[] {
  const lines: ItemShareLine[] = [];

  for (const item of items) {
    if (item.participantId !== participantId) continue;
    // Same live-request selection as computeEffectiveAmountComponents's
    // own identical loop — see findLiveOrdererRequestForItem's own
    // comment for why a plain .find() over the unfiltered list is unsafe
    // once a dish has been re-shared after an earlier fully-declined
    // attempt.
    const request = findLiveOrdererRequestForItem(item.id, participantId, requests);
    if (!request || request.status !== 'resolved') continue;
    const acceptedInvites = request.invites.filter((invite) => invite.status === 'accepted');
    if (acceptedInvites.length === 0) continue;
    const itemCost = item.unitPrice * item.quantity;
    const myShare = splitSharedItemCost({ baseCost: itemCost, modifierCost: 0, acceptedInviteeCount: acceptedInvites.length }).ordererShare;
    const inviteeIds = acceptedInvites.map((invite) => invite.inviteeParticipantId);
    lines.push({ dishName: item.dishName, myShare, otherParticipantIds: inviteeIds, allOtherPartyIds: inviteeIds, direction: 'shared_out' });
  }

  for (const request of requests) {
    if (request.status !== 'resolved') continue;
    const myInvite = request.invites.find((invite) => invite.inviteeParticipantId === participantId && invite.status === 'accepted');
    if (!myInvite) continue;
    const divisor = acceptedDivisor(request);
    // Every OTHER accepted party on this request besides me — the orderer
    // plus any sibling invitee — needed for allOtherPartyIds (see its own
    // comment on ItemShareLine for why otherParticipantIds alone isn't
    // enough here).
    const otherAcceptedInviteeIds = request.invites
      .filter((invite) => invite.status === 'accepted' && invite.inviteeParticipantId !== participantId)
      .map((invite) => invite.inviteeParticipantId);
    for (const orderItemId of request.orderItemIds) {
      const item = items.find((candidate) => candidate.id === orderItemId);
      if (!item || item.participantId === participantId) continue;
      const myShare = splitSharedItemCost({ baseCost: item.unitPrice * item.quantity, modifierCost: 0, acceptedInviteeCount: divisor - 1 }).inviteeShare;
      lines.push({
        dishName: item.dishName,
        myShare,
        otherParticipantIds: [request.ordererParticipantId],
        allOtherPartyIds: [request.ordererParticipantId, ...otherAcceptedInviteeIds],
        direction: 'accepted_in',
      });
    }
  }

  return lines;
}

// Whether any of the given participants has a bill that still depends on an
// unresolved item-share request — either as the orderer (their own item's
// final price isn't known yet) or as an invitee (accepted OR still-pending)
// on a request that hasn't fully resolved (every invitee needs to answer
// before the divisor is final). Real gap found live (2026-12-14, explicit
// user follow-up question, mirrors has_unresolved_item_share's own
// 20261214130000_item_share_pending_invite_blocks_payment.sql fix): a
// still-pending, not-yet-answered invite used to NOT block here, on the
// (locally true but group-blind) theory that nothing on the invitee's OWN
// bill depends on an unanswered item yet — but when that invitee is merged
// into a billing GROUP with someone else, the group could pay and close out
// entirely before the invitee ever responds, permanently orphaning the
// invite (once paid, left_at is set and the invite can never be answered,
// see the SQL migration's own comment for the full trace). Pending now
// blocks exactly like accepted does, for as long as the request itself
// remains unresolved.
export function hasUnresolvedItemShare(participantIds: string[], requests: ItemShareRequest[]): boolean {
  const idSet = new Set(participantIds);
  return requests.some((request) => {
    if (request.status !== 'pending') return false;
    if (idSet.has(request.ordererParticipantId)) return true;
    return request.invites.some(
      (invite) => idSet.has(invite.inviteeParticipantId) && (invite.status === 'accepted' || invite.status === 'pending'),
    );
  });
}

// Real feature (2026-12-13, explicit user request): a client-side PREVIEW
// of void_item_shares_contained_in_group (PL/pgSQL,
// 20261213140000_item_share_void_on_merge_containment.sql) — same exact
// containment rule (a resolved request with >=1 real acceptance, where the
// orderer AND every accepted invitee all end up inside the SAME candidate
// group), computed here purely so bill-summary.tsx can warn the owner
// BEFORE they confirm a friend-picker selection that would make the server
// auto-cancel an already-accepted share, instead of them only finding out
// afterward via the notification that function sends. Preview-only, same
// "server never trusts this" convention as the rest of this file — the
// real decision still happens server-side once the add is actually
// approved. candidateGroupParticipantIds is the FULL resulting group (the
// owner's own id plus every friend about to be selected), not just who's
// being newly added — shrinking a group can never newly satisfy
// containment, so passing the full set either way is always safe.
export function findSharesVoidedByContainment(candidateGroupParticipantIds: string[], requests: ItemShareRequest[], items: AccountItem[]): string[] {
  const groupSet = new Set(candidateGroupParticipantIds);
  const dishNames: string[] = [];
  for (const request of requests) {
    if (request.status !== 'resolved') continue;
    if (!groupSet.has(request.ordererParticipantId)) continue;
    const acceptedInvites = request.invites.filter((invite) => invite.status === 'accepted');
    if (acceptedInvites.length === 0) continue;
    if (!acceptedInvites.every((invite) => groupSet.has(invite.inviteeParticipantId))) continue;
    for (const orderItemId of request.orderItemIds) {
      const item = items.find((candidate) => candidate.id === orderItemId);
      if (item) dishNames.push(item.dishName);
    }
  }
  return Array.from(new Set(dishNames));
}
