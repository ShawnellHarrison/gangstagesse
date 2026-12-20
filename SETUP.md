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
2. Set **Site URL** to your live game address, for example `https://gangsta-geese.com`.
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
  points for every goose, game speed (overall goose speed, speed-up per level and the speed-up
  limit), the heckler's taunt lines, and an announcement banner on the title screen. Players get changes the next time they open the game.

## Before a real launch

- **Email sending:** Supabase's built-in email service only sends a small number of emails per
  hour and is meant for testing. For real players, set up your own email provider under
  **Authentication** > **Emails** > **SMTP Settings** (Resend, Postmark, SendGrid and others work).
- **Scores come from the player's browser,** so a determined cheater can still post a fake score.
  The database rejects impossible scores and limits posting to once every 10 seconds per player,
  and you can hide or delete anything suspicious from the admin panel.


---

# Block Shop: Stripe payments, Bread Bucks and ads

The Block Shop sells looks and sounds only (crosshairs, takedown effects, shell skins, arenas,
voice packs, leaderboard flair), plus Remove Ads, Frenzy practice mode, the Starter Pack and the
Founder Pass. Nothing changes points, speed or difficulty. Players can also earn **Bread Bucks**
by playing (1 per 1,000 points, 2x for Founders) and spend them in the shop. Buying needs a login.

Prices live in one place: the `store_items` table. Change a price there (Supabase **Table
Editor**) and the shop and Stripe checkout both use the new price. Prices are in cents.

## 1. Add the shop tables

In Supabase **SQL Editor**, run `supabase/migrations/20261217000000_block_shop.sql` the same way
you ran the first file. It is safe to run again.

## 2. Get your Stripe keys (start in test mode)

1. Make a free account at stripe.com. Leave **Test mode** on until you're ready for real money.
2. **Developers** > **API keys**: copy the **Secret key** (`sk_test_…`). Never put this key in
   the game code, in `.env`, or on GitHub. It only goes into Supabase secrets (next step).

## 3. Deploy the three payment functions

Install the Supabase CLI (supabase.com/docs/guides/cli), then from the project folder:

```bash
supabase login
supabase link --project-ref YOUR-PROJECT-REF
supabase secrets set STRIPE_SECRET_KEY=sk_test_... SITE_URL=https://your-game-address
# optional, for local testing or preview links (comma separated):
supabase secrets set ALLOWED_ORIGINS=http://localhost:5173
supabase functions deploy create-checkout
supabase functions deploy customer-portal
supabase functions deploy stripe-webhook --no-verify-jwt
```

`--no-verify-jwt` matters for `stripe-webhook` only: Stripe calls it, not a logged-in player.
The function checks Stripe's signature instead. `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY`
are provided to functions automatically.

## 4. Tell Stripe where to send payment events

1. Stripe **Developers** > **Webhooks** > **Add endpoint**.
2. Endpoint URL: `https://YOUR-PROJECT-REF.supabase.co/functions/v1/stripe-webhook`
3. Events: `checkout.session.completed`, `checkout.session.async_payment_succeeded`,
   `customer.subscription.created`, `customer.subscription.updated`,
   `customer.subscription.deleted`, `charge.refunded`.
4. Copy the **Signing secret** (`whsec_…`) and run:
   `supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...`

For the **Manage Founder Pass** button, turn on the customer portal once in Stripe:
**Settings** > **Billing** > **Customer portal** > **Activate**.

## 5. Test a purchase

Open the game, log in, open **BLOCK SHOP**, tap a price, and pay with Stripe's test card
`4242 4242 4242 4242` (any future date, any CVC). You come back to the game and the item unlocks
within a few seconds. Refunding the payment in Stripe removes the item again.

When you're ready for real money: switch Stripe to live mode, make a live webhook (step 4) and
set the live `sk_live_…` and `whsec_…` secrets.

## 6. Ads (optional)

Ads pay for Second Chance (once per run), doubling a run's Bread Bucks, and the daily crate.
Players with Remove Ads or the Founder Pass never see ads and get Second Chance free.

1. Apply for Google AdSense and its **H5 Games Ads** program (your game must be live on your
   own domain).
2. Add to `.env` (and to your hosting's environment variables):
   `VITE_ADSENSE_CLIENT=ca-pub-…` and, for the game-over banner ad, `VITE_ADSENSE_SLOT=…`.

Until ads are set up, the ad buttons stay hidden (except for owners, who get them free).

## Good to know

- Purchases are only granted by the Stripe webhook after Stripe confirms payment, never by the
  game itself. Bread Bucks can only change inside the database functions.
- The daily crate and doubled Bread Bucks trust the browser's "ad watched" signal, so a cheater
  could skip the ad. The worst case is one free cosmetic a day.
- You can give anyone an item from the SQL editor:
  `insert into entitlements (user_id, sku, source) values ('PLAYER-UUID', 'xh_gold', 'admin');`

## Golden Crumbs, Shoutout Goose and Honk Gifts

Golden Crumbs are coins players buy in packs through the same Stripe checkout (100 for $0.99,
550 for $4.99, 1,200 for $9.99). They spend them a little at a time:

- **Shoutout Goose (50):** their player name flies across every player's game for a few seconds.
- **Honk Gifts (1 / 10 / 50 / 100):** bread, gold chain, crown or bread rain sent to a player on
  the leaderboard. Gift totals show on the board. The player who receives one gets no crumbs.
- **Second Chance (10)** and **extra crates (25)**.

To turn it on, run `supabase/migrations/20261219000000_golden_crumbs.sql` in the SQL Editor
after the two earlier files, then redeploy the checkout function so coin packs can be bought
more than once: `supabase functions deploy create-checkout`. No new Stripe settings are needed.

Golden Crumbs have no cash value and can't be cashed out or passed on as money. Refunding a pack
in Stripe takes back whatever is left of those crumbs. Shoutouts show the player's display name
only (no free text); hide any in **Admin > Shoutouts**, or ban the player in **Players**.
