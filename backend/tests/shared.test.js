// Unit tests for the deterministic engines in /shared (used by both frontend and backend).
const { test } = require('node:test');
const assert = require('node:assert/strict');
const {
  analyzeSentence, analyzeRepetition, scoreResume, blankResume, emptyEntry, parseJobDescription,
  matchResumeToJob, extractSkills, estimateExperienceYears, migrateLegacyResume, resumeToText, canonicalSkill,
} = require('../utils/shared');

const types = (issues) => issues.map((i) => i.type);

test('writing analyzer flags weak openers, passive voice, filler, buzzwords and pronouns', () => {
  assert.ok(types(analyzeSentence('Responsible for the payments API')).includes('weak-verb'));
  assert.ok(types(analyzeSentence('The dashboard was developed by the team over six months')).includes('passive'));
  assert.ok(types(analyzeSentence('Built various things for different stakeholders etc')).includes('filler'));
  assert.ok(types(analyzeSentence('Hard-working team player who loves code and learning')).includes('generic'));
  assert.ok(types(analyzeSentence('I built my first API using Express and MongoDB')).includes('pronoun'));
  assert.ok(!types(analyzeSentence('Built the US onboarding flow in React')).includes('pronoun'), '"US" is not a pronoun');
  assert.deepEqual(analyzeSentence('Reduced p95 API latency by 40% by adding Redis caching'), []);
  assert.ok(types(analyzeSentence('x '.repeat(40))).includes('long'));
});

test('repetition detection', () => {
  const r = analyzeRepetition(['Built A thing here', 'Built B thing here', 'Built C thing here']);
  assert.ok(r.some((x) => /starts 3 bullets/.test(x.message)));
});

test('skill extraction handles aliases, symbols and ambiguous words', () => {
  const s = extractSkills('Experience with React.js, node, C++, C#, .NET, k8s and Postgres. We react quickly. Go to market.');
  for (const k of ['React', 'C++', 'C#', '.NET', 'Kubernetes', 'PostgreSQL']) assert.ok(s.has(k), k);
  assert.ok(!s.has('Go'), '"Go to market" is not Golang');
  assert.ok(!extractSkills('We react quickly to feedback').has('React'));
  assert.equal(canonicalSkill('postgres'), 'PostgreSQL');
  assert.equal(canonicalSkill('Some Niche Tool'), 'Some Niche Tool');
});

test('resume score is deterministic, bounded and fully explained', () => {
  const empty = scoreResume(blankResume('x'));
  assert.ok(empty.score >= 0 && empty.score < 30);
  const r = blankResume('x');
  r.personal = { ...r.personal, fullName: 'A', email: 'a@b.co', phone: '1' };
  r.summary = 'Engineer.';
  r.sections[0].items.push(emptyEntry({ title: 'Engineer', subtitle: 'Co', startDate: '2020-01', endDate: '2022-01', bullets: ['Built React dashboards used by 2,000 analysts across sales'] }));
  const a = scoreResume(r); const b = scoreResume(r);
  assert.equal(a.score, b.score);
  assert.ok(a.score > empty.score);
  assert.equal(a.categories.reduce((x, c) => x + c.possible, 0), 100);
  assert.ok(a.checks.every((c) => c.why && c.earned <= c.points));
});

test('job parsing separates required, preferred and benefits', () => {
  const job = parseJobDescription(`Requirements:\n- 5+ years with Python and Django\n- AWS experience\nPreferred: Terraform\nBenefits: free Kubernetes swag`, { title: 'Backend Dev' });
  assert.deepEqual(job.requiredSkills.sort(), ['AWS', 'Django', 'Python'].sort());
  assert.deepEqual(job.preferredSkills, ['Terraform']);
  assert.ok(!job.requiredSkills.includes('Kubernetes'), 'benefits section ignored');
  assert.equal(job.experienceYears, 5);
});

test('matching: partial credit only within specific skill families; weights renormalize', () => {
  const r = blankResume('x');
  r.sections[3].items.push(emptyEntry({ title: 'Tech', tags: ['MySQL', 'JavaScript'] }));
  const report = matchResumeToJob(r, { requiredSkills: ['PostgreSQL', 'Python'], preferredSkills: [], keywords: [] });
  const st = Object.fromEntries(report.requiredSkills.map((s) => [s.skill, s.status]));
  assert.equal(st.PostgreSQL, 'partial', 'MySQL is related to PostgreSQL');
  assert.equal(st.Python, 'missing', 'JavaScript does not count toward Python');
  assert.equal(report.breakdown.find((b) => b.key === 'required').effectiveWeight, 100);
  assert.equal(report.score, 25);
});

test('experience estimation merges overlapping ranges and ignores career breaks', () => {
  const r = blankResume('x');
  r.sections[0].items.push(
    emptyEntry({ startDate: '2018-01', endDate: '2020-01', kind: 'job' }),
    emptyEntry({ startDate: '2019-01', endDate: '2021-01', kind: 'job' }),
    emptyEntry({ startDate: '2021-01', endDate: '2023-01', kind: 'career-break' }),
  );
  assert.equal(estimateExperienceYears(r), 3);
});

test('legacy migration converts old documents and ignores new ones', () => {
  const m = migrateLegacyResume({ profileinfo: { name: 'N', summary: 'S' }, workexperience: [{ role: 'R', company: 'C', description: 'One.\nTwo.' }], interest: ['Chess'] });
  assert.equal(m.personal.fullName, 'N');
  assert.deepEqual(m.sections[0].items[0].bullets, ['One.', 'Two.']);
  assert.ok(resumeToText(m).includes('Chess'));
  assert.equal(migrateLegacyResume({ sections: [{ id: 's', type: 'skills', items: [] }], profileinfo: { name: 'x' } }), null);
  assert.equal(migrateLegacyResume({ title: 'new', sections: [] }), null);
});

