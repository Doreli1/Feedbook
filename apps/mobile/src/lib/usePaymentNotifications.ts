import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';

export interface PaymentNotification {
  id: string;
  // Widened 2026-12-09 (explicit user request) — HeaderMailIcon needs this
  // to render a real "write a review" link after a payment_completed row's
  // own body, not just show its text.
  type: string;
  title: string;
  body: string;
  sentAt: string;
  readAt: string | null;
}

interface RawRow {
  id: string;
  type: string;
  title: string;
  body: string;
  sent_at: string;
  read_at: string | null;
}

// Mail-icon "payment completed" messages (2026-11-08, real feature — see
// confirm-cash-payment/index.ts and 20261108100000_cash_payment_confirmation.sql).
// Unlike useNotifications.ts (order events, deliberately scoped to the
// diner's CURRENT sessionId — see that hook's own comment), payment_completed
// is NOT session-scoped: the whole point of that message is that it survives
// after the table_session it's about is long closed, so the diner can still
// find it later from their profile screen, acting as a receipt.
//
// Widened 2026-11-29 (explicit request) to also carry 'billing_link_
// cancelled' (respond-to-personal-account-link's own "cancel an active
// link" branch, 20261129150000) — reused the same diner-facing shape
// (title/body, tap-to-mark-read) rather than build a second one. Real gap
// found live (2026-12-02, explicit user request): unlike a payment receipt,
// a cancelled/declined billing-link notice is only meaningful for the visit
// it happened during — the diner didn't want it still showing up once
// they're seated at a totally different restaurant on a later visit. So
// THIS type, unlike payment_completed, IS scoped to the diner's CURRENT
// sessionId, the same way useNotifications.ts's own bell already scopes
// order events — passed in as an optional second argument (optional because
// this hook is also used from profile.tsx's own header, where there's no
// active session at all; billing_link_cancelled rows simply don't show
// there, same as the bell showing nothing with no sessionId).
//
// Widened again 2026-12-06 (explicit user request) to also carry
// 'item_share_resolved' — the ORDERER's own "an invitee accepted/declined/
// cancelled your shared item" notice (respond-to-item-share), same
// current-visit-only scoping as billing_link_cancelled and the same reason:
// this is a receipt about something that happened mid-visit, not a general
// standing record worth keeping past it. The REQUEST side of this feature
// (item_share_requested, the invitee's own "someone wants to share an item
// with you") deliberately goes nowhere here or on the bell — the live
// approve/decline modal (GlobalItemShareListener) is already the real UI
// for it, and showing it a second time as a notification was a real
// duplicate-notice bug reported live.
//
// Widened again 2026-12-13 (explicit user request) to also carry
// 'order_item_cancelled' (notify_order_item_cancelled's diner-facing
// inserts) — same current-visit-only session scoping as billing_link_
// cancelled/item_share_resolved above; it used to be typed 'order_status'
// and show on the bell instead, which is what moved.
export function usePaymentNotifications(userId: string | undefined, sessionId?: string | null) {
  const [notifications, setNotifications] = useState<PaymentNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!userId) {
      setNotifications([]);
      setLoading(false);
      return;
    }
    let query = supabase.from('notifications').select('id, type, title, body, sent_at, read_at').eq('user_id', userId);
    query = sessionId
      ? query.or(
          `type.eq.payment_completed,and(type.eq.billing_link_cancelled,session_id.eq.${sessionId}),and(type.eq.item_share_resolved,session_id.eq.${sessionId}),and(type.eq.order_item_cancelled,session_id.eq.${sessionId})`,
        )
      : query.eq('type', 'payment_completed');
    const { data } = await query.order('sent_at', { ascending: false }).limit(20).returns<RawRow[]>();

    setNotifications(
      (data ?? []).map((row) => ({
        id: row.id,
        type: row.type,
        title: row.title,
        body: row.body,
        sentAt: row.sent_at,
        readAt: row.read_at,
      })),
    );
    setLoading(false);
  }, [userId, sessionId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!userId) return;
    // Unique per-mount suffix — see useOrderingAvailability.ts's own comment
    // for the full "cannot add postgres_changes callbacks ... after
    // subscribe()" story (real crash found live 2026-11-09). This mail icon
    // renders on every post-auth screen, so it remounts constantly too.
    //
    // Reconnect-on-close (2026-12-12, explicit user request, app-wide
    // sweep) — a bare .subscribe() with no status callback left a dropped
    // socket (CLOSED/CHANNEL_ERROR/TIMED_OUT) silently dead, same class of
    // bug as useAccountItems.ts's own fix (see that file's own comment).
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<typeof supabase.channel>;
    function connect() {
      channel = supabase
        .channel(`payment-notifications-${userId}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications', filter: `user_id=eq.${userId}` }, () => void refresh())
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') {
            void refresh();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            console.warn('payment-notifications realtime subscribe failed', status, err);
            void refresh();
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
  }, [userId, refresh]);

  const markRead = useCallback(async (id: string) => {
    const readAt = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, readAt } : n)));
    await supabase.from('notifications').update({ read_at: readAt }).eq('id', id);
  }, []);

  // "סמן הכל כנקרא" (2026-12-13, explicit user request) — bulk version of
  // markRead above. Scoped to exactly the ids already loaded into this
  // hook's own state (not a fresh server-side query re-deriving the same
  // type/session filter), so it can never touch a row this mail icon isn't
  // itself showing.
  const markAllRead = useCallback(async () => {
    const unreadIds = notifications.filter((n) => n.readAt === null).map((n) => n.id);
    if (unreadIds.length === 0) return;
    const readAt = new Date().toISOString();
    setNotifications((prev) => prev.map((n) => (n.readAt === null ? { ...n, readAt } : n)));
    await supabase.from('notifications').update({ read_at: readAt }).in('id', unreadIds);
  }, [notifications]);

  const unreadCount = notifications.filter((n) => n.readAt === null).length;

  return { loading, notifications, unreadCount, markRead, markAllRead };
}
