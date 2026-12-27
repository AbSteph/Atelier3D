/**
 * Atelier 3D — serveur local.
 * Aucune dépendance runtime : Node.js 20+ (modules natifs uniquement).
 *
 *   node server.js                 démarre et ouvre l'application
 *   node server.js --no-open       démarre sans ouvrir de fenêtre
 *   node server.js --port 4317 --data-dir ./data
 */
import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawn } from 'node:child_process';
import {
  APP_NAME,
  APP_VERSION,
  FORMATS,
  PROJECT_COLORS,
} from './shared/catalog.js';

const APP_ROOT = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(APP_ROOT, 'dist');
const DEMO_DIR = path.join(APP_ROOT, 'echantillons');
const HOST = '127.0.0.1';

/* ------------------------------------------------------------------ */
/*  Options & journalisation                                           */
/* ------------------------------------------------------------------ */

function parseArgs(argv) {
  const opts = { noOpen: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--no-open') opts.noOpen = true;
    else if (arg === '--port') opts.port = argv[++i];
    else if (arg.startsWith('--port=')) opts.port = arg.slice(7);
    else if (arg === '--data-dir') opts.dataDir = argv[++i];
    else if (arg.startsWith('--data-dir=')) opts.dataDir = arg.slice(11);
  }
  return opts;
}

const OPTS = parseArgs(process.argv.slice(2));
const DATA_DIR = path.resolve(OPTS.dataDir || process.env.ATELIER3D_DATA_DIR || path.join(APP_ROOT, 'data'));
const THUMB_DIR = path.join(DATA_DIR, 'thumbnails');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const BASE_PORT = Number(OPTS.port || process.env.PORT || 4317);
const NO_OPEN = OPTS.noOpen || process.env.NO_OPEN === '1';

function log(...args) {
  console.log(`[${new Date().toLocaleTimeString('fr-FR')}]`, ...args);
}

/* ------------------------------------------------------------------ */
/*  Erreurs HTTP                                                       */
/* ------------------------------------------------------------------ */

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/* ------------------------------------------------------------------ */
/*  Stockage : dossiers, projets, réglages                             */
/* ------------------------------------------------------------------ */

let store = null;
let seededOnFirstRun = false;

function nowIso() {
  return new Date().toISOString();
}

function sha1(value) {
  return crypto.createHash('sha1').update(value).digest('hex');
}

function normalizeKey(p) {
  const resolved = path.resolve(p);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function fileIdFor(absPath) {
  return sha1(normalizeKey(absPath)).slice(0, 16);
}

function resolveFolderPath(folder) {
  return path.isAbsolute(folder.path) ? path.normalize(folder.path) : path.resolve(APP_ROOT, folder.path);
}

function folderLabel(folder) {
  if (folder.label) return folder.label;
  const resolved = resolveFolderPath(folder);
  return path.basename(resolved) || resolved;
}

/**
 * Parcourt un dossier surveillé et retourne les fichiers 3D pris en charge.
 * Les erreurs d'accès sont consignées sans interrompre le scan.
 */
async function collectFolderFiles(folder) {
  const resolved = resolveFolderPath(folder);
  const label = folderLabel(folder);
  const files = [];
  const warnings = [];
  let error = null;

  let rootStat;
  try {
    rootStat = await fsp.stat(resolved);
  } catch {
    return { files, warnings, error: `Dossier introuvable : ${resolved}` };
  }
  if (!rootStat.isDirectory()) {
    return { files, warnings, error: `Ce chemin n’est pas un dossier : ${resolved}` };
  }

  const stack = [{ dir: resolved, depth: 0 }];
  while (stack.length) {
    const { dir, depth } = stack.pop();
    let entries;
    try {
      entries = await fsp.readdir(dir, { withFileTypes: true });
    } catch (err) {
      warnings.push(`Impossible de lire ${dir} (${err.code || 'erreur'})`);
      continue;
    }
    for (const entry of entries) {
      const abs = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (
          folder.recursive &&
          depth < 24 &&
          !entry.name.startsWith('.') &&
          entry.name !== 'node_modules'
        ) {
          stack.push({ dir: abs, depth: depth + 1 });
        }
        continue;
      }
      if (!entry.isFile()) continue;
      const ext = path.extname(entry.name).slice(1).toLowerCase();
      const formatInfo = FORMATS[ext];
      if (!formatInfo) continue;
      let stat;
      try {
        stat = await fsp.stat(abs);
      } catch {
        continue;
      }
      const mtime = Math.trunc(stat.mtimeMs);
      const rel = path.relative(resolved, abs);
      const relDir = path.dirname(rel);
      const subPath = relDir === '.' ? '' : relDir.split(path.sep).join(' / ');
      files.push({
        id: fileIdFor(abs),
        name: entry.name,
        ext,
        format: formatInfo.label,
        formatLong: formatInfo.longLabel,
        size: stat.size,
        modifiedAt: new Date(mtime).toISOString(),
        mtime,
        folderId: folder.id,
        folderLabel: label,
        relativePath: rel.split(path.sep).join('/'),
        location: subPath ? `${label} / ${subPath}` : label,
        path: abs,
        hasThumb: false,
      });
    }
  }
  return { files, warnings, error };
}

