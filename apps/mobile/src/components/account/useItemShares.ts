import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { calibrateClockOffset, serverNowMs } from '../../lib/useCountdownSeconds';

export interface ItemShareInvite {
  id: string;
  inviteeParticipantId: string;
  status: 'pending' | 'accepted' | 'declined';
  requestedAt: string;
  respondedAt: string | null;
}

export interface ItemShareRequest {
  id: string;
  ordererParticipantId: string;
  status: 'pending' | 'resolved';
  createdAt: string;
  orderItemIds: string[];
  invites: ItemShareInvite[];
}

interface RawRow {
  id: string;
  orderer_participant_id: string;
  status: 'pending' | 'resolved';
  created_at: string;
  item_share_request_items: { order_item_id: string }[] | null;
  item_share_invites: { id: string; invitee_participant_id: string; status: 'pending' | 'accepted' | 'declined'; requested_at: string; responded_at: string | null }[] | null;
}

// Same 1-minute window as expire_stale_item_share_requests (PL/pgSQL,
// 20261203090000_item_sharing.sql) and every other pending-request timer in
// this app (pendingBillingRequestAt, GlobalBillingLinkListener).
const ITEM_SHARE_EXPIRY_MS = 60_000;

// Real bug found live (2026-12-06, user report, tested twice with a real
// stopwatch wait): the server-side sweep this mirrors (called
// opportunistically from propose-item-share/respond-to-item-share, and
// polled every 5s from GlobalItemShareListener — same "no cron in this
// project" shape as expire_stale_billing_requests) did NOT reliably flip a
// stale invite within any reasonable extra margin past its own 1-minute
// window in practice, even with the app open and its countdown visibly
// ticking down on screen — some gap in that round-trip (never fully
// isolated; the RPC itself is correct and immediate when called directly,
// confirmed independently) meant the UI could sit showing a "pending"
// request indefinitely past its real deadline. Rather than keep chasing
// why that specific round-trip sometimes doesn't land, this computes the
// SAME 1-minute rule locally from wall-clock time, independent of whatever
// the DB row's own `status` currently says — a pending invite/request past
// its own deadline is treated as already declined/resolved for every
// consumer of this hook (shareIconState, pendingInvitesForMe, the
// cancel-notice popover, sharedRequestSummaries) the INSTANT the clock
// says so, not whenever a sweep eventually catches up. The server-side
// sweep still runs (both from the Edge Functions and the listener's own
// poll) so the real DB state converges too, for anything that reads this
// data outside the app's own live session (confirm-card-payment, Web
// Admin) — this is purely about making the app's own UI correct and
// immediate without depending on that convergence's timing.
// No longer gated on request.status === 'pending' (2026-12-06): adding a
// new invitee to an ALREADY-resolved, already-accepted request (see
// respond-to-item-share's own 'add_invitees' action) deliberately leaves
// the request's own status at 'resolved' throughout, specifically so an
// already-settled orderer/invitee split isn't disturbed while the new
// invite is pending — but that fresh invite still needs this exact same
// 60-second local-expiry treatment. Every invite is now checked on its own
// regardless of the parent request's status; only a request that was
// ITSELF still in its first 'pending' round can have that overall status
// flip here — one more invite expiring on an already-resolved request
// doesn't re-decide a resolution that already happened.
function applyEffectiveExpiry(request: ItemShareRequest, nowMs: number): ItemShareRequest {
  let changed = false;
  const invites = request.invites.map((invite) => {
    if (invite.status !== 'pending') return invite;
    const ageMs = nowMs - new Date(invite.requestedAt).getTime();
    if (ageMs < ITEM_SHARE_EXPIRY_MS) return invite;
    changed = true;
    return { ...invite, status: 'declined' as const, respondedAt: invite.respondedAt ?? new Date(nowMs).toISOString() };
  });
  if (!changed) return request;
  if (request.status !== 'pending') return { ...request, invites };
  const stillPending = invites.some((invite) => invite.status === 'pending');
  return { ...request, invites, status: stillPending ? 'pending' : 'resolved' };
}

