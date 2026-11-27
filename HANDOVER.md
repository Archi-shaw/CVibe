# Handover

State of the repository at the end of the feature-completion pass (28 November 2026). Every claim
below was produced by running the code in this pass. The feature-by-feature evidence is in
[`FEATURE_STATUS.md`](FEATURE_STATUS.md); the previous pass's audit is in
[`docs/AUDIT_REPORT.md`](docs/AUDIT_REPORT.md).

## Verified state

| Check | Result |
|---|---|
| Backend tests (`cd backend && npm test`, real MongoDB 8.0) | **140 passed, 0 failed** (72 at the start of the feature pass; 6 added in release preparation) |
| End-to-end tests (`npm run test:e2e`, Playwright 1.65, Google Chrome 158, production build) | **29 passed** in the final run. Four full runs this pass: two fully green; one had one failure whose details were not captured (the empty-states test; suspected the 300/min API limit, now raised for E2E with `RATE_LIMIT_API`); one exposed a real bug (a second `<main>` landmark in the portfolio preview), fixed. |
| Frontend lint (`npm run lint`) | 0 problems |
| Frontend build (`npm run build`, SPA + PDF template bundle) | Succeeds (main chunk 388 kB, 123 kB gzipped) |
| `npm audit` (backend, frontend, root) | 0 vulnerabilities in each |
| Production start (`NODE_ENV=production SERVE_FRONTEND=true`, local MongoDB) | Starts, health check OK, CSP/HSTS/frame headers set, SPA served |
| `npm run ai:check`, `email:test`, `eval:semantic`, `test:live` without credentials | Each stops with a clear message and a non-zero exit, or skips with the reason; nothing is sent |
| Real Anthropic API call | **Not made**: no `ANTHROPIC_API_KEY` in this environment |
| Real Voyage AI (embeddings) call | **Not made**: no `VOYAGE_API_KEY` |
| Real SMTP delivery | **Not made**: no SMTP server. Mail is tested through nodemailer with capturing transports. |
| Public deployment | **Not done** |

## Security: tracked secrets and files

The GitHub repository is **public**. `backend/.env` (MongoDB Atlas credentials and `JWT_SECRET`;
the same values were committed even earlier as `backened/.env` in `28e7998`), `backend/node_modules/`
and user photos in `backend/uploads/` were committed in the past.

**Git state, verified 28 November 2026** (`git ls-remote origin`, not just the local tracking ref):

| Commit | Author/date | What it did | On GitHub |
|---|---|---|---|
| `85ac7ba` "updated" | Archi Shaw, 27 Nov 2026 20:51 IST | Removes the 2,125 tracked files (backend/.env, node_modules, uploads): deletions only | Yes |
| `313e680` "updated" | Archi Shaw, 27 Nov 2026 20:53 IST | Adds most of the feature work (275 files) | Yes, `origin/main` = `313e680` |

Both commits were made and pushed by the repository owner. The agent sessions never ran `git
add`, `commit` or `push` (checked in the session transcript). Earlier documents said the
untracking was "staged, not committed"; that was true when they were written and is now out of
date. No env file, `node_modules`, upload, build output or key is tracked now; a pattern scan of
tracked files found only fake test keys. The local `backend/.env`, `backend/uploads/` and
`node_modules/` are kept. The files remain in history.

**What still has to happen (owner):**

1. **Rotate the MongoDB Atlas database user's password and `JWT_SECRET`.** Anyone who has cloned
   or viewed the public repository can have them. Rotating `JWT_SECRET` signs everyone out.