function projectView(validIds) {
  return store.projects.map((p) => ({
    id: p.id,
    name: p.name,
    description: p.description || '',
    color: PROJECT_COLORS[p.color] ? p.color : 'argile',
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    fileIds: p.fileIds.filter((id) => validIds.has(id)),
  }));
}

async function createInitialStore() {
  const now = Date.now();
  const folder = {
    id: crypto.randomUUID(),
    path: 'echantillons',
    label: 'Échantillons',
    recursive: true,
    addedAt: nowIso(),
  };
  let demoFiles = [];
  if (fs.existsSync(DEMO_DIR)) {
    const collected = await collectFolderFiles(folder);
    demoFiles = collected.files;
  }
  const idOf = (name) => demoFiles.find((f) => f.name === name)?.id;
  const ids = (...names) => names.map(idOf).filter(Boolean);
  const hour = 3600 * 1000;
  const day = 24 * hour;
  const projectDefs = [
    {
      name: 'Déco de saison',
      color: 'argile',
      description: 'Vase à spirales, sapin facetté et cristal : une petite collection hivernale à imprimer.',
      fileIds: ids('Vase spirale.stl', 'Sapin facetté.ply', 'Cristal facetté.obj'),
      createdAgo: 12 * day,
      updatedAgo: 2 * hour,
    },
    {
      name: 'Bureau & atelier',
      color: 'givre',
      description: 'Un support téléphone express et un engrenage de rechange pour vos projets quotidiens.',
      fileIds: ids('Support téléphone.stl', 'Engrenage 18 dents.3mf'),
      createdAgo: 8 * day,
      updatedAgo: 1 * day,
    },
    {
      name: 'À offrir',
      color: 'ambre',
      description: 'Deux idées de cadeaux imprimés en série : un pion d’échecs personnalisable et un cristal décoratif.',
      fileIds: ids('Pion d’échecs.glb', 'Cristal facetté.obj'),
      createdAgo: 5 * day,
      updatedAgo: 3 * day,
    },
  ];
  return {
    version: 1,
    createdAt: nowIso(),
    folders: demoFiles.length ? [folder] : [],
    projects: projectDefs
      .filter((d) => d.fileIds.length > 0)
      .map((d) => ({
        id: crypto.randomUUID(),
        name: d.name,
        description: d.description,
        color: d.color,
        createdAt: new Date(now - d.createdAgo).toISOString(),
        updatedAt: new Date(now - d.updatedAgo).toISOString(),
        fileIds: d.fileIds,
      })),
  };
}

function validateStoreShape(data) {
  if (!data || typeof data !== 'object') return false;
  if (!Array.isArray(data.folders) || !Array.isArray(data.projects)) return false;
  for (const f of data.folders) {
    if (!f || typeof f.id !== 'string' || typeof f.path !== 'string') return false;
  }
  for (const p of data.projects) {
    if (!p || typeof p.id !== 'string' || typeof p.name !== 'string' || !Array.isArray(p.fileIds)) return false;
  }
  return true;
}

async function ensureStorage() {
  await fsp.mkdir(THUMB_DIR, { recursive: true });
  let loaded = null;
  if (fs.existsSync(STORE_PATH)) {
    try {
      loaded = JSON.parse(await fsp.readFile(STORE_PATH, 'utf8'));
      if (!validateStoreShape(loaded)) throw new Error('Structure inattendue');
    } catch (err) {
      const backup = path.join(DATA_DIR, `store.corrompu-${Date.now()}.json`);
      log(`Le fichier de données est illisible (${err.message}). Sauvegarde dans ${path.basename(backup)}.`);
      try { await fsp.copyFile(STORE_PATH, backup); } catch { /* ignore */ }
      loaded = null;
    }
  }
  if (!loaded) {
    store = await createInitialStore();
    seededOnFirstRun = true;
    await persistStore();
  } else {
    store = loaded;
    store.version = 1;
    for (const p of store.projects) {
      if (!PROJECT_COLORS[p.color]) p.color = 'argile';
      p.description = p.description || '';
      p.fileIds = Array.isArray(p.fileIds) ? p.fileIds.filter((x) => typeof x === 'string') : [];
    }
  }
}

async function persistStore() {
  const tmp = `${STORE_PATH}.${process.pid}.tmp`;
  await fsp.writeFile(tmp, JSON.stringify(store, null, 2), 'utf8');
  await fsp.rename(tmp, STORE_PATH);
}

/* ------------------------------------------------------------------ */
/*  Scan de la bibliothèque                                            */
/* ------------------------------------------------------------------ */

const SCAN_TTL_MS = 1200;
let scanCache = null;
let scanCacheAt = 0;
let scanningPromise = null;

