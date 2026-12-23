-- Torchbearers: Ko-fi supporters and their cosmetic perks (docs/ops/SETUP.md, "Supporters").
-- A player gets a code (TORCH-XXXXXX) in Settings, pastes it into their Ko-fi message, and Ko-fi's webhook
-- (supabase/functions/kofi-webhook) calls supporter_apply_payment with the service key.
-- Monthly members are gold while paid up (35 days per payment); any payment of 3 or more gives a permanent bronze torch.
-- Apply after admin.sql. Transactional and safe to reapply.
begin;

create table if not exists public.supporter_codes (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code text not null unique check (code ~ '^TORCH-[0-9A-F]{6}$'),
  created_at timestamptz not null default now()
);

create table if not exists public.supporters (
  user_id uuid primary key references auth.users(id) on delete cascade,
  monthly_until timestamptz,
  bronze boolean not null default false,
  first_supported_at timestamptz not null default now(),
  show_on_list boolean not null default false,
  list_name text check (list_name is null or char_length(list_name) between 1 and 40),
  updated_at timestamptz not null default now()
);

-- Every Ko-fi message, matched or not. message_id stops a retried webhook counting twice.
create table if not exists public.supporter_payments (
  message_id text primary key,
  kofi_transaction_id text,
  user_id uuid references auth.users(id) on delete set null,
  matched_by text not null default 'none' check (matched_by in ('code','email','admin','none')),
  kind text not null,
  is_subscription boolean not null default false,
  tier_name text,
  amount numeric not null,
  currency text not null,
  from_name text,
  email text,
  message text,
  paid_at timestamptz not null,
  received_at timestamptz not null default now()
);

alter table public.supporter_codes enable row level security;
alter table public.supporters enable row level security;
alter table public.supporter_payments enable row level security;

-- Explicit grants as well as RLS: players read only their own code and status; nothing is written from the client.
revoke all on table public.supporter_codes, public.supporters, public.supporter_payments from public, anon, authenticated;
grant select on table public.supporter_codes, public.supporters to authenticated;

drop policy if exists "read own supporter code" on public.supporter_codes;
create policy "read own supporter code" on public.supporter_codes for select to authenticated using (user_id = auth.uid());
drop policy if exists "read own supporter status" on public.supporters;
create policy "read own supporter status" on public.supporters for select to authenticated using (user_id = auth.uid());

-- The signed-in player's code, made on first ask.
create or replace function public.my_supporter_code() returns text
language plpgsql security definer set search_path=public,pg_temp as $$
declare me uuid := auth.uid(); c text;
begin
  if me is null then raise exception 'Sign in to get a supporter code'; end if;
  select code into c from supporter_codes where user_id = me;
  if c is not null then return c; end if;
  for i in 1..10 loop
    c := 'TORCH-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    begin
      insert into supporter_codes (user_id, code) values (me, c);
      return c;
    exception when unique_violation then
      select code into c from supporter_codes where user_id = me;
      if c is not null then return c; end if;
    end;
  end loop;
  raise exception 'Could not make a supporter code, try again';
end $$;

-- Opt in or out of the Torchbearers thanks list. Only supporters have a row to change.
create or replace function public.set_supporter_listing(p_show boolean, p_name text) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare n text := nullif(trim(coalesce(p_name, '')), '');
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  if p_show and n is null then raise exception 'Pick a name for the list'; end if;
  if n is not null and char_length(n) > 40 then raise exception 'Names on the list are 40 characters at most'; end if;
  update supporters set show_on_list = coalesce(p_show, false), list_name = n, updated_at = now() where user_id = auth.uid();
  if not found then raise exception 'Only supporters can join the list'; end if;
end $$;

-- The public thanks list: names only, oldest supporters first.
create or replace function public.supporter_list() returns jsonb
language sql stable security definer set search_path=public,pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('name', list_name, 'monthly', monthly_until > now()) order by first_supported_at), '[]'::jsonb)
  from supporters where show_on_list and list_name is not null and (bronze or monthly_until > now())
$$;

-- Internal: turn one payment into perks.
create or replace function public.supporter_grant(p_user uuid, p_subscription boolean, p_amount numeric, p_at timestamptz) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  insert into supporters as s (user_id, monthly_until, bronze, first_supported_at)
  values (p_user, case when p_subscription then p_at + interval '35 days' end, p_amount >= 3, least(p_at, now()))
  on conflict (user_id) do update set
    monthly_until = case when p_subscription then greatest(coalesce(s.monthly_until, '-infinity'), p_at + interval '35 days') else s.monthly_until end,
    bronze = s.bronze or p_amount >= 3,
    first_supported_at = least(s.first_supported_at, p_at),
    updated_at = now();
