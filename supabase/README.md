# Accounts (Supabase)

Supabase keeps the players' emails, hashed passwords, usernames and finished games.

## Set up (once)

1. Make a free project at https://supabase.com. Save the database password it asks for somewhere
   safe; the game never needs it.
2. **SQL Editor -> New query**: paste all of `schema.sql` and press **Run**.
3. **Authentication -> URL Configuration**
   - Site URL: the live address, e.g. `https://your-site.vercel.app`
   - Redirect URLs: add `http://localhost:3000/account` and `https://your-site.vercel.app/account`
4. **Authentication -> Sign In / Providers -> Email**: keep **Confirm email** on, and set the minimum
   password length to 8.
5. Copy the **Project URL** and the **publishable** key (starts with `sb_publishable_`) into
   `.env.local`, and into Vercel's Environment Variables for the live site:

   ```
   NEXT_PUBLIC_SUPABASE_URL=
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
   ```

   The publishable key is meant to be seen by browsers; the rules in `schema.sql` protect the data.
   Never use the **secret** key here: it skips those rules.

Without these settings the account button is hidden and the game works as before.

## Before real players sign up: email

Supabase's built-in email only reaches members of your own Supabase team, at 2 messages an hour.
For everyone else's confirmation and reset emails, connect a mail service under
**Authentication -> Emails -> SMTP Settings**.

## Daily leaderboard

The website's server plays each daily again, works out the score and signs it, and the database only takes signed
scores. Both need the same key, which `schema.sql` makes for you:

1. Run the latest `schema.sql`.
2. In the SQL Editor, run `select secret from private.score_key;` and copy the answer.
3. In Vercel, add it as the environment variable `SCORE_SECRET`, for **Production** only, and redeploy.

Keep it private: whoever has it can sign any score for their own account. To change it, run
`update private.score_key set secret = encode(extensions.gen_random_bytes(32), 'hex');` and repeat steps 2 and 3.
Without the variable, everything else works and no scores are added.

## Your stats page

`/stats` on the live site shows who's playing now, plays, players and accounts, reported names and recent problems. Only
owners can open it; for anyone else it says there's nothing there. Make yourself one once, in the SQL Editor:

```sql
select private.make_owner('YourUsername');
```

"Playing now" comes from open tabs, which check in once a minute, so it can be a minute or two behind.

## Reported usernames

They're on `/stats`, with buttons to rename or keep each one. The SQL Editor works too:

Players can report a name as inappropriate. Nothing happens by itself, so that a few people can't gang up on someone:
have a look now and then, in the SQL Editor.

```sql
select * from private.reported_names;       -- the names waiting for a decision, most reported first
select private.rename_player('BadName');    -- gives them a plain name; they can pick another
select private.keep_name('FineName');       -- nothing wrong with it: takes it off the list
```

To block a word for good, add it to `lib/nameFilter.ts` and to the same list in `schema.sql`, and run the file again.

## How many play, and what breaks

Once the latest `schema.sql` has run, the live site counts finished games and players, and reports errors. In the
SQL Editor:

```sql
select * from private.usage;                                     -- players and games, day by day
select sum(players) as visits, sum(games) as games, sum(new_players) as players from private.usage;
select * from private.errors;                                    -- what broke, where, and how often
```

A "player" is a browser that finished a game that day, so one person on two devices counts twice. The counters are
open to the internet like everything a browser can call, so treat them as a good estimate, not proof.

## Good to know

- Players can delete their account from the account page (`delete_my_account()` in `schema.sql`). If someone
  asks by email instead: **Authentication -> Users**, find their email, **Delete user**. Their games go too.
- "Forgot your username?" emails the **Magic Link** template (Authentication -> Emails). It logs the player in, shows
  their username and lets them pick a free one (`change_username()` in `schema.sql`).
- New accounts are for players of 13 and over. The age is checked in the browser and never saved.
- `app/privacy/page.tsx` has to match what the game really does. Update it when that changes.
- One account per email, and one per username (capitals don't matter). The database enforces both.
- The browser sends the scores for personal stats, so a determined player could fake their own. The leaderboard
  doesn't use them: its scores are checked by the server.
- Games finished while logged out wait in the browser for a day, and join the first account that
  logs in there. That includes today's leaderboard score.
