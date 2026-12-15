# PairFit build plan (draft v2, 15 Dec 2026)

Status: **draft v2, waiting for Leo's OK.** No code is written until then.
v2 changes: Leo's answers folded in (section 9). New: per-user training setups (commercial gym or Speediance), a detailed Gym Monster setup interview, and "bring my own routine" as a baseline (sections 2, 3a, 4, 5, 8).

---

## 1. Architecture

```
iPhone (Home Screen PWA, standalone)
 ├─ Next.js App Router UI (React, Tailwind, shadcn/ui, Recharts)
 ├─ Service worker (public/sw.js): app-shell cache, push, notification click
 └─ IndexedDB (Dexie): offline outbox for workout logging
        │  HTTPS
        ▼
Vercel Hobby (Next.js server)
 ├─ Server Actions / Route Handlers  (all writes go through RLS as the signed-in user)
 ├─ /api/push/*      push fan-out with web-push + VAPID (service role, server only)
 ├─ /api/plan/generate   rules engine → Claude → validation → fallback
 ├─ /api/cron/tick   called every 15 min by Supabase Cron (secret header)
 └─ /api/export, /api/account/delete
        │
        ▼
Supabase Free
 ├─ Postgres + RLS (all tables), SQL migrations in supabase/migrations
 ├─ Auth: email + password
 ├─ Storage: private bucket `progress-photos`, signed URLs only
 ├─ Realtime: postgres_changes on feed_events / reactions / comments (RLS-filtered)
 └─ Cron (pg_cron + pg_net): every 15 min → POST /api/cron/tick
        │
        ▼
Anthropic API (server only, @anthropic-ai/sdk, model from ANTHROPIC_MODEL)
```

### Versions (checked 15 Dec 2026; re-checked at the start of each milestone)
- **Next.js 16.5** (released 2 Dec 2026), App Router, Turbopack, React 19. Next 16 renamed `middleware.ts` to **`proxy.ts`**; Supabase session refresh lives there.
- **Supabase**: `@supabase/supabase-js` + `@supabase/ssr` (cookie-based server client). Use `getClaims()`/`getUser()` on the server, never trust `getSession()` alone.
- **Tailwind CSS v4** (CSS-first `@theme` tokens) + **shadcn/ui** (copy-in components) + **Recharts**.
- **web-push** (npm) with VAPID. Hand-written service worker (≈150 lines) rather than a PWA build plugin, so nothing depends on Turbopack plugin support.
- **Dexie** for IndexedDB. **zod** for all validation. **Vitest** for tests.
- **@anthropic-ai/sdk**: `client.messages.parse()` with `zodOutputFormat(schema)` (structured outputs), adaptive thinking, explicit `output_config.effort`, server-side refusal fallback (`fallbacks: "default"` beta). Default model **`claude-sonnet-5-5`** via `ANTHROPIC_MODEL`.

### Key platform facts that shaped the design
- **Vercel Hobby cron runs at most once a day and can fire up to 59 min late.** That can't do "remind me at 18:00" or quiet hours. So scheduling runs on **Supabase Cron** (pg_cron + pg_net), which calls a protected Vercel route every 15 minutes. Side benefit: that steady database activity stops the free Supabase project from pausing after a week idle. (README still explains how to restore a paused project.)
- **Supabase's built-in email only delivers to members of your Supabase team and only 2 emails/hour.** So no email codes or confirmation emails by default: email + password, confirmation off, and sign-up limited to two allowed addresses.
- **iOS web push** (iOS 16.4+, only from the Home Screen icon): permission must come from a tap; every push must call `showNotification` or iOS may revoke the subscription; don't `unsubscribe()` on logout (mark inactive on the server instead); VAPID subject must be `mailto:` or https; delete subscriptions only on 404/410. iOS has no Background Sync, so the offline outbox syncs when the app comes back to the foreground or goes online.
- **Supabase free projects pause after ~7 days of low activity** (data kept, restore from dashboard).