async function scanLibrary({ force = false } = {}) {
  if (!force && scanCache && Date.now() - scanCacheAt < SCAN_TTL_MS) return scanCache;
  if (scanningPromise) {
    const current = await scanningPromise;
    if (!force) return current;
  }
  scanningPromise = (async () => {
    const thumbFiles = new Set(await fsp.readdir(THUMB_DIR).catch(() => []));
    const byId = new Map();
    const results = [];
    const scanErrors = [];
    for (const folder of [...store.folders]) {
      const collected = await collectFolderFiles(folder);
      if (collected.error) scanErrors.push(collected.error);
      for (const warning of collected.warnings) scanErrors.push(warning);
      let count = 0;
      for (const file of collected.files) {
        if (byId.has(file.id)) continue;
        if (thumbFiles.has(`${file.id}-${file.mtime}.png`)) file.hasThumb = true;
        byId.set(file.id, file);
        count++;
      }
      results.push({
        id: folder.id,
        path: folder.path,
        resolvedPath: resolveFolderPath(folder),
        label: folderLabel(folder),
        recursive: folder.recursive !== false,
        addedAt: folder.addedAt,
        count,
        exists: !collected.error,
        error: collected.error || null,
      });
    }
    const files = [...byId.values()].sort((a, b) => b.mtime - a.mtime || a.name.localeCompare(b.name, 'fr'));
    const fingerprint = sha1(JSON.stringify({
      folders: results.map((f) => [f.id, f.path, f.recursive, f.exists]),
      files: files.map((f) => [f.id, f.mtime, f.size]),
    })).slice(0, 16);
    const result = {
      folders: results,
      files,
      scanErrors,
      scannedAt: nowIso(),
      filesRevision: fingerprint,
      filesById: byId,
    };
    scanCache = result;
    scanCacheAt = Date.now();
    return result;
  })();
  try {
    return await scanningPromise;
  } finally {
    scanningPromise = null;
  }
}

function projectStateForScan(scan) {
  const validIds = new Set(scan.files.map((f) => f.id));
  const projects = projectView(validIds);
  const revision = sha1(scan.filesRevision + JSON.stringify(projects)).slice(0, 16);
  return { projects, revision };
}

/** Réponse légère pour la synchronisation périodique (sans la liste des fichiers). */
async function revisionPayload() {
  const scan = await scanLibrary();
  const { revision } = projectStateForScan(scan);
  return { revision, scannedAt: scan.scannedAt };
}

async function statePayload({ force = false } = {}) {
  const scan = await scanLibrary({ force });
  const { projects, revision } = projectStateForScan(scan);
  return {
    appId: 'atelier-3d',
    name: APP_NAME,
    version: APP_VERSION,
    revision,
    scannedAt: scan.scannedAt,
    files: scan.files,
    folders: scan.folders,
    projects,
    scanErrors: scan.scanErrors,
    stats: {
      files: scan.files.length,
      projects: projects.length,
      folders: scan.folders.length,
      totalSize: scan.files.reduce((sum, f) => sum + f.size, 0),
    },
    demoAvailable: fs.existsSync(DEMO_DIR),
  };
}

async function getIndexedFile(id) {
  const scan = await scanLibrary();
  return scan.filesById.get(id) || null;
}

/* ------------------------------------------------------------------ */
/*  File d'attente des mutations                                       */
/* ------------------------------------------------------------------ */

let mutationChain = Promise.resolve();
function runMutation(task) {
  const run = mutationChain.then(task, task);
  mutationChain = run.then(() => undefined, () => undefined);
  return run;
}

/* ------------------------------------------------------------------ */
/*  Utilitaires HTTP                                                   */
/* ------------------------------------------------------------------ */

function sendJson(res, status, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendError(res, status, message) {
  sendJson(res, status, { error: message });
}

async function readBody(req, limit = 1_000_000) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    let finished = false;
    req.on('data', (chunk) => {
      if (finished) return;
      size += chunk.length;
      if (size > limit) {
        finished = true;
        reject(new HttpError(413, 'Contenu trop volumineux.'));
        req.resume();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => { if (!finished) resolve(Buffer.concat(chunks)); });
    req.on('error', (err) => { if (!finished) reject(err); });
  });
}

async function readJson(req, limit) {
  const buf = await readBody(req, limit);
  if (!buf.length) return {};
  try {
    const data = JSON.parse(buf.toString('utf8'));
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('objet attendu');
    return data;
  } catch {
    throw new HttpError(400, 'Requête invalide : données JSON attendues.');
  }
}

/* ------------------------------------------------------------------ */
/*  Explorateur de dossiers intégré                                    */
/* ------------------------------------------------------------------ */

const folderCollator = new Intl.Collator('fr', { numeric: true, sensitivity: 'base' });

function isDirectorySync(candidate) {
  if (!candidate) return false;
  try { return fs.statSync(candidate).isDirectory(); } catch { return false; }
}

function firstExistingDirectory(candidates) {
  for (const candidate of candidates.filter(Boolean)) {
    if (isDirectorySync(candidate)) return path.resolve(candidate);
  }
  return null;
}

/**
 * Emplacements rapides et disques proposés par l’explorateur intégré.
 * Aucun sélecteur système n’est ouvert : tout se passe dans la fenêtre de l’application.
 */
