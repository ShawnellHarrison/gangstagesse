/*
# Accounts, Saved Progress, Leaderboard, Admin and Live Game Settings

1. Summary
   Adds the player account system for Gangta Geese: one profile per signed-up player,
   saved progress sync, per-run score records, a public leaderboard, admin moderation
   helpers, and a single-row live game settings table the admin panel can tune.

2. New Tables
   - `profiles`: one row per player. Columns: `id` (matches the auth user), `display_name`
     (2-20 chars, default "Goose" + short id), `high_score` (best run, >= 0), `lifetime`
     (total points ever, >= 0), `music` (sound preference), `is_admin`, `banned`,
     `created_at`, `updated_at`.
   - `scores`: one row per finished run. Columns: `id`, `user_id` (player), `score` (>= 0,
     plausibility-capped at ~400k per round reached), `round` (1-999), `hidden`,
     `created_at`. Indexed for leaderboard reads.
   - `game_settings`: a single row (id = 1) holding a JSON blob (`data`) of live game
     tuning values plus `updated_at` and `updated_by`.

3. New Functions
   - `is_admin()`: true when the signed-in user's profile is flagged admin
     (SECURITY DEFINER so policies can use it without recursion).
   - `handle_new_user()` + trigger on `auth.users`: automatically creates a profile for
     every new sign-up.
   - `protect_profile_fields()` + trigger on `profiles`: players can edit their own name
     and progress but can never make themselves admin or unban themselves. Edits made
     from the SQL editor (no signed-in user) are allowed so the first admin can be appointed.
   - `sync_progress(p_high, p_life, p_music)`: merges this device's progress with the cloud
     copy, never lowering a high score or lifetime total.
   - `scores_rate_limit()` + trigger on `scores`: at most one score per player per 10 seconds.
   - `get_leaderboard(p_limit)`: public leaderboard — each player's best visible score with
     rank, name, score, round, "is me" flag and date. Exposes no user ids or emails.
   - `admin_list_players()`: admin-only player list with emails and sign-in dates.

4. Security
   - RLS enabled on `profiles`, `scores` and `game_settings`.
   - `profiles`: players read/insert/update only their own row; admins read/update/delete all.
   - `scores`: players insert their own (only when not banned) and read their own;
     admins read/update/delete all.
   - `game_settings`: everyone (including guests) can read; only admins can update.
   - Execute grants: `sync_progress` and `admin_list_players` for authenticated only;
     `get_leaderboard` and `is_admin` for everyone (guests use the leaderboard).

5. Notes
   - Safe to re-run: everything uses IF NOT EXISTS / DROP POLICY IF EXISTS / CREATE OR REPLACE.
   - To appoint the first admin after signing in once, run in the SQL editor:
     `update public.profiles set is_admin = true where id = (select id from auth.users where email = 'YOUR_EMAIL_HERE');`
*/

create table if not exists public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default 'Goose' check (char_length(display_name) between 2 and 20),
  high_score   bigint not null default 0 check (high_score >= 0),
  lifetime     bigint not null default 0 check (lifetime >= 0),
  music        boolean not null default true,
  is_admin     boolean not null default false,
  banned       boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

alter table public.profiles enable row level security;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select p.is_admin from public.profiles p where p.id = auth.uid()), false);
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, 'Goose' || substr(replace(new.id::text, '-', ''), 1, 5))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.protect_profile_fields()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    new.is_admin := old.is_admin;
    new.banned   := old.banned;
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists profiles_protect on public.profiles;
create trigger profiles_protect
  before update on public.profiles
  for each row execute function public.protect_profile_fields();

drop policy if exists "profiles: read own or admin" on public.profiles;
create policy "profiles: read own or admin" on public.profiles
  for select using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles: insert own" on public.profiles;
create policy "profiles: insert own" on public.profiles
  for insert with check (id = auth.uid() and is_admin = false and banned = false);

drop policy if exists "profiles: update own or admin" on public.profiles;
create policy "profiles: update own or admin" on public.profiles
  for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists "profiles: admin delete" on public.profiles;
create policy "profiles: admin delete" on public.profiles
  for delete using (public.is_admin());

