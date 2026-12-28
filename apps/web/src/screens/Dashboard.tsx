import { useEffect, useState } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from '../lib/supabase';
import type { Restaurant } from '@feedbook/types';
import { AppHeader } from '../components/AppHeader';
import { DashboardShell, type DashboardTab } from '../components/DashboardShell';
import { MenuManager } from '../components/MenuManager';
import { ProfitabilityCard } from '../components/ProfitabilityCard';
import { AccountsScreen } from './AccountsScreen';
import { BarOrdersScreen } from './BarOrdersScreen';
import { ControlScreen } from './ControlScreen';
import { IngredientsScreen } from './IngredientsScreen';
import { KitchenScreen } from './KitchenScreen';
import { PurchaseOrdersScreen } from './PurchaseOrdersScreen';
import { ReviewsScreen } from './ReviewsScreen';
import { ServiceScreen } from './ServiceScreen';
import { UsersScreen } from './UsersScreen';
import { TableManagerContent } from './TableManagerForm';
import { TableStatusBoard } from './TableStatusBoard';
import { useMenu } from '../lib/useMenu';
import { useInventory } from '../lib/useInventory';
import { useOrders } from '../lib/useOrders';
import { useWaiterCalls } from '../lib/useWaiterCalls';
import { useStaff } from '../lib/useStaff';
import { useTables } from '../lib/useTables';
import { useOverheadExpenses } from '../lib/useOverheadExpenses';
import { useNotifications } from '../lib/useNotifications';
import { useI18n } from '../lib/i18n';
import type { TranslationKey } from '../lib/translations';

// Which tab a notification's unread count should surface on. order_status
// is handled separately below (relatesToKitchen/relatesToBar, set
// server-side per the order's actual dish sections — see useNotifications.ts's
// own comment and 20261104090000_notification_tab_routing_by_dish_section.sql:
// a bar order of drinks only ever needs the bar tab, one containing a food
// dish also needs the kitchen tab, real bug fixed 2026-11-04 — a bar drink
// order was incrementing the kitchen tab's badge instead of the bar tab's).
// Every other type still has exactly one destination tab, so this map stays
// for those.
const NOTIFICATION_TYPE_TAB: Record<string, DashboardTab> = {
  waiter_ack: 'service',
  inventory_alert: 'inventory',
  // 2026-11-21, real feature — a table-capacity warning is a floor/seating
  // concern, same tab TableStatusBoard itself lives under.
  table_capacity_exceeded: 'tables',
};

const STATUS_KEYS: Record<string, TranslationKey> = {
  draft: 'statusDraft',
  pending_review: 'statusPendingReview',
  approved: 'statusApproved',
  rejected: 'statusRejected',
};

interface Props {
  session: Session;
  restaurant: Restaurant;
  restaurants: Restaurant[];
  onSwitchRestaurant: (id: string) => void;
  onAddRestaurant: () => void;
  onEditDetails: () => void;
}

export function Dashboard({ session, restaurant, restaurants, onSwitchRestaurant, onAddRestaurant, onEditDetails }: Props) {
  const { t } = useI18n();

  // A draft/pending/rejected restaurant has no live operations to manage
  // yet — full management nav would be misleading before approval.
  if (restaurant.onboarding_status !== 'approved') {
    return (
      <div className="min-h-screen bg-background px-6 py-4">
        <AppHeader
          restaurantName={restaurant.name}
          restaurantAddress={restaurant.address ?? undefined}
          restaurants={restaurants}
          activeRestaurantId={restaurant.id}
          onSwitchRestaurant={onSwitchRestaurant}
          onAddRestaurant={onAddRestaurant}
        />
        <div className="flex flex-col items-center justify-center py-16">
          <p className="mb-2 text-sm text-muted-foreground">{t('signedInAs')}</p>
          <p className="mb-1 text-lg font-semibold text-ink">{session.user.email}</p>
          <p className="mb-6 text-xs text-muted-foreground">{t(STATUS_KEYS[restaurant.onboarding_status] ?? 'statusDraft')}</p>
          <p className="mb-6 max-w-sm text-center text-sm text-muted-foreground">{t('dashboardComingSoon')}</p>
          <button onClick={onEditDetails} className="mb-3 rounded border border-border px-4 py-2 text-sm text-ink hover:bg-surface-2">
            {t('editRestaurantDetails')}
          </button>
          <button
            onClick={() => void supabase.auth.signOut()}
            className="rounded border border-danger px-4 py-2 text-sm text-danger hover:bg-danger-soft"
          >
            {t('signOut')}
          </button>
        </div>
      </div>
    );
  }

  return (
    <ApprovedDashboard
      session={session}
      restaurant={restaurant}
      restaurants={restaurants}
      onSwitchRestaurant={onSwitchRestaurant}
      onAddRestaurant={onAddRestaurant}
      onEditDetails={onEditDetails}
    />
  );
}