function getFolderPlaces() {
  const home = path.resolve(process.env.USERPROFILE || process.env.HOME || os.homedir() || APP_ROOT);
  const oneDrive = firstExistingDirectory([
    process.env.OneDrive,
    process.env.OneDriveConsumer,
    process.env.OneDriveCommercial,
    path.join(home, 'OneDrive'),
  ]);
  const rawPlaces = [
    { label: 'Accueil', kind: 'home', path: home },
    {
      label: 'Bureau',
      kind: 'desktop',
      path: firstExistingDirectory([
        oneDrive ? path.join(oneDrive, 'Desktop') : null,
        oneDrive ? path.join(oneDrive, 'Bureau') : null,
        path.join(home, 'Desktop'),
        path.join(home, 'Bureau'),
      ]),
    },
    {
      label: 'Documents',
      kind: 'documents',
      path: firstExistingDirectory([
        oneDrive ? path.join(oneDrive, 'Documents') : null,
        path.join(home, 'Documents'),
        path.join(home, 'OneDrive', 'Documents'),
      ]),
    },
    {
      label: 'Téléchargements',
      kind: 'downloads',
      path: firstExistingDirectory([path.join(home, 'Downloads'), path.join(home, 'Téléchargements')]),
    },
    {
      label: 'Images',
      kind: 'pictures',
      path: firstExistingDirectory([path.join(home, 'Pictures'), path.join(home, 'Images')]),
    },
    { label: 'OneDrive', kind: 'cloud', path: oneDrive },
  ];
  const seen = new Set();
  const places = [];
  for (const place of rawPlaces) {
    if (!place.path) continue;
    const key = normalizeKey(place.path);
    if (seen.has(key)) continue;
    seen.add(key);
    places.push({ label: place.label, kind: place.kind, path: place.path });
  }
  return places;
}

function getFolderDrives() {
  if (process.platform === 'win32') {
    const drives = [];
    for (let code = 65; code <= 90; code++) {
      const letter = String.fromCharCode(code);
      const root = `${letter}:\\`;
      try {
        if (fs.existsSync(root)) {
          drives.push({ label: `Disque local (${letter}:)`, path: root });
        }
      } catch { /* lecteur indisponible */ }
    }
    return drives;
  }
  return [{ label: 'Racine du système', path: path.parse(APP_ROOT).root }];
}

function expandFolderDraft(input) {
  let raw = typeof input === 'string' ? input.trim() : '';
  if (!raw) return '';
  raw = raw.replace(/%([^%]+)%/g, (match, name) => process.env[name] ?? match);
  if (raw === '~' || raw.startsWith('~/') || raw.startsWith('~\\')) {
    raw = path.join(process.env.USERPROFILE || process.env.HOME || APP_ROOT, raw.slice(1));
  }
  return raw;
}

async function listFolders(targetPath) {
  const requestedRaw = typeof targetPath === 'string' ? targetPath.trim() : '';
  const requestedPath = requestedRaw || null;
  const fallback = firstExistingDirectory([process.env.USERPROFILE || process.env.HOME || os.homedir(), APP_ROOT, path.parse(APP_ROOT).root]) || APP_ROOT;
  let resolved = null;
  let invalidRequested = false;

  if (requestedRaw) {
    try {
      const candidate = path.resolve(expandFolderDraft(requestedRaw));
      const stat = await fsp.stat(candidate);
      if (stat.isDirectory()) resolved = candidate;
      else invalidRequested = true;
    } catch {
      invalidRequested = true;
    }
  }
  if (!resolved) resolved = fallback;

  let entries = [];
  let error = null;
  try {
    const dirents = await fsp.readdir(resolved, { withFileTypes: true });
    entries = dirents
      .filter((entry) => entry.isDirectory()
        && !entry.name.startsWith('.')
        && entry.name !== '$RECYCLE.BIN'
        && entry.name !== 'System Volume Information')
      .map((entry) => ({ name: entry.name, path: path.join(resolved, entry.name) }))
      .sort((a, b) => folderCollator.compare(a.name, b.name));
  } catch (err) {
    error = err?.code === 'EACCES' || err?.code === 'EPERM'
      ? 'Accès refusé à ce dossier.'
      : `Impossible de lire ce dossier (${err?.code || 'erreur'}).`;
  }

  let parent = path.dirname(resolved);
  if (parent === resolved) parent = null;

  return {
    path: resolved,
    requestedPath,
    invalidRequested,
    parent,
    entries,
    places: getFolderPlaces(),
    drives: getFolderDrives(),
    error,
  };
}

/* ------------------------------------------------------------------ */
/*  Actions système (Windows)                                          */
/* ------------------------------------------------------------------ */

function runSystemAction(file, mode) {
  if (process.platform === 'win32') {
    const explorer = path.join(process.env.WINDIR || 'C:\\Windows', 'explorer.exe');
    const args = mode === 'reveal' ? ['/select,', file.path] : [file.path];
    const child = spawn(explorer, args, { detached: true, stdio: 'ignore', windowsHide: true });
    child.on('error', () => { /* rien de plus à faire côté requête */ });
    child.unref();
  } else if (process.platform === 'darwin') {
    spawn('open', mode === 'reveal' ? ['-R', file.path] : [file.path], { detached: true, stdio: 'ignore' }).unref();
  } else {
    spawn('xdg-open', [mode === 'reveal' ? path.dirname(file.path) : file.path], { detached: true, stdio: 'ignore' }).unref();
  }
}