### Repository layout
```
src/app/(auth)/login, signup        src/engine/        ← pure TS, no I/O, 100% unit tested
src/app/(app)/today, plan, progress,   split.ts, volume.ts, phases.ts, progression.ts,
           partner, settings, ...     recovery.ts, nutrition.ts, prs.ts, streaks.ts
src/app/install                     src/ai/            ← Claude prompt, zod schemas, validator
src/app/api/...                     src/lib/supabase/  ← server/browser clients
src/i18n/en.ts                      src/offline/       ← Dexie db + outbox sync
src/theme/                          public/sw.js, manifest.webmanifest, icons/
supabase/migrations/*.sql           supabase/seed/exercises.json, equipment.json, template.json
supabase/tests/*.sql (pgTAP RLS)    .env.example, README.md, PLAN.md
```

### Security basics
- Secrets only in Vercel env vars / `.env.local` (git-ignored). `.env.example` lists names only.
- Service-role key and Anthropic key are imported only from `server-only` modules.
- Cron route requires `CRON_SECRET` header. Sign-up requires email ∈ `ALLOWED_EMAILS`.
- No personal data in code or seeds.

---

## 2. Data model

All ids are `uuid` unless noted; every user table has `user_id uuid references auth.users on delete cascade` and RLS enabled. Workout ids are generated on the client so offline writes are idempotent upserts.

