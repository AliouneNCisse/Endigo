-- Endigo accounts: usernames, saved games and stats.
-- Run the whole file once in Supabase: SQL Editor -> New query -> paste -> Run. Safe to run again.
--
-- Supabase itself keeps emails and (hashed) passwords. Every table here has row level security,
-- so a player can only ever read and add their own rows, whatever the browser sends.

-- ---------------------------------------------------------------- usernames
-- No inappropriate usernames, even if someone skips the website. Same words and tricks as
-- lib/nameFilter.ts (look-alike numbers, stretched letters, words hidden with _ or capitals).
create or replace function public.username_allowed(name text) returns boolean
language plpgsql immutable set search_path = '' as $$
declare
  anywhere constant text[] := array['fuck', 'fck', 'shit', 'cunt', 'bitch', 'biatch', 'bastard', 'asshole', 'arsehole', 'motherf', 'dickhead', 'douche', 'wanker', 'bollock', 'bullshit', 'twat', 'porn', 'sexy', 'penis', 'vagina', 'pussy', 'dildo', 'blowjob', 'handjob', 'rimjob', 'boner', 'erection', 'orgasm', 'masturb', 'jizz', 'whore', 'slut', 'hentai', 'milf', 'horny', 'nude', 'naked', 'titties', 'boobs', 'anus', 'clit', 'molest', 'pedo', 'paedo', 'rapist', 'incest', 'bestiality', 'fetish', 'nigg', 'nigr', 'faggot', 'fagot', 'retard', 'tranny', 'shemale', 'wetback', 'beaner', 'raghead', 'towelhead', 'gook', 'chingchong', 'kyke', 'hitler', 'nazi', 'siegheil', 'whitepower', 'whitepride', 'kkk', 'holocaust', 'gaschamber', 'skinhead', 'killyourself', 'killurself', 'suicide', 'selfharm', 'cutyourself', 'terrorist', 'jihad', 'schoolshoot', 'massshoot', 'genocide', 'murder', 'behead'];
  whole_word constant text[] := array['fuk', 'fukk', 'ass', 'arse', 'asses', 'dick', 'dicks', 'cock', 'cocks', 'cum', 'tit', 'tits', 'fag', 'fags', 'hoe', 'hoes', 'sex', 'anal', 'semen', 'rape', 'raped', 'raping', 'spic', 'spick', 'coon', 'coons', 'chink', 'kike', 'dyke', 'homo', 'jap', 'paki', 'negro', 'slave', 'kys', 'isis', 'kill', 'die', 'gun', 'guns', 'bomb', 'nsfw', 'wtf', 'stfu', 'gtfo', 'piss', 'crap', 'damn', 'hell', 'thot', 'incel'];
  allowed constant text[] := array['scunthorpe', 'penistone', 'shiitake', 'matsushita', 'therapist', 'retardant', 'snigger', 'anusha', 'anushka', 'manus', 'janus', 'uranus', 'nazir', 'nazim'];
  codes constant text[] := array['88', '1488'];
  spaced text := lower(regexp_replace(name, '([a-z])([A-Z])', '\1 \2', 'g'));
  tokens text[];
  joined text;
  w text;
begin
  if name !~ '^[A-Za-z0-9_]{3,16}$' or name ~* '^bot_*[0-9]*$' then return false; end if;
  if regexp_split_to_array(spaced, '[ _]+') && codes then return false; end if;
  spaced := translate(spaced, '0134578962', 'oieastbggz');
  tokens := regexp_split_to_array(spaced, '[^a-z]+');
  joined := regexp_replace(spaced, '[^a-z]+', '', 'g');
  tokens := tokens || joined;
  foreach w in array allowed loop
    joined := replace(joined, w, '_');
  end loop;
  foreach w in array anywhere loop
    if joined ~ regexp_replace(w, '(.)', '\1+', 'g') then return false; end if;
  end loop;
  foreach w in array whole_word loop
    if exists (select 1 from unnest(tokens) t where t <> all (allowed) and t ~ ('^' || regexp_replace(w, '(.)', '\1+', 'g') || '$')) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null,
  created_at timestamptz not null default now()
);
alter table public.profiles drop constraint if exists profiles_username_check;
alter table public.profiles add constraint profiles_username_check check (public.username_allowed(username));
-- Unique whatever the capitals: "Wendy" and "wendy" are the same name.
create unique index if not exists profiles_username_unique on public.profiles (lower(username));

