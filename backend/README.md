# Content Publishing Workflow System (FSD-28) - Backend

This is the **backend** repository (REST API). The React frontend is in a separate repository: _add frontend repo link_.

## Project overview
Authors write content; editors review it and either publish or reject it. Once content is **PUBLISHED** it is locked: every edit, delete, or re-review attempt is rejected by the API (HTTP 403). All data lives in MongoDB and every API response is read from the database.

**Workflow:** `DRAFT → SUBMITTED → PUBLISHED` or `SUBMITTED → REJECTED → (author edits) → DRAFT`

## Tech stack
- Backend: Node.js, Express, MongoDB (Mongoose), JWT, bcryptjs
- Frontend: React 18, Vite, React Router
- Config: environment variables (`.env`)

## User roles and permissions
| Action | AUTHOR | EDITOR |
|---|---|---|
| Register / log in | ✔ | ✔ |
| Create draft | ✔ | ✘ |
| View own content and status | ✔ | ✘ |
| Edit / delete own DRAFT or REJECTED content | ✔ | ✘ |
| Submit draft for review | ✔ | ✘ |
| View submitted / reviewed content | ✘ | ✔ |
| Publish or reject SUBMITTED content | ✘ | ✔ |
| Edit PUBLISHED content | ✘ | ✘ (always rejected) |

## How immutability is enforced (3 layers)
1. **Route checks:** `PUT`, `DELETE`, `submit`, `publish`, `reject` all return `403 "Published content cannot be modified"` when the stored status is `PUBLISHED`.
2. **Atomic transitions:** publish/reject/submit use `findOneAndUpdate` with a status filter (e.g. only `SUBMITTED` can be published), so there are no race conditions.
3. **Model hooks:** Mongoose `pre('save')`, `pre('findOneAndUpdate')`, `pre('updateOne')` and delete hooks refuse writes to a published document even if a route forgets the check.

## API endpoints
Base path: `/api`. All `/content` routes need `Authorization: Bearer <token>`.

| Method | Endpoint | Role | Description |
|---|---|---|---|
| POST | `/auth/register` | public | `{name,email,password,role}` → token + user |
| POST | `/auth/login` | public | `{email,password}` → token + user |
| GET | `/auth/me` | any | Current user |
| POST | `/content` | AUTHOR | Create draft `{title, body}` |
| GET | `/content/mine` | AUTHOR | Own content with live status |
| PUT | `/content/:id` | AUTHOR | Edit own DRAFT/REJECTED. `403` if PUBLISHED |
| POST | `/content/:id/submit` | AUTHOR | DRAFT → SUBMITTED |
| DELETE | `/content/:id` | AUTHOR | Delete own non-published content |
| GET | `/content?status=SUBMITTED\|PUBLISHED\|REJECTED\|ALL` | EDITOR | Review queue |
| POST | `/content/:id/publish` | EDITOR | SUBMITTED → PUBLISHED |
| POST | `/content/:id/reject` | EDITOR | SUBMITTED → REJECTED, optional `{reason}` |
| GET | `/content/:id` | owner / EDITOR | Single item |

Error codes: `400` validation, `401` missing/invalid token, `403` wrong role or published content, `404` not found, `409` invalid state transition.

## Database schema
**users:** `name`, `email` (unique), `password` (bcrypt hash), `role` (`AUTHOR|EDITOR`), timestamps

**contents:** `title`, `body`, `status` (`DRAFT|SUBMITTED|PUBLISHED|REJECTED`), `author` (ref users), `reviewedBy` (ref users), `reviewedAt`, `rejectionReason`, `publishedAt`, timestamps

## Run locally
Prerequisites: Node 18+ and a MongoDB URI (local or Atlas).

```bash
cp .env.example .env      # Windows cmd: copy .env.example .env
# fill MONGO_URI and JWT_SECRET in .env
npm install
npm run dev               # http://localhost:5000
```

Environment variables: `PORT`, `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_URL` (frontend URL for CORS).

## Deployment (Render)
- Database: MongoDB Atlas, Network Access `0.0.0.0/0`.
- Render Web Service: build `npm install`, start `npm start`.
- Set env vars `MONGO_URI`, `JWT_SECRET`, `JWT_EXPIRES_IN`, `CLIENT_URL` (the deployed frontend URL).

## Live links
- Backend:'<https://content-workflow-backend-5xso.onrender.com>'
- Frontend:'<https://content-workflow-frontend.vercel.app>'
- Frontend repository: '<https://github.com/vikash-vlr/Content-workflow-frontend>'
