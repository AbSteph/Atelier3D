/**
 * Parcours de bout en bout dans un vrai navigateur (Chrome headless) :
 * bibliothèque, recherche, visionneuse, projets, glisser-déposer, dossiers.
 *
 *   npm run test:e2e
 */
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.E2E_PORT || 4523);
const BASE = `http://127.0.0.1:${PORT}`;
const TMP = path.join(__dirname, 'e2e-tmp');
const DATA = path.join(TMP, 'data');
const SOURCE = path.join(TMP, 'Mes impressions');
const BIG = path.join(TMP, 'Lot pagination');
const CAPTURES = path.join(__dirname, 'captures');
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const DEMO = path.join(APP_ROOT, 'echantillons');

let server = null;
let browser = null;
let page = null;
let passed = 0;
const consoleErrors = [];
const pageErrors = [];
const expectedConsoleErrors = [];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const escapeRegex = (value) => String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function check(condition, label) {
  assert.ok(condition, label);
  passed++;
  console.log(`  ✓ ${label}`);
}

async function waitFor(fn, { timeout = 15000, message = 'condition' } = {}) {
  const start = Date.now();
  let lastError = null;
  while (Date.now() - start < timeout) {
    try {
      const value = await fn();
      if (value) return value;
    } catch (err) { lastError = err; }
    await sleep(100);
  }
  throw new Error(`Délai dépassé : ${message}${lastError ? ` (${lastError.message})` : ''}`);
}

async function cardCount() {
  return page.locator('#view .file-card').count();
}

async function waitCards(n, timeout = 20000) {
  await waitFor(async () => (await cardCount()) === n, { timeout, message: `${n} fiche(s) de modèle` });
}

async function waitThumbs(timeout = 120000) {
  await waitFor(async () => page.evaluate(() => document.querySelectorAll('.thumb-loading').length === 0), { timeout, message: 'vignettes générées' });
}

async function waitViewerIdle(expectedTitle = null, timeout = 40000) {
  if (expectedTitle) {
    await waitFor(async () => {
      const title = await page.locator('.inspector-title').textContent().catch(() => null);
      return title && title.includes(expectedTitle);
    }, { timeout: 15000, message: `titre inspecteur « ${expectedTitle} »` });
  }
  await waitFor(async () => page.evaluate(() => {
    const shell = document.querySelector('.viewer-shell');
    if (!shell || shell.classList.contains('is-loading') || shell.classList.contains('is-error')) return false;
    const dims = document.querySelector('[data-stat="dimensions"]')?.textContent || '';
    return dims && dims !== '—';
  }), { timeout, message: `visionneuse prête${expectedTitle ? ` (${expectedTitle})` : ''}` });
}

async function lastToast() {
  return page.evaluate(() => [...document.querySelectorAll('.toast-text')].map((el) => el.textContent).join(' | '));
}

async function waitToast(needle, timeout = 12000) {
  await waitFor(async () => (await lastToast()).includes(needle), { timeout, message: `notification contenant « ${needle} »` });
}

async function clickNav(pageName) {
  await page.click(`.nav-item[data-page="${pageName}"]`);
}

async function waitServer() {
  for (let i = 0; i < 120; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch { /* en attente */ }
    await sleep(80);
  }
  throw new Error('Le serveur E2E ne répond pas.');
}

function prepareFixtures() {
  fs.rmSync(TMP, { recursive: true, force: true });
  fs.mkdirSync(DATA, { recursive: true });
  fs.mkdirSync(path.join(SOURCE, 'Sous dossier', 'profond'), { recursive: true });
  fs.copyFileSync(path.join(DEMO, 'Atelier', 'Engrenage 18 dents.3mf'), path.join(SOURCE, 'Engrenage 18 dents.3mf'));
  fs.copyFileSync(path.join(DEMO, 'Décoration', 'Cristal facetté.obj'), path.join(SOURCE, 'Sous dossier', 'Cristal facetté.obj'));
  fs.copyFileSync(path.join(DEMO, 'Décoration', 'Sapin facetté.ply'), path.join(SOURCE, 'Sous dossier', 'profond', 'Sapin facetté.ply'));
  fs.writeFileSync(path.join(SOURCE, 'A lire.txt'), 'Fichier non 3D, ignoré par le scan.');
  fs.mkdirSync(BIG, { recursive: true });
  const oldDate = new Date('2020-01-15T12:00:00Z');
  for (let i = 1; i <= 54; i++) {
    const destination = path.join(BIG, `Chevalet ${String(i).padStart(2, '0')}.stl`);
    fs.copyFileSync(path.join(DEMO, 'Atelier', 'Support téléphone.stl'), destination);
    fs.utimesSync(destination, oldDate, oldDate);
  }
}

