# CVibe: final audit and release-readiness report

26 November 2026. Scope: the local repository at `/home/user/Documents/cvibe` (branch `main`,
remote `Archi-shaw/CVibe`, public). Nothing was committed or pushed; no history was rewritten.


> **Update, 28 November 2026 (feature-completion pass).** This report describes the release-hardening
> pass. The later feature-completion pass is summarized in [`HANDOVER.md`](../HANDOVER.md) and
> [`FEATURE_STATUS.md`](../FEATURE_STATUS.md); its security review is in section 11 below. The
> staged untracking described in section 6 has since been committed and pushed by the owner
> (`85ac7ba`, verified on the remote); the credentials still need rotating. Release preparation
> also found the same credentials in an earlier misspelled path, `backened/.env` (commit
> `28e7998`); any history purge must include it. Rotation steps: [`DEPLOYMENT.md`](DEPLOYMENT.md).

## 1. What was already working

The handover claims were re-checked by running the code, not by reading files:

* 48/48 backend tests passed on a fresh local MongoDB, frontend lint was clean, the production
  build succeeded, and `npm audit` reported 0 vulnerabilities in both packages. All confirmed.
* The modular Express backend, cookie + CSRF auth, ownership checks, zod validation, the AI
  provider abstraction (mock-tested), the deterministic analyzer and matcher, the tracker,
  analytics, versions, portfolio, community and recruiter APIs existed and worked.
* The three templates are separate components (Minimal, Modern, Academic) with different
  headers, typography and structure, sharing one section renderer that keeps them single-column
  and ATS-readable. They are not one component re-skinned; the E2E suite now checks this.
* The AI layer matches the current Claude API: `claude-opus-5-5`, structured outputs via
  `output_config.format`, `effort`, a typed error chain, timeouts and retries, a `refusal` check,
  and server-side fallback (`fallbacks: "default"` with `server-side-fallback-2026-07-01`). AI
  endpoints answer 503 `AI_NOT_CONFIGURED` without a key and never fabricate output.
* "Go to market", "Node" vs "Node.js" and "5+ years with Python" were already handled correctly.

## 2. What was fixed

