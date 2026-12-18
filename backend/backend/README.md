# Internal Knowledge Base Management System - Backend (FSD-21)

REST API where **contributors submit articles** and **admins approve or reject them**.
An article is **never visible to other users until an admin approves it** - enforced on the server.

- **Live backend:** `<paste your Render URL>/api/health`
- **Live frontend:** `<paste your Vercel/Netlify URL>`
- **Frontend repository:** `<paste frontend repo link>`

## Tech stack
Node.js, Express 4, Sequelize ORM, **PostgreSQL** (production via `DATABASE_URL`) / **SQLite file** (local, zero setup),
JWT (`jsonwebtoken`), `bcryptjs`, `helmet`, `cors`, Node built-in test runner.

## User roles and permissions

| Action | CONTRIBUTOR | ADMIN |
|---|:---:|:---:|
| Register (public sign-up) | yes | no (admin is created from `.env`) |
| Log in | yes | yes |
| Create article (starts as `PENDING`) | yes | no |
| View own articles and status | yes | no |
| Edit and resubmit own pending/rejected article | yes | no |
| Review queue, approve, reject | no | yes |
| Read published (approved) articles | yes | yes |
| Read another user's unapproved article | no (404) | yes |

### Approval rule (critical)
```
Contributor submits -> PENDING -> Admin approves -> APPROVED (published)
                                -> Admin rejects  -> REJECTED (hidden, reason shown to author)
Author edits a rejected article -> back to PENDING
```
1. Status is never read from the request body; new articles are always `PENDING`.
2. `GET /api/articles/published` returns `status = APPROVED` only.
3. Non-approved articles return 404 to everyone except the author and admins.
4. Approve/reject are ADMIN-only and only work on `PENDING` articles (otherwise 409).
5. Approved articles are locked from editing.
6. Public registration always creates a CONTRIBUTOR; the role is read from the database on each request.

## API endpoints
Base: `/api`. Every route except `register`, `login` and `health` needs `Authorization: Bearer <token>`.

| Method | Endpoint | Role | Description |
|---|---|---|---|
| GET | `/health` | public | API + database check |
| POST | `/auth/register` | public | Sign up `{name,email,password}` -> `{token,user}` |
| POST | `/auth/login` | public | Log in `{email,password}` -> `{token,user}` |
| GET | `/auth/me` | any | Current user |
| POST | `/articles` | CONTRIBUTOR | Create `{title,content}` -> `PENDING` |
| GET | `/articles/mine` | CONTRIBUTOR | Own articles with status |
| PUT | `/articles/:id` | CONTRIBUTOR (owner) | Edit and resubmit |
| GET | `/articles/review?status=PENDING\|APPROVED\|REJECTED\|ALL` | ADMIN | Review queue |
| PATCH | `/articles/:id/approve` | ADMIN | Approve and publish |
| PATCH | `/articles/:id/reject` | ADMIN | Reject, optional `{reason}` |
| GET | `/articles/published` | any logged-in | Approved articles only |
| GET | `/articles/:id` | any logged-in | Approved, or own/admin only |

Status codes: 400 validation, 401 no/invalid token, 403 wrong role, 404 not found/hidden, 409 conflict.

## Database schema

**users**: `id` (PK), `name`, `email` (unique), `passwordHash`, `role` (CONTRIBUTOR | ADMIN), `createdAt`, `updatedAt`

**articles**: `id` (PK), `title`, `content`, `status` (PENDING | APPROVED | REJECTED, default PENDING), `rejectionReason`,
`authorId` (FK users.id), `reviewedById` (FK users.id), `reviewedAt`, `publishedAt`, `createdAt`, `updatedAt`

Tables are created automatically on first start.

## Run locally
Requires Node.js 18+ (no database install needed).

```bash
npm install
npm run setup     # creates .env with a generated JWT_SECRET
npm run seed      # optional demo data
npm run dev       # http://localhost:5000/api
```

Default admin (created on first start from `.env`): `admin@kb.com` / `Admin@123`
Demo contributor (after `npm run seed`): `contributor@kb.com` / `Contrib@123`

Run tests: `npm test` (11 end-to-end API tests)

### Environment variables (`.env`)
| Variable | Purpose |
|---|---|
| `PORT` | API port (default 5000) |
| `CLIENT_URL` | Allowed frontend origin(s), comma separated |
| `JWT_SECRET` | Token signing secret (required) |
| `JWT_EXPIRES_IN` | Token lifetime, e.g. `1d` |
| `DATABASE_URL` | PostgreSQL URL; empty = local SQLite file |
| `DB_SSL` | `true` if the hosted PostgreSQL needs SSL |
| `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin created on first start |

## Deploy on Render
1. Create a **PostgreSQL** database on Render and copy the Internal Database URL.
2. New **Web Service** from this repo: Build `npm install`, Start `npm start`.
3. Environment: `NODE_ENV=production`, `DATABASE_URL`, `JWT_SECRET`, `CLIENT_URL` (your frontend URL, no trailing slash), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` (add `DB_SSL=true` for external DB URLs like Neon/Supabase).
4. Open `https://<service>.onrender.com/api/health` and confirm `"database":"connected"`.

## Folder structure
```
src/
  config/db.js        database connection (PostgreSQL / SQLite)
  models/             User, Article
  middleware/         JWT auth, role check, error handler
  controllers/        authController, articleController
  routes/             authRoutes, articleRoutes
  app.js server.js bootstrap.js seed.js
tests/workflow.test.js
scripts/setup-env.js
```
