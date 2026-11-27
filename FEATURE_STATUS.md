# Feature status

Status at the end of the feature-completion pass (28 November 2026). A feature is listed as done
only when something exercised it, not because its files exist.

**Evidence marks**

| Mark | Meaning |
|---|---|
| **T** | Automated backend test (`cd backend && npm test`: 140 tests on a real MongoDB) |
| **E** | Automated browser test (`npm run test:e2e`: 29 Playwright tests against the production build in Chrome) |
| **F** | Browser-tested against a **test stand-in** for an external service (`e2e/fake-providers.js`: AI, embeddings, SMTP). Proves the screens and wiring, not the real service. |

The six categories are exclusive: each feature appears once.

## 1. Implemented and tested

### Accounts and security

| Feature | Evidence | Notes |
|---|---|---|
| Register, login, logout, session persistence, HttpOnly/Secure/SameSite cookie | T E | |
| CSRF protection | T E | |
| Protected routes with return to the original page; recruiters land on Recruiter mode | E | |
| Password hashing, change password, sign out everywhere, reset token flow | T | Reset email itself: section 3 |
| Profile, avatar, data export, account deletion | T | |
| Ownership checks on every resource | T | Including every new endpoint of this pass |
| Account suspension: blocks sign-in, ends existing sessions, stops reminders, hides from recruiters | T | Admin action (moderation) |
| Security headers, CSP, HSTS, SPA fallback, JSON errors for the API, asset caching, 4xx kept as 4xx | T E | |

### Resumes

| Feature | Evidence | Notes |
|---|---|---|
| Create, edit, duplicate, delete; autosave across reload; edits kept during a server outage | T E | |
| Three distinct templates (Minimal, Modern, Academic) | E | |
| Browser print export: one A4 page of selectable text in reading order | E | Kept as the fallback |
| **Server-side PDF** (same React templates, rendered with SSR and printed by headless Chrome): all three templates, A4 and Letter, multi-page flow without orphaned headings, selectable text in reading order, long entries split between bullets instead of leaving a page empty, versions, safe filenames, owner-only, offline renderer | T E | Matches the browser export in the E2E test: same pages, identical text, under 2% differing pixels on page 1. Needs Chrome on the server (section 3 for Render). |
| PDF download, preview and print fallback in the editor | E | |
| Import PDF and DOCX → review → save | T E | |
| **OCR for scanned PDFs** (Tesseract in a worker thread): scanned, mixed and multi-page PDFs, page limit, timeout, disabled OCR, blank and corrupted files, API stays responsive during OCR, failed imports change nothing | T E | Real engine and real image-only PDFs, no external service |
| Resume versions: immutable snapshots, restore with backup, duplicate, delete | T | |
| **Version comparison**: structured diff (summary word diff, skills, sections, entries, bullets added/removed/modified), names and dates, full text diff, link a version to an application | T E | |

### Career intelligence

| Feature | Evidence | Notes |
|---|---|---|
| Deterministic resume analyzer, live writing hints | T | |
| Job description extraction, explainable matching, look-alike skills, related skills, skill-specific years | T E | |
| **Semantic responsibility alignment UI**: supported and weakly supported responsibilities, similarity, closest bullet, plain-language reason, thresholds | T F | Real Voyage calls: section 3 |
| Embedding privacy: only experience/project bullets, contact details redacted, no summary | T | |
| **Threshold calibration tooling** (`npm run eval:semantic`): 64 labeled pairs, hash-based split, TP/FP/TN/FN, precision, recall, F1, keyword baseline | T | Runs without a key for the baseline; the embedding run needs a key (section 3) |
| AI fact checks: numbers and technologies the user never gave are flagged | T | |
| AI prompts contain no contact details (email, phone, location, links; name only for cover-letter signatures) | T | |
| AI provider behaviour through the **real Anthropic SDK** with a stubbed network: request shape, structured outputs, effort, fallback beta, model check, 429 retry, 5xx retry, timeouts, refusals, truncation retry, malformed output repair, pinned endpoint and key | T | No real API call: section 3 |

### Career management

| Feature | Evidence | Notes |
|---|---|---|
| Application tracker CRUD, 8 statuses, status history, filters, table view | T E | |
| **Kanban drag and drop**: mouse, touch (long press, edge auto-scroll), keyboard (Alt + arrows, announced to screen readers), persistence across reload, per-card revert on failure, no duplicate updates | E | Touch tested with Chrome's real touch input; auto-scroll is not separately tested |
| **Resume A/B testing**: two versions, counts from recorded statuses (history-aware), Wilson 95% ranges, Fisher's exact test, no conclusion under 10 submitted per version, linking unassigned applications | T E | |
| Career analytics from real data | T E | |
| **Email reminders**: opt-in, interview/follow-up choices, lead time, immediate or daily digest at a local hour, time-zone picker, atomic claims (no duplicates), re-armed on reschedule, delivery log with error codes only, pause after 3 failures/day, skipped for suspended accounts | T F | Real SMTP delivery: section 3 |
| SMTP configuration validation, connection check, admin test email (only to `SMTP_TEST_TO`), on-demand sweep | T F | |