### Reference data (seeded, read-only to users)
| Table | Columns |
|---|---|
| `equipment_catalog` | `id text pk` (e.g. `speediance_gym_monster`, `cable_stack`, `leg_press`, `smith_machine`), `name`, `kind`, default `load_mode`, `display_unit`, `min_load`, `step` (defaults only; each user's real values live in `user_equipment`) |
| `exercises` | `id text pk` (slug), `name`, `equipment_ids text[]` (all required; ~60 Speediance/home entries from the spec plus ~20 commercial-gym entries such as leg press, hack squat, machine row, pec deck, Smith machine), `muscles jsonb` (`{"glutes":1,"hamstrings":0.5}` fractional weights), `pattern`, `is_compound`, `never_to_failure bool`, `per_side bool`, `speediance_setup`, `cues text[]`, `mistakes text[]`, `swap_ids text[]` |
| `plan_templates` | `id text pk`, `name`, `body jsonb` (the glute-priority 4-day template) |

### Profile and settings
| Table | Columns |
|---|---|
| `profiles` | `id = auth.uid()`, `display_name`, `sex`, `birth_date`, `height_cm`, `experience` (`none`/`lt1`/`1to3`/`3plus`), `activity_level`, `injuries text`, `training_weekdays smallint[]`, `max_sessions`, `session_minutes`, `goals text[]`, `priority_muscles text[]`, `diet_pattern`, `diet_restrictions text[]`, `works_with_clinician bool`, `goal` (`muscle_gain`/`maintenance`/`fat_loss`), `dietitian_kcal int null`, `theme_accent`, `theme_mode`, `reminder_time time`, `quiet_start` (22:00), `quiet_end` (07:00), `nudges_muted bool`, `timezone` (`America/Monterrey`), `locale` (`en`), `onboarded_at` |
| `training_setups` | `user_id`, `kind` (`commercial_gym`/`home_speediance`/`home_other`), `is_primary`. A user can have more than one (e.g. gym on weekdays, home on travel days) |
| `user_equipment` | `user_id`, `setup_id`, `equipment_id`, `display_unit` (`kg`/`lb`), `load_mode` (`per_arm`/`total`), `min_load`, `step`, `max_load` (all in the display unit, converted to kg for maths), `details jsonb` (answers from the setup interview) |
| `user_exercises` | user-defined exercises for anything not in the library (e.g. a specific gym machine): same shape as `exercises` plus `user_id`; muscles picked from a list so set counting still works |
| `baseline_routines` | `user_id`, `name`, `source` (`manual`/`pasted`), `body jsonb` (days → exercises → sets × reps, current working load, RIR if known), `mode` (`baseline`/`keep_as_is`) [Q6], `entered_at` |
| `body_metrics` | `user_id`, `measured_on date`, `weight_kg`, `waist_cm`, `hip_cm`, … |
| `progress_photos` | `user_id`, `storage_path`, `taken_on` |
| `share_settings` | `user_id pk`, `workouts` ✓, `prs` ✓, `streaks` ✓, `checkin_done` ✓, `nutrition_adherence` ✓, `body_weight` ✗, `photos` ✗ |

### Pairing
| Table | Columns |
|---|---|
| `pairs` | `id`, `created_at` |
| `pair_members` | `pair_id`, `user_id unique` (a person is in at most one pair); trigger rejects a 3rd member |
| `pair_invites` | `code_hash`, `pair_id`, `created_by`, `expires_at` (24 h), `used_at`. Code: 6 chars, shown once, stored hashed |

Pairing happens only through RPC `redeem_invite(code)` (security definer, single transaction, row lock on the pair).

### Plans
| Table | Columns |
|---|---|
| `plans` | `user_id`, `version int`, `status` (`draft`/`active`/`archived`), `source` (`ai`/`rules`), `block_start date`, `skeleton jsonb`, `ai_output jsonb`, `rationale text`, `profile_snapshot jsonb`, `accepted_at`. Unique active plan per user. |
| `plan_sessions` | `plan_id`, `weekday`, `name` (e.g. "Lower A"), `position` |
| `plan_exercises` | `session_id`, `position`, `exercise_id`, `sets_by_phase smallint[4]`, `rep_min`, `rep_max`, `rest_s`, `rir_by_phase jsonb`, `cues/mistakes/swaps jsonb` (from Claude) |

### Training log
| Table | Columns |
|---|---|
| `workouts` | `id` (client uuid), `user_id`, `plan_session_id`, `block_week`, `started_at`, `finished_at`, `duration_s`, `volume_kg`, `lighter_week bool` |
| `workout_sets` | `id` (client uuid), `workout_id`, `user_id`, `exercise_id`, `swapped_from`, `set_index`, `load_kg`, `reps`, `rir`, `logged_at` |
| `personal_records` | `user_id`, `exercise_id`, `kind` (`load_at_reps`/`reps_at_load`/`e1rm`), `reps`, `load_kg`, `value`, `workout_id`, `achieved_at` |
| `user_stats` | `user_id pk`, `current_streak`, `best_streak`, `last_planned_day_done date` (maintained by trigger + daily tick) |

### Check-ins and nutrition
| Table | Columns |
|---|---|
| `weekly_checkins` | `user_id`, `week_start`, `sleep_avg_h`, `energy 1–5`, `soreness 1–5`, `joint_pain bool`, `cycle_as_usual bool null`, `dizziness bool`, `sessions_done` (prefilled from logs), `decision` (`progress`/`hold`/`lighter`/`see_clinician`), `signals jsonb` |
| `session_soreness` | `user_id`, `workout_id`, `muscles_still_sore text[]` (one optional tap before a session; feeds the "still sore at next session" signal) |
| `daily_nutrition_checkins` | `user_id`, `date`, `protein_hit`, `meals_hit`, `water_hit`; pk(user_id, date) |
| `meal_idea_cache` | `user_id`, `week_start`, `targets_hash`, `content jsonb` |

### Feed and notifications
| Table | Columns |
|---|---|
| `feed_events` | `actor_id`, `pair_id`, `type` (`workout_done`/`pr`/`streak`/`checkin_done`/`nutrition_week`), `category` (share key), `payload jsonb` (never contains weight unless `body_weight` shared; never check-in details) |
| `reactions` | `event_id`, `user_id`, `emoji`; unique(event_id, user_id, emoji) |
| `comments` | `event_id`, `user_id`, `body` (≤ 280 chars) |
| `push_subscriptions` | `user_id`, `endpoint unique`, `p256dh`, `auth`, `device_label`, `active`, `last_success_at` |
| `notification_log` | `user_id`, `kind`, `dedupe_key unique`, `sent_at` (prevents duplicate reminders; enforces nudge ≤ 1/day) |

### RLS policies

Helper functions (SQL, `security definer`, `stable`, fixed `search_path`):
- `my_partner_id() → uuid`: the other member of my pair, or null.
- `partner_shares(owner uuid, category text) → bool`: `owner = my_partner_id()` and that owner's `share_settings.<category>` is on. Checked live, so turning a toggle off hides history immediately.

| Table | Owner (`user_id = auth.uid()`) | Partner | Notes |
|---|---|---|---|
| `profiles` | select/update | none on the table | partner reads `display_name`, `theme_accent` via RPC `partner_card()` |
| `training_setups`, `user_equipment`, `user_exercises`, `baseline_routines`, `plans`, `plan_sessions`, `plan_exercises` | all | none | plan rows check ownership through `plans.user_id`; the partner can see a user exercise's name only through shared workout rows |
| `share_settings` | select/update | none | |
| `workouts`, `workout_sets` | all | select if `partner_shares(user_id,'workouts')` | |
| `personal_records` | all | select if `partner_shares(user_id,'prs')` | |
| `user_stats` | select | select if `partner_shares(user_id,'streaks')` | written by triggers only |
| `body_metrics` | all | select if `partner_shares(user_id,'body_weight')` | |
| `progress_photos` + storage objects | all (path prefix `{uid}/`) | select if `partner_shares(owner,'photos')` | signed URLs, 10 min |
| `weekly_checkins`, `session_soreness`, `daily_nutrition_checkins`, `meal_idea_cache` | all | **never** | partner only sees the feed event |
| `feed_events` | select own; insert own | select if `partner_shares(actor_id, category)` | |
| `reactions`, `comments` | insert/delete own | select on events I can see | insert requires I can see the event |
| `pairs`, `pair_members` | select my pair | (same) | writes only through `redeem_invite` / `leave_pair` RPCs |
| `pair_invites` | select/insert own | none | |
| `push_subscriptions` | all | none | server fan-out uses service role |
| `notification_log` | none | none | service role only |
| `exercises`, `equipment_catalog`, `plan_templates` | select (authenticated) | | writes by migrations only |

RLS is tested with **pgTAP** (`supabase test db`) in GitHub Actions: user A can't read B's unshared rows, flipping each toggle changes visibility, check-ins are never visible, a third user can't join a pair.

---

## 3. Rules engine (src/engine, pure and deterministic)

- **Split:** 3 days → full body ×3; 4 → upper/lower ×2; 5 only if experience ≥ 1–3 y, or after a completed 12-week block with no `hold`/`lighter` decisions in its last 4 weeks.
- **Volume:** fractional sets per muscle from each exercise's `muscles` weights. Beginner: ~6–8 base / ~11 priority at weeks 1–2, ramping to ~10–11 / ~16.5 at weeks 9–12. Intermediate+: 10–20. Every muscle ≥ 2 sessions/week (validated).
- **Phases:** weeks 1–2 / 3–4 / 5–8 / 9–12 with the RIR table from the spec; `never_to_failure` exercises are clamped to RIR ≥ 1. Extra sets in 9–12 only if the recovery gate passes.
- **Reps/rest:** compound 8–12, 120–180 s; isolation 10–15 (12–15 for lateral raise, abduction, kickback), 60–90 s.
- **Double progression:** hold load until all sets hit `rep_max` at target RIR, then add the equipment's `step_kg`; never below `min_load_kg`.
- **Recovery decision:** pure function of the weekly check-in + recent logs → progress / hold / lighter (halve sets, same loads, RIR 3–4) / see_clinician (stops progression).
- **Nutrition:** Mifflin–St Jeor × activity factor; goal adjustments in `src/config/nutrition.ts`; protein 1.6 g/kg (range 1.6–2.2, split 3–5 meals ≥ 20 g); carbs 3–5 or 5–7 g/kg; fat 20–35 % of energy.
- **Guardrails in code:** BMI < 18.5 → `fat_loss` rejected by zod + DB check, no kcal number (dietitian field), "eat at least maintenance" banner, weight-loss events suppressed. Weight never enters a notification unless shared.
- **PRs:** best load at a rep count, best reps at a load, best Epley e1RM, per exercise.

**Template test (already hand-checked against the spec):** with squat/hip thrust/split squat/kickback = 1 for glutes, RDL and abduction = 0.5, leg extension/squat/split squat = 1 for quads, leg curl/RDL = 1 and kickback = 0.5 for hamstrings, the template gives glutes 11 / 13.5 / 14.5 / 16.5, quads 8 / 10 / 10 / 11, hamstrings 7 / 8 / 9 / 10. These go into Vitest exactly.

## 3a. Per-user setup (onboarding)

Onboarding asks **"Where do you train?"** and branches:

**Commercial gym (e.g. Leo).** A checklist of typical gym kit (barbells and plates, dumbbell rack, cable stacks, selectorized machines, Smith machine, leg press, etc.) with sensible defaults for smallest steps (plates 1.25 kg per side, dumbbells 2 kg, stacks 2.5–5 kg), each editable. Then **"Do you already have a routine?"**:
- **Yes:** enter it day by day (pick exercises from the library or add custom ones, sets × reps, current working load, how hard it feels). A paste box also accepts the routine as plain text, which Claude converts into the same structure for you to check and correct. Nothing is saved until you confirm.
- **No:** normal generated plan.

**Speediance Gym Monster (e.g. your partner).** A short guided interview about *her* machine, with the answer stored per user:
1. Which model (Gym Monster, 2, 2S, Max, or not sure, with pictures)?
2. Does the screen show kg or lb?
3. Set the lowest weight: what number does it show? Then tap + once: what does it show now? (gives real minimum and step instead of guessing)
4. When using two handles or the barbell, is the number per arm or the total?
5. Highest weight per arm she's comfortable setting, and the machine's maximum.
6. Which accessories she has (barbell, handles, rope, ankle straps, bench, others) and whether the pulleys lock to the footboard.
7. Which modes she uses (standard, eccentric, chains…); the plan only prescribes standard mode unless she opts in.
Then the rest of the home-equipment checklist from the spec.

Loads are always logged **as the machine shows them** (unit and per-arm/total), converted to kg internally so charts and PRs stay consistent, and steppers move by her real step.

## 4. Claude plan generation (server only)

1. Rules engine builds the skeleton (sessions, slots with pattern/muscle targets, set counts per phase, rep ranges, RIR, rest).
   - **With a baseline routine** (Q6: starting point): the engine first audits the routine (weekly fractional sets per muscle, frequency ≥ 2×, rep ranges, RIR, no-failure lifts) and builds the skeleton from it, keeping the user's split and days where they fit the rules. Claude is told to **keep the user's exercises** wherever they pass validation and to change only what the audit flags, explaining each change. The routine's working loads become the starting loads, so progression starts from real numbers.
   - With mode "keep as is", no plan is generated: the routine is imported as the plan, the audit is shown as advice only, and double progression and tracking work as normal.
2. Claude gets: profile summary (no name/email), equipment list, skeleton, library filtered to the user's equipment. System prompt repeats the limits (no numbers changed, no supplement advice beyond the one allowed line, no medical claims, BMI rules).
3. Output via structured outputs + zod: per slot an `exercise_id`, order, cues, mistakes, swaps, rationale.
4. Our validator re-checks: IDs exist, equipment owned, set counts equal the skeleton, swaps valid. Up to 2 retries with the errors fed back; then the **rules-only plan** (picks by pattern from the library) is used and labeled.
5. Review screen → Accept creates a new plan version. Regenerate at block end or on profile change (asks first).
6. Meal ideas: same pattern, cached per user per week keyed by targets hash.
Cost guardrail: one generation ≈ a few cents; per-user daily cap on AI calls in `notification_log`-style counter.

## 5. Screens

Bottom tabs: **Today · Plan · Progress · Partner · Settings** (safe-area aware, thumb-reach primary buttons).

| Screen | Contents |
|---|---|
| Install guide `/install` | Shown in Safari (not standalone): Share → Add to Home Screen → open from icon → enable notifications, with screenshots |
| Login / Sign up | Email + password; sign-up only for allowed emails |
| Onboarding (steps) | Basics → experience & activity → injuries → schedule → goals & priority muscles → **where do you train** (commercial gym checklist, or the Gym Monster interview) → **existing routine?** (enter/paste, or skip) → diet → review → generate plan |
| Today | Today's session card (est. time, Start), daily nutrition check-in (3 taps), weekly check-in card on Sundays, "Not medical advice" |
| Workout logger | One exercise at a time: big steppers for kg (equipment step) and reps, RIR 0–5 chips, last session beside each set, suggested load, timestamp-based rest timer with sound, detail sheet (cues/mistakes/swap), Finish summary (volume, PRs, streak) |
| Plan | Current block, week/phase, sessions; nutrition targets; Regenerate; plan history; review screen for a new version |
| Progress | Best set per main lift, weekly sets vs target per muscle, adherence, streak calendar, body metrics & photos (private) |
| Partner | Pair/invite flow if unpaired; realtime feed with reactions/comments; Nudge button (1/day) |
| Settings | Profile, equipment, sharing toggles, notifications (enable button, reminder time, quiet hours, mute nudges), theme (6 accents × light/dark/system with live preview), export JSON/CSV, delete my data, sign out |

**Themes:** CSS variables per accent and mode on `<html data-accent data-mode>`, mapped to Tailwind tokens. A Vitest test computes WCAG contrast for all 18 combinations (text on background, text on accent, accent on background) and fails under AA.

**i18n:** every string in `src/i18n/en.ts` behind a typed `t()` helper; `es.ts` can be added later.

## 6. Notifications and scheduled jobs

- **Event pushes** (workout done, PR, streak 3/7/14/30, reaction/comment, nudge) are sent right after the write, from the server, so the partner gets them within seconds. Respect the recipient's quiet hours (queue until 07:00) and mute setting.
- **`/api/cron/tick` every 15 min** (per user, in their time zone): training-day reminder at `reminder_time` (±15 min); missed-day nudge the next morning after quiet hours end; Sunday weekly summary at 18:00; streak maintenance. Dedupe keys make each send idempotent.
- Remove subscriptions on 404/410; log other errors.

## 7. Offline logging

Dexie stores the active plan session, last-session numbers and an **outbox** of set/workout upserts with client UUIDs. The app shell (all routes' JS/CSS + the logger) is cached by the service worker. On `online`/`visibilitychange` the outbox flushes in order; the server upserts, so retries are safe. "Finish" offline shows the summary locally; the partner push goes out when it syncs.

## 8. Milestones

Each milestone ends with: tests green, a commit/PR, a Vercel preview deploy, and step-by-step "try it on your iPhone" instructions.

| # | Scope | Done when |
|---|---|---|
| **M0** | Accounts setup with Leo: GitHub repo, Supabase project, Vercel project, env vars (README steps) | Empty app deploys |
| **M1** | Scaffold, auth (allowlisted sign-up), manifest + icons + safe areas, service worker shell, install guide, themes + contrast test, i18n scaffolding | Installed from Safari, logs in, theme switch persists |
| **M2** | Profile/onboarding, training setups (gym checklist + Gym Monster interview), baseline routine entry (manual), routine audit, rules engine + nutrition math with full Vitest coverage including template totals | `npm test` passes; both of you can complete onboarding on your own setups |
| **M3** | Exercise library (~60 home + ~20 gym, plus custom exercises), seeded template, Today + logger, rest timer, PRs, streaks, offline outbox | Full workout logged in airplane mode, syncs later |
| **M4** | Pairing, share toggles, RLS pgTAP tests, realtime feed, reactions/comments | Two accounts pair; feed updates live; toggles hide data |
| **M5** | Web push, subscriptions, Supabase Cron tick, reminders, nudges, quiet hours, weekly summary | Partner phone gets a push within a minute of Finish |
| **M6** | Claude plan generation (from scratch and from a baseline), pasted-routine conversion, validator + retries + rules fallback, review screen with "what changed from your routine", versioning | Both of you generate, review and accept a plan on iPhone |
| **M7** | Nutrition targets + guardrails, daily check-in, weekly check-in + recovery decisions, meal ideas | All four decisions covered by tests; BMI guardrails enforced |
| **M8** | Progress charts, export JSON/CSV, delete my data, polish, README complete | Definition of done in the spec met |

## 9. Decisions and open questions

Answered by Leo on 15 Dec:
- **Q1 Repo:** new private GitHub repo `pairfit` under Leo's account. ✓
- **Q2 Login:** email + password, sign-up limited to two emails, confirmation off. ✓
- **Q3 Scheduling:** Supabase Cron every 15 min. ✓
- **Q4 Equipment:** differs per user. Leo trains at a commercial gym with his own routine as a baseline; his partner trains on the Gym Monster, and the app interviews her about its exact characteristics (section 3a). ✓
- **Q5 Devices:** both iPhones on iOS 16.4+. ✓

- **Q6 Existing routine:** starting point for the generated plan (keeps your split and exercises, fixes only what breaks the rules, starts from your current loads). ✓

Assumptions you can veto: streaks count consecutive *planned* training days done (rest days don't break it); a "dizziness" yes/no and an optional "still sore?" tap before sessions are added so the recovery rules have inputs; the partner sees only display name and accent color from the profile; the Gym Monster's special modes (eccentric, chains) are not prescribed unless opted in.
