/**
 * Tests d’intégration de l’API locale (serveur réel, données temporaires).
 *   npm run test:api
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.TEST_PORT || 4521);
const BASE = `http://127.0.0.1:${PORT}`;
const TMP = path.join(__dirname, '.tmp-api');
const DATA = path.join(TMP, 'data');
const SOURCE = path.join(TMP, 'Modeles test');
const EMPTY_SOURCE = path.join(TMP, 'Dossier vide');
const DEMO_ROOT = path.join(APP_ROOT, 'echantillons');

let server = null;
let passed = 0;

function cleanup() {
  fs.rmSync(TMP, { recursive: true, force: true });
}

async function waitForServer() {
  for (let i = 0; i < 100; i++) {
    try {
      const res = await fetch(`${BASE}/api/health`);
      if (res.ok) return;
    } catch { /* pas encore prêt */ }
    await new Promise((r) => setTimeout(r, 80));
  }
  throw new Error('Le serveur de test ne répond pas.');
}

async function request(method, pathname, { body, rawBody, headers = {} } = {}) {
  const options = { method, headers: { ...headers } };
  if (rawBody !== undefined) {
    options.body = rawBody;
  } else if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  const res = await fetch(BASE + pathname, options);
  const type = res.headers.get('content-type') || '';
  const data = type.includes('application/json') ? await res.json() : Buffer.from(await res.arrayBuffer());
  return { status: res.status, data, headers: res.headers };
}

function ok(condition, message) {
  assert.ok(condition, message);
  passed++;
  console.log(`  ✓ ${message}`);
}

function eq(actual, expected, message) {
  assert.deepEqual(actual, expected, message);
  passed++;
  console.log(`  ✓ ${message}`);
}

function prepareFixtures() {
  cleanup();
  fs.mkdirSync(DATA, { recursive: true });
  fs.mkdirSync(path.join(SOURCE, 'Sous dossier', 'profond'), { recursive: true });
  fs.mkdirSync(path.join(SOURCE, '.cache'), { recursive: true });
  fs.mkdirSync(EMPTY_SOURCE, { recursive: true });
  const copy = (from, to) => fs.copyFileSync(path.join(DEMO_ROOT, from), path.join(SOURCE, to));
  copy('Atelier/Engrenage 18 dents.3mf', 'Engrenage 18 dents.3mf');
  copy('Atelier/Support téléphone.stl', 'Support téléphone.STL');
  copy('Décoration/Cristal facetté.obj', 'Sous dossier/Cristal facetté.obj');
  copy('Décoration/Sapin facetté.ply', 'Sous dossier/profond/Sapin facetté.ply');
  fs.writeFileSync(path.join(SOURCE, 'Notes.txt'), 'Fichier ignoré');
  copy('Décoration/Vase spirale.stl', '.cache/Ignored.stl');
}