/* ------------------------------------------------------------------ */
/*  Validation des entrées                                             */
/* ------------------------------------------------------------------ */

function cleanFolderInput(input) {
  let raw = typeof input === 'string' ? input.trim() : '';
  if (!raw) throw new HttpError(400, 'Indiquez le chemin du dossier à ajouter.');
  if (raw.length > 1200) throw new HttpError(400, 'Le chemin du dossier est trop long.');
  if (raw.includes('\0')) throw new HttpError(400, 'Le chemin contient des caractères invalides.');
  raw = expandFolderDraft(raw);
  return path.resolve(raw);
}

function cleanProjectName(value) {
  const name = typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';
  if (!name) throw new HttpError(400, 'Donnez un nom à votre projet.');
  if (name.length > 80) throw new HttpError(400, 'Le nom du projet ne doit pas dépasser 80 caractères.');
  return name;
}

function cleanDescription(value) {
  const description = typeof value === 'string' ? value.trim() : '';
  if (description.length > 360) throw new HttpError(400, 'La description ne doit pas dépasser 360 caractères.');
  return description;
}

function cleanColor(value) {
  return PROJECT_COLORS[value] ? value : 'argile';
}

function requireProject(id) {
  const project = store.projects.find((p) => p.id === id);
  if (!project) throw new HttpError(404, 'Projet introuvable.');
  return project;
}

/* ------------------------------------------------------------------ */
/*  Routeur API                                                        */
/* ------------------------------------------------------------------ */

