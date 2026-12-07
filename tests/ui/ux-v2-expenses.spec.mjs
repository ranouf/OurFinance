import { test, expect, login } from './fixtures.mjs';
import { exportJWK, exportPKCS8, SignJWT } from 'jose';
import { handleRequest } from '../../workers/ourfinance-api/src/index';
import { testKeys, testKeyId } from './worker-keys.mjs';

function pngWithLocationMetadata(clean) {
  const data = Buffer.from('Comment\0GPS=45.5,-73.6');
  const type = Buffer.from('tEXt');
  const chunk = Buffer.alloc(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  type.copy(chunk, 4);
  data.copy(chunk, 8);
  let crc = 0xffffffff;
  for (const byte of Buffer.concat([type, data])) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  chunk.writeUInt32BE((crc ^ 0xffffffff) >>> 0, chunk.length - 4);
  return Buffer.concat([clean.subarray(0, 33), chunk, clean.subarray(33)]);
}

test('D2 · le formulaire traverse le handler HTTP Worker vers Firestore émulé', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1280, 'Le nouveau parcours mobile est couvert avec deux et trois participants par mobile-expense-repeat.spec.mjs');
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  expect(emulator).toBeTruthy();
  const { privateKey, publicKey } = await testKeys;
  const publicJwk = { ...await exportJWK(publicKey), kid: testKeyId, alg: 'RS256', use: 'sig' };
  const env = { FIREBASE_PROJECT_ID: 'ourfinance-test', ALLOWED_ORIGIN: 'http://127.0.0.1:4207', ENABLE_TEST_EXPENSES: 'true',
    API_RATE_LIMITER: { limit: async () => ({ success: true }) },
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: 'ourfinance-test', client_email: 'ui@ourfinance-test.iam.gserviceaccount.com', private_key: await exportPKCS8(privateKey) }) };
  const nativeFetch = globalThis.fetch;
  const transport = async (resource, init) => {
    const url = String(resource);
    if (url === 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com') return Response.json({ keys: [publicJwk] });
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'emulator-only' });
    if (!url.startsWith('https://firestore.googleapis.com/v1/')) return nativeFetch(resource, init);
    return nativeFetch(url.replace('https://firestore.googleapis.com/v1/', `http://${emulator}/v1/`), { ...init, headers: { ...init?.headers, Authorization: 'Bearer owner' } });
  };
  // The Auth emulator's unsigned browser token identifies the fixture user; the local bridge signs an equivalent test JWT for the real Worker HTTP handler.
  await page.route('https://worker.invalid/groups/*/expenses', async route => {
    const token = route.request().headers()['authorization']?.replace(/^Bearer /, '');
    const auth = await nativeFetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:lookup?key=demo', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
    });
    const uid = (await auth.json()).users?.[0]?.localId;
    expect(uid).toBeTruthy();
    const signedToken = await new SignJWT({ email: 'camille@example.invalid', email_verified: true })
      .setProtectedHeader({ alg: 'RS256', kid: testKeyId }).setIssuer('https://securetoken.google.com/ourfinance-test')
      .setAudience('ourfinance-test').setSubject(uid).setIssuedAt().setExpirationTime('10m').sign(privateKey);
    const request = new Request(route.request().url(), { method: 'POST', headers: {
      Authorization: `Bearer ${signedToken}`, Origin: env.ALLOWED_ORIGIN, 'CF-Connecting-IP': '127.0.0.1', 'Content-Type': 'application/json',
    }, body: route.request().postData() });
    globalThis.fetch = transport;
    try {
      const response = await handleRequest(request, env);
      await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
    } finally { globalThis.fetch = nativeFetch; }
  });
  await login(page);
  await page.goto('/expenses?action=add');
  const form = page.locator('app-expense-form');
  await expect(form.locator('#group')).toHaveCount(0);
  await expect(form.getByText('Enregistrez ou abandonnez ce brouillon avant de changer de groupe.')).toHaveCount(0);
  const description = `Repas intégré ${crypto.randomUUID().slice(0, 8)}`;
  await form.locator('[name=description]').fill(description);
  await form.locator('[name=amount]').fill('10.01');
  await expect(form.getByText('À recevoir pour cette dépense')).toBeVisible();
  await expect(form.getByText('Effet de cette dépense avant remboursements. Le solde actuel du groupe peut différer.')).toBeVisible();
  await form.getByRole('button', { name: 'Enregistrer la dépense' }).click();
  await expect(page.locator('app-expense-history').getByText(description)).toBeVisible({ timeout: 20_000 });
});

