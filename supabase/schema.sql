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
  anywhere constant text[] := array['fuck', 'fck', 'shit', 'cunt', 'bitch', 'biatch', 'bastard', 'asshole', 'arsehole', 'motherf', 'dickhead', 'douche', 'wanker', 'bollock', 'bullshit', 'twat', 'porn', 'sexy', 'penis', 'vagina', 'pussy', 'dildo', 'blowjob', 'handjob', 'rimjob', 'boner', 'erection', 'orgasm', 'masturb', 'jizz', 'whore', 'slut', 'hentai', 'milf', 'horny', 'nude', 'naked', 'titties', 'boobs', 'anus', 'clit', 'molest', 'pedo', 'paedo', 'rapist', 'incest', 'bestiality', 'fetish', 'nigg', 'nigr', 'niga', 'niqq', 'nlgg', 'reggin', 'faggot', 'fagot', 'retard', 'tranny', 'shemale', 'wetback', 'beaner', 'raghead', 'towelhead', 'gook', 'chingchong', 'kyke', 'hitler', 'nazi', 'siegheil', 'whitepower', 'whitepride', 'kkk', 'holocaust', 'gaschamber', 'skinhead', 'killyourself', 'killurself', 'suicide', 'selfharm', 'cutyourself', 'terrorist', 'jihad', 'schoolshoot', 'massshoot', 'genocide', 'murder', 'behead'];
  whole_word constant text[] := array['fuk', 'fukk', 'ass', 'arse', 'asses', 'dick', 'dicks', 'cock', 'cocks', 'cum', 'tit', 'tits', 'fag', 'fags', 'hoe', 'hoes', 'sex', 'anal', 'semen', 'rape', 'raped', 'raping', 'spic', 'spick', 'coon', 'coons', 'chink', 'kike', 'dyke', 'homo', 'jap', 'paki', 'negro', 'niger', 'nigers', 'nig', 'nigs', 'slave', 'kys', 'isis', 'kill', 'die', 'gun', 'guns', 'bomb', 'nsfw', 'wtf', 'stfu', 'gtfo', 'piss', 'crap', 'damn', 'hell', 'thot', 'incel'];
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
  foreach w in array anywhere loop
    if joined ~ regexp_replace(w, '(.)', '\1+', 'g') then return false; end if;
  end loop;
  foreach w in array whole_word loop
    if exists (select 1 from unnest(tokens) t where t ~ ('^' || regexp_replace(w, '(.)', '\1+', 'g') || '$')) then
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
-- The list of blocked words has grown: anyone whose name is no longer allowed gets a plain one, and can pick another.
update public.profiles set username = 'Player_' || (1000000 + abs(hashtext(id::text)::bigint) % 9000000)
  where not public.username_allowed(username);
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
-- For a round played before logging in: which one it was, so it can't be given to two accounts.
alter table public.daily_scores add column if not exists guest_round uuid unique;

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