async function handleApi(req, res, url) {
  const method = req.method || 'GET';
  const pathname = url.pathname;
  const parts = pathname.split('/').filter(Boolean); // ['api', ...]

  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, { ok: true, appId: 'atelier-3d', name: APP_NAME, version: APP_VERSION, port: url.port });
  }

  if (method === 'GET' && pathname === '/api/state') {
    return sendJson(res, 200, await statePayload());
  }

  if (method === 'GET' && pathname === '/api/revision') {
    return sendJson(res, 200, await revisionPayload());
  }

  if (method === 'POST' && pathname === '/api/refresh') {
    return sendJson(res, 200, await statePayload({ force: true }));
  }

  /* ---------------------------- Dossiers --------------------------- */
  if (method === 'GET' && pathname === '/api/fs/list') {
    return sendJson(res, 200, await listFolders(url.searchParams.get('path') || ''));
  }

  // Ancien sélecteur Windows : on ne lance plus de boîte de dialogue système
  // susceptible de passer derrière la fenêtre de l’application.
  if (method === 'POST' && pathname === '/api/folders/pick') {
    throw new HttpError(410, 'Le sélecteur de dossier a été remplacé par l’explorateur intégré. Rechargez la fenêtre (Ctrl+R) puis cliquez de nouveau sur Parcourir.');
  }

  if (method === 'POST' && pathname === '/api/folders') {
    const body = await readJson(req);
    const payload = await runMutation(async () => {
      const resolved = cleanFolderInput(body.path);
      let stat;
      try { stat = await fsp.stat(resolved); } catch { throw new HttpError(400, `Dossier introuvable : ${resolved}`); }
      if (!stat.isDirectory()) throw new HttpError(400, `Ce chemin n’est pas un dossier : ${resolved}`);
      const key = normalizeKey(resolved);
      if (store.folders.some((f) => normalizeKey(resolveFolderPath(f)) === key)) {
        throw new HttpError(409, 'Ce dossier est déjà surveillé.');
      }
      let label = typeof body.label === 'string' ? body.label.trim().slice(0, 60) : '';
      if (!label) label = path.basename(resolved) || resolved;
      const folder = {
        id: crypto.randomUUID(),
        path: resolved,
        label,
        recursive: body.recursive !== false,
        addedAt: nowIso(),
      };
      store.folders.push(folder);
      await persistStore();
      await scanLibrary({ force: true });
      return statePayload();
    });
    return sendJson(res, 200, payload);
  }

  if (method === 'POST' && pathname === '/api/demo') {
    const payload = await runMutation(async () => {
      if (!fs.existsSync(DEMO_DIR)) throw new HttpError(404, 'Les modèles de démonstration sont introuvables.');
      const key = normalizeKey(DEMO_DIR);
      let folder = store.folders.find((f) => normalizeKey(resolveFolderPath(f)) === key);
      if (!folder) {
        folder = {
          id: crypto.randomUUID(),
          path: 'echantillons',
          label: 'Échantillons',
          recursive: true,
          addedAt: nowIso(),
        };
        store.folders.push(folder);
        const seed = await createInitialStore();
        for (const p of seed.projects) {
          const existing = store.projects.find((item) => item.name === p.name);
          if (!existing) {
            store.projects.push(p);
          } else if (existing.fileIds.length === 0) {
            // Les projets de démonstration vidés lors du retrait du dossier
            // retrouvent leurs modèles quand on recharge la démonstration.
            existing.fileIds = [...p.fileIds];
            existing.updatedAt = nowIso();
          }
        }
        await persistStore();
      }
      await scanLibrary({ force: true });
      return statePayload();
    });
    return sendJson(res, 200, payload);
  }

  if (parts[0] === 'api' && parts[1] === 'folders' && parts.length === 3) {
    const id = decodeURIComponent(parts[2]);
    if (method === 'PATCH') {
      const body = await readJson(req);
      const payload = await runMutation(async () => {
        const folder = store.folders.find((f) => f.id === id);
        if (!folder) throw new HttpError(404, 'Dossier introuvable.');
        if (typeof body.recursive === 'boolean') folder.recursive = body.recursive;
        if (typeof body.label === 'string') {
          const label = body.label.trim().slice(0, 60);
          if (!label) throw new HttpError(400, 'Le nom du dossier ne peut pas être vide.');
          folder.label = label;
        }
        await persistStore();
        await scanLibrary({ force: true });
        return statePayload();
      });
      return sendJson(res, 200, payload);
    }
    if (method === 'DELETE') {
      const payload = await runMutation(async () => {
        const index = store.folders.findIndex((f) => f.id === id);
        if (index === -1) throw new HttpError(404, 'Dossier introuvable.');
        const scan = await scanLibrary();
        const removedFileIds = new Set(scan.files.filter((f) => f.folderId === id).map((f) => f.id));
        store.folders.splice(index, 1);
        for (const p of store.projects) {
          const before = p.fileIds.length;
          p.fileIds = p.fileIds.filter((fid) => !removedFileIds.has(fid));
          if (p.fileIds.length !== before) p.updatedAt = nowIso();
        }
        await persistStore();
        await scanLibrary({ force: true });
        return statePayload();
      });
      return sendJson(res, 200, payload);
    }
  }

  /* ---------------------------- Projets ---------------------------- */
  if (method === 'POST' && pathname === '/api/projects') {
    const body = await readJson(req);
    const payload = await runMutation(async () => {
      const project = {
        id: crypto.randomUUID(),
        name: cleanProjectName(body.name),
        description: cleanDescription(body.description),
        color: cleanColor(body.color),
        createdAt: nowIso(),
        updatedAt: nowIso(),
        fileIds: [],
      };
      store.projects.unshift(project);
      await persistStore();
      return statePayload();
    });
    return sendJson(res, 200, payload);
  }

  if (parts[0] === 'api' && parts[1] === 'projects') {
    const id = decodeURIComponent(parts[2] || '');

    if (method === 'PATCH' && parts.length === 3) {
      const body = await readJson(req);
      const payload = await runMutation(async () => {
        const project = requireProject(id);
        let changed = false;
        if (body.name !== undefined) { project.name = cleanProjectName(body.name); changed = true; }
        if (body.description !== undefined) { project.description = cleanDescription(body.description); changed = true; }
        if (body.color !== undefined) { project.color = cleanColor(body.color); changed = true; }
        if (changed) project.updatedAt = nowIso();
        await persistStore();
        return statePayload();
      });
      return sendJson(res, 200, payload);
    }

    if (method === 'DELETE' && parts.length === 3) {
      const payload = await runMutation(async () => {
        const index = store.projects.findIndex((p) => p.id === id);
        if (index === -1) throw new HttpError(404, 'Projet introuvable.');
        store.projects.splice(index, 1);
        await persistStore();
        return statePayload();
      });
      return sendJson(res, 200, payload);
    }

    if (method === 'POST' && parts[3] === 'files' && parts.length === 4) {
      const body = await readJson(req);
      const payload = await runMutation(async () => {
        const project = requireProject(id);
        const scan = await scanLibrary();
        const requested = Array.isArray(body.fileIds) ? [...new Set(body.fileIds.filter((x) => typeof x === 'string'))] : [];
        let added = 0;
        for (const fid of requested) {
          if (!scan.filesById.has(fid)) continue;
          if (!project.fileIds.includes(fid)) { project.fileIds.push(fid); added++; }
        }
        if (added > 0) project.updatedAt = nowIso();
        await persistStore();
        return { ...(await statePayload()), added };
      });
      return sendJson(res, 200, payload);
    }

    if (method === 'DELETE' && parts[3] === 'files' && parts.length === 5) {
      const fileId = decodeURIComponent(parts[4]);
      const payload = await runMutation(async () => {
        const project = requireProject(id);
        const before = project.fileIds.length;
        project.fileIds = project.fileIds.filter((fid) => fid !== fileId);
        if (project.fileIds.length !== before) project.updatedAt = nowIso();
        await persistStore();
        return statePayload();
      });
      return sendJson(res, 200, payload);
    }
  }

  /* ----------------------------- Fichiers -------------------------- */
  if (parts[0] === 'api' && parts[1] === 'files' && parts[2]) {
    const id = decodeURIComponent(parts[2]);
    const action = parts[3];

    if (method === 'GET' && action === 'content') {
      const file = await getIndexedFile(id);
      if (!file) throw new HttpError(404, 'Fichier introuvable. Il a peut-être été déplacé ou supprimé.');
      let stat;
      try { stat = await fsp.stat(file.path); } catch { throw new HttpError(404, 'Fichier introuvable sur le disque.'); }
      if (!stat.isFile()) throw new HttpError(404, 'Fichier introuvable sur le disque.');
      const mime = FORMATS[file.ext]?.mime || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': mime,
        'Content-Length': stat.size,
        'Cache-Control': 'private, max-age=31536000, immutable',
        'X-Content-Type-Options': 'nosniff',
      });
      const stream = fs.createReadStream(file.path);
      stream.on('error', () => { try { res.destroy(); } catch { /* ignore */ } });
      stream.pipe(res);
      return;
    }

    if (method === 'GET' && action === 'thumb') {
      const file = await getIndexedFile(id);
      if (!file) throw new HttpError(404, 'Fichier introuvable.');
      const thumbPath = path.join(THUMB_DIR, `${file.id}-${file.mtime}.png`);
      let stat;
      try { stat = await fsp.stat(thumbPath); } catch { throw new HttpError(404, 'Aperçu non généré.'); }
      res.writeHead(200, {
        'Content-Type': 'image/png',
        'Content-Length': stat.size,
        'Cache-Control': 'private, max-age=31536000, immutable',
      });
      fs.createReadStream(thumbPath).pipe(res);
      return;
    }

    if (method === 'POST' && action === 'thumb') {
      const file = await getIndexedFile(id);
      if (!file) throw new HttpError(404, 'Fichier introuvable.');
      const body = await readBody(req, 5_000_000);
      const pngSignature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
      if (body.length < 100 || !body.subarray(0, 8).equals(pngSignature)) {
        throw new HttpError(400, 'L’aperçu envoyé n’est pas une image PNG valide.');
      }
      const thumbPath = path.join(THUMB_DIR, `${file.id}-${file.mtime}.png`);
      const tmp = `${thumbPath}.${process.pid}.tmp`;
      await fsp.writeFile(tmp, body);
      await fsp.rename(tmp, thumbPath);
      file.hasThumb = true;
      // Nettoyage des anciennes versions de la vignette (fichier modifié)
      fsp.readdir(THUMB_DIR).then((names) => {
        for (const name of names) {
          if (name.startsWith(`${file.id}-`) && name !== `${file.id}-${file.mtime}.png`) {
            fsp.unlink(path.join(THUMB_DIR, name)).catch(() => {});
          }
        }
      }).catch(() => {});
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'POST' && action === 'open') {
      const file = await getIndexedFile(id);
      if (!file) throw new HttpError(404, 'Fichier introuvable. Il a peut-être été déplacé ou supprimé.');
      if (!fs.existsSync(file.path)) throw new HttpError(404, 'Fichier introuvable sur le disque.');
      const body = await readJson(req);
      runSystemAction(file, body.mode === 'reveal' ? 'reveal' : 'open');
      return sendJson(res, 200, { ok: true });
    }
  }

  throw new HttpError(404, 'Ressource introuvable.');
}