test('D1 · les filtres actifs sont visibles et peuvent être effacés', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  const history = page.locator('app-expense-history');
  await expect(history.getByText('Repas de recette')).toBeVisible();
  await expect(history.getByRole('button', { name: 'Actualiser' })).toHaveCount(0);
  await expect(history.locator('#history-group')).toHaveCount(0);
  await expect(history.locator('#expense-repas').getByText('Payé par : Moi')).toBeVisible();
  await expect(history.locator('#expense-repas').getByText('À recevoir pour cette dépense : 5,00 $')).toBeVisible();
  await history.getByRole('searchbox', { name: 'Rechercher dans tout l’historique' }).fill('inexistant');
  await history.getByRole('button', { name: 'Rechercher', exact: true }).click();
  await expect(history.getByRole('button', { name: 'Retirer le filtre Rechercher' })).toBeVisible();
  await expect(history.getByText('Repas de recette')).toHaveCount(0);
  await expect(history.getByText('Aucune dépense correspondante.')).toBeVisible();
  await history.getByRole('button', { name: 'Retirer le filtre Rechercher' }).click();
  await expect(history.getByText('Repas de recette')).toBeVisible();
  await history.getByRole('searchbox', { name: 'Rechercher dans tout l’historique' }).fill('inexistant');
  await history.getByRole('button', { name: 'Rechercher', exact: true }).click();
  await history.getByText('Plus de filtres', { exact: true }).click();
  await history.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
  await expect(history.getByRole('button', { name: 'Retirer le filtre Rechercher' })).toHaveCount(0);
  await expect(history.getByText('Repas de recette')).toBeVisible();
});

test('D1 · un groupe vide n’est pas présenté comme une recherche sans résultat', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  await page.getByRole('combobox', { name: 'Choisir un groupe' }).selectOption('voyage');
  const history = page.locator('app-expense-history');
  await expect(history.getByText('Aucune dépense enregistrée dans ce groupe.')).toBeVisible();
  await expect(history.getByText('Repas de recette')).toHaveCount(0);
});

test('D1 · la recherche venant de l’accueil applique le paramètre URL', async ({ page }) => {
  await login(page);
  await page.goto('/expenses?search=Repas');
  const history = page.locator('app-expense-history');
  await expect(history.getByText('Repas de recette')).toBeVisible();
  await expect(history.getByRole('button', { name: 'Retirer le filtre Rechercher' })).toBeVisible();
  await page.goto('/expenses?search=Introuvable');
  await expect(history.getByText('Aucune dépense correspondante.')).toBeVisible();
});

test('D1 · une catégorie filtrée reste visible et peut être retirée', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  const history = page.locator('app-expense-history');
  await history.locator('#history-category').click();
  await history.getByRole('option', { name: /Transport/ }).click();
  await expect(history.getByText('Aucune dépense correspondante.')).toBeVisible();
  await expect(history.getByRole('button', { name: 'Retirer le filtre Catégorie' })).toBeVisible();
  await history.getByRole('button', { name: 'Retirer le filtre Catégorie' }).click();
  await expect(history.getByText('Repas de recette')).toBeVisible();
});

test('D1 · le filtre participant est affiché puis retiré sans changer de groupe', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  const history = page.locator('app-expense-history');
  await history.getByText('Plus de filtres').click();
  await history.locator('#history-participant').click();
  await history.getByRole('option', { name: 'Moi', exact: true }).click();
  await expect(history.getByRole('button', { name: 'Retirer le filtre Participant' })).toBeVisible();
  await expect(history.getByText('Repas de recette')).toBeVisible();
  await history.getByRole('button', { name: 'Retirer le filtre Participant' }).click();
  await expect(history.getByRole('button', { name: 'Retirer le filtre Participant' })).toHaveCount(0);
});

test('D1 · la période inclusive peut être retirée sans perdre la liste', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  const history = page.locator('app-expense-history');
  await history.getByText('Plus de filtres').click();
  await history.locator('[name=historyFrom]').fill('2099-01-01');
  await expect(history.getByText(/Aucun résultat dans les pages parcourues|Aucune dépense correspondante/)).toBeVisible({ timeout: 20_000 });
  await expect(history.getByRole('button', { name: 'Retirer le filtre Du' })).toBeVisible();
  await history.getByRole('button', { name: 'Retirer le filtre Du' }).click();
  await expect(history.getByText('Repas de recette')).toBeVisible();
});

test('D1 · les bornes de date et de montant incluent la dépense à leurs limites', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  const history = page.locator('app-expense-history');
  await history.getByText('Plus de filtres', { exact: true }).click();
  await history.locator('[name=historyFrom]').fill('2026-11-19');
  await history.locator('[name=historyTo]').fill('2026-11-19');
  await history.locator('[name=historyAmountMin]').fill('10,01');
  await history.locator('[name=historyAmountMax]').fill('10,01');
  await expect(history.getByText('Repas de recette')).toBeVisible();
  await history.locator('[name=historyAmountMin]').fill('10,02');
  await expect(history.getByText('Repas de recette')).toHaveCount(0);
  await history.locator('[name=historyAmountMin]').fill('10,01');
  await history.locator('[name=historyTo]').fill('2026-11-18');
  await expect(history.getByRole('alert')).toBeVisible();
  await history.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
  await expect(history.getByRole('alert')).toHaveCount(0);
  await expect(history.getByText('Repas de recette')).toBeVisible();
});