-- Gives a player the round they played just before logging in. The server timed and checked it while
-- they were a guest, and signed it for this player. If they've already played that day, it's refused.
create or replace function public.claim_daily_score(puzzle integer, score integer, words integer, took_ms integer, round uuid, signature text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := (select auth.uid());
  expected text;
begin
  select encode(extensions.hmac(concat_ws('|', 'claim', me, claim_daily_score.puzzle, claim_daily_score.score, claim_daily_score.words, took_ms, round), k.secret, 'sha256'), 'hex')
    into expected from private.score_key k;
  if me is null or signature is distinct from expected then
    raise exception 'Not signed by the server';
  end if;
  insert into public.daily_scores (user_id, puzzle, started_at, score, words, finished_at, guest_round)
    values (me, claim_daily_score.puzzle, now() - make_interval(secs => took_ms / 1000.0), claim_daily_score.score, claim_daily_score.words, now(), claim_daily_score.round)
    on conflict do nothing;
  if not found then
    raise exception 'Already played, or already counted';
  end if;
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

-- ------------------------------------------- other players: friends, blocking, reports
-- Everything here goes through the functions below; the tables can't be read or written directly.
-- Strangers see a username, and daily scores only if that player joined the leaderboard. Friends
-- see each other's stats. Somebody you've blocked can't find you at all.

-- One row for each pair, whoever asked. accepted_at is empty until the other one says yes.
create table if not exists public.friendships (
  asked_by uuid not null references auth.users (id) on delete cascade,
  asked uuid not null references auth.users (id) on delete cascade,
  asked_at timestamptz not null default now(),
  accepted_at timestamptz,
  primary key (asked_by, asked),
  check (asked_by <> asked)
);
create unique index if not exists friendships_one_per_pair on public.friendships (least(asked_by, asked), greatest(asked_by, asked));
create index if not exists friendships_asked on public.friendships (asked);
alter table public.friendships enable row level security;

create table if not exists public.blocks (
  blocker uuid not null references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
create index if not exists blocks_blocked on public.blocks (blocked);
alter table public.blocks enable row level security;

-- Each player counts once for a name. Keeps the name as it was, since it may have changed by the time anyone looks.
create table if not exists private.name_reports (
  reporter uuid not null references auth.users (id) on delete cascade,
  reported uuid not null references auth.users (id) on delete cascade,
  username text not null,
  reported_at timestamptz not null default now(),
  -- Looked at, and the name is fine.
  kept boolean not null default false,
  primary key (reporter, reported, username)
);

-- Finds a player by username, unless they've blocked the one asking.
create or replace function private.find_player(name text) returns uuid
language sql stable security definer set search_path = '' as $$
  select p.id from public.profiles p
  where lower(p.username) = lower(name)
    and not exists (select 1 from public.blocks b where b.blocker = p.id and b.blocked = (select auth.uid()));
$$;

-- What the player asking is to another: 'self', 'friends', 'sent', 'received', 'blocked' or 'none'.
create or replace function private.standing(other uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when other = (select auth.uid()) then 'self'
    when exists (select 1 from public.blocks b where b.blocker = (select auth.uid()) and b.blocked = other) then 'blocked'
    else coalesce((
      select case when f.accepted_at is not null then 'friends' when f.asked_by = other then 'received' else 'sent' end
      from public.friendships f
      where (f.asked_by, f.asked) in ((other, (select auth.uid())), ((select auth.uid()), other))
    ), 'none')
  end;
$$;

-- What one player may see of another, or null if there's nobody to show. Without an account, only
-- players on the leaderboard can be looked at.
create or replace function public.player_profile(name text) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  them constant uuid := private.find_player(name);
  standing text;
  who public.profiles;
  close boolean;
begin
  select * into who from public.profiles p where p.id = them;
  if who.id is null or ((select auth.uid()) is null and not who.on_leaderboard) then return null; end if;
  standing := private.standing(them);
  close := standing in ('self', 'friends');
  return jsonb_build_object(
    'username', who.username,
    'joined', who.created_at,
    'standing', standing,
    -- Only scores the server checked
    'daily', case when close or who.on_leaderboard then (
      select jsonb_build_object('played', count(d.score), 'best', max(d.score), 'average', round(avg(d.score)),
        'today', max(d.score) filter (where d.puzzle = private.puzzle_at(now())))
      from public.daily_scores d where d.user_id = them) end,
    'modes', case when close then (
      select coalesce(jsonb_agg(jsonb_build_object('mode', m.mode, 'games', m.games, 'average', m.average, 'best', m.best, 'wins', m.wins)), '[]'::jsonb)
      from (
        select g.mode, count(*) as games, round(avg(g.score)) as average, max(g.score) as best, count(*) filter (where g.place = 1) as wins
        from public.game_results g where g.user_id = them group by g.mode
      ) m) end
  );
end;
$$;

-- Asks a player to be friends, or says yes if they already asked. Answers what you are to each
-- other now, 'missing' if there's no such player, or 'full' if too many are waiting for an answer.
create or replace function public.add_friend(name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := (select auth.uid());
  them constant uuid := private.find_player(name);
begin
  if me is null then raise exception 'Not logged in'; end if;
  if them is null then return 'missing'; end if;
  if them = me then return 'self'; end if;
  if private.standing(them) = 'blocked' then return 'blocked'; end if;
  update public.friendships f set accepted_at = now() where f.asked_by = them and f.asked = me and f.accepted_at is null;
  if private.standing(them) = 'none' then
    if (select count(*) from public.friendships f where f.asked_by = me and f.accepted_at is null) >= 50
      or (select count(*) from public.friendships f where me in (f.asked_by, f.asked)) >= 500 then
      return 'full';
    end if;
    insert into public.friendships (asked_by, asked) values (me, them) on conflict do nothing;
    -- They asked at the very same moment: then it's a yes from both.
    update public.friendships f set accepted_at = now() where f.asked_by = them and f.asked = me and f.accepted_at is null;
  end if;
  return private.standing(them);
end;
$$;

-- Ends a friendship, takes back a request or turns one down. The other player isn't told.
create or replace function public.remove_friend(name text) returns void
language sql security definer set search_path = '' as $$
  delete from public.friendships f using public.profiles p
  where lower(p.username) = lower(name) and (f.asked_by, f.asked) in ((p.id, (select auth.uid())), ((select auth.uid()), p.id));
$$;

-- Blocking ends any friendship, and hides you from them. They aren't told.
create or replace function public.block_player(name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := (select auth.uid());
  them uuid;
begin
  if me is null then raise exception 'Not logged in'; end if;
  select p.id into them from public.profiles p where lower(p.username) = lower(name);
  if them is null or them = me then return; end if;
  perform public.remove_friend(name);
  insert into public.blocks (blocker, blocked) values (me, them) on conflict do nothing;
end;
$$;

create or replace function public.unblock_player(name text) returns void
language sql security definer set search_path = '' as $$
  delete from public.blocks b using public.profiles p
  where lower(p.username) = lower(name) and b.blocker = (select auth.uid()) and b.blocked = p.id;
$$;

-- Everyone on a player's list, with their friends' checked score for today's daily.
create or replace function public.my_friends() returns table (username text, standing text, today integer)
language sql stable security definer set search_path = '' as $$
  select l.username, l.standing,
    case when l.standing = 'friends' then
      (select d.score from public.daily_scores d where d.user_id = l.id and d.puzzle = private.puzzle_at(now())) end
  from (
    select p.id, p.username, case when f.accepted_at is not null then 'friends' when f.asked = (select auth.uid()) then 'received' else 'sent' end as standing
    from public.friendships f join public.profiles p on p.id = case when f.asked_by = (select auth.uid()) then f.asked else f.asked_by end
    where (select auth.uid()) in (f.asked_by, f.asked)
    union all
    select p.id, p.username, 'blocked' from public.blocks b join public.profiles p on p.id = b.blocked
    where b.blocker = (select auth.uid())
  ) l
  order by 3 desc nulls last, lower(l.username);
$$;

-- How many requests are waiting, for the number on the account button.
create or replace function public.friend_requests() returns integer
language sql stable security definer set search_path = '' as $$
  select count(*)::integer from public.friendships f where f.asked = (select auth.uid()) and f.accepted_at is null;
$$;

-- Reports a player's username. At most 20 a day each, so nobody can flood the list.
create or replace function public.report_name(name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  me constant uuid := (select auth.uid());
begin
  if me is null then raise exception 'Not logged in'; end if;
  if (select count(*) from private.name_reports r where r.reporter = me and r.reported_at > now() - interval '1 day') >= 20 then return; end if;
  insert into private.name_reports (reporter, reported, username)
    select me, p.id, p.username from public.profiles p where lower(p.username) = lower(name) and p.id <> me
    on conflict do nothing;
end;
$$;

-- For the people running the game, in the SQL Editor:
--   select * from private.reported_names;            the names waiting for a decision
--   select private.rename_player('BadName');         gives them a plain name; they can pick another
--   select private.keep_name('FineName');            nothing wrong with it: off the list
create or replace view private.reported_names as
  select r.username, count(*) as reports, max(r.reported_at) as last_report
  from private.name_reports r join public.profiles p on p.id = r.reported and p.username = r.username
  where not r.kept group by r.username order by count(*) desc, max(r.reported_at) desc;

create or replace function private.rename_player(name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  them uuid;
  plain text;
begin
  select p.id into them from public.profiles p where lower(p.username) = lower(name);
  if them is null then return 'There is no player called ' || name; end if;
  loop
    plain := 'Player_' || (1000000 + floor(random() * 9000000))::integer;
    exit when public.username_allowed(plain) and not exists (select 1 from public.profiles p where lower(p.username) = lower(plain));
  end loop;
  update public.profiles set username = plain where id = them;
  update auth.users set raw_user_meta_data = coalesce(raw_user_meta_data, '{}'::jsonb) || jsonb_build_object('username', plain) where id = them;
  return name || ' is now ' || plain;
end;
$$;

create or replace function private.keep_name(name text) returns void
language sql security definer set search_path = '' as $$
  update private.name_reports r set kept = true where lower(r.username) = lower(name);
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

-- Who has the game open right now. Each open tab has a random number, says once a minute that it's
-- still there, and is forgotten a few minutes after it stops.
create table if not exists private.here_now (
  visit uuid primary key,
  doing text not null,
  seen_at timestamptz not null default now()
);
create index if not exists here_now_seen on private.here_now (seen_at);

create or replace function public.still_here(visit uuid, doing text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if still_here.visit is null or still_here.doing is null or still_here.doing not in ('daily', 'infinite', 'round_table', 'looking') then return; end if;
  delete from private.here_now h where h.seen_at < now() - interval '5 minutes';
  -- Full: nobody can fill the database with made-up visits.
  if (select count(*) from private.here_now) >= 20000 then return; end if;
  insert into private.here_now as h (visit, doing) values (still_here.visit, still_here.doing)
    on conflict on constraint here_now_pkey do update set doing = excluded.doing, seen_at = now();
end;
$$;

-- --------------------------------------------------------------- the owner's page
-- Who may open /stats. Make yourself an owner once, in the SQL Editor:
--   select private.make_owner('YourUsername');
create table if not exists private.owners (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create or replace function private.make_owner(name text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  them uuid;
begin
  select p.id into them from public.profiles p where lower(p.username) = lower(name);
  if them is null then return 'There is no player called ' || name; end if;
  insert into private.owners (user_id) values (them) on conflict do nothing;
  return name || ' can now open /stats';
end;
$$;

create or replace function private.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.owners o where o.user_id = (select auth.uid()));
$$;

-- Everything on the owner's page, or null for anyone else. Days are UTC.
create or replace function public.owner_stats() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_owner() then return null; end if;
  return jsonb_build_object(
    -- A tab that missed one signal still counts.
    'now', (select jsonb_build_object(
        'daily', count(*) filter (where h.doing = 'daily'),
        'infinite', count(*) filter (where h.doing = 'infinite'),
        'round_table', count(*) filter (where h.doing = 'round_table'),
        'looking', count(*) filter (where h.doing = 'looking'))
      from private.here_now h where h.seen_at > now() - interval '130 seconds'),
    'totals', (select jsonb_build_object('games', coalesce(sum(u.games), 0), 'players', coalesce(sum(u.new_players), 0),
        'daily', coalesce(sum(u.daily), 0), 'infinite', coalesce(sum(u.infinite), 0), 'round_table', coalesce(sum(u.round_table), 0),
        'since', min(u.day))
      from private.usage u),
    'accounts', (select count(*) from public.profiles),
    'new_accounts', (select count(*) from public.profiles p where (p.created_at at time zone 'utc')::date = (now() at time zone 'utc')::date),
    'days', (select jsonb_agg(jsonb_build_object('day', d.day::date, 'games', coalesce(u.games, 0), 'players', coalesce(u.players, 0), 'new_players', coalesce(u.new_players, 0)) order by d.day desc)
      from generate_series((now() at time zone 'utc')::date - 29, (now() at time zone 'utc')::date, interval '1 day') as d(day)
      left join private.usage u on u.day = d.day::date),
    'reports', (select coalesce(jsonb_agg(jsonb_build_object('username', r.username, 'reports', r.reports)), '[]'::jsonb) from private.reported_names r),
    'problems', (select coalesce(jsonb_agg(jsonb_build_object('message', e.message, 'place', e.place, 'total', e.total, 'last_seen', e.last_seen) order by e.last_seen desc), '[]'::jsonb)
      from (select * from private.errors e where e.last_seen > now() - interval '7 days' order by e.last_seen desc limit 10) e)
  );
end;
$$;

-- The owner's decision about a reported name.
create or replace function public.decide_name(name text, keep boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_owner() then raise exception 'Only for the owner'; end if;
  if keep then perform private.keep_name(name); else perform private.rename_player(name); end if;
end;
$$;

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
revoke all on public.profiles, public.game_results, public.daily_scores, public.friendships, public.blocks from anon, authenticated;
revoke all on private.score_key from public, anon, authenticated;
grant select on public.profiles to authenticated;
grant select on public.game_results to authenticated;
grant insert (mode, game_key, score, category, place, words) on public.game_results to authenticated;

revoke execute on function public.handle_new_user(), public.username_allowed(text), public.username_reserved(text) from public, anon, authenticated;
revoke execute on function public.username_available(text), public.my_stats(), public.delete_my_account(), public.change_username(text) from public, anon, authenticated;
grant execute on function public.username_available(text) to anon, authenticated;
grant execute on function public.my_stats(), public.delete_my_account(), public.change_username(text) to authenticated;

revoke execute on function private.puzzle_at(timestamptz), public.start_daily(integer), public.daily_leaderboard(integer), public.show_on_leaderboard(boolean),
  public.save_daily_score(integer, integer, integer, integer, text), public.claim_daily_score(integer, integer, integer, integer, uuid, text) from public, anon, authenticated;
grant execute on function public.daily_leaderboard(integer) to anon, authenticated;
grant execute on function public.start_daily(integer), public.show_on_leaderboard(boolean), public.save_daily_score(integer, integer, integer, integer, text),
  public.claim_daily_score(integer, integer, integer, integer, uuid, text) to authenticated;

revoke all on private.daily_totals, private.error_reports, private.usage, private.errors from public, anon, authenticated;
revoke execute on function public.count_event(text), public.report_error(text, text, text) from public, anon, authenticated;
grant execute on function public.count_event(text), public.report_error(text, text, text) to anon, authenticated;

revoke all on private.name_reports, private.reported_names from public, anon, authenticated;
revoke execute on function private.find_player(text), private.standing(uuid), private.rename_player(text), private.keep_name(text),
  public.player_profile(text), public.add_friend(text), public.remove_friend(text), public.block_player(text), public.unblock_player(text),
  public.my_friends(), public.friend_requests(), public.report_name(text) from public, anon, authenticated;
grant execute on function public.player_profile(text) to anon, authenticated;
grant execute on function public.add_friend(text), public.remove_friend(text), public.block_player(text), public.unblock_player(text),
  public.my_friends(), public.friend_requests(), public.report_name(text) to authenticated;

revoke all on private.here_now, private.owners from public, anon, authenticated;
revoke execute on function private.make_owner(text), private.is_owner(), public.still_here(uuid, text), public.owner_stats(), public.decide_name(text, boolean)
  from public, anon, authenticated;
grant execute on function public.still_here(uuid, text) to anon, authenticated;
grant execute on function public.owner_stats(), public.decide_name(text, boolean) to authenticated;