2. Optional: purge the files from history with `git filter-repo` and force-push. That rewrites
   history for every clone, so it was not done. Steps: [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

Nothing was committed or pushed by the agent. The working tree has uncommitted changes (the rest of
the feature work and the release preparation).

## Changes in this pass

**Implemented**

* **Real Anthropic integration hardening:** model check against the Models API at startup and with
  `npm run ai:check`; truncation retry with a larger budget; error messages for bad credentials,
  unknown models and an unreachable API; the client pinned to `AI_BASE_URL` (environment
  `ANTHROPIC_BASE_URL`/`ANTHROPIC_AUTH_TOKEN` are ignored); structured resume context without
  contact details. Tested through the real SDK against a stubbed network; `npm run test:live` for
  real checks.
* **AI features:** a deeper analyzer review (strengths, weaknesses, missing information, summary,
  experience and project feedback, rewrites, prioritized recommendations); a professional-summary
  generator (role families, three variants with evidence); a rewrite assistant (seven modes, four
  tones, verb suggestions, remaining writing issues).
* **Semantic matching:** evidence limited to experience, projects, research and volunteer bullets
  with contact details redacted; per-responsibility reason and thresholds in the report and UI; a
  64-pair labeled dataset with a hash-based split, TP/FP/TN/FN, precision, recall, F1 and suggested
  thresholds (`npm run eval:semantic`).
* **Email reminders:** preferences (interviews, follow-ups, lead time, immediate or daily digest at
  a local hour), delivery log, failure pause, startup SMTP checks, admin email panel with a test
  email that can only go to `SMTP_TEST_TO`, `npm run email:test`.
* **OCR** for scanned and mixed PDFs (Tesseract in a worker thread, page limit, timeout, queue,
  confidence warnings).
* **Server-side PDF** for all three templates (React SSR bundle + headless Chrome via
  `playwright-core`), with download, preview and the browser print fallback.
* **Moderation:** reports on posts, comments and users with categories; a moderation queue and
  review panel; hide, restore, dismiss, resolve and suspend; an audit log; account suspension.
* **Contact inbox:** search, filters, read/unread, archive, response status, notes.
* **Kanban drag and drop** with mouse, touch and keyboard, revert on failure.
* **Version comparison:** structured diff (summary words, skills, sections, entries, bullets),
  restore, duplicate, preview and linking a version to an application.
* **Resume A/B testing** with Wilson intervals, Fisher's exact test and a minimum sample.
* **Soft skills** (linked to resume entries, radar chart) and a **self-reported personality
  snapshot**, each with its own portfolio switch.
* Playwright: 12 new tests, including journeys A–E; test stand-ins for AI, embeddings and SMTP
  (`e2e/fake-providers.js`, loaded only when `E2E_FAKES=1`). Backend: 62 new tests.

**Bugs found and fixed**

* The contact inbox did not mark a message read when it was opened.
* The PDF endpoint would have been served under the SPA's CSP (`object-src 'none'`), which keeps
  Chrome's built-in viewer from showing the inline preview in production.
* PDF file names could contain runs of hyphens.
* The server log said "AI features stay off" when the model check had not run.
* The portfolio preview inside the app rendered a second `<main>` landmark (also in the recruiter
  modal).
* The career-profile page called API paths that did not exist.
* Failed password-reset and contact-forwarding emails logged the SMTP error message, which can
  include the recipient's address; they now log an error code.

## Release preparation (28 November 2026)

* **Docker:** `Dockerfile` (Node 22.23.5, Debian Chromium, Liberation/DejaVu fonts, tini,
  non-root user) and `.dockerignore` (no env files, uploads, `node_modules` or `.git` in the build
  context). Built and run locally: sign-up, server PDFs in all three templates (fonts resolve to
  Liberation Sans/Serif), OCR (confidence 92), health check, HSTS, SPA deep links. Memory: about
  310 MB idle, 540 MB peak under four concurrent PDFs plus a 3-page OCR; killed at a 512 MB limit,
  fine at 1 GB and 2 GB; 380 MB peak at 512 MB with `PDF_ENABLED=false`.
* **Render:** `render.yaml` now uses the Docker image on plan `1c-2g`; `render.native.yaml` is the
  512 MB alternative without Chromium. Plan IDs, Docker fields, `PORT` and auto-deploy behavior
  were checked against Render's documentation; nothing was deployed.
* **Bug found:** the old Render build (`npm run install:all && npm run build` with
  `NODE_ENV=production`) skips the frontend's devDependencies, so Vite is missing and the build
  fails. Reproduced in a clean copy. `install:all` now passes `--include=dev` to the frontend, and
  the native Blueprint uses `npm ci` with the same flag (verified in a clean copy).
* **Bug found:** a resume entry with very many bullets moved to the next page whole, leaving page 1
  nearly empty (seen in the container PDFs). Entries with more than 8 bullets may now split between
  bullets, with the title kept with its first bullet; shorter entries still never split. Tested.
* **Configuration checks:** `backend/config/checks.js`, used at startup (in production, an error
  such as the example `JWT_SECRET` stops the server) and by `npm run check:env` (variable report
  without values; `--connect` pings MongoDB).
* **Docs:** [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) (rotation, Render, smoke test), README.
* **Final checks:** backend 140/140, E2E 29/29, lint clean, `npm audit` 0 in all three packages.
  Not done: an OS-level vulnerability scan of the image (no scanner installed).

## Changes to existing behavior (intentional, all passes)

* **New this pass:** scanned PDFs are read with OCR instead of being rejected.
* **New this pass:** the editor's export button is now "Download PDF" (server) with "Print / Save
  as PDF" as the fallback; it was a single "Export PDF" print button.
* **New this pass:** suspended accounts cannot sign in (`403 ACCOUNT_SUSPENDED`) and their sessions
  end.
* **New this pass:** contact messages use read, archived and response status instead of
  `status: new | resolved`. Messages stored before this pass appear as unread and pending (their
  old `status` is ignored, not migrated).
* **New this pass:** content reports are stored as `Report` documents with a category. Existing
  embedded reports still count towards the auto-hide threshold.
* **New this pass:** `GET /api/resumes/:id/versions/compare` also returns a `structured` diff;
  the existing fields are unchanged.
* **New this pass:** recruiters cannot search for, view or invite candidates until an admin
  verifies their employer. Existing recruiter accounts start as "unverified".
* **New this pass:** job matches created now carry `methodVersion: '1.1'`. Saved reports keep
  their original version and are not recalculated.
* The API path `/api/resume` became `/api/resumes`; the old path returns a 308 redirect.
* Auth uses an HttpOnly cookie plus CSRF instead of a `localStorage` Bearer token. Bearer headers
  still work for API clients.
* `npm start` in `backend` runs `node server.js`; `npm run dev` uses nodemon.
* The frontend API URL is same-origin by default, or `VITE_API_URL` when set.
* Old resumes are migrated on first open; template ids `01`/`02`/`03` map to
  modern/minimal/academic.
* The step-by-step form pages were replaced by a generic section editor with the same file layout.
* New uploads go to GridFS. Legacy files in `backend/uploads/` are still served at `/uploads/*`.

## Environment

`MONGODB_URL` and `JWT_SECRET` are required; everything else is optional and documented in
`backend/.env.example` and the README: `ANTHROPIC_API_KEY` and `AI_*` (AI), `VOYAGE_API_KEY`,
`EMBEDDINGS_*` and `SEMANTIC_*` (semantic alignment), `SMTP_*`, `MAIL_FROM`, `CONTACT_INBOX`,
`SMTP_TEST_TO` and `REMINDER_INTERVAL_MINUTES` (email), `OCR_*`, `PDF_*` (needs Chrome on the
server), deployment settings (`APP_URL`, `CORS_ORIGINS`, `COOKIE_SAMESITE`, `SERVE_FRONTEND`,
`TRUST_PROXY`) and, for test environments only, `RATE_LIMIT_API` and `RATE_LIMIT_AUTH`.

## Picking this up

```bash
npm run install:all
cp backend/.env.example backend/.env           # then fill in MONGODB_URL and JWT_SECRET
cd backend && MONGODB_TEST_URL=mongodb://127.0.0.1:27017 npm test
cd .. && npm install && npm run test:e2e        # needs a local MongoDB and Google Chrome
```

Once credentials are set (in `backend/`): `npm run ai:check`, `npm run email:test`,
`npm run test:live`, then `npm run eval:semantic` to calibrate the semantic thresholds.
