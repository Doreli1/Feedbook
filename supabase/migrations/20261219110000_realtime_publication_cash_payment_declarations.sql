-- Cash verification procedure, UI sync (2026-12-19, explicit user request)
-- — AccountsScreen.tsx's useAccounts.ts now subscribes to
-- cash_payment_declarations via postgres_changes (its own badges need to
-- flip from "מזומן, לא מאומת" to a verified one the moment a staff member
-- finalizes CashVerificationModal, same shape of gap
-- 20261212120000_realtime_publication_order_item_modifiers.sql's own
-- comment describes: a subscription to a table outside this publication
-- connects (status SUBSCRIBED) but never actually receives an event.
alter publication supabase_realtime add table cash_payment_declarations;
