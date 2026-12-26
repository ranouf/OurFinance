import { test, expect, login } from './fixtures.mjs';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';

const fictionalToken = 'a'.repeat(43);

test('la route de participation sans lien explique l’invitation absente', async ({ page }) => {
  await page.goto('/join');
  await expect(page.getByRole('heading', { name: /Aucune invitation en attente/i })).toBeVisible();
  await expect(page.getByRole('button', { name: /Connexion/i })).toBeVisible();
});

test('un membre connecté voit aussi l’état sans invitation', async ({ page }) => {
  await login(page);
  await page.goto('/join');
  await expect(page.getByRole('heading', { name: /Aucune invitation en attente/i })).toBeVisible();
});

test('connexion et récupération gardent des champs accessibles', async ({ page }) => {
  await page.goto('/login');
  await expect(page.getByRole('heading', { name: /Bienvenue/i })).toBeVisible();
  await expect(page.getByRole('textbox', { name: /Adresse courriel/i })).toBeVisible();
  await expect(page.getByLabel('Mot de passe', { exact: true })).toBeVisible();
  // Le cadre du mot de passe porte l'œil : il garde l'aspect du champ courriel.
  const look = element => { const style = getComputedStyle(element); return [style.backgroundColor, style.borderTopColor, style.borderTopLeftRadius]; };
  expect(await page.locator('span:has(> #login-password)').evaluate(look)).toEqual(await page.locator('#login-email').evaluate(look));
  await page.getByRole('button', { name: /Mot de passe oublié/i }).click();
  await expect(page.getByRole('heading', { name: /Réinitialiser le mot de passe/i })).toBeVisible();
  await expect(page.getByRole('textbox', { name: /Adresse courriel/i })).toBeVisible();
});

test('une invitation fictive est capturée avant affichage puis conservée pendant le choix de connexion', async ({ page }) => {
  await page.goto(`/join#invite=${fictionalToken}`);
  await expect(page).toHaveURL(/\/join$/);
  await expect(page.getByRole('heading', { name: /Un groupe vous attend/i })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('ourfinance.pendingInvite'))).toBe(fictionalToken);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByRole('textbox', { name: /Adresse courriel/i })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('ourfinance.pendingInvite'))).toBe(fictionalToken);
});

test('un compte non vérifié reprend son invitation après confirmation du courriel', async ({ page, request }, testInfo) => {
  const address = `invite-${testInfo.project.name}-${Date.now()}@example.invalid`;
  const password = 'Only-in-local-emulators-123';
  const authUrl = 'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1';
  const signup = await request.post(`${authUrl}/accounts:signUp?key=demo`, { data: { email: address, password } });
  expect(signup.ok()).toBe(true);
  const { localId } = await signup.json();
  let previews = 0;
  let accepts = 0;
  await page.route('https://worker.invalid/qr-invitations/preview', route => {
    previews++;
    return route.fulfill({ json: { groupName: 'Groupe invité', currency: 'CAD', expiresAt: '2030-01-01T00:00:00Z' } });
  });
  await page.route('https://worker.invalid/qr-invitations/accept', route => { accepts++; return route.fulfill({ json: { groupId: 'famille' } }); });
  await page.goto(`/join#invite=${fictionalToken}`);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.getByRole('textbox', { name: /Adresse courriel/i }).fill(address);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.locator('form button[type=submit]').click();
  await expect(page.getByText(/Confirmez votre adresse courriel/i)).toBeVisible();
  await expect(page.getByRole('button', { name: /Renvoyer le courriel de confirmation/i })).toBeVisible();
  const captureDir = process.env.PR_UI_CAPTURE_DIR;
  if (captureDir) {
    mkdirSync(captureDir, { recursive: true });
    await page.screenshot({ path: join(captureDir, `invitation-verification-${testInfo.project.name}.png`), fullPage: true });
  }
  expect(await page.evaluate(() => sessionStorage.getItem('ourfinance.pendingInvite'))).toBe(fictionalToken);
  expect(previews).toBe(0);
  expect(accepts).toBe(0);
  const verified = await request.post(`${authUrl}/accounts:update?key=demo`, { data: { localId, emailVerified: true }, headers: { Authorization: 'Bearer owner' } });
  expect(verified.ok()).toBe(true);
  await page.getByRole('button', { name: /J’ai confirmé mon adresse/i }).click();
  await expect(page.getByRole('heading', { name: 'Groupe invité' })).toBeVisible();
  if (captureDir) await page.screenshot({ path: join(captureDir, `invitation-apercu-${testInfo.project.name}.png`), fullPage: true });
  expect(previews).toBe(1);
  expect(accepts).toBe(0);
});

test('un second lien mal formé efface le premier sans exposer son jeton dans la route', async ({ page }) => {
  await page.goto(`/join#invite=${fictionalToken}`);
  await expect(page.getByRole('heading', { name: /Un groupe vous attend/i })).toBeVisible();
  await page.evaluate(() => { location.hash = '#invite=bad'; });
  await expect(page).toHaveURL(/\/join$/);
  await expect(page.getByText(/lien d’invitation n’est pas valide/i)).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('ourfinance.pendingInvite'))).toBeNull();
});

