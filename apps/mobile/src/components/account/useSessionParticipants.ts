import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';

export interface SessionParticipant {
  participantId: string;
  displayName: string;
  photoUrl: string | null;
  isHost: boolean;
  // Set once this participant has been added to ANOTHER participant's own
  // personal account (2026-11-15, real feature — see
  // 20261115090000_personal_account_members.sql) — null means they pay for
  // themself, the default/common case. Points at the participantId whose
  // account their charges are actually billed to.
  billedToParticipantId: string | null;
  // Set once this participant has paid and left (2026-11-17, real bug found
  // live: a diner who'd already paid kept showing up as an addable
  // table-mate in the "add friend to my personal account" picker, since
  // nothing here ever exposed left_at at all). null = still an active
  // diner at the table.
  leftAt: string | null;
  // Set to the requester's own participantId while a personal-account link
  // request is awaiting THIS participant's own approval (2026-11-17, real
  // consent flow — adding someone used to take effect unilaterally). null
  // once approved (billedToParticipantId takes over) or declined.
  pendingBillingRequestFrom: string | null;
  // When that request was actually sent (2026-11-25, real feature — drives
  // the countdown badge on both sides of the request). null whenever
  // pendingBillingRequestFrom is null; the two are always set/cleared
  // together server-side.
  pendingBillingRequestAt: string | null;
  // Real bug found live (2026-11-25): a friend added to someone else's
  // account always saw their own payment blocked, even when the owner had
  // chosen an even split (where either side paying, or the friend covering
  // their own share, is exactly the point) rather than "pay in full for
  // everyone". This is the owner's own live choice — 'even' (default) or
  // 'full' — written by bill-summary.tsx's own set_account_split_mode RPC
  // call; a dependent reads the OWNER's row (found via their own
  // billedToParticipantId), never their own, since they don't make this
  // choice themselves.
  accountSplitMode: 'even' | 'full';
  // Real feature (2026-11-30, explicit user request) — lets a personal,
  // one-on-one message (e.g. GlobalBillingLinkListener's own request
  // dialog) grammatically address this participant correctly in Hebrew,
  // instead of defaulting to masculine or showing a slash-notation stand-in.
  // null = never set (existing account, or skipped the one-time prompt in
  // profile.tsx) — callers fall back to the same neutral wording as before.
  gender: 'male' | 'female' | null;
}

// Table-mates row (ניהול חשבון, מוקאפים 10.1/10.2) — every participant who
// ever joined this session, whichever path they joined through (direct QR
// scan or add-participants' own self-join) already lands in
// session_participants the same way, so there is nothing path-specific to
// filter here.
//
// Goes through session_participant_profiles() (2026-10-10) rather than a
// plain join to user_profiles — that table's RLS is "own profile only"
// (owner_manage_own_profile), so a plain client-side join would silently
// come back empty for every table-mate but the caller themselves. The
// function is the narrow, session-scoped exception to that, verified
// directly against the local DB as a real participant (not just re-read as
// SQL): an unrelated caller gets zero rows for someone else's session.
export function useSessionParticipants(sessionId: string | null) {
  const [participants, setParticipants] = useState<SessionParticipant[]>([]);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const refresh = useCallback(async () => {
    if (!sessionId) {
      setParticipants([]);
      setLoading(false);
      return;
    }
    const { data } = await supabase.rpc('session_participant_profiles', { p_session_id: sessionId });
    setParticipants(
      (data ?? []).map((row) => ({
        participantId: row.participant_id,
        displayName: row.display_name,
        photoUrl: row.profile_photo_url,
        isHost: row.is_host,
        billedToParticipantId: row.billed_to_participant_id,
        leftAt: row.left_at,
        pendingBillingRequestFrom: row.pending_billing_request_from,
        pendingBillingRequestAt: row.pending_billing_request_at,
        accountSplitMode: row.account_split_mode === 'full' ? 'full' : 'even',
        gender: row.gender === 'male' || row.gender === 'female' ? row.gender : null,
      })),
    );
    setLoading(false);
  }, [sessionId]);

  useEffect(() => {
    // Initial fetch on mount/sessionId change — refresh() sets state only
    // after its own await resolves, not synchronously in this effect body.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  // Live-updates the row the moment someone else joins the same table, OR
  // (2026-11-15) the moment anyone's billedToParticipantId changes — adding
  // a member to a personal account is a plain UPDATE on an existing row,
  // not an INSERT, so this widened from 'INSERT' to '*' to actually pick
  // that up live too. Matches the "שוטף" expectation already set for the
  // account screen's other data (AFD §3.10). Unfiltered subscribe +
  // refetch, same pattern as apps/web/src/screens/Dashboard.tsx's own
  // kitchen channel: RLS on the underlying RPC still correctly narrows what
  // refresh() can actually see.
  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    // Unique per-mount suffix — AccountScreen fully unmounts/remounts on every
    // tab switch (conditional `&&` render in OrderingScreen.tsx), and
    // removeChannel()'s unsubscribe is async. A name scoped only by sessionId
    // risks a remount's effect firing before the previous instance's teardown
    // resolves, in which case supabase.channel() hands back the same,
    // already-subscribed channel object and .on() throws "cannot add
    // postgres_changes callbacks ... after subscribe()". A fresh name per
    // effect run sidesteps the race entirely — nothing outside this hook
    // depends on the channel name.
    function connect() {
      const channel = supabase
        .channel(`session-participants-${sessionId}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'session_participants', filter: `session_id=eq.${sessionId}` }, () => {
          void refresh();
        })
        // Real gap found live (2026-12-12, explicit user report) — this
        // subscription never checked its own connection status at all (a
        // bare .subscribe() with no callback), the same silently-inert-
        // channel class of bug useAccountItems.ts's own identical fix
        // addresses (see that hook's own comment): a dropped socket
        // (CLOSED/CHANNEL_ERROR/TIMED_OUT — app backgrounded, brief network
        // loss during a real multi-device test) left this screen looking
        // "live" while never hearing about another participant's change
        // again, with no reconnect and no catch-up refresh.
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') {
            void refresh();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            console.warn('session-participants realtime subscribe failed', status, err);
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

  return { loading, participants, refresh };
}
