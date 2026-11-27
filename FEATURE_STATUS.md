# Feature status

Status at the end of the release-hardening pass (26 November 2026). A feature counts as done only
when something ran it, not because its files exist.

**Evidence marks**

| Mark | Meaning |
|---|---|
| **T** | Automated backend test (`cd backend && npm test`: 72 tests on a real MongoDB) |
| **E** | Automated browser test (`npm run test:e2e`: 17 Playwright tests against the production build in Chrome) |
| **M** | Checked by hand in a browser. "M (prev)" means the previous pass checked it and it was not re-checked by hand this time. |
| **C** | Needs an external credential to run for real. The code path is tested with a mock, stub or capturing transport only. |

The six categories below are exclusive: each feature appears once.

## 1. Implemented and tested

| Feature | Evidence | Notes |
|---|---|---|
| Register, login, logout | T E | Generic error messages; wrong password shows an error, then sign-in works |
| Session persistence; HttpOnly, SameSite=Lax, Secure cookie | E | Cookie is invisible to JavaScript; survives reload |
| CSRF protection | T E | Double-submit token; a mutating request without it gets 403 `CSRF_INVALID` |
| Protected routes, return to the original page after sign-in | E | Bug fixed this pass: the guest-route redirect raced the login redirect |
| Recruiters land on Recruiter mode after sign-up | E | Same fix |
| Password hashing (bcrypt 12), change password, sign out everywhere | T | `tokenVersion` revocation |
| Password reset token flow | T, C for the email | Without SMTP the dev server logs the link |
| Profile, avatar upload (GridFS), data export, account deletion | T | Deletion removes every owned record and file |
| Ownership checks on every resource | T | `tests/ownership.test.js` |
| Security headers, CSP, HSTS, no `X-Powered-By`, SPA fallback, JSON 404s for the API | E | Production single-service mode |
| Asset caching: fingerprinted assets immutable for a year, `index.html` not cached long; missing asset → 404 | E | Added this pass |
| Client errors from Express middleware keep their 4xx status | T | Bug fixed this pass: an unsupported charset returned 500 |
| Create, edit, duplicate, delete, multiple resumes | T E | |
| Autosave; data survives reload | T E | |
| Edits made while the server is failing are kept locally and offered back | E | Simulated 503 on every save |
| 12 section types plus custom sections; validation | T | |
| Three distinct templates (Minimal, Modern, Academic) rendering the same content | E | The test checks typography, header layout and heading style differ, and all content renders in each |
| Live preview identical to export; PDF export | E | The exact document `react-to-print` prints is rendered to PDF: one A4 page, selectable text in reading order. Browser print path; no server renderer. |
| Import PDF and DOCX → review → create | T E | Magic-byte validation, 5 MB limit, dates, links, bullets, projects |
| Resume analyzer: 100-point score, ATS checks, weak verbs, missing sections, section feedback | T, M (prev) | Deterministic; method in `docs/SCORING.md` |
| Live writing analyzer in the editor | T | |
| Job description: paste/upload, save, re-extract; required/preferred/soft skills, years, education, keywords, responsibilities | T E | |
| Look-alike skills: "go to market", "React Native" vs React, "R&D", "Excel at…", "American Express", "spark curiosity", "let's go"; Node vs Node.js | T | Six false positives fixed this pass |
| Related-skill partial credit (same family, or one built on the other, e.g. React Native → React) | T M | Adjacent tools such as Docker → Kubernetes deliberately do not count |
| Skill-specific years ("5+ years with Python") measured from the roles that mention the skill | T M | New this pass |
| Explainable match report: matched/partial/missing skills with evidence, keywords, gaps, projects, suggestions, disclaimer | T E | |
| Saved match reports | T | |
| Application tracker: create, edit, delete, 8 statuses, status history | T E | |
| Board and table views, status filter | E | |
| Links to resume version, cover letter and job description | T, E for resume and job | Created from the match report in E2E |
| In-app reminders (dashboard, notification bell) | T | |
| Opt-in email reminders: 24-hour window, one digest, no duplicates (atomic claim), re-sent after reschedule, retried after a failed send, time-zone formatting | T, C for real delivery | New this pass; nodemailer with a capturing transport |
| Career analytics from real records, small-sample warning, empty state | T E | No hardcoded metrics |
| Resume versions: save, list, compare (line diff, scores, outcomes), restore with auto-backup, duplicate, delete | T | UI page: M (prev) |
| Resume A/B comparison by version | T | Uses recorded statuses; says "too few to conclude" under 10 applications |
| Portfolio: fill from resume, edit, publish, unpublish, public `/p/:slug`, anonymous access | T E | |
| Portfolio privacy: email hidden unless "Show contact email publicly" is on; reserved slugs; only http(s) links | T E | E2E checks neither the resume email nor the contact email appears |
| Recruiter accounts with **employer verification** | T E | New this pass: search, candidate view and invitations require an admin-verified employer; changing company resets it |
| Admin console: verification queue with email-domain signal, approve/reject with note, notifications | T E M | New this pass |
| Candidate invitations inbox with "Verified employer" badge; accept/decline | T E | |
| Community feedback: redacted anonymous snapshot, comments, upvotes, reports, auto-hide after 3 reports | T | |
| Moderation actions: report queue, hide, restore (clears reports) | T | Screen exists; see section 2 |
| Contact form stored; admin inbox list/resolve/reopen | T | Screen exists; see section 2 |
| Mobile layout at 375px (landing, dashboard, resumes, jobs, applications, portfolio, analytics, settings) | E | No horizontal scrolling; mobile menu works |
| Dark mode: follows the OS; manual toggle persists | E | |
| Empty states for new users | E | |
| AI: no fake output without a key (503 `AI_NOT_CONFIGURED`), structured output validation, one repair retry, error mapping, caching, prompt-injection neutralization | T | Mock provider |
| AI fact checks: numbers and technologies not supported by the user's input are flagged | T | Technology check new this pass |

