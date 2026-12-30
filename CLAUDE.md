# TAC-EDGE Family Fit: guide for whoever changes the code

A private app for one family's fitness challenge. Judge every change on Clarity, Simplicity, Speed,
Enjoyment, Inclusion, Connection and Value. Remove before adding. Logging an activity stays under 15 seconds, with no typing needed.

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
   storage keys) stay as they are.
7. **People read everyday words: "activity", never "workout".** "Just me" / "Just Poppy" / "Together",
   "Shared activities", "My progress". The counted words are in `shared/words.ts`. Names in the code and
   the database (`workouts`, `familySessions`, mode `"family"`, goal type `"workouts"`) are not renamed.

## Where things are

- `shared/`: rules used by both sides. `dates.ts` (days are `YYYY-MM-DD` in the challenge's own time zone,
  never the phone's), `model.ts` (types, limits, `inputProblem`), `stats.ts`, `achievements.ts`, `csv.ts`.
  `picture.ts` (what a profile picture is, and how anything else in the file is taken out).
- `convex/`: `schema.ts`; `family.ts`, `activities.ts` and `pictures.ts` (what phones may call, each checked by
  `lib/access.ts`); `setup.ts` (internal, for a release only); `convex.config.ts` serves the website too.
- `src/data/`: `family.tsx` (the live snapshot and every change), `outbox.ts` (workouts on their way),
  `pictures.ts` (everyone's picture, kept on the phone), `session.ts`. `src/screens/`, `src/sheets/`, `src/ui/`, `src/styles/`.
- `dev/local-convex.ts`: runs the real functions on this computer and speaks Convex's sync protocol, so the
  built app can be tested with no account. `/__test/…` sets its clock and network. Never deployed.
- `dev/icons.ts`: draws the home-screen icons (Family of Peaks) into `public/`. A changed drawing needs new file names.
- `scripts/release.ts`: one release, development or production (`--check` reads and changes nothing), with
  `settings.ts` (what is released, and its fingerprint), `look.ts` (opens the family link, records nothing) and
  `recovery-drill.ts` (needs no key; its own workflow). See `docs/deploy.md`. `setup:configure` matches people by their place
  in the list, so it refuses a new order.

## How it works, where it is not obvious

- **One row per session**, holding everyone in it. "Session" is one entry; "workout" is one person in one
  session; minutes are per person. So a family walk of four is 1 session and 4 workouts.
- **Statistics and achievements are never stored.** They are worked out from the workouts, so deleting one
  takes back exactly what it earned.
- **New workouts go through the outbox**: kept on the phone first, sent when connected, removed when the
  server confirms. Each has a `clientKey`, so sending twice records once. Edits, deletes and high fives need a
  connection and say so.
- **"What did you do?" is the `note`**: free text, optional, up to 280 characters, lines kept
  (`tidyNote`, `NOTE_EXAMPLE` in `shared/model.ts`). It is a journal line, never a structure: no exercise
  lists, sets or weights as fields. Effort stays behind "Add effort".
- **Whoever logs for someone else is told so three times**: the choice reads "Just Poppy", the button
  "Save for Poppy", the confirmation "Saved for Poppy" (`savedWords` in `src/data/family.tsx`).
- **A high five is told to whoever it was for** (`src/ui/HighFiveNews.tsx`), once per phone, and never
  replays the past on a new phone.
- **A profile picture is private, small and separate.** The phone crops it and draws it afresh (`src/lib/picture.ts`);
  the server strips and checks it again; it is stored as bytes in `pictures`, never in file storage, because a
  storage address opens for anyone who has it. The snapshot carries only its id, which changes with the picture, and
  each phone fetches each one once. The animal (`avatar`) is always there underneath. Everything draws a face
  through `Avatar`; the keepsake picture (`src/lib/poster.ts`) draws its own.
- **An update never lands while someone is changing their picture** (`src/main.tsx`): opening the camera hides the app,
  which is when updates are applied.
- **Deletes are marks** (`deletedAt`), so a late retry cannot bring a workout back.
- **iPhone home-screen apps have their own storage.** In an iPhone browser the code stays in the address and
  the manifest link is removed, so the home-screen app opens at that address and lets itself in
  (`src/lib/invite.ts`). Elsewhere the code is cleared from the address once used.
- **File names in `public/` have no dashes.** The static host treats `name-xxxxxx.ext` as unchanging and
  caches it for a year.
- Lime Leaf (`--lime`) is a fill, with Forest text on it. It is never text on a light ground (contrast).

## Before a push

`npm run check && npm test && npm run e2e`. A push deploys to the development site.
`e2e/live/` is not part of `npm run e2e`: it runs against the development site after each deploy, and presses
the same buttons by name. When the words on a button change, change them there too.
