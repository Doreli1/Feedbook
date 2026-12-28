import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

// Populated once, right after join-session succeeds (add-participants.tsx),
// and read from any screen in the (ordering) tab group — the "ניהול חשבון"
// tab needs this data without the diner ever seeing an intermediate
// confirmation screen, and switching tabs (OrderingTabBar) carries no route
// params of its own.
//
// Persisted to AsyncStorage (2026-09-14, real bug found on a real device):
// this used to be plain in-memory. Switching language (he/en) forces a real
// native reload (I18nManager.forceRTL only takes effect after one — see
// _layout.tsx's own comment on this constraint), which wiped an in-memory
// store immediately, throwing the diner out of a live table session and
// back to /profile just for changing a display preference — not because
// their visit actually ended. Persisting survives that reload. A residual,
// accepted gap: if the app is later relaunched much later after a real
// visit ended (not just a language-triggered reload), OrderingChrome's own
// guard only catches a genuinely-empty store, not stale-but-present values
// from an old visit — resolving that fully would need real staff-side
// session-closed tracking (Stage 6 territory), not something to build here.
interface TableSessionState {
  // The real DB identifiers — added 2026-09-14 alongside Stage 5's ordering
  // Edge Functions (place-order/update-order-item/call-waiter), none of
  // which can be called with only the display strings below.
  sessionId: string | null;
  participantId: string | null;
  restaurantId: string | null;
  restaurantName: string | null;
  tableId: string | null;
  tableNumber: string | null;
  // 'bar' | 'couple' | 'family' | 'family_extended' | 'high' | null — used to
  // hide the "הזמינו שירות" trigger for bar seating (2026-10-11): real
  // restaurants treat the bar as the bar staff's own responsibility, not the
  // floor waiters', and there is no dedicated bar staff role in the system
  // yet (staff.role is manager/waiter/kitchen only) for a bar call to even
  // be resolvable by the right person.
  tableType: string | null;
  sessionAccountNumber: string | null;
  subAccountNumber: string | null;
  // The shared bar's personal account (2026-10-15) — the same running
  // pickup-ticket number (0001-9999, resets daily) printed on the diner's
  // own ticket, assigned once at join-session and reused by every order
  // they place. null for a regular table, where subAccountNumber above is
  // the real personal account instead. See AccountScreen.tsx for why: bar
  // diners share one table_session with total strangers (no capacity cap,
  // no relationship between them), so the usual general/personal account
  // pair doesn't apply the same way.
  barTicketNumber: number | null;
  reviewVerificationCode: string | null;
  // qr_token itself, not just its presence — re-entering add-participants
  // mid-session (the "+" button on the "ניהול חשבון" tab, 2026-10-10) needs
  // the real token again: join-session always re-validates it server-side
  // (project_session_id_not_capability_token), so there is no way to invite
  // more people later without it.
  qrToken: string | null;
  // Persisted storage is read back asynchronously (a promise, not ready on
  // the very first synchronous render after a reload) — OrderingChrome's
  // "no session data, redirect to /profile" guard must wait for this to
  // flip true before trusting a null value, or it would misfire during the
  // brief window right after every reload, including this exact
  // language-switch one.
  hasHydrated: boolean;
  setTableSession: (data: {
    sessionId: string;
    participantId: string;
    restaurantId: string;
    restaurantName: string;
    tableId: string;
    tableNumber: string;
    tableType: string | null;
    sessionAccountNumber: string;
    subAccountNumber: string;
    barTicketNumber: number | null;
    reviewVerificationCode: string;
    qrToken: string;
  }) => void;
  // Test-only utility (2026-10-19, user request): clears the local session
  // state without touching the server — the table_sessions row stays
  // `open`, exactly simulating a diner who walked away/went home without
  // closing out, so the mail-icon "open visit" reminder (HeaderMailIcon)
  // can be exercised without actually closing a real session first. Wired
  // to a menu row in HeaderMenu's "⋮" dropdown, not a real diner-facing
  // action.
  clearTableSession: () => void;
  setHasHydrated: (hasHydrated: boolean) => void;
  // Deliberately NOT persisted (left out of partialize below) — a transient,
  // in-memory-only flag (2026-11-17, real feature) set for the brief window
  // while THIS device's own bill-summary.tsx is mid-flight on its own
  // confirm-card-payment call. The global "someone else just paid for you"
  // listener (app/_layout.tsx) checks this first: the payer's own left_at
  // changes through the exact same realtime row update a diner being paid
  // FOR sees, so without this flag the payer would see their own local
  // "תודה!" modal AND the global one at once, for their own payment.
  suppressGlobalPaidNotice: boolean;
  setSuppressGlobalPaidNotice: (value: boolean) => void;
  // Persisted (2026-12-28, explicit user request): "in any case of
  // disconnect+reconnect to an EXISTING session, remember the last
  // screen" — OrderingScreen.tsx's three tabs are internal React state on
  // one mounted screen, not separate routes (project_seamless_tabs_need_
  // internal_state), so there's no route history to fall back on; this is
  // the only record of which tab a reconnecting diner was last on.
  // Deliberately out of scope for a brand-new session (reset to 'menu' in
  // both setTableSession and clearTableSession below) — a fresh join has
  // no "last screen" of its own to restore.
  lastActiveTab: 'menu' | 'orders' | 'account';
  setLastActiveTab: (tab: 'menu' | 'orders' | 'account') => void;
}