test('un fragment incomplet remplace aussi l’invitation précédente', async ({ page }) => {
  await page.goto(`/join#invite=${fictionalToken}`);
  await expect(page.getByRole('heading', { name: /Un groupe vous attend/i })).toBeVisible();
  await page.evaluate(() => { location.hash = '#invite'; });
  await expect(page).toHaveURL(/\/join$/);
  await expect(page.getByText(/lien d’invitation n’est pas valide/i)).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('ourfinance.pendingInvite'))).toBeNull();
});

test('le stockage bloqué présente une erreur sans laisser le fragment visible', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', {
    get() { throw new DOMException('blocked', 'SecurityError'); },
  }));
  await page.goto(`/join#invite=${fictionalToken}`);
  await expect(page).toHaveURL(/\/join$/);
  await expect(page.getByText(/stockage de cet onglet est désactivé/i)).toBeVisible();
});

test('un signal d’invitation depuis une autre page ouvre l’erreur si le stockage est bloqué', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'sessionStorage', {
    get() { throw new DOMException('blocked', 'SecurityError'); },
  }));
  await page.goto('/login');
  await page.evaluate(() => dispatchEvent(new Event('ourfinance:invite-changed')));
  await expect(page).toHaveURL(/\/join$/);
  await expect(page.getByText(/stockage de cet onglet est désactivé/i)).toBeVisible();
});

test('un ancien aperçu ne remplace pas celui du nouveau lien', async ({ page }) => {
  await login(page);
  const pending = new Map();
  await page.route('https://worker.invalid/qr-invitations/preview', route => {
    const token = route.request().postDataJSON().token;
    pending.set(token, route);
  });
  const oldToken = 'a'.repeat(43);
  const newToken = 'b'.repeat(43);
  await page.goto(`/join#invite=${oldToken}`);
  await expect.poll(() => pending.has(oldToken)).toBe(true);
  await page.evaluate(token => { location.hash = `#invite=${token}`; }, newToken);
  await expect.poll(() => pending.has(newToken)).toBe(true);
  await pending.get(oldToken).fulfill({ json: { groupName: 'Ancien groupe', currency: 'CAD', expiresAt: '2030-01-01T00:00:00Z' } });
  await expect(page.getByText('Ancien groupe')).toHaveCount(0);
  await pending.get(newToken).fulfill({ json: { groupName: 'Nouveau groupe', currency: 'CAD', expiresAt: '2030-01-01T00:00:00Z' } });
  await expect(page.getByRole('heading', { name: 'Nouveau groupe' })).toBeVisible();
});

test('une invitation expirée efface le jeton et interdit un nouvel aperçu', async ({ page }) => {
  await login(page);
  let previews = 0;
  await page.route('https://worker.invalid/qr-invitations/preview', route => {
    previews++;
    return route.fulfill({ status: 403, json: { error: 'invitation_expired' } });
  });
  await page.goto(`/join#invite=${fictionalToken}`);
  await expect(page.getByRole('heading', { name: /invitation a expiré/i })).toBeVisible();
  expect(await page.evaluate(() => sessionStorage.getItem('ourfinance.pendingInvite'))).toBeNull();
  await expect(page.getByRole('button', { name: /Réessayer/i })).toHaveCount(0);
  await page.reload();
  expect(previews).toBe(1);
});

test('une adhésion achevée après l’ouverture d’un autre lien reste annoncée', async ({ page }) => {
  await login(page);
  const first = 'a'.repeat(43);
  const second = 'b'.repeat(43);
  let acceptRoute;
  await page.route('https://worker.invalid/qr-invitations/preview', route => route.fulfill({
    json: { groupName: route.request().postDataJSON().token === first ? 'Premier groupe' : 'Second groupe', currency: 'CAD', expiresAt: '2030-01-01T00:00:00Z' },
  }));
  await page.route('https://worker.invalid/qr-invitations/accept', route => { acceptRoute = route; });
  await page.goto(`/join#invite=${first}`);
  await page.getByRole('heading', { name: 'Premier groupe' }).waitFor();
  await page.getByRole('button', { name: 'Rejoindre le groupe' }).click();
  await expect.poll(() => !!acceptRoute).toBe(true);
  await expect(page.getByRole('button', { name: /Changer de compte/i })).toBeDisabled();
  await page.evaluate(token => { location.hash = `#invite=${token}`; }, second);
  await page.getByRole('heading', { name: 'Second groupe' }).waitFor();
  await expect(page.getByRole('button', { name: /Changer de compte/i })).toBeDisabled();
  await acceptRoute.fulfill({ json: { groupId: 'famille' } });
  await expect(page.getByText(/Vous avez rejoint le groupe de l’invitation précédente/i)).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Second groupe' })).toBeVisible();
});

