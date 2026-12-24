# Deployment

Three Vercel projects from this one repository, and one Neon database.

```
Browser -> frontend (Vercel) -> /api -> backend (Vercel) -> Neon PostgreSQL
                                            \-> ML service (Vercel, Python)
```

Secrets are typed only into the Vercel and Neon websites or a local `.env`
file. Never put them in Git, a chat or a screenshot.

## Free plan limits (read on 24 December 2026)

| Limit | Value | Source |
| ----- | ----- | ------ |
| Request body | 4.5 MB, so our 4 MB CSV limit fits | [Vercel](https://vercel.com/docs/functions/limitations) |
| Python function size | 500 MB | [Vercel](https://vercel.com/docs/functions/runtimes/python) |
| Function time and memory | 300 s, 2 GB | [Vercel](https://vercel.com/docs/functions/limitations) |
| Runtime logs | kept for 1 hour | [Vercel](https://vercel.com/docs/plans/hobby) |
| Database | 1 GB storage, 100 CU-hours a month, sleeps after 5 idle minutes | [Neon](https://neon.com/pricing) |

Limits change. Check them again before deploying.

## 1. Neon

1. Create a project. Choose the region closest to the Vercel functions region.
2. On the project page press "Connect" and copy the address.
3. In `backend/` run `node scripts/set-secrets.js neon` and paste it. The text
   stays hidden. The script saves the pooled address (for the app), the direct
   address (for migrations) and two new random keys in `backend/.env.neon`,
   which Git ignores.
4. Create the tables, in `backend/`:
   `node --env-file=.env.neon node_modules/prisma/build/index.js migrate deploy`

Run step 4 again whenever a new migration is added. It is not part of the
Vercel build, because a preview build could then change the real database.

## 2. Vercel projects

Create them in this order. "Root Directory" is chosen while importing the repo.

| Project | Root Directory | Environment variables |
| ------- | -------------- | --------------------- |
| `smart-expense-ml` | `ml-service` | `ML_API_KEY` |
| `smart-expense-api` | `backend` | `DATABASE_URL` (pooled), `JWT_SECRET`, `ML_SERVICE_URL`, `ML_API_KEY` |
| `smart-expense-app` | `frontend` | none |

- After `npx vercel@69 login`, `node scripts/set-secrets.js vercel` (in
  `backend/`) sends all secrets to the projects. `ML_SERVICE_URL` is not a
  secret and is added by hand.
- `DIRECT_URL` is not needed on Vercel. Only migrations use it.
- The backend address is written in `frontend/vercel.json`. Change it there if
  the backend moves.
- `framework` in each `vercel.json` is needed: without it Vercel uploads the
  files but every address answers 404.
- Set real secrets for Production only, not for Preview.

All three projects are connected to this repository, each with its own Root
Directory. A push to `main` starts a new live version of each. Vercel does not
wait for the tests, so merge into `main` only after they pass. GitHub Actions
(`.github/workflows/test.yml`) runs all tests on every push.

## 3. Check

1. `<backend>/health` answers `{"status":"ok","database":"connected"}`.
2. `<ml-service>/health` answers `{"status":"ok"}`, and `/predict` without the
   key answers 401.
3. On the website: register, upload `sample-data/sample-statement.csv`, open
   the dashboard.

## 4. When something fails

- Vercel project -> Logs. They stay for 1 hour only, so look soon.
- `/health` 503: the backend works but the database does not answer.
- A new version is broken: in `backend/`, `npx vercel@69 promote <old address>`
  puts the older version back. Tried on 2026-12-24.
- Log line "ML service not available, using keyword rules": the app still
  works, but categories come from the rules.
- `.github/workflows/monitor.yml` checks the website, backend, database and ML
  service once a day. A failed run on the Actions page names what is down.
  "Run workflow" there starts a check at once. GitHub turns the daily schedule
  off after 60 days without repository activity; turn it on again on that page.
- Do not call the backend `/health` every few minutes from a monitoring
  service. Each call wakes the database and uses the free compute hours.
