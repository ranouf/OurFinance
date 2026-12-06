import { test, expect, login } from './fixtures.mjs';

test('QA-02 D1 · un brouillon conserve ou abandonne ses valeurs sans écriture', async ({ page }) => {
  const writes = [];
  page.on('request', request => {
    if (request.method() === 'POST' && /\/groups\/[^/]+\/expenses$/.test(new URL(request.url()).pathname)) writes.push(request.url());
  });
  await login(page);
  await page.goto('/expenses?action=add');
  const form = page.locator('app-expense-form');
  const mobile = (page.viewportSize()?.width ?? 0) < 1280;
  const description = form.locator(mobile ? '[name=mobileDescription]' : '[name=description]');
  await description.fill('Brouillon QA-02');
  await page.getByRole('link', { name: 'Groupes', exact: true }).filter({ visible: true }).first().click();
  const dialog = page.getByRole('dialog', { name: 'Quitter la dépense ?' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: /Garder|Conserver/i }).click();
  await expect(description).toHaveValue('Brouillon QA-02');
  await page.getByRole('link', { name: 'Groupes', exact: true }).filter({ visible: true }).first().click();
  await dialog.getByRole('button', { name: /Quitter|Abandonner/i }).click();
  await expect(page).toHaveURL(/\/groups$/);
  expect(writes).toEqual([]);
});

test('QA-02 D1 · deux activations immédiates du bouton émettent un seul POST', async ({ page }, testInfo) => {
  let writes = 0;
  await page.route('https://worker.invalid/groups/*/expenses', async route => {
    writes++;
    const body = route.request().postDataJSON();
    await new Promise(resolve => setTimeout(resolve, 400));
    await route.fulfill({ status: 201, json: { expenseId: body.idempotencyKey } });
  });
  await login(page);
  await page.goto('/expenses?action=add');
  const form = page.locator('app-expense-form');
  const mobile = (page.viewportSize()?.width ?? 0) < 1280;
  await form.locator(mobile ? '[name=mobileDescription]' : '[name=description]').fill('Double clic QA-02');
  await form.locator(mobile ? '[name=mobileAmount]' : '[name=amount]').fill('10.01');
  const created = page.waitForResponse(response => response.request().method() === 'POST' && /\/groups\/[^/]+\/expenses$/.test(new URL(response.url()).pathname));
  await form.locator('button[type=submit]').filter({ visible: true }).evaluate(button => { button.click(); button.click(); });
  await created;
  if (testInfo.project.name === 'desktop') await expect(form.getByText('Dépense enregistrée.')).toBeVisible({ timeout: 15000 });
  else await expect(form).toBeHidden({ timeout: 15000 });
  expect(writes).toBe(1);
});
