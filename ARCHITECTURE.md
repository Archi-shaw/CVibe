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
│   └── matching.js             # Job description parsing + explainable resume↔job matching
├── backend/                    # Express 5 + Mongoose (CommonJS)
│   ├── server.js               # Entry point: env check → DB connect → listen
│   ├── app.js                  # createApp(): helmet, CORS, cookies, CSRF, rate limits, routes, SPA hosting
│   ├── config/                 # env.js (all configuration), db.js
│   ├── routes/index.js         # Every API route, with its validation and middleware
│   ├── controllers/            # One controller per resource
│   ├── services/               # resumeService, storage (GridFS), mailer, notify, jobCategory, parsing/,
│   │                           # embeddings (Voyage), semantic (responsibility alignment), reminders (email)
│   ├── ai/                     # provider.js (abstraction), tasks.js, guard.js, errors.js, prompts/*
│   ├── middlewares/            # auth, csrf, rateLimits, validate, upload, errorHandler
│   ├── validators/             # zod schemas
│   ├── models/                 # Mongoose models
│   ├── utils/                  # ApiError, respond, logger, fileType sniffing, diff, sanitize, shared bridge
│   ├── scripts/                # seed-demo.js, set-role.js (admin bootstrap), eval-semantic.js
│   └── tests/                  # node:test + supertest against a real MongoDB (fixtures.js shared with e2e/)
├── e2e/                        # Playwright specs: production build, local Chrome, throwaway DB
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
        │   ├── Charts/         # Dependency-free SVG charts (column, line, bar list) with table views
        │   ├── AI/             # BulletGenerator, ExperienceFraming
        │   ├── Applications/   # ApplicationForm
        │   ├── Portfolio/      # PortfolioView (public renderer, 3 templates)
        │   └── utils/          # apiPaths, axiosInstance (CSRF + cookies), helper
        └── pages/              # Landing, Public/*, Auth/*, Home/*, ResumeUpdate/*, Import, Analyzer, Jobs,
                                # Assistant, CoverLetters, Applications, Versions, Portfolio, Analytics,
                                # Community, Recruiter, Admin, Settings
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
| Rate limits | Global 300/min, auth 20/15 min, password reset 5/h, AI 40/10 min per user, uploads 30/10 min, contact 5/h, public pages 120/min. |
| Headers | helmet. A strict CSP is applied when the API serves the SPA (`script-src 'self'`). |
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
| `User` | Account and profile | unique `email`, `role` (user, recruiter, admin), `tokenVersion`, reset token hash, `softSkills[]`, `recruiterVisible`, `recruiterProfile` (company, website, verification status and note), `emailReminders`, `timeZone` |
| `Resume` | Current editable resume | `userId` + `updatedAt` index. `templateId`, `style`, `personal`, `summary`, `sections[]` (`{id,type,title,visible,items[]}`), `lastScore`. Legacy pre-2.0 fields are kept for lazy migration. |
| `ResumeVersion` | **Immutable snapshot** of a resume's content | `resumeId` + `createdAt` index, `name`, `note`, `auto`, `snapshot`, `score` |
| `JobDescription` | Saved posting | `text`, extracted `requirements`, `category` |
| `Analysis` | Saved quality and match reports | `kind` (resume, match), `score`, `report`, optional `ai` |
| `JobApplication` | Tracker | `status` (8 states), `statusHistory[]`, dates, salary range, links to resume, version, cover letter and JD, `remindersSent` (the dates an email reminder was sent for). Indexes on status and interview date. |
| `CoverLetter` | Editable letters | `tone`, `content`, links to resume and JD |
| `Portfolio` | One per user | unique `slug`, `published`, template, content, `views` |
| `FeedbackPost` / `FeedbackComment` | Community feedback | **redacted snapshot**, votes, reports, auto-hide after 3 reports |
| `Invitation` | Recruiter → candidate | status pending, accepted or declined |
| `Notification` | In-app notifications | `userId` + `read` + `createdAt` index |
| `ContactMessage` | Contact form | `status` (new, resolved), `resolvedAt` |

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
Comparison diffs the ATS-style text renderings of two snapshots line by line (LCS) and shows the
outcomes recorded for applications linked to each version.

## AI layer (`backend/ai/`)

* **`provider.js`** is the only code that talks to a model SDK. It exposes `generateText` and
  `generateJSON`. The Anthropic provider uses the official `@anthropic-ai/sdk`, model `AI_MODEL`
  (default `claude-opus-5-5`), structured outputs (`output_config.format` with a JSON Schema
  generated from zod), configurable effort, a timeout, SDK retries for 429, 5xx and connection
  errors, and optional server-side refusal fallback (`AI_REFUSAL_FALLBACK`).
  `setProvider()` lets tests inject a mock.
