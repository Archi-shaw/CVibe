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
- **PDF export.** Server-side PDFs rendered from the same React templates by headless Chrome (A4 or
  Letter, multi-page, selectable text), with download, in-app preview, and the browser's Print /
  Save as PDF as a fallback when the server has no Chrome.
- **Import.** Upload a PDF or DOCX, review the extracted sections, edit, then save. Scanned
  (image-only) PDFs are read with OCR (Tesseract, on the server, no external service), with a
  warning when the text is hard to read. Optional AI structuring.
- **Resume analyzer.** A 100-point score built from documented checks (completeness, impact,
  language, ATS readability, skill evidence), each with a reason and a fix. Optional AI review:
  strengths, weaknesses, missing information, summary, experience and project feedback, rewrites
  and prioritized recommendations.
- **Live writing feedback.** Weak verbs, passive voice, filler, buzzwords, long sentences and
  repetition, flagged as you type.
- **Job matcher.** Paste or upload a job description. CVibe extracts required and preferred skills,
  experience (including skill-specific years such as "5+ years with Python"), education and
  keywords, then shows an explainable compatibility report: matched, partial and missing skills,
  gaps, projects to highlight, and suggested edits. With a Voyage AI key, a semantic component
  compares each job responsibility with your closest experience or project bullet and shows which
  responsibilities are supported, weakly supported or missing, and why.
- **AI writing assistant.** Professional summaries for a target role (three variants, each with
  the resume evidence it uses), a rewrite assistant (clarity, concise, impact, tone, grammar,
  stronger verbs), bullet points in six styles, cover letters in five tones (regenerate any
  section), and framing for career breaks and side projects. Suggestions are shown for review and
  never change the resume until you accept them. Every number or technology the AI adds that your
  own input doesn't support is flagged for you to verify.
- **Version control.** Immutable named snapshots. Compare any two side by side: summary word diff,
  added and removed skills, sections, entries and bullets (modified bullets are paired with their
  originals), plus a full text diff. Restore (with an automatic backup), duplicate, preview, and
  link a version to an application.
- **Application tracker.** Kanban board with drag and drop (mouse, touch, and Alt + arrow keys),
  table view, 8 statuses with history; a failed move puts the card back and says so. Interview and
  follow-up reminders in the app, plus opt-in email reminders (immediately or as a daily digest at
  your local hour) when SMTP is configured.
- **Resume A/B testing.** Compare two versions on response, interview and offer rates from your
  recorded applications, with 95% ranges and Fisher's exact test. No winner is declared below 10
  submitted applications per version or without a significant difference.
- **Analytics.** Funnel rates, activity, skill gap trends and score history, all computed from your
  own data.
- **Soft skills and personality.** Rate your soft skills, add examples, link each one to entries on
  your resumes, and see a radar chart. Optionally record results you got from MBTI, Big Five or
  other assessments. Both are self-reported, never inferred by CVibe, and each has its own switch
  for the portfolio (off by default for personality).
- **Portfolio.** Generate a personal site from a resume and publish it at `/p/your-name`.
- **Community and recruiter mode.** Anonymous resume feedback. Opt-in recruiter discovery of public
  portfolios, with interview invitations. Recruiters must have their employer verified by an admin
  before they can search for or contact anyone. Posts, comments and recruiters (from an invitation)
  can be reported.
- **Admin console.** Employer verification queue (with an email-domain signal); a moderation queue
  with the reported content, every report and the action history (hide, restore, dismiss, resolve,
  suspend the author); a contact inbox with search, filters, read/unread, archive, response status
  and notes; and an email panel (SMTP status, test email, reminder sweep).
- **Privacy.** HttpOnly cookie sessions, CSRF protection, per-user isolation, data export, and full
  account deletion.

The complete status table is in [`FEATURE_STATUS.md`](FEATURE_STATUS.md).

## Technology stack