async function run() {
  prepareFixtures();
  server = spawn(process.execPath, ['server.js', '--port', String(PORT), '--data-dir', DATA, '--no-open'], {
    cwd: APP_ROOT,
    env: { ...process.env, ATELIER3D_DATA_DIR: DATA },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  server.stdout.on('data', (d) => { serverLog += d.toString('utf8'); });
  server.stderr.on('data', (d) => { serverLog += d.toString('utf8'); });
  await waitServer();
  fs.mkdirSync(CAPTURES, { recursive: true });

  browser = await chromium.launch({
    executablePath: CHROME,
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-sandbox', '--force-color-profile=srgb'],
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, locale: 'fr-FR' });
  page = await context.newPage();
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    const text = msg.text();
    // Le test de validation du dossier invalide provoque volontairement un 400.
    if (text.includes('Failed to load resource') && text.includes('status of 400')) expectedConsoleErrors.push(text);
    else consoleErrors.push(text);
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));

  console.log('Premier lancement et bibliothèque');
  await page.goto(BASE, { waitUntil: 'networkidle' });
  await waitCards(6);
  await waitThumbs();
  await waitViewerIdle('Vase spirale.stl');
  check((await page.locator('.nav-item[data-page="library"] .nav-count').textContent()).trim() === '6', 'la bibliothèque affiche 6 modèles');
  check(await page.locator('.nav-item[data-page="projects"] .nav-count').textContent() === '3', 'trois projets de démonstration sont comptés');
  check(await page.locator('.nav-item[data-page="folders"] .nav-count').textContent() === '1', 'un dossier surveillé est compté');
  check((await page.locator('.file-card.is-selected .card-name').textContent()) === 'Vase spirale.stl', 'le modèle le plus récent est sélectionné au départ');
  check((await page.locator('.thumb-img').count()) === 6, 'les six vignettes réelles sont affichées');
  check((await page.locator('.thumb-fallback').count()) === 0, 'aucune vignette en erreur');
  check((await page.locator('[data-stat="dimensions"]').textContent()).includes('124 mm'), 'les dimensions du vase sont calculées');
  check((await page.locator('[data-stat="triangles"]').textContent()).replace(/\s/g, '') === '42048', 'le nombre de facettes du vase est affiché');
  const canvasInfo = await page.evaluate(() => {
    const canvas = document.querySelector('.viewer-canvas');
    return { w: canvas.width, h: canvas.height, webgl: Boolean(canvas.getContext('webgl2') || canvas.getContext('webgl')) };
  });
  check(canvasInfo.w > 200 && canvasInfo.h > 200 && canvasInfo.webgl, 'le canevas WebGL interactif est actif');

  console.log('Recherche, filtres et tri');
  await page.fill('#global-search', 'sapin');
  await waitCards(1);
  await waitViewerIdle('Sapin facetté.ply');
  check((await page.locator('.file-card .card-name').textContent()) === 'Sapin facetté.ply', 'la recherche sélectionne le bon modèle');
  check((await page.locator('[data-stat="triangles"]').textContent()).replace(/\s/g, '') === '142', 'l’aperçu se met à jour pour le sapin');
  await page.fill('#global-search', '');
  await waitCards(6);
  await page.click('.format-chip[data-format="stl"]');
  await waitCards(2);
  const stlNames = await page.locator('.file-card .card-name').allTextContents();
  check(stlNames.length === 2 && stlNames.some((n) => n.includes('Vase')) && stlNames.some((n) => n.includes('Support')), 'le filtre STL n’affiche que les deux STL');
  await waitViewerIdle();
  await page.click('.format-chip[data-format="3mf"]');
  await waitCards(1);
  await waitViewerIdle('Engrenage 18 dents.3mf');
  check((await page.locator('[data-stat="triangles"]').textContent()).replace(/\s/g, '') === '864', 'l’engrenage 3MF est chargé (864 facettes)');
  await page.click('.format-chip[data-format="all"]');
  await waitCards(6);
  await page.selectOption('#sort-select', 'name');
  await waitFor(async () => (await page.locator('.file-card .card-name').first().textContent()).startsWith('Cristal'), { message: 'tri alphabétique' });
  check(true, 'le tri alphabétique place le cristal en premier');
  await page.selectOption('#sort-select', 'size');
  await waitFor(async () => (await page.locator('.file-card .card-name').first().textContent()).includes('Vase'), { message: 'tri par taille' });
  check(true, 'le tri par taille place le vase en premier');
  await page.selectOption('#sort-select', 'recent');
  await waitFor(async () => (await page.locator('.file-card .card-name').first().textContent()).includes('Vase'), { message: 'tri récent' });
  await page.fill('#global-search', 'introuvable-xyz');
  await waitFor(async () => (await page.locator('.empty-stage.inline').count()) === 1, { message: 'état vide de recherche' });
  check(await page.locator('#inspector').evaluate((el) => el.classList.contains('is-hidden')), 'l’inspecteur se masque quand aucun modèle ne correspond');
  check((await page.locator('.empty-stage.inline h2').textContent()).includes('Aucun modèle'), 'un état vide explicite est proposé');
  await page.click('.empty-stage.inline [data-action="reset-filters"]');
  await waitCards(6);
  check((await page.inputValue('#global-search')) === '', 'le bouton de réinitialisation efface la recherche');
  await waitViewerIdle();
  check(!(await page.locator('#inspector').evaluate((el) => el.classList.contains('is-hidden'))), 'l’inspecteur réapparaît après réinitialisation');

  console.log('Visionneuse 3D et raccourcis');
  await page.locator('.file-card').filter({ hasText: 'Pion d’échecs.glb' }).click();
  await waitViewerIdle('Pion d’échecs.glb');
  check((await page.locator('[data-stat="triangles"]').textContent()).replace(/\s/g, '') === '27552', 'le GLB du pion est chargé (27 552 facettes)');
  await page.click('.material-dot[data-material="celadon"]');
  check((await page.locator('.material-dot[data-material="celadon"]').getAttribute('aria-pressed')) === 'true', 'la matière Céladon devient active');
  await page.click('#btn-wireframe');
  check((await page.locator('#btn-wireframe').getAttribute('aria-pressed')) === 'true', 'le mode fil de fer s’active');
  await page.click('#btn-autorotate');
  check((await page.locator('#btn-autorotate').getAttribute('aria-pressed')) === 'true', 'la rotation automatique s’active');
  await page.waitForTimeout(450);
  await page.click('#btn-wireframe');
  await page.click('#btn-autorotate');
  check((await page.locator('#btn-autorotate').getAttribute('aria-pressed')) === 'false', 'la rotation automatique se désactive');
  await page.click('.viewer-tools [data-action="reset-view"]');
  const normalWidth = await page.locator('#viewer-host').evaluate((el) => el.getBoundingClientRect().width);
  await page.click('#btn-expand');
  await waitFor(async () => page.locator('.inspector-card').evaluate((el) => el.classList.contains('is-expanded')), { message: 'aperçu agrandi' });
  await sleep(450);
  const expandedBox = await page.locator('#viewer-host').evaluate((el) => el.getBoundingClientRect().toJSON());
  check(expandedBox.width > normalWidth + 250 && expandedBox.top >= 20, 'le mode agrandi occupe correctement l’écran');
  check(await page.locator('.viewer-backdrop').isVisible(), 'un voile sépare l’aperçu agrandi du reste de l’interface');
  await page.screenshot({ path: path.join(CAPTURES, 'e2e-viewer-expanded.png') });
  await page.keyboard.press('Escape');
  await waitFor(async () => !(await page.locator('.inspector-card').evaluate((el) => el.classList.contains('is-expanded'))), { message: 'fermeture de l’aperçu agrandi' });
  check(true, 'Échap referme l’aperçu agrandi');
  await page.keyboard.press('Control+K');
  check((await page.evaluate(() => document.activeElement?.id)) === 'global-search', 'Ctrl+K place le focus dans la recherche');
  await page.keyboard.press('Escape');

  console.log('Création et gestion d’un projet');
  await clickNav('projects');
  await waitFor(async () => (await page.locator('.project-card').count()) === 4, { message: 'trois projets + carte de création' });
  await waitThumbs();
  const bureauCard = page.locator('.project-card').filter({ hasText: 'Bureau & atelier' });
  await bureauCard.locator('[data-action="edit-project"]').click();
  await page.waitForSelector('#project-form');
  await page.fill('#project-description', 'Projet mis à jour par le test.');
  await page.click('[data-color-choice="rose"]');
  check((await page.inputValue('#project-color')) === 'rose', 'la palette de couleur met à jour le champ du projet');
  await page.click('#project-submit');
  await page.waitForSelector('.modal', { state: 'detached' });
  await waitFor(async () => (await page.locator('.project-card').filter({ hasText: 'Bureau & atelier' }).textContent()).includes('Projet mis à jour par le test.'), { message: 'description du projet modifiée' });
  check((await page.locator('.project-card').filter({ hasText: 'Bureau & atelier' }).locator('.project-color-pill').textContent()).trim().toLowerCase() === 'rose', 'la couleur du projet est enregistrée');

  await page.click('.page-actions [data-action="new-project"]');
  await page.waitForSelector('#project-form');
  await page.click('#project-submit');
  await waitFor(async () => (await page.locator('#project-name-error').textContent()).includes('Donnez un nom'), { message: 'validation du nom de projet' });
  check(true, 'un projet sans nom est refusé avec un message clair');
  await page.fill('#project-name', 'Prototypes E2E');
  await page.fill('#project-description', 'Projet créé par le test de bout en bout.');
  await page.click('[data-color-choice="iris"]');
  await page.click('#project-submit');
  await page.waitForSelector('.modal', { state: 'detached' });
  await waitFor(async () => (await page.locator('.project-detail-head .page-title').textContent()).includes('Prototypes E2E'), { message: 'ouverture du nouveau projet' });
  check(await page.locator('.empty-stage.project-empty').isVisible(), 'un nouveau projet affiche un état vide invitant à ajouter des fichiers');
  check((await page.locator('.side-project').filter({ hasText: 'Prototypes E2E' }).count()) === 1, 'le projet apparaît dans la barre latérale');
  await waitToast('Projet « Prototypes E2E » créé');
  check(true, 'une notification confirme la création du projet');

  await page.click('.project-empty [data-action="add-files-to-project"]');
  await page.waitForSelector('#add-files-list');
  await waitThumbs();
  check((await page.locator('.add-file-row').count()) === 6, 'la modale propose les six modèles de la bibliothèque');
  check(await page.locator('#add-files-submit').isDisabled(), 'le bouton d’ajout reste désactivé sans sélection');
  await page.fill('#add-files-search', 'cristal');
  await waitFor(async () => (await page.locator('.add-file-row:not([hidden])').count()) === 1, { message: 'filtre de la modale d’ajout' });
  await page.click('#add-files-select-all');
  check((await page.locator('#add-files-count').textContent()) === '1 sélectionné', 'Tout sélectionner ne prend que les lignes filtrées');
  await page.fill('#add-files-search', '');
  await waitFor(async () => (await page.locator('.add-file-row:not([hidden])').count()) === 6, { message: 'toutes les lignes réaffichées' });
  await page.locator('.add-file-row').filter({ hasText: 'Vase spirale.stl' }).click();
  check((await page.locator('#add-files-count').textContent()) === '2 sélectionnés', 'deux modèles sont sélectionnés');
  check(!(await page.locator('#add-files-submit').isDisabled()), 'le bouton d’ajout s’active dès qu’un modèle est coché');
  await page.screenshot({ path: path.join(CAPTURES, 'e2e-add-files.png') });
  await page.click('#add-files-submit');
  await page.waitForSelector('.modal', { state: 'detached' });
  await waitCards(2);
  await waitThumbs();
  await waitViewerIdle('Vase spirale.stl');
  const projectNames = await page.locator('.file-card .card-name').allTextContents();
  check(projectNames.some((n) => n.includes('Vase')) && projectNames.some((n) => n.includes('Cristal')), 'le projet contient le vase et le cristal');
  check((await page.locator('.side-project').filter({ hasText: 'Prototypes E2E' }).locator('.side-project-count').textContent()) === '2', 'le compteur du projet est mis à jour dans la barre latérale');
  check((await page.locator('.nav-item[data-page="projects"] .nav-count').textContent()) === '4', 'la navigation compte maintenant quatre projets');

  // Ajout / retrait d’un modèle à un autre projet depuis l’inspecteur
  await waitViewerIdle('Vase spirale.stl');
  const bureauCheck = page.locator('.project-check').filter({ hasText: 'Bureau & atelier' });
  await bureauCheck.click();
  await waitFor(async () => (await page.locator('.project-check.is-in').filter({ hasText: 'Bureau & atelier' }).count()) === 1, { message: 'vase ajouté à Bureau & atelier' });
  await waitToast('Modèle ajouté à « Bureau & atelier »');
  await waitFor(async () => (await page.locator('.side-project').filter({ hasText: 'Bureau & atelier' }).locator('.side-project-count').textContent()) === '3', { message: 'compteur Bureau & atelier à 3' });
  check(true, 'cocher un projet dans l’inspecteur y ajoute le modèle');
  await page.locator('.project-check.is-in').filter({ hasText: 'Bureau & atelier' }).click();
  await waitFor(async () => (await page.locator('.project-check.is-in').filter({ hasText: 'Bureau & atelier' }).count()) === 0, { message: 'vase retiré de Bureau & atelier' });
  await waitToast('Modèle retiré de « Bureau & atelier »');
  await waitFor(async () => (await page.locator('.side-project').filter({ hasText: 'Bureau & atelier' }).locator('.side-project-count').textContent()) === '2', { message: 'compteur Bureau & atelier à 2' });
  check(true, 'décocher un projet dans l’inspecteur en retire le modèle');
  await waitCards(2);
  await waitViewerIdle('Vase spirale.stl');
  const crystalCard = page.locator('.file-card').filter({ hasText: 'Cristal facetté.obj' });
  await crystalCard.hover();
  await crystalCard.locator('.card-remove-btn').click();
  await waitCards(1);
  await waitToast('Modèle retiré de « Prototypes E2E »');
  check(true, 'le bouton de retrait rapide retire le modèle du projet');

  await page.click('.project-detail-head [data-action="edit-project"]');
  await page.waitForSelector('#project-form');
  await page.fill('#project-name', 'Prototypes E2E — modifié');
  await page.click('#project-submit');
  await page.waitForSelector('.modal', { state: 'detached' });
  await waitFor(async () => (await page.locator('.project-detail-head .page-title').textContent()).includes('modifié'), { message: 'renommage du projet' });
  check((await page.locator('.side-project').filter({ hasText: 'modifié' }).count()) === 1, 'le renommage se répercute dans la barre latérale');

  console.log('Glisser-déposer vers un projet');
  await clickNav('library');
  await waitCards(6);
  await waitThumbs();
  const dragSource = page.locator('.file-card').filter({ hasText: 'Pion d’échecs.glb' });
  const dropTarget = page.locator('.side-project').filter({ hasText: 'Prototypes E2E — modifié' });
  await dragSource.dragTo(dropTarget);
  await waitFor(async () => (await page.locator('.side-project').filter({ hasText: 'Prototypes E2E — modifié' }).locator('.side-project-count').textContent()) === '2', { timeout: 15000, message: 'ajout par glisser-déposer' }).catch(async (err) => {
    await page.screenshot({ path: path.join(CAPTURES, 'e2e-drag-failure.png') });
    throw err;
  });
  check(true, 'glisser un modèle sur un projet de la barre latérale l’y ajoute');
  await waitToast('ajouté à « Prototypes E2E — modifié »');
  const dragAdded = await page.evaluate(async (base) => {
    const state = await (await fetch(`${base}/api/state`)).json();
    return state.projects.find((p) => p.name === 'Prototypes E2E — modifié')?.fileIds.length;
  }, BASE);
  check(dragAdded === 2, 'le serveur confirme les deux modèles du projet après glisser-déposer');

  await dropTarget.click();
  await waitFor(async () => (await page.locator('.project-detail-head .page-title').textContent()).includes('modifié'), { message: 'ouverture du projet par la barre latérale' });
  await waitCards(2);
  await waitViewerIdle();
  await page.click('.project-detail-head [data-action="delete-project"]');
  await page.waitForSelector('.confirm-modal');
  check((await page.locator('.confirm-modal h2').textContent()).includes('Prototypes E2E — modifié'), 'la confirmation nomme le projet à supprimer');
  check((await page.locator('.confirm-modal').textContent()).includes('Aucun fichier 3D ne sera effacé'), 'la confirmation précise que les fichiers sont conservés');
  await page.locator('.confirm-modal [data-action="confirm-delete-project"]').click();
  await page.waitForSelector('.modal', { state: 'detached' });
  await waitFor(async () => (await page.locator('.page-title').textContent()) === 'Projets', { message: 'retour à la liste des projets' });
  await waitFor(async () => (await page.locator('.project-card').count()) === 4, { message: 'projet supprimé de la grille' }).catch(async (err) => {
    console.log('Cartes après suppression :', await page.locator('.project-card').count(), await page.locator('.project-name').allTextContents());
    throw err;
  });
  check((await page.locator('.page-title').textContent()) === 'Projets', 'la suppression ramène à la liste des projets');
  check((await page.locator('.project-card[data-id]').count()) === 3 && (await page.locator('.project-card-new').count()) === 1 && (await page.locator('.side-project').count()) === 3, 'le projet supprimé disparaît des cartes et de la barre latérale');
  await clickNav('library');
  await waitCards(6);
  check(true, 'les six fichiers sont toujours dans la bibliothèque après suppression du projet');

  console.log('Filtre par dossier et ajout d’un dossier');
  const demoShortcut = page.locator('.side-folder').filter({ hasText: 'Échantillons' });
  await demoShortcut.click();
  await waitFor(async () => (await page.locator('.crumb-leaf').textContent()) === 'Échantillons', { message: 'filtre Échantillons' });
  await waitCards(6);
  check((await page.locator('.page-subtitle').textContent()).includes('Échantillons'), 'le filtre de dossier est indiqué dans l’en-tête');
  await waitViewerIdle();
  await demoShortcut.click();
  await waitFor(async () => (await page.locator('.crumb-leaf').count()) === 0, { message: 'retrait du filtre de dossier' });
  await waitCards(6);
  check(true, 'un second clic sur le dossier actif retire le filtre');

  await clickNav('folders');
  await waitFor(async () => (await page.locator('.folder-card').count()) === 1, { message: 'liste des dossiers' });
  await page.click('.page-actions [data-action="add-folder"]');
  await page.waitForSelector('#folder-form');
  await page.click('#folder-submit');
  await waitToast('Indiquez le chemin du dossier');
  check(await page.locator('#folder-path').evaluate((el) => el.classList.contains('is-invalid')), 'un chemin vide est signalé dans la modale');
  await page.fill('#folder-path', path.join(TMP, 'Dossier inexistant'));
  await page.click('#folder-submit');
  await waitToast('Dossier introuvable');
  check(await page.locator('#folder-form').isVisible(), 'un chemin invalide laisse la modale ouverte pour correction');
  await page.screenshot({ path: path.join(CAPTURES, 'e2e-folder-modal.png') });

  // Explorateur de dossiers intégré (aucune fenêtre Windows séparée)
  await page.click('.path-field [data-action="pick-folder"]');
  await page.waitForSelector('.modal-browser');
  await waitFor(async () => (await page.locator('.modal-browser .browser-loading').count()) === 0, { message: 'explorateur de dossiers prêt' });
  check((await page.locator('.modal-browser h2').textContent()) === 'Parcourir les dossiers', 'Parcourir… ouvre l’explorateur intégré à l’application');
  check(await page.locator('.browser-notice').isVisible(), 'un chemin introuvable bascule vers un dossier accessible avec un message clair');
  check((await page.locator('.browser-place').count()) >= 2, 'des emplacements rapides et des disques sont proposés');
  check((await page.locator('.browser-folder-row').count()) > 0, 'les sous-dossiers du dossier courant sont listés');
  await page.click('[data-action="folder-browser-back"]');
  await page.waitForSelector('#folder-form');
  check((await page.inputValue('#folder-path')) === path.join(TMP, 'Dossier inexistant'), 'Retour conserve le chemin saisi dans le formulaire');
  await page.click('.path-field [data-action="pick-folder"]');
  await page.waitForSelector('.modal-browser');
  await waitFor(async () => (await page.locator('.modal-browser .browser-loading').count()) === 0, { message: 'explorateur de dossiers rouvert' });

  const fsInfo = await (await fetch(`${BASE}/api/fs/list`)).json();
  const prefixPlaces = fsInfo.places
    .filter((place) => {
      const relative = path.relative(place.path, SOURCE);
      return relative && !relative.startsWith('..') && !path.isAbsolute(relative);
    })
    .sort((a, b) => b.path.length - a.path.length);
  check(prefixPlaces.length > 0, 'un emplacement rapide contient le dossier de test');
  const startPlace = prefixPlaces[0];
  await page.locator('.browser-place').filter({ has: page.locator('.browser-place-name', { hasText: new RegExp(`^${escapeRegex(startPlace.label)}$`) }) }).click();
  const segments = path.relative(startPlace.path, SOURCE).split(path.sep).filter(Boolean);
  for (const segment of segments) {
    const row = page.locator('.browser-folder-row').filter({ has: page.locator('.browser-folder-name', { hasText: new RegExp(`^${escapeRegex(segment)}$`) }) });
    await row.first().click();
    await waitFor(async () => (await page.locator('.browser-path-text').textContent()).endsWith(segment), { timeout: 15000, message: `navigation vers ${segment}` });
    await waitFor(async () => (await page.locator('.modal-browser .browser-loading').count()) === 0, { message: `chargement de ${segment}` });
  }
  await waitFor(async () => (await page.locator('.browser-path-text').textContent()) === SOURCE, { timeout: 15000, message: 'chemin cible affiché dans l’explorateur' });
  check(true, 'la navigation par emplacements rapides et clics sur les dossiers mène au dossier choisi');
  await page.screenshot({ path: path.join(CAPTURES, 'e2e-folder-browser.png') });
  await page.click('[data-action="folder-browser-choose"]');
  await page.waitForSelector('#folder-form');
  check((await page.inputValue('#folder-path')) === SOURCE, 'Choisir ce dossier renseigne le chemin dans le formulaire');
  check(await page.locator('#folder-recursive').isChecked(), 'l’option Inclure les sous-dossiers est conservée');
  await page.click('#folder-submit');
  await page.waitForSelector('.modal', { state: 'detached' });
  await waitFor(async () => (await page.locator('.crumb-leaf').textContent()) === 'Mes impressions', { message: 'ouverture du dossier ajouté' });
  await waitCards(3);
  await waitThumbs();
  await waitViewerIdle();
  check((await page.locator('.nav-item[data-page="library"] .nav-count').textContent()) === '9', 'les trois modèles du dossier ajouté rejoignent la bibliothèque');
  check((await page.locator('.nav-item[data-page="folders"] .nav-count').textContent()) === '2', 'le nouveau dossier est compté');
  await waitToast('3 modèles détectés');
  check(true, 'une notification indique le nombre de modèles détectés');

  await clickNav('folders');
  await waitFor(async () => (await page.locator('.folder-card').count()) === 2, { message: 'deux dossiers listés' });
  const checkCountInFolder = (name, needle) => waitFor(async () => (await page.locator('.folder-card').filter({ hasText: name }).locator('.folder-count').textContent()) === needle, { timeout: 15000, message: `compteur de ${name} = ${needle}` });
  const newFolderCard = page.locator('.folder-card').filter({ hasText: 'Mes impressions' });
  await newFolderCard.locator('[data-action="toggle-folder-recursive"]').uncheck({ force: true });
  await checkCountInFolder('Mes impressions', '1 modèle');
  await waitFor(async () => (await page.locator('.nav-item[data-page="library"] .nav-count').textContent()) === '7', { message: 'bibliothèque à 7 modèles' });
  check(true, 'désactiver les sous-dossiers limite l’analyse au dossier principal (1 modèle)');
  await page.locator('.folder-card').filter({ hasText: 'Mes impressions' }).locator('[data-action="toggle-folder-recursive"]').check({ force: true });
  await checkCountInFolder('Mes impressions', '3 modèles');
  await waitFor(async () => (await page.locator('.nav-item[data-page="library"] .nav-count').textContent()) === '9', { message: 'bibliothèque à 9 modèles' });
  check(true, 'réactiver les sous-dossiers réindexe les trois modèles');
  await page.locator('.folder-card').filter({ hasText: 'Mes impressions' }).locator('[data-action="browse-folder"]').click();
  await waitFor(async () => (await page.locator('.crumb-leaf').textContent()) === 'Mes impressions', { message: 'Voir les modèles du dossier' });
  await waitCards(3);
  await waitViewerIdle();
  check(true, 'le bouton Voir les modèles ouvre la bibliothèque filtrée sur le dossier');
  await page.locator('.side-folder').filter({ hasText: 'Mes impressions' }).click();
  await waitCards(9);
  check((await page.locator('.crumb-leaf').count()) === 0, 'un second clic sur le dossier actif revient à toute la bibliothèque');

  await clickNav('folders');
  await waitFor(async () => (await page.locator('.folder-card').count()) === 2, { message: 'deux dossiers listés' });
  await page.locator('.folder-card').filter({ hasText: 'Mes impressions' }).locator('[data-action="remove-folder"]').click();
  await page.waitForSelector('.confirm-modal');
  const confirmText = await page.locator('.confirm-modal').textContent();
  check(confirmText.includes('3 modèles') && confirmText.includes('Aucun fichier ne sera supprimé'), 'le retrait d’un dossier explique clairement ses conséquences');
  await page.locator('.confirm-modal [data-action="confirm-remove-folder"]').click();
  await page.waitForSelector('.modal', { state: 'detached' });
  await waitFor(async () => (await page.locator('.folder-card').count()) === 1, { message: 'dossier retiré de la liste' });
  check((await page.locator('.nav-item[data-page="library"] .nav-count').textContent()) === '6', 'retirer un dossier retire ses modèles de la bibliothèque');
  check(fs.existsSync(path.join(SOURCE, 'Engrenage 18 dents.3mf')) && fs.existsSync(path.join(SOURCE, 'Sous dossier', 'profond', 'Sapin facetté.ply')), 'aucun fichier source n’est supprimé du disque');

  console.log('État vide et rechargement de la démonstration');
  await page.locator('.folder-card').filter({ hasText: 'Échantillons' }).locator('[data-action="remove-folder"]').click();
  await page.waitForSelector('.confirm-modal');
  await page.locator('.confirm-modal [data-action="confirm-remove-folder"]').click();
  await page.waitForSelector('.modal', { state: 'detached' });
  await waitFor(async () => (await page.locator('.empty-stage.onboarding').count()) === 1, { message: 'écran d’accueil vide' });
  check((await page.locator('.empty-stage.onboarding h2').textContent()).includes('Votre bibliothèque commence ici'), 'sans dossier, un écran d’accueil prend le relais');
  check((await page.locator('.nav-item[data-page="library"] .nav-count').textContent()) === '0', 'la bibliothèque est vide');
  await page.screenshot({ path: path.join(CAPTURES, 'e2e-empty-onboarding.png') });
  await page.click('.empty-stage.onboarding [data-action="load-demo"]');
  await waitCards(6);
  await waitThumbs();
  await waitViewerIdle();
  check((await page.locator('.nav-item[data-page="folders"] .nav-count').textContent()) === '1', 'le rechargement de la démo réinstalle le dossier');
  const restored = await page.evaluate(async (base) => {
    const s = await (await fetch(`${base}/api/state`)).json();
    return {
      projects: s.projects.map((p) => [p.name, p.fileIds.length]),
      files: s.files.length,
    };
  }, BASE);
  check(restored.files === 6 && restored.projects.length === 3 && restored.projects.every(([, n]) => n > 0), 'les projets de démonstration retrouvent leurs modèles');
  await page.screenshot({ path: path.join(CAPTURES, 'e2e-restored-library.png') });

  console.log('Pagination d’une grande bibliothèque');
  const addBig = await fetch(`${BASE}/api/folders`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: BIG, recursive: true }),
  });
  check(addBig.ok, 'un dossier de 54 modèles supplémentaires est ajouté pour le test de pagination');
  await page.click('.topbar [data-action="refresh"]');
  await waitFor(async () => (await page.locator('.nav-item[data-page="library"] .nav-count').textContent()) === '60', { timeout: 30000, message: 'bibliothèque à 60 modèles' });
  await waitCards(48);
  check((await page.locator('.results-bar').count()) === 1, 'la barre de pagination apparaît quand la bibliothèque dépasse 48 modèles');
  check((await page.locator('.results-range').textContent()).replace(/\s+/g, ' ').includes('1–48 sur 60 modèles'), 'la première page annonce 1–48 sur 60 modèles');
  check((await page.locator('.results-bar .pager-status').textContent()).replace(/\s+/g, ' ').includes('Page 1'), 'la première page est indiquée comme active');
  check((await page.locator('.file-card').count()) === 48, 'seules 48 fiches sont créées dans le DOM pour 60 modèles');
  await page.click('.results-bar [data-action="page-next"]');
  await waitCards(12);
  check((await page.locator('.results-range').textContent()).replace(/\s+/g, ' ').includes('49–60 sur 60 modèles'), 'la deuxième page affiche les 12 modèles restants');
  await waitViewerIdle('Chevalet 43.stl');
  check(true, 'changer de page sélectionne le premier modèle de la nouvelle page et met à jour l’aperçu');
  check((await page.locator('.results-bar .pager-status').textContent()).replace(/\s+/g, ' ').includes('Page 2'), 'la deuxième page est indiquée comme active');
  check(await page.locator('.results-bar [data-action="page-next"]').isDisabled(), 'le bouton Suivant est désactivé sur la dernière page');
  await page.screenshot({ path: path.join(CAPTURES, 'e2e-pagination.png') });
  await page.click('.results-bar [data-action="page-prev"]');
  await waitCards(48);
  await waitViewerIdle('Vase spirale.stl');
  check(true, 'Précédent revient à la première page et à son premier modèle');
  await page.click('.results-bar [data-action="page-next"]');
  await waitCards(12);
  await page.fill('#global-search', 'sapin');
  await waitCards(1);
  await waitViewerIdle('Sapin facetté.ply');
  check((await page.locator('.results-bar').count()) === 0 && (await page.locator('.pager').count()) === 0, 'une recherche assez précise masque la pagination');
  await page.fill('#global-search', '');
  await waitCards(48);
  check((await page.locator('.results-range').textContent()).replace(/\s+/g, ' ').includes('1–48 sur 60 modèles'), 'effacer la recherche revient automatiquement à la première page');
  await waitViewerIdle('Sapin facetté.ply');

  check(consoleErrors.length === 0, `aucune erreur JavaScript dans la console (${consoleErrors.join(' | ')})`);
  check(pageErrors.length === 0, `aucune exception de page (${pageErrors.join(' | ')})`);
  console.log(`\n${passed} vérifications de bout en bout réussies.`);
}