/* ------------------------------------------------------------------ */
/*  Fichiers statiques (interface compilée par Vite)                   */
/* ------------------------------------------------------------------ */

const STATIC_MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
};

async function serveStatic(req, res, pathname) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Méthode non autorisée');
    return;
  }
  let rel;
  try {
    rel = decodeURIComponent(pathname);
  } catch {
    res.writeHead(400); res.end('Chemin invalide'); return;
  }
  if (rel === '/' || rel === '') rel = '/index.html';
  const indexFile = path.join(DIST_DIR, 'index.html');
  if (!fs.existsSync(indexFile)) {
    const html = `<!doctype html><html lang="fr"><meta charset="utf-8"><title>Atelier 3D</title>
<body style="font-family:system-ui;padding:3rem;background:#f4f1eb;color:#14201d">
<h1>Atelier 3D</h1><p>L’interface n’est pas encore compilée. Exécutez <code>npm run build</code> puis relancez le serveur.</p></body></html>`;
    res.writeHead(503, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end(html);
    return;
  }
  const safeRel = rel.replace(/^\/+/, '');
  let candidate = path.resolve(DIST_DIR, safeRel);
  if (candidate !== DIST_DIR && !candidate.startsWith(DIST_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Accès refusé');
    return;
  }
  let stat = null;
  try { stat = await fsp.stat(candidate); } catch { /* introuvable */ }
  if (!stat || stat.isDirectory()) {
    const acceptsHtml = String(req.headers.accept || '').includes('text/html');
    if (!path.extname(safeRel) || acceptsHtml) {
      candidate = indexFile;
      try { stat = await fsp.stat(candidate); } catch { stat = null; }
    }
  }
  if (!stat || !stat.isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Introuvable');
    return;
  }
  const ext = path.extname(candidate).toLowerCase();
  const isAsset = candidate.startsWith(path.join(DIST_DIR, 'assets') + path.sep);
  const headers = {
    'Content-Type': STATIC_MIME[ext] || 'application/octet-stream',
    'Content-Length': stat.size,
    'Cache-Control': isAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
    'X-Content-Type-Options': 'nosniff',
  };
  res.writeHead(200, headers);
  if (req.method === 'HEAD') { res.end(); return; }
  fs.createReadStream(candidate).pipe(res);
}

/* ------------------------------------------------------------------ */
/*  Serveur HTTP                                                       */
/* ------------------------------------------------------------------ */

const server = http.createServer(async (req, res) => {
  let url;
  try {
    url = new URL(req.url || '/', `http://${HOST}`);
  } catch {
    res.writeHead(400); res.end('Requête invalide'); return;
  }
  try {
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
    } else {
      await serveStatic(req, res, url.pathname);
    }
  } catch (err) {
    if (res.headersSent) {
      try { res.end(); } catch { /* ignore */ }
      return;
    }
    if (err instanceof HttpError) {
      sendError(res, err.status, err.message);
    } else {
      log('Erreur interne :', err?.stack || err);
      sendError(res, 500, 'Une erreur interne est survenue. Consultez le journal du serveur.');
    }
  }
});

