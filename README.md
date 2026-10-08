# dq3-eval: Data Quest 3.0 Round 2

Evaluator dashboard, admin console and live LED queue boards for Data Quest 3.0, backed by **Neon Postgres**.

| URL | What it is |
|---|---|
| `/` | Hub: evaluator login, admin, board links |
| `/evaluator` | Login: evaluator name, panel, panel password (open panels only) |
| `/evaluator/dashboard` | One team on one screen: members, PPT, links, problem statement, Round 1 marks, Round 2 scoring |
| `/admin` | **Live** stats; **Queues**: add / rename / open-close / re-room / delete panels, team tiles (with problem statement code) to reorder, add, remove and move between panels in any room; **Scores**: final sheet preview, edit / revert / delete submissions, CSV export; **Links**: GitHub import |
| `/board/101` … `/board/401` | Full-screen LED view per room: each panel's **Now presenting** and **Get ready** (public, team IDs and names only) |

## How it works

- **Database:** Neon Postgres (`db/schema.sql`). The app caches one read of everything for ~1.5 s, serves the last good copy while refreshing, and writes go straight to the database.
- **Queue:** a panel's queue is its ordered list in `panel_teams`. A team is *done* once it has a Round 2 score. **Mark absent** (evaluator) moves it to the back; **Back in queue** returns it. A team is in at most one queue, in any room.
- **Scores:** every Submit is a new row in `scores`; if a team is scored again, the newest row counts. In Admin → **Scores**, *Revert* deletes a team's latest submission (the previous one counts again), *Edit* saves an admin correction as a new submission, and *History* lets you delete any single submission or all of them (the team goes back into its queue). **Final sheet CSV** gives one row per team; **All submissions** gives the full history.
- **Links:** Admin → *Links* takes `Team ID,GitHub` rows, with or without a header (`DQ3-034`, `34` and `dq3-34` all work). PPTs come from Round 1.

## Setup

```bash
npm install
npm run seed:build    # data/seed.json from inputs/ (teams, members, Round 1, criteria, default panels + passwords)
npm run db:setup      # creates the tables and loads seed.json into DATABASE_URL
```

`.env.local`:

```
DATABASE_URL=postgres://…neon.tech/neondb?sslmode=require   # or pglite://data/pglite for a local test database
ADMIN_PASSWORD=…
SESSION_SECRET=…        # any long random string
```

`npm run db:setup` is safe to run again. It refreshes teams, members, Round 1, tracks and criteria, and keeps panels, queues, scores and links. `npm run db:setup -- --panels` resets panels and queues to the defaults.

## Deploy (Vercel)

1. The Neon project is in **AWS US East (Ohio)**. `vercel.json` pins the app's functions to `cle1` (Cleveland) so they sit next to the database.
2. Push to a **private** GitHub repo `dq3-eval`. `inputs/`, `data/` and `.env.local` are git-ignored because they contain participant details and secrets.
3. Import it in Vercel as **dq3-eval** and set `DATABASE_URL`, `ADMIN_PASSWORD`, `SESSION_SECRET`.

## Event-day notes

- **PPT previews** are Google Drive embeds. They show only if the files are shared "Anyone with the link", or if the evaluator's browser is signed in to an account with access. *Open in new tab* always works for someone with access.
- **Closing a panel** hides it from the evaluator login and greys it out on the board. Its queue is kept.
- **Deleting a panel** moves its teams to *Not in any queue* on the admin page. Scores are kept.
