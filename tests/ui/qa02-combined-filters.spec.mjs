import { test, expect, login } from './fixtures.mjs';

test('QA-02 D3 · catégorie, participant et recherche se combinent', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  const history = page.locator('app-expense-history');
  await history.locator('#history-category').click();
  await history.getByRole('option', { name: /Restaurant/ }).click();
  await history.getByText('Plus de filtres').click();
  await history.locator('#history-participant').click();
  await history.getByRole('option', { name: 'Moi', exact: true }).click();
  await history.getByRole('searchbox', { name: 'Rechercher dans tout l’historique' }).fill('Repas');
  await history.getByRole('button', { name: 'Rechercher', exact: true }).click();
  await expect(history.getByText('Repas de recette')).toBeVisible();
  await expect(history.getByRole('button', { name: 'Retirer le filtre Catégorie' })).toBeVisible();
  await expect(history.getByRole('button', { name: 'Retirer le filtre Participant' })).toBeVisible();
  await expect(history.getByRole('button', { name: 'Retirer le filtre Rechercher' })).toBeVisible();
  await history.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
  await expect(history.getByText('Repas de recette')).toBeVisible();
  await expect(history.getByRole('button', { name: 'Retirer le filtre Participant' })).toHaveCount(0);
});
