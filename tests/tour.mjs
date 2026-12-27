/** Parcours visuel : capture les principaux écrans pour contrôle manuel. */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:4399';
const outDir = process.argv[3] || 'tests/captures';
const width = 1440, height = 900;
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--force-color-profile=srgb'],
});
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'fr-FR' });
const page = await context.newPage();
const logs = [];
page.on('console', (msg) => { if (msg.type() === 'error') logs.push(`[error] ${msg.text()}`); });
page.on('pageerror', (err) => logs.push(`[pageerror] ${err.message}`));
page.on('requestfailed', (req) => logs.push(`[requestfailed] ${req.url()} — ${req.failure()?.errorText}`));

const shot = async (name) => {
  await page.waitForTimeout(650);
  await page.screenshot({ path: path.join(outDir, `${name}.png`) });
  console.log(`capture: ${name}`);
};
const waitThumbsAndViewer = async () => {
  await page.waitForFunction(() => document.querySelectorAll('.thumb-loading').length === 0, null, { timeout: 60000 }).catch(() => {});
  await page.waitForFunction(() => !document.querySelector('.viewer-shell')?.classList.contains('is-loading'), null, { timeout: 30000 }).catch(() => {});
};

try {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('.file-card');
  await page.waitForFunction(() => document.querySelectorAll('.thumb-loading').length === 0, null, { timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('.viewer-shell')?.classList.contains('is-loading'), null, { timeout: 30000 });

  await page.click('.nav-item[data-page="projects"]');
  await page.waitForSelector('.project-card');
  await page.waitForFunction(() => document.querySelectorAll('.thumb-loading').length === 0, null, { timeout: 60000 });
  await shot('projects');

  await page.click('.project-card[data-id] .project-name');
  await page.waitForSelector('.project-detail-head');
  await waitThumbsAndViewer();
  await shot('project-detail');

  await page.click('.nav-item[data-page="folders"]');
  await page.waitForSelector('.folder-card');
  await shot('folders');

  await page.click('.page-actions [data-action="add-folder"]');
  await page.waitForSelector('.modal');
  await shot('modal-folder');
  await page.click('.path-field [data-action="pick-folder"]');
  await page.waitForSelector('.modal-browser');
  await page.waitForFunction(() => document.querySelectorAll('.modal-browser .browser-loading').length === 0, null, { timeout: 15000 });
  await shot('modal-browser');
  await page.click('[data-action="folder-browser-back"]');
  await page.waitForSelector('#folder-form');
  await page.click('.modal-close');
  await page.waitForSelector('.modal', { state: 'detached' });

  await page.click('.nav-item[data-page="projects"]');
  await page.waitForSelector('.project-card');
  await page.click('.page-actions [data-action="new-project"]');
  await page.waitForSelector('.modal');
  await shot('modal-project');
  await page.click('.modal-close');

  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('.file-card');
  await page.waitForFunction(() => document.querySelectorAll('.thumb-loading').length === 0, null, { timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('.viewer-shell')?.classList.contains('is-loading'), null, { timeout: 30000 });

  // Aperçu agrandi
  await page.click('#btn-expand');
  await page.waitForTimeout(700);
  await page.screenshot({ path: path.join(outDir, 'viewer-expanded.png') });
  console.log('capture: viewer-expanded');
  await page.keyboard.press('Escape');

  // Autre modèle (pion) pour vérifier le changement de sélection
  await page.click('.file-card:nth-child(3)');
  await page.waitForFunction(() => !document.querySelector('.viewer-shell')?.classList.contains('is-loading'), null, { timeout: 30000 });
  await page.waitForTimeout(500);
  console.log('selected-after-click:', await page.locator('.file-card.is-selected .card-name').textContent());
  await shot('library-pawn');

  // Modale « Ajouter des fichiers » (ouvrir un projet vide ne modifie rien : on passe par le détail)
  await page.click('.nav-item[data-page="projects"]');
  await page.waitForSelector('.project-card');
  await page.click('.project-card[data-id] .project-name');
  await page.waitForSelector('.project-detail-head');
  await page.click('.page-actions [data-action="add-files-to-project"]');
  await page.waitForSelector('.modal');
  await waitThumbsAndViewer();
  await shot('modal-add-files');
  await page.click('.modal-close');

  console.log(JSON.stringify({ logs }, null, 2));
} catch (err) {
  console.error('TOUR FAILED:', err.message);
  await page.screenshot({ path: path.join(outDir, 'tour-failure.png') }).catch(() => {});
  console.log(logs.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
