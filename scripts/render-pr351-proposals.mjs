import { chromium } from '@playwright/test';
import { readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const folder = resolve('docs/design-proposals/pr351');
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  for (const file of (await readdir(folder)).filter(name => name.endsWith('.svg'))) {
    await page.goto(pathToFileURL(resolve(folder, file)).href);
    await page.screenshot({ path: resolve(folder, file.replace(/\.svg$/, '.png')) });
  }
} finally {
  await browser.close();
}
