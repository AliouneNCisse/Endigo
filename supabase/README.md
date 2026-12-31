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

## Good to know

- Players can delete their account from the account page (`delete_my_account()` in `schema.sql`). If someone
  asks by email instead: **Authentication -> Users**, find their email, **Delete user**. Their games go too.
- "Forgot your username?" emails the **Magic Link** template (Authentication -> Emails). It logs the player in, shows
  their username and lets them pick a free one (`change_username()` in `schema.sql`).
- New accounts are for players of 13 and over. The age is checked in the browser and never saved.
- `app/privacy/page.tsx` has to match what the game really does. Update it when that changes.
- One account per email, and one per username (capitals don't matter). The database enforces both.
- The browser sends the scores, so a determined player could fake their own stats. That's fine for
  personal stats, but a public leaderboard would need the server to check each game first.
- Games finished while logged out wait in the browser for a day, and join the first account that
  logs in there.