function ApprovedDashboard({
  session,
  restaurant,
  restaurants,
  onSwitchRestaurant,
  onAddRestaurant,
  onEditDetails,
}: {
  session: Session;
  restaurant: Restaurant;
  restaurants: Restaurant[];
  onSwitchRestaurant: (id: string) => void;
  onAddRestaurant: () => void;
  onEditDetails: () => void;
}) {
  const { t } = useI18n();
  const [tab, setTab] = useState<DashboardTab>('overview');
  // Gates the cash-discrepancy-reports section embedded in the Overview
  // tab below (2026-12-27, explicit user request: owners/managers only) —
  // same narrow role lookup AccountsScreen.tsx's own myRole already uses.
  // This is the first piece of UI in the app hidden by role at all (every
  // other module is a client-side convenience check on top of its own real
  // server-side RLS, per CLAUDE.md's rule — see ControlScreen.tsx's own
  // comment for the full reasoning on why this one got the extra, narrow
  // exception).
  const [isManager, setIsManager] = useState(false);
  useEffect(() => {
    let cancelled = false;
    void supabase
      .from('staff')
      .select('role')
      .eq('user_id', session.user.id)
      .eq('restaurant_id', restaurant.id)
      .eq('is_active', true)
      .maybeSingle()
      .then(({ data }) => {
        if (!cancelled) setIsManager(data?.role === 'manager');
      });
    return () => {
      cancelled = true;
    };
  }, [session.user.id, restaurant.id]);
  // Scroll back to the top of the page on every tab switch (2026-11-05,
  // explicit user request, app-wide — not just one module). Every tab below
  // is a plain conditional render inside the same <main>, not a real page
  // navigation, so the browser has no reason of its own to reset scroll
  // position when switching between them — whatever scrollTop the PREVIOUS
  // tab was left at (e.g. scrolled deep into an expanded accordion row)
  // simply carries over into the next tab's content, landing the user
  // mid-page instead of at its top. window.scrollTo, not a scroll
  // container's own ref — see DashboardShell.tsx's <main>, which has no
  // overflow of its own; the whole page itself is what scrolls here.
  useEffect(() => {
    window.scrollTo({ top: 0 });
  }, [tab]);
  const { categories, dishes, dishIngredients, dishSizeOptions, refresh: refreshMenu } = useMenu(restaurant.id);
  const { ingredients, purchaseOrders, refresh: refreshInventory } = useInventory(restaurant.id);
  const { totalMonthlyOverhead, dishesSoldInWindow } = useOverheadExpenses(restaurant.id);
  const { items: orderItems, refresh: refreshOrders } = useOrders(restaurant.id);
  const {
    calls: waiterCalls,
    refresh: refreshWaiterCalls,
    resolve: resolveWaiterCall,
    confirmCashPayment,
    confirmCashTipSweep,
    checkAccountVerification,
    cancelCall: cancelWaiterCall,
  } = useWaiterCalls(restaurant.id);
  const { staff, refresh: refreshStaff } = useStaff(restaurant.id);
  const { tables, refresh: refreshTables } = useTables(restaurant.id);
  const { notifications: staffNotifications, markRead: markNotificationRead } = useNotifications(restaurant.id, session.user.id);
  // Set when a notification is clicked, so KitchenScreen knows which
  // section to jump to and which row to highlight — cleared once it's
  // acted on (KitchenScreen calls onFocusHandled), so clicking the *same*
  // notification again still re-triggers the focus even if the section
  // was already correct.
  const [kitchenFocus, setKitchenFocus] = useState<{ orderId: string | null; orderItemId: string | null } | null>(null);

  const lowStock = ingredients.filter((i) => i.quantity_in_stock < i.threshold_quantity);
  // Low-stock alerts have no persisted row/read-column of their own (see the
  // `notifications` construction below) — they're a live-computed condition,
  // not an event, so there's nothing in the database to mark read. But
  // clicking one and having it still look "unread" right after reads as
  // broken (reported 2026-09-20, right after the click-to-navigate fix
  // shipped) — this is a session-local "seen it" set, purely for the bell
  // dropdown's own read/unread styling. It intentionally does NOT affect
  // the inventory tab's own badge count (lowStockCount) or the Overview
  // list below: the ingredient is still genuinely low on stock regardless
  // of whether anyone acknowledged the alert about it.
  const [acknowledgedLowStockIds, setAcknowledgedLowStockIds] = useState<Set<string>>(new Set());

  // A live-computed condition (see above) has no `sent_at` of its own to
  // sort by, unlike staffNotifications' real DB rows — so without this, the
  // bell's merged list below could only ever put "all low-stock alerts"
  // above or below "all staff notifications" as two fixed blocks, never a
  // single true newest-first stack across both kinds (reported 2026-09-23:
  // "כל הגדרה חדשה בפעמון... תמיד תופיע בראש הרשימה"). Session-local record
  // of when THIS tab first noticed each currently-low ingredient, so it can
  // be given a real sort position among the persisted notifications; cleared
  // the moment an ingredient leaves the low-stock set, so if it dips low
  // again later it's treated as a fresh occurrence and jumps back to the top.
  const [lowStockDetectedAt, setLowStockDetectedAt] = useState<Map<string, number>>(new Map());
  useEffect(() => {
    setLowStockDetectedAt((prev) => {
      const next = new Map(prev);
      let changed = false;
      for (const i of lowStock) {
        if (!next.has(i.id)) {
          next.set(i.id, Date.now());
          changed = true;
        }
      }
      for (const id of Array.from(next.keys())) {
        if (!lowStock.some((i) => i.id === id)) {
          next.delete(id);
          changed = true;
        }
      }
      return changed ? next : prev;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lowStock]);

  // API Specification §3 — documented Realtime channel for the low-stock
  // alert, instead of hand-rolled polling: the client still filters
  // client-side (Supabase Realtime postgres_changes filters support a single
  // column comparison, not "column < other column"), but subscribing means
  // the Overview list updates the moment stock changes anywhere, including
  // from another staff member's screen.
  useEffect(() => {
    // Reconnect-on-close (2026-12-12, explicit user request, app-wide
    // sweep) — a bare .subscribe() with no status callback left a dropped
    // socket (CLOSED/CHANNEL_ERROR/TIMED_OUT) silently dead, same class of
    // bug as mobile's own useAccountItems.ts fix.
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<typeof supabase.channel>;
    function connect() {
      channel = supabase
        .channel(`ingredients-${restaurant.id}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'ingredients', filter: `restaurant_id=eq.${restaurant.id}` }, () =>
          void refreshInventory(),
        )
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') {
            void refreshInventory();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            console.warn('ingredients realtime subscribe failed', status, err);
            void refreshInventory();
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
  }, [restaurant.id, refreshInventory]);

  // order_items/waiter_calls carry no restaurant_id column of their own (only
  // a session_id → table_sessions.restaurant_id path), so a postgres_changes
  // filter can't scope by restaurant server-side the way the ingredients
  // channel above does. Subscribing unfiltered still only ever delivers rows
  // this restaurant's own staff_manage_own_restaurant_* SELECT policy allows
  // — RLS gates Realtime payload delivery the same way it gates a plain
  // query, confirmed while researching Stage 5's kitchen screen — so this is
  // the correct mechanism here, not a stand-in for a missing filter.
  useEffect(() => {
    // Reconnect-on-close (2026-12-12, explicit user request, app-wide
    // sweep) — a bare .subscribe() with no status callback left a dropped
    // socket (CLOSED/CHANNEL_ERROR/TIMED_OUT) silently dead, same class of
    // bug as mobile's own useAccountItems.ts fix.
    let cancelled = false;
    let retryTimer: ReturnType<typeof setTimeout> | null = null;
    let channel: ReturnType<typeof supabase.channel>;
    function connect() {
      channel = supabase
        .channel(`kitchen-${restaurant.id}-${Math.random().toString(36).slice(2)}`)
        .on('postgres_changes', { event: '*', schema: 'public', table: 'order_items' }, () => void refreshOrders())
        .on('postgres_changes', { event: '*', schema: 'public', table: 'waiter_calls' }, () => void refreshWaiterCalls())
        .subscribe((status, err) => {
          if (status === 'SUBSCRIBED') {
            void refreshOrders();
            void refreshWaiterCalls();
          } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') {
            console.warn('kitchen realtime subscribe failed', status, err);
            void refreshOrders();
            void refreshWaiterCalls();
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [restaurant.id, refreshOrders, refreshWaiterCalls]);

  // Two different kinds of "notification" share one bell: low-stock alerts
  // are a live-computed, always-current *condition* (they simply exist as
  // long as stock stays low, same as before this feature existed), not a
  // persisted event — there's no `notifications` row and no DB read-column
  // to mark. Order placed/cancelled events are real persisted rows
  // (useNotifications.ts) with their own read state, newest first; each is
  // marked read individually on click, never all at once on opening the
  // bell (per explicit answer when this was scoped).
  //
  // Both kinds navigate AND visually mark-read on click, though (fixed
  // 2026-09-20 across two follow-up reports): a low-stock row originally
  // shipped with neither, rendering as an inert <div> in TopBar's dropdown
  // (`n.onClick ? <button> : <div>`) — fixed by adding onClick. Clicking it
  // still left it looking permanently unread, since there was nowhere to
  // record that — fixed with `acknowledgedLowStockIds`, a session-local set
  // that only drives this dropdown row's read styling and the bell's own
  // unread count. It deliberately leaves lowStockCount (the inventory tab's
  // badge) and the Overview list alone — the ingredient is still genuinely
  // low on stock regardless of whether anyone's seen the alert about it.
  // Merged into one true "newest first" stack (2026-09-23) — regardless of
  // type or which tab it belongs to, a brand-new notification always sorts
  // above older ones from either source. staffNotifications carry a real
  // `sentAt`; low-stock alerts use the session-local detection time recorded
  // above, since they have no DB timestamp of their own.
  const notifications = [
    ...staffNotifications.map((n) => ({
      id: n.id,
      title: n.title,
      subtitle: n.body,
      read: n.readAt !== null,
      sortKey: new Date(n.sentAt).getTime(),
      onClick: () => {
        void markNotificationRead(n.id);
        if (n.relatedOrderId || n.relatedOrderItemId) {
          // A bar-drink-only order never shows in KitchenScreen (see
          // belongsInKitchen there) — sending its notification to the
          // "orders" tab would land on a screen that never shows the item.
          // BarOrdersScreen has no focus-highlight affordance yet, so this
          // only picks the right tab, same level of polish as before.
          if (n.relatesToBar && !n.relatesToKitchen) {
            setTab('bar');
          } else {
            setTab('orders');
            setKitchenFocus({ orderId: n.relatedOrderId, orderItemId: n.relatedOrderItemId });
          }
        }
      },
    })),
    ...lowStock.map((i) => ({
      id: i.id,
      title: i.name,
      subtitle: t('lowStockNotificationSubtitle')
        .replace('{stock}', String(i.quantity_in_stock))
        .replace('{threshold}', String(i.threshold_quantity))
        .replace('{unit}', i.unit),
      read: acknowledgedLowStockIds.has(i.id),
      sortKey: lowStockDetectedAt.get(i.id) ?? Date.now(),
      onClick: () => {
        setAcknowledgedLowStockIds((prev) => new Set(prev).add(i.id));
        setTab('inventory');
      },
    })),
  ].sort((a, b) => b.sortKey - a.sortKey);

  // Low-stock's own count already has its own long-standing warning pill on
  // the inventory tab (above) — this is only the unread persisted-
  // notification count, so the two never double up on the same tab.
  const tabNotificationCounts = staffNotifications.reduce<Partial<Record<DashboardTab, number>>>((acc, n) => {
    if (n.readAt !== null) return acc;
    if (n.type === 'order_status') {
      if (n.relatesToKitchen) acc.orders = (acc.orders ?? 0) + 1;
      if (n.relatesToBar) acc.bar = (acc.bar ?? 0) + 1;
      return acc;
    }
    const tab = NOTIFICATION_TYPE_TAB[n.type];
    if (!tab) return acc;
    acc[tab] = (acc[tab] ?? 0) + 1;
    return acc;
  }, {});

  return (
    <DashboardShell
      restaurantName={restaurant.name}
      restaurantAddress={restaurant.address ?? undefined}
      activeTab={tab}
      onTabChange={setTab}
      hasBar={tables.some((table) => table.table_type === 'bar' && !table.archived_at)}
      lowStockCount={lowStock.length}
      openServiceCallsCount={waiterCalls.filter((c) => c.status === 'open').length}
      tabNotificationCounts={tabNotificationCounts}
      notifications={notifications}
      onSignOut={() => void supabase.auth.signOut()}
      onEditDetails={onEditDetails}
      onLogoClick={() => setTab('overview')}
      restaurants={restaurants}
      activeRestaurantId={restaurant.id}
      onSwitchRestaurant={onSwitchRestaurant}
      onAddRestaurant={onAddRestaurant}
    >
      {tab === 'overview' && (
        <div className="space-y-4">
          <ProfitabilityCard
            dishes={dishes}
            dishIngredients={dishIngredients}
            ingredients={ingredients}
            vatRatePercent={restaurant.vat_rate_percent}
            totalMonthlyOverhead={totalMonthlyOverhead}
            dishesSoldInWindow={dishesSoldInWindow}
          />

          <div className="card p-6">
            <h2 className="mb-3 text-sm font-semibold text-ink">{t('lowStockAlertsHeading')}</h2>
            {lowStock.length === 0 ? (
              <p className="text-sm text-muted-foreground">{t('lowStockAlertsEmpty')}</p>
            ) : (
              <div className="space-y-2">
                {lowStock.map((i) => (
                  <div key={i.id} className="flex items-center justify-between rounded bg-surface-2 px-3 py-2 text-sm">
                    <span className="font-medium text-ink">{i.name}</span>
                    <span className="tabular-nums text-xs text-muted-foreground">
                      {i.quantity_in_stock} / {i.threshold_quantity} {i.unit}
                    </span>
                  </div>
                ))}
                <button onClick={() => setTab('inventory')} className="text-xs font-medium text-accent hover:underline">
                  {t('goToInventory')}
                </button>
              </div>
            )}
          </div>

          {isManager && <ControlScreen session={session} restaurantId={restaurant.id} />}
        </div>
      )}

      {tab === 'accounts' && <AccountsScreen session={session} restaurantId={restaurant.id} tables={tables} />}

      {tab === 'menu' && (
        <div className="card p-6">
          <MenuManager
            restaurantId={restaurant.id}
            categories={categories}
            dishes={dishes}
            dishSizeOptions={dishSizeOptions}
            ingredients={ingredients}
            onRefresh={refreshMenu}
            hasBar={tables.some((t) => t.table_type === 'bar' && !t.archived_at)}
          />
        </div>
      )}

      {tab === 'inventory' && (
        <div className="space-y-4">
          <IngredientsScreen
            restaurantId={restaurant.id}
            ingredients={ingredients}
            onRefresh={refreshInventory}
            alertIngredientIds={new Set(lowStock.map((i) => i.id))}
          />
          <PurchaseOrdersScreen restaurantId={restaurant.id} ingredients={ingredients} purchaseOrders={purchaseOrders} onRefresh={refreshInventory} />
        </div>
      )}

      {tab === 'orders' && (
        <KitchenScreen
          restaurantId={restaurant.id}
          items={orderItems}
          onRefreshOrders={refreshOrders}
          focusRequest={kitchenFocus}
          onFocusHandled={() => setKitchenFocus(null)}
          notifications={staffNotifications}
          markNotificationRead={markNotificationRead}
        />
      )}

      {/* Same underlying orderItems/refreshOrders as the kitchen tab above
          (2026-11-01, per explicit request) — one shared fetch, filtered
          differently per screen, not a second independent data source that
          could drift out of sync with it. */}
      {tab === 'bar' && (
        <BarOrdersScreen
          restaurantId={restaurant.id}
          items={orderItems}
          onRefreshOrders={refreshOrders}
          notifications={staffNotifications}
          markNotificationRead={markNotificationRead}
        />
      )}

      {tab === 'service' && (
        <ServiceScreen
          calls={waiterCalls}
          restaurantId={restaurant.id}
          restaurantName={restaurant.name}
          restaurantAddress={restaurant.address ?? undefined}
          onResolve={resolveWaiterCall}
          onConfirmCashPayment={confirmCashPayment}
          onConfirmCashTipSweep={confirmCashTipSweep}
          onCheckAccountVerification={checkAccountVerification}
          onCancelCall={cancelWaiterCall}
        />
      )}

      {tab === 'reviews' && <ReviewsScreen />}

      {tab === 'tables' && (
        <div className="space-y-4">
          <TableStatusBoard restaurantId={restaurant.id} tables={tables} onRefresh={refreshTables} />
          <TableManagerContent restaurant={restaurant} tables={tables} onRefresh={refreshTables} />
        </div>
      )}

      {tab === 'team' && <UsersScreen session={session} restaurantId={restaurant.id} staff={staff} onRefresh={refreshStaff} />}
    </DashboardShell>
  );
}
