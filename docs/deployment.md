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
2. Copy two connection strings: the pooled one (its host has `-pooler`) and the
   direct one (without `-pooler`).
3. Add `&connect_timeout=15` to both, so a sleeping database has time to wake up.
4. Create the tables from a laptop. Put both strings in `backend/.env.neon`
   (ignored by Git) as `DATABASE_URL` and `DIRECT_URL`, then in `backend/`:
   `node --env-file=.env.neon node_modules/prisma/build/index.js migrate deploy`

Run step 4 again whenever a new migration is added. It is not part of the
Vercel build, because a preview build could then change the real database.

## 2. Vercel projects

Create them in this order. "Root Directory" is chosen while importing the repo.

| Project | Root Directory | Environment variables |
| ------- | -------------- | --------------------- |
| ML service | `ml-service` | `ML_API_KEY` |
| Backend | `backend` | `DATABASE_URL` (pooled), `DIRECT_URL` (direct), `JWT_SECRET`, `ML_SERVICE_URL`, `ML_API_KEY` |
| Frontend | `frontend` | none |

- Make `JWT_SECRET` and `ML_API_KEY` with
  `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`,
  one new value for each. `ML_API_KEY` is the same in both projects.
- Before the frontend: put the backend address in `frontend/vercel.json` in
  place of `REPLACE-WITH-BACKEND`.
- Set real secrets for Production only, not for Preview.

After this, Vercel deploys again on every push to `main`. GitHub Actions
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
- Log line "ML service not available, using keyword rules": the app still
  works, but categories come from the rules.
- Do not call the backend `/health` every few minutes from a monitoring
  service. Each call wakes the database and uses the free compute hours.