async function main() {
  prepareFixtures();
  server = spawn(process.execPath, ['server.js', '--port', String(PORT), '--data-dir', DATA, '--no-open'], {
    cwd: APP_ROOT,
    env: { ...process.env, ATELIER3D_DATA_DIR: DATA },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let serverLog = '';
  server.stdout.on('data', (d) => { serverLog += d.toString('utf8'); });
  server.stderr.on('data', (d) => { serverLog += d.toString('utf8'); });
  await waitForServer();

  console.log('Démarrage et données de démonstration');
  let res = await request('GET', '/api/health');
  eq(res.status, 200, 'santé du serveur disponible');
  eq(res.data.appId, 'atelier-3d', 'identifiant de l’application');
  res = await request('GET', '/api/state');
  const initial = res.data;
  eq(res.status, 200, 'état initial lisible');
  eq(initial.files.length, 6, '6 modèles de démonstration indexés');
  eq(initial.folders.length, 1, '1 dossier de démonstration');
  eq(initial.projects.length, 3, '3 projets de démonstration');
  eq(new Set(initial.files.map((f) => f.ext)).size, 5, 'les formats STL, PLY, GLB, OBJ et 3MF sont présents');
  ok(initial.files.every((f) => f.hasThumb === false || f.hasThumb === true), 'les fichiers exposent leur état de vignette');
  ok(initial.projects.every((p) => p.fileIds.length > 0), 'chaque projet de démonstration contient des modèles');
  const demoVase = initial.files.find((f) => f.name === 'Vase spirale.stl');
  const demoGear = initial.files.find((f) => f.name === 'Engrenage 18 dents.3mf');
  ok(Boolean(demoVase && demoGear), 'les fichiers de démonstration sont identifiables');
  res = await request('GET', '/api/revision');
  eq(res.status, 200, 'l’endpoint de synchronisation légère répond');
  ok(res.data.revision === initial.revision && Boolean(res.data.scannedAt), 'la révision légère correspond à l’état complet');
  ok(res.data.files === undefined, 'la réponse de synchronisation n’inclut pas la liste des fichiers');

  console.log('Contenu brut des modèles');
  for (const file of initial.files) {
    const raw = await request('GET', `/api/files/${file.id}/content?v=${file.mtime}`);
    ok(raw.status === 200 && raw.data.length === file.size, `contenu servi pour ${file.name} (${file.size} octets)`);
  }
  res = await request('GET', '/api/files/inconnu/content');
  eq(res.status, 404, 'fichier inconnu → 404');

  console.log('Explorateur de dossiers intégré');
  res = await request('GET', '/api/fs/list');
  eq(res.status, 200, 'l’explorateur propose un dossier de départ');
  ok(typeof res.data.path === 'string' && fs.statSync(res.data.path).isDirectory(), 'le dossier de départ existe sur le disque');
  ok(Array.isArray(res.data.entries), 'les sous-dossiers sont exposés');
  ok(Array.isArray(res.data.places) && res.data.places.length >= 1, 'des emplacements rapides sont proposés');
  ok(Array.isArray(res.data.drives) && res.data.drives.length >= 1, 'les disques disponibles sont proposés');
  eq(res.data.error, null, 'le dossier de départ est lisible sans erreur');
  res = await request('GET', `/api/fs/list?path=${encodeURIComponent(SOURCE)}`);
  eq(res.status, 200, 'un dossier précis peut être parcouru');
  eq(res.data.path, SOURCE, 'le chemin résolu correspond au dossier demandé');
  eq(res.data.entries.map((entry) => entry.name), ['Sous dossier'], 'seuls les sous-dossiers sont listés, dans l’ordre alphabétique');
  eq(res.data.parent, TMP, 'le dossier parent est indiqué pour permettre de remonter');
  ok(res.data.entries[0].path === path.join(SOURCE, 'Sous dossier'), 'chaque entrée expose son chemin complet');
  res = await request('GET', `/api/fs/list?path=${encodeURIComponent(path.join(TMP, 'Chemin absent'))}`);
  eq(res.status, 200, 'un chemin introuvable ne bloque pas l’explorateur');
  ok(res.data.invalidRequested === true && res.data.path !== path.join(TMP, 'Chemin absent') && fs.statSync(res.data.path).isDirectory(), 'l’explorateur bascule vers un dossier de secours en le signalant');
  res = await request('GET', `/api/fs/list?path=${encodeURIComponent(path.join(SOURCE, 'Notes.txt'))}`);
  ok(res.data.invalidRequested === true && fs.statSync(res.data.path).isDirectory(), 'un fichier saisi est refusé et remplacé par un dossier valide');
  res = await request('POST', '/api/folders/pick');
  eq(res.status, 410, 'l’ancien sélecteur Windows est désactivé (plus de fenêtre cachée)');

  console.log('Vignettes');
  res = await request('GET', `/api/files/${demoVase.id}/thumb`);
  eq(res.status, 404, 'vignette absente avant génération → 404');
  const tinyPng = Buffer.concat([
    Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64'),
    Buffer.alloc(120),
  ]);
  res = await request('POST', `/api/files/${demoVase.id}/thumb`, { rawBody: tinyPng, headers: { 'Content-Type': 'image/png' } });
  eq(res.status, 200, 'envoi d’une vignette PNG accepté');
  ok(res.data.ok === true, 'réponse de vignette positive');
  res = await request('GET', `/api/files/${demoVase.id}/thumb`);
  ok(res.status === 200 && res.headers.get('content-type') === 'image/png' && res.data.equals(tinyPng), 'vignette relue à l’identique');
  res = await request('GET', '/api/state');
  ok(res.data.files.find((f) => f.id === demoVase.id).hasThumb === true, 'l’état signale la vignette disponible');
  res = await request('POST', `/api/files/${demoVase.id}/thumb`, { rawBody: Buffer.from('pas une image'), headers: { 'Content-Type': 'image/png' } });
  eq(res.status, 400, 'contenu non PNG refusé');

  console.log('Ajout de dossiers');
  res = await request('POST', '/api/folders', { body: { path: '' } });
  eq(res.status, 400, 'chemin vide refusé');
  res = await request('POST', '/api/folders', { body: { path: path.join(TMP, 'N existe pas') } });
  eq(res.status, 400, 'dossier inexistant refusé');
  res = await request('POST', '/api/folders', { body: { path: path.join(SOURCE, 'Notes.txt') } });
  eq(res.status, 400, 'fichier au lieu d’un dossier refusé');
  res = await request('POST', '/api/folders', { body: { path: SOURCE, recursive: true } });
  eq(res.status, 200, 'dossier de test ajouté');
  let addedFolder = res.data.folders.find((f) => f.resolvedPath === SOURCE);
  ok(Boolean(addedFolder), 'le dossier ajouté est présent');
  eq(addedFolder.count, 4, 'analyse récursive : 4 modèles (dossiers cachés et .txt ignorés)');
  eq(res.data.files.length, 10, 'bibliothèque à 10 modèles après ajout');
  eq(res.data.scanErrors.length, 0, 'aucune erreur d’analyse');
  ok(res.data.files.some((f) => f.name === 'Support téléphone.STL' && f.ext === 'stl'), 'extension en majuscules prise en charge');
  res = await request('POST', '/api/folders', { body: { path: SOURCE + path.sep } });
  eq(res.status, 409, 'doublon de dossier refusé');

  res = await request('PATCH', `/api/folders/${addedFolder.id}`, { body: { recursive: false } });
  eq(res.status, 200, 'option sous-dossiers modifiable');
  addedFolder = res.data.folders.find((f) => f.id === addedFolder.id);
  eq(addedFolder.count, 2, 'analyse non récursive : 2 modèles à la racine');
  eq(addedFolder.recursive, false, 'option enregistrée à false');
  res = await request('PATCH', `/api/folders/${addedFolder.id}`, { body: { recursive: true } });
  eq(res.data.folders.find((f) => f.id === addedFolder.id).count, 4, 'réactivation des sous-dossiers : 4 modèles');
  const addedNames = ['Engrenage 18 dents.3mf', 'Cristal facetté.obj'].map((name) => {
    const found = res.data.files.find((f) => f.name === name && f.folderId === addedFolder.id);
    assert.ok(found, `fichier ajouté introuvable : ${name}`);
    return found;
  });

  res = await request('POST', '/api/folders', { body: { path: EMPTY_SOURCE } });
  eq(res.status, 200, 'dossier vide accepté');
  const emptyFolder = res.data.folders.find((f) => f.resolvedPath === EMPTY_SOURCE);
  eq(emptyFolder.count, 0, 'dossier vide : 0 modèle');
  res = await request('DELETE', `/api/folders/${emptyFolder.id}`);
  eq(res.status, 200, 'dossier vide retiré');

  console.log('Projets');
  res = await request('POST', '/api/projects', { body: { name: '   ', color: 'iris' } });
  eq(res.status, 400, 'nom de projet vide refusé');
  res = await request('POST', '/api/projects', { body: { name: 'x'.repeat(81) } });
  eq(res.status, 400, 'nom de projet trop long refusé');
  res = await request('POST', '/api/projects', { body: { name: 'Prototypes test', description: 'Essais d’impression', color: 'iris' } });
  eq(res.status, 200, 'projet créé');
  let project = res.data.projects.find((p) => p.name === 'Prototypes test');
  ok(Boolean(project) && project.color === 'iris' && project.fileIds.length === 0, 'projet vide avec la couleur choisie');

  res = await request('POST', `/api/projects/${project.id}/files`, { body: { fileIds: addedNames.map((f) => f.id) } });
  eq(res.status, 200, 'ajout de deux fichiers au projet');
  eq(res.data.added, 2, 'deux ajouts comptabilisés');
  project = res.data.projects.find((p) => p.id === project.id);
  eq(project.fileIds.length, 2, 'le projet contient deux fichiers');
  res = await request('POST', `/api/projects/${project.id}/files`, { body: { fileIds: [addedNames[0].id, 'inexistant'] } });
  eq(res.data.added, 0, 'doublon et identifiant inconnu ignorés');
  eq(res.data.projects.find((p) => p.id === project.id).fileIds.length, 2, 'toujours deux fichiers');

  res = await request('PATCH', `/api/projects/${project.id}`, { body: { name: 'Prototypes renommés', description: 'Description modifiée', color: 'rose' } });
  project = res.data.projects.find((p) => p.id === project.id);
  ok(project.name === 'Prototypes renommés' && project.color === 'rose' && project.description === 'Description modifiée', 'projet modifiable');
  res = await request('PATCH', `/api/projects/${project.id}`, { body: { description: 'y'.repeat(361) } });
  eq(res.status, 400, 'description trop longue refusée');

  res = await request('DELETE', `/api/projects/${project.id}/files/${addedNames[0].id}`);
  eq(res.status, 200, 'retrait d’un fichier du projet');
  eq(res.data.projects.find((p) => p.id === project.id).fileIds.length, 1, 'il reste un fichier dans le projet');

  console.log('Retrait de dossiers et restauration de la démo');
  res = await request('DELETE', `/api/folders/${addedFolder.id}`);
  eq(res.status, 200, 'dossier de test retiré');
  ok(!res.data.files.some((f) => f.folderId === addedFolder.id), 'les fichiers du dossier retiré quittent la bibliothèque');
  ok(res.data.projects.find((p) => p.id === project.id).fileIds.length === 0, 'les fichiers retirés quittent aussi les projets');

  const demoFolder = res.data.folders.find((f) => f.path === 'echantillons');
  res = await request('DELETE', `/api/folders/${demoFolder.id}`);
  eq(res.data.files.length, 0, 'bibliothèque vide après retrait du dossier de démonstration');
  ok(res.data.projects.every((p) => p.fileIds.length === 0), 'projets conservés mais vidés de leurs fichiers');
  res = await request('POST', '/api/demo');
  eq(res.status, 200, 'modèles de démonstration rechargés');
  eq(res.data.files.length, 6, 'six modèles de démonstration de nouveau indexés');
  eq(res.data.folders.length, 1, 'dossier de démonstration réinstallé');
  ok(res.data.projects.filter((p) => ['Déco de saison', 'Bureau & atelier', 'À offrir'].includes(p.name)).every((p) => p.fileIds.length > 0), 'les projets de démonstration retrouvent leurs modèles');
  res = await request('DELETE', `/api/projects/${project.id}`);
  eq(res.status, 200, 'projet de test supprimé');
  ok(!res.data.projects.some((p) => p.id === project.id), 'le projet ne figure plus dans l’état');
  eq(res.data.files.length, 6, 'les fichiers restent après suppression du projet');

  console.log('Persistance et erreurs');
  const stored = JSON.parse(fs.readFileSync(path.join(DATA, 'store.json'), 'utf8'));
  ok(Array.isArray(stored.folders) && Array.isArray(stored.projects) && stored.folders.length === 1 && stored.projects.length === 3, 'store.json reflète les données persistées');
  ok(fs.existsSync(path.join(DATA, 'thumbnails')), 'dossier des vignettes présent');
  res = await request('POST', '/api/folders', { rawBody: '{pas du json', headers: { 'Content-Type': 'application/json' } });
  eq(res.status, 400, 'JSON invalide refusé');
  res = await request('GET', '/api/inconnue');
  eq(res.status, 404, 'route API inconnue → 404');
  res = await request('PATCH', '/api/projects/inexistant', { body: { name: 'x' } });
  eq(res.status, 404, 'projet inconnu → 404');
  res = await request('DELETE', '/api/folders/inexistant');
  eq(res.status, 404, 'dossier inconnu → 404');

  console.log(`\n${passed} vérifications réussies.`);
}

main().catch((err) => {
  console.error('\nÉCHEC DES TESTS API :', err.message);
  if (server) console.error('Journal serveur :\n', server.stdout.read?.() ?? '');
  process.exitCode = 1;
}).finally(async () => {
  if (server) {
    server.kill();
    await new Promise((r) => setTimeout(r, 250));
    if (!server.killed) server.kill('SIGKILL');
  }
  cleanup();
});
