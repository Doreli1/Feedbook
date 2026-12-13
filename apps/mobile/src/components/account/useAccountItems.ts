import { useCallback, useEffect, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from '../../lib/supabase';
import { useI18n } from '../../lib/i18n';

export interface AccountItem {
  id: string;
  participantId: string;
  dishName: string;
  // Dish's own serving-size choice (order_items.dish_size_option_id) — null
  // for a dish with no size options, and always null on an 'addon' row (see
  // `kind` below). Added 2026-11-29, explicit request to merge duplicate
  // dish lines into one summed-quantity row, matching the Web Admin's own
  // mergeAccountItemsByDish (apps/web/src/screens/AccountsScreen.tsx) —
  // that merge key needs this field to tell two differently-sized servings
  // of the same dish apart, same reasoning as that function's own comment.
  sizeOptionName: string | null;
  quantity: number;
  unitPrice: number;
  // 'dish' for a real order_items row, 'addon' for one of its OWN priced
  // modifiers flattened into a separate row below (2026-10-11 feature) —
  // added 2026-11-29 alongside sizeOptionName so AccountScreen.tsx's own
  // merge step can keep a dish's merge bucket separate from an add-on's
  // even if they ever happened to share the same display label and price
  // (the web side's own mergeAccountItemsByDish guards against exactly this
  // with a 'dish:'/'addon:' key prefix — same precaution here).
  kind: 'dish' | 'addon';
  // The discount actually applied to THIS dish at order time
  // (order_items.discount_percent_at_order, 20261129120000) — null means no
  // discount. Always null on an 'addon' row; discounts in this schema apply
  // to a dish/size, never to a modifier. A snapshot, not derived from the
  // dish's CURRENT discount config, on purpose (explicit user decision,
  // 2026-11-29) — the dish's own discount can change or disappear after the
  // order was placed, and this screen is a record of what was actually
  // charged, not a live re-quote. Drives AccountItemsTable's own "חסכו X%"
  // badge, same convention/colors as PriceRow's menu-browsing one.
  discountPercent: number | null;
}

interface RawRow {
  id: string;
  quantity: number;
  unit_price: number;
  discount_percent_at_order: number | null;
  orders: { participant_id: string; session_id: string; placed_at: string } | null;
  dishes: { name: string } | null;
  dish_size_options: { name: string } | null;
  order_item_modifiers:
    | {
        modifier_option_id: string;
        serving_variant_id: string | null;
        price_delta_at_order: number;
        dish_modifier_options: { name: string } | null;
        modifier_option_serving_variants: { name: string; container_type: string } | null;
      }[]
    | null;
}

// חשבון כללי / חשבון אישי (מוקאפים 10.1/10.2) — every order_item for the
// whole session, same RLS reach already relied on by OrderTracker.tsx
// (orders.session_id, not participant-scoped: participant_read_session_
// orders/order_items, 2026-09-14) — "חשבון כללי" uses the full list as-is,
// "חשבון אישי" filters it client-side to the viewer's own participantId
// (AFD §3.10: "המנות שהסועד הזמין מתוך החשבון הכללי" — one query, two views
// of the same data, not two separate fetches).
//
// Cancelled items are left out here on purpose — this is a live running
// bill, not the staff-facing cancellation/audit history
// (useOrderHistory.ts's own job on the Web Admin side).
export function useAccountItems(sessionId: string | null) {
  const { t } = useI18n();
  const [items, setItems] = useState<AccountItem[]>([]);
  const [loading, setLoading] = useState(true);
  const channelRef = useRef<RealtimeChannel | null>(null);

  const refresh = useCallback(async () => {
    if (!sessionId) {
      setItems([]);
      setLoading(false);
      return;
    }
    const { data } = await supabase
      .from('order_items')
      .select(
        'id, quantity, unit_price, discount_percent_at_order, orders!inner(participant_id, session_id, placed_at), dishes!inner(name), dish_size_options(name), order_item_modifiers(modifier_option_id, serving_variant_id, price_delta_at_order, dish_modifier_options(name), modifier_option_serving_variants(name, container_type))',
      )
      .eq('orders.session_id', sessionId)
      .neq('status', 'cancelled')
      // Real bug (2026-10-11, user report): with no explicit order, a newly
      // placed/edited item could land anywhere in the result set — on a
      // long bill it read as "nothing updated" even though the row really
      // was there, just buried mid-list instead of appearing at the bottom
      // where a diner naturally looks for what they just added.
      //
      // `.order('placed_at', { referencedTable: 'orders' })` looked right
      // but is a DIFFERENT, documented thing: it only reorders the nested
      // `orders` object *within* each row (a no-op here, since it's a
      // single `!inner` object, not an array) — it does NOT sort the
      // parent order_items rows. Verified directly against raw PostgREST:
      // `order=orders(placed_at).asc` (the table-qualified column AS the
      // column string, no `referencedTable` option) is what actually sorts
      // the parent rows by a joined column.
      .order('orders(placed_at)', { ascending: true })
      .returns<RawRow[]>();

    const mapped: AccountItem[] = [];
    for (const row of data ?? []) {
      if (!row.orders || !row.dishes) continue;

      mapped.push({
        id: row.id,
        participantId: row.orders.participant_id,
        dishName: row.dishes.name,
        sizeOptionName: row.dish_size_options?.name ?? null,
        quantity: row.quantity,
        unitPrice: row.unit_price,
        kind: 'dish',
        discountPercent: row.discount_percent_at_order,
      });

      // Each PRICED modifier/add-on gets its own separate row (2026-10-11,
      // user request) — a free (price_delta_at_order = 0) one, like a
      // doneness choice, stays folded into the dish's own row above; there's
      // nothing billable to call out separately. Removing a priced add-on
      // is handled from the dish's own edit screen (DishDetailModal, via
      // OrderTracker's "בצעו שינויים במנה"), not from this billing view.
      for (const m of row.order_item_modifiers ?? []) {
        if (m.price_delta_at_order === 0) continue;
        const optionName = m.dish_modifier_options?.name ?? '';
        const variant = m.modifier_option_serving_variants;
        const containerLabel = variant ? t(variant.container_type === 'bottle' ? 'dishServingContainerBottleLabel' : 'dishServingContainerDraftLabel') : null;
        mapped.push({
          id: `${row.id}-${m.modifier_option_id}-${m.serving_variant_id ?? 'none'}`,
          participantId: row.orders.participant_id,
          dishName: variant ? `${optionName} (${variant.name} · ${containerLabel})` : optionName,
          sizeOptionName: null,
          quantity: row.quantity,
          unitPrice: m.price_delta_at_order,
          kind: 'addon',
          discountPercent: null,
        });
      }
    }

    setItems(mapped);
    setLoading(false);
  }, [sessionId, t]);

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
    // Real bug fix (2026-10-11, user report): a cancelled order with a
    // priced modifier kept showing — and the diner kept being billed for
    // it — in "ניהול חשבון" after the diner cancelled it. The query/RLS
    // side was verified correct end-to-end (a real cancel via a real
    // diner's own JWT immediately dropped out of this exact query). The
    // gap was here: this subscription never checked its own connection
    // status — nothing in this file (or almost anywhere else in this
    // codebase) did — so a channel that silently failed to establish
    // (CHANNEL_ERROR/TIMED_OUT) left this screen looking "live" while
    // actually never hearing about another participant's change again.
    // Still relevant even though AccountScreen fully remounts on every tab
    // switch (which alone would've masked this for whoever acted): "חשבון
    // כללי" is explicitly meant to update live for every OTHER diner at
    // the same table who never left this tab.
    function connect() {
      // Unique per-attempt suffix — see the matching comment in
      // useSessionParticipants.ts for why a name scoped only by sessionId
      // crashes with "cannot add postgres_changes callbacks ... after
      // subscribe()" across the account screen's unmount/remount-on-tab-
      // switch, and (now) across a retry of this same effect instance too.
      const channel = supabase
        .channel(`account-items-${sessionId}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, () => {
          void refresh();
        })
        // Real gap found live (2026-12-09, explicit user report): adding a
        // priced add-on to an ALREADY-PLACED order_item (the "ערכו שינויים
        // במנה" edit flow) only inserts into order_item_modifiers — it
        // never touches order_items itself, so this channel never fired for
        // it, leaving every OTHER participant's screen silently missing
        // that add-on's price until they reopened the whole session (the
        // owning diner's own device always saw it correctly, via its own
        // explicit post-edit refetch, masking this for a solo diner). Fixed
        // together with the matching RLS gap on this table itself
        // (20261209090000_item_share_and_modifiers_session_visibility.sql)
        // — reading it at all was blocked for a non-owning participant
        // before that migration, independent of this subscription.
        .on('postgres_changes', { event: '*', schema: 'public', table: 'order_item_modifiers' }, () => {
          void refresh();
        })
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') {
            // Catches exactly the gap above: whatever changed while this
            // channel was down (including this device's own cancel, if it
            // raced the subscribe) is picked up the moment it's live again.
            void refresh();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            // Real gap found live (2026-12-12, explicit user report): a
            // dropped socket (app backgrounded, brief network loss — the
            // ordinary case during a real multi-device test, not an edge
            // case) reports CLOSED here, a real, distinct status from
            // supabase-js's own REALTIME_SUBSCRIBE_STATES — never
            // CHANNEL_ERROR/TIMED_OUT. Only those two were ever handled, so
            // a closed channel just sat dead: no refresh, no reconnect, the
            // exact "a manager cancels the dish, the diner's own screen
            // never updates until they manually refresh" symptom reported
            // live. CLOSED also fires on this effect's own intentional
            // teardown (removeChannel below) — harmless here, since
            // `cancelled` is already true by then and skips the retry.
            console.warn('account-items realtime subscribe failed', status, err);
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

  return { loading, items, refresh };
}
