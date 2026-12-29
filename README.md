# TAC-EDGE Family Fit

**Every move counts.**

A small, private web app for a family fitness challenge. Everyone opens one family link, picks their
profile and logs what they do; the whole family sees it at once, on every phone.

- **[For the family](docs/family.md)**: how to get in and how it works. Send this to everyone.
- **[Deploying and looking after it](docs/deploy.md)**: releases, settings, fixing things.
- **[How it is built](CLAUDE.md)**: for whoever changes the code, person or agent.

The app is called **TAC-EDGE Family Fit**, or **Family Fit** for short. This repository, the Convex project,
the GitHub environments and their secrets keep their original "workout" names on purpose; do not rename them.

## Try it on a computer

Needs Node 22. No accounts, keys or internet connection are used.

```bash
npm ci
npm run preview        # builds the app and serves it with a backend on this computer
```

Open <http://127.0.0.1:3210/#join=7K4MQ2XP9HTR>. The family is invented. To see another moment of the
challenge, set the clock: `NOW=2027-01-08T18:00:00+13:00 npm run preview`.

| Command | What it does |
|---|---|
| `npm run backend`, then `npm run dev` | The same, reloading as the code changes |
| `npm run check` | Types |
| `npm test` | The rules, dates, statistics, achievements and spreadsheet |
| `npm run e2e` | The built app in a real browser: phones, families, lost signal, midnight |

## Privacy

This repository holds no family names, no family code and no keys, and must stay that way. The real
family is set up at release, from secrets. See [Deploying](docs/deploy.md#privacy).
