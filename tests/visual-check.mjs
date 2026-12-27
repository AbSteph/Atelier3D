/**
 * Vérification visuelle rapide (usage : node tests/visual-check.mjs <url> <sortie.png> [largeur] [hauteur]).
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';

const url = process.argv[2] || 'http://127.0.0.1:4399';
const out = process.argv[3] || 'tests/captures/check.png';
const width = Number(process.argv[4] || 1440);
const height = Number(process.argv[5] || 900);
const chromePath = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
fs.mkdirSync(path.dirname(out), { recursive: true });

const browser = await chromium.launch({
  executablePath: chromePath,
  headless: true,
  args: [
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    '--ignore-gpu-blocklist',
    '--disable-gpu-sandbox',
    '--force-color-profile=srgb',
  ],
});
const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, locale: 'fr-FR' });
const page = await context.newPage();
const logs = [];
page.on('console', (msg) => {
  if (['error', 'warning'].includes(msg.type())) logs.push(`[${msg.type()}] ${msg.text()}`);
});
page.on('pageerror', (err) => logs.push(`[pageerror] ${err.message}`));
page.on('requestfailed', (req) => logs.push(`[requestfailed] ${req.url()} — ${req.failure()?.errorText}`));

try {
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.waitForSelector('.file-card', { timeout: 15000 });
  await page.waitForFunction(() => document.querySelectorAll('.file-card').length === 6, null, { timeout: 15000 });
  const start = Date.now();
  await page.waitForFunction(() => document.querySelectorAll('.thumb-loading').length === 0, null, { timeout: 60000 });
  await page.waitForFunction(() => !document.querySelector('.viewer-shell')?.classList.contains('is-loading'), null, { timeout: 30000 });
  await page.waitForTimeout(900);
  const info = await page.evaluate(() => {
    const canvas = document.querySelector('.viewer-canvas');
    const gl = canvas?.getContext('webgl2') || canvas?.getContext('webgl');
    return {
      cards: document.querySelectorAll('.file-card').length,
      thumbs: document.querySelectorAll('.thumb-img').length,
      thumbErrors: document.querySelectorAll('.thumb-fallback').length,
      selected: document.querySelector('.file-card.is-selected .card-name')?.textContent,
      viewerClasses: document.querySelector('.viewer-shell')?.className,
      overlay: document.querySelector('.viewer-overlay')?.textContent?.trim(),
      dims: document.querySelector('[data-stat="dimensions"]')?.textContent,
      tris: document.querySelector('[data-stat="triangles"]')?.textContent,
      webgl: Boolean(gl),
      canvasSize: canvas ? `${canvas.width}x${canvas.height}` : null,
      bodyScrollWidth: document.body.scrollWidth,
      bodyClientWidth: document.body.clientWidth,
      viewScrollHeight: document.querySelector('#view')?.scrollHeight,
      viewClientHeight: document.querySelector('#view')?.clientHeight,
      gridColumns: getComputedStyle(document.querySelector('.file-grid') || document.body).gridTemplateColumns,
      titleFont: getComputedStyle(document.querySelector('.page-title')).fontFamily,
    };
  });
  await page.screenshot({ path: out, fullPage: false });
  console.log(JSON.stringify({ ms: Date.now() - start, info, logs }, null, 2));
} catch (err) {
  console.error('VISUAL CHECK FAILED:', err.message);
  await page.screenshot({ path: out.replace(/\.png$/, '-failure.png'), fullPage: false }).catch(() => {});
  console.log(logs.join('\n'));
  process.exitCode = 1;
} finally {
  await browser.close();
}
