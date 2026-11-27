# CVibe

**Your AI-powered career companion.** Build better resumes, understand how well they fit a job,
optimize applications honestly, and manage your whole job search in one place.

CVibe combines a resume builder with explainable job matching, factual AI writing help, versioned
resumes, an application tracker and career analytics. Scores are transparent and deterministic.
AI is optional, always labeled, and never invents experience.

## Features

- **Resume builder.** 12 section types plus custom sections; add, remove, reorder and hide;
  autosave with offline draft recovery; three ATS-friendly templates (Minimal Professional, Modern
  Technical, Academic/Research); live preview identical to the PDF export.
- **Import.** Upload a PDF or DOCX, review the extracted sections, edit, then save. Optional AI
  structuring.
- **Resume analyzer.** A 100-point score built from documented checks (completeness, impact,
  language, ATS readability, skill evidence), each with a reason and a fix. Optional AI qualitative
  review.
- **Live writing feedback.** Weak verbs, passive voice, filler, buzzwords, long sentences and
  repetition, flagged as you type.
- **Job matcher.** Paste or upload a job description. CVibe extracts required and preferred skills,
  experience (including skill-specific years such as "5+ years with Python"), education and
  keywords, then shows an explainable compatibility report: matched, partial and missing skills,
  gaps, projects to highlight, and suggested edits. With a Voyage AI key, an optional semantic
  component compares each job responsibility with your closest bullet using embeddings.
- **AI writing assistant.** Bullet points in six styles, cover letters in five tones (regenerate
  any section), and framing for career breaks and side projects. Every number or technology the AI
  adds that your own input doesn't support is flagged for you to verify.
- **Version control.** Immutable named snapshots you can compare line by line, restore (with an
  automatic backup) and link to applications.
- **Application tracker.** Kanban and table views, 8 statuses with history, interview and follow-up
  reminders (in-app, plus opt-in email when SMTP is configured), linked resume version and cover
  letter.
- **Analytics.** Funnel rates, activity, skill gap trends, score history, and resume A/B outcomes,
  all computed from your own data.
- **Portfolio.** Generate a personal site from a resume and publish it at `/p/your-name`.
- **Community and recruiter mode.** Anonymous resume feedback with moderation. Opt-in recruiter
  discovery of public portfolios, with interview invitations. Recruiters must have their employer
  verified by an admin before they can search for or contact anyone.
- **Admin console.** Employer verification queue (with an email-domain signal), community
  moderation, and the contact inbox.
- **Privacy.** HttpOnly cookie sessions, CSRF protection, per-user isolation, data export, and full
  account deletion.

The complete status table is in [`FEATURE_STATUS.md`](FEATURE_STATUS.md).

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 7, Tailwind CSS 4, React Router 7, axios, react-hot-toast, react-to-print, react-icons |
| Backend | Node.js ≥ 22.12, Express 5, Mongoose 8 (MongoDB), zod, helmet, express-rate-limit, cookie-parser, bcrypt, jsonwebtoken, multer (memory), pdf-parse v2, mammoth, nodemailer |
| AI | Anthropic Claude via `@anthropic-ai/sdk` (default model `claude-opus-5-5`), structured outputs validated with zod |
| Shared | `shared/`: dependency-free ES modules for scoring, matching and writing analysis, used by both tiers |
| Storage | MongoDB, including GridFS for images |
| Tests | `node:test` + supertest against a real MongoDB |

Architecture, the security model and the data model are described in
[`ARCHITECTURE.md`](ARCHITECTURE.md). The scoring method is in
[`docs/SCORING.md`](docs/SCORING.md).

## Prerequisites

- Node.js **22.12 or newer**. The backend uses `require()` on the ES modules in `shared/`.
- MongoDB 6+ (MongoDB Atlas or a local `mongod`).
- Optional: an Anthropic API key (AI features) and an SMTP account (password-reset emails).

## Installation

```bash
npm run install:all
```

