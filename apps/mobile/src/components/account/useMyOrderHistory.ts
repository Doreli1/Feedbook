import { useCallback, useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';

export interface MyOrderHistoryItem {
  orderItemId: string;
  dishId: string;
  dishName: string;
  photoUrl: string | null;
  section: 'food' | 'drink';
  quantity: number;
  unitPrice: number;
  placedAt: string;
  restaurantName: string;
  sessionId: string;
  restaurantId: string;
  participantId: string;
  subAccountNumber: string;
  reviewVerificationCode: string;
  // Set once this dish has a review_dish_ratings row under this diner's own
  // review for that session — the "already rated" state on its card.
  existingRating: number | null;
}

interface RawRow {
  id: string;
  quantity: number;
  unit_price: number;
  dishes: { id: string; name: string; photo_urls: string[]; menu_categories: { section: 'food' | 'drink' } | null } | null;
  orders: {
    placed_at: string;
    session_participants: {
      id: string;
      sub_account_number: string;
      review_verification_code: string;
      left_at: string | null;
      table_sessions: { id: string; restaurant_id: string; restaurants: { name: string } | null } | null;
    } | null;
  } | null;
}

interface RawReviewRow {
  id: string;
  session_id: string;
  review_dish_ratings: { dish_id: string; rating: number }[];
}

// "הזמנות עבר" (2026-12-09, explicit user request) — every dish this diner
// has personally ordered, across every restaurant and every past visit, not
// just the current session. RLS already scopes order_items/orders/
// session_participants by `user_id = auth.uid()` with no session-status or
// recency filter (verified directly against 20260830145852_row_level_
// security.sql) — this is a straight client read, no Edge Function needed.
//
// `left_at` (this diner's own participant row having actually settled) is
// filtered client-side rather than via a dotted embedded-filter path
// (`.eq('orders.session_participants.left_at', ...)`) two levels deep —
// useAccountItems.ts's own comment on `.order('orders(placed_at)', ...)`
// already documents that embedded filtering/ordering through PostgREST has
// real, non-obvious gotchas one level deep; going two levels deep on an
// unverified path isn't worth the risk for a dataset this small.
export function useMyOrderHistory(userId: string | undefined) {
  const [items, setItems] = useState<MyOrderHistoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!userId) {
      setItems([]);
      setLoading(false);
      return;
    }
    const [{ data: orderItemRows }, { data: reviewRows }] = await Promise.all([
      supabase
        .from('order_items')
        .select(
          'id, quantity, unit_price, dishes!inner(id, name, photo_urls, menu_categories!inner(section)), orders!inner(placed_at, session_participants!inner(id, sub_account_number, review_verification_code, left_at, table_sessions(id, restaurant_id, restaurants(name))))',
        )
        .neq('status', 'cancelled')
        .order('orders(placed_at)', { ascending: false })
        .returns<RawRow[]>(),
      supabase.from('reviews').select('id, session_id, review_dish_ratings(dish_id, rating)').eq('user_id', userId).returns<RawReviewRow[]>(),
    ]);

    const ratingBySessionAndDish = new Map<string, number>();
    for (const review of reviewRows ?? []) {
      for (const rating of review.review_dish_ratings) {
        ratingBySessionAndDish.set(`${review.session_id}:${rating.dish_id}`, rating.rating);
      }
    }

    const mapped: MyOrderHistoryItem[] = [];
    for (const row of orderItemRows ?? []) {
      const participant = row.orders?.session_participants;
      const session = participant?.table_sessions;
      if (!row.dishes || !row.orders || !participant || !session || participant.left_at === null) continue;

      mapped.push({
        orderItemId: row.id,
        dishId: row.dishes.id,
        dishName: row.dishes.name,
        photoUrl: row.dishes.photo_urls[0] ?? null,
        section: row.dishes.menu_categories?.section ?? 'food',
        quantity: row.quantity,
        unitPrice: row.unit_price,
        placedAt: row.orders.placed_at,
        restaurantName: session.restaurants?.name ?? '',
        sessionId: session.id,
        restaurantId: session.restaurant_id,
        participantId: participant.id,
        subAccountNumber: participant.sub_account_number,
        reviewVerificationCode: participant.review_verification_code,
        existingRating: ratingBySessionAndDish.get(`${session.id}:${row.dishes.id}`) ?? null,
      });
    }

    setItems(mapped);
    setLoading(false);
  }, [userId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLoading(true);
    void refresh();
  }, [refresh]);

  return { items, loading, refresh };
}
