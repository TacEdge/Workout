# TAC-EDGE Family Fit: guide for whoever changes the code

A private app for one family's fitness challenge. Judge every change on Clarity, Simplicity, Speed,
Enjoyment, Inclusion, Connection and Value. Remove before adding. Logging a workout stays under 15 seconds.

## Hard rules

1. **No family names, family code or keys in the repository**, its history, issues, tests or logs. Tests and
   the development site use the invented family in `dev/example.ts`.
2. **Production is released by a person**, by hand. Never add an automatic trigger to
   `deploy-production.yml`, and never run it without the owner's say-so for that release.
3. **Never show an unsaved workout as saved.** "Saved" is said only after the server has confirmed it.
4. **Nothing that ranks, shames or measures bodies**: no calories, weight, leaderboards, streaks lost or
   comment on rest days.
5. Independent of every other TAC-EDGE system. The brand was copied from TAC-EDGE Lab; nothing connects to it.

6. **The name people see is in `shared/product.ts`** (and `index.html`, which a test keeps in step): TAC-EDGE
   Family Fit, "Every move counts." Technical names (this repository, `tac-edge-workout`, the secrets,
   storage keys) stay as they are. "Log workout" is the action, not the product, and stays.

## Where things are

- `shared/`: rules used by both sides. `dates.ts` (days are `YYYY-MM-DD` in the challenge's own time zone,
  never the phone's), `model.ts` (types, limits, `inputProblem`), `stats.ts`, `achievements.ts`, `csv.ts`.
- `convex/`: `schema.ts`; `family.ts` and `activities.ts` (what phones may call, each checked by
  `lib/access.ts`); `setup.ts` (internal, for a release only); `convex.config.ts` serves the website too.
- `src/data/`: `family.tsx` (the live snapshot and every change), `outbox.ts` (workouts on their way),
  `session.ts`. `src/screens/`, `src/sheets/`, `src/ui/`, `src/styles/`.
- `dev/local-convex.ts`: runs the real functions on this computer and speaks Convex's sync protocol, so the
  built app can be tested with no account. `/__test/…` sets its clock and network. Never deployed.
- `scripts/release.ts`: one release, development or production. See `docs/deploy.md`.

## How it works, where it is not obvious

- **One row per session**, holding everyone in it. "Session" is one entry; "workout" is one person in one
  session; minutes are per person. So a family walk of four is 1 session and 4 workouts.
- **Statistics and achievements are never stored.** They are worked out from the workouts, so deleting one
  takes back exactly what it earned.
- **New workouts go through the outbox**: kept on the phone first, sent when connected, removed when the
  server confirms. Each has a `clientKey`, so sending twice records once. Edits, deletes and high fives need a
  connection and say so.
- **Deletes are marks** (`deletedAt`), so a late retry cannot bring a workout back.
- **iPhone home-screen apps have their own storage.** In an iPhone browser the code stays in the address and
  the manifest link is removed, so the home-screen app opens at that address and lets itself in
  (`src/lib/invite.ts`). Elsewhere the code is cleared from the address once used.
- **File names in `public/` have no dashes.** The static host treats `name-xxxxxx.ext` as unchanging and
  caches it for a year.
- Lime Leaf (`--lime`) is a fill, with Forest text on it. It is never text on a light ground (contrast).

## Before a push

`npm run check && npm test && npm run e2e`. A push deploys to the development site.
