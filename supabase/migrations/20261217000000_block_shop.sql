-- Gangta Geese: Block Shop. Store catalog, purchases (Stripe), Bread Bucks, daily crate,
-- Founder Pass, equipped cosmetics and leaderboard flair.
-- Requires 20261216000000_accounts_leaderboard_admin.sql. Safe to re-run.

-- ---------------------------------------------------------------------------
-- Catalog: the single source of truth for names and prices. The game shows these, Stripe
-- checkout charges these, and Bread Bucks spending checks these.
-- usd_cents null = not sold for money; bucks null = not sold for Bread Bucks.
-- grants: what a purchase unlocks (empty = the item itself). grant_days: time-limited unlock.
-- ---------------------------------------------------------------------------
create table if not exists public.store_items (
  sku         text primary key check (sku ~ '^[a-z0-9_]{2,40}$'),
  name        text not null,
  kind        text not null check (kind in ('crosshair','fx','shell','arena','voice','flair','mode','perk','pack','pass')),
  description text not null default '',
  usd_cents   int check (usd_cents is null or usd_cents between 50 and 99999),
  bucks       int check (bucks is null or bucks between 1 and 1000000),
  grants      text[] not null default '{}',
  mode        text not null default 'payment' check (mode in ('payment','subscription')),
  grant_days  int check (grant_days is null or grant_days between 1 and 3650),
  sort        int not null default 100,
  active      boolean not null default true
);

insert into public.store_items (sku, name, kind, description, usd_cents, bucks, grants, mode, grant_days, sort) values
  ('starter_pack',   'Starter Flex Pack',        'pack',      'Gold-Plated Crosshair + Neon Night Park arena + Remove Ads.', 299, null, '{xh_gold,arena_neon,adfree}', 'payment', null, 1),
  ('founder_monthly','Founder Pass (monthly)',   'pass',      'Founder crosshair and leaderboard frame, 2x Bread Bucks, free Second Chance, free daily crate, no ads. Cancel anytime.', 499, null, '{founder}', 'subscription', null, 2),
  ('founder_season', 'Founder Pass (90 days)',   'pass',      'Everything in the Founder Pass for one season (90 days). One payment, no renewal.', 999, null, '{founder}', 'payment', 90, 3),
  ('adfree',         'Remove Ads',               'perk',      'No ads, ever. Second Chance is free once per run.', 299, null, '{}', 'payment', null, 4),
  ('mode_frenzy',    'Frenzy Mode',              'mode',      'Endless practice: unlimited shells, no Respect drain. Warm up your aim.', 199, null, '{}', 'payment', null, 5),
  ('bundle_xh',      'Crosshair Bundle',         'crosshair', 'All four crosshairs: Gold-Plated, Neon Graffiti, Thermal Scope, Diamond Starburst.', 499, null, '{xh_gold,xh_graffiti,xh_thermal,xh_diamond}', 'payment', null, 10),
  ('xh_gold',        'Gold-Plated Crosshair',    'crosshair', 'Solid gold ring with a heavy chain trim.', 99, 500, '{}', 'payment', null, 11),
  ('xh_graffiti',    'Neon Graffiti Crosshair',  'crosshair', 'Spray-paint neon with drips.', 99, 500, '{}', 'payment', null, 12),
  ('xh_thermal',     'Thermal Scope',            'crosshair', 'Heat-vision scope with a hot red center.', 199, 1000, '{}', 'payment', null, 13),
  ('xh_diamond',     'Diamond Starburst',        'crosshair', 'Ice-cold diamond ring with sparkle hit markers.', 299, 1500, '{}', 'payment', null, 14),
  ('fx_confetti',    'Confetti Takedowns',       'fx',        'Knockouts burst into party confetti.', 99, 500, '{}', 'payment', null, 20),
  ('fx_bills',       'Make It Rain',             'fx',        'Knockouts rain dollar bills.', 199, 1000, '{}', 'payment', null, 21),
  ('fx_paint',       'Paint Splatter',           'fx',        'Knockouts splatter graffiti paint.', 199, 1000, '{}', 'payment', null, 22),
  ('shell_garlic',   'Flaming Garlic Bread',     'shell',     'Your shells and shots turn into flaming garlic bread.', 199, 1000, '{}', 'payment', null, 30),
  ('shell_bills',    'Dollar-Bill Clip',         'shell',     'Stacked dollar-bill shells with green tracers.', 199, 1000, '{}', 'payment', null, 31),
  ('shell_platinum', 'Platinum Shells',          'shell',     'Platinum shells with ice-white tracers.', 199, 1000, '{}', 'payment', null, 32),
  ('arena_neon',     'Neon Night Park',          'arena',     'The pond at midnight under neon signs.', 299, 1500, '{}', 'payment', null, 40),
  ('arena_rain',     'Rain-Soaked Alley',        'arena',     'A storm rolls over the block. Rain and puddle shine.', 399, 2000, '{}', 'payment', null, 41),
  ('arena_rooftop',  'Golden-Hour Rooftop',      'arena',     'Sunset gold over the rooftops.', 499, 2500, '{}', 'payment', null, 42),
  ('voice_808',      '808 Drop Pack',            'voice',     'Every honk and hit hits harder with 808 sub-bass drops.', 199, 1000, '{}', 'payment', null, 50),
  ('voice_trash',    'Trash-Talk Pack',          'voice',     'A whole new set of heckler taunts.', 299, 1500, '{}', 'payment', null, 51),
  ('flair_crown',    'Crown Nameplate',          'flair',     'A gold crown next to your name on the leaderboard.', 199, 1000, '{}', 'payment', null, 60),
  ('flair_flame',    'Flame Tag',                'flair',     'A flame tag next to your name on the leaderboard.', 99, 500, '{}', 'payment', null, 61),
  ('xh_founder',     'Founder Crosshair',        'crosshair', 'Founder Pass exclusive.', null, null, '{}', 'payment', null, 15),
  ('flair_founder',  'Founder Frame',            'flair',     'Founder Pass exclusive leaderboard frame.', null, null, '{}', 'payment', null, 62)
