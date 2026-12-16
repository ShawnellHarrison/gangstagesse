# Gangta Geese: accounts, leaderboard and admin setup

The game works without any of this: players can always play as guests. These steps turn on
login (magic link or password), saved progress across devices, the online leaderboard, and the
admin panel where you control players, scores and live game settings.

You need a Supabase project. Everything below happens in the Supabase dashboard
(https://supabase.com/dashboard) unless it says otherwise.

## 1. Create the database tables

1. Open your project, then **SQL Editor** > **New query**.
2. Paste the whole file `supabase/migrations/20261216000000_accounts_leaderboard_admin.sql`.
3. Click **Run**. It's safe to run again later.

This creates:

| Table / function | What it holds |
| --- | --- |
| `profiles` | One row per player: name, best score, lifetime points, admin and banned flags |
| `scores` | One row per finished run (feeds the leaderboard) |
| `game_settings` | One row of live settings you edit from the admin panel |
| `get_leaderboard()` | Public top scores: names and scores only, never emails |
| `sync_progress()` | Merges a device's progress into the player's account (never lowers it) |
| `admin_list_players()` | Player list with emails, admins only |

Security rules (row level security) make sure players can only change their own data, can't make
themselves admin or unban themselves, and can't post scores for anyone else. Banned players
can't post scores and drop off the leaderboard.

## 2. Connect the game to your project

Get your **Project URL** and **anon public key** from **Project Settings** > **API**. They are
safe to put in the browser; the security rules above are what protect the data.

- **Running locally:** copy `.env.example` to `.env` and paste the two values in.
- **Bolt:** if your Bolt project is connected to Supabase, Bolt normally sets
  `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` for you. If the title screen doesn't show
  **LEADERBOARD** and **LOG IN**, add them in Bolt's environment settings.
- **Netlify / Vercel / other hosts:** add the same two variables in the site's environment
  settings, then redeploy.

## 3. Allow your sign-in links

Magic links and password-reset emails send players back to your game, so Supabase must know its
address.

1. **Authentication** > **URL Configuration**.
2. Set **Site URL** to your live game address, for example `https://gangtageese.com`.
3. Under **Redirect URLs**, add every address you play from: your live site, your Bolt preview
   address, and `http://localhost:5173` for local testing.

**Authentication** > **Sign In / Providers** > **Email** must be enabled (it is by default). If
**Confirm email** is on, players who create an account with a password get a confirmation email
before they can sign in. Magic-link players don't need it.

## 4. Make yourself admin

1. Open the game and log in once with the email you want to use as admin.
2. Back in **SQL Editor**, run (with your email):

   ```sql
   update public.profiles set is_admin = true
    where id = (select id from auth.users where email = 'YOUR_EMAIL_HERE');
   ```

3. Open the admin panel: add `#admin` to the end of your game's address
   (`https://your-game-address/#admin`), or log in and tap **ADMIN PANEL** on the account screen.

From then on you can make other people admins from the panel itself.

## What the admin panel controls

- **Players:** search, ban or unban, rename, make or remove admins. Shows emails and last sign-in.
- **Scores:** the newest 150 runs. Hide a score (stays in the database, leaves the leaderboard)
  or delete it.
- **Game settings:** Respect drain, whiff penalty, max multiplier, boss toughness and escape time,
  points for every goose, the heckler's taunt lines, and an announcement banner on the title
  screen. Players get changes the next time they open the game.

## Before a real launch

- **Email sending:** Supabase's built-in email service only sends a small number of emails per
  hour and is meant for testing. For real players, set up your own email provider under
  **Authentication** > **Emails** > **SMTP Settings** (Resend, Postmark, SendGrid and others work).
- **Scores come from the player's browser,** so a determined cheater can still post a fake score.
  The database rejects impossible scores and limits posting to once every 10 seconds per player,
  and you can hide or delete anything suspicious from the admin panel.