// "Split this item with table-mates" (2026-12-03, explicit user request) —
// a diner's own view of every item_share_requests row touching them, either
// as the orderer who proposed it or as an invitee. RLS
// (current_item_share_request_ids(), 20261203090000_item_sharing.sql)
// already narrows the query to exactly those rows, same "one query, RLS
// does the scoping" shape as useSessionParticipants' own RPC reliance — no
// client-side filter by participantId is needed here either.
export function useItemShares(sessionId: string | null, participantId: string | null) {
  const [requests, setRequests] = useState<ItemShareRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef<RealtimeChannel | null>(null);
  // Ticks once a second purely to re-run applyEffectiveExpiry below against
  // the current wall clock — not tied to any actual data change, same
  // "force a recompute on a timer" shape as useCountdownSeconds' own tick.
  // Reads the SAME calibrated clock as useCountdownSeconds (2026-12-15, real
  // bug found live: this hook's own raw Date.now() here, independent of the
  // countdown digit's own clock-offset fix, meant an invite's card could
  // still disappear — treated as locally expired — a few real seconds apart
  // on two devices whose system clocks disagree, even once the DIGIT itself
  // was already showing identically on both).
  const [nowTick, setNowTick] = useState(() => serverNowMs());
  useEffect(() => {
    void calibrateClockOffset().then(() => setNowTick(serverNowMs()));
    const interval = setInterval(() => setNowTick(serverNowMs()), 1000);
    return () => clearInterval(interval);
  }, []);

  const refresh = useCallback(async () => {
    if (!sessionId) {
      setRequests([]);
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from('item_share_requests')
      .select(
        'id, orderer_participant_id, status, created_at, item_share_request_items(order_item_id), item_share_invites(id, invitee_participant_id, status, requested_at, responded_at)',
      )
      .eq('session_id', sessionId)
      .order('created_at', { ascending: true })
      .returns<RawRow[]>();

    const mapped: ItemShareRequest[] = (data ?? []).map((row) => ({
      id: row.id,
      ordererParticipantId: row.orderer_participant_id,
      status: row.status,
      createdAt: row.created_at,
      orderItemIds: (row.item_share_request_items ?? []).map((i) => i.order_item_id),
      invites: (row.item_share_invites ?? []).map((i) => ({
        id: i.id,
        inviteeParticipantId: i.invitee_participant_id,
        status: i.status,
        requestedAt: i.requested_at,
        respondedAt: i.responded_at,
      })),
    }));
    setRequests(mapped);
    setLoading(false);
  }, [sessionId]);

  useEffect(() => {
    // Initial fetch on mount/sessionId change — refresh() sets state only
    // after its own await resolves, not synchronously in this effect body.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    // Same connection-status-aware retry shape as useAccountItems.ts's own
    // subscription (2026-10-11 fix) — a channel that silently fails to
    // establish must not leave this hook looking "live" while never
    // hearing about another participant's response again. Three separate
    // `.on(...)` calls on one channel (none of the three tables has a
    // session_id column of their own except the request header, so the
    // child tables rely on RLS to narrow what actually reaches this
    // client, same "unfiltered postgres_changes + RLS does the real
    // scoping" idiom useAccountItems.ts already uses for order_items).
    function connect() {
      // Unique per-mount suffix — same race this app's other realtime hooks
      // guard against (AccountScreen/OrderingScreen remounting mid-teardown
      // can hand back an already-subscribed channel object otherwise).
      const channel = supabase
        .channel(`item-shares-${sessionId}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'item_share_requests', filter: `session_id=eq.${sessionId}` }, () => void refresh())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'item_share_request_items' }, () => void refresh())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'item_share_invites' }, () => void refresh())
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') {
            void refresh();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            // CLOSED added 2026-12-12 (explicit user request, app-wide sweep)
            // — a real, distinct status from supabase-js's own
            // REALTIME_SUBSCRIBE_STATES, fired on an ordinary dropped socket
            // (app backgrounded, brief network loss), never CHANNEL_ERROR/
            // TIMED_OUT — see useAccountItems.ts's own identical fix for the
            // full story. Also fires on this effect's own teardown below;
            // harmless, since `cancelled` is already true by then.
            console.warn('item-shares realtime subscribe failed', status, err);
            void refresh();
            if (!cancelled) {
              void supabase.removeChannel(channel);
              retryTimer = setTimeout(connect, 3000);
            }
          }
        });
      channelRef.current = channel;
    }
    connect();
    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
      if (channelRef.current) void supabase.removeChannel(channelRef.current);
    };
  }, [sessionId, refresh]);

  // Every downstream consumer reads THIS, not the raw fetched/realtime
  // `requests` state above — see applyEffectiveExpiry's own comment for why.
  const effectiveRequests = useMemo(() => requests.map((request) => applyEffectiveExpiry(request, nowTick)), [requests, nowTick]);

  // Real feature (2026-12-06, explicit user request): "תגדיר מקרה כזה
  // כפעולת סירוב - ותשלח לחבר השולח הודעת סירוב בהתאם" — an expired invite
  // must actually notify the orderer (expire_stale_item_share_requests,
  // 20261206094500, inserts that notification itself), which only happens
  // once the REAL server-side sweep runs — the local-only computation above
  // makes the UI correct instantly but can't write that notification by
  // itself. Rather than wait for whichever periodic poll/Edge Function call
  // happens to run next (the same unreliable timing this whole mechanism
  // was built to route around), proactively call the real sweep the moment
  // this hook notices a request it's just started treating as locally
  // expired but whose last-fetched/realtime `requests` snapshot still says
  // 'pending' — cheap and idempotent (a no-op once the DB has actually
  // caught up, which also makes `requests` itself update via realtime and
  // naturally stops this condition from holding).
  // Checked per-INVITE, not per-request (2026-12-06, necessary follow-up to
  // applyEffectiveExpiry's own no-longer-gated-on-request.status change
  // above) — add_invitees can leave a genuinely pending invite sitting on
  // a request whose own status is already 'resolved', and the old
  // raw.status === 'pending' check here would never notice that invite's
  // local expiry at all.
  useEffect(() => {
    const hasUnsyncedExpiry = requests.some((raw, index) => {
      const effective = effectiveRequests[index];
      if (!effective) return false;
      return raw.invites.some((rawInvite, i) => rawInvite.status === 'pending' && effective.invites[i]?.status !== 'pending');
    });
    if (hasUnsyncedExpiry) {
      void supabase.rpc('expire_stale_item_share_requests');
    }
  }, [requests, effectiveRequests]);

  const requestByOrderItemId = useMemo(() => {
    const map = new Map<string, ItemShareRequest>();
    for (const request of effectiveRequests) {
      for (const orderItemId of request.orderItemIds) {
        map.set(orderItemId, request);
      }
    }
    return map;
  }, [effectiveRequests]);

  // My own invites, each with its parent request attached — flattened since
  // a diner can have more than one simultaneous pending invite (unlike the
  // single-scalar pendingBillingRequestFrom field personal-account-linking
  // uses, which assumes only one can ever be outstanding at once).
  const invitesForMe = useMemo(() => {
    if (!participantId) return [];
    const result: { invite: ItemShareInvite; request: ItemShareRequest }[] = [];
    for (const request of effectiveRequests) {
      const mine = request.invites.find((invite) => invite.inviteeParticipantId === participantId);
      if (mine) result.push({ invite: mine, request });
    }
    return result;
  }, [effectiveRequests, participantId]);

  const pendingInvitesForMe = useMemo(() => invitesForMe.filter(({ invite }) => invite.status === 'pending'), [invitesForMe]);

  return { loading, requests: effectiveRequests, requestByOrderItemId, invitesForMe, pendingInvitesForMe, refresh };
}
