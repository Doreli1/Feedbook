-- Cash verification procedure, phase 1 (2026-12-19, real feature, explicit
-- user request) — the start of the "cash declaration mechanism" the user
-- asked about earlier this same day and confirmed didn't exist yet.
-- confirm-cash-payment has always let any waiter/manager settle a cash call
-- with one click and zero physical reconciliation. This table is the
-- durable record of that reconciliation: which specific staff member
-- physically counted the cash (verified via a one-time email code, NOT the
-- browser session that happens to be logged into the shared kiosk — see
-- find_active_staff_by_email's own comment), and the coins/notes breakdown
-- for both the bill and the tip. Explicitly meant to persist permanently
-- (user's own words: "לשמור לצמיתות") for a future cash-reconciliation
-- report — that report is out of scope here, this migration only lays down
-- the data.
--
-- A row is created the moment identity verification succeeds
-- (verify-cash-verification-code), with the four breakdown columns and
-- payment_id/finalized_at still null — then filled in by confirm-cash-
-- payment once the coins/notes breakdown is actually submitted and
-- validated against the real server-computed amounts. A declaration that's
-- verified but never finalized (an abandoned kiosk session) is harmless,
-- inert history — nothing reads an unfinalized row as "the" declaration for
-- its call.
create table cash_payment_declarations (
  id uuid primary key default uuid_generate_v4(),
  waiter_call_id uuid not null references waiter_calls(id),
  restaurant_id uuid not null references restaurants(id),
  verified_staff_id uuid not null references staff(id),
  verified_at timestamptz not null default now(),
  bill_coins_amount numeric,
  bill_bills_amount numeric,
  tip_coins_amount numeric,
  tip_bills_amount numeric,
  payment_id uuid references payments(id),
  finalized_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_cash_payment_declarations_waiter_call_id on cash_payment_declarations(waiter_call_id);
create index idx_cash_payment_declarations_restaurant_id on cash_payment_declarations(restaurant_id);

-- Either both breakdown halves are present or neither is — never a lone
-- coins/notes figure with no matching pair, which could only happen via a
-- bug (confirm-cash-payment always writes both of a pair together).
alter table cash_payment_declarations
  add constraint cash_payment_declarations_bill_breakdown_pair
  check ((bill_coins_amount is null) = (bill_bills_amount is null));
alter table cash_payment_declarations
  add constraint cash_payment_declarations_tip_breakdown_pair
  check ((tip_coins_amount is null) = (tip_bills_amount is null));
alter table cash_payment_declarations
  add constraint cash_payment_declarations_amounts_nonnegative
  check (
    (bill_coins_amount is null or bill_coins_amount >= 0) and
    (bill_bills_amount is null or bill_bills_amount >= 0) and
    (tip_coins_amount is null or tip_coins_amount >= 0) and
    (tip_bills_amount is null or tip_bills_amount >= 0)
  );

alter table cash_payment_declarations enable row level security;

-- Read-only for staff of the restaurant (any role — this is the future
-- cash-reconciliation report's own read path, not scoped to waiter/manager);
-- no insert/update/delete policy at all for authenticated/anon — only the
-- two new Edge Functions (service_role, which bypasses RLS entirely) ever
-- write a row, same convention as payments/payment_participant_shares.
create policy staff_read_own_restaurant_cash_declarations on cash_payment_declarations
  for select
  using (restaurant_id in (select current_staff_restaurant_ids()));

-- Looks up an ACTIVE staff member of this restaurant by their account
-- email, case-insensitively (auth.users.email is stored as typed, and mail
-- clients/users are never consistent about case) — used by
-- send-cash-verification-code before it will send a code at all, so a
-- mistyped or non-staff email never gets a code. No role filter: per the
-- user's own explicit instruction, "every waiter or employee of any other
-- kind who reports a tip" can verify here, not just waiter/manager — this
-- is a physical-cash-counting accountability record, independent of (and
-- additional to) the existing waiter/manager role gate that still governs
-- who may actually execute confirm-cash-payment itself.
create or replace function find_active_staff_by_email(p_restaurant_id uuid, p_email text)
returns table(staff_id uuid, first_name text, last_name text)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.first_name, s.last_name
  from staff s
  join auth.users u on u.id = s.user_id
  where s.restaurant_id = p_restaurant_id
    and s.is_active = true
    and lower(u.email) = lower(p_email)
  limit 1;
$$;

-- Same lookup, by the auth user id verifyOtp resolves once the code is
-- confirmed — re-checked independently of the send step's own email lookup
-- (defense in depth: the two Edge Functions never trust each other's prior
-- check).
create or replace function find_active_staff_by_user_id(p_restaurant_id uuid, p_user_id uuid)
returns table(staff_id uuid, first_name text, last_name text)
language sql
stable
security definer
set search_path = public
as $$
  select s.id, s.first_name, s.last_name
  from staff s
  where s.restaurant_id = p_restaurant_id
    and s.is_active = true
    and s.user_id = p_user_id
  limit 1;
$$;

revoke all on function find_active_staff_by_email(uuid, text) from public;
revoke all on function find_active_staff_by_user_id(uuid, uuid) from public;
