# CVibe architecture

CVibe is a **modular monolith**: one Express 5 API backed by MongoDB, one React 19 + Vite SPA, and
a small `shared/` package of deterministic analysis engines used by both.

```
cvibe/
├── shared/                     # Pure ES modules, no dependencies: used by backend AND frontend
│   ├── resumeModel.js          # Canonical resume model, section types, legacy migration, text flattening
│   ├── skills.js               # Skill taxonomy (145 technical + 10 soft skills, aliases, families)
│   ├── writing.js              # Live writing analyzer (weak verbs, passive voice, filler…)
│   ├── resumeScore.js          # Transparent 100-point resume quality score
│   ├── matching.js             # Job description parsing + explainable resume↔job matching
│   └── resumeDiff.js           # Structured version comparison (summary word diff, skills, entries, bullets)
├── backend/                    # Express 5 + Mongoose (CommonJS)
│   ├── server.js               # Entry point: env check → DB connect → listen
│   ├── app.js                  # createApp(): helmet, CORS, cookies, CSRF, rate limits, routes, SPA hosting
│   ├── config/                 # env.js (all configuration), db.js
│   ├── routes/index.js         # Every API route, with its validation and middleware
│   ├── controllers/            # One controller per resource
│   ├── services/               # resumeService, storage (GridFS), mailer, notify, jobCategory,
│   │                           # parsing/ (extractText, ocr + ocrWorker, resumeParser), pdf/renderer,
│   │                           # embeddings (Voyage), semantic + semanticEval, reminders, moderation, abTesting
│   ├── ai/                     # provider.js, tasks.js, guard.js, errors.js, resumeContext.js, prompts/*
│   ├── middlewares/            # auth, csrf, rateLimits, validate, upload, errorHandler
│   ├── validators/             # zod schemas
│   ├── models/                 # Mongoose models
│   ├── utils/                  # ApiError, respond, logger, fileType sniffing, diff, sanitize, shared bridge
│   ├── scripts/                # seed-demo, set-role (admin bootstrap), eval-semantic, ai-check, email-test
│   └── tests/                  # node:test + supertest against a real MongoDB; tests/live/ = opt-in real-service checks
├── e2e/                        # Playwright specs: production build, local Chrome, throwaway DB,
│                               # fake-providers.js (test stand-ins for AI, embeddings and SMTP)
├── playwright.config.js
└── frontend/vite-project/      # React 19 + Vite 7 + Tailwind CSS 4 (JSX)
    └── src/
        ├── App.jsx             # Routes (lazy-loaded pages), providers
        ├── context/            # UserContex.jsx (session), ThemeContext.jsx, hooks
        ├── hooks/useFetch.js
        ├── components/
        │   ├── layouts/        # DashboardLayout (app shell), Navbar/PublicLayout, ProtectedRoute
        │   ├── ui/             # Design-system primitives (Field, Badge, ScoreRing, Callout, ConfirmDialog…)
        │   ├── ResumeTemplates/ # TemplateOne/Two/Three, RenderResume (scaled preview), print hook, resume.css
        │   ├── Charts/         # Dependency-free SVG charts (column, line, bar list, radar) with table views
        │   ├── AI/             # BulletGenerator, ExperienceFraming, SummaryGenerator, RewriteAssistant
        │   ├── Applications/   # ApplicationForm, useBoardDrag (pointer, touch and keyboard moves)
        │   ├── Portfolio/      # PortfolioView (public renderer, 3 templates)
        │   └── utils/          # apiPaths, axiosInstance (CSRF + cookies), helper
        ├── print/serverEntry.jsx # SSR entry for server PDFs (built to dist-ssr/ by `npm run build`)
        └── pages/              # Landing, Public/*, Auth/*, Home/*, ResumeUpdate/*, Import, Analyzer, Jobs,
                                # Assistant, CoverLetters, Applications, Versions (+ VersionDiff), ABTesting,
                                # CareerProfile, Portfolio, Analytics, Community, Recruiter,
                                # Admin (verification, ModerationPanel, ContactInbox, EmailPanel), Settings
```

## Request flow