alter table public.profiles enable row level security;
drop policy if exists "Players can see their own profile" on public.profiles;
create policy "Players can see their own profile" on public.profiles
  for select to authenticated using ((select auth.uid()) = id);

-- Names a player could use to pose as the people running the game (also in lib/accountRules.ts).
-- Checked when signing up, so an account that already has one keeps it.
create or replace function public.username_reserved(name text) returns boolean
language sql immutable set search_path = '' as $$
  select regexp_replace(lower(name), '[^a-z]', '', 'g')
    ~ '^(admin|administrator|moderator|mod|staff|support|help|official|owner|system|security|endigo)(team|support|official|admin|staff|mod)?$';
$$;

-- Signing up makes the profile in the same step, so an account can't exist without a username,
-- and two people signing up with the same name at once can't both get it.
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.username_reserved(coalesce(new.raw_user_meta_data ->> 'username', '')) then
    raise exception 'That username is reserved';
  end if;
  insert into public.profiles (id, username) values (new.id, coalesce(new.raw_user_meta_data ->> 'username', ''));
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Lets the sign-up form say "taken" straight away. Answers only yes or no.
create or replace function public.username_available(name text) returns boolean
language sql stable security definer set search_path = '' as $$
  select public.username_allowed(name)
    and not public.username_reserved(name)
    -- Your own name counts as free, so you can change its capitals.
    and not exists (
      select 1 from public.profiles p
      where lower(p.username) = lower(name) and p.id is distinct from (select auth.uid())
    );
$$;