## 2. Implemented but not fully tested

| Feature | What was run | Gap |
|---|---|---|
| Moderation screen (Admin → Moderation) | API fully tested | The screen was not driven in a browser |
| Contact inbox screen (Admin → Contact inbox) | API fully tested | The screen was not driven in a browser |
| Email reminder toggle in Settings | API and validation tested | Toggle not driven in a browser |
| Kanban drag and drop | M (prev) | HTML5 drag and drop is not automated; touch devices use the status select |
| Section reordering, hiding and custom sections in the editor UI | T for the data, M (prev) | No E2E |
| Version compare and restore screens | T for the API, M (prev) for the page | No E2E |
| Cover letter editor (CRUD, autosave, export) | T for CRUD, M (prev) | No E2E; generation itself needs a key (section 3) |
| Soft-skill self-assessment and chart (Settings, optional on portfolio) | M (prev) | Labeled "self-assessed" everywhere; no automated test |
| Career breaks, freelance, open source, volunteering, self-study entries | T for the data and for years estimation (breaks and self-study excluded) | No E2E |
| Rate limits | Configured; the E2E suite runs under production limits | No test drives a limit to 429 |
| Editor on mobile | M (prev) | The 375px E2E covers other pages, not the editor |

## 3. Requires external configuration

| Feature | Needs | State |
|---|---|---|
| AI resume review and suggested rewrites | `ANTHROPIC_API_KEY` | Mock-tested; never called against the real API |
| AI bullet generator (6 styles), experience framing (career breaks, freelance, …) | `ANTHROPIC_API_KEY` | Mock-tested |
| AI cover letter generation (5 tones, regenerate a section) | `ANTHROPIC_API_KEY` | Mock-tested |
| AI tailoring advice in the match report | `ANTHROPIC_API_KEY` | Mock-tested, including the technology-fabrication flag |
| AI enrichment of job requirement extraction; AI structuring of imported resumes | `ANTHROPIC_API_KEY` | Falls back to the built-in parser |
| Semantic responsibility alignment (embeddings) | `VOYAGE_API_KEY` | HTTP client tested against Voyage's documented request/response with `fetch` stubbed; never called for real |
| Password reset, contact forwarding and reminder **emails** | SMTP settings | Messages are built and sent through nodemailer in tests; no real SMTP delivery |

Model id: `claude-opus-5-5` (configurable with `AI_MODEL`). It is a current model id, and the
request shape (structured outputs, `effort`, `fallbacks: "default"` with the
`server-side-fallback-2026-07-01` beta) matches the current API, but no real request has been made
from this codebase, so the first live call is the remaining check.

## 4. Partially implemented

| Feature | What's missing |
|---|---|
| Semantic matching | Similarity thresholds (0.60 / 0.45) are provisional until `npm run eval:semantic` is run with a real key |
| Employer verification | Manual admin review with an email-domain signal. No automatic proof such as a code sent to a company address |
| Admin roles | Assigned with `npm run set-role`; there is no user-management screen |
| Moderation | No notification to authors when content is hidden; no appeal flow |
| Page-break markers in the preview | Approximate; the PDF itself is exact |
| Reminders | Email only (no push); the sweep runs inside the web process |

## 5. Not implemented

* Pricing and billing (there is no real pricing model, so no page).
* Push or SMS notifications.
* A user-management admin screen.

## 6. Intentionally deferred

| Item | Why |
|---|---|
| OCR for scanned PDFs | Needs Tesseract (not installed here, not on Render's native runtime) or a hosted OCR service; a JS port would download models at runtime. Scanned files are rejected with a clear message. |
| Server-side PDF rendering | Needs a headless browser on the server. The browser print path already produces exact, selectable text and is now verified automatically. |
| Vector database | A match compares at most 15 responsibilities with 80 bullets; an in-memory cache is enough. |
| Redis for rate limits and caches | Only needed with more than one instance. |
| Removing leaked secrets from git history | Requires `git filter-repo` and a force push: the owner's decision, after rotating the credentials. |
