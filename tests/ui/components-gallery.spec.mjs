import { expect, test } from '@playwright/test';
import { join } from 'node:path';

test('La galerie montre chaque variante du bouton sur mobile et desktop', async ({
  page,
}, testInfo) => {
  await page.goto('/ui/components');
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  const variants = ['primary', 'coral', 'secondary', 'outline', 'ghost', 'soft', 'danger'];
  for (const variant of variants) {
    const sample = page.locator('#buttons').getByText(variant, { exact: true });
    await expect(sample).toHaveCount(1);
  }
  const primary = page.locator('#buttons app-ui-button').first().locator('button');
  await expect(primary).toBeVisible();
  await expect(page.locator('#buttons app-ui-button button:disabled')).toHaveCount(2);
  await expect(page.locator('#buttons app-ui-button button[aria-busy="true"]')).toHaveCount(1);
  await expect(page.locator('#buttons h4')).toHaveCount(0);
  const disabledButton = page.locator('#buttons app-ui-button button:disabled:not([aria-busy="true"])');
  const loadingButton = page.locator('#buttons app-ui-button button[aria-busy="true"]');
  await expect(loadingButton.locator('svg.animate-spin')).toBeVisible();
  expect(await disabledButton.evaluate(element => getComputedStyle(element).opacity)).toBe('0.5');
  expect(await loadingButton.evaluate(element => getComputedStyle(element).opacity)).toBe('1');
  await expect(page.locator('#alerts app-ui-alert')).toHaveCount(4);
  await expect(page.locator('#alerts app-ui-alert[variant="success"]')).toHaveCount(1);
  await expect(page.locator('app-ui-success-state')).toHaveCount(0);
  await expect(page.locator('img[src="/illustrations/cafe-terrace-desktop.svg"]')).toHaveCount(0);
  await expect(page.locator('#alerts app-ui-toast')).toHaveCount(0);
  await expect(page.locator('#badges app-ui-chip')).toHaveCount(1);
  const activityItems = page.locator('app-ui-activity-item');
  await expect(activityItems).toHaveCount(2);
  await expect(activityItems.locator('svg[lucideIcon="chevron-right"]')).toHaveCount(1);
  const slider = page.locator('#split-slider input[type="range"]');
  await expect(slider).toHaveValue('60');
  await slider.focus();
  await slider.press('ArrowRight');
  await expect(slider).toHaveValue('61');
  await expect(page.locator('#split-slider')).toContainText('61 % / 39 %');
  await slider.press('ArrowLeft');
  await expect(page.locator('app-ui-progress-bar [role="progressbar"]').first()).toBeVisible();
  const password = page.locator('#demo-password');
  const visibility = page.locator('app-password-input button');
  await expect(password).toHaveAttribute('type', 'password');
  await visibility.click();
  await expect(password).toHaveAttribute('type', 'text');
  await visibility.click();
  await expect(password).toHaveAttribute('type', 'password');
  const autocomplete = page.locator('#autocomplete-demo');
  await autocomplete.getByRole('combobox', { name: 'Rechercher' }).fill('Test');
  const sections = autocomplete.locator('details');
  await expect(sections).toHaveCount(3);
  for (const section of await sections.all()) {
    await expect(section.locator('summary')).toContainText('(4)');
    await expect(section.getByRole('listitem')).toHaveCount(3);
    await expect(section.locator('app-ui-list-item')).toHaveCount(3);
    await expect(section.getByRole('button', { name: /Tout voir/ })).toBeVisible();
  }
  const groupSummary = sections.nth(1).locator('summary');
  const chevron = groupSummary.locator('svg');
  await expect(chevron).toHaveAttribute('lucideIcon', 'chevron-down');
  await expect(chevron.locator('path')).toHaveCount(1);
  const openRotation = await chevron.evaluate(element => getComputedStyle(element).rotate);
  const alignment = await groupSummary.evaluate(element => {
    const summaryBox = element.getBoundingClientRect();
    const iconBox = element.querySelector('svg').getBoundingClientRect();
    return Math.abs((iconBox.y + iconBox.height / 2) - (summaryBox.y + summaryBox.height / 2));
  });
  expect(alignment).toBeLessThan(2);
  await groupSummary.click();
  await expect(sections.nth(1)).not.toHaveAttribute('open', '');
  await expect.poll(() => chevron.evaluate(element => getComputedStyle(element).rotate)).not.toBe(openRotation);
  const sharedAccordion = page.locator('app-ui-accordion details').last();
  const sharedChevron = sharedAccordion.locator('summary svg');
  await expect(sharedChevron).toHaveAttribute('lucideIcon', 'chevron-down');
  await expect(sharedChevron.locator('path')).toHaveCount(1);
  await sharedAccordion.locator('summary').click();
  await expect(sharedAccordion).toHaveAttribute('open', '');
  await expect.poll(() => sharedChevron.evaluate(element => getComputedStyle(element).rotate)).toBe('180deg');
  if (process.env.PR_UI_CAPTURE_DIR) {
    await page.screenshot({
      path: join(process.env.PR_UI_CAPTURE_DIR, `components-gallery-${testInfo.project.name}.png`),
      fullPage: true,
    });
  }
});

