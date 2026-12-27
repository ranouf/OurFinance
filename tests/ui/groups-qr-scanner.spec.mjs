import QRCode from 'qrcode';
import { test, expect, login } from './fixtures.mjs';

test.beforeEach(({ page }) => {
  test.skip(page.viewportSize().width < 1024, 'Le parcours scanner desktop utilise le bouton du bandeau desktop.');
});

async function openScanner(page) {
  await login(page);
  await page.goto('/groups');
  await page.getByRole('button', { name: 'Rejoindre par QR, code ou lien' }).click();
  const dialog = page.getByRole('dialog', { name: 'Rejoindre un groupe' });
  await expect(dialog.getByRole('button', { name: /Scanner un QR/ })).toBeVisible();
  await expect(dialog.locator('#groups-invite-link')).toBeVisible();
  await expect(dialog.locator('app-qr-join-scanner')).toHaveCount(0);
  await dialog.getByRole('button', { name: /Scanner un QR/ }).click();
  await expect(dialog.getByRole('heading', { name: 'Scanner un QR d’invitation' })).toBeVisible();
  await expect(dialog.locator('#groups-invite-link')).toHaveCount(0);
  return dialog;
}

async function fakeCamera(page, qrText) {
  const qrImage = qrText ? await QRCode.toDataURL(qrText, { width: 560, margin: 4, errorCorrectionLevel: 'M' }) : null;
  await page.addInitScript(imageUrl => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      configurable: true,
      value: async () => {
        window.__cameraRequests = (window.__cameraRequests ?? 0) + 1;
        const canvas = document.createElement('canvas');
        canvas.width = 560;
        canvas.height = 560;
        const context = canvas.getContext('2d');
        context.fillStyle = 'white';
        context.fillRect(0, 0, canvas.width, canvas.height);
        if (imageUrl) {
          const image = new Image();
          image.src = imageUrl;
          await image.decode();
          context.drawImage(image, 0, 0);
        }
        const stream = canvas.captureStream(30);
        window.__cameraStream = stream;
        return stream;
      },
    });
  }, qrImage);
}

test('scanner desktop : sans appareil photo, le code reste accessible au retour', async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator.mediaDevices, 'getUserMedia', { configurable: true, value: undefined }));
  const dialog = await openScanner(page);
  await expect(dialog.getByText('Appareil photo indisponible. Touche « Retour aux choix » pour saisir le code ou le lien.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Retour aux choix' }).click();
  await expect(dialog.locator('#groups-invite-link')).toBeVisible();
});

test('scanner desktop : caméra refusée, nouvel essai et retour aux choix', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator.mediaDevices, 'getUserMedia', {
      configurable: true,
      value: async () => {
        window.__cameraRequests = (window.__cameraRequests ?? 0) + 1;
        throw new DOMException('Permission denied', 'NotAllowedError');
      },
    });
  });
  const dialog = await openScanner(page);
  await expect(dialog.getByText('Appareil photo indisponible. Touche « Retour aux choix » pour saisir le code ou le lien.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Réessayer le scan' })).toBeVisible();
  expect(await page.evaluate(() => window.__cameraRequests)).toBe(1);
  await dialog.getByRole('button', { name: 'Réessayer le scan' }).click();
  await expect.poll(() => page.evaluate(() => window.__cameraRequests)).toBe(2);
  await dialog.getByRole('button', { name: 'Retour aux choix' }).click();
  await expect(dialog.getByRole('button', { name: /Scanner un QR/ })).toBeVisible();
  await expect(dialog.locator('#groups-invite-link')).toBeVisible();
  await dialog.getByRole('button', { name: /Scanner un QR/ }).click();
  await expect.poll(() => page.evaluate(() => window.__cameraRequests)).toBe(3);
  await dialog.getByRole('button', { name: 'Fermer la fenêtre' }).click();
  await expect(dialog).toBeHidden();
  await expect(page).toHaveURL(/\/groups$/);
});

test('scanner desktop : un QR étranger est refusé et la caméra peut être arrêtée', async ({ page }) => {
  await fakeCamera(page, 'https://evil.example/join#code=A3F91B');
  const dialog = await openScanner(page);
  await expect(dialog.getByText('Ce QR ne contient pas un lien d’invitation OurFinance valide.')).toBeVisible({ timeout: 15000 });
  await expect(dialog.getByRole('button', { name: 'Réessayer le scan' })).toBeVisible();
  await dialog.getByRole('button', { name: 'Retour aux choix' }).click();
  await expect.poll(() => page.evaluate(() => window.__cameraStream.getVideoTracks()[0].readyState)).toBe('ended');
  await expect(page).toHaveURL(/\/groups$/);
});

test('scanner desktop : arrêter puis relancer libère la caméra à la fermeture', async ({ page }) => {
  await fakeCamera(page, null);
  const dialog = await openScanner(page);
  await expect(dialog.getByText('Place le QR dans le cadre.')).toBeVisible();
  await expect(dialog.locator('video')).toBeVisible();
  await dialog.getByRole('button', { name: 'Arrêter la caméra' }).click();
  await expect(dialog.getByText('Appareil photo arrêté.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Réessayer le scan' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => window.__cameraStream.getVideoTracks()[0].readyState)).toBe('ended');
  await dialog.getByRole('button', { name: 'Réessayer le scan' }).click();
  await expect(dialog.getByText('Place le QR dans le cadre.')).toBeVisible();
  expect(await page.evaluate(() => window.__cameraRequests)).toBe(2);
  await dialog.getByRole('button', { name: 'Fermer la fenêtre' }).click();
  await expect(dialog).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.__cameraStream.getVideoTracks()[0].readyState)).toBe('ended');
});

test('scanner desktop : un QR valide ouvre la page d’invitation', async ({ page }) => {
  await fakeCamera(page, 'http://127.0.0.1:4207/join#code=A3F91B');
  await openScanner(page);
  await expect(page).toHaveURL(/\/join(?:#|$)/, { timeout: 15000 });
});
