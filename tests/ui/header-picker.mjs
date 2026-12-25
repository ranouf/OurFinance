import { expect } from '@playwright/test';

const labels = { famille: 'Famille recette · CAD', voyage: 'Voyage recette · EUR' };

export async function selectHeaderGroup(page, groupId, label = labels[groupId]) {
  const picker = page.locator('#header-group');
  await picker.click();
  await page.locator('#header-group-listbox').getByRole('option', { name: label.split(' · ')[0] }).click();
}

export async function expectHeaderGroup(page, groupId, label = labels[groupId]) {
  const picker = page.locator('#header-group');
  await expect(picker).toContainText(label.split(' · ')[0]);
  const currency = label.split(' · ')[1];
  if (currency === 'CAD') await expect(picker.locator('img[src="/flags/ca.svg"]')).toBeVisible();
  if (currency === 'EUR') await expect(picker.locator('img[src="/flags/eu.svg"]')).toBeVisible();
}
