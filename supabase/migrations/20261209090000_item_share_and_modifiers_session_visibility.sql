-- Feedbook Backend Schema — two real RLS visibility gaps found live
-- (2026-12-09, explicit user report): a diner grouped into another diner's
-- personal account (link-personal-account-members's own "even split" flow)
-- could not see that other diner's real total correctly, for two
-- independent, compounding reasons:
--
-- 1. `order_item_modifiers` never got the same session-wide SELECT grant
--    `order_items`/`orders` already have (participant_read_session_orders/
--    participant_read_session_order_items, 20260914091000) — only the
--    owning participant (or staff) could ever read a priced add-on's row at
--    all. Confirmed live: a diner's own screen ("ניהול חשבון") could read
--    their OWN add-ons fine, but a DIFFERENT participant looking at the
--    same session's "חשבון כללי"/a grouped member's total silently lost
--    every priced add-on from the sum — not a caching/realtime issue
--    (refreshing never helped), a hard SELECT-side wall.
-- 2. `item_share_requests`/`item_share_request_items`/`item_share_invites`
--    were scoped to the request's own two direct parties only
--    (current_item_share_request_ids(), 20261203090000) — written in Phase
--    1, before personal-account grouping (Phase 2, 20261208090000) ever
--    needed a THIRD participant (someone grouped with one of the two
--    parties) to know an item-share even exists, in order to correctly
--    exclude its locked amount from that party's pooled total. Same
--    confirmed symptom: refreshing never helped, since the request was
--    structurally invisible to a non-party.
--
-- Both widen to session-wide SELECT only (Postgres OR's additive permissive
-- policies — the existing owner-scoped write/manage policies are
-- untouched), same shape as the 20260914091000 precedent this migration
-- extends to the two tables that precedent didn't cover. The client-side
-- fix for WHAT a non-party participant's screen actually displays from this
-- newly-readable data (showing an external share's amount but never the
-- other party's identity) is a separate, app-layer change — this migration
-- only grants the read access the correct computation needs to exist at
-- all.
create policy "participant_read_session_order_item_modifiers"
  on order_item_modifiers for select
  using (
    order_item_id in (
      select oi.id from order_items oi
      join orders o on o.id = oi.order_id
      where o.session_id in (select current_participant_session_ids())
    )
  );

create policy "participant_read_session_item_share_requests"
  on item_share_requests for select
  using (session_id in (select current_participant_session_ids()));

create policy "participant_read_session_item_share_request_items"
  on item_share_request_items for select
  using (
    share_request_id in (
      select id from item_share_requests
      where session_id in (select current_participant_session_ids())
    )
  );

create policy "participant_read_session_item_share_invites"
  on item_share_invites for select
  using (
    share_request_id in (
      select id from item_share_requests
      where session_id in (select current_participant_session_ids())
    )
  );
