// Rule-based job category used for analytics ("job categories" chart).
const RULES = [
  ['Machine Learning / AI', /\b(machine learning|ml|ai|data scien|nlp|computer vision|llm)\b/i],
  ['Data', /\b(data (analyst|engineer)|analytics|bi developer|business intelligence)\b/i],
  ['DevOps / Cloud', /\b(devops|sre|site reliability|cloud|platform engineer|infrastructure)\b/i],
  ['Security', /\b(security|appsec|soc analyst|penetration)\b/i],
  ['Mobile', /\b(ios|android|mobile|flutter|react native)\b/i],
  ['Frontend', /\b(front[\s-]?end|ui engineer|react developer|web developer)\b/i],
  ['Backend', /\b(back[\s-]?end|api engineer|server)\b/i],
  ['Full Stack', /\b(full[\s-]?stack)\b/i],
  ['QA / Testing', /\b(qa|quality assurance|test engineer|sdet)\b/i],
  ['Design', /\b(designer|ux|ui\/ux|product design)\b/i],
  ['Product / Project', /\b(product manager|project manager|program manager|scrum master)\b/i],
  ['Software Engineering', /\b(software|sde|developer|engineer|programmer)\b/i],
  ['Business / Marketing', /\b(marketing|sales|business|finance|consultant|operations)\b/i],
];

function categorizeJob(title = '', text = '') {
  for (const [name, re] of RULES) if (re.test(title)) return name;
  for (const [name, re] of RULES.slice(0, -2)) if (re.test(String(text).slice(0, 600))) return name;
  return 'Other';
}

module.exports = { categorizeJob };
