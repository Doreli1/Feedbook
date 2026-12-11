-- Same systemic gap as 20260919160000_realtime_publication_tables.sql /
-- 20261101150000_realtime_publication_sessions_and_more.sql: a table being
-- subscribed to via postgres_changes doesn't mean it's actually in the
-- Realtime publication — each one has to be added explicitly, or the
-- subscription connects cleanly (no error) and simply never fires. Found
-- 2026-12-06 diagnosing "the share-request modal never appears for the
-- invitee, the notification only shows up via the bell" — backend/RLS were
-- both independently verified correct (direct REST reads with the real
-- invitee's own token returned the right rows every time), and the
-- invitee's own app bundle was confirmed fresh (today's icon changes
-- already showed correctly), which narrowed it down to exactly this: the
-- three new item-sharing tables (20261203090000_item_sharing.sql) were
-- never added here, so GlobalItemShareListener's own realtime subscription
-- on them was silently inert from the moment they were created — the
-- SAME failure mode as every prior instance of this gap in this project.
alter publication supabase_realtime add table item_share_requests;
alter publication supabase_realtime add table item_share_request_items;
alter publication supabase_realtime add table item_share_invites;