| # | Problem | Severity | Fix | Proof |
|---|---|---|---|---|
| 1 | User-uploaded images (profile photos, resume thumbnails) tracked in the public repo | High (privacy) | Untracked, ignored, local files kept | `git ls-files` shows 0 |
| 2 | "React Native" counted as React (full credit for a skill the user didn't show) | High (scoring) | Phrase exclusions before matching | Unit tests |
| 3 | "R&D" → R, "Excel at…" → Excel, "American Express" → Express, "spark curiosity" → Spark, "let's go" → Go | Medium (scoring) | Same | Unit tests |
| 4 | After sign-in/sign-up a second redirect raced the first: recruiters landed on the wrong page, return-to-page could be lost | Medium (UX) | One shared destination rule | E2E |
| 5 | Middleware client errors (e.g. unsupported charset) returned 500 and logged as unhandled | Medium (reliability) | Keep 4xx status | `tests/http.test.js` (failed before the fix) |
| 6 | Updating a recruiter's company replaced the whole recruiter-profile object | Low (latent) | Field-by-field update; company change resets verification | `tests/admin.test.js` |
| 7 | Report said "meets the 5+ year requirement" next to a failed Python-years check | Low (explainability) | Total shown as context when the requirement is skill-specific | Unit test, checked in a browser |
| 8 | Priority badges stretched with long suggestion text | Cosmetic | Top-aligned | Checked in a browser |

Bugs 5, 7 and 8 were found by the new tests and browser checks in this pass.

## 3. What was implemented

* **Matching:** cross-family related-skill credit (pairs where one skill is built on the other;
  adjacent tools such as Docker → Kubernetes deliberately excluded), and skill-specific year
  requirements measured from the dated roles that name the skill. Method in `docs/SCORING.md`.
* **Semantic matching, evaluated and built where it helps.** Skills are already handled well by
  rules, so embeddings were not added there. Responsibilities were not scored at all before, and
  paraphrases ("Mentor junior engineers" vs "Coached three new hires") are exactly what rules
  miss. So an optional component embeds each responsibility and each bullet (Voyage AI, since
  Anthropic has no embeddings endpoint; plain `fetch`, no new dependency), reports the closest
  bullet and its similarity per responsibility, and carries 15 of 115 base points. Without a key,
  or on provider failure, it is left out and the score is unchanged. No vector database.
  **Thresholds are provisional** until `npm run eval:semantic` is run with a real key.
* **AI factuality:** a deterministic check flags any technology in AI output (rewrites, bullets,
  tailoring advice, cover letters, experience framing) that the user's input never mentions,
  next to the existing check for invented numbers. Generated text is never inserted without the
  user's action.
* **Employer verification and Admin console:** recruiters submit company details; admins see a
  verification queue with an email-domain signal (free email providers flagged), approve or
  reject with a note, moderate community reports, and work the contact inbox. Discovery and
  invitations require a verified employer. `npm run set-role` creates admins.
* **Email reminders:** opt-in, per-user time zone, one digest per sweep, atomic claims (no
  duplicates across instances), re-armed on reschedule, retried after failures, inert without
  SMTP.
* **Capabilities endpoint**, asset caching, `render.yaml` and `.env.example` updated.
* **Playwright E2E suite** (17 tests) against the production build in Chrome.

## 4. What was tested

* **Backend (`node:test` + supertest, real MongoDB):** auth, CSRF, reset, profile, deletion,
  resumes, versions, parsing, matching (including every look-alike case), analysis,
  applications, analytics, cover letters, portfolio, ownership across users, recruiter
  verification, admin console, moderation actions, contact inbox, AI layer with a mock provider,
  embeddings with `fetch` stubbed, reminders through nodemailer, HTTP error mapping.
* **Browser (Playwright, production build, CSP/secure cookies/rate limits on):** see the list in
  `README.md` → Testing. Highlights: the PDF export is verified by capturing the exact document
  `react-to-print` prints, rendering it with Chrome's PDF engine and extracting the text (one A4
  page, reading order correct); edits made during a simulated server outage are recovered; the
  public portfolio is viewed anonymously and checked for leaked email addresses; the recruiter
  verification flow runs across three users including an admin created with the real script.
  Every test fails on console errors, uncaught page errors or unexpected HTTP errors.
* **By hand in the browser pane:** the Admin console and the updated match report, checked in dark
  mode against the production build with no console or server errors.

## 5. Test results

| Suite | Result |
|---|---|
| Backend | 72/72 passed (24 new) |
| E2E | 17/17 passed in the final run (one of six full runs had a load-related stall, see `HANDOVER.md`) |
| Lint | 0 problems |
| Build | Succeeds |
| `npm audit` (backend, frontend, root) | 0 vulnerabilities |

## 6. Security cleanup

* Repository visibility: **public**.
* `backend/.env` (MongoDB credentials and `JWT_SECRET`, tracked since the first commit),
  `backend/node_modules/` (2,112 files) and `backend/uploads/` (12 user images) were removed from
  the index with `git rm --cached`. That is 2,125 staged deletions and nothing else staged. Local
  copies are intact.
* `.gitignore` covers `.env` and `.env.*` at any depth (except `.env.example`), `node_modules`
  at any depth, `dist`, `coverage`, `backend/uploads/`, and Playwright output.