test('PUB · connexion et invitation suivent sur téléphone le gabarit de l’app : fond lilas, scène, une seule carte blanche', async ({ page }) => {
  const { width } = page.viewportSize();
  const phone = width < 768;
  const states = [
    { route: '/login', heading: /Bienvenue/i, scene: 'login', split: true },
    { route: `/join#invite=${fictionalToken}`, heading: /Un groupe vous attend/i, scene: 'invitation', split: true },
    { route: '/join#invite=bad', heading: /lien d’invitation n’est pas valide/i, scene: 'invitation', split: true },
    { route: '/join', heading: /Aucune invitation en attente/i, scene: 'invitation', split: false },
  ];
  for (const { route, heading, scene, split } of states) {
    await page.goto('/login');
    await page.evaluate(() => sessionStorage.clear());
    await page.goto('about:blank');
    await page.goto(route);
    const title = page.getByRole('heading', { name: heading });
    await expect(title, route).toBeVisible();
    await expect(title, route).not.toContainText('👋');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), route).toBe(true);

    // Sur téléphone, un seul ancêtre du titre dessine un cadre : pas de carte dans la carte.
    const frames = await title.evaluate(element => {
      let count = 0;
      for (let node = element; node && !node.matches('.pop-app-shell'); node = node.parentElement) {
        const style = getComputedStyle(node);
        if (style.backgroundColor !== 'rgba(0, 0, 0, 0)' || style.borderTopWidth !== '0px' || /[1-9]\d*px/.test(style.boxShadow)) count++;
      }
      return count;
    });
    if (phone) {
      expect(frames, route).toBe(1);
      expect(await page.locator('.public-shell').evaluate(element => getComputedStyle(element).backgroundImage), route).toContain('linear-gradient');
    } else expect(frames, route).toBeGreaterThan(0);

    const art = page.locator('app-public-scene .scene-art');
    if (!phone && !split) { await expect(art, route).toBeHidden(); continue; }
    await expect(art, route).toBeVisible();
    await expect.poll(() => art.locator('img').evaluate(image => image.complete && image.naturalWidth > 0 && image.currentSrc), route)
      .toContain(`/illustrations/${scene}-`);
    const overhang = page.locator('app-public-scene .scene-overhang');
    if (!phone) { await expect(overhang, route).toBeHidden(); continue; }
    const box = await art.boundingBox();
    const layer = await overhang.boundingBox();
    expect(Math.round(box.x), route).toBe(16);
    expect(Math.round(box.width), route).toBe(width - 32);
    expect(await art.evaluate(element => getComputedStyle(element).borderTopLeftRadius), route).toBe('24px');
    expect((box.y - layer.y) / box.height, route).toBeCloseTo(110 / 814, 2);
    // La carte blanche commence 20 px sous la scène, comme sous les bandeaux des pages connectées.
    const card = await title.evaluate(element => {
      let node = element;
      while (getComputedStyle(node).backgroundColor === 'rgba(0, 0, 0, 0)') node = node.parentElement;
      return { top: node.getBoundingClientRect().top, left: node.getBoundingClientRect().left, radius: getComputedStyle(node).borderTopLeftRadius, background: getComputedStyle(node).backgroundColor };
    });
    expect(Math.abs(card.top - (box.y + box.height) - 20), route).toBeLessThan(1);
    expect(card, route).toMatchObject({ left: 16, radius: '24px', background: 'rgb(255, 255, 255)' });
  }
});

test('I1 · refuser une invitation est un bouton distinct, sous les deux autres choix', async ({ page }) => {
  await page.route('https://worker.invalid/qr-invitations/preview', route => route.fulfill({
    json: { groupName: 'Groupe invité', currency: 'CAD', expiresAt: '2030-01-01T00:00:00Z' },
  }));
  const check = async names => {
    const boxes = [];
    const fills = [];
    for (const name of names) {
      const button = page.locator('main').getByRole('button', { name, exact: true });
      await expect(button).toBeVisible();
      boxes.push(await button.boundingBox());
      fills.push(await button.evaluate(element => getComputedStyle(element).backgroundColor));
    }
    expect(new Set(fills).size).toBe(3);
    for (let i = 1; i < 3; i++) {
      expect(boxes[i].y).toBeGreaterThan(boxes[i - 1].y + boxes[i - 1].height);
      expect(Math.abs(boxes[i].width - boxes[0].width)).toBeLessThan(1);
      expect(Math.abs(boxes[i].height - boxes[0].height)).toBeLessThan(1);
    }
  };
  await page.goto(`/join#invite=${fictionalToken}`);
  await check(['Se connecter', 'Créer un compte', 'Pas maintenant']);
  // L'invitation en attente ramènerait à /join après la connexion.
  await page.evaluate(() => sessionStorage.clear());
  await login(page);
  await page.goto(`/join#invite=${fictionalToken}`);
  await check(['Rejoindre le groupe', 'Changer de compte', 'Pas maintenant']);
});
