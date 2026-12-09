import { expect } from '@playwright/test';

const labels = { famille: 'Famille recette · CAD', voyage: 'Voyage recette · EUR' };

export async function selectHeaderGroup(page, groupId, label = labels[groupId]) {
  const picker = page.locator('#header-group');
  await picker.click();
  await page.locator('#header-group-listbox').getByRole('option', { name: label.split(' · ')[0] }).click();
}

export async function expectHeaderGroup(page, groupId, label = labels[groupId]) {
  await expect(page.locator('#header-group')).toContainText(label);
}
