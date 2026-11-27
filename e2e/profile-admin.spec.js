// Journey D (soft skills and personality, with portfolio privacy) and Journey E (a community report
// handled in the admin console), plus the contact inbox.
const { test, expect, signUp, signIn, pageApi, apiClient, setRole, uniqueEmail, PASSWORD } = require('./fixtures');

async function makeAdmin(browser, baseURL) {
  const email = uniqueEmail('admin');
  const c = await apiClient(baseURL);
  await c.post('/api/auth/register', { name: 'Ada Admin', email, password: PASSWORD });
  await c.ctx.dispose();
  setRole(email, 'admin');
  return signIn(browser, email);
}

test('soft skills and personality: linked evidence, radar preview, and separate portfolio switches (Journey D)', async ({ page, browser }) => {
  await signUp(page, { name: 'Pat Profile' });
  const api = await pageApi(page);
  await api.post('/api/resumes', { title: 'Main', sections: [{ id: 's1', type: 'experience', title: 'Experience', items: [{ id: 'e1', title: 'Team Lead', subtitle: 'Acme', bullets: ['Led a team of four'] }] }] });
  const portfolio = await api.put('/api/portfolio', { displayName: 'Pat Profile', headline: 'Engineer', skills: ['Go'] });
  await api.post('/api/portfolio/publish');

  await page.goto('/career-profile');
  for (const s of ['Leadership', 'Communication', 'Problem-solving']) await page.getByRole('button', { name: s, exact: true }).click();
  await page.getByLabel('Link Leadership to an experience').selectOption({ label: 'Team Lead · Acme (Main)' });
  await page.getByRole('radio', { name: '5 of 5' }).first().click();
  await page.getByRole('button', { name: 'Save soft skills' }).click();
  await expect(page.getByText('Soft skills saved')).toBeVisible();
  await expect(page.getByText('Team Lead · Acme').first()).toBeVisible();
  await expect(page.getByRole('img', { name: /Self-assessed soft skills: Leadership 5 of 5/ })).toBeVisible();

  await page.getByLabel('MBTI type').selectOption('INTJ');
  await page.getByRole('button', { name: 'Save snapshot' }).click();
  await expect(page.getByText('Personality snapshot saved')).toBeVisible();

  const switches = page.getByRole('switch', { name: /Show on my portfolio/ });
  await switches.first().click();
  await expect(page.getByText('Shown on your portfolio')).toBeVisible();

  const anon = await browser.newContext();
  const pub = await anon.newPage();
  await pub.goto(`/p/${portfolio.slug}`);
  await expect(pub.getByText('Strengths')).toBeVisible();
  await expect(pub.getByText('Self-assessed')).toBeVisible();
  await expect(pub.getByText('Leadership')).toBeVisible();
  await expect(pub.getByText('Personality snapshot')).toHaveCount(0);
  await expect(pub.locator('body')).not.toContainText('Led a team of four');

  await switches.nth(1).click();
  await expect(page.getByText('Shown on your portfolio').last()).toBeVisible();
  await pub.reload();
  await expect(pub.getByText('Personality snapshot')).toBeVisible();
  await expect(pub.getByText('INTJ')).toBeVisible();
  await expect(pub.getByText(/Self-reported by Pat Profile/)).toBeVisible();
  await anon.close();
});

test('community report → admin hides it → gone publicly → restored, with history (Journey E)', async ({ page, browser, baseURL }) => {
  const author = await apiClient(baseURL);
  await author.post('/api/auth/register', { name: 'Avery Author', email: uniqueEmail('author'), password: PASSWORD });
  const resume = await author.post('/api/resumes', { title: 'For feedback', summary: 'Engineer.' });
  const post = await author.post('/api/community', { resumeId: resume.id, title: 'Free followers at spam.example', anonymous: false });

  await signUp(page, { name: 'Riley Reporter' });
  await page.goto(`/community/${post.id}`);
  await page.getByRole('button', { name: 'Report', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('What kind of problem?').selectOption('spam');
  await dialog.getByLabel('Details').fill('This is an advert, not a review request.');
  await dialog.getByRole('button', { name: 'Report' }).click();
  await expect(page.getByText('Reported. A moderator will review it.')).toBeVisible();

  const { ctx, page: admin } = await makeAdmin(browser, baseURL);
  await admin.goto('/admin');
  await admin.getByRole('tab', { name: /Moderation/ }).click();
  const item = admin.locator('li', { hasText: 'Free followers at spam.example' });
  await expect(item).toContainText('spam');
  await item.getByRole('button', { name: 'Review' }).click();
  const review = admin.getByRole('dialog');
  await expect(review).toContainText('This is an advert, not a review request.');
  await review.getByLabel('Moderation note').fill('Advertising is not allowed.');
  await review.getByRole('button', { name: 'Hide', exact: true }).click();
  await expect(admin.getByText(/Hide done · 1 report\(s\) closed/)).toBeVisible();
  await expect(review.getByText('Advertising is not allowed.').first()).toBeVisible();

  await page.goto('/community');
  await expect(page.getByText('Free followers at spam.example')).toHaveCount(0);

  await review.getByRole('button', { name: 'Restore' }).click();
  await expect(admin.getByText(/Restore done/)).toBeVisible();
  await expect(review.locator('ol li')).toHaveCount(2);
  await page.reload();
  await expect(page.getByText('Free followers at spam.example')).toBeVisible();
  await ctx.close();
  await author.ctx.dispose();
});

test('contact inbox: a message is received, read, answered and archived', async ({ browser, baseURL }) => {
  const visitor = await browser.newContext();
  const v = await visitor.newPage();
  await v.goto('/contact');
  await v.getByLabel('Name').fill('Quinn Visitor');
  await v.getByLabel('Email').fill('quinn@example.org');
  await v.getByLabel('Topic').selectOption('support');
  await v.getByLabel('Message').fill('The export button does nothing in my browser.');
  await v.getByRole('button', { name: 'Send message' }).click();
  await expect(v.getByText(/received/i)).toBeVisible();
  await visitor.close();

  const { ctx, page: admin } = await makeAdmin(browser, baseURL);
  await admin.goto('/admin');
  await admin.getByRole('tab', { name: /Contact inbox/ }).click();
  await admin.getByLabel('Search messages').fill('export button');
  await admin.getByRole('button', { name: 'Search' }).click();
  const row = admin.getByRole('button', { name: /Quinn Visitor/ });
  await expect(row.getByLabel('Unread')).toBeVisible();
  await row.click();
  await expect(admin.getByText('The export button does nothing in my browser.')).toBeVisible();
  await expect(row.getByLabel('Unread')).toHaveCount(0);
  await admin.getByRole('button', { name: 'Mark unread' }).click();
  await expect(admin.getByText('Marked unread')).toBeVisible();
  await admin.getByLabel('Response status', { exact: true }).selectOption('responded');
  await expect(admin.getByText('Response status updated')).toBeVisible();
  await expect(admin.getByRole('link', { name: 'Reply by email' })).toHaveAttribute('href', /^mailto:quinn@example\.org/);
  await admin.getByRole('button', { name: 'Archive' }).click();
  await expect(admin.getByText('Archived', { exact: true }).first()).toBeVisible();
  await admin.getByLabel('Mailbox').selectOption('archived');
  await expect(admin.getByRole('button', { name: /Quinn Visitor/ })).toBeVisible();
  await ctx.close();
});