/* ------------------------------------------------------------------ */
/*  Démarrage, port, ouverture du navigateur                           */
/* ------------------------------------------------------------------ */

function listenOnce(httpServer, port) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      httpServer.off('listening', onListening);
      reject(err);
    };
    const onListening = () => {
      httpServer.off('error', onError);
      resolve();
    };
    httpServer.once('error', onError);
    httpServer.once('listening', onListening);
    httpServer.listen(port, HOST);
  });
}

async function isAtelierServer(port) {
  try {
    const response = await fetch(`http://${HOST}:${port}/api/health`, { signal: AbortSignal.timeout(1000) });
    if (!response.ok) return false;
    const data = await response.json();
    return data?.appId === 'atelier-3d';
  } catch {
    return false;
  }
}

function openClientWindow(url) {
  if (NO_OPEN) return;
  try {
    if (process.platform === 'win32') {
      const pf = process.env.ProgramFiles || 'C:\\Program Files';
      const pf86 = process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)';
      const local = process.env.LOCALAPPDATA || '';
      const candidates = [
        process.env.ATELIER3D_BROWSER,
        path.join(pf, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        path.join(pf86, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        path.join(local, 'Google', 'Chrome', 'Application', 'chrome.exe'),
        path.join(pf86, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        path.join(pf, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        path.join(local, 'Microsoft', 'Edge', 'Application', 'msedge.exe'),
        path.join(pf, 'Mozilla Firefox', 'firefox.exe'),
      ].filter(Boolean);
      const browser = candidates.find((candidate) => fs.existsSync(candidate));
      if (browser) {
        const args = [`--app=${url}`, '--window-size=1480,960', '--no-first-run'];
        const child = spawn(browser, args, { detached: true, stdio: 'ignore' });
        child.unref();
        return;
      }
      const child = spawn('cmd.exe', ['/c', 'start', '', url], { detached: true, stdio: 'ignore', windowsHide: true });
      child.unref();
    } else if (process.platform === 'darwin') {
      spawn('open', [url], { detached: true, stdio: 'ignore' }).unref();
    } else {
      spawn('xdg-open', [url], { detached: true, stdio: 'ignore' }).unref();
    }
  } catch (err) {
    log('Impossible d’ouvrir automatiquement le navigateur :', err.message);
  }
}

async function main() {
  await ensureStorage();
  const scan = await scanLibrary({ force: true });
  let actualPort = null;
  for (let port = BASE_PORT; port < BASE_PORT + 25; port++) {
    try {
      await listenOnce(server, port);
      actualPort = port;
      break;
    } catch (err) {
      if (err?.code !== 'EADDRINUSE') throw err;
      if (await isAtelierServer(port)) {
        const url = `http://${HOST}:${port}`;
        log(`${APP_NAME} est déjà lancé : ${url}`);
        openClientWindow(url);
        return;
      }
    }
  }
  if (!actualPort) throw new Error('Aucun port disponible pour lancer Atelier 3D.');
  const url = `http://${HOST}:${actualPort}`;
  log(`${APP_NAME} v${APP_VERSION} — interface prête : ${url}`);
  log(`Données : ${DATA_DIR}`);
  if (seededOnFirstRun) {
    log(`Premier démarrage : ${scan.files.length} modèles de démonstration et ${store.projects.length} projets ont été ajoutés.`);
  }
  log(`Surveillance : ${store.folders.length} dossier(s), ${scan.files.length} modèle(s). Laissez cette fenêtre ouverte ; Ctrl+C pour arrêter.`);
  if (seededOnFirstRun) log('Astuce : retirez le dossier « Échantillons » depuis l’onglet Dossiers pour repartir de zéro.');
  openClientWindow(url);
}

function shutdown() {
  log('Arrêt d’Atelier 3D…');
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1200).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
process.on('uncaughtException', (err) => {
  log('Erreur inattendue :', err?.stack || err);
});
process.on('unhandledRejection', (err) => {
  log('Promesse rejetée :', err?.stack || err);
});

main().catch((err) => {
  log('Impossible de démarrer Atelier 3D :', err?.stack || err);
  process.exitCode = 1;
});