| Layer | Technology |
|---|---|
| Frontend | React 19, Vite 7, Tailwind CSS 4, React Router 7, axios, react-hot-toast, react-to-print, react-icons |
| Backend | Node.js ≥ 22.12, Express 5, Mongoose 8 (MongoDB), zod, helmet, express-rate-limit, cookie-parser, bcrypt, jsonwebtoken, multer (memory), pdf-parse v2, mammoth, nodemailer, tesseract.js (OCR), playwright-core (server PDFs with the system Chrome) |
| AI | Anthropic Claude via `@anthropic-ai/sdk` (default model `claude-opus-5-5`), structured outputs validated with zod; Voyage AI embeddings over HTTPS (default `voyage-4-lite`) |
| Shared | `shared/`: dependency-free ES modules for scoring, matching and writing analysis, used by both tiers |
| Storage | MongoDB, including GridFS for images |
| Tests | `node:test` + supertest against a real MongoDB; Playwright with Google Chrome |

Architecture, the security model and the data model are described in
[`ARCHITECTURE.md`](ARCHITECTURE.md). The scoring method is in
[`docs/SCORING.md`](docs/SCORING.md).

## Prerequisites

- Node.js **22.12 or newer**. The backend uses `require()` on the ES modules in `shared/`.
- MongoDB 6+ (MongoDB Atlas or a local `mongod`).
- Optional: an Anthropic API key (AI features), a Voyage AI key (semantic matching), an SMTP
  account (emails), and Google Chrome or Chromium on the server (server-side PDFs; also used by
  the end-to-end tests).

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
| `AI_MODEL`, `AI_BASE_URL`, `AI_TIMEOUT_MS`, `AI_MAX_RETRIES`, `AI_REFUSAL_FALLBACK`, `AI_DISABLED` | no | AI tuning. The model is checked against the Models API at startup. `ANTHROPIC_BASE_URL` and `ANTHROPIC_AUTH_TOKEN` are ignored on purpose. |
| `VOYAGE_API_KEY` | no | Enables the semantic responsibility-alignment component of job matching. Without it that component is left out and the rest of the score is unchanged. |
| `EMBEDDINGS_MODEL`, `EMBEDDINGS_TIMEOUT_MS`, `EMBEDDINGS_DISABLED`, `SEMANTIC_STRONG`, `SEMANTIC_PARTIAL` | no | Embedding tuning (default model `voyage-4-lite`) |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_SECURE`, `MAIL_FROM`, `CONTACT_INBOX` | no | Email: password reset, contact forwarding, reminders. Checked at startup. |
| `SMTP_TEST_TO` | no | The only address test emails (admin button, `npm run email:test`) may go to |
| `REMINDER_INTERVAL_MINUTES` | no | How often the opt-in email reminder sweep runs (default 60, `0` disables) |
| `OCR_ENABLED`, `OCR_MAX_PAGES`, `OCR_TIMEOUT_MS`, `OCR_CONCURRENCY` | no | OCR for scanned PDFs (defaults: on, 5 pages, 90 s, 1 job at a time) |
| `PDF_ENABLED`, `PDF_CHROME_PATH`, `PDF_CHROME_NO_SANDBOX`, `PDF_TIMEOUT_MS`, `PDF_CONCURRENCY`, `PDF_SSR_BUNDLE` | no | Server-side PDF export. Without Chrome the editor falls back to browser printing. |
| `RATE_LIMIT_API`, `RATE_LIMIT_AUTH` | no | Test environments only: raise the per-address limits (defaults 300/min and 20 per 15 min) |

The frontend needs no configuration in development. `frontend/vite-project/.env.example` documents
`VITE_API_URL`, which is only needed for split deployments.

**External services and credentials:**

| Service | Needed for |
|---|---|
| MongoDB (Atlas or local) | Required |
| Anthropic API key | AI features |
| Voyage AI API key | Semantic responsibility alignment in job matching |
| SMTP provider | Password-reset, contact and reminder emails |
| Chrome or Chromium (installed on the server, not a service) | Server-side PDF export |

Check the credentials once they are set (in `backend/`):

```bash
npm run ai:check
```

```bash
npm run email:test
```

`ai:check` asks the Models API whether this key can use `AI_MODEL` (free, no generation).
`email:test` verifies the SMTP connection and sends one message to `SMTP_TEST_TO` only.
`npm run test:live` runs a few small real requests against each configured service and skips the
ones without a credential.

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

There are 140 backend tests, covering:

- auth: register, login, logout, CSRF, reset, profile, deletion, suspended accounts
- resume CRUD, autosave payloads, validation, duplication, legacy migration
- versions: snapshot, immutability, structured comparison, restore, duplicate, linking to applications
- PDF/DOCX parsing and rejection of bad files; OCR on real image-only PDFs (scanned, mixed,
  multi-page, page limit, timeout, disabled, blank, corrupted, and the API staying responsive)
- server-side PDFs: all templates and page sizes, multi-page flow, selectable text, filenames,
  ownership, headers
- job extraction and matching; semantic alignment scoring, evidence selection, redaction, and the
  evaluation metrics
- the resume analyzer
- applications, analytics, cover letters, portfolio publishing, resume A/B statistics
- soft skills, linked evidence and the personality snapshot, with the portfolio privacy switches
- **cross-user ownership restrictions**, including every endpoint added in this pass
- recruiter visibility, employer verification, the admin console, the contact inbox, reports and
  moderation actions with their history
- the AI layer: a mock provider for the tasks (no fake output without a key, validation, repair
  retry, caching, prompt-injection neutralization, no contact details in prompts, flagging of
  unsupported numbers and technologies), and the real Anthropic SDK against a stubbed network
  (request shape, structured outputs, retries, timeouts, refusals, truncation, model check)
- the Voyage HTTP client against the documented request/response shape (with `fetch` stubbed)
- email through nodemailer with a capturing transport: configuration checks, reminders (opt-in,
  lead times, daily digest at the local hour, no duplicates, re-arming, failure pause, delivery log)
- HTTP hardening (client errors keep their 4xx status) and the deployment configuration checks
- the shared engines, including look-alike skills ("go to market", "React Native", "R&D")

**End-to-end tests (Playwright, 29 tests).** They run against the production build in
single-service mode (CSP, secure cookies and rate limits on) with the locally installed Google
Chrome, on port 8090 and a throwaway `cvibe_e2e` database that is dropped at the start of each run:

```bash
npm install
npm run test:e2e
```

They cover sign-up, sign-in and return-to-page, session cookies, CSRF, security headers and
caching, PDF import and review, OCR of a scanned PDF, autosave across reload, recovery of edits
made during a server outage, the three templates, the browser and server PDF exports (checked for
pages, selectable text and a pixel comparison between the two), job matching with semantic
alignment, the AI review, summary and rewrite flows, application tracking with status history,
drag and drop with the mouse, touch and keyboard (including a failed save), version comparison,
A/B testing, an email reminder from settings to delivery, soft skills and personality with the
portfolio switches, analytics, portfolio publishing with anonymous viewing, recruiter verification
and admin approval, a community report handled in the moderation console, the contact inbox,
empty states, mobile layout at 375px and dark mode. Every test fails on a console error, an
uncaught page error or an unexpected HTTP error. Set `E2E_MONGODB_URL` to use another MongoDB.

**Test stand-ins.** The end-to-end server loads `e2e/fake-providers.js` (only when `E2E_FAKES=1`,
which only the Playwright config sets). It replaces Anthropic, Voyage and SMTP with local
stand-ins: generated text is tagged `[test model]`, embeddings are word counts, and emails go to a
file. These tests prove the screens and wiring, not the external services.

AI features have **not** been run against the live Anthropic API, embeddings have not been run
against the live Voyage API, and no email has been delivered through a real SMTP server, because no
credentials were available in this environment. After setting them, run `npm run ai:check`,
`npm run test:live` and `npm run email:test` (in `backend/`). `npm run eval:semantic` scores the
embedding model on 64 labeled pairs and suggests similarity thresholds (see
[`docs/SCORING.md`](docs/SCORING.md)).

## Deployment

**Before the first deployment, rotate the leaked MongoDB password and `JWT_SECRET`** (see the
security note below and [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md#1-rotate-the-leaked-credentials-first)).

CVibe deploys as **one service**: the API serves the built frontend from the same origin, so the
HttpOnly session cookie works with SameSite=Lax and no CORS setup is needed. The full guide,
including the production smoke-test checklist, is [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

**Render with Docker (recommended).** [`render.yaml`](render.yaml) builds the
[`Dockerfile`](Dockerfile): Node 22, the built app, and Chromium for server-side PDFs, running as
an unprivileged user. In the Render dashboard choose **New → Blueprint**, select this repository
and `render.yaml`, and enter `MONGODB_URL` (the rotated one), `APP_URL` and the optional keys when
prompted. Render generates `JWT_SECRET`. The plan is `1c-2g` (2 GB): measured locally, the image
uses about 310 MB idle and 540 MB at peak, and it was killed at a 512 MB limit under concurrent
PDF and OCR work.

**Render without Docker.** [`render.native.yaml`](render.native.yaml) (choose it as the Blueprint
Path) uses Render's Node runtime on the 512 MB plan. It has no Chromium, so `PDF_ENABLED=false`
and the editor offers the browser's **Print / Save as PDF** instead; everything else, OCR
included, works.

**Any Docker host:**

```bash
docker build -t cvibe .
```

```bash
docker run --rm -p 8000:8000 --env-file /path/to/production.env cvibe
```

Give the container at least 1 GB of memory. `NODE_ENV=production`, `SERVE_FRONTEND=true`,
`PDF_CHROME_PATH=/usr/bin/chromium` and `PDF_CHROME_NO_SANDBOX=true` are set in the image.
Chromium's own sandbox needs user namespaces, which container platforms usually block; the
renderer runs it offline with JavaScript disabled on HTML the app generated itself.

**Without Docker or Render:**

```bash
npm ci --prefix backend --omit=dev && npm ci --prefix frontend/vite-project --include=dev && npm run build
```

```bash
NODE_ENV=production SERVE_FRONTEND=true TRUST_PROXY=1 npm start
```

`npm run build` also builds the PDF template bundle (`frontend/vite-project/dist-ssr`). Server PDFs
need Chrome or Chromium on the host (`PDF_CHROME_PATH`); without it the editor falls back to
browser printing automatically.

**Configuration.** Required: `MONGODB_URL`, `JWT_SECRET` (32+ characters). Set `APP_URL` to the
public `https://` address and `TRUST_PROXY=1` behind a proxy. Everything else is optional (see
[Environment configuration](#environment-configuration)). Check a configuration with:

```bash
cd backend && npm run check:env
```

It lists which variables are set (never their values) with errors, warnings and notes; add
`-- --connect` to also ping MongoDB. In production the server refuses to start on a configuration
error, such as the example `JWT_SECRET` or `COOKIE_SAMESITE=none` without secure cookies, and
logs each warning. The health check is `GET /api/health`.

Run a single instance, or keep `REMINDER_INTERVAL_MINUTES` on just one: reminders are claimed
atomically, so several instances never send duplicates, but one sweep is enough. Rate limits and
caches are per instance.

**Split deployment** (static frontend plus separate API): build the frontend with
`VITE_API_URL=https://your-api`, and set the API's `CORS_ORIGINS` to the frontend origin with
`COOKIE_SAMESITE=none` over HTTPS. Browsers that block third-party cookies may break this setup,
so prefer the single-service approach or put both on the same site.

**Not yet done:** no live deployment of this version has been made or tested. The Docker image
was built and exercised locally only (sign-up, server PDFs in all three templates, OCR, health
check, memory limits).

## Security note for this repository

`backend/.env` (MongoDB credentials and `JWT_SECRET`, also committed earlier as `backened/.env`),
`backend/node_modules` and user-uploaded images in `backend/uploads/` were committed to this
public repository's history. They were untracked in commit `85ac7ba` (pushed to `origin/main`) and
are ignored, and local copies are kept. **Untracking does not remove them from history: rotate the
MongoDB password and `JWT_SECRET`.** Step-by-step instructions, and the optional history purge with
`git filter-repo`, are in [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

## Project documents

| Document | Contents |
|---|---|
| [`IMPLEMENTATION_PLAN.md`](IMPLEMENTATION_PLAN.md) | Original audit, decisions, phases, next steps |
| [`ARCHITECTURE.md`](ARCHITECTURE.md) | System design, security, data model, AI layer |
| [`FEATURE_STATUS.md`](FEATURE_STATUS.md) | Implemented, tested and configuration-dependent features |
| [`HANDOVER.md`](HANDOVER.md) | Verified repository state, test results, behavior changes |
| [`docs/SCORING.md`](docs/SCORING.md) | Resume score and job-match methodology |
| [`docs/AUDIT_REPORT.md`](docs/AUDIT_REPORT.md) | Final audit, security cleanup, test results and release readiness |
| [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) | Credential rotation, Render and Docker deployment, production smoke test |
