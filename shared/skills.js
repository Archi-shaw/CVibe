// Skill taxonomy used for deterministic skill extraction and partial matching.
// Each entry: [canonical name, group, ...aliases]. Groups let "MySQL" partially satisfy
// a "PostgreSQL" requirement (same family) without pretending it is an exact match.
// Aliases prefixed with "=" are matched case-sensitively (e.g. "Go", "R").

const RAW = [
  // Languages
  ['JavaScript', 'lang', 'js', 'javascript', 'ecmascript', 'es6'],
  ['TypeScript', 'lang', 'ts', 'typescript'],
  ['Python', 'lang', 'python', 'python3'],
  ['Java', 'lang-jvm', 'java'],
  ['Kotlin', 'lang-jvm', 'kotlin'],
  ['Scala', 'lang-jvm', 'scala'],
  ['C', 'lang-c', '=C'],
  ['C++', 'lang-c', 'c++', 'cpp'],
  ['C#', 'lang-dotnet', 'c#', 'csharp'],
  ['.NET', 'lang-dotnet', '.net', 'dotnet', 'asp.net', '.net core'],
  ['Go', 'lang', 'golang', '=Go'],
  ['Rust', 'lang', 'rust'],
  ['Ruby', 'lang', 'ruby'],
  ['PHP', 'lang', 'php'],
  ['Swift', 'mobile-native', '=Swift', 'swiftui'],
  ['Objective-C', 'mobile-native', 'objective-c'],
  ['Dart', 'lang', 'dart'],
  ['R', 'data-lang', '=R', 'r programming', 'rstudio'],
  ['MATLAB', 'data-lang', 'matlab'],
  ['SQL', 'sql', 'sql'],
  ['Bash', 'shell', 'bash', 'shell scripting', 'shell script'],
  ['PowerShell', 'shell', 'powershell'],
  ['HTML', 'web-basics', 'html', 'html5'],
  ['CSS', 'web-basics', 'css', 'css3'],
  ['Sass', 'css-tools', 'sass', 'scss'],
  ['GraphQL', 'api', 'graphql'],
  ['REST APIs', 'api', 'restful', 'rest api', 'rest apis', 'restful apis', 'restful services'],
  ['gRPC', 'api', 'grpc'],
  ['WebSockets', 'api', 'websocket', 'websockets', 'socket.io'],
  // Frontend
  ['React', 'frontend-framework', '=React', 'react.js', 'reactjs'],
  ['Next.js', 'frontend-meta', 'next.js', 'nextjs'],
  ['Vue', 'frontend-framework', 'vue', 'vue.js', 'vuejs'],
  ['Nuxt', 'frontend-meta', 'nuxt', 'nuxt.js'],
  ['Angular', 'frontend-framework', 'angular', 'angularjs'],
  ['Svelte', 'frontend-framework', 'svelte', 'sveltekit'],
  ['Redux', 'state', 'redux', 'redux toolkit'],
  ['Tailwind CSS', 'css-tools', 'tailwind', 'tailwindcss', 'tailwind css'],
  ['Bootstrap', 'css-tools', 'bootstrap'],
  ['Vite', 'bundler', 'vite'],
  ['Webpack', 'bundler', 'webpack'],
  ['jQuery', 'frontend-framework', 'jquery'],
  ['React Native', 'mobile-cross', 'react native'],
  ['Flutter', 'mobile-cross', 'flutter'],
  ['Android', 'mobile-native', 'android', 'android sdk'],
  ['iOS', 'mobile-native', 'ios'],
  // Backend
  ['Node.js', 'backend-js', '=Node', 'node.js', 'nodejs'],
  ['Express', 'backend-js', '=Express', 'express.js', 'expressjs'],
  ['NestJS', 'backend-js', 'nestjs', 'nest.js'],
  ['Django', 'backend-py', 'django'],
  ['Flask', 'backend-py', 'flask'],
  ['FastAPI', 'backend-py', 'fastapi'],
  ['Spring Boot', 'backend-jvm', 'spring boot', 'springboot'],
  ['Ruby on Rails', 'backend-rb', 'rails', 'ruby on rails'],
  ['Laravel', 'backend-php', 'laravel'],
  ['Microservices', 'architecture', 'microservices', 'microservice', 'microservice architecture'],
  ['Distributed Systems', 'architecture', 'distributed systems', 'distributed computing'],
  ['System Design', 'architecture', 'system design'],
  ['Event-Driven Architecture', 'architecture', 'event-driven', 'event driven'],
  // Data stores
  ['PostgreSQL', 'sql-db', 'postgres', 'postgresql', 'psql'],
  ['MySQL', 'sql-db', 'mysql', 'mariadb'],
  ['SQL Server', 'sql-db', 'sql server', 'mssql', 't-sql'],
  ['SQLite', 'sql-db', 'sqlite'],
  ['Oracle Database', 'sql-db', 'oracle db', 'oracle database', 'pl/sql'],
  ['MongoDB', 'nosql-db', 'mongodb', 'mongo', 'mongoose'],
  ['DynamoDB', 'nosql-db', 'dynamodb'],
  ['Cassandra', 'nosql-db', 'cassandra'],
  ['Firebase', 'baas', 'firebase', 'firestore'],
  ['Supabase', 'baas', 'supabase'],
  ['Redis', 'cache', 'redis'],
  ['Elasticsearch', 'search', 'elasticsearch', 'opensearch', 'elk'],
  ['Kafka', 'messaging', 'kafka', 'apache kafka'],
  ['RabbitMQ', 'messaging', 'rabbitmq'],
  ['Prisma', 'orm', 'prisma'],
  ['Hibernate', 'orm', 'hibernate'],
  // Cloud & DevOps
  ['AWS', 'cloud', 'aws', 'amazon web services', 'ec2', 's3', 'aws lambda'],
  ['Google Cloud', 'cloud', 'gcp', 'google cloud', 'google cloud platform'],
  ['Azure', 'cloud', 'azure', 'microsoft azure'],
  ['Docker', 'container', 'docker', 'containerization', 'containers', 'dockerfile'],
  ['Kubernetes', 'orchestration', 'kubernetes', 'k8s', 'eks', 'gke', 'aks', 'helm'],
  ['Terraform', 'iac', 'terraform'],
  ['Ansible', 'iac', 'ansible'],
  ['CloudFormation', 'iac', 'cloudformation'],
  ['CI/CD', 'ci-cd', 'ci/cd', 'continuous integration', 'continuous delivery', 'continuous deployment'],
  ['GitHub Actions', 'ci-cd', 'github actions'],
  ['Jenkins', 'ci-cd', 'jenkins'],
  ['GitLab CI', 'ci-cd', 'gitlab ci', 'gitlab-ci'],
  ['Linux', 'os', 'linux', 'unix', 'ubuntu'],
  ['Nginx', 'web-server', 'nginx'],
  ['Git', 'vcs', 'git', 'github', 'gitlab', 'bitbucket'],
  ['Prometheus', 'observability', 'prometheus'],
  ['Grafana', 'observability', 'grafana'],
  ['Datadog', 'observability', 'datadog'],
  ['Serverless', 'cloud', 'serverless'],
  // Testing
  ['Jest', 'testing', 'jest'],
  ['Vitest', 'testing', 'vitest'],
  ['Cypress', 'e2e-testing', 'cypress'],
  ['Playwright', 'e2e-testing', 'playwright'],
  ['Selenium', 'e2e-testing', 'selenium'],
  ['PyTest', 'testing', 'pytest'],
  ['JUnit', 'testing', 'junit'],
  ['Unit Testing', 'testing', 'unit testing', 'unit tests', 'test-driven development', 'tdd'],
  // Data / ML
  ['Machine Learning', 'ml', 'machine learning', '=ML'],
  ['Deep Learning', 'ml', 'deep learning'],
  ['NLP', 'ml', 'nlp', 'natural language processing'],
  ['Computer Vision', 'ml', 'computer vision', 'opencv'],
  ['LLMs', 'genai', 'llm', 'llms', 'large language models', 'generative ai', 'genai', 'prompt engineering'],
  ['RAG', 'genai', 'rag', 'retrieval-augmented generation', 'retrieval augmented generation'],
  ['LangChain', 'genai', 'langchain'],
  ['TensorFlow', 'ml-framework', 'tensorflow', 'keras'],
  ['PyTorch', 'ml-framework', 'pytorch', 'torch'],
  ['scikit-learn', 'ml-framework', 'scikit-learn', 'sklearn'],
  ['Pandas', 'data-tools', 'pandas'],
  ['NumPy', 'data-tools', 'numpy'],
  ['Spark', 'big-data', '=Spark', 'apache spark', 'pyspark'],
  ['Hadoop', 'big-data', 'hadoop'],
  ['Airflow', 'data-pipeline', 'airflow', 'apache airflow'],
  ['dbt', 'data-pipeline', '=dbt'],
  ['ETL', 'data-pipeline', 'etl', 'elt', 'data pipelines', 'data pipeline'],
  ['Snowflake', 'warehouse', 'snowflake'],
  ['BigQuery', 'warehouse', 'bigquery'],
  ['Redshift', 'warehouse', 'redshift'],
  ['Tableau', 'bi', 'tableau'],
  ['Power BI', 'bi', 'power bi', 'powerbi'],
  ['Looker', 'bi', 'looker'],
  ['Excel', 'office', '=Excel', 'microsoft excel', 'spreadsheets'],
  ['Statistics', 'analytics', 'statistics', 'statistical analysis', 'a/b testing', 'hypothesis testing'],
  ['Data Analysis', 'analytics', 'data analysis', 'data analytics'],
  ['Data Visualization', 'analytics', 'data visualization', 'dashboards'],
  // Design & product
  ['Figma', 'design-tool', 'figma'],
  ['Adobe XD', 'design-tool', 'adobe xd'],
  ['Photoshop', 'design-tool', 'photoshop'],
  ['UI Design', 'design', 'ui design', 'user interface design'],
  ['UX Research', 'design', 'ux research', 'user research', 'usability testing'],
  ['Accessibility', 'design', 'accessibility', 'wcag', 'a11y'],
  ['Agile', 'process', 'agile', 'scrum', 'kanban', 'sprint planning'],
  ['Jira', 'process-tool', 'jira'],
  ['Product Management', 'product', 'product management', 'product roadmap', 'roadmapping'],
  ['Project Management', 'product', 'project management', 'pmp'],
  // Security
  ['Security', 'security', 'application security', 'appsec', 'owasp', 'penetration testing', 'cybersecurity'],
  ['OAuth', 'security', 'oauth', 'oauth2', 'openid connect', 'oidc', 'jwt', 'sso'],
  // Business
  ['SEO', 'marketing', 'seo', 'search engine optimization'],
  ['Google Analytics', 'marketing', 'google analytics'],
  ['Salesforce', 'crm', 'salesforce'],
  ['HubSpot', 'crm', 'hubspot'],
  ['Financial Modeling', 'finance', 'financial modeling', 'financial modelling'],
];