* **Validation:** every structured response is parsed and **re-validated with zod**. Malformed
  output gets one repair attempt, then fails with `AI_BAD_OUTPUT` (502).
* **Errors** map to clean API errors: `AI_NOT_CONFIGURED` (503), `AI_RATE_LIMITED` (429),
  `AI_TIMEOUT` (504), `AI_REFUSED` (422), `AI_PROVIDER_ERROR` (502), `AI_INPUT_TOO_LONG` (413).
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
* **Prompts** (`ai/prompts/`): `resumeFeedback`, `jobExtract`, `bullets`, `coverLetter`
  (including regenerating one section), `resumeParse`, `matchAdvice`, `experienceFraming`.
* **Without a key:** `GET /api/ai/status` returns `configured: false`. The UI hides or explains AI
  controls, and AI endpoints return 503. No fake output is ever produced. Scoring, matching,
  parsing and tracking are deterministic and unaffected. `GET /api/capabilities` reports which
  optional integrations (AI, embeddings, email) are configured, never their secrets.
* **Model id:** `claude-opus-5-5` is a current model id with structured outputs, effort and the
  `server-side-fallback-2026-07-01` beta (`fallbacks: "default"`). It has not been called from
  this codebase yet (no key was available), so the first real request is the remaining check.
  Note that the SDK also honors `ANTHROPIC_BASE_URL` from the environment.

## Embeddings and semantic alignment (`backend/services/embeddings.js`, `semantic.js`)

* Optional. Anthropic has no embeddings endpoint, so the provider is Voyage AI, called with
  `fetch` (`POST https://api.voyageai.com/v1/embeddings`, Bearer auth, `input_type` query or
  document); there is no SDK dependency. Model `EMBEDDINGS_MODEL` (default `voyage-4-lite`).
* Timeout (`EMBEDDINGS_TIMEOUT_MS`), one retry on 429, 5xx, timeouts and network errors, no retry
  on other 4xx. Input text is never logged.
* Vectors are cached in an in-memory LRU (2,000 entries) keyed by model, input type and text hash.
  No vector database: a match compares at most 15 responsibilities with 80 bullets.
* `semantic.alignResponsibilities()` returns `null` when not configured. Provider failures return
  an error object, so the deterministic score is never lowered by an outage. The shared engine
  receives the result as an optional input and never computes it itself. Method and limits are in
  `docs/SCORING.md`.

## Email reminders (`backend/services/reminders.js`)

* Opt-in per user (Settings), with the browser time zone saved for formatting.
* An hourly sweep (`REMINDER_INTERVAL_MINUTES`) runs only when SMTP is configured. It finds
  interviews in the next 24 hours and follow-ups due within ±24 hours (older overdue items are not
  emailed), and sends one digest per user.
* Each item is claimed with an atomic conditional update on `remindersSent.<field>` before
  sending, so concurrent instances cannot double-send. A failed send releases the claim, and
  moving a date re-arms the reminder.

## Resume import pipeline

`POST /api/resumes/import/parse` takes a multipart upload and processes it in memory:

1. Magic-byte validation.
2. Text extraction: `pdf-parse` v2 (pdf.js) for PDF, `mammoth` for DOCX.
3. Normalization.
4. The heuristic parser (`services/parsing/resumeParser.js`): section headings, contact regexes,
   date ranges, bullets with or without glyphs, project technologies, skill groups.
5. Optionally, AI structuring with automatic fallback.

The response holds the structured draft and warnings, and **nothing is saved**. The client shows a
review screen and creates the resume only when the user confirms. Image-only (scanned) PDFs fail
clearly, because OCR isn't supported.

## PDF export

The live preview and the export render **the same React template and CSS**. Units are physical
(mm/pt) and pages are A4 or Letter. Export uses `react-to-print`, which opens the browser's print
dialog ("Save as PDF") with matching `@page` rules. The result is selectable, ATS-readable text, and
`break-inside: avoid` keeps entries together across pages. The preview shows approximate
page-break markers. Cover letters export the same way.

This path is checked automatically: the Playwright suite captures the exact document that
`react-to-print` hands to `print()` (via an init script in the print iframe), renders it with
Chrome's PDF engine using the same `@page` rules, and asserts one A4 page with the resume text
extractable in reading order. Server-side PDF generation was not added; it would need a headless
browser on the server, and the browser path already produces vector text.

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

* Rate limits and the AI and embedding caches are in-memory per process. Running several instances
  needs a shared store such as Redis. (Email reminders are already safe across instances.)
* AI calls are synchronous with timeouts; there's no job queue.
* The reminder sweep runs inside the web process. A dedicated scheduler would be cleaner at scale.
* PDF export uses the browser's print engine (see above); there is no server-side renderer.
* No OCR: scanned (image-only) PDFs are rejected with an explanation.