test('D1 · réinitialiser efface ensemble la recherche, la catégorie et les filtres avancés', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  const history = page.locator('app-expense-history');
  await history.getByRole('searchbox', { name: 'Rechercher dans tout l’historique' }).fill('repas');
  await history.getByRole('button', { name: 'Rechercher', exact: true }).click();
  await history.locator('#history-category').click();
  await history.getByRole('option', { name: /Restaurant/ }).click();
  await history.getByText('Plus de filtres', { exact: true }).click();
  await history.locator('#history-participant').click();
  await history.getByRole('option', { name: 'Moi', exact: true }).click();
  await history.locator('[name=historyFrom]').fill('2026-11-19');
  await history.locator('[name=historyAmountMax]').fill('10,01');
  await expect(history.getByText('Repas de recette')).toBeVisible();
  await history.getByRole('button', { name: 'Réinitialiser les filtres' }).click();
  await expect(history.getByRole('searchbox', { name: 'Rechercher dans tout l’historique' })).toHaveValue('');
  await expect(history.locator('[name=historyFrom]')).toHaveValue('');
  await expect(history.locator('[name=historyAmountMax]')).toHaveValue('');
  await expect(history.getByRole('button', { name: /^Retirer le filtre/ })).toHaveCount(0);
  await expect(history.getByText('Repas de recette')).toBeVisible();
});

test('D2 · l’écart sous l’en-tête reste régulier sur liste et formulaire', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1280, 'Le panneau mobile est fixé au-dessus de la navigation et ne suit plus cet espacement');
  await login(page);
  for (const [url, content] of [['/expenses', 'app-expense-history > section'], ['/expenses?action=add', 'app-expense-form > section']]) {
    await page.goto(url);
    const heading = page.getByRole('heading', { name: 'Les dépenses' });
    const header = heading.locator('xpath=../..');
    const target = page.locator(content).filter({ visible: true });
    await expect(target).toBeVisible();
    const headerBox = await header.boundingBox();
    const targetBox = await target.boundingBox();
    expect(headerBox && targetBox).toBeTruthy();
    const gap = targetBox.y - (headerBox.y + headerBox.height);
    expect(gap).toBeGreaterThanOrEqual(12);
    expect(gap).toBeLessThanOrEqual(28);
  }
});

test('D2 · le formulaire montre la devise près du titre et le CTA corail à texte blanc', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1280, 'La devise et le bouton mobiles suivent la maquette validée et sont couverts par mobile-expense-repeat.spec.mjs');
  await login(page);
  await page.goto('/expenses?action=add');
  const form = page.locator('app-expense-form');
  await expect(form.getByRole('heading', { name: 'Nouvelle dépense' })).toBeVisible();
  await expect(form.getByLabel('Devise du groupe : CAD')).toBeVisible();
  const submit = form.locator('button[type="submit"]').filter({ visible: true });
  await expect(submit).toBeVisible();
  const colors = await submit.evaluate(button => {
    const style = getComputedStyle(button);
    return { background: style.backgroundColor, foreground: style.color };
  });
  expect(colors).toEqual({ background: 'rgb(255, 128, 109)', foreground: 'rgb(255, 255, 255)' });
});

test('D2 · plusieurs payeurs doivent couvrir exactement le montant', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1280, 'Contrôle avancé du formulaire desktop');
  const requests = [];
  await page.route('https://worker.invalid/groups/famille/expenses', async route => {
    requests.push(JSON.parse(route.request().postData()));
    await route.fulfill({ status: 201, json: { expenseId: requests[0].idempotencyKey } });
  });
  await login(page);
  await page.goto('/expenses?action=add');
  const form = page.locator('app-expense-form');
  await form.locator('[name=description]').fill('Dîner à deux payeurs');
  await form.locator('[name=amount]').fill('10.01');
  await form.getByRole('checkbox', { name: 'Plusieurs payeurs' }).check();
  const payers = form.getByRole('group', { name: 'Payé par' });
  await payers.getByRole('checkbox', { name: 'Moi' }).check();
  await payers.getByRole('checkbox', { name: /Autre membre/ }).check();
  const firstPayment = payers.getByRole('textbox', { name: 'Paiement de Moi' });
  const secondPayment = payers.getByRole('textbox', { name: /Paiement de Autre membre/ });
  await firstPayment.fill('4.00');
  await secondPayment.fill('6.00');
  await expect(form.getByText(/Paiements restants\s*:\s*0,01/)).toBeVisible();
  await expect(form.getByText(/fractions de centime/)).toBeVisible();
  await form.getByRole('button', { name: 'Changer la répartition' }).click();
  await expect(form.locator('[name=description]')).toHaveCount(0);
  await form.getByRole('button', { name: 'Valider la répartition' }).click();
  await expect(form.getByText('La somme des paiements doit égaler le montant.')).toBeVisible();
  await expect(form.getByRole('heading', { name: 'Changer la répartition' })).toBeVisible();
  await form.getByRole('button', { name: 'Retour' }).click();
  await secondPayment.fill('6.01');
  await expect(form.getByText('Paiements équilibrés')).toBeVisible();
  await form.getByRole('button', { name: 'Changer la répartition' }).click();
  await form.getByRole('button', { name: 'Valider la répartition' }).click();
  await expect(form.getByText('La somme des paiements doit égaler le montant.')).toHaveCount(0);
  await expect(form.locator('[name=description]')).toBeVisible();
  await expect(form.getByRole('region', { name: 'Impact de cette dépense' }).getByText('4,00 $')).toBeVisible();
  await form.getByRole('button', { name: 'Enregistrer la dépense' }).click();
  await expect(form.locator('[name=description]')).toHaveValue('');
  expect(requests).toHaveLength(1);
  expect(requests[0].payments.map(payment => payment.amountMinor).sort((a, b) => a - b)).toEqual([400, 601]);
  expect(requests[0].amountMinor).toBe(1001);
});