export const SOFT_SKILLS = [
  ['Communication', 'communication', 'communicate', 'written communication', 'verbal communication', 'presentation skills'],
  ['Leadership', 'leadership', 'lead a team', 'led a team', 'team lead'],
  ['Collaboration', 'collaboration', 'collaborate', 'collaborative', 'cross-functional', 'teamwork'],
  ['Problem-solving', 'problem-solving', 'problem solving', 'troubleshooting', 'analytical thinking', 'critical thinking'],
  ['Adaptability', 'adaptability', 'adaptable', 'fast-paced', 'ambiguity'],
  ['Mentoring', 'mentoring', 'mentor', 'mentorship', 'coaching'],
  ['Ownership', 'ownership', 'self-starter', 'self-motivated', 'proactive'],
  ['Stakeholder Management', 'stakeholder management', 'stakeholders', 'client-facing', 'customer-facing'],
  ['Time Management', 'time management', 'prioritization', 'prioritize', 'multitasking'],
  ['Attention to Detail', 'attention to detail', 'detail-oriented'],
];

// Phrases in which an alias does not mean the skill. They are blanked out before that one skill is
// matched, so "React Native" does not count as React and "R&D" does not count as the R language.
const NOT_THE_SKILL = {
  React: [/\bReact[\s-]+Native\b/gi],
  R: [/\bR\s*&\s*[A-Z]\b/g],
  Excel: [/\bExcel(?:s|led|ling)?\s+(?:at|in|as|with|when|under)\b/g],
  Express: [/\bAmerican\s+Express\b/gi, /\bExpress(?:es|ed|ing)?\s+(?:interest|yourself|your|ideas|concerns?|opinions?|gratitude)\b/g],
  Spark: [/\bSpark(?:s|ed|ing)?\s+(?:curiosity|joy|interest|innovation|change|conversations?|ideas|creativity|growth|engagement|excitement)\b/g],
};

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
}