end $$;

-- Called only by the kofi-webhook function (service role) with Ko-fi's parsed payload, after it checked the token.
create or replace function public.supporter_apply_payment(p jsonb) returns text
language plpgsql security definer set search_path=public,pg_temp as $$
declare
  v_kind text := coalesce(p->>'type', '');
  v_sub boolean := coalesce((p->>'is_subscription_payment')::boolean, false);
  v_amt numeric := coalesce(nullif(p->>'amount', '')::numeric, 0);
  v_at timestamptz := coalesce(nullif(p->>'timestamp', '')::timestamptz, now());
  v_code text := (regexp_match(upper(coalesce(p->>'message', '')), 'TORCH[- ]?([0-9A-F]{6})'))[1];
  v_who uuid;
  v_how text := 'none';
begin
  if coalesce(p->>'message_id', '') = '' then raise exception 'No message_id'; end if;
  insert into supporter_payments (message_id, kofi_transaction_id, kind, is_subscription, tier_name, amount, currency, from_name, email, message, paid_at)
  values (p->>'message_id', p->>'kofi_transaction_id', v_kind, v_sub, left(p->>'tier_name', 100), v_amt, coalesce(nullif(p->>'currency', ''), '?'),
          left(p->>'from_name', 100), left(p->>'email', 320), left(p->>'message', 1000), v_at)
  on conflict (message_id) do nothing;
  if not found then return 'duplicate'; end if;

  if v_code is not null then
    select c.user_id into v_who from supporter_codes c where c.code = 'TORCH-' || v_code;
    if v_who is not null then v_how := 'code'; end if;
  end if;
  if v_who is null and coalesce(p->>'email', '') <> '' and (select count(*) from auth.users u where lower(u.email) = lower(p->>'email')) = 1 then
    select u.id into v_who from auth.users u where lower(u.email) = lower(p->>'email');
    v_how := 'email';
  end if;

  if v_who is null then return 'unmatched'; end if;
  update supporter_payments set user_id = v_who, matched_by = v_how where message_id = p->>'message_id';
  if v_kind in ('Donation', 'Subscription') then
    perform supporter_grant(v_who, v_sub, v_amt, v_at);
    return 'granted';
  end if;
  return 'logged';
end $$;

-- Admin: recent payments, with the account each went to.
create or replace function public.admin_supporter_payments() returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare result jsonb;
begin
  perform admin_require();
  select coalesce(jsonb_agg(to_jsonb(q) order by q.received_at desc), '[]'::jsonb) into result from (
    select pay.message_id, pay.kind, pay.is_subscription, pay.amount, pay.currency, pay.from_name, pay.email, pay.message,
      pay.paid_at, pay.received_at, pay.matched_by, pay.user_id, u.email as account_email
    from supporter_payments pay left join auth.users u on u.id = pay.user_id
    order by pay.received_at desc limit 100
  ) q;
  return result;
end $$;

-- Admin: give an unmatched payment to a player (by account id) and apply its perks.
create or replace function public.admin_supporter_grant(p_message_id text, p_user uuid) returns void
language plpgsql security definer set search_path=public,pg_temp as $$
declare pay supporter_payments;
begin
  perform admin_require();
  select * into pay from supporter_payments where message_id = p_message_id for update;
  if not found then raise exception 'No such payment'; end if;
  if pay.user_id is not null then raise exception 'That payment already went to a player'; end if;
  if not exists (select 1 from auth.users where id = p_user) then raise exception 'No such player'; end if;
  update supporter_payments set user_id = p_user, matched_by = 'admin' where message_id = p_message_id;
  if pay.kind in ('Donation', 'Subscription') then perform supporter_grant(p_user, pay.is_subscription, pay.amount, pay.paid_at); end if;
  insert into admin_audit (op, actor, target_user, action, reason, detail)
  values (gen_random_uuid(), auth.uid(), p_user, 'supporter_grant', 'Ko-fi payment matched by hand', jsonb_build_object('message_id', p_message_id));
end $$;

revoke all on function public.my_supporter_code(), public.set_supporter_listing(boolean, text), public.supporter_list(),
  public.supporter_grant(uuid, boolean, numeric, timestamptz), public.supporter_apply_payment(jsonb),
  public.admin_supporter_payments(), public.admin_supporter_grant(text, uuid) from public, anon, authenticated;
grant execute on function public.my_supporter_code(), public.set_supporter_listing(boolean, text),
  public.admin_supporter_payments(), public.admin_supporter_grant(text, uuid) to authenticated;
grant execute on function public.supporter_list() to anon, authenticated;
grant execute on function public.supporter_apply_payment(jsonb) to service_role;

commit;