* `backend/.env.example` and `frontend/vite-project/.env.example` contain no real values.
* **History still contains all of these files.** Untracking only stops future commits.
  Because the repository is public, the MongoDB password and `JWT_SECRET` must be treated as
  compromised and **rotated**: change the Atlas database user's password (or create a new user
  and delete the old one), and generate a new `JWT_SECRET`, which also invalidates all sessions.
  The uploaded images (people's photos and resume screenshots) also remain in history; purging
  needs `git filter-repo` plus a force push, which is the owner's decision.
* No credentials were printed, used, or sent anywhere during this audit.

## 7. Remaining incomplete features

Full table in `FEATURE_STATUS.md`. In short:

* **Needs credentials to verify:** every generative AI feature (Anthropic), semantic alignment
  (Voyage), all email delivery (SMTP).
* **Partial:** semantic thresholds uncalibrated; employer verification is manual review only;
  admins are assigned by script; moderation has no author notification or appeal.
* **Not browser-tested:** the moderation and contact-inbox screens, kanban drag and drop, the
  version compare screen, the cover-letter editor, the editor at mobile width.
* **Deferred:** OCR for scanned PDFs, server-side PDF rendering, Redis for multi-instance rate
  limits and caches, history rewrite.

## 8. Required external credentials

| Credential | Required? | Enables |
|---|---|---|
| `MONGODB_URL` (rotated) | Yes | Everything |
| `JWT_SECRET` (new, 32+ random characters) | Yes | Sessions |
| `ANTHROPIC_API_KEY` | No | AI review, bullets, cover letters, tailoring, AI extraction |
| `VOYAGE_API_KEY` | No | Semantic responsibility alignment |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM` | No | Reset, contact and reminder emails |

## 9. Local run commands

```bash
npm run install:all
cp backend/.env.example backend/.env
cd backend && npm run dev
cd frontend/vite-project && npm start
cd backend && MONGODB_TEST_URL=mongodb://127.0.0.1:27017 npm test
cd frontend/vite-project && npm run lint && npm run build
npm install && npm run test:e2e
cd backend && npm run set-role -- you@example.com admin
cd backend && npm run eval:semantic
```

(Run each from the repository root. The API runs on port 8000, the app on 5173; E2E uses 8090 and
a throwaway `cvibe_e2e` database.)

## 10. Release readiness

**Ready to demo and to deploy as a single service once the two blocking owner actions are done:**

1. **Rotate the MongoDB password and `JWT_SECRET`** (blocking: they are public).
2. **Commit the staged cleanup** with this work.

Then, before calling the AI features "done": set `ANTHROPIC_API_KEY` and run each AI action once,
and (optionally) set `VOYAGE_API_KEY` and calibrate the semantic thresholds. Without those keys the
product is still fully usable: every non-AI feature, and all scoring, works deterministically, and
AI controls explain that they are not configured.

What this assessment does **not** claim: no real AI, embedding or email call was made; no public
deployment was performed or verified.

## 11. Security review of the feature-completion pass

Checked by reading the new code and by tests:

* **Access control.** Every new route requires a session except the public portfolio. Every
  `/api/admin/*` route requires the admin role (tested, including for recruiters). New user-data
  queries are scoped by `userId`, and links a user supplies (soft skill → resume entry, version →
  application, A/B versions, PDF of a version) are checked to be their own; other users get 404.
* **Suspension.** Blocks sign-in, ends sessions through the token version, and is refused for
  admins and for oneself. A note is required.
* **External services.** Prompts and embeddings carry no email, phone, location or links (tested).
  The Anthropic client ignores `ANTHROPIC_BASE_URL` and `ANTHROPIC_AUTH_TOKEN` from the
  environment. Keys are never logged or returned; `/api/capabilities` reports only whether each
  service is configured.
* **Email.** The test email can only go to `SMTP_TEST_TO`; there is no free-form recipient. The
  delivery log stores error codes, not addresses or content.
* **PDF rendering.** Chrome runs headless, offline, with JavaScript disabled; only the owner's
  photo is embedded as a data URL. The PDF response drops the SPA's CSP (needed for Chrome's PDF
  viewer), allows same-origin framing only, and is `no-store`. Renders are queued, time-limited and
  rate-limited (30 per 10 minutes per user).
* **OCR.** Runs in a worker thread with a hard timeout, a page limit and a queue; nothing is
  written to disk. Uploads keep the existing magic-byte checks and size limits.
* **Personality data.** Self-reported only, never inferred; hidden from the portfolio unless the
  user turns it on.
* **Test-only code.** `e2e/fake-providers.js` is loaded only by `e2e/start-server.js` when
  `E2E_FAKES=1`; production code never imports it. `RATE_LIMIT_API`/`RATE_LIMIT_AUTH` are unset in
  production and documented as test-only.
* **Dependencies.** Added: `tesseract.js`, `@tesseract.js-data/eng`, `playwright-core`.
  `npm audit`: 0 vulnerabilities in all three packages.
* **Logs.** No request bodies, resume text, prompts, email addresses or keys are logged; AI usage is
  logged as token counts. Fixed in this review: failed password-reset and contact-forwarding
  emails logged the SMTP error message, which can contain the recipient's address; they now log
  only an error code.

Not covered: no penetration test, no load test, and no review of a real deployment.