function buildMatcher(alias) {
  const cs = alias.startsWith('=');
  const a = cs ? alias.slice(1) : alias;
  // Custom boundaries: tokens like "C++", ".NET" and "Node.js" end/start with non-word chars.
  const pattern = `(?<![A-Za-z0-9+#.])${escapeRe(a)}(?![A-Za-z0-9+#]|\\.[A-Za-z0-9]|-(?:to|based)\\b)`;
  return new RegExp(pattern, cs ? 'g' : 'gi');
}

export const SKILLS = RAW.map(([name, group, ...aliases]) => ({
  name,
  group,
  aliases,
  matchers: aliases.map(buildMatcher),
}));

export const SOFT = SOFT_SKILLS.map(([name, ...aliases]) => ({ name, group: 'soft', aliases, matchers: aliases.map(buildMatcher) }));

const BY_NAME = new Map([...SKILLS, ...SOFT].map((s) => [s.name.toLowerCase(), s]));

export function findSkill(name) {
  if (!name) return null;
  const n = String(name).trim().toLowerCase();
  if (BY_NAME.has(n)) return BY_NAME.get(n);
  return SKILLS.find((s) => s.aliases.some((a) => a.replace(/^=/, '').toLowerCase() === n)) || null;
}

// Canonicalize an arbitrary skill string; unknown skills are kept as-is (trimmed).
export function canonicalSkill(name) {
  const s = findSkill(name);
  return s ? s.name : String(name || '').trim();
}

