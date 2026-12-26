import { test, expect, login } from './fixtures.mjs';

const fictionalToken = 'x'.repeat(43);
const width = page => page.viewportSize()?.width ?? 0;

test('D1 · deux dépenses à la suite sont enregistrées toutes les deux', async ({ page }) => {
  test.skip(width(page) < 1280, 'Le formulaire mobile se ferme après chaque dépense');
  await login(page);
  const requests = [];
  await page.route('https://worker.invalid/groups/famille/expenses', async route => {
    const body = route.request().postDataJSON();
    requests.push(body);
    await route.fulfill({ status: 201, json: { expenseId: body.idempotencyKey } });
  });
  await page.goto('/expenses?action=add');
  const form = page.locator('app-expense-form');
  const save = async (label, amount) => {
    await form.locator('[name=description]').fill(label);
    await form.locator('[name=amount]').fill(amount);
    await form.getByRole('button', { name: 'Enregistrer la dépense' }).click();
    await expect(form.locator('[name=description]')).toHaveValue('');
    await expect(form.getByText('Dépense enregistrée.')).toBeVisible();
  };
  await save('Première dépense', '10,01');
  await save('Deuxième dépense', '1 234,50');
  // Deux dépenses identiques restent deux dépenses.
  await save('Deuxième dépense', '1 234,50');
  expect(requests.map(body => [body.description, body.amountMinor])).toEqual([
    ['Première dépense', 1001], ['Deuxième dépense', 123450], ['Deuxième dépense', 123450],
  ]);
  expect(new Set(requests.map(body => body.idempotencyKey)).size).toBe(3);
});

test('D1 · une part invalide n’accuse pas le montant total', async ({ page }) => {
  test.skip(width(page) < 1280, 'Calculateur détaillé du formulaire desktop');
  await login(page);
  await page.goto('/expenses?action=add');
  const form = page.locator('app-expense-form');
  await form.locator('[name=amount]').fill('10,01');
  await form.getByRole('button', { name: 'Changer la répartition' }).click();
  await form.locator('#desktop-expense-split-mode').click();
  await form.getByRole('option', { name: /Montants exacts/ }).click();
  const values = form.getByRole('textbox', { name: /Valeur pour/ });
  await values.nth(0).fill('abc');
  await form.getByRole('button', { name: 'Valider la répartition' }).click();
  await expect(form.getByText('Montant invalide pour cette devise')).toHaveCount(1);
  await values.nth(0).fill('5');
  await expect(form.getByText('Montant invalide pour cette devise')).toHaveCount(0);
  await form.getByRole('button', { name: 'Retour' }).click();
  await expect(form.locator('[name=amount]')).not.toHaveAttribute('aria-invalid', 'true');
});

test('D3 · après une modification, « Ajouter une dépense » ouvre un formulaire vide', async ({ page }) => {
  test.skip(width(page) >= 1024, 'Panneau mobile');
  await login(page);
  await page.route('https://worker.invalid/groups/famille/expenses/repas', route => route.fulfill({ status: 204 }));
  await page.goto('/expenses');
  await page.locator('#expense-repas summary').click();
  const form = page.locator('app-expense-form');
  await expect(form.locator('[name=mobileDescription]')).toHaveValue('Repas de recette');
  await form.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(form.getByRole('dialog', { name: 'Modifier la dépense' })).toHaveCount(0);
  await expect(page.getByText('Dépense modifiée.')).toBeVisible();
  await page.getByRole('button', { name: 'Actions rapides' }).click();
  await page.getByRole('link', { name: 'Ajouter une dépense' }).click();
  await expect(form.getByRole('dialog', { name: 'Ajouter une dépense' })).toBeVisible();
  await expect(form.locator('[name=mobileDescription]')).toHaveValue('');
});

test('I1 · une invitation inutilisable laisse revenir dans l’app', async ({ page }) => {
  await login(page);
  await page.route('https://worker.invalid/qr-invitations/preview', route => route.fulfill({ status: 409, json: { error: 'already_member' } }));
  await page.goto(`/join#invite=${fictionalToken}`);
  const card = page.locator('app-invite-acceptance-card');
  await expect(card.getByText('Vous faites déjà partie de ce groupe.')).toBeVisible();
  await card.getByRole('button', { name: 'Pas maintenant' }).click();
  await expect(page).toHaveURL(/\/dashboard$/);
  await page.goto('/groups');
  await expect(page).toHaveURL(/\/groups$/);
});