on conflict (sku) do nothing;

alter table public.store_items enable row level security;
drop policy if exists "store: anyone reads active items" on public.store_items;
create policy "store: anyone reads active items" on public.store_items for select using (active or public.is_admin());
drop policy if exists "store: admin edits" on public.store_items;
create policy "store: admin edits" on public.store_items for update using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------------
-- What each player owns. Rows are only written by the server (Stripe webhook, Bread Bucks,
-- daily crate, admin), never directly by the game.
-- ---------------------------------------------------------------------------
create table if not exists public.entitlements (
  id                bigint generated always as identity primary key,
  user_id           uuid not null references public.profiles (id) on delete cascade,
  sku               text not null,
  source            text not null check (source in ('stripe','bucks','crate','admin')),
  stripe_session_id text,
  payment_intent    text,
  expires_at        timestamptz,
  created_at        timestamptz not null default now()
);
create unique index if not exists entitlements_session_sku on public.entitlements (stripe_session_id, sku) where stripe_session_id is not null;
create index if not exists entitlements_user on public.entitlements (user_id, sku);
create index if not exists entitlements_pi on public.entitlements (payment_intent) where payment_intent is not null;

alter table public.entitlements enable row level security;
drop policy if exists "entitlements: read own or admin" on public.entitlements;
create policy "entitlements: read own or admin" on public.entitlements for select using (user_id = auth.uid() or public.is_admin());

create table if not exists public.stripe_customers (
  user_id     uuid primary key references public.profiles (id) on delete cascade,
  customer_id text not null unique,
  created_at  timestamptz not null default now()
);
alter table public.stripe_customers enable row level security; -- server only (no policies)