test('L’autocomplétion présente ses six états avec des résultats fictifs', async ({
  page,
}, testInfo) => {
  await page.goto('/ui/components');
  const demo = page.locator('#autocomplete-demo');
  await demo.scrollIntoViewIfNeeded();
  const input = demo.getByRole('combobox', { name: 'Rechercher' });
  const results = demo.locator('#global-expense-results');
  const capture = async (state) => {
    if (!process.env.PR_UI_CAPTURE_DIR || !['desktop', 'mobile'].includes(testInfo.project.name))
      return;
    await demo.screenshot({
      path: join(
        process.env.PR_UI_CAPTURE_DIR,
        `autocomplete-${state}-${testInfo.project.name}.png`,
      ),
    });
  };
  const choose = async (state) => {
    await demo.locator(`[data-search-state="${state}"] button`).click();
    await expect(demo.locator(`[data-search-state="${state}"] button`)).toBeVisible();
  };

  await expect(results).toHaveCount(0);
  await capture('closed');
  await input.click();
  await expect(input).toBeFocused();
  await expect(results).toHaveCount(0);
  await choose('focused');
  await expect(input).toBeFocused();
  await expect(results).toHaveCount(0);
  await capture('focused');

  await choose('typing');
  await expect(input).toHaveValue('Te');
  await expect(results.getByRole('status')).toContainText('Recherche en cours');
  await capture('typing');

  await choose('empty');
  await expect(input).toHaveValue('xyz');
  await expect(results.locator('summary')).toHaveCount(3);
  for (const section of await results.locator('details').all())
    await expect(section.locator('summary')).toContainText('(0)');
  await expect(results).toContainText('Aucune dépense trouvée.');
  await capture('empty');

  await choose('partial');
  await expect(input).toHaveValue('Repas');
  await expect(results.locator('summary').nth(0)).toContainText('(1)');
  await expect(results.locator('summary').nth(1)).toContainText('(0)');
  await expect(results.locator('summary').nth(2)).toContainText('(0)');
  await expect(results.getByRole('listitem')).toHaveCount(1);
  await expect(results.getByRole('listitem').first()).toContainText('21,00 $');
  await expect(results.getByRole('listitem').first()).toContainText('42,00 $');
  await expect(results.getByRole('listitem').first()).toContainText('À recevoir pour cette dépense : 21,00 $');
  await capture('partial');

  await choose('all');
  await expect(input).toHaveValue('Test');
  for (const section of await results.locator('details').all()) {
    await expect(section.locator('summary')).toContainText('(4)');
    await expect(section.getByRole('listitem')).toHaveCount(3);
  }
  await capture('all');
  await results.evaluate((element) => {
    element.scrollTop = element.scrollHeight;
  });
  await expect(results.locator('summary').nth(2)).toBeVisible();
  await capture('all-participants');
});
