/**
 * Contrôle de fluidité sur une grande bibliothèque réelle (lecture seule).
 *   node tests/large-check.mjs http://127.0.0.1:4317 docs/captures/grande-bibliotheque.png
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:4317';
const out = process.argv[3] || 'docs/captures/grande-bibliotheque.png';
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
fs.mkdirSync(path.dirname(out), { recursive: true });

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--force-color-profile=srgb'],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'fr-FR' });
const page = await context.newPage();
const errors = [];
page.on('console', (msg) => { if (msg.type() === 'error') errors.push(msg.text()); });
page.on('pageerror', (err) => errors.push(`[pageerror] ${err.message}`));

const started = Date.now();
try {
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForSelector('.file-card', { timeout: 60000 });
  await page.waitForFunction(() => document.querySelectorAll('.file-card').length === 48, null, { timeout: 30000 });
  await page.waitForFunction(() => {
    const shell = document.querySelector('.viewer-shell');
    return shell && !shell.classList.contains('is-loading') && !shell.classList.contains('is-error') && (document.querySelector('[data-stat="dimensions"]')?.textContent || '—') !== '—';
  }, null, { timeout: 60000 });
  const firstPaintMs = Date.now() - started;

  // Laisse les vignettes réellement visibles se terminer. Les fiches hors
  // écran gardent volontairement leur emplacement en attente (chargement paresseux).
  const thumbsStart = Date.now();
  await page.waitForFunction(() => [...document.querySelectorAll('#view .thumb-loading')].every((el) => {
    const rect = el.getBoundingClientRect();
    return rect.bottom <= 0 || rect.top >= window.innerHeight;
  }), null, { timeout: 60000 }).catch(() => {});
  const thumbsMs = Date.now() - thumbsStart;
  await page.waitForTimeout(500);

  const initial = await page.evaluate(() => ({
    cards: document.querySelectorAll('.file-card').length,
    allCardsEver: document.querySelectorAll('.file-card').length,
    resultsBar: document.querySelector('.results-range')?.textContent?.trim(),
    pager: document.querySelector('.results-bar .pager-status')?.textContent?.replace(/\s+/g, ' ').trim(),
    thumbImages: document.querySelectorAll('.viewer-shell ~ * .thumb-img, #view .thumb-img').length,
    largePlaceholders: document.querySelectorAll('#view .thumb-large').length,
    loadingPlaceholders: document.querySelectorAll('#view .thumb-loading').length,
    thumbErrors: document.querySelectorAll('#view .thumb-fallback:not(.thumb-large)').length,
    viewHeight: document.querySelector('#view').scrollHeight,
    scrollWidth: document.body.scrollWidth,
    clientWidth: document.body.clientWidth,
    stateBytes: performance.getEntriesByType('resource').filter((r) => r.name.includes('/api/state')).reduce((sum, r) => sum + (r.transferSize || r.decodedBodySize || 0), 0),
    libraryCount: document.querySelector('.nav-item[data-page="library"] .nav-count')?.textContent,
    selected: document.querySelector('.file-card.is-selected .card-name')?.textContent,
    dims: document.querySelector('[data-stat="dimensions"]')?.textContent,
  }));
  await page.screenshot({ path: out });

  // Filtre sur le dossier réel de l'utilisateur : la pagination reste bornée.
  await page.locator('.side-folder').filter({ hasText: '_STL' }).click();
  await page.waitForFunction(() => document.querySelector('.crumb-leaf')?.textContent === '_STL', null, { timeout: 15000 }).catch(() => {});
  await page.waitForSelector('.file-card');
  const folder = await page.evaluate(() => ({
    title: document.querySelector('.page-title')?.textContent,
    subtitle: document.querySelector('.page-subtitle')?.textContent,
    resultsBar: document.querySelector('.results-range')?.textContent?.replace(/\s+/g, ' ').trim(),
    cards: document.querySelectorAll('.file-card').length,
    pager: document.querySelector('.results-bar .pager-status')?.textContent?.replace(/\s+/g, ' ').trim(),
  }));

  // Recherche ciblée : la pagination disparaît et le modèle se charge.
  await page.fill('#global-search', 'adjustable lamp');
  await page.waitForFunction(() => document.querySelectorAll('.file-card').length === 1, null, { timeout: 20000 });
  await page.waitForFunction(() => (document.querySelector('[data-stat="dimensions"]')?.textContent || '—') !== '—', null, { timeout: 60000 });
  const search = await page.evaluate(() => ({
    cards: document.querySelectorAll('.file-card').length,
    name: document.querySelector('.file-card .card-name')?.textContent,
    title: document.querySelector('.inspector-title')?.textContent,
    dims: document.querySelector('[data-stat="dimensions"]')?.textContent,
    tris: document.querySelector('[data-stat="triangles"]')?.textContent,
    resultsBar: Boolean(document.querySelector('.results-bar')),
    pager: Boolean(document.querySelector('.pager')),
    viewerState: document.querySelector('.viewer-shell')?.className,
  }));

  console.log(JSON.stringify({ firstPaintMs, thumbsMs, initial, folder, search, errors }, null, 2));
  if (errors.length) process.exitCode = 1;
} catch (err) {
  console.error('LARGE CHECK FAILED:', err.message);
  await page.screenshot({ path: out.replace(/\.png$/, '-failure.png') }).catch(() => {});
  console.log('Erreurs :', errors.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