test('D3 · le détail distingue l’impact de l’opération du solde global', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  const history = page.locator('app-expense-history');
  await history.getByRole('searchbox', { name: 'Rechercher dans tout l’historique' }).fill('Repas');
  await history.getByRole('button', { name: 'Rechercher', exact: true }).click();
  await history.locator('#expense-repas').getByRole('button', { name: 'Voir les détails' }).click();
  await expect(history.getByRole('button', { name: 'Historique des dépenses' })).toBeVisible();
  await expect(history.locator('#expense-repas').getByText(/Groupe : Famille recette · CAD/)).toBeVisible();
  await expect(history.getByRole('searchbox', { name: 'Rechercher dans tout l’historique' })).toBeHidden();
  if ((page.viewportSize()?.width ?? 0) < 1280) await expect(page.getByRole('button', { name: /Ajouter une dépense/ })).toHaveCount(0);
  const impact = history.getByRole('region', { name: 'Impact de cette dépense' });
  await expect(impact.getByText('Payé par moi')).toBeVisible();
  await expect(impact.getByText('Ma part attribuée')).toBeVisible();
  await expect(impact.getByText('À recevoir pour cette dépense')).toBeVisible();
  await expect(impact.getByText('Effet de cette dépense avant remboursements. Le solde actuel du groupe peut différer.')).toBeVisible();
  await history.getByRole('button', { name: 'Historique des dépenses' }).click();
  await expect(history.getByRole('searchbox', { name: 'Rechercher dans tout l’historique' })).toBeVisible();
  await expect(history.getByRole('searchbox', { name: 'Rechercher dans tout l’historique' })).toHaveValue('Repas');
  await expect(history.getByRole('button', { name: 'Retirer le filtre Rechercher' })).toBeVisible();
  await expect(history.locator('#expense-repas summary')).toBeFocused();
});

test('D3 · fermer le détail rend le focus à la dépense sélectionnée', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  const row = page.locator('#expense-repas summary');
  await page.locator('#expense-repas').getByRole('button', { name: 'Voir les détails' }).click();
  await expect(page.getByRole('button', { name: /Historique des dépenses/ })).toBeVisible();
  await page.getByRole('button', { name: /Historique des dépenses/ }).click();
  await expect(row).toBeFocused();
  await expect(page.locator('#expense-repas details')).not.toHaveAttribute('open');
});

test('D3 · modifier recharge les montants et la répartition enregistrés', async ({ page }) => {
  await login(page);
  await page.goto('/expenses');
  await page.locator('#expense-repas summary').click();
  const form = page.locator('app-expense-form');
  const mobile = (page.viewportSize()?.width ?? 0) < 1280;
  await expect(form.getByRole(mobile ? 'dialog' : 'region', { name: 'Modifier la dépense' })).toBeVisible();
  if (mobile) {
    const editor = form.locator('section[aria-label="Modifier la dépense"]');
    const bounds = await editor.boundingBox();
    const navigation = await page.getByRole('navigation', { name: 'Navigation principale' }).boundingBox();
    expect(bounds && navigation).toBeTruthy();
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(navigation.y + 1);
    await expect(editor.getByRole('button', { name: 'Enregistrer les modifications' })).toBeVisible();
    await expect(form.locator('[name=mobileDescription]')).toHaveValue('Repas de recette');
    await expect(form.locator('[name=mobileAmount]')).toHaveValue('10.01');
    await expect(form.getByRole('listitem').filter({ hasText: 'Moi' })).toContainText('5,01');
    await expect(form.getByRole('listitem').filter({ hasText: /Autre membre/ })).toContainText('5,00');
  } else {
    await expect(form.locator('[name=description]')).toHaveValue('Repas de recette');
    await expect(form.locator('[name=amount]')).toHaveValue('10.01');
    await expect(form.locator('[name=date]')).toHaveValue('2026-11-19');
    await form.getByRole('button', { name: 'Changer la répartition' }).click();
    await expect(form.getByRole('heading', { name: 'Changer la répartition' })).toBeVisible();
    await expect(form.locator('[name=description]')).toHaveCount(0);
    await form.getByRole('button', { name: 'Retour' }).click();
    await expect(form.getByRole('listitem').filter({ hasText: 'Moi' })).toContainText('5,01');
    await expect(form.getByRole('listitem').filter({ hasText: /Autre membre/ })).toContainText('5,00');
  }
});

