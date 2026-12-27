-- Table-wide cash-tip sweep verification (2026-12-20, real feature — see
-- confirm-card-payment/index.ts's own header comment for the full story).
-- Real gap found live: a diner paying by CARD but declaring their tip will
-- be handed over separately in cash (tipGivenInCash) had that cash tip
-- recorded on their own payment_participant_shares row
-- (tip_payment_method='cash') but NOTHING ELSE ever happened — no waiter
-- call, no accumulation, no way to ever verify it. The EXISTING "diner pays
-- the whole bill in cash" flow (call-waiter -> send/verify-cash-
-- verification-code -> confirm-cash-payment, see
-- 20261219100000_cash_payment_declarations.sql) stays completely untouched
-- by this migration (explicit user decision) — this is a SEPARATE
-- mechanism, deliberately not reusing cash_payment_declarations, for the
-- one case that flow never covered: a cash tip that rode along with a card
-- payment.
--
-- A 'cash_tip_sweep' call is never about one specific diner (unlike
-- 'cash_payment') — it's a single consolidated call covering the WHOLE
-- physical table, created the moment confirm-card-payment/confirm-cash-
-- payment find the table session has just fully closed (every diner
-- settled) with some unverified card-tip-paid-in-cash money left over. Its
-- amount is frozen at creation (computed from already-settled, immutable
-- payment rows — nothing can change it afterward, unlike a live 'cash_
-- payment' preview that can still move until a waiter confirms it), and its
-- own payment_ids array is how a payment is never swept twice.
alter table waiter_calls drop constraint waiter_calls_cash_payment_participant_consistency;
alter table waiter_calls drop constraint waiter_calls_call_type_check;

alter table waiter_calls
  add constraint waiter_calls_call_type_check
  check (call_type in ('general', 'cash_payment', 'cash_tip_sweep'));

-- 'cash_tip_sweep' behaves like 'general' here — no single diner this call
-- is about.
alter table waiter_calls
  add constraint waiter_calls_cash_payment_participant_consistency
  check (
    (call_type = 'cash_payment' and cash_payment_participant_id is not null)
    or (call_type in ('general', 'cash_tip_sweep') and cash_payment_participant_id is null)
  );

alter table waiter_calls
  add column cash_tip_sweep_amount numeric,
  add column cash_tip_sweep_payment_ids uuid[];

alter table waiter_calls
  add constraint waiter_calls_cash_tip_sweep_amount_nonnegative
  check (cash_tip_sweep_amount is null or cash_tip_sweep_amount >= 0);

alter table waiter_calls
  add constraint waiter_calls_cash_tip_sweep_only_for_sweep_calls
  check (
    (call_type = 'cash_tip_sweep') = (cash_tip_sweep_amount is not null)
    and (call_type = 'cash_tip_sweep') = (cash_tip_sweep_payment_ids is not null)
  );

alter table waiter_calls
  add constraint waiter_calls_cash_tip_sweep_payment_ids_nonempty
  check (cash_tip_sweep_payment_ids is null or array_length(cash_tip_sweep_payment_ids, 1) > 0);

-- Same shape as cash_payment_declarations (that table itself is untouched —
-- explicit user decision to keep the two flows' data fully separate), minus
-- the bill/tip breakdown pair: the waiter declares ONE consolidated
-- coins/notes total for the whole sweep, never a per-diner declaration
-- (explicit user decision).
create table cash_tip_sweep_declarations (
  -- Schema-qualified (unlike every other table's own unqualified
  -- uuid_generate_v4() default) — found live applying this migration to the
  -- cloud project via `supabase db push`: that CLI's own raw connection
  -- doesn't carry the "extensions" schema in its search_path the way the
  -- Management API/Studio path every earlier migration was applied through
  -- does, so the unqualified name resolved to nothing there even though the
  -- extension itself is installed.
  id uuid primary key default extensions.uuid_generate_v4(),
  waiter_call_id uuid not null references waiter_calls(id),
  restaurant_id uuid not null references restaurants(id),
  verified_staff_id uuid not null references staff(id),
  verified_at timestamptz not null default now(),
  coins_amount numeric,
  bills_amount numeric,
  finalized_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_cash_tip_sweep_declarations_waiter_call_id on cash_tip_sweep_declarations(waiter_call_id);
create index idx_cash_tip_sweep_declarations_restaurant_id on cash_tip_sweep_declarations(restaurant_id);

alter table cash_tip_sweep_declarations
  add constraint cash_tip_sweep_declarations_breakdown_pair
  check ((coins_amount is null) = (bills_amount is null));
alter table cash_tip_sweep_declarations
  add constraint cash_tip_sweep_declarations_amounts_nonnegative
  check ((coins_amount is null or coins_amount >= 0) and (bills_amount is null or bills_amount >= 0));

alter table cash_tip_sweep_declarations enable row level security;

create policy staff_read_own_restaurant_cash_tip_sweep_declarations on cash_tip_sweep_declarations
  for select
  using (restaurant_id in (select current_staff_restaurant_ids()));