test('G1 · un lien d’invitation collé ouvre l’invitation', async ({ page }) => {
  test.skip(width(page) < 1024, 'Même champ sur mobile');
  await login(page);
  await page.route('https://worker.invalid/qr-invitations/preview', route => route.fulfill({ json: { groupName: 'Groupe invité', currency: 'CAD', expiresAt: '2099-01-01T12:00:00Z' } }));
  await page.goto('/groups');
  await page.getByRole('button', { name: 'Rejoindre par QR, code ou lien' }).click();
  const paste = text => page.locator('#groups-invite-link').evaluate((input, value) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData('text/plain', value);
    input.dispatchEvent(new ClipboardEvent('paste', { clipboardData, bubbles: true, cancelable: true }));
  }, text);
  await paste('https://ailleurs.invalid/join');
  await expect(page.getByText(/lien d’invitation n’est pas valide/)).toBeVisible();
  await paste(`${new URL(page.url()).origin}/join#invite=${fictionalToken}`);
  await expect(page.locator('app-invite-acceptance-card').getByRole('heading', { name: 'Groupe invité' })).toBeVisible();
});

test('G1 · créer un groupe sans nom montre le champ à remplir, et Échap ne ferme que la liste', async ({ page }) => {
  await login(page);
  await page.goto('/groups?action=create');
  const dialog = page.getByRole('dialog', { name: 'Créer un groupe' });
  await expect(dialog).toBeVisible();
  await dialog.getByRole('button', { name: 'Créer un groupe', exact: true }).click();
  await expect(dialog.getByText('Entrez un nom de groupe.')).toBeVisible();
  await expect(dialog.locator('#group-name')).toHaveAttribute('aria-invalid', 'true');
  await expect(dialog.locator('#group-name')).toBeFocused();
  await expect(dialog.getByText('Création du groupe impossible.')).toHaveCount(0);
  await dialog.locator('#group-name').fill('Vacances');
  await expect(dialog.getByText('Entrez un nom de groupe.')).toHaveCount(0);
  await dialog.locator('#group-icon').click();
  await expect(dialog.getByRole('listbox')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog.getByRole('listbox')).toHaveCount(0);
  await expect(dialog).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

test('G2 · personnaliser un groupe confirme l’enregistrement', async ({ page }) => {
  test.skip(width(page) < 1024, 'Paramètres en onglets sur ordinateur');
  await login(page);
  await page.route('https://worker.invalid/groups/famille/metadata', route => route.fulfill({ json: {} }));
  await page.goto('/groups');
  await page.locator('app-ui-section-navigation').getByRole('button', { name: 'Paramètres' }).click();
  const panel = page.locator('app-group-metadata-panel');
  await panel.locator('#metadata-description').fill('Description fictive');
  await panel.getByRole('button', { name: /Enregistrer/ }).click();
  await expect(panel.getByText('Groupe mis à jour.')).toBeVisible();
  await page.waitForTimeout(1_000);
  await expect(panel.getByText('Groupe mis à jour.')).toBeVisible();
});

test('A2 · changer de formulaire retire l’erreur et change la consigne', async ({ page }) => {
  await page.goto('/login');
  await page.locator('form button[type=submit]').click();
  await expect(page.locator('#login-email-error')).toBeVisible();
  await page.getByRole('button', { name: 'Mot de passe oublié' }).click();
  await expect(page.locator('#login-email-error')).toHaveCount(0);
  await expect(page.getByText('Indiquez votre adresse courriel pour recevoir un lien de réinitialisation.')).toBeVisible();
  await expect(page.getByText('Connectez-vous pour retrouver vos groupes et vos dépenses.')).toHaveCount(0);
});

test.describe('date locale', () => {
  // À toute heure, l'un de ces deux fuseaux n'est pas au même jour que l'heure universelle.
  const timezoneId = new Date().getUTCHours() >= 10 ? 'Pacific/Kiritimati' : 'Pacific/Midway';
  test.use({ timezoneId });

  test('D1 · une nouvelle dépense porte la date du jour de l’appareil', async ({ page }) => {
    test.skip(width(page) < 1280, 'La date est visible sur ordinateur');
    await login(page);
    await page.goto('/expenses?action=add');
    const today = await page.evaluate(() => {
      const now = new Date();
      return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
    });
    await expect(page.locator('app-expense-form [name=date]')).toHaveValue(today);
  });
});
