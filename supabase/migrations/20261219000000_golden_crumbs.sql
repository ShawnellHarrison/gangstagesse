-- Gangta Geese: Golden Crumbs (premium coins sold in packs), Shoutout Goose, Honk Gifts,
-- Second Chance and extra crates paid with crumbs.
-- Requires the two earlier migrations. Safe to re-run.
--
-- Golden Crumbs have no cash value: they can't be cashed out or sent as money. Gifts are
-- cosmetic shout-outs on the leaderboard; the player who receives one gets no crumbs.

-- ---------------------------------------------------------------------------
-- Coin packs in the catalog
-- ---------------------------------------------------------------------------
alter table public.store_items add column if not exists coins int check (coins is null or coins between 1 and 100000);
alter table public.store_items drop constraint if exists store_items_kind_check;
alter table public.store_items add constraint store_items_kind_check
  check (kind in ('crosshair','fx','shell','arena','voice','flair','mode','perk','pack','pass','coins'));

insert into public.store_items (sku, name, kind, description, usd_cents, bucks, grants, mode, coins, sort) values
  ('crumbs_100',  '100 Golden Crumbs',   'coins', 'Send shoutouts and gifts, buy Second Chances and extra crates.', 99,  null, '{}', 'payment', 100,  90),
  ('crumbs_550',  '550 Golden Crumbs',   'coins', '500 + 50 bonus crumbs.',  499, null, '{}', 'payment', 550,  91),
  ('crumbs_1200', '1,200 Golden Crumbs', 'coins', '1,000 + 200 bonus crumbs. Best value.', 999, null, '{}', 'payment', 1200, 92)
on conflict (sku) do nothing;

-- ---------------------------------------------------------------------------
-- Balance and ledger (every crumb in or out is recorded)
-- ---------------------------------------------------------------------------
alter table public.profiles add column if not exists crumbs bigint not null default 0;
do $$ begin
  alter table public.profiles add constraint profiles_crumbs_nonneg check (crumbs >= 0);
exception when duplicate_object then null; end $$;

create table if not exists public.crumb_ledger (
  id                bigint generated always as identity primary key,
  user_id           uuid not null references public.profiles (id) on delete cascade,
  delta             int not null,
  reason            text not null,
  stripe_session_id text unique,
  payment_intent    text,
  created_at        timestamptz not null default now()
);
create index if not exists crumb_ledger_user on public.crumb_ledger (user_id, created_at desc);
create index if not exists crumb_ledger_pi on public.crumb_ledger (payment_intent) where payment_intent is not null;
alter table public.crumb_ledger enable row level security;
drop policy if exists "crumbs: read own or admin" on public.crumb_ledger;
create policy "crumbs: read own or admin" on public.crumb_ledger for select using (user_id = auth.uid() or public.is_admin());

-- Crumbs are protected like Bread Bucks: they only change inside the functions below.
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.is_admin := old.is_admin;
    new.banned   := old.banned;
    if coalesce(current_setting('gg.trusted', true), '') <> '1' then
      new.bucks              := old.bucks;
      new.crumbs             := old.crumbs;
      new.last_award_at      := old.last_award_at;
      new.last_award_amount  := old.last_award_amount;
      new.last_award_doubled := old.last_award_doubled;
      new.last_crate_date    := old.last_crate_date;
    end if;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- Take crumbs from the signed-in player, or fail with a friendly message.
create or replace function public.spend_crumbs_internal(p_amount int, p_reason text)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare left_over bigint;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if exists (select 1 from public.profiles where id = auth.uid() and banned) then raise exception 'account banned'; end if;
  perform set_config('gg.trusted', '1', true);
  update public.profiles set crumbs = crumbs - p_amount
   where id = auth.uid() and crumbs >= p_amount
  returning crumbs into left_over;
  if left_over is null then raise exception 'Not enough Golden Crumbs'; end if;
  insert into public.crumb_ledger (user_id, delta, reason) values (auth.uid(), -p_amount, p_reason);
  return left_over;