-- A logged-in player gives themselves a new username. The rules above still apply: the unique
-- index refuses a name someone has, even if two players ask for it at the same moment.
create or replace function public.change_username(new_name text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not logged in';
  end if;
  if new_name is null or public.username_reserved(new_name) then
    raise exception 'That username is reserved' using errcode = 'check_violation';
  end if;
  update public.profiles set username = new_name where id = (select auth.uid());
  update auth.users
    set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('username', new_name)
    where id = (select auth.uid());
end;
$$;

-- ------------------------------------------------------------- finished games
create table if not exists public.game_results (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  mode text not null,
  -- Which game it was ("daily-23"), so the same game never counts twice.
  game_key text not null check (length(game_key) between 1 and 200),
  score integer not null check (score between -500 and 50000),
  category text check (length(category) <= 60),
  -- Final place in Round Table (1 = won).
  place smallint check (place between 1 and 4),
  -- [{"word": "TIGER", "points": 112, "tier": "uncommon"}, ...]
  words jsonb not null default '[]' check (jsonb_typeof(words) = 'array' and jsonb_array_length(words) <= 200 and length(words::text) <= 20000),
  played_at timestamptz not null default now(),
  unique (user_id, mode, game_key)
);

-- The game modes that keep stats. Add new ones here and run this file again.
alter table public.game_results drop constraint if exists game_results_mode_check;
alter table public.game_results add constraint game_results_mode_check check (mode in ('daily', 'infinite', 'round_table'));

alter table public.game_results enable row level security;
drop policy if exists "Players can see their own games" on public.game_results;
create policy "Players can see their own games" on public.game_results
  for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists "Players can add their own games" on public.game_results;
create policy "Players can add their own games" on public.game_results
  for insert to authenticated with check ((select auth.uid()) = user_id);
-- No update or delete rules, so finished games can't be changed.

-- ------------------------------------------------------------------- stats
-- One row per mode the player has played. Runs as the player, so it only sees their own games.
create or replace function public.my_stats()
returns table (mode text, games bigint, average numeric, wins bigint, best_run jsonb, best_words jsonb)
language sql stable security invoker set search_path = '' as $$
  select
    g.mode,
    count(*),
    round(avg(g.score)),
    count(*) filter (where g.place = 1),
    (
      select jsonb_build_object('score', b.score, 'category', b.category, 'words', jsonb_array_length(b.words), 'played_at', b.played_at)
      from public.game_results b
      where b.mode = g.mode and b.user_id = (select auth.uid())
      order by b.score desc, b.played_at
      limit 1
    ),
    coalesce((
      select jsonb_agg(t.w order by (t.w ->> 'points')::int desc, t.w ->> 'word')
      from (
        select x.w
        from (
          -- each word once, at its best score
          select distinct on (e ->> 'word') e as w
          from public.game_results r cross join lateral jsonb_array_elements(r.words) e
          where r.mode = g.mode and r.user_id = (select auth.uid()) and e ->> 'points' ~ '^[0-9]{1,6}$'
          order by e ->> 'word', (e ->> 'points')::int desc
        ) x
        order by (x.w ->> 'points')::int desc, x.w ->> 'word'
        limit 5
      ) t
    ), '[]'::jsonb)
  from public.game_results g
  where g.user_id = (select auth.uid())
  group by g.mode;
$$;

-- -------------------------------------------------------- daily leaderboard
-- Scores here are never the browser's word. The website's server plays the round again, works out
-- the score and signs it; save_daily_score() only takes a score with that signature. So nobody
-- needs this project's secret key, and a player calling these functions directly gets nowhere.

-- Not reachable from the browser: Supabase only publishes the "public" schema.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;
create extension if not exists pgcrypto with schema extensions;

-- The key that signs scores, made here once. Copy it into Vercel as SCORE_SECRET (see README.md).
create table if not exists private.score_key (
  only_one boolean primary key default true check (only_one),
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex')
);
insert into private.score_key default values on conflict do nothing;

-- Nobody's username is shown to others until they ask for it.
alter table public.profiles add column if not exists on_leaderboard boolean not null default false;

create table if not exists public.daily_scores (
  user_id uuid not null references auth.users (id) on delete cascade,
  puzzle integer not null,
  started_at timestamptz not null default now(),
  -- Empty until the round is over and checked.
  score integer,
  words smallint,
  finished_at timestamptz,
  primary key (user_id, puzzle)
);
create index if not exists daily_scores_by_puzzle on public.daily_scores (puzzle, score desc) where score is not null;
-- No rules, so nobody can read or write it directly: only through the functions below.
alter table public.daily_scores enable row level security;

-- Which puzzle is live, as in lib/daily.ts: #1 came out on November 30, 2026 at 22:00 UTC.
create or replace function private.puzzle_at(moment timestamptz) returns integer
language sql immutable set search_path = '' as $$
  select greatest(1, floor(extract(epoch from moment - timestamptz '2026-11-30 22:00:00+00') / 86400)::integer + 1);
$$;

-- The player pressed Play. Only the first time counts, so starting again gives no second try.
create or replace function public.start_daily(puzzle integer) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not logged in';
  end if;
  -- A minute early is fine: players' clocks can be a little fast.
  if start_daily.puzzle is null or start_daily.puzzle not in (private.puzzle_at(now()), private.puzzle_at(now() + interval '1 minute')) then
    raise exception 'That puzzle is not live';
  end if;
  insert into public.daily_scores (user_id, puzzle) values ((select auth.uid()), start_daily.puzzle) on conflict do nothing;
end;
$$;

-- Saves a score the server has checked. The time between start_daily() and now has to fit how
-- long the round took, so a round can't be worked out slowly and sent in afterwards.
create or replace function public.save_daily_score(puzzle integer, score integer, words integer, took_ms integer, signature text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := (select auth.uid());
  expected text;
  began timestamptz;
begin
  select encode(extensions.hmac(concat_ws('|', me, save_daily_score.puzzle, save_daily_score.score, save_daily_score.words, took_ms), k.secret, 'sha256'), 'hex')
    into expected from private.score_key k;
  if me is null or signature is distinct from expected then
    raise exception 'Not signed by the server';
  end if;
  select d.started_at into began from public.daily_scores d
    where d.user_id = me and d.puzzle = save_daily_score.puzzle and d.score is null for update;
  if began is null then
    raise exception 'That round was not started, or already counted';
  end if;
  if now() - began not between make_interval(secs => took_ms / 1000.0 - 5) and make_interval(secs => took_ms / 1000.0 + 90) then
    raise exception 'The time does not fit';
  end if;
  update public.daily_scores d
    set score = save_daily_score.score, words = save_daily_score.words, finished_at = now()
    where d.user_id = me and d.puzzle = save_daily_score.puzzle;
end;
$$;

-- The day's best 50 among players who chose to be shown, and the player asking if they did too.
create or replace function public.daily_leaderboard(puzzle integer)
returns table (place bigint, username text, score integer, words smallint, you boolean)
language sql stable security definer set search_path = '' as $$
  select r.place, r.username, r.score, r.words, r.you
  from (
    select
      -- The same score shares a place.
      rank() over (order by d.score desc) as place,
      p.username, d.score, d.words,
      d.user_id is not distinct from (select auth.uid()) as you,
      row_number() over (order by d.score desc, d.finished_at) as nth
    from public.daily_scores d join public.profiles p on p.id = d.user_id
    where d.puzzle = daily_leaderboard.puzzle and d.score is not null and p.on_leaderboard
  ) r
  where r.nth <= 50 or r.you
  order by r.nth;
$$;

-- A player joins the leaderboard, or leaves it again.
create or replace function public.show_on_leaderboard(show boolean) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set on_leaderboard = coalesce(show, false) where id = (select auth.uid());
$$;

-- --------------------------------------------------- how many play, what breaks
-- Totals only, so there's nothing here about any one player. Look at them in the SQL Editor:
--   select * from private.usage;    select * from private.errors;
create table if not exists private.daily_totals (
  day date not null default (now() at time zone 'utc')::date,
  event text not null,
  total bigint not null default 1,
  primary key (day, event)
);

create or replace function public.count_event(event text) returns void
language sql security definer set search_path = '' as $$
  insert into private.daily_totals as t (event)
    select count_event.event
    where count_event.event in ('player', 'new_player', 'daily_finished', 'infinite_finished', 'round_table_finished')
  on conflict (day, event) do update set total = t.total + 1;
$$;

create or replace view private.usage as
  select day,
    coalesce(sum(total) filter (where event = 'player'), 0) as players,
    coalesce(sum(total) filter (where event = 'new_player'), 0) as new_players,
    coalesce(sum(total) filter (where event like '%\_finished'), 0) as games,
    coalesce(sum(total) filter (where event = 'daily_finished'), 0) as daily,
    coalesce(sum(total) filter (where event = 'infinite_finished'), 0) as infinite,
    coalesce(sum(total) filter (where event = 'round_table_finished'), 0) as round_table
  from private.daily_totals group by day order by day desc;

-- The same problem is one row, however many times it happens.
create table if not exists private.error_reports (
  message text not null,
  place text not null,
  version text not null,
  total bigint not null default 1,
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (message, place, version)
);

create or replace function public.report_error(message text, place text, version text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  -- Full: known problems still count, but nobody can fill the database with made-up ones.
  if (select count(*) from private.error_reports) >= 1000 then
    update private.error_reports r set total = r.total + 1, last_seen = now()
      where r.message = left(report_error.message, 300) and r.place = left(report_error.place, 300) and r.version = left(report_error.version, 20);
    return;
  end if;
  insert into private.error_reports as r (message, place, version)
    values (left(coalesce(report_error.message, ''), 300), left(coalesce(report_error.place, ''), 300), left(coalesce(report_error.version, ''), 20))
  on conflict on constraint error_reports_pkey do update set total = r.total + 1, last_seen = now();
end;
$$;

create or replace view private.errors as
  select total, last_seen, message, place, version, first_seen from private.error_reports order by last_seen desc;

-- ---------------------------------------------------------- deleting an account
-- A player can delete their own account and nobody else's: it takes no name or id, only whoever
-- is logged in. Their profile and saved games go with it (on delete cascade).
create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is null then
    raise exception 'Not logged in';
  end if;
  delete from auth.users where id = (select auth.uid());
end;
$$;

-- ------------------------------------------------------------- who may do what
revoke all on public.profiles, public.game_results, public.daily_scores from anon, authenticated;
revoke all on private.score_key from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant select on public.game_results to authenticated;
grant insert (mode, game_key, score, category, place, words) on public.game_results to authenticated;

revoke execute on function public.handle_new_user(), public.username_allowed(text), public.username_reserved(text) from public, anon, authenticated;
revoke execute on function public.username_available(text), public.my_stats(), public.delete_my_account(), public.change_username(text) from public, anon, authenticated;
grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.my_stats(), public.delete_my_account(), public.change_username(text) to authenticated;

revoke execute on function private.puzzle_at(timestamptz), public.start_daily(integer), public.daily_leaderboard(integer), public.show_on_leaderboard(boolean),
  public.save_daily_score(integer, integer, integer, integer, text) from public, anon, authenticated;
grant execute on function public.daily_leaderboard(integer) to anon, authenticated;
grant execute on function public.start_daily(integer), public.show_on_leaderboard(boolean), public.save_daily_score(integer, integer, integer, integer, text) to authenticated;

revoke all on private.daily_totals, private.error_reports, private.usage, private.errors from public, anon, authenticated;
revoke execute on function public.count_event(text), public.report_error(text, text, text) from public, anon, authenticated;
grant execute on function public.count_event(text), public.report_error(text, text, text) to anon, authenticated;
