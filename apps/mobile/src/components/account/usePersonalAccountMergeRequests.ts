import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';

export interface PersonalAccountMergeRequest {
  id: string;
  initiatorParticipantId: string;
  targetParticipantId: string;
  ownerParticipantId: string;
  targetStatus: 'pending' | 'accepted' | 'declined';
  ownerStatus: 'pending' | 'accepted' | 'declined';
  status: 'pending' | 'resolved';
  createdAt: string;
}

interface RawRow {
  id: string;
  initiator_participant_id: string;
  target_participant_id: string;
  owner_participant_id: string;
  target_status: 'pending' | 'accepted' | 'declined';
  owner_status: 'pending' | 'accepted' | 'declined';
  status: 'pending' | 'resolved';
  created_at: string;
}

// "Joining someone already linked to a personal account" (2026-12-08,
// explicit user request) — a diner's own view of every
// personal_account_merge_requests row touching them, as initiator, target,
// or owner. RLS (current_personal_account_merge_request_ids(),
// 20261208110000_personal_account_merge.sql) already narrows the query to
// exactly those rows, same "one query, RLS does the scoping" shape as
// useItemShares' own identical reliance. Deliberately simpler than that
// hook — no local-expiry computation here, same as
// GlobalBillingLinkListener's own plain polling approach for
// pendingBillingRequestFrom; the business rule this flow is built on
// (at most one live request per participant at a time) means a short
// server-sweep-driven window is good enough, not a correctness risk.
export function usePersonalAccountMergeRequests(sessionId: string | null, participantId: string | null) {
  const [requests, setRequests] = useState<PersonalAccountMergeRequest[]>([]);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const refresh = useCallback(async () => {
    if (!sessionId) {
      setRequests([]);
      return;
    }
    const { data } = await supabase
      .from('personal_account_merge_requests')
      .select('id, initiator_participant_id, target_participant_id, owner_participant_id, target_status, owner_status, status, created_at')
      .eq('session_id', sessionId)
      .eq('status', 'pending')
      .returns<RawRow[]>();
    setRequests(
      (data ?? []).map((row) => ({
        id: row.id,
        initiatorParticipantId: row.initiator_participant_id,
        targetParticipantId: row.target_participant_id,
        ownerParticipantId: row.owner_participant_id,
        targetStatus: row.target_status,
        ownerStatus: row.owner_status,
        status: row.status,
        createdAt: row.created_at,
      })),
    );
  }, [sessionId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!sessionId) return;
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    function connect() {
      const channel = supabase
        .channel(`personal-account-merge-${sessionId}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'personal_account_merge_requests', filter: `session_id=eq.${sessionId}` }, () => void refresh())
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') {
            void refresh();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            // CLOSED added 2026-12-12 (explicit user request, app-wide sweep)
            // — see useAccountItems.ts's own identical fix for the full
            // story on why this status, distinct from CHANNEL_ERROR/
            // TIMED_OUT, was never handled anywhere in this codebase.
            console.warn('personal-account-merge realtime subscribe failed', status, err);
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

  // At most one of each should ever be live at once (propose-personal-
  // account-merge's own pre-check), so a single pending request — not a
  // list — is all either role needs to react to.
  const myPendingAsTarget = participantId ? (requests.find((r) => r.targetParticipantId === participantId && r.targetStatus === 'pending') ?? null) : null;
  const myPendingAsOwner = participantId ? (requests.find((r) => r.ownerParticipantId === participantId && r.ownerStatus === 'pending') ?? null) : null;

  return { requests, myPendingAsTarget, myPendingAsOwner, refresh };
}