export function skillGroup(name) {
  return findSkill(name)?.group || null;
}

// Extract known skills from free text. Returns Map<canonicalName, count>.
export function extractSkills(text, { soft = false } = {}) {
  const found = new Map();
  const src = String(text || '');
  for (const skill of soft ? SOFT : SKILLS) {
    const text = NOT_THE_SKILL[skill.name] ? NOT_THE_SKILL[skill.name].reduce((t, re) => t.replace(re, ' '), src) : src;
    let count = 0;
    for (const re of skill.matchers) {
      re.lastIndex = 0;
      const m = text.match(re);
      if (m) count += m.length;
    }
    if (count) found.set(skill.name, count);
  }
  // "Go" is also a common verb: only count it in list/technical contexts ("Go, Rust", "Python and Go",
  // "Go services"), never in phrases like "go to market".
  if (found.has('Go') && !/golang/i.test(src)) {
    const strictGo = /(?<![A-Za-z])Go(?=\s*(?:[,/)|]|\band\b|\bor\b|$|\.(?:\s|$))|\s+(?:programming|language|developer|engineer|services|microservices|code|modules|routines)\b)/;
    const verbless = src.replace(/\bGo\s+(?:to|ahead|back|live|over|for|through|beyond)\b/g, '').replace(/\blet['’]?s\s+go\b/gi, '');
    if (!strictGo.test(verbless)) found.delete('Go');
  }
  if (found.has('C') && found.size < 3) found.delete('C');
  return found;
}

export function sameGroup(a, b) {
  const ga = skillGroup(a);
  return Boolean(ga && ga === skillGroup(b));
}

// Cross-family pairs close enough for partial credit in either direction (one builds on the other).
const RELATED_PAIRS = [
  ['React', 'React Native'], ['React', 'Next.js'], ['Vue', 'Nuxt'], ['JavaScript', 'TypeScript'],
  ['Python', 'Django'], ['Python', 'Flask'], ['Python', 'FastAPI'],
  ['Java', 'Spring Boot'], ['Ruby', 'Ruby on Rails'], ['PHP', 'Laravel'], ['C#', '.NET'],
];

export function explicitlyRelated(a, b) {
  const x = canonicalSkill(a);
  const y = canonicalSkill(b);
  return RELATED_PAIRS.some(([p, q]) => (p === x && q === y) || (p === y && q === x));
}