test('D3 · enregistrer une édition conserve le groupe et les parts affichées', async ({ page }) => {
  const requests = [];
  await page.route('https://worker.invalid/groups/famille/expenses/repas', async route => {
    requests.push({ method: route.request().method(), body: JSON.parse(route.request().postData()) });
    await route.fulfill({ status: 204 });
  });
  await login(page);
  await page.goto('/expenses');
  await page.locator('#expense-repas summary').click();
  const form = page.locator('app-expense-form');
  const descriptionInput = form.locator((page.viewportSize()?.width ?? 0) < 1280 ? '[name=mobileDescription]' : '[name=description]');
  await expect(descriptionInput).toHaveValue('Repas de recette');
  await descriptionInput.fill('Repas de recette modifié');
  await expect(descriptionInput).toHaveValue('Repas de recette modifié');
  await form.getByRole('button', { name: 'Enregistrer les modifications' }).click();
  await expect(form.getByRole('dialog', { name: 'Modifier la dépense' })).toHaveCount(0);
  await expect(form.getByRole('region', { name: 'Modifier la dépense' })).toHaveCount(0);
  expect(requests).toHaveLength(1);
  expect(requests[0].method).toBe('PATCH');
  expect(requests[0].body).toMatchObject({ description: 'Repas de recette modifié', currency: 'CAD', amountMinor: 1001 });
  expect(requests[0].body.payments.reduce((total, row) => total + row.amountMinor, 0)).toBe(1001);
});

test('D3 · une édition passe par le Worker et persiste dans Firestore émulé', async ({ page }) => {
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  expect(emulator).toBeTruthy();
  const root = `http://${emulator}/v1/projects/ourfinance-test/databases/(default)/documents/groups/famille`;
  const headers = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
  const id = `edition-fictive-${crypto.randomUUID()}`;
  const source = await fetch(`${root}/expenses/repas`, { headers });
  expect(source.ok).toBeTruthy();
  const original = await source.json();
  const fixture = await fetch(`${root}/expenses/${id}`, { method: 'PATCH', headers,
    body: JSON.stringify({ fields: { ...original.fields, date: { stringValue: '2026-10-19' }, description: { stringValue: 'Édition fictive' } } }),
  });
  expect(fixture.ok).toBeTruthy();
  const { privateKey, publicKey } = await testKeys;
  const publicJwk = { ...await exportJWK(publicKey), kid: testKeyId, alg: 'RS256', use: 'sig' };
  const env = { FIREBASE_PROJECT_ID: 'ourfinance-test', ALLOWED_ORIGIN: 'http://127.0.0.1:4207', ENABLE_TEST_EXPENSES: 'true',
    API_RATE_LIMITER: { limit: async () => ({ success: true }) },
    FIREBASE_SERVICE_ACCOUNT_JSON: JSON.stringify({ project_id: 'ourfinance-test', client_email: 'ui@ourfinance-test.iam.gserviceaccount.com', private_key: await exportPKCS8(privateKey) }) };
  const nativeFetch = globalThis.fetch;
  const transport = async (resource, init) => {
    const url = String(resource);
    if (url === 'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com') return Response.json({ keys: [publicJwk] });
    if (url === 'https://oauth2.googleapis.com/token') return Response.json({ access_token: 'emulator-only' });
    if (!url.startsWith('https://firestore.googleapis.com/v1/')) return nativeFetch(resource, init);
    return nativeFetch(url.replace('https://firestore.googleapis.com/v1/', `http://${emulator}/v1/`), { ...init, headers: { ...init?.headers, Authorization: 'Bearer owner' } });
  };
  try {
    await page.route(`https://worker.invalid/groups/famille/expenses/${id}`, async route => {
      expect(route.request().method()).toBe('PATCH');
      const token = route.request().headers()['authorization']?.replace(/^Bearer /, '');
      const auth = await nativeFetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:lookup?key=demo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: token }),
      });
      const uid = (await auth.json()).users?.[0]?.localId;
      expect(uid).toBeTruthy();
      const signedToken = await new SignJWT({ email: 'camille@example.invalid', email_verified: true })
        .setProtectedHeader({ alg: 'RS256', kid: testKeyId }).setIssuer('https://securetoken.google.com/ourfinance-test')
        .setAudience('ourfinance-test').setSubject(uid).setIssuedAt().setExpirationTime('10m').sign(privateKey);
      const request = new Request(route.request().url(), { method: 'PATCH', headers: {
        Authorization: `Bearer ${signedToken}`, Origin: env.ALLOWED_ORIGIN, 'CF-Connecting-IP': '127.0.0.1', 'Content-Type': 'application/json',
      }, body: route.request().postData() });
      globalThis.fetch = transport;
      try {
        const response = await handleRequest(request, env);
        await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body: await response.text() });
      } finally { globalThis.fetch = nativeFetch; }
    });
    await login(page);
    await page.goto('/expenses');
    const row = page.locator(`#expense-${id}`);
    await row.getByRole('button', { name: 'Voir les détails' }).click();
    await row.getByRole('button', { name: 'Modifier', exact: true }).click();
    const form = page.locator('app-expense-form');
    await form.locator((page.viewportSize()?.width ?? 0) < 1280 ? '[name=mobileDescription]' : '[name=description]').fill('Édition persistée');
    const responsePromise = page.waitForResponse(response => response.url().endsWith(`/groups/famille/expenses/${id}`) && response.request().method() === 'PATCH');
    await form.getByRole('button', { name: 'Enregistrer les modifications' }).click();
    const response = await responsePromise;
    expect(response.status()).toBe(204);
    await expect.poll(async () => (await fetch(`${root}/expenses/${id}`, { headers }).then(result => result.json())).fields.description.stringValue).toBe('Édition persistée');
    const saved = await fetch(`${root}/expenses/${id}`, { headers }).then(result => result.json());
    expect(Number(saved.fields.revision.integerValue)).toBe(1);
  } finally {
    await fetch(`${root}/expenses/${id}`, { method: 'DELETE', headers });
    await fetch(`${root}/activity/${id}_edit_1`, { method: 'DELETE', headers });
  }
});

