# PairFit

A private fitness accountability app for two people, installed on iPhone from Safari as a Home Screen web app (PWA).
Built with Next.js (App Router), Supabase (Postgres + Row Level Security, Auth, Storage, Realtime), Tailwind CSS and Vercel.

The full plan is in [PLAN.md](PLAN.md). The app is built one milestone at a time:

| Milestone | Status |
|---|---|
| M1 Scaffold, auth, PWA install flow, themes | ✅ |
| M2 Profile, training setups, rules engine | ✅ |
| M3 Exercise library, logging, offline | ✅ |
| M4 Pairing, sharing, partner feed | ✅ |
| M5 Web push and scheduled jobs | ✅ |
| M6 Claude plan generation | ✅ |
| M7 Nutrition and check-ins | |
| M8 Progress, export/delete, polish | |

---

## Setup, step by step

You need free accounts on **GitHub**, **Supabase** and **Vercel**. Nothing here costs money.

### 1. Create the Supabase project and run the migrations

1. Go to [supabase.com/dashboard](https://supabase.com/dashboard) → **New project**. Pick a name (e.g. `pairfit`), a strong database password (save it in your password manager) and a region close to Mexico (e.g. *East US*).
2. When it's ready, open **Project Settings → API Keys** and keep this tab open; you'll need:
   - the **Project URL** (`https://xxxx.supabase.co`, shown under *Data API* / *Connect*),
   - the **Publishable key** (`sb_publishable_…`),
   - the **Secret key** (`sb_secret_…`, click *Reveal*). Treat it like a password.
3. Turn off public sign-ups: **Authentication → Sign In / Providers → "Allow new users to sign up" → off**. (The app creates the two accounts itself, only for the emails in `ALLOWED_EMAILS`.) Also make sure **Confirm email** is off.
4. Run the migrations from your computer (needs [Node.js 22+](https://nodejs.org)):
   ```bash
   git clone https://github.com/<your-user>/pairfit.git
   cd pairfit
   npm install
   npx supabase login                       # opens the browser once
   npx supabase link --project-ref <ref>    # <ref> is the xxxx in your project URL
   npx supabase db push --remote            # applies everything in supabase/migrations
   ```
   Keep `--remote`: without it the CLI targets a local Docker database and fails with `ECONNREFUSED 127.0.0.1:54322`. It asks for the database password from step 1.
   No terminal? Open **SQL Editor** in Supabase and run each file in `supabase/migrations/` in name order.

### 2. Set the environment variables

Copy `.env.example` to `.env.local` for local development and fill it in. The same names go into Vercel (next step).

| Name | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Supabase Publishable key |
| `SUPABASE_SECRET_KEY` | Supabase Secret key (server only) |
| `ALLOWED_EMAILS` | Your two emails, comma separated |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | Anthropic Console API key (server only); model is optional |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, `CRON_SECRET` | Added in M5 |

Never commit `.env.local`; it is git-ignored.

### 3. Deploy to Vercel

1. Go to [vercel.com/new](https://vercel.com/new), sign in with GitHub, and **Import** the `pairfit` repository.
2. Framework preset: **Next.js** (auto-detected). Open **Environment Variables** and add each variable from step 2.
3. Click **Deploy**. You get a URL like `https://pairfit-xxxx.vercel.app`.
4. Back in Supabase: **Authentication → URL Configuration → Site URL** = that Vercel URL.
5. Every push to `main` redeploys automatically; pull requests get their own preview URL.

### 4. Install the app on an iPhone and enable notifications

1. On the iPhone, open the Vercel URL **in Safari** (not Chrome).
2. Tap **Share** (square with an arrow) → **Add to Home Screen** → **Add**.
3. Open **PairFit from the new icon**. The installed app has its own login, separate from Safari.
4. First time: **Create account** with one of the allowed emails. Your partner does the same on their phone.
5. Notifications (from M5): **Settings → Notifications → Enable notifications**, then allow. This only works from the Home Screen icon on iOS 16.4 or later.

The app also has an in-app guide at `/install`.

### 5. Turn on push notifications and the 15-minute job

Pushes need three secrets in Vercel, and the database needs to know where to call the app.

1. In Terminal, in the `pairfit` folder, run `npx web-push generate-vapid-keys`. It prints a **Public Key** and a **Private Key**.
2. Run `openssl rand -hex 32`. That long line is your **cron secret**.
3. Vercel → your project → **Settings → Environment Variables**. Add:
   - `NEXT_PUBLIC_VAPID_PUBLIC_KEY` = the Public Key
   - `VAPID_PRIVATE_KEY` = the Private Key
   - `CRON_SECRET` = the cron secret
   - optional: `VAPID_SUBJECT` = `mailto:` plus your email (defaults to the app's address)
   Then **Deployments → ⋯ on the latest → Redeploy**.
4. Supabase → **SQL Editor → New query**. Paste this, put in your Vercel URL and the cron secret, and click **Run**:
   ```sql
   select vault.create_secret('https://YOUR-APP.vercel.app', 'pairfit_app_url');
   select vault.create_secret('PASTE-THE-CRON-SECRET', 'pairfit_cron_secret');
   ```
   The secrets are stored encrypted in Supabase Vault, never in the code.
5. Check: Supabase → **Integrations → Cron** shows `pairfit-tick` every 15 minutes, and its history turns **Succeeded** within 15 minutes. In the app: **Settings → Notifications → Enable notifications**, then **Send a test notification**.

What it sends: your partner's workouts, PRs, streaks, reactions and comments (only what they share); a reminder on planned days at your chosen time if you haven't trained; one kind nudge the morning after a missed planned day; a Sunday 18:00 summary; and the partner's Nudge button (once a day). Nothing buzzes during quiet hours (default 22:00–07:00); partner updates wait until they end. Each person can change all of this in Settings.

### 6. Turn on the plan coach

1. Go to [console.anthropic.com](https://console.anthropic.com), sign in, open **API keys → Create key**, and copy it. Add a few dollars of credit under **Billing** (one plan costs a few cents).
2. Vercel → your project → **Settings → Environment Variables** → add `ANTHROPIC_API_KEY` = that key. Then **Deployments → ⋯ → Redeploy**.
3. In the app: **Plan → Build my plan with the coach**. Pick the exercises that must always stay, tap **Build my plan**, review the changes (answer "Is this at your gym?" for anything new), then **Accept this plan**.

The coach chooses exercises, sets and reps; the app checks every number against the training rules (fixed days, locked exercises, set and rep limits, weekly volume, session length) and asks the coach to fix anything that breaks them, up to 3 tries. Each person gets 5 builds a day.

---

## Supabase free plan: pausing

Free Supabase projects **pause after about a week with no database activity**. From M5 on, the app's 15-minute scheduled job keeps the database active, so this shouldn't happen while it runs. If it does:

1. Open [supabase.com/dashboard](https://supabase.com/dashboard) and select the project. It will say *Paused*.
2. Click **Restore project** and wait a few minutes. Your data and settings are kept.

---

## Development

```bash
npm run dev        # http://localhost:3000
npm test           # unit tests (Vitest)
npm run lint
npm run typecheck
npx supabase start # local Supabase in Docker (optional)
npx supabase test db  # RLS tests (pgTAP) against the local database
```

For a local Supabase, `npx supabase start` prints a local URL and keys to put in `.env.local`.

### Project layout

- `src/app` routes (`(auth)` login/sign-up, `(app)` the five tabs, `install`, `offline`)
- `src/theme` theme palettes, the single source for colours (contrast-tested)
- `src/i18n` every user-facing string (`en.ts`; add `es.ts` later)
- `src/lib/supabase` server, browser, proxy and admin clients
- `public/sw.js` service worker (app-shell cache + push)
- `supabase/migrations` database schema and RLS policies; `supabase/tests` pgTAP tests

### Security notes

- All tables have Row Level Security. The secret key is only used in server-only modules.
- Only the emails in `ALLOWED_EMAILS` can create accounts, and at most two accounts can exist.
- No personal data lives in the code; profiles are entered in the app.
