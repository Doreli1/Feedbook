import { useCallback, useEffect, useState } from 'react';
import { supabase } from './supabase';
import type { RestaurantTable } from '@feedbook/types';

export function useTables(restaurantId: string | undefined) {
  const [tables, setTables] = useState<RestaurantTable[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!restaurantId) {
      setTables([]);
      setLoading(false);
      return;
    }
    const { data } = await supabase.from('tables').select('*').eq('restaurant_id', restaurantId);
    // table_number is a text column (not every table is purely numeric —
    // "M1"/"VIP-1"/"בר"/"משפחתי 1" all exist alongside plain "1".."10") —
    // Postgres's own .order('table_number') sorts it lexicographically, so
    // table "10" landed between "1" and "2" (real user report 2026-12-20).
    // Sorted client-side instead with the same numeric-aware natural sort
    // this file's own TableManagerForm already uses for the QR-sheet table
    // list (`localeCompare(..., { numeric: true })`), so "1, 2, 3, 8, 9, 10"
    // comes out in the order a person actually expects.
    setTables((data ?? []).sort((a, b) => a.table_number.localeCompare(b.table_number, undefined, { numeric: true })));
    setLoading(false);
  }, [restaurantId]);

  useEffect(() => {
    setLoading(true);
    void refresh();
  }, [refresh]);

  // Live status (2026-10-15, TableStatusBoard) — scan-qr and close-session
  // both flip tables.status server-side as diners join/leave, same
  // unfiltered-subscribe-then-refetch shape Dashboard.tsx already uses for
  // ingredients/kitchen, RLS still correctly narrowing delivery to this
  // restaurant's own rows.
  useEffect(() => {
    if (!restaurantId) return;
    // Reconnect-on-close (2026-12-12, explicit user request, app-wide
    // sweep) — a bare .subscribe() with no status callback left a dropped
    // socket (CLOSED/CHANNEL_ERROR/TIMED_OUT) silently dead, same class of
    // bug as mobile's own useAccountItems.ts fix.
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<typeof supabase.channel>;
    function connect() {
      channel = supabase
        .channel(`tables-${restaurantId}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'tables', filter: `restaurant_id=eq.${restaurantId}` }, () => void refresh())
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') {
            void refresh();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            console.warn('tables realtime subscribe failed', status, err);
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
  }, [restaurantId, refresh]);

  return { loading, tables, refresh };
}
