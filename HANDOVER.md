# Handover

State of the repository at the end of the release-hardening pass (26 November 2026). Every claim
below was produced by running the code in this pass; earlier handover claims were re-checked
rather than copied. The full audit, with findings and the release-readiness verdict, is in
[`docs/AUDIT_REPORT.md`](docs/AUDIT_REPORT.md).

## Verified state

| Check | Result |
|---|---|
| Backend tests (`cd backend && npm test`, real MongoDB 8) | **72 passed, 0 failed** (48 at the start of this pass, all of which still pass) |
| End-to-end tests (`npm run test:e2e`, Playwright 1.65, local Chrome 138, production build) | **17 passed** in the final run. Six full runs this session: five fully green; one had a single step stall on a loading screen while the machine's load average was about 20 from unrelated workloads, and it passed on the immediate rerun. Timeouts were not changed. |
| Frontend lint (`npm run lint`) | 0 problems |
| Frontend build (`npm run build`) | Succeeds (main chunk 383 kB, 122 kB gzipped) |
| `npm audit` (backend, frontend, root) | 0 vulnerabilities in each |
| Real Anthropic API call | **Not made**: no `ANTHROPIC_API_KEY` or `ant` profile in this environment |
| Real Voyage AI (embeddings) call | **Not made**: no `VOYAGE_API_KEY` |
| Real SMTP delivery | **Not made**: no SMTP server; mail is tested through nodemailer with a capturing transport |
| Public deployment | **Not done**. Production mode was tested locally (single service, `NODE_ENV=production`). |

## Security: tracked secrets and files

The GitHub repository is **public** (the GitHub API answers without authentication), and these
were committed:

| Path | Contents | Now |
|---|---|---|
| `backend/.env` (since the first commit, Aug 2025) | MongoDB Atlas connection string with credentials, `JWT_SECRET` | Untracked with `git rm --cached` (staged), ignored, local file kept and unchanged |
| `backend/node_modules/` (2,112 files) | Vendored dependencies | Untracked (staged), ignored, local folder kept |
| `backend/uploads/` (12 files) | User-uploaded profile photos and resume thumbnails (personal data) | Untracked (staged), ignored, local files kept (still served at `/uploads/*` for old resumes) |

No other environment files, keys or vendored folders are tracked. Values were never printed.

**What still has to happen (owner):**

1. **Rotate the MongoDB Atlas database user's password and `JWT_SECRET`.** Anyone who has cloned
   or viewed the public repository can have them. Rotating `JWT_SECRET` signs everyone out.
2. Commit the staged removals (nothing was committed or pushed in this pass).
3. Optional: purge the files from history with `git filter-repo` and force-push. That rewrites
   history for every clone, so it was not done.

## Changes in this pass

**Bugs fixed**

* Skill matching false positives: "React Native" counted as React, "R&D" as the R language, "Excel
  at…" as Microsoft Excel, "American Express" as Express.js, "spark curiosity" as Apache Spark,
  and "let's go" as Go.
* After sign-in or sign-up, the guest-route redirect raced the page's own redirect: recruiters
  landed on the job-seeker dashboard and "return to the page you were on" could be lost.
* Client errors raised by Express middleware (e.g. an unsupported request charset) returned 500
  and were logged as unhandled.
* Editing a recruiter's company would have overwritten the whole recruiter profile object.
* The match report claimed "meets the 5+ year requirement" next to a failed "5+ years with
  Python" check when the posting's only years figure was skill-specific.
* Suggestion priority badges stretched to the height of long suggestions.

**Implemented**

* Related-skill partial credit for skills built on one another (React Native → React, Next.js →
  React, TypeScript ↔ JavaScript, Django → Python, …).
* Skill-specific years ("5+ years with Python", alternatives with "or"), measured from the dated
  roles that mention the skill, shown in the report and scored.
* Optional semantic responsibility alignment with embeddings (Voyage AI via `fetch`), with
  per-item evidence, caching, timeouts, retries and graceful degradation, plus
  `npm run eval:semantic` to calibrate thresholds.
* A deterministic check that flags technologies in AI output that the user's input never
  mentions, alongside the existing check for invented numbers.
* Employer verification for recruiters, and an Admin console (verification queue with an
  email-domain signal, moderation, contact inbox). `npm run set-role` creates admins.
* Opt-in email reminders for interviews and follow-ups (atomic claim, digest, time zones).
* `GET /api/capabilities` (which optional integrations are configured).
* A Playwright E2E suite (17 tests) and 24 new backend tests.
* Long-term caching for fingerprinted assets; missing assets return 404 instead of the SPA page.

## Changes to existing behavior (intentional, all passes)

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
`backend/.env.example`: `ANTHROPIC_API_KEY` (AI), `VOYAGE_API_KEY` (semantic alignment),
`SMTP_*` (reset, contact and reminder emails), and deployment settings (`APP_URL`,
`CORS_ORIGINS`, `COOKIE_SAMESITE`, `SERVE_FRONTEND`, `TRUST_PROXY`).

## Picking this up

```bash
npm run install:all
cp backend/.env.example backend/.env           # then fill in MONGODB_URL and JWT_SECRET
cd backend && MONGODB_TEST_URL=mongodb://127.0.0.1:27017 npm test
cd .. && npm install && npm run test:e2e        # needs a local MongoDB and Google Chrome
```
