// Employer verification end to end: a recruiter cannot reach candidates until an admin (created
// with the real set-role script) verifies the employer; then search and invitations work, and the
// candidate sees a verified badge.
const { test, expect, signUp, apiClient, setRole, uniqueEmail, PASSWORD } = require('./fixtures');

test('recruiter verification → admin approval → candidate discovery and invitation', async ({ page, browser, baseURL }) => {
  // Candidate who opted in and published a portfolio.
  const cand = await apiClient(baseURL);
  await cand.post('/api/auth/register', { name: 'Casey Candidate', email: uniqueEmail('casey'), password: PASSWORD });
  await cand.put('/api/portfolio', { displayName: 'Casey Candidate', headline: 'Frontend Engineer', skills: ['React', 'TypeScript'] });
  await cand.post('/api/portfolio/publish');
  await cand.patch('/api/users/me', { recruiterVisible: true });

  // Recruiter signs up and is asked to verify before seeing anyone.
  await signUp(page, { name: 'Riley Recruiter', recruiter: true, company: 'Example Corp' });
  await expect(page.getByRole('heading', { name: 'Employer verification' })).toBeVisible();
  await expect(page.getByText('Casey Candidate')).toHaveCount(0);
  await page.getByLabel('Company website').fill('https://www.example.com');
  await page.getByLabel('Your job title').fill('Talent Partner');
  await page.getByRole('button', { name: 'Submit for verification' }).click();
  await expect(page.getByText('Under review', { exact: true })).toBeVisible();

  // Admin reviews the request in the console.
  const adminEmail = uniqueEmail('admin');
  const adm = await apiClient(baseURL);
  await adm.post('/api/auth/register', { name: 'Ada Admin', email: adminEmail, password: PASSWORD });
  setRole(adminEmail, 'admin');
  const adminCtx = await browser.newContext();
  const admin = await adminCtx.newPage();
  await admin.goto('/login');
  await admin.getByLabel('Email address').fill(adminEmail);
  await admin.getByLabel('Password', { exact: true }).fill(PASSWORD);
  await admin.getByRole('button', { name: 'Sign in' }).click();
  await admin.getByRole('link', { name: 'Admin console' }).click();
  await expect(admin).toHaveURL(/\/admin$/);
  const card = admin.locator('.card', { hasText: 'Riley Recruiter' });
  await expect(card).toContainText('Email domain matches example.com');
  await card.getByRole('button', { name: 'Verify employer' }).click();
  await expect(admin.getByText('Riley Recruiter verified')).toBeVisible();
  await adminCtx.close();

  // Recruiter can now discover and invite the candidate.
  await page.reload();
  const candidateCard = page.locator('.card', { hasText: 'Casey Candidate' });
  await expect(candidateCard).toBeVisible();
  await candidateCard.getByRole('button', { name: 'Invite' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Role').fill('Frontend Engineer');
  await dialog.getByLabel('Message').fill('We would love to talk about our frontend platform team.');
  await dialog.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('Invitation sent')).toBeVisible();

  const invitations = await cand.get('/api/invitations');
  expect(invitations).toHaveLength(1);
  expect(invitations[0]).toMatchObject({ recruiter: 'Riley Recruiter', recruiterVerified: true, role: 'Frontend Engineer' });
  await Promise.all([cand.ctx.dispose(), adm.ctx.dispose()]);
});