test('skill extraction: look-alike phrases are not skills', () => {
  const has = (text, skill) => extractSkills(text).has(skill);
  assert.ok(!has('Own our go to market plan. Go-to-market launches.', 'Go'), 'go to market');
  assert.ok(!has("We move fast. Let's Go.", 'Go'));
  assert.ok(has('Experience with Go, Rust or Python', 'Go'));
  assert.ok(has('Build Go services at scale', 'Go'));
  assert.ok(has('Experience with Node and Express', 'Node.js'), 'bare "Node" is Node.js');
  assert.ok(has('Built mobile apps with React Native', 'React Native'));
  assert.ok(!has('Built mobile apps with React Native', 'React'), 'React Native is not React');
  assert.ok(has('Built apps with React and React Native', 'React'));
  assert.ok(!has('Partner with our R&D team', 'R'), 'R&D is not the R language');
  assert.ok(has('Statistical modeling in R and Python', 'R'));
  assert.ok(!has('Excel at communicating with stakeholders.', 'Excel'));
  assert.ok(has('Built reports in Excel and Tableau', 'Excel'));
  assert.ok(!has('Previously at American Express', 'Express'));
  assert.ok(!has('Spark curiosity in others', 'Spark'));
  assert.ok(has('Batch jobs in Spark and Airflow', 'Spark'));
});

test('matching: React Native earns partial (not full) credit for React; exact match is full', () => {
  const r = blankResume('x');
  r.sections[0].items.push(emptyEntry({ title: 'Mobile Engineer', bullets: ['Shipped a React Native app to 50,000 users'] }));
  const report = matchResumeToJob(r, { requiredSkills: ['React', 'React Native'], preferredSkills: [], keywords: [] });
  const st = Object.fromEntries(report.requiredSkills.map((s) => [s.skill, s]));
  assert.equal(st['React Native'].status, 'matched');
  assert.equal(st['React Native'].evidence, 'experience');
  assert.equal(st.React.status, 'partial');
  assert.deepEqual(st.React.related, ['React Native']);
});

test('job parsing extracts skill-specific years ("5+ years with Python") and alternatives', () => {
  const job = parseJobDescription(`Requirements:\n- 5+ years with Python\n- 3+ years of experience with Java or Kotlin\n- Python (2+ years) is fine for juniors\n- 4 years in a fast-paced environment`);
  const byText = (needle) => job.skillYears.find((s) => s.text.includes(needle));
  assert.deepEqual(byText('5+ years with Python').skills, ['Python']);
  assert.equal(byText('5+ years with Python').years, 5);
  assert.equal(byText('Java or Kotlin').mode, 'any');
  assert.deepEqual(byText('Java or Kotlin').skills.sort(), ['Java', 'Kotlin']);
  assert.equal(byText('(2+ years)').years, 2, 'skill named before the number');
  assert.ok(!byText('fast-paced'), 'no skill, no skill-specific requirement');
  assert.equal(job.experienceYears, 3, 'the explicit experience statement wins');
  assert.equal(job.experienceYearsSource, 'statement');
});

test('matching: skill-specific years are measured from the dated roles that mention the skill', () => {
  const r = blankResume('x');
  r.sections[0].items.push(
    emptyEntry({ title: 'Data Engineer', startDate: '2018-01', endDate: '2020-01', bullets: ['Built ETL jobs in Python'] }),
    emptyEntry({ title: 'Backend Engineer', startDate: '2020-01', endDate: '2024-01', bullets: ['Built Java services'] }),
  );
  const job = parseJobDescription('Requirements:\n- 5+ years with Python');
  assert.equal(job.experienceYearsSource, 'requirement-line');
  const report = matchResumeToJob(r, job, new Date('2024-06-01'));
  const py = report.experience.skills[0];
  assert.equal(py.estimates[0].years, 2, 'only the role that mentions Python counts');
  assert.equal(py.status, 'gap');
  assert.equal(py.ratio, 0.4);
  // 6 years in total would meet a general 5-year bar; the Python-specific check is what counts.
  assert.equal(report.breakdown.find((b) => b.key === 'experience').percent, 40);
  assert.equal(report.experience.status, 'gap');
  assert.equal(report.experience.scope, 'skills');
  assert.doesNotMatch(report.experience.note, /meets/, 'the total is context, never "meets the requirement"');
  assert.ok(report.suggestions.some((s) => s.type === 'skill-years'));
});

test('matching: responsibility component applies only when the server supplies semantic results', () => {
  const r = blankResume('x');
  r.sections[3].items.push(emptyEntry({ title: 'Tech', tags: ['Python'] }));
  const job = { requiredSkills: ['Python', 'Go'], preferredSkills: [], keywords: [] };
  const plain = matchResumeToJob(r, job);
  assert.equal(plain.score, 50);
  assert.equal(plain.breakdown.find((b) => b.key === 'responsibilities').applied, false);
  assert.equal(plain.semantic, null);
  const withSem = matchResumeToJob(r, job, new Date(), { semantic: { ratio: 1, items: [], provider: 'test', model: 'm' } });
  assert.equal(withSem.breakdown.find((b) => b.key === 'responsibilities').applied, true);
  assert.equal(withSem.score, Math.round(((50 / 65) * 0.5 + (15 / 65) * 1) * 100));
  const failed = matchResumeToJob(r, job, new Date(), { semantic: { ratio: null, items: [], error: 'down' } });
  assert.equal(failed.score, plain.score, 'a provider failure leaves the deterministic score unchanged');
});
