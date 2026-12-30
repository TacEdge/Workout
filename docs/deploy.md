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
`scripts/settings.ts` stops before anything is changed if a key is the wrong kind for the release.

## Before the first production release

1. In the **`tac-edge-workout-production`** environment (GitHub → Settings → Environments →
   tac-edge-workout-production → Environment secrets) there must be three secrets, under exactly these names:
   - `CONVEX_PROD_DEPLOY_KEY`: a deploy key for the *production* deployment (it begins `prod:`), from the
     Convex dashboard → the production deployment → Settings → Deploy Keys. Give it what the development key
     has, and `deployment:backups:create`, so that each release can copy the data first.
   - `FAMILY_NAMES`: the names in the order they should appear, with commas between.
   - `FAMILY_CODE`: 16 letters and numbers chosen at random (12 at the least). It is the only key to the
     family's data, so never a word, a name or a date. The app ignores spaces and dashes. It must not be
     the development site's code, which is public.
2. GitHub → Actions → **Deploy to production** → **Run workflow** → branch `main` →
   *check the settings*. This reads the
   settings and the deployment and changes nothing. It says what is missing, all at once, and prints a
   fingerprint of the names, their order, the dates and the code. The fingerprint gives none of them
   away, and changes if any of them does.

The dates, time zone and title are in [`challenge.json`](../challenge.json).

## Release to production

1. GitHub → Actions → **Deploy to production** → **Run workflow** → branch `main` → *release*, and paste the
   approved commit, all 40 characters. Only a commit on `main` is accepted, and it is checked again first.
2. The release then, in order: copies the data already there (kept inside Convex), deploys, makes sure the
   app talks to this database and no other, sets the challenge up, and opens the family link as a phone
   would. That look chooses no profile and records nothing.
3. The end of the "Deploy the app" step shows the site's address, the dates and the counts. Before the
   first day, activities must be **0**.
4. The family link is that address followed by `/#join=` and the family code. Write it out yourself; the
   log never shows the code.

Releasing again is safe. It updates the app and the challenge's settings and never touches an activity. It
is refused, with nothing changed, if the names are in a different order, if someone is missing, or if new
dates would leave out a day that has an activity. Phones pick up a new version by themselves, the next time
the app is put away and opened again.

A changed home-screen icon reaches Android phones by itself, in a day or so. An iPhone keeps the icon it was
given: to change it, remove Family Fit from the home screen and add it again from the family link. The person's
records are not on the phone, so nothing is lost, but let anything marked "not saved yet" send first.

Production is used from `main` only. The workflow refuses any other branch, and GitHub should too: Settings →
Environments → tac-edge-workout-production → **Deployment branches and tags** → *Selected branches and tags* →
add `main`. With that on, no other branch can read the production secrets, whatever its workflow says.

For a second pair of eyes, turn on **Required reviewers** in the production environment's settings.

## Looking after it

| To | Do this |
|---|---|
| Fix a name | Change `FAMILY_NAMES`, keeping the order, and release. Records and pictures stay with the place in the list. |
| Add someone | Add them at the end of `FAMILY_NAMES` and release (six at most). |
| Change the dates | Edit `challenge.json` and release. |
| Deal with a link that got out | Change `FAMILY_CODE` and release, then run `setup:signOutEveryone` (below). Send the new link. |
| Run another challenge | Give `challenge.json` a new `slug` and dates, set a new `FAMILY_CODE`, and release. The old challenge stays with its old link. |
| Keep a copy | In the app: Family → **Save as a spreadsheet**. For everything: Convex dashboard → the production deployment → Settings → Backup & Restore → **Backup now**. |

To run a function by hand: Convex dashboard → the production deployment → Functions → `setup` →
**Run function**. `setup:signOutEveryone` and `setup:status` take `{ "slug": "summer-2027" }`. These are
internal: no phone or website can call them.

## Going back

| If | Do this |
|---|---|
| A new version is worse | Run **Deploy to production** → *release* with the earlier commit. The records are not touched. |
| An activity was deleted by mistake | Deleted activities are hidden, not erased. Convex dashboard → Data → `activities`, and clear its `deletedAt`. |
| The records are damaged | Convex dashboard → Settings → Backup & Restore, and restore the latest copy. Anything recorded since it is lost, so make a fresh copy first. Then release again, so that the website's own files match. |

There is no automatic daily copy on Convex's free plan. During a challenge, make one by hand every few days.

Both ways back can be rehearsed without going near the family's site: **Deploy to development** → **Run
workflow** with an earlier commit, and **Rehearse restoring the data**, which copies, damages and restores an
invented family on a throwaway machine (`scripts/recovery-drill.ts`).

## Privacy

- Getting in takes the family code. The database keeps only a fingerprint (hash) of it, and of each
  phone's own key. Every read and every change is checked on the server.
- The code sits after a `#` in the link. Browsers never send that part to a server, so it is not in web logs.
- There is no limit on how many codes someone may try, so the length of the code is what protects the family.
- It is made for a family that trusts each other: anyone with the link can choose any profile. An
  activity can be changed only by someone in it or whoever recorded it.
- A photo is made small on the phone and drawn afresh, so where and when it was taken never leaves the phone,
  and the server checks that again. It is kept in the database, not as a file: it has no web address, and is
  given only to a phone that has come in with the family code. Changing it deletes the one before.
- Choosing a profile says who is using a phone. It does not prove it: anyone with the link can choose any
  profile, and so change that person's picture. A picture that should not be there can be taken down from
  any phone: choose that profile, then **Change my picture** → **Choose an animal**.
- Copies of the data (Backup & Restore) hold the pictures there were at the time, until the copy is deleted. The
  end-of-challenge picture shows everyone's faces, and goes wherever it is shared.
- The website's files are public, as any website's are, and contain nothing about the family.
- Never put a name, the code or a key in this repository, in an issue or in a workflow file. If it is
  public, so are its workflow logs.

## If something goes wrong

- **A release stopped.** The last lines say why, and what was or was not changed. Fix it and run it again.
- **"The key is a dev key"** (or prod): the secret holds the other deployment's key. Nothing was changed.
- **"The names are in a different order"**: put `FAMILY_NAMES` back in the order it was. Nothing was changed.
- **A phone asks for the code again.** Open the family link again. Nothing is lost: the record is not on the phone.
