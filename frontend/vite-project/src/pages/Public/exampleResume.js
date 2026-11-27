// Fictional example used only for the marketing preview on the landing page.
export const EXAMPLE_RESUME = {
  templateId: 'modern',
  style: { accentColor: '#6d28d9', fontFamily: 'sans', density: 'comfortable', pageSize: 'A4', showPhoto: false },
  personal: { fullName: 'Alex Example', headline: 'Frontend Engineer · React & TypeScript', email: 'alex@example.com', location: 'Example City', github: 'github.com/example' },
  summary: 'Frontend engineer who builds accessible, data-heavy web apps. Fictional profile shown to illustrate the Modern Technical template.',
  sections: [
    { id: 'x1', type: 'experience', title: 'Experience', visible: true, items: [
      { id: 'e1', title: 'Frontend Engineer', subtitle: 'Example Analytics Co.', startDate: '2022-03', current: true, endDate: '', bullets: ['Built reusable React dashboard components and integrated REST APIs for internal reporting.', 'Introduced component tests with Vitest and Playwright for critical flows.'], tags: [], kind: 'job' },
    ] },
    { id: 'x2', type: 'skills', title: 'Skills', visible: true, items: [{ id: 'e2', title: 'Frontend', tags: ['React', 'TypeScript', 'Tailwind CSS', 'Vite'] }, { id: 'e3', title: 'Backend', tags: ['Node.js', 'PostgreSQL', 'Docker'] }] },
  ],
};