This installs dependencies for the backend and the frontend. You can also run `npm install` in
`backend/` and `frontend/vite-project/` separately.

## Environment configuration

```bash
cp backend/.env.example backend/.env
```

Then edit `backend/.env`. Never commit it.

| Variable | Required | Purpose |
|---|---|---|
| `MONGODB_URL` | yes | MongoDB connection string |
| `JWT_SECRET` | yes | Session signing secret (32+ random characters) |
| `PORT` | no | API port (default 8000) |
| `APP_URL` | no | Frontend URL used in reset emails |
| `CORS_ORIGINS` | no | Allowed browser origins (comma-separated) |
| `COOKIE_SAMESITE` / `COOKIE_SECURE` / `TRUST_PROXY` | no | Cookie and proxy settings for deployment |
| `SERVE_FRONTEND` | no | `true` makes the API also serve the built SPA |
| `ANTHROPIC_API_KEY` | no | Enables AI features. Without it, AI endpoints return `503 AI_NOT_CONFIGURED` and the UI explains why. |
| `AI_MODEL`, `AI_TIMEOUT_MS`, `AI_MAX_RETRIES`, `AI_REFUSAL_FALLBACK`, `AI_DISABLED` | no | AI tuning |
| `VOYAGE_API_KEY` | no | Enables the semantic responsibility-alignment component of job matching. Without it that component is left out and the rest of the score is unchanged. |
| `EMBEDDINGS_MODEL`, `EMBEDDINGS_TIMEOUT_MS`, `EMBEDDINGS_DISABLED`, `SEMANTIC_STRONG`, `SEMANTIC_PARTIAL` | no | Embedding tuning (default model `voyage-4-lite`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, `MAIL_FROM`, `CONTACT_INBOX` | no | Email: password reset, contact forwarding, reminders |
| `REMINDER_INTERVAL_MINUTES` | no | How often the opt-in email reminder sweep runs (default 60, `0` disables) |

The frontend needs no configuration in development. `frontend/vite-project/.env.example` documents
`VITE_API_URL`, which is only needed for split deployments.

**External services and credentials:**

| Service | Needed for |
|---|---|
| MongoDB (Atlas or local) | Required |
| Anthropic API key | AI features |
| Voyage AI API key | Semantic responsibility alignment in job matching |
| SMTP provider | Password-reset, contact and reminder emails |

## Database setup

There are no migrations to run. Mongoose creates collections and indexes on first use. Documents
from the original app are migrated automatically the first time each resume is opened.

To create a local demo account (refuses to run in production):

```bash
cd backend && npm run seed:demo
```

To make an account an admin (there is no self-service way to become one):

```bash
cd backend && npm run set-role -- you@example.com admin
```

## Running locally

Start the API:

```bash
cd backend && npm run dev
```

Start the frontend in a second terminal:

```bash
cd frontend/vite-project && npm start
```

Open http://localhost:5173. Vite proxies `/api` to `http://localhost:8000`, so the browser sees a
single origin and the HttpOnly session cookie just works.

## Testing

The backend tests need a MongoDB. Each test file creates and drops its own temporary database.
Never point the tests at production.

```bash
cd backend && MONGODB_TEST_URL=mongodb://127.0.0.1:27017 npm test
```

Run lint and a production build for the frontend:

```bash
cd frontend/vite-project && npm run lint && npm run build
```

There are 72 backend tests, covering:

- auth: register, login, logout, CSRF, reset, profile, deletion
- resume CRUD, autosave payloads, validation, duplication, legacy migration
- versions: snapshot, compare, restore, duplicate
- PDF/DOCX parsing and rejection of bad files
- job extraction and matching
- the resume analyzer
- applications, analytics, cover letters, portfolio publishing
- **cross-user ownership restrictions**
- recruiter visibility, employer verification, the admin console, community redaction and
  moderation (report, hide, restore)
- the AI layer with a mock provider: no fake output without a key, validation, repair retry,
  error mapping, caching, prompt-injection neutralization, flagging of unsupported numbers and
  technologies
- the embedding layer: the Voyage HTTP client against the documented request/response shape (with
  `fetch` stubbed), alignment scoring, and graceful degradation when the provider fails
- email reminders through nodemailer with a capturing transport: opt-in, 24-hour window, digest,
  no duplicates, re-arming on reschedule, retry after a failed send
- HTTP hardening (client errors keep their 4xx status)
- the shared engines, including look-alike skills ("go to market", "React Native", "R&D")

**End-to-end tests (Playwright, 17 tests).** They run against the production build in
single-service mode (CSP, secure cookies and rate limits on) with the locally installed Google
Chrome, on port 8090 and a throwaway `cvibe_e2e` database that is dropped at the start of each run:

```bash
npm install
npm run test:e2e
```

They cover sign-up, sign-in and return-to-page, session cookies, CSRF, security headers and
caching, PDF import and review, autosave across reload, recovery of edits made during a server
outage, the three templates, the PDF export (the printed document is rendered to a PDF and checked
for one page of selectable text), job matching, application tracking with status history,
analytics, portfolio publishing with anonymous viewing, recruiter verification and admin approval,
empty states, mobile layout at 375px and dark mode. Every test fails on a console error, an
uncaught page error or an unexpected HTTP error. Set `E2E_MONGODB_URL` to use another MongoDB.

AI features have **not** been run against the live Anthropic API, and embeddings have not been run
against the live Voyage API, because no keys were available in this environment. Set the keys and
try each AI action to verify; `npm run eval:semantic` (in `backend/`) checks the embedding model
on labeled examples and suggests similarity thresholds.

## Deployment

**Recommended: a single service.** The API serves the built frontend from the same origin. A
blueprint for Render is provided in [`render.yaml`](render.yaml). Build and start with:

```bash
npm run install:all && npm run build
```

```bash
NODE_ENV=production SERVE_FRONTEND=true TRUST_PROXY=1 npm start
```

Set `MONGODB_URL`, `JWT_SECRET`, `APP_URL`, `CORS_ORIGINS` and (optionally) `ANTHROPIC_API_KEY`,
`VOYAGE_API_KEY` and SMTP in the host's secret settings. The health check is `GET /api/health`.
Run a single instance, or keep `REMINDER_INTERVAL_MINUTES` on just one: reminders are claimed
atomically, so several instances never send duplicates, but one sweep is enough.

**Split deployment** (static frontend plus separate API): build the frontend with
`VITE_API_URL=https://your-api`, and set the API's `CORS_ORIGINS` to the frontend origin with
`COOKIE_SAMESITE=none` over HTTPS. Browsers that block third-party cookies may break this setup,
so prefer the single-service approach or put both on the same site.

## Security note for this repository

`backend/.env` (MongoDB credentials and `JWT_SECRET`), `backend/node_modules` and user-uploaded
images in `backend/uploads/` were committed to this public repository's history. They are now
untracked (`git rm --cached`, staged but not yet committed) and ignored, and local copies are kept.
**Untracking does not remove them from history: rotate the MongoDB password and `JWT_SECRET`.**
Removing them from history would need `git filter-repo` and a force push. Details are in
[`docs/AUDIT_REPORT.md`](docs/AUDIT_REPORT.md).

## Project documents

| Document | Contents |
|---|---|
| [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) | Original audit, decisions, phases, next steps |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | System design, security, data model, AI layer |
| [`FEATURE_STATUS.md`](FEATURE_STATUS.md) | Implemented, tested and configuration-dependent features |
| [`HANDOVER.md`](HANDOVER.md) | Verified repository state, test results, behavior changes |
| [`docs/SCORING.md`](docs/SCORING.md) | Resume score and job-match methodology |
| [`docs/AUDIT_REPORT.md`](docs/AUDIT_REPORT.md) | Final audit, security cleanup, test results and release readiness |
