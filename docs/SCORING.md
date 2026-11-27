# Scoring methodology

CVibe produces two numbers: a **resume quality score** and a **job compatibility score**. Both are
computed by deterministic code in [`shared/`](../shared). The same input always gives the same
output, and every point traces back to a named check. Generative AI (Claude) is never used to
compute either score; optional AI feedback is shown separately and labeled "AI-generated". The one
model-based input is optional: when a Voyage AI key is configured, the job score gains a
"responsibility alignment" component built from embedding similarity (see
[Semantic similarity](#semantic-similarity-embeddings-optional)). It is reported item by item,
and without a key the score is fully rule-based.

Neither number predicts hiring outcomes or how a particular applicant tracking system (ATS) will
behave. The UI says so next to each score.

## 1. Resume quality score (0–100)

Implemented in [`shared/resumeScore.js`](../shared/resumeScore.js). There are five weighted
categories. Each check awards `ratio × points`, where `ratio` is clamped to 0–1, and the reason is
shown in the UI.

| Category | Weight | Checks (points) |
|---|---|---|
| Completeness | 20 | Name + email + phone/location (5) · summary (3) · ≥2 experience/project entries (6) · education (3) · skills section (3) |
| Impact & bullets | 25 | Entries described with bullets (5) · ≥80% of bullets open with an action verb (8) · ~40% of bullets contain a number (7) · ≥80% of bullets are 8–32 words (5) |
| Language & clarity | 20 | No weak openers such as "responsible for" or "worked on" (6) · active voice (4) · no buzzwords (4) · no first-person pronouns (2) · varied wording, no repeated openers/phrases (4) |
| ATS readability | 20 | 250–900 words (5) · no emoji/decorative symbols (3) · dates on experience and education (4) · standard headings, at most one custom section (3) · valid email/link formats (3) · text-based single-column layout (2, always true for CVibe templates) |
| Skills & evidence | 15 | ≥8 distinct listed skills (6) · ≥60% of known listed skills also appear in experience/project text (9) |

Targets such as "80%" are scaled linearly. For example, 40% action-verb openers earns half of 8
points. Quantification is **only encouraged with real numbers**: the suggestion text says so, and
the AI tools never invent metrics.

Grades: ≥85 Excellent · ≥70 Strong · ≥50 Needs work · below that, Early draft.

### Live writing analysis

[`shared/writing.js`](../shared/writing.js) runs on every keystroke in the editor. It is pure
string analysis with no network calls. Per sentence it flags:

- weak openers
- missing action verbs
- passive voice
- sentences over 35 words
- fragments under 5 words
- filler words
- buzzwords
- first-person pronouns
- missing measurable outcomes (info only)

Across bullets it flags repeated openers and repeated three-word phrases. Suggestions never change
the text automatically.

## 2. Job compatibility score (0–100%)

Implemented in [`shared/matching.js`](../shared/matching.js).

### Requirement extraction

1. The posting is split into sections by headings ("Requirements", "Nice to have",
   "Responsibilities", "Benefits", and so on). Inline phrases like "… is a plus" are recognized too.
   Text under **Benefits** and **About us** is ignored.
2. Skills are detected with a taxonomy of 145 technical skills and their aliases (plus 10 soft skills)
   ([`shared/skills.js`](../shared/skills.js)), for example `k8s → Kubernetes` and
   `Postgres → PostgreSQL`. Ambiguous words like "Go", "React" and "Express" are matched
   case-sensitively and in context, so "go to market" or "react quickly" are not counted. Phrases
   in which an alias means something else are blanked out before that skill is matched: "React
   Native" is not React, "R&D" is not the R language, "Excel at…" is not Microsoft Excel,
   "American Express" is not Express.js, "spark curiosity" is not Apache Spark, and "let's go" is
   not Go. Each of these cases has a unit test.
3. Years of experience come from phrases like "3+ years of experience", or from "5+ years with X"
   inside a requirements section. Skill-specific requirements are also extracted separately
   ("5+ years with Python", "Python (3+ years)", "3+ years of Java or Kotlin"); skills joined by
   "or" are alternatives.
4. The education level (Diploma, Bachelor's, Master's, PhD) and field are detected.
5. Keywords are recurring one- and two-word terms from requirements and responsibilities. Skills,
   stopwords and generic job words ("build", "engineer", "team") are excluded.
6. Optionally, AI extraction (`?ai=true`) adds requirements. These are **merged** with the
   heuristic result and canonicalized. The score is still computed by the same code.

### Scoring

| Component | Base weight | How it's measured |
|---|---|---|
| Required skills | 50 | matched = 1, partial = 0.5, missing = 0, averaged |
| Preferred skills | 15 | same |
| Keywords | 20 | stemmed match of all words = 1, some words = 0.5 |
| Experience | 10 | `min(1, estimatedYears / requiredYears)`, averaged with each skill-specific check (below) |
| Education | 5 | meets level = 1, lower degree = 0.5, none = 0 |
| Responsibility alignment (semantic) | 15 | only when embeddings are configured (below): strong = 1, partial = 0.5, weak = 0, averaged over the posting's responsibilities |

- **Renormalization:** components the posting doesn't state are excluded, and the remaining weights
  are scaled to 100%. The UI shows the effective weight of each component.
- **Partial credit:** a related skill from the same specific family counts as half credit, for
  example MySQL for PostgreSQL, or Vue for React. Broad families such as "programming languages"
  never give partial credit: knowing JavaScript says nothing about Python. A short list of
  cross-family pairs where one skill is built on the other also gives half credit in either
  direction: React ↔ React Native, React ↔ Next.js, Vue ↔ Nuxt, JavaScript ↔ TypeScript, Python ↔
  Django/Flask/FastAPI, Java ↔ Spring Boot, Ruby ↔ Rails, PHP ↔ Laravel, C# ↔ .NET. Merely adjacent
  tools (Docker and Kubernetes) do not count.
- **Estimated years:** dated experience entries are merged so overlapping ranges are not
  double-counted. Career breaks and self-study are excluded. If no entry has usable dates,
  experience is marked "unknown" and dropped from the score instead of counted as zero.
- **Skill-specific years:** for "5+ years with Python", only the dated roles whose title,
  description, bullets or tags mention Python count, merged the same way. The ratio is
  `min(1, skillYears / requiredYears)`; for alternatives ("Java or Kotlin") the best one counts,
  otherwise the listed skills are averaged. When the posting's only years figure comes from such a
  line, the total-experience check is shown as context but not scored, so the same sentence isn't
  counted twice. The note tells the user to name the skill in every role where they used it.
- **Evidence:** each matched skill says whether it is *demonstrated* (it appears in experience or
  project text) or only *listed* in the skills section. Listed-only skills generate a suggestion.

### Semantic similarity (embeddings, optional)

Skills are handled deterministically: the alias table, skill families and the related-pairs list
above, plus stemmed keyword matching. Embeddings would add little there, and exact rules are easier
to explain.

What the rules cannot see is **responsibilities written in different words**: "Mentor junior
engineers" against "Coached three new hires", or "Own the on-call rotation" against "Took weekly
pager duty". When `VOYAGE_API_KEY` is set (Anthropic has no embeddings endpoint; Voyage AI is the
provider it recommends), CVibe embeds each responsibility (as a query) and each resume bullet and
entry description (as documents) and takes, for every responsibility, the most similar bullet by
cosine similarity:

| Similarity | Status | Credit |
|---|---|---|
| ≥ `SEMANTIC_STRONG` (default 0.60) | strong | 1 |
| ≥ `SEMANTIC_PARTIAL` (default 0.45) | partial | 0.5 |
| lower | weak | 0 |

The report lists every responsibility with its closest bullet, where that bullet came from, and
the similarity, so the component stays explainable. It is labeled as measuring closeness of meaning,
not truth. Weak responsibilities produce a low-priority suggestion to describe that work *if the
user has done it*.

Limits, stated plainly:

- **The thresholds are provisional.** No Voyage key was available while this was built, so they
  have not been calibrated against the real model. Run `npm run eval:semantic` in `backend/`: it
  embeds 12 labeled responsibility → bullet pairs and reports top-1 retrieval accuracy, the
  similarity of true pairs against distractors, and suggested thresholds.
- Without a key, or if the provider fails, the component is left out and the other weights
  renormalize exactly as before. A provider failure is shown in the report and never lowers the
  score.
- Vectors are cached in memory (by model, input type and text hash). No vector database is used;
  a match compares at most 15 responsibilities with 80 bullets.
- Tests cover the HTTP client against Voyage's documented request and response shape (with
  `fetch` stubbed), the scoring, caching and failure handling. No real embedding call has been
  made.

### Outputs

The report contains:

- per-skill status with notes
- matched, partial and missing keywords
- soft skills mentioned
- experience and education gaps
- recommended projects: the user's own projects ranked by overlap with the posting
- prioritized suggestions, which always tell the user to add a skill **only if they actually have
  it**

Optional AI tailoring suggestions reword existing bullets only. Any number in AI output that does
not appear in the user's input is flagged for verification, and so is any technology from the skill
taxonomy that the user's input never mentions (for example a tailored bullet that adds
"Kubernetes" because the job asks for it).

Report version: `methodVersion` is `1.1` for reports created with the rules above (skill-specific
years, related pairs, look-alike phrase handling, optional semantic component). Saved reports keep
the version they were created with.