### Portfolio, profile and community

| Feature | Evidence | Notes |
|---|---|---|
| Portfolio publish/unpublish, public page, email hidden by default | T E | |
| **Soft skills**: add, rate, delete, examples, links to the user's own resume entries (verified by the server), radar and bar preview, portfolio switch | T E | Examples and links are never public |
| **Personality snapshot** (MBTI, Big Five 0–100, other assessments): user-entered only, validated, its own portfolio switch (off by default), labeled self-reported | T E | Never inferred, never scored |
| Recruiter verification, admin approval, verified-only discovery and invitations | T E | |
| **Moderation console**: reports on posts, comments and users (from invitations), categories, queue with filters and search, review panel with content, reports and history, hide/restore/dismiss/resolve/suspend, author notified on hide, audit log, auto-hide after 3 reports | T E | |
| **Contact inbox**: search, filters, open (marks read), unread, archive, response status, internal notes, reply by email | T E | |

## 2. Implemented but not fully tested

| Feature | What was run | Gap |
|---|---|---|
| AI writing tools with a real model (analyzer review, summaries, rewrites, bullets, cover letters, tailoring, framing) | Unit tests with mocks, real SDK with stub network, browser flows with a stand-in model | Never run against the real Anthropic API |
| Cover letter editor screen | API tests; previous pass by hand | No browser test this pass |
| Kanban edge auto-scroll while dragging | Implemented in the drag hook | No dedicated test (the board test uses a wide viewport) |
| Daily-digest scheduling in production | Unit tests with explicit clocks | Not observed across a real day |
| PDF inline preview inside Chrome's viewer | Headers verified in production mode (no CSP, same-origin framing) | Headless Chrome cannot display PDFs, so the visual preview was not automated |
| Rate limits | Configured; the E2E run raises the global and sign-in limits (`RATE_LIMIT_API`, `RATE_LIMIT_AUTH`) because every test user comes from one address; the others stay at production values | No test drives a limit to 429 |

## 3. Requires external configuration

| Feature | Needs | State |
|---|---|---|
| Every AI writing feature | `ANTHROPIC_API_KEY` | Not called for real. Check with `npm run ai:check` (Models API, free) and `npm run test:live`. |
| Model availability for this account | `ANTHROPIC_API_KEY` | `claude-opus-5-5` is a current model id; whether this key can use it is checked at startup and by `npm run ai:check` |
| Semantic alignment with real embeddings, and calibrated thresholds | `VOYAGE_API_KEY` | Not called for real; thresholds 0.60/0.45 stay provisional until `npm run eval:semantic` runs with a key |
| Password-reset, contact and reminder emails | `SMTP_*` (+ `SMTP_TEST_TO` for tests) | Messages are built and sent through nodemailer in tests; no real SMTP delivery |
| Server-side PDF in production | Chromium on the server: the `Dockerfile` includes it (`render.yaml`, 2 GB plan) | The Docker image was built and tested locally (PDFs in all three templates, OCR, health check, 512 MB/1 GB/2 GB memory limits). Not deployed to Render. Render's native runtime (`render.native.yaml`) has no Chrome and uses browser printing |

## 4. Partially implemented

| Feature | What's missing |
|---|---|
| Semantic thresholds | Provisional until calibrated with a real key |
| Employer verification | Manual admin review with an email-domain signal; no automated proof (e.g. a code sent to a company address) |
| Admin roles | Assigned with `npm run set-role`; no user-management screen |
| Moderation appeals | Authors are notified when content is hidden, but cannot appeal in the app |
| OCR | English only; tuned for typed resumes (handwriting is not supported) |

## 5. Not implemented

* Pricing and billing (there is no pricing model).
* Push or SMS notifications.
* A user-management admin screen.
* Automated email open/reply tracking for A/B tests (deliberately not built: it would need consent and tracking infrastructure; outcomes are recorded by the user).

## 6. Intentionally deferred

| Item | Why |
|---|---|
| Vector database | A match compares at most 15 responsibilities with 80 bullets; an in-memory cache is enough |
| Redis for rate limits and caches | Only needed with more than one instance (reminders are already safe across instances) |
| Removing leaked secrets from git history | Requires `git filter-repo` and a force push: the owner's decision, after rotating the credentials |