```
Browser ──(same-origin /api, HttpOnly session cookie + X-CSRF-Token)──▶ Express
  helmet → CORS allowlist → JSON (1 MB limit) → cookie-parser → /api:
    apiLimiter → csrfProtection → route-specific limiter → validate(zod) → protect → controller
      → service / model (every query scoped by userId) → { data, meta? }
  errors → errorHandler → { error: { code, message, details? } } with the matching HTTP status
```

* **Response envelope:** successes are `{ data, meta? }` and errors are
  `{ error: { code, message, details? } }`. Codes include `BAD_REQUEST`, `UNAUTHORIZED`,
  `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `CSRF_INVALID`, `RATE_LIMITED`, `PAYLOAD_TOO_LARGE`,
  `UNSUPPORTED_MEDIA_TYPE`, `UNPROCESSABLE` and `AI_*`.
* **Validation:** zod schemas live in `validators/` or inline in `routes/index.js`. For partial
  updates (`partial: true`), only the keys the client actually sent are applied, so schema defaults
  never overwrite stored data.
* **Ownership:** every query on user data includes `userId: req.user._id`. Records belonging to
  someone else return **404**, not 403, so their existence isn't revealed. Links between records
  (a resume version on an application, a job on a match, an image on a portfolio) are checked to
  belong to the same user. `tests/ownership.test.js` covers this.

## Authentication and security

| Concern | Implementation |
|---|---|
| Passwords | bcrypt, 12 rounds. 8+ characters with a letter and a number. Login timing is equalized with a dummy hash for unknown emails. |
| Sessions | JWT `{ sub, tv }` in an **HttpOnly** cookie `cvibe_session` (SameSite=Lax by default, Secure in production, 7-day lifetime). `tv` is the user's `tokenVersion`; incrementing it revokes every session (logout everywhere, password change or reset). A `Bearer` header is also accepted for API clients. |
| CSRF | Double-submit: `GET /api/auth/csrf` sets an HttpOnly `cvibe_csrf` cookie and returns the token. Mutating requests must echo it in `X-CSRF-Token` (timing-safe compare). Bearer-authenticated requests are exempt. |
| Password reset | 32-byte random token. Only its SHA-256 hash is stored, with a 1-hour expiry. The response is identical whether or not the account exists. |
| Rate limits | Global 300/min, auth 20/15 min, password reset 5/h, AI 40/10 min per user, uploads 30/10 min, PDF export 30/10 min per user, contact 5/h, public pages 120/min. `RATE_LIMIT_API` and `RATE_LIMIT_AUTH` raise the first two for test environments only. |
| Headers | helmet. A strict CSP is applied when the API serves the SPA (`script-src 'self'`). The PDF response alone drops the CSP (Chrome's built-in PDF viewer cannot render under `object-src 'none'`) and allows same-origin framing for the in-app preview; it is `no-store`. |
| Suspension | An admin can suspend an account (with a required note; never an admin or themselves). Suspended users cannot sign in (`403 ACCOUNT_SUSPENDED`), existing sessions end (the token version is bumped and suspended users are treated as signed out), reminders stop, and recruiters no longer find them. |
| CORS | Explicit allowlist (`CORS_ORIGINS`) with credentials. |
| Uploads | Kept in memory only (5 MB documents, 2 MB images). Type is **detected from magic bytes** and must match the extension. Legacy `.doc`, spoofed and corrupted files are rejected. Filenames are never used as paths. |
| Files | Images are stored in **MongoDB GridFS** (persistent on ephemeral hosts) and served by `/api/files/:id` with `nosniff` and `default-src 'none'`. Private files go only to their owner. Images become public only when a portfolio is published. Uploaded resume and JD documents are **never stored**. |
| XSS | React escapes all output. Public links pass through `safeUrl`/`safeHref` (http/https only). Nothing uses `dangerouslySetInnerHTML`. |
| Logging | JSON logs with no request bodies, resume text, tokens or keys. |
| Deletion | `DELETE /api/users/me` (password plus typed confirmation) removes every user-owned record and GridFS file. `GET /api/users/me/export` downloads everything as JSON. |
| Roles | `user`, `recruiter`, `admin`. Nobody can choose `admin`; it is set with `npm run set-role`. Recruiters can sign up themselves, but candidate search, profile view and invitations require `recruiterProfile.verificationStatus = verified`, set by an admin after reviewing the company details (the console shows whether the account's email domain matches the company website, and flags free email providers). Changing company resets verification. |
| Client errors | Errors raised by Express middleware keep their 4xx status (e.g. 415 for an unsupported request charset) instead of becoming 500s. Missing `/assets/*` files are 404s, never the SPA page. |

## Data model (MongoDB / Mongoose)

| Model | Purpose | Key fields / indexes |
|---|---|---|
| `User` | Account and profile | unique `email`, `role` (user, recruiter, admin), `tokenVersion`, reset token hash, `softSkills[]` (rating, examples, `links[]` to the user's own resume entries), `personality` (self-reported MBTI, Big Five 0–100, other assessments, each with source and date), `recruiterVisible`, `recruiterProfile` (company, website, verification status and note), `emailReminders`, `reminderPrefs` (interviews, follow-ups, lead hours, immediate or daily, local hour), `timeZone`, `accountStatus` and `suspension` |
| `Resume` | Current editable resume | `userId` + `updatedAt` index. `templateId`, `style`, `personal`, `summary`, `sections[]` (`{id,type,title,visible,items[]}`), `lastScore`. Legacy pre-2.0 fields are kept for lazy migration. |
| `ResumeVersion` | **Immutable snapshot** of a resume's content | `resumeId` + `createdAt` index, `name`, `note`, `auto`, `snapshot`, `score` |
| `JobDescription` | Saved posting | `text`, extracted `requirements`, `category` |
| `Analysis` | Saved quality and match reports | `kind` (resume, match), `score`, `report`, optional `ai` |
| `JobApplication` | Tracker | `status` (8 states), `statusHistory[]`, dates, salary range, links to resume, version, cover letter and JD, `remindersSent` (the dates an email reminder was sent for). Indexes on status and interview date. |
| `CoverLetter` | Editable letters | `tone`, `content`, links to resume and JD |
| `Portfolio` | One per user | unique `slug`, `published`, template, content, `views`, `showSoftSkills`, `showPersonality` (off by default) |
| `FeedbackPost` / `FeedbackComment` | Community feedback | **redacted snapshot**, votes, hidden state |
| `Report` | One report on a post, comment or user | target type and id, reporter, category (spam, harassment, inappropriate, privacy, impersonation, other), details, status open/resolved/dismissed; content can be reported once per reporter, a user once per reporter while a report is open |
| `ModerationAction` | Audit log | target, admin (or `auto-hide`), action, note, time |
| `ReminderDelivery` | Reminder email log | user, application, kind, sent/failed, error **code** only (no addresses or content); expires after 90 days |
| `Invitation` | Recruiter → candidate | status pending, accepted or declined |
| `Notification` | In-app notifications | `userId` + `read` + `createdAt` index |
| `ContactMessage` | Contact form | `read`/`readAt`, `archived`/`archivedAt`, `responseStatus` (pending, responded, not-needed), `respondedAt`, internal `adminNote` |

**Resume model.** Every section uses the same entry shape: `title`, `subtitle`, `location`,
dates, `current`, `url`, `description`, `bullets[]`, `tags[]` and `kind`. The 12 section types
(experience, education, projects, skills, certifications, achievements, publications, research,
volunteer, extracurricular, languages, custom) differ only in labels and visible fields
(`SECTION_TYPES` in `shared/resumeModel.js`). Section order is array order. Custom sections are
just sections of type `custom`. Experience entries carry a `kind` (job, internship, freelance,
open-source, career-break, self-study), which the matcher uses when estimating years.

**Legacy migration.** Documents created by the original app (`profileinfo`, `contactinfo`,
`workexperience`, …) are converted the first time they're read (`services/resumeService.js` →
`migrateLegacyResume`), then saved with `schemaVersion: 2` and the legacy fields removed.

**Versioning.** Saving a version copies the full current content into a new immutable document.
Restoring first auto-saves the current state as a version, then copies the snapshot back.
Comparison (`shared/resumeDiff.js`) is structured: a word-level diff of the summary, added and
removed skills, added and removed sections and entries, and per-entry bullet changes. A bullet that
changed but is still at least 40% similar to the old one is shown as *modified* next to the
original rather than as a removal plus an addition. The line-by-line diff of the ATS-style text
renderings (LCS) is kept as the "full text diff". Each side shows its name, note, dates, score and
the outcomes recorded for applications linked to it.

**A/B testing** (`services/abTesting.js`) compares two versions from the applications linked to
each, using Wilson intervals and Fisher's exact test; the method is in `docs/SCORING.md`.

## AI layer (`backend/ai/`)

* **`provider.js`** is the only code that talks to a model SDK. It exposes `generateText` and
  `generateJSON`. The Anthropic provider uses the official `@anthropic-ai/sdk`, model `AI_MODEL`
  (default `claude-opus-5-5`), structured outputs (`output_config.format` with a JSON Schema
  generated from zod), configurable effort, a timeout, SDK retries for 429, 5xx and connection
  errors, and optional server-side refusal fallback (`AI_REFUSAL_FALLBACK`).
  The client is pinned to `AI_BASE_URL` and `ANTHROPIC_API_KEY`: `ANTHROPIC_BASE_URL` and
  `ANTHROPIC_AUTH_TOKEN` from the environment are ignored, because developer tools set them for
  their own proxies. `setProvider()` lets tests inject a mock.
* **Model check:** at startup (and with `npm run ai:check`) the provider asks the Models API whether
  this key can use `AI_MODEL`. `not-found` or `auth-failed` turns AI features off with a clear
  error (`AI_MODEL_UNAVAILABLE`); an unreachable API only logs a warning.
* **Validation:** every structured response is parsed and **re-validated with zod**. A response cut
  off by the token limit is retried once with twice the budget (up to 16,000 tokens); malformed
  output gets one repair attempt. Either way, a second failure is `AI_BAD_OUTPUT` (502). Token
  usage is logged (counts only).
* **Errors** map to clean API errors: `AI_NOT_CONFIGURED` (503), `AI_MODEL_UNAVAILABLE` (503),
  `AI_RATE_LIMITED` (429), `AI_TIMEOUT` (504), `AI_REFUSED` (422), `AI_PROVIDER_ERROR` (502),
  `AI_INPUT_TOO_LONG` (413). Bad credentials and an unreachable API get their own messages.
* **Resume context (`resumeContext.js`):** prompts receive a structured rendering of the resume
  (headline, target role, summary, then each section with typed, numbered entries, bullets and
  technologies) so feedback can point at "experience #2". Email, phone, location, links and URLs
  are never included; the name is included only where a cover letter needs a signature.
* **De-duplication:** an in-memory LRU (200 entries, 1-hour TTL) keyed by a hash of task and prompt
  absorbs double clicks and repeated requests.
* **Prompt-injection hygiene (`guard.js`):** uploaded and pasted content goes inside tagged blocks
  (`<resume>`, `<job_description>`, `<user_input>`). Tag-like sequences inside that content are
  neutralized so it can't close the block, and every system prompt says tagged content is data,
  not instructions. Input length is capped.
* **Factuality:** every prompt includes the same accuracy rules (never invent employers, dates,
  metrics or achievements, and use `[X%]` placeholders instead of guessing). On top of that, two
  deterministic checks run on every writing task: `unsupportedNumbers()` flags numbers that don't
  appear in the user's input, and `unsupportedSkills()` flags technologies (from the skill
  taxonomy) that the input never mentions. For cover letters, technologies are checked against
  the resume only, since naming a job requirement the resume doesn't show is the claim to verify.
  The UI shows a "verify these" warning; generated text is never inserted without the user's
  action.
* **Prompts** (`ai/prompts/`): `resumeFeedback` (overview, strengths, weaknesses, missing
  information, summary, experience and project feedback, rewrites, prioritized recommendations),
  `summary` (three variants for a role family, each with its evidence), `rewrite` (rewrite,
  clarity, concise, impact, tone, grammar, verbs), `jobExtract`, `bullets`, `coverLetter`
  (including regenerating one section), `resumeParse`, `matchAdvice`, `experienceFraming`.
* **Without a key:** `GET /api/ai/status` returns `configured: false`. The UI hides or explains AI
  controls, and AI endpoints return 503. No fake output is ever produced. Scoring, matching,
  parsing and tracking are deterministic and unaffected. `GET /api/capabilities` reports which
  optional integrations (AI, embeddings, email, server PDF, OCR) are available, never their secrets.
* **Model id:** `claude-opus-5-5` is a current model id with structured outputs, effort and the
  `server-side-fallback-2026-07-01` beta (`fallbacks: "default"`). It has not been called from
  this codebase yet (no key was available). The SDK path is tested against a stubbed network
  (`tests/ai-provider.test.js`); `npm run ai:check` and `npm run test:live` are the real checks.

## Embeddings and semantic alignment (`backend/services/embeddings.js`, `semantic.js`)

* Optional. Anthropic has no embeddings endpoint, so the provider is Voyage AI, called with
  `fetch` (`POST https://api.voyageai.com/v1/embeddings`, Bearer auth, `input_type` query or
  document); there is no SDK dependency. Model `EMBEDDINGS_MODEL` (default `voyage-4-lite`).
* Timeout (`EMBEDDINGS_TIMEOUT_MS`), one retry on 429, 5xx, timeouts and network errors, no retry
  on other 4xx. Input text is never logged.
* Vectors are cached in an in-memory LRU (2,000 entries) keyed by model, input type and text hash.
  No vector database: a match compares at most 15 responsibilities with 80 bullets.
* Only bullets and descriptions from experience, projects, research and volunteer sections are
  embedded, after emails, links and phone numbers are replaced with placeholders. Each result
  carries the similarity, status, credit, closest bullet, where it came from, and a plain-language
  reason.
* `semantic.alignResponsibilities()` returns `null` when not configured. Provider failures return
  an error object, so the deterministic score is never lowered by an outage. The shared engine
  receives the result as an optional input and never computes it itself. Method and limits are in
  `docs/SCORING.md`.

## Email reminders (`backend/services/reminders.js`)

* Opt-in per user (Settings): interviews and/or follow-ups, how early (2, 24 or 48 hours before an
  interview), and how often: immediately, or a daily digest at a chosen local hour in the user's
  time zone.
* A sweep (`REMINDER_INTERVAL_MINUTES`, default hourly; admins can also run it from the console)
  runs only when SMTP is configured. Follow-ups that became due in the last 24 hours are included;
  older ones are not emailed. A daily digest looks a full day ahead so nothing falls between two
  digests.
* Each item is claimed with an atomic conditional update on `remindersSent.<field>` before
  sending, so concurrent instances cannot double-send. A failed send releases the claim, and
  moving a date re-arms the reminder. Every attempt is written to `ReminderDelivery` (error code
  only); three failures in a day pause that user's reminders until the next day. Suspended
  accounts are skipped.
* SMTP settings are checked at startup (`validateConfig`) and the connection is verified. The admin
  test email goes only to `SMTP_TEST_TO`.

## Resume import pipeline

`POST /api/resumes/import/parse` takes a multipart upload and processes it in memory:

1. Magic-byte validation.
2. Text extraction: `pdf-parse` v2 (pdf.js) for PDF, `mammoth` for DOCX.
3. Normalization.
4. The heuristic parser (`services/parsing/resumeParser.js`): section headings, contact regexes,
   date ranges, bullets with or without glyphs, project technologies, skill groups.
5. Optionally, AI structuring with automatic fallback.

**OCR.** A PDF page with fewer than 30 characters of text is treated as scanned. Up to
`OCR_MAX_PAGES` such pages are rendered to images (pdf.js via `@napi-rs/canvas`) and read by
Tesseract (`tesseract.js` with the English model from the `@tesseract.js-data/eng` npm package, so
nothing is downloaded at runtime) in a **worker thread**, so the event loop keeps serving other
requests. A hard timeout terminates the worker. One job runs at a time with a queue of four; beyond
that the API answers `503 OCR_BUSY`. Mixed PDFs keep their real text and OCR only the scanned pages.
Low average confidence (below 70) adds a warning to check the text, and below 45 the import says
the scan is unreadable. Nothing is written to disk.

The response holds the structured draft, warnings and OCR details, and **nothing is saved**. The
client shows a review screen and creates the resume only when the user confirms.

## PDF export

The live preview and both exports render **the same React template and CSS**. Units are physical
(mm/pt) and pages are A4 or Letter. `break-inside: avoid` keeps entries together across pages and
headings stay with the entry that follows them.

**Server-side (default when available).** `GET /api/resumes/:id/pdf` (optionally for a version)
renders the template to static HTML with React's server renderer, using a bundle built from
`src/print/serverEntry.jsx` into `dist-ssr/` by `npm run build`, and prints it with headless Chrome
through `playwright-core` (`services/pdf/renderer.js`). The browser context has **JavaScript
disabled and is offline**, so resume content cannot trigger requests. Only the user's own uploaded
photo (PNG, JPEG or WebP, up to 3 MB) is embedded, as a data URL. One browser is reused and closed
after five idle minutes; two renders run at once with a queue of eight (`503 PDF_BUSY` beyond),
and each has a timeout (`504 PDF_TIMEOUT`). The file name is built from the resume title. The
editor offers Download, an inline preview, and the browser fallback.

**Browser print (fallback).** `react-to-print` opens the browser's print dialog ("Save as PDF")
with matching `@page` rules. The editor uses it when `GET /api/capabilities` says the server cannot
render PDFs (no Chrome, no bundle, or `PDF_ENABLED=false`). Cover letters always export this way.

Both paths are checked automatically. The Playwright suite captures the document `react-to-print`
hands to `print()` and renders it with Chrome's PDF engine, downloads the server PDF, and compares
them: same page count, identical extracted text, and under 2% differing pixels on page 1. Backend
tests cover every template and page size, multi-page flow, text order, filenames, ownership and
headers.

## Moderation and the admin console

* Reports (`Report`) can be filed on posts, comments and users (a candidate can report a recruiter
  from an invitation). Nobody can report their own content, repeat reports from the same person
  are not counted again, and reports from three different people hide content automatically
  (logged as `auto-hide`) until an admin reviews it.
* Admin actions (`services/moderation.js`): hide, restore, dismiss and resolve for content;
  suspend the author; suspend, unsuspend, resolve and dismiss for users. Suspension needs a note.
  Every action is written to `ModerationAction`, and hiding notifies the author.
* The console's moderation queue groups open reports per target with filters and search, and the
  review panel shows the content, every report and the history. The contact inbox has search,
  filters, read/unread (opening marks read), archive, response status and internal notes. The
  email panel shows SMTP status, sends a test email to `SMTP_TEST_TO`, and runs the reminder sweep.
* Every `/api/admin/*` route requires the admin role.

## Soft skills and personality

Both are entered by the user and labeled self-assessed or self-reported. CVibe never infers
personality from a resume and never scores it. Soft-skill links must point to entries on the
user's own resumes (checked on the server). Examples and links stay private; the portfolio shows
only names and ratings when `showSoftSkills` is on, and the personality snapshot only when
`showPersonality` is on (off by default).

## Frontend conventions

* JSX only. `components/utils/apiPaths.js` is the single API path registry, and
  `components/utils/axiosInstance.js` handles cookies, CSRF and unauthorized responses.
* Design tokens are CSS variables (`--bg`, `--surface`, `--text`, …) with `.dark` overrides,
  exposed to Tailwind 4 as `bg-surface`, `text-muted` and so on. Component classes (`btn-*`,
  `input`, `card`, `chip`) are defined with `@utility` in `src/index.css`.
* Pages are lazy-loaded. `useFetch` handles loading and error state. Every page has loading, empty
  and error states.
* `@shared/*` is a Vite alias to `../../shared`, so the editor reuses the backend's writing
  analyzer and scorer for instant feedback.

## Deployment topologies

1. **Single service (recommended):** build the SPA, set `SERVE_FRONTEND=true`, and the API serves
   `frontend/vite-project/dist` from the same origin. Cookies work with SameSite=Lax, and no CORS
   configuration is needed. See `render.yaml`.
2. **Split frontend/API:** set `VITE_API_URL` on the frontend build. On the API, set
   `CORS_ORIGINS` to the frontend origin, `COOKIE_SAMESITE=none` and HTTPS. Some browsers block
   third-party cookies, so prefer option 1 or put both on the same site (`app.example.com` and
   `api.example.com`).

## Known architectural limits

* Rate limits, the AI and embedding caches, and the OCR and PDF queues are in-memory per process.
  Running several instances needs a shared store such as Redis for the limits. (Email reminders
  are already safe across instances.)
* AI calls, OCR and PDF rendering are synchronous requests with timeouts and small queues; there's
  no background job system.
* The reminder sweep runs inside the web process. A dedicated scheduler would be cleaner at scale.
* Server PDFs need Chrome on the host. Render's native runtime has none, so there the app uses the
  browser print path.
* OCR is English only and meant for typed documents.
