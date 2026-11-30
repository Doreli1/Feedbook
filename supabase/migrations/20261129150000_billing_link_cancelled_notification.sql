-- Real feature (2026-11-29, explicit user request): the account owner gets
-- a real, diner-facing notice the moment a friend backs out of a shared
-- billing link they'd already approved (respond-to-personal-account-link's
-- own "cancel an active link" branch — self-service "I changed my mind, let
-- me pay for myself again"). Surfaced through the SAME mail-icon "tap to
-- mark read" mechanism every other payment-related notice already uses
-- (usePaymentNotifications.ts) rather than a new intrusive popup — see that
-- hook's own comment for why this reuses it instead of useNotifications.ts
-- (which is session-scoped order events, the wrong shape for this).
alter table notifications drop constraint notifications_type_check;
alter table notifications add constraint notifications_type_check
  check (type = any (array['order_status', 'waiter_ack', 'promotion', 'inventory_alert', 'review_ready', 'payment_completed', 'table_capacity_exceeded', 'billing_link_cancelled']));