test('D3 · un membre non auteur ne voit pas les actions de modification', async ({ page }) => {
  await login(page, 'alex@example.invalid');
  await page.goto('/expenses');
  const row = page.locator('#expense-repas');
  await row.getByRole('button', { name: 'Voir les détails' }).click();
  await expect(row.getByText('Repas de recette')).toBeVisible();
  await expect(row.getByRole('button', { name: 'Modifier', exact: true })).toHaveCount(0);
  await expect(row.getByRole('button', { name: 'Supprimer', exact: true })).toHaveCount(0);
});

test('D3 · la suppression exige confirmation puis actualise l’historique', async ({ page }) => {
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  expect(emulator).toBeTruthy();
  const collection = `http://${emulator}/v1/projects/ourfinance-test/databases/(default)/documents/groups/famille/expenses/`;
  const headers = { Authorization: 'Bearer owner', 'Content-Type': 'application/json' };
  const id = `suppression-fictive-${crypto.randomUUID()}`;
  const source = await fetch(`${collection}repas`, { headers });
  expect(source.ok).toBeTruthy();
  const original = await source.json();
  const fixture = await fetch(`${collection}${id}`, { method: 'PATCH', headers,
    body: JSON.stringify({ fields: { ...original.fields, date: { stringValue: '2026-10-19' }, description: { stringValue: 'Suppression fictive' } } }),
  });
  expect(fixture.ok).toBeTruthy();
  try {
    await page.route(`https://worker.invalid/groups/famille/expenses/${id}`, async route => {
      expect(route.request().method()).toBe('DELETE');
      const response = await fetch(`${collection}${id}`, { method: 'DELETE', headers });
      await route.fulfill({ status: response.status === 200 ? 204 : response.status });
    });
    await login(page);
    await page.goto('/expenses');
    const row = page.locator(`#expense-${id}`);
    await expect(row.getByText('Suppression fictive')).toBeVisible();
    await row.getByRole('button', { name: 'Voir les détails' }).click();
    await row.getByRole('button', { name: 'Supprimer', exact: true }).click();
    await expect(row.getByText('Retirer cette dépense des soldes et de l’historique ?')).toBeVisible();
    await row.getByRole('button', { name: 'Annuler' }).click();
    await expect(row).toBeVisible();
    await row.getByRole('button', { name: 'Supprimer', exact: true }).click();
    await row.getByRole('button', { name: 'Confirmer' }).click();
    await expect(row).toHaveCount(0);
    await expect(page.locator('app-expense-history').getByText('Dépense supprimée de l’historique.')).toBeVisible();
  } finally {
    await fetch(`${collection}${id}`, { method: 'DELETE', headers });
  }
});

test('D2 · une réponse perdue conserve la saisie et réutilise la clé de création', async ({ page }) => {
  const attempts = [];
  await page.route('https://worker.invalid/groups/famille/expenses', async route => {
    const body = JSON.parse(route.request().postData());
    attempts.push(body);
    if (attempts.length <= 2) return route.abort('failed');
    return route.fulfill({ status: 201, json: { expenseId: body.idempotencyKey } });
  });
  await login(page);
  await page.goto('/expenses?action=add');
  const form = page.locator('app-expense-form');
  const mobile = (page.viewportSize()?.width ?? 0) < 1280;
  const description = form.locator(mobile ? '[name=mobileDescription]' : '[name=description]');
  const amount = form.locator(mobile ? '[name=mobileAmount]' : '[name=amount]');
  const submit = form.getByRole('button', { name: mobile ? 'Ajouter la dépense' : 'Enregistrer la dépense' });
  await expect(form.getByText('Moi', { exact: true }).first()).toBeVisible();
  await description.fill('Dépense fictive à reprendre');
  await amount.fill('10.00');
  await submit.click();
  await expect(form.getByText(/La réponse a été perdue/).filter({ visible: true }).first()).toBeVisible({ timeout: 15_000 });
  await expect(description).toHaveValue('Dépense fictive à reprendre');
  await submit.click();
  if (mobile) await expect(page.getByRole('dialog', { name: 'Ajouter une dépense' })).toHaveCount(0);
  else await expect(description).toHaveValue('');
  expect(attempts).toHaveLength(3);
  expect(new Set(attempts.map(attempt => attempt.idempotencyKey)).size).toBe(1);
});