end;
$$;
revoke all on function public.spend_crumbs_internal(int, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Stripe: coin packs add crumbs; refunds take them back
-- ---------------------------------------------------------------------------
create or replace function public.grant_purchase(p_user uuid, p_sku text, p_session text, p_payment_intent text)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  item public.store_items;
  g text;
  n int := 0;
begin
  select * into item from public.store_items where sku = p_sku;
  if item.sku is null then raise exception 'unknown sku %', p_sku; end if;
  insert into public.profiles (id) values (p_user) on conflict (id) do nothing;
  perform set_config('gg.trusted', '1', true);

  if item.kind = 'coins' then
    if exists (select 1 from public.crumb_ledger where stripe_session_id = p_session) then return 0; end if; -- already granted
    insert into public.crumb_ledger (user_id, delta, reason, stripe_session_id, payment_intent)
    values (p_user, item.coins, 'purchase:' || p_sku, p_session, p_payment_intent);
    update public.profiles set crumbs = crumbs + item.coins where id = p_user;
    return 1;
  end if;

  if exists (select 1 from public.entitlements where stripe_session_id = p_session) then return 0; end if;
  foreach g in array (case when cardinality(item.grants) = 0 then array[item.sku] else item.grants end) loop
    insert into public.entitlements (user_id, sku, source, stripe_session_id, payment_intent, expires_at)
    values (p_user, g, 'stripe', p_session, p_payment_intent,
            case when item.grant_days is null then null
                 else greatest(now(), coalesce(public.founder_until(p_user), now())) + make_interval(days => item.grant_days) end);
    n := n + 1;
  end loop;
  return n;
end;
$$;

create or replace function public.revoke_payment(p_payment_intent text)
returns int
language plpgsql security definer set search_path = public
as $$
declare
  n int;
  r record;
begin
  perform set_config('gg.trusted', '1', true);
  delete from public.entitlements where payment_intent = p_payment_intent and source = 'stripe';
  get diagnostics n = row_count;
  -- refunded coin pack: take back what's left of those crumbs (never below zero), once
  for r in select * from public.crumb_ledger
            where payment_intent = p_payment_intent and delta > 0 and reason like 'purchase:%'
              and not exists (select 1 from public.crumb_ledger x where x.payment_intent = p_payment_intent and x.reason = 'refund') loop
    update public.profiles set crumbs = greatest(0, crumbs - r.delta) where id = r.user_id;
    insert into public.crumb_ledger (user_id, delta, reason, payment_intent) values (r.user_id, -r.delta, 'refund', p_payment_intent);
    n := n + 1;
  end loop;
  return n;
end;
$$;

-- ---------------------------------------------------------------------------
-- Shoutout Goose: your name flies across everyone's game for 50 crumbs
-- ---------------------------------------------------------------------------
create table if not exists public.shoutouts (
  id           bigint generated always as identity primary key,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  display_name text not null,
  hidden       boolean not null default false,
  created_at   timestamptz not null default now()
);
create index if not exists shoutouts_recent on public.shoutouts (created_at desc) where not hidden;
alter table public.shoutouts enable row level security; -- read through get_recent_shoutouts

create or replace function public.send_shoutout()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles;
  left_over bigint;
  sid bigint;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into me from public.profiles where id = auth.uid();
  if me.display_name is null or length(trim(me.display_name)) < 2 then raise exception 'Set a player name first (Account screen)'; end if;
  if exists (select 1 from public.shoutouts where user_id = auth.uid() and created_at > now() - interval '30 seconds') then
    raise exception 'One shoutout every 30 seconds';
  end if;
  left_over := public.spend_crumbs_internal(50, 'shoutout');
  insert into public.shoutouts (user_id, display_name) values (auth.uid(), me.display_name) returning id into sid;
  return jsonb_build_object('id', sid, 'display_name', me.display_name, 'crumbs', left_over);
end;
$$;

-- Shoutouts from the last 10 minutes (everyone can see these, guests too).
create or replace function public.get_recent_shoutouts(p_after_id bigint default 0)
returns table (id bigint, display_name text, created_at timestamptz)
language sql stable security definer set search_path = public
as $$
  select s.id, s.display_name, s.created_at
    from public.shoutouts s join public.profiles p on p.id = s.user_id
   where not s.hidden and not p.banned and s.id > coalesce(p_after_id, 0)
     and s.created_at > now() - interval '10 minutes'
   order by s.id asc
   limit 20;
$$;

create or replace function public.admin_list_shoutouts()
returns table (id bigint, display_name text, user_id uuid, hidden boolean, created_at timestamptz)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  return query select s.id, s.display_name, s.user_id, s.hidden, s.created_at from public.shoutouts s order by s.id desc limit 100;
end;
$$;

create or replace function public.admin_hide_shoutout(p_id bigint, p_hidden boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  update public.shoutouts set hidden = p_hidden where id = p_id;
end;
$$;

-- ---------------------------------------------------------------------------
-- Honk Gifts: cosmetic gifts to players on the leaderboard
-- ---------------------------------------------------------------------------
create table if not exists public.gifts (
  id         bigint generated always as identity primary key,
  from_user  uuid not null references public.profiles (id) on delete cascade,
  to_user    uuid not null references public.profiles (id) on delete cascade,
  kind       text not null check (kind in ('bread','chain','crown','rain')),
  crumbs     int not null,
  created_at timestamptz not null default now(),
  check (from_user <> to_user)
);
create index if not exists gifts_to on public.gifts (to_user);
create index if not exists gifts_from on public.gifts (from_user, created_at desc);
alter table public.gifts enable row level security; -- read through get_leaderboard

create or replace function public.gift_price(p_kind text)
returns int language sql immutable as $$
  select case p_kind when 'bread' then 1 when 'chain' then 10 when 'crown' then 50 when 'rain' then 100 end;
$$;

create or replace function public.send_gift(p_to uuid, p_kind text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  price int := public.gift_price(p_kind);
  left_over bigint;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  if price is null then raise exception 'Unknown gift'; end if;
  if p_to = auth.uid() then raise exception 'You can''t gift yourself'; end if;
  if not exists (select 1 from public.profiles where id = p_to and not banned) then raise exception 'Player not found'; end if;
  if exists (select 1 from public.gifts where from_user = auth.uid() and created_at > now() - interval '2 seconds') then
    raise exception 'Easy, big spender. One gift at a time';
  end if;
  left_over := public.spend_crumbs_internal(price, 'gift:' || p_kind);
  insert into public.gifts (from_user, to_user, kind, crumbs) values (auth.uid(), p_to, p_kind, price);
  return jsonb_build_object('crumbs', left_over,
    'received', (select coalesce(sum(crumbs), 0) from public.gifts where to_user = p_to));
end;
$$;

-- ---------------------------------------------------------------------------
-- Second Chance (10) and extra crates (25) paid with crumbs
-- ---------------------------------------------------------------------------
create or replace function public.revive_with_crumbs()
returns jsonb
language plpgsql security definer set search_path = public
as $$
begin
  return jsonb_build_object('crumbs', public.spend_crumbs_internal(10, 'second_chance'));
end;
$$;

create or replace function public.buy_extra_crate()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  prize text;
  left_over bigint;
begin
  left_over := public.spend_crumbs_internal(25, 'extra_crate');
  select s.sku into prize from public.store_items s
   where s.active and s.bucks is not null and s.bucks <= 1500
     and s.kind in ('crosshair','fx','shell','arena','voice','flair')
     and not public.owns(auth.uid(), s.sku)
   order by random() limit 1;
  perform set_config('gg.trusted', '1', true);
  if prize is null then
    update public.profiles set bucks = bucks + 300 where id = auth.uid();
  else
    insert into public.entitlements (user_id, sku, source) values (auth.uid(), prize, 'crate');
  end if;
  return jsonb_build_object('prize', prize, 'bucks_awarded', case when prize is null then 300 else 0 end, 'store', public.my_store());
end;
$$;

-- ---------------------------------------------------------------------------
-- my_store and the leaderboard now include crumbs and gifts
-- ---------------------------------------------------------------------------
create or replace function public.my_store()
returns jsonb
language plpgsql stable security definer set search_path = public
as $$
declare
  me public.profiles;
  sub public.subscriptions;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into me from public.profiles where id = auth.uid();
  select * into sub from public.subscriptions where user_id = auth.uid();
  return jsonb_build_object(
    'bucks', coalesce(me.bucks, 0),
    'crumbs', coalesce(me.crumbs, 0),
    'owned', to_jsonb(public.owned_skus(auth.uid())),
    'equipped', coalesce(me.equipped, '{}'::jsonb),
    'founder_until', public.founder_until(auth.uid()),
    'subscription', case when sub.user_id is null then null else jsonb_build_object(
        'status', sub.status, 'current_period_end', sub.current_period_end,
        'cancel_at_period_end', sub.cancel_at_period_end) end,
    'crate_ready', me.last_crate_date is distinct from (now() at time zone 'utc')::date,
    'can_double', not coalesce(me.last_award_doubled, true)
        and me.last_award_at > now() - interval '10 minutes' and coalesce(me.last_award_amount, 0) > 0
  );
end;
$$;

drop function if exists public.get_leaderboard(int);
create or replace function public.get_leaderboard(p_limit int default 25)
returns table (rank bigint, display_name text, score bigint, round int, is_me boolean, created_at timestamptz,
               flair text, founder boolean, pid uuid, gifts bigint, top_gift text)
language sql stable security definer set search_path = public
as $$
  with best as (
    select distinct on (s.user_id) s.user_id, s.score, s.round, s.created_at
      from public.scores s
      join public.profiles p on p.id = s.user_id
     where not s.hidden and not p.banned
     order by s.user_id, s.score desc, s.created_at asc
  )
  select row_number() over (order by b.score desc, b.created_at asc) as rank,
         p.display_name, b.score, b.round, coalesce(b.user_id = auth.uid(), false) as is_me, b.created_at,
         case when public.owns(b.user_id, p.equipped->>'flair') then p.equipped->>'flair' end as flair,
         public.founder_active(b.user_id) as founder,
         b.user_id as pid,
         (select coalesce(sum(g.crumbs), 0) from public.gifts g where g.to_user = b.user_id) as gifts,
         (select g.kind from public.gifts g where g.to_user = b.user_id order by g.crumbs desc, g.id desc limit 1) as top_gift
    from best b
    join public.profiles p on p.id = b.user_id
   order by b.score desc, b.created_at asc
   limit least(greatest(coalesce(p_limit, 25), 1), 100);
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke all on function public.send_shoutout() from public, anon;
revoke all on function public.send_gift(uuid, text) from public, anon;
revoke all on function public.revive_with_crumbs() from public, anon;
revoke all on function public.buy_extra_crate() from public, anon;
revoke all on function public.admin_list_shoutouts() from public, anon;
revoke all on function public.admin_hide_shoutout(bigint, boolean) from public, anon;
grant execute on function public.send_shoutout() to authenticated;
grant execute on function public.send_gift(uuid, text) to authenticated;
grant execute on function public.revive_with_crumbs() to authenticated;
grant execute on function public.buy_extra_crate() to authenticated;
grant execute on function public.admin_list_shoutouts() to authenticated;
grant execute on function public.admin_hide_shoutout(bigint, boolean) to authenticated;
grant execute on function public.get_recent_shoutouts(bigint) to anon, authenticated;
grant execute on function public.get_leaderboard(int) to anon, authenticated;
grant execute on function public.my_store() to authenticated;
revoke all on function public.grant_purchase(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.revoke_payment(text) from public, anon, authenticated;
grant execute on function public.grant_purchase(uuid, text, text, text) to service_role;
grant execute on function public.revoke_payment(text) to service_role;
