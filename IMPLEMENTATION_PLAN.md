# Implementation plan & audit

## 1. Audit of the original repository

**Stack (kept):**

- Backend: Express 5, Mongoose 8, MongoDB Atlas, JWT, bcrypt, multer.
- Frontend: React 19, Vite 7, Tailwind CSS 4, react-router 7, axios, react-hot-toast,
  react-to-print, react-icons.

**What worked**

- Registration and login, with a JWT stored in `localStorage`.
- Resume CRUD with an ownership filter on reads.
- A step-by-step resume form covering profile, contact, work, education, skills, projects,
  certifications, languages and interests.
- Two working templates (template "03" fell back to template one).
- Color palettes.
- Print-to-PDF via `react-to-print`.
- Thumbnail capture via `html2canvas`.

**What was broken or risky**

| Area | Finding |
|---|---|
| Secrets | `backend/.env` (MongoDB URL with credentials, JWT secret) is **tracked in git and pushed to `origin/main`**. |
| Repository hygiene | `backend/node_modules` (2,112 files) is tracked in git. Old uploaded images live in the repo. |
| Auth | Token kept in `localStorage`. Register returned 404 for "user exists" and login returned 404/201 for errors and success. The profile route leaked `error.message`. No rate limiting, password policy, reset, logout or deletion. |
| Uploads | Image upload endpoint `/api/auth/upload-image` was **unauthenticated**. Files were written to local disk with the client's original filename (ephemeral on Render). MIME type was trusted from the client. Delete looked in the wrong folder. |
| API | `updateResume` did `Object.assign(resume, req.body)`: unvalidated mass assignment, including `userId`. Request bodies (personal data) were logged with `console.log`. Status codes were inconsistent (201 for reads). No central error handling. |
| Frontend | Hardcoded production API URL. A 401 forced a redirect to `/`. Validation blocked moving to the next step (for example, LinkedIn and both GitHub and demo links were required). Debug logging of resume data on every render. Commented-out code. `TemplateThree` was unused. |
| Missing | AI integration, tests, job matching, analysis, versions, tracker, portfolio, analytics, settings, public pages, docs, `.env.example`, `.gitignore` for secrets. |

## 2. Decisions

1. **Keep the stack**: Express + Mongoose + React/Vite/Tailwind, CommonJS backend, JSX frontend,
   with the original folder conventions (`pages/Home/Dashboard.jsx`,
   `pages/ResumeUpdate/ResumeEdit.jsx`, `components/ResumeTemplates/Template{One,Two,Three}.jsx`,
   `context/UserContex.jsx`, `components/utils/{apiPaths,axiosInstance,helper}.js`).
2. **Shared deterministic engines** in `/shared` (ES modules), required from the backend (Node
   ≥22.12 supports `require()` of ESM) and imported in Vite through the `@shared` alias. This gives
   one implementation of scoring, matching and writing analysis: live in the editor, authoritative
   on the server.
3. **New resume model**: generic sections and entries, so reordering, custom sections and the 12
   section types share one editor and one renderer. Legacy documents migrate lazily.
4. **Cookie sessions with CSRF** instead of a `localStorage` JWT. Bearer is still accepted for API
   clients.
5. **GridFS for files**: persistent on Render with no new service. Resume and JD documents are
   processed in memory and discarded.
6. **Anthropic SDK behind a provider abstraction**, with zod-validated structured outputs. AI is
   optional; every core workflow works without it.
7. **Browser print for PDF**: preview and export share the same DOM and CSS. Server-side PDF
   rendering (Chromium) was rejected as too heavy for the current deployment.
8. **Tests**: `node:test` + supertest against a real MongoDB. No mocking of the database.

## 3. Phases

| Phase | Scope | Status |
|---|---|---|
| 1. Foundation | Audit, config/env, error handling, auth (cookies, CSRF, reset, logout-all, deletion), validation, rate limits, models, app shell, design system, protected routes | Done |
| 2. Core resume platform | Section-based builder, 3 templates, live preview, autosave + recovery, PDF export, import (PDF/DOCX) with review, duplicate | Done (OCR and server PDFs added in phase 8) |
| 3. Career intelligence | Resume analyzer, ATS checks, JD extraction, explainable matching, AI bullets, AI review, cover letters, tailoring advice | Done. AI paths need `ANTHROPIC_API_KEY` to run for real. |
| 4. Career management | Immutable versions + compare/restore, application tracker (kanban/table), reminders, analytics, A/B by version | Done |
| 5. Advanced | Portfolio + public pages, live writing analyzer, community feedback + moderation, recruiter mode + invitations, soft skills, career-break framing | Done |
| 6. Production readiness | Backend tests, ownership tests, lint, build, production-mode smoke test, dependency audit, docs, `render.yaml` | Done |
| 7. Release hardening | Security cleanup of tracked files, matching fixes (look-alike skills, related skills, skill-specific years), optional embedding-based responsibility alignment, technology-fabrication check on AI output, admin console, employer verification, opt-in email reminders, Playwright E2E suite (17 tests), HTTP and routing bug fixes, asset caching, docs | Done. See `docs/AUDIT_REPORT.md`. |
| 8. Feature completion (this pass) | Anthropic integration hardening (model check, truncation retry, pinned endpoint, structured context), AI review/summary/rewrite tools, semantic evidence and evaluation, email reminder preferences and delivery log, OCR, server-side PDF, moderation queue and suspension, contact inbox, kanban drag and drop, structured version comparison, resume A/B statistics, soft skills and personality snapshot, journeys A–E in Playwright (29 tests), 134 backend tests, docs | Done. External services are tested with mocks and stand-ins only; see `FEATURE_STATUS.md` and `HANDOVER.md`. |

## 4. Next steps (recommended)

1. **Rotate the exposed credentials** (owner action, outside the codebase): the MongoDB Atlas
   user's password and `JWT_SECRET`. The repository is public and `backend/.env` is in its
   history. The untracking is committed and pushed (`85ac7ba`), which stops future exposure but
   does not remove the old copies. Purging history (`git filter-repo` + force push) is optional
   once the credentials are rotated, and is the owner's decision.
2. Set `ANTHROPIC_API_KEY`, run `npm run ai:check` and `npm run test:live`, then try each AI
   feature with real output.
3. Set `VOYAGE_API_KEY`, run `npm run eval:semantic`, review the results and set
   `SEMANTIC_STRONG` / `SEMANTIC_PARTIAL` from its suggestions. Add labeled pairs from real
   postings to make the calibration firmer.
4. Configure SMTP and `SMTP_TEST_TO`; run `npm run email:test`, then test a password reset and a
   reminder email for real.
5. Create the first admin with `npm run set-role -- <email> admin`.
6. Deploy with `render.yaml` (Docker with Chromium, 2 GB plan) or `render.native.yaml` (512 MB,
   browser printing only), then run the smoke test in `docs/DEPLOYMENT.md`.
7. For multi-instance deployments, move rate limiting and the AI/embedding caches to Redis.
8. Smaller follow-ups: moderation appeals, a user-management screen, automated employer
   verification, migrating old contact messages' `status` field.
