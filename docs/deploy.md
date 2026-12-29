# Deploying and looking after TAC-EDGE Family Fit

Everything runs on [Convex](https://convex.dev): the data, the live updates and the website itself. There
is no other server. A family of six is far inside Convex's free plan.

| | Development | Production |
|---|---|---|
| For | Trying changes | The family's real challenge |
| People | An invented family | The real family, from secrets |
| Starts | On every push, or by hand | **By hand only**, from `main` |
| Workflow | `deploy-development.yml` | `deploy-production.yml` |
| GitHub environment | `tac-edge-workout` | `tac-edge-workout-production` |
| Secrets there | `CONVEX_DEV_DEPLOY_KEY` | `CONVEX_PROD_DEPLOY_KEY`, `FAMILY_NAMES`, `FAMILY_CODE` |

The two deployments have separate data. Each workflow maps its own secret to `CONVEX_DEPLOY_KEY`, and
`scripts/release.ts` stops before changing anything if a key is the wrong kind for the release.

## Before the first production release

Add two secrets to the **`tac-edge-workout-production`** environment
(GitHub → Settings → Environments → tac-edge-workout-production → Add environment secret):

- `FAMILY_NAMES`: the names in the order they should appear, with commas between.
- `FAMILY_CODE`: at least 12 letters and numbers, chosen at random. It is the only key to the family's
  data, so do not use a word, a name or a date. The app ignores spaces and dashes.

The dates, time zone and title are in [`challenge.json`](../challenge.json).

## Release to production

1. GitHub → Actions → **Deploy to production** → **Run workflow** → branch `main`.
2. Type `production` and run it.
3. The end of the "Deploy the app" step shows the site's address, the dates, and how many people,
   phones and workouts it holds. Before the first day, workouts must be **0**.
4. The family link is that address followed by `/#join=` and the family code. Write it out yourself; the
   log never shows the code.

Releasing again is safe. It updates the app and the challenge's settings and never touches a workout.
Phones pick up a new version by themselves, the next time the app is put away and opened again.

For a second pair of eyes, turn on **Required reviewers** in the production environment's settings.

## Looking after it

| To | Do this |
|---|---|
| Fix a name | Change `FAMILY_NAMES`, keeping the order, and release. Records stay with the person. |
| Add someone | Add them at the end of `FAMILY_NAMES` and release (six at most). |
| Change the dates | Edit `challenge.json` and release. |
| Deal with a link that got out | Change `FAMILY_CODE` and release, then run `setup:signOutEveryone` (below). Send the new link. |
| Run another challenge | Give `challenge.json` a new `slug` and dates, set a new `FAMILY_CODE`, and release. The old challenge stays with its old link. |
| Keep a copy | In the app: Family → **Save as a spreadsheet**. For everything, with the production key set as `CONVEX_DEPLOY_KEY`: `npx convex export --path backup.zip`. |

To run a function by hand: Convex dashboard → the production deployment → Functions → `setup` →
**Run function**. `setup:signOutEveryone` and `setup:status` take `{ "slug": "summer-2027" }`. These are
internal: no phone or website can call them.

Deleted workouts are hidden rather than erased, so one deleted by mistake can be brought back: Convex
dashboard → Data → `activities`, and clear `deletedAt`.

## Privacy

- Getting in takes the family code. The database keeps only a fingerprint (hash) of it, and of each
  phone's own key. Every read and every change is checked on the server.
- The code sits after a `#` in the link. Browsers never send that part to a server, so it is not in web logs.
- It is made for a family that trusts each other: anyone with the link can choose any profile. A workout
  can be changed only by someone in it or whoever recorded it.
- The website's files are public, as any website's are, and contain nothing about the family.
- Never put a name, the code or a key in this repository, in an issue or in a workflow file. If it is
  public, so are its workflow logs.

## If something goes wrong

- **A release stopped.** The last lines say why, and what was or was not changed. Fix it and run it again.
- **"The key is a dev key"** (or prod): the secret holds the other deployment's key. Nothing was changed.
- **A phone asks for the code again.** Open the family link again. Nothing is lost: the record is not on the phone.
- **Go back a version.** Revert the commit on `main` and release.