test('D1 · le formulaire desktop est visible sans bouton d’ajout redondant', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) < 1280, 'Formulaire permanent réservé au desktop');
  await login(page);
  await page.goto('/expenses');
  await expect(page.locator('app-expense-form')).toBeVisible();
  await expect(page.locator('header a[href="#expense-editor"]')).toHaveCount(0);
});

test('D4 · le menu + mobile laisse la dernière dépense visible et ouvre l’ajout', async ({ page }) => {
  test.skip((page.viewportSize()?.width ?? 0) >= 1280, 'Navigation inférieure réservée aux écrans étroits');
  await login(page);
  await page.goto('/expenses');
  const lastExpense = page.locator('app-expense-history li[id^="expense-"]').last();
  const addButton = page.getByRole('button', { name: 'Actions rapides' });
  await expect(lastExpense).toBeVisible();
  await expect(addButton).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  const expenseBounds = await lastExpense.boundingBox();
  const navigationBounds = await page.getByRole('navigation', { name: 'Navigation principale' }).boundingBox();
  expect(expenseBounds && navigationBounds).toBeTruthy();
  expect(expenseBounds.y + expenseBounds.height).toBeLessThan(navigationBounds.y);
  await addButton.click();
  await page.getByRole('link', { name: 'Ajouter une dépense' }).click();
  await expect(page.getByRole('heading', { name: 'Ajouter une dépense' })).toBeVisible();
});

test('D3 · un commentaire en échec garde le texte et reprend avec la même clé', async ({ page }) => {
  const attempts = [];
  await page.route('https://worker.invalid/groups/famille/expenses/repas/comments', async route => {
    attempts.push(JSON.parse(route.request().postData()));
    await route.fulfill({ status: attempts.length === 1 ? 503 : 201, json: attempts.length === 1 ? { error: 'unavailable' } : { id: 'commentaire-fictif' } });
  });
  await login(page);
  await page.goto('/expenses');
  await page.locator('#expense-repas').getByRole('button', { name: 'Voir les détails' }).click();
  const comments = page.locator('app-comment-panel');
  const draft = comments.locator('textarea[name=commentText]');
  await draft.fill('Merci pour ce dîner fictif.');
  await comments.getByRole('button', { name: 'Publier le commentaire' }).click();
  await expect(draft).toHaveValue('Merci pour ce dîner fictif.');
  await expect(comments.getByText(/Commentaires désactivés|Publication impossible/)).toBeVisible();
  await comments.getByRole('button', { name: 'Publier le commentaire' }).click();
  await expect(draft).toHaveValue('');
  expect(attempts).toHaveLength(2);
  expect(attempts[0].idempotencyKey).toBe(attempts[1].idempotencyKey);
});

test('R1 · les métadonnées GPS d’une image ne sont pas envoyées au Worker', async ({ page }) => {
  let uploaded;
  let releaseUpload;
  const uploadGate = new Promise(resolve => { releaseUpload = resolve; });
  await page.route('https://worker.invalid/groups/famille/expenses/repas/attachments', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    uploaded = route.request().postDataBuffer();
    await uploadGate;
    await route.fulfill({ status: 201, json: { attachmentId: 'recu-fictif' } });
  });
  await login(page);
  await page.goto('/expenses');
  await page.locator('#expense-repas').getByRole('button', { name: 'Voir les détails' }).click();
  const receipts = page.locator('app-receipt-panel');
  const clean = Buffer.from((await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    canvas.getContext('2d').fillRect(0, 0, 2, 2);
    return canvas.toDataURL('image/png');
  })).split(',')[1], 'base64');
  const source = pngWithLocationMetadata(clean);
  expect(source.toString('latin1')).toContain('GPS=45.5,-73.6');
  const receiptInput = receipts.locator('input[type=file]').first();
  await expect(receiptInput).toBeEnabled();
  await receiptInput.setInputFiles({ name: 'recu-gps.png', mimeType: 'image/png', buffer: source });
  await expect(receipts.getByRole('region', { name: 'Aperçu du reçu avant envoi' })).toBeVisible();
  await receipts.getByRole('button', { name: 'Envoyer ce reçu' }).click();
  try { await expect(receipts.getByRole('progressbar', { name: 'Envoi en cours…' })).toBeVisible(); }
  finally { releaseUpload(); }
  await expect(receipts.getByText('Reçu ajouté.')).toBeVisible();
  await expect(receipts.getByRole('progressbar')).toHaveCount(0);
  expect(uploaded).toBeTruthy();
  expect(uploaded.subarray(0, 8)).toEqual(source.subarray(0, 8));
  expect(uploaded.toString('latin1')).not.toContain('GPS=45.5,-73.6');
  expect(uploaded.toString('latin1')).not.toContain('tEXt');
});