create table if not exists public.subscriptions (
  user_id                uuid primary key references public.profiles (id) on delete cascade,
  stripe_subscription_id text not null unique,
  status                 text not null,
  current_period_end     timestamptz,
  cancel_at_period_end   boolean not null default false,
  updated_at             timestamptz not null default now()
);
alter table public.subscriptions enable row level security;
drop policy if exists "subscriptions: read own or admin" on public.subscriptions;
create policy "subscriptions: read own or admin" on public.subscriptions for select using (user_id = auth.uid() or public.is_admin());

-- Bread Bucks and equipped cosmetics live on the profile.
alter table public.profiles add column if not exists bucks bigint not null default 0;
alter table public.profiles add column if not exists equipped jsonb not null default '{}'::jsonb;
alter table public.profiles add column if not exists last_award_at timestamptz;
alter table public.profiles add column if not exists last_award_amount int not null default 0;
alter table public.profiles add column if not exists last_award_doubled boolean not null default true;
alter table public.profiles add column if not exists last_crate_date date;
do $$ begin
  alter table public.profiles add constraint profiles_bucks_nonneg check (bucks >= 0);
exception when duplicate_object then null; end $$;

-- Players may edit their own name, progress and equipped items, but never their Bread Bucks or
-- reward timers: those change only inside the server functions below (which set gg.trusted).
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

-- ---------------------------------------------------------------------------
-- Ownership helpers
-- ---------------------------------------------------------------------------
create or replace function public.founder_until(p_user uuid)
returns timestamptz
language sql stable security definer set search_path = public
as $$
  select nullif(greatest(
    coalesce((select s.current_period_end from public.subscriptions s
               where s.user_id = p_user and s.status in ('active','trialing')), '-infinity'),
    coalesce((select max(coalesce(e.expires_at, 'infinity')) from public.entitlements e
               where e.user_id = p_user and e.sku = 'founder'), '-infinity')
  ), '-infinity'::timestamptz);
$$;