export const useTableSessionStore = create<TableSessionState>()(
  persist(
    (set) => ({
      sessionId: null,
      participantId: null,
      restaurantId: null,
      restaurantName: null,
      tableId: null,
      tableNumber: null,
      tableType: null,
      sessionAccountNumber: null,
      subAccountNumber: null,
      barTicketNumber: null,
      reviewVerificationCode: null,
      qrToken: null,
      hasHydrated: false,
      suppressGlobalPaidNotice: false,
      setSuppressGlobalPaidNotice: (value) => set({ suppressGlobalPaidNotice: value }),
      lastActiveTab: 'menu',
      setLastActiveTab: (tab) => set({ lastActiveTab: tab }),
      // Resets suppressGlobalPaidNotice on both a fresh join AND a clear
      // (2026-11-17) — a flag left `true` from a diner's own just-finished
      // payment must not silently suppress a real "someone paid for you"
      // notice the NEXT time they join a table. lastActiveTab resets the
      // same way (2026-12-28) — a brand-new session starts at 'menu'.
      setTableSession: (data) => set({ ...data, suppressGlobalPaidNotice: false, lastActiveTab: 'menu' }),
      clearTableSession: () =>
        set({
          sessionId: null,
          participantId: null,
          restaurantId: null,
          restaurantName: null,
          tableId: null,
          tableNumber: null,
          tableType: null,
          sessionAccountNumber: null,
          subAccountNumber: null,
          barTicketNumber: null,
          reviewVerificationCode: null,
          qrToken: null,
          suppressGlobalPaidNotice: false,
          lastActiveTab: 'menu',
        }),
      setHasHydrated: (hasHydrated) => set({ hasHydrated }),
    }),
    {
      name: 'feedbook-table-session',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => {
        const { sessionId, participantId, restaurantId, restaurantName, tableId, tableNumber, tableType, sessionAccountNumber, subAccountNumber, barTicketNumber, reviewVerificationCode, qrToken, lastActiveTab } = state;
        return { sessionId, participantId, restaurantId, restaurantName, tableId, tableNumber, tableType, sessionAccountNumber, subAccountNumber, barTicketNumber, reviewVerificationCode, qrToken, lastActiveTab };
      },
      onRehydrateStorage: () => (state) => {
        state?.setHasHydrated(true);
      },
    },
  ),
);