test('R1 · un JPEG réencodé ne transmet aucun profil ICC au Worker', async ({ page }) => {
  let uploaded;
  await page.route('https://worker.invalid/groups/famille/expenses/repas/attachments', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    uploaded = route.request().postDataBuffer();
    await route.fulfill({ status: 201, json: { attachmentId: 'recu-jpeg' } });
  });
  await login(page);
  await page.goto('/expenses');
  await page.locator('#expense-repas').getByRole('button', { name: 'Voir les détails' }).click();
  const receipts = page.locator('app-receipt-panel');
  const source = Buffer.from((await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    canvas.getContext('2d').fillRect(0, 0, 2, 2);
    return canvas.toDataURL('image/jpeg');
  })).split(',')[1], 'base64');
  const receiptInput = receipts.locator('input[type=file]').first();
  await expect(receiptInput).toBeEnabled();
  await receiptInput.setInputFiles({ name: 'recu.jpg', mimeType: 'image/jpeg', buffer: source });
  await expect(receipts.getByRole('region', { name: 'Aperçu du reçu avant envoi' })).toBeVisible();
  await receipts.getByRole('button', { name: 'Envoyer ce reçu' }).click();
  await expect(receipts.getByText('Reçu ajouté.')).toBeVisible();
  expect(uploaded).toBeTruthy();
  expect(uploaded.toString('latin1')).not.toContain('ICC_PROFILE');
  expect(uploaded.toString('latin1')).not.toContain('Exif');
});

test('R1 · une réponse de reçu perdue vérifie la liste avant de réessayer', async ({ page }) => {
  let attempts = 0;
  await page.route('https://worker.invalid/groups/famille/expenses/repas/attachments', async route => {
    if (route.request().method() !== 'POST') return route.continue();
    attempts++;
    if (attempts === 1) return route.abort('failed');
    await route.fulfill({ status: 201, json: { attachmentId: 'recu-fictif' } });
  });
  await login(page);
  await page.goto('/expenses');
  await page.locator('#expense-repas').getByRole('button', { name: 'Voir les détails' }).click();
  const receipts = page.locator('app-receipt-panel');
  const png = Buffer.from((await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 2;
    canvas.getContext('2d').fillRect(0, 0, 2, 2);
    return canvas.toDataURL('image/png');
  })).split(',')[1], 'base64');
  const receiptInput = receipts.locator('input[type=file]').first();
  await expect(receiptInput).toBeEnabled();
  await receiptInput.setInputFiles({ name: 'recu.png', mimeType: 'image/png', buffer: png });
  await expect(receipts.getByRole('region', { name: 'Aperçu du reçu avant envoi' })).toBeVisible();
  await receipts.getByRole('button', { name: 'Envoyer ce reçu' }).click();
  await expect(receipts.getByText('Aucun nouveau reçu trouvé. Vous pouvez réessayer.')).toBeVisible();
  await receipts.getByRole('button', { name: 'Envoyer ce reçu' }).click();
  await expect(receipts.getByText('Reçu ajouté.')).toBeVisible();
  expect(attempts).toBe(2);
});

test('R1 · un reçu lu tardivement ne réapparaît pas après changement de groupe', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile', 'La fixture de reçu commune à l’émulateur est exercée une seule fois.');
  const documentUrl = `http://${process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080'}/v1/projects/ourfinance-test/databases/(default)/documents/groups/famille/expenses/repas/attachments/late-read-test`;
  const stored = await fetch(documentUrl, { method: 'PATCH', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer owner' }, body: JSON.stringify({ fields: {
    status: { stringValue: 'active' }, format: { stringValue: 'png' }, ownerId: { stringValue: 'fixture-owner' },
  } }) });
  expect(stored.ok).toBeTruthy();
  let releaseRead;
  let readStarted;
  const readStartedPromise = new Promise(resolve => { readStarted = resolve; });
  const readGate = new Promise(resolve => { releaseRead = resolve; });
  await page.route('https://worker.invalid/groups/famille/expenses/repas/attachments/late-read-test', async route => {
    readStarted();
    await readGate;
    await route.fulfill({ status: 200, contentType: 'image/png', body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScL/nwAAAABJRU5ErkJggg==', 'base64') }).catch(() => {});
  });
  try {
    await page.addInitScript(() => {
      window.__receiptObjectUrls = 0;
      const original = URL.createObjectURL.bind(URL);
      URL.createObjectURL = blob => { window.__receiptObjectUrls++; return original(blob); };
    });
    await login(page);
    await page.goto('/expenses');
    await page.locator('#expense-repas').getByRole('button', { name: 'Voir les détails' }).click();
    const receipts = page.locator('app-receipt-panel');
    await expect(receipts.getByRole('button', { name: 'Voir' })).toBeVisible();
    await receipts.getByRole('button', { name: 'Voir' }).click();
    await readStartedPromise;
    await page.getByRole('combobox', { name: 'Choisir un groupe' }).selectOption('voyage');
    releaseRead();
    await expect(page.getByText('Aucune dépense enregistrée dans ce groupe.')).toBeVisible();
    await expect(page.locator('app-receipt-panel')).toHaveCount(0);
    expect(await page.evaluate(() => window.__receiptObjectUrls)).toBe(0);
  } finally {
    releaseRead();
    await fetch(documentUrl, { method: 'DELETE', headers: { Authorization: 'Bearer owner' } });
  }
});