create or replace function public.founder_active(p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce(public.founder_until(p_user) > now(), false); $$;

-- Every sku a player can use right now, including Founder perks while the pass is active.
create or replace function public.owned_skus(p_user uuid)
returns text[]
language sql stable security definer set search_path = public
as $$
  select coalesce(array_agg(distinct sku), '{}') from (
    select e.sku from public.entitlements e
     where e.user_id = p_user and (e.expires_at is null or e.expires_at > now())
    union all
    select unnest(array['founder','adfree','xh_founder','flair_founder'])
     where public.founder_active(p_user)
  ) t;
$$;

create or replace function public.owns(p_user uuid, p_sku text)
returns boolean
language sql stable security definer set search_path = public
as $$ select p_sku = any(public.owned_skus(p_user)); $$;

-- Everything the shop screen needs in one call.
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

-- ---------------------------------------------------------------------------
-- Bread Bucks
-- ---------------------------------------------------------------------------
-- Award Bread Bucks for a finished run: 1 per 1,000 points (minimum 5), doubled for Founders.
create or replace function public.award_run_bucks(p_score bigint, p_round int)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles;
  amt int;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into me from public.profiles where id = auth.uid() for update;
  if me.banned then raise exception 'account banned'; end if;
  if me.last_award_at > now() - interval '15 seconds' then raise exception 'Too many rewards, slow down'; end if;
  if p_score < 0 or p_round < 1 or p_score > p_round::bigint * 400000 + 50000 then raise exception 'implausible run'; end if;
  amt := least(greatest(case when p_score > 0 then 5 else 0 end, (p_score / 1000)::int), p_round * 400);
  if public.founder_active(auth.uid()) then amt := amt * 2; end if;
  perform set_config('gg.trusted', '1', true);
  update public.profiles
     set bucks = bucks + amt, last_award_at = now(), last_award_amount = amt, last_award_doubled = false
   where id = auth.uid();
  return jsonb_build_object('amount', amt, 'bucks', me.bucks + amt);
end;
$$;

-- Double the last run's Bread Bucks after a rewarded ad (once, within 10 minutes of the run).
create or replace function public.double_last_award()
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into me from public.profiles where id = auth.uid() for update;
  if me.last_award_doubled or me.last_award_at is null or me.last_award_at < now() - interval '10 minutes' or me.last_award_amount <= 0 then
    raise exception 'Nothing to double';
  end if;
  perform set_config('gg.trusted', '1', true);
  update public.profiles set bucks = bucks + me.last_award_amount, last_award_doubled = true where id = auth.uid();
  return jsonb_build_object('amount', me.last_award_amount, 'bucks', me.bucks + me.last_award_amount);
end;
$$;

-- Buy a cosmetic with Bread Bucks.
create or replace function public.spend_bucks(p_sku text)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles;
  item public.store_items;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into item from public.store_items where sku = p_sku and active;
  if item.sku is null or item.bucks is null then raise exception 'That item can''t be bought with Bread Bucks'; end if;
  if public.owns(auth.uid(), p_sku) then raise exception 'You already own that'; end if;
  select * into me from public.profiles where id = auth.uid() for update;
  if me.bucks < item.bucks then raise exception 'Not enough Bread Bucks'; end if;
  perform set_config('gg.trusted', '1', true);
  update public.profiles set bucks = bucks - item.bucks where id = auth.uid();
  insert into public.entitlements (user_id, sku, source) values (auth.uid(), p_sku, 'bucks');
  return public.my_store();
end;
$$;

-- One free crate per UTC day (after a rewarded ad, or free for Founders): a random cosmetic
-- the player doesn't own yet, or 300 Bread Bucks if they own them all.
create or replace function public.open_daily_crate(p_watched_ad boolean)
returns jsonb
language plpgsql security definer set search_path = public
as $$
declare
  me public.profiles;
  prize text;
  today date := (now() at time zone 'utc')::date;
begin
  if auth.uid() is null then raise exception 'not signed in'; end if;
  select * into me from public.profiles where id = auth.uid() for update;
  if me.last_crate_date = today then raise exception 'Come back tomorrow for your next crate'; end if;
  if not coalesce(p_watched_ad, false) and not public.founder_active(auth.uid()) then raise exception 'Watch the ad to open the crate'; end if;
  select s.sku into prize from public.store_items s
   where s.active and s.bucks is not null and s.bucks <= 1500
     and s.kind in ('crosshair','fx','shell','arena','voice','flair')
     and not public.owns(auth.uid(), s.sku)
   order by random() limit 1;
  perform set_config('gg.trusted', '1', true);
  if prize is null then
    update public.profiles set bucks = bucks + 300, last_crate_date = today where id = auth.uid();
  else
    update public.profiles set last_crate_date = today where id = auth.uid();
    insert into public.entitlements (user_id, sku, source) values (auth.uid(), prize, 'crate');
  end if;
  return jsonb_build_object('prize', prize, 'bucks_awarded', case when prize is null then 300 else 0 end, 'store', public.my_store());
end;
$$;

-- ---------------------------------------------------------------------------
-- Server-only functions, called by the Stripe webhook with the service role key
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
  if exists (select 1 from public.entitlements where stripe_session_id = p_session) then return 0; end if; -- already granted
  insert into public.profiles (id) values (p_user) on conflict (id) do nothing;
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
declare n int;
begin
  delete from public.entitlements where payment_intent = p_payment_intent and source = 'stripe';
  get diagnostics n = row_count;
  return n;
end;
$$;

create or replace function public.upsert_subscription(p_user uuid, p_sub text, p_status text, p_period_end timestamptz, p_cancel boolean)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.subscriptions (user_id, stripe_subscription_id, status, current_period_end, cancel_at_period_end, updated_at)
  values (p_user, p_sub, p_status, p_period_end, coalesce(p_cancel, false), now())
  on conflict (user_id) do update
    set stripe_subscription_id = excluded.stripe_subscription_id, status = excluded.status,
        current_period_end = excluded.current_period_end, cancel_at_period_end = excluded.cancel_at_period_end,
        updated_at = now();
end;
$$;

create or replace function public.update_subscription_by_id(p_sub text, p_status text, p_period_end timestamptz, p_cancel boolean)
returns int
language plpgsql security definer set search_path = public
as $$
declare n int;
begin
  update public.subscriptions
     set status = p_status, current_period_end = coalesce(p_period_end, current_period_end),
         cancel_at_period_end = coalesce(p_cancel, cancel_at_period_end), updated_at = now()
   where stripe_subscription_id = p_sub;
  get diagnostics n = row_count;
  return n;
end;
$$;

-- Admin: give an item to a player (support, giveaways).
create or replace function public.admin_grant_item(p_user uuid, p_sku text)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_admin() then raise exception 'admins only'; end if;
  if not exists (select 1 from public.store_items where sku = p_sku) and p_sku <> 'founder' then raise exception 'unknown sku'; end if;
  insert into public.entitlements (user_id, sku, source, expires_at)
  values (p_user, p_sku, 'admin', case when p_sku = 'founder' then now() + interval '90 days' end);
end;
$$;

-- ---------------------------------------------------------------------------
-- Leaderboard with flair (only shown if the player really owns it)
-- ---------------------------------------------------------------------------
drop function if exists public.get_leaderboard(int);
create or replace function public.get_leaderboard(p_limit int default 25)
returns table (rank bigint, display_name text, score bigint, round int, is_me boolean, created_at timestamptz, flair text, founder boolean)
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
         public.founder_active(b.user_id) as founder
    from best b
    join public.profiles p on p.id = b.user_id
   order by b.score desc, b.created_at asc
   limit least(greatest(coalesce(p_limit, 25), 1), 100);
$$;

-- ---------------------------------------------------------------------------
-- Who may call what
-- ---------------------------------------------------------------------------
revoke all on function public.grant_purchase(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.revoke_payment(text) from public, anon, authenticated;
revoke all on function public.upsert_subscription(uuid, text, text, timestamptz, boolean) from public, anon, authenticated;
revoke all on function public.update_subscription_by_id(text, text, timestamptz, boolean) from public, anon, authenticated;
grant execute on function public.grant_purchase(uuid, text, text, text) to service_role;
grant execute on function public.revoke_payment(text) to service_role;
grant execute on function public.upsert_subscription(uuid, text, text, timestamptz, boolean) to service_role;
grant execute on function public.update_subscription_by_id(text, text, timestamptz, boolean) to service_role;

revoke all on function public.my_store() from public, anon;
revoke all on function public.award_run_bucks(bigint, int) from public, anon;
revoke all on function public.double_last_award() from public, anon;
revoke all on function public.spend_bucks(text) from public, anon;
revoke all on function public.open_daily_crate(boolean) from public, anon;
revoke all on function public.admin_grant_item(uuid, text) from public, anon;
grant execute on function public.my_store() to authenticated;
grant execute on function public.award_run_bucks(bigint, int) to authenticated;
grant execute on function public.double_last_award() to authenticated;
grant execute on function public.spend_bucks(text) to authenticated;
grant execute on function public.open_daily_crate(boolean) to authenticated;
grant execute on function public.admin_grant_item(uuid, text) to authenticated;
grant execute on function public.get_leaderboard(int) to anon, authenticated;
revoke all on function public.owned_skus(uuid) from public, anon, authenticated;
revoke all on function public.owns(uuid, text) from public, anon, authenticated;
revoke all on function public.founder_until(uuid) from public, anon, authenticated;
revoke all on function public.founder_active(uuid) from public, anon, authenticated;
-- the Stripe functions (service role) check ownership before starting a checkout
grant execute on function public.owned_skus(uuid) to service_role;
grant execute on function public.owns(uuid, text) to service_role;
grant execute on function public.founder_until(uuid) to service_role;
grant execute on function public.founder_active(uuid) to service_role;