run().catch(async (err) => {
  console.error('\nÉCHEC E2E :', err.message);
  if (page) {
    try {
      fs.mkdirSync(CAPTURES, { recursive: true });
      await page.screenshot({ path: path.join(CAPTURES, 'e2e-failure.png'), fullPage: false });
      console.log('URL au moment de l’échec :', page.url());
      console.log('Titre :', await page.title());
      const diag = await page.evaluate(() => ({
        viewerClass: document.querySelector('.viewer-shell')?.className,
        overlayText: document.querySelector('.viewer-overlay')?.textContent?.trim(),
        dims: document.querySelector('[data-stat="dimensions"]')?.textContent,
        tris: document.querySelector('[data-stat="triangles"]')?.textContent,
        inspectorTitle: document.querySelector('.inspector-title')?.textContent,
        selectedCard: document.querySelector('.file-card.is-selected .card-name')?.textContent,
        thumbLoading: document.querySelectorAll('.thumb-loading').length,
        canvasSize: `${document.querySelector('.viewer-canvas')?.width}x${document.querySelector('.viewer-canvas')?.height}`,
      }));
      console.log('Diagnostic visionneuse :', JSON.stringify(diag));
      console.log('Erreurs console :', consoleErrors.join(' | ') || '(aucune)');
      console.log('Erreurs page :', pageErrors.join(' | ') || '(aucune)');
    } catch { /* ignore */ }
  }
  process.exitCode = 1;
}).finally(async () => {
  if (browser) await browser.close().catch(() => {});
  if (server) {
    server.kill();
    await sleep(250);
    if (!server.killed) server.kill('SIGKILL');
  }
  fs.rmSync(TMP, { recursive: true, force: true });
});