create or replace function public.sync_progress(p_high bigint, p_life bigint, p_music boolean)
returns public.profiles
language plpgsql security definer set search_path = public
as $$
declare
  row public.profiles;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  insert into public.profiles (id) values (auth.uid()) on conflict (id) do nothing;
  update public.profiles
     set high_score = greatest(high_score, least(coalesce(p_high, 0), 50000000)),
         lifetime   = greatest(lifetime,   least(coalesce(p_life, 0), 2000000000)),
         music      = coalesce(p_music, music)
   where id = auth.uid()
  returning * into row;
  return row;
end;
$$;

create table if not exists public.scores (
  id         bigint generated always as identity primary key,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  score      bigint not null check (score >= 0),
  round      int not null check (round between 1 and 999),
  hidden     boolean not null default false,
  created_at timestamptz not null default now(),
  constraint scores_plausible check (score <= round::bigint * 400000 + 50000)
);

create index if not exists scores_board_idx on public.scores (score desc) where not hidden;
create index if not exists scores_user_idx on public.scores (user_id, created_at desc);

alter table public.scores enable row level security;

create or replace function public.scores_rate_limit()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  if exists (
    select 1 from public.scores s
     where s.user_id = new.user_id and s.created_at > now() - interval '10 seconds'
  ) then
    raise exception 'Too many scores, slow down';
  end if;
  return new;
end;
$$;

drop trigger if exists scores_rate_limit on public.scores;
create trigger scores_rate_limit
  before insert on public.scores
  for each row execute function public.scores_rate_limit();

drop policy if exists "scores: insert own when not banned" on public.scores;
create policy "scores: insert own when not banned" on public.scores
  for insert with check (
    user_id = auth.uid()
    and hidden = false
    and not exists (select 1 from public.profiles p where p.id = auth.uid() and p.banned)
  );

drop policy if exists "scores: read own or admin" on public.scores;
create policy "scores: read own or admin" on public.scores
  for select using (user_id = auth.uid() or public.is_admin());

drop policy if exists "scores: admin update" on public.scores;
create policy "scores: admin update" on public.scores
  for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists "scores: admin delete" on public.scores;
create policy "scores: admin delete" on public.scores
  for delete using (public.is_admin());

create or replace function public.get_leaderboard(p_limit int default 25)
returns table (rank bigint, display_name text, score bigint, round int, is_me boolean, created_at timestamptz)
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
         p.display_name, b.score, b.round, coalesce(b.user_id = auth.uid(), false) as is_me, b.created_at
    from best b
    join public.profiles p on p.id = b.user_id
   order by b.score desc, b.created_at asc
   limit least(greatest(coalesce(p_limit, 25), 1), 100);
$$;

create table if not exists public.game_settings (
  id         int primary key default 1 check (id = 1),
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users (id) on delete set null
);

insert into public.game_settings (id, data) values (1, '{}'::jsonb) on conflict (id) do nothing;

alter table public.game_settings enable row level security;

drop policy if exists "settings: anyone can read" on public.game_settings;
create policy "settings: anyone can read" on public.game_settings
  for select using (true);

drop policy if exists "settings: admin update" on public.game_settings;
create policy "settings: admin update" on public.game_settings
  for update using (public.is_admin()) with check (public.is_admin());

create or replace function public.admin_list_players()
returns table (id uuid, email text, display_name text, high_score bigint, lifetime bigint,
               is_admin boolean, banned boolean, created_at timestamptz, last_sign_in_at timestamptz)
language plpgsql stable security definer set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'admins only';
  end if;
  return query
    select p.id, u.email::text, p.display_name, p.high_score, p.lifetime,
           p.is_admin, p.banned, p.created_at, u.last_sign_in_at
      from public.profiles p
      join auth.users u on u.id = p.id
     order by p.high_score desc;
end;
$$;

revoke all on function public.sync_progress(bigint, bigint, boolean) from public, anon;
grant execute on function public.sync_progress(bigint, bigint, boolean) to authenticated;
grant execute on function public.get_leaderboard(int) to anon, authenticated;
revoke all on function public.admin_list_players() from public, anon;
grant execute on function public.admin_list_players() to authenticated;
grant execute on function public.is_admin() to anon, authenticated;

grant select on table public.profiles to authenticated;
grant update (display_name, high_score, lifetime, music) on table public.profiles to authenticated;
grant insert (id, display_name) on table public.profiles to authenticated;
grant select, insert on table public.scores to authenticated;
grant select on table public.game_settings to anon, authenticated;
