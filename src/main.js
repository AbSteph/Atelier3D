import '@fontsource-variable/bricolage-grotesque';
import '@fontsource-variable/manrope';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import './styles.css';

import { FORMATS, MATERIALS, PROJECT_COLORS, VIEWER_MAX_BYTES } from '../shared/catalog.js';
import { icon, LOGO } from './icons.js';
import * as T from './templates.js';
import { ThumbnailService } from './thumbnails.js';
import { ModelViewer } from './viewer/ModelViewer.js';
import {
  escapeHtml,
  formatBytes,
  formatDimensions,
  formatNumber,
  formatTriangles,
  relativeTime,
  normalizeText,
} from './utils.js';

/* ------------------------------------------------------------------ */
/*  État de l’application                                              */
/* ------------------------------------------------------------------ */

const state = {
  page: 'library',
  currentProjectId: null,
  folderFilter: null,
  files: [],
  folders: [],
  projects: [],
  revision: null,
  scannedAt: null,
  scanErrors: [],
  stats: { files: 0, projects: 0, folders: 0, totalSize: 0 },
  demoAvailable: false,
  search: '',
  format: 'all',
  sort: 'recent',
  pageIndex: 0,
  selectedFileId: null,
  viewerMaterial: 'argile',
  materialOverrides: new Map(),
  requestedViewerKey: null,
  currentStats: null,
  wireframe: false,
  autoRotate: false,
  expanded: false,
  refreshing: false,
  loading: true,
  busy: false,
};

let fileIndex = new Map();
let thumbs = null;
let viewer = null;
let viewerInitError = null;
let modalState = null;
let lastFocusedBeforeModal = null;
let dragFileId = null;
let browserRequestSeq = 0;
let lastBrowsePath = '';
let lastPollAt = Date.now();

/* ------------------------------------------------------------------ */
/*  Structure persistante de l’interface                               */
/* ------------------------------------------------------------------ */

const app = document.getElementById('app');
app.innerHTML = `
  <aside class="sidebar" id="sidebar" aria-label="Barre latérale"></aside>
  <section class="main">
    <header class="topbar" id="topbar"></header>
    <div class="main-body">
      <main class="view" id="view" tabindex="-1"></main>
      <aside class="inspector-slot is-hidden" id="inspector" aria-label="Inspecteur du modèle">
        <div class="viewer-backdrop" data-action="collapse-viewer" aria-hidden="true"></div>
        <div class="inspector-card" id="inspector-card">
          <div class="viewer-shell" id="viewer-shell">
            <div class="viewer-host" id="viewer-host"></div>
            <div class="viewer-top">
              <span class="viewer-eyebrow"><span class="viewer-live-dot"></span>Aperçu 3D</span>
              <div class="viewer-top-actions">
                <button type="button" class="glass-btn" id="btn-wireframe" data-action="toggle-wireframe" title="Affichage filaire" aria-label="Affichage filaire" aria-pressed="false">${icon('wireframe', 17)}</button>
                <button type="button" class="glass-btn" id="btn-autorotate" data-action="toggle-autorotate" title="Rotation automatique" aria-label="Rotation automatique" aria-pressed="false">${icon('rotate', 17)}</button>
                <button type="button" class="glass-btn" id="btn-expand" data-action="expand-viewer" title="Agrandir l’aperçu" aria-label="Agrandir l’aperçu" aria-pressed="false">${icon('expand', 17)}</button>
              </div>
            </div>
            <div class="viewer-tools">
              <div class="material-dots" id="material-dots" role="group" aria-label="Matière d’aperçu"></div>
              <div class="viewer-hint" title="Glisser pour pivoter · Molette pour zoomer">Pivoter · Zoomer</div>
              <button type="button" class="glass-pill" data-action="reset-view" title="Recentrer la caméra">${icon('reset', 15)}<span>Recentrer</span></button>
            </div>
            <div class="viewer-overlay" id="viewer-overlay"></div>
          </div>
          <div class="inspector-details" id="inspector-details"></div>
        </div>
      </aside>
    </div>
  </section>
  <div id="toast-root" class="toast-root" aria-live="polite" aria-atomic="false"></div>
  <div id="modal-root"></div>
`;

const sidebarEl = document.getElementById('sidebar');
const topbarEl = document.getElementById('topbar');
const viewEl = document.getElementById('view');
const inspectorEl = document.getElementById('inspector');
const inspectorCard = document.getElementById('inspector-card');
const viewerShell = document.getElementById('viewer-shell');
const viewerHost = document.getElementById('viewer-host');
const viewerOverlay = document.getElementById('viewer-overlay');
const inspectorDetailsEl = document.getElementById('inspector-details');
const materialDotsEl = document.getElementById('material-dots');
const btnWireframe = document.getElementById('btn-wireframe');
const btnAutoRotate = document.getElementById('btn-autorotate');
const btnExpand = document.getElementById('btn-expand');
const modalRoot = document.getElementById('modal-root');
const toastRoot = document.getElementById('toast-root');

viewEl.innerHTML = `<div class="boot-loading"><span class="spinner"></span><span>Ouverture de votre bibliothèque…</span></div>`;

/* ------------------------------------------------------------------ */
/*  Utilitaires applicatifs                                            */
/* ------------------------------------------------------------------ */

function applyServerState(payload) {
  state.files = Array.isArray(payload.files) ? payload.files : [];
  state.folders = Array.isArray(payload.folders) ? payload.folders : [];
  state.projects = Array.isArray(payload.projects) ? payload.projects : [];
  state.revision = payload.revision || null;
  state.scannedAt = payload.scannedAt || state.scannedAt;
  state.scanErrors = Array.isArray(payload.scanErrors) ? payload.scanErrors : [];
  state.stats = payload.stats || state.stats;
  state.demoAvailable = Boolean(payload.demoAvailable);
  fileIndex = new Map(state.files.map((file) => [file.id, file]));
}

function normalizeNavigation() {
  if (state.page === 'project' && !state.projects.some((p) => p.id === state.currentProjectId)) {
    state.page = 'projects';
    state.currentProjectId = null;
  }
  if (state.folderFilter && !state.folders.some((f) => f.id === state.folderFilter)) {
    state.folderFilter = null;
  }
  if (state.format !== 'all' && !Object.hasOwn(FORMATS, state.format)) {
    state.format = 'all';
  }
}

function fileKey(file) {
  return `${file.id}:${file.mtime}:${file.size}`;
}

function selectFileModel(id) {
  const file = fileIndex.get(id);
  if (!file) return;
  if (state.selectedFileId !== id) state.currentStats = null;
  state.selectedFileId = id;
  state.viewerMaterial = state.materialOverrides.get(id) || T.defaultMaterialFor(file);
}

function ensureValidSelection() {
  const allVisible = T.visibleFiles(state);
  const pages = T.pageCount(allVisible.length);
  state.pageIndex = Math.min(Math.max(0, state.pageIndex || 0), pages - 1);
  const items = allVisible.slice(state.pageIndex * T.PAGE_SIZE, (state.pageIndex + 1) * T.PAGE_SIZE);
  if (!items.length) {
    state.selectedFileId = null;
    return false;
  }
  if (!items.some((file) => file.id === state.selectedFileId)) {
    selectFileModel(items[0].id);
    return true;
  }
  const current = fileIndex.get(state.selectedFileId);
  if (current && !state.materialOverrides.has(current.id) && !MATERIALS[state.viewerMaterial]) {
    state.viewerMaterial = T.defaultMaterialFor(current);
  }
  return false;
}

async function api(path, { method = 'GET', body } = {}) {
  const options = { method, headers: {} };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new Error('Le serveur local ne répond pas. Vérifiez que la fenêtre Atelier 3D est toujours ouverte.');
  }
  const contentType = response.headers.get('content-type') || '';
  let data = {};
  if (contentType.includes('application/json')) {
    try { data = await response.json(); } catch { data = {}; }
  }
  if (!response.ok) {
    const error = new Error(data.error || `Une erreur est survenue (code ${response.status}).`);
    error.status = response.status;
    throw error;
  }
  return data;
}

function showToast(message, type = 'info') {
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  const iconName = type === 'success' ? 'checkCircle' : type === 'error' ? 'alertCircle' : 'info';
  toast.innerHTML = `<span class="toast-icon">${icon(iconName, 18)}</span><span class="toast-text">${escapeHtml(message)}</span>`;
  toastRoot.appendChild(toast);
  while (toastRoot.children.length > 4) toastRoot.firstElementChild.remove();
  requestAnimationFrame(() => toast.classList.add('is-visible'));
  const lifetime = type === 'error' ? 5800 : 3600;
  setTimeout(() => {
    toast.classList.remove('is-visible');
    toast.classList.add('is-leaving');
    setTimeout(() => toast.remove(), 280);
  }, lifetime);
}

function templateContext(overrides = {}) {
  const allVisible = T.visibleFiles(state);
  const paged = T.pagedFiles(state, allVisible);
  return {
    files: paged,
    totalVisible: allVisible.length,
    counts: T.formatCounts(state),
    materialKey: state.viewerMaterial,
    stats: state.currentStats,
    thumbReady: thumbs?.ready,
    thumbErrors: thumbs?.errors,
    fileById: fileIndex,
    ...overrides,
  };
}

/* ------------------------------------------------------------------ */
/*  Rendu                                                              */
/* ------------------------------------------------------------------ */

function renderSidebar() {
  sidebarEl.innerHTML = T.renderSidebar(state);
}

function renderTopbar() {
  topbarEl.innerHTML = T.renderTopbar(state);
}

function renderView() {
  let html = '';
  if (state.page === 'library') html = T.renderLibraryPage(state, templateContext());
  else if (state.page === 'projects') html = T.renderProjectsPage(state, templateContext());
  else if (state.page === 'project') html = T.renderProjectPage(state, templateContext());
  else if (state.page === 'folders') html = T.renderFoldersPage(state, templateContext());
  viewEl.innerHTML = html;
  thumbs?.observe(viewEl);
}

function refreshAll({ rerenderTopbar = true } = {}) {
  normalizeNavigation();
  ensureValidSelection();
  renderSidebar();
  if (rerenderTopbar) renderTopbar();
  renderView();
  syncInspector();
}

function renderInspectorDetails() {
  const file = fileIndex.get(state.selectedFileId);
  if (!file) {
    inspectorDetailsEl.innerHTML = '';
    return;
  }
  inspectorDetailsEl.innerHTML = T.renderInspectorDetails(file, state, {
    materialKey: state.viewerMaterial,
    stats: state.currentStats,
  });
}

function syncMaterialDots() {
  for (const button of materialDotsEl.querySelectorAll('.material-dot')) {
    const active = button.dataset.material === state.viewerMaterial;
    button.classList.toggle('is-active', active);
    button.setAttribute('aria-pressed', String(active));
  }
}

function setPressed(button, pressed) {
  button.classList.toggle('is-active', pressed);
  button.setAttribute('aria-pressed', String(pressed));
}

function syncViewerButtons() {
  setPressed(btnWireframe, state.wireframe);
  setPressed(btnAutoRotate, state.autoRotate);
  setPressed(btnExpand, state.expanded);
  btnExpand.title = state.expanded ? 'Réduire l’aperçu' : 'Agrandir l’aperçu';
  btnExpand.setAttribute('aria-label', state.expanded ? 'Réduire l’aperçu' : 'Agrandir l’aperçu');
  btnExpand.innerHTML = icon(state.expanded ? 'collapse' : 'expand', 17);
  syncMaterialDots();
}

function setViewerOverlay(kind, message = '') {
  viewerShell.classList.toggle('is-loading', kind === 'loading');
  viewerShell.classList.toggle('is-error', kind === 'error');
  if (kind === 'loading') {
    viewerOverlay.innerHTML = `<div class="viewer-loader"><span class="spinner spinner-light"></span><span>Chargement du modèle…</span></div>`;
  } else if (kind === 'error') {
    viewerOverlay.innerHTML = `
      <div class="viewer-error">
        <span class="viewer-error-icon">${icon('alertCircle', 30)}</span>
        <strong>Aperçu impossible</strong>
        <p>${escapeHtml(message || 'Ce modèle n’a pas pu être chargé.')}</p>
        <button type="button" class="glass-pill" data-action="retry-viewer">${icon('refresh', 15)}<span>Réessayer</span></button>
      </div>`;
  } else {
    viewerOverlay.innerHTML = '';
  }
}

function updateStatsDom(stats) {
  const dimsEl = inspectorDetailsEl.querySelector('[data-stat="dimensions"]');
  const triEl = inspectorDetailsEl.querySelector('[data-stat="triangles"]');
  if (dimsEl) dimsEl.textContent = stats ? formatDimensions(stats.dims) : '—';
  if (triEl) {
    const hasTriangles = stats && stats.triangles > 0;
    const hasPoints = stats && !hasTriangles && stats.points > 0;
    triEl.textContent = stats
      ? (hasTriangles ? formatTriangles(stats.triangles) : hasPoints ? formatTriangles(stats.points) : '—')
      : '—';
    const label = triEl.closest('.spec-cell')?.querySelector('.spec-label');
    if (label) label.textContent = hasPoints ? 'Points' : 'Facettes';
  }
}

function loadViewerFor(file, key = fileKey(file)) {
  state.requestedViewerKey = key;
  state.currentStats = null;
  updateStatsDom(null);
  if (file.size > VIEWER_MAX_BYTES) {
    setViewerOverlay('error', `Ce fichier est très volumineux (${formatBytes(file.size)}). L’aperçu 3D interactif est désactivé au-delà de ${formatBytes(VIEWER_MAX_BYTES)} pour préserver les performances. Vous pouvez toujours l’ouvrir dans votre logiciel d’impression.`);
    return;
  }
  if (!viewer) {
    setViewerOverlay('error', 'Le navigateur n’a pas pu initialiser WebGL. Activez l’accélération matérielle ou utilisez Chrome / Edge récent.');
    return;
  }
  setViewerOverlay('loading');
  viewer.load(file, state.viewerMaterial);
}

function syncInspector() {
  const show = (state.page === 'library' || state.page === 'project') && T.visibleFiles(state).length > 0;
  if (!show) {
    if (state.expanded) setExpanded(false);
    inspectorEl.classList.add('is-hidden');
    viewer?.setActive(false);
    return;
  }
  inspectorEl.classList.remove('is-hidden');
  const file = fileIndex.get(state.selectedFileId);
  if (!file) return;
  const key = fileKey(file);
  // Un modèle déjà chargé dans la visionneuse (retour sur un dossier ou une
  // recherche précédente) récupère immédiatement ses statistiques.
  if (viewer && viewer.loadedKey === key && viewer.loadedMeta) {
    state.currentStats = { fileId: file.id, ...viewer.loadedMeta };
  }
  renderInspectorDetails();
  syncViewerButtons();
  viewer?.setActive(true);
  if (state.requestedViewerKey !== key) loadViewerFor(file, key);
}

function setExpanded(expanded) {
  if (state.expanded === expanded) return;
  state.expanded = expanded;
  inspectorEl.classList.toggle('is-expanded', expanded);
  inspectorCard.classList.toggle('is-expanded', expanded);
  document.body.classList.toggle('viewer-expanded', expanded);
  syncViewerButtons();
  if (expanded) {
    requestAnimationFrame(() => btnExpand.focus({ preventScroll: true }));
  } else {
    viewer?.resize();
  }
}

/* ------------------------------------------------------------------ */
/*  Vignettes                                                          */
/* ------------------------------------------------------------------ */

thumbs = new ThumbnailService({
  getFile: (id) => fileIndex.get(id),
  onUpdate: (file) => {
    const ctx = { thumbReady: thumbs.ready, thumbErrors: thumbs.errors };
    document.querySelectorAll(`[data-thumb-slot="${CSS.escape(file.id)}"]`).forEach((slot) => {
      slot.innerHTML = T.thumbContent(file, ctx);
    });
  },
});

/* ------------------------------------------------------------------ */
/*  Visionneuse interactive                                            */
/* ------------------------------------------------------------------ */

try {
  viewer = new ModelViewer(viewerHost, {
    onBusy: (file) => {
      if (file.id === state.selectedFileId) setViewerOverlay('loading');
    },
    onLoaded: (file, meta) => {
      if (file.id !== state.selectedFileId || fileKey(file) !== state.requestedViewerKey) return;
      state.currentStats = {
        fileId: file.id,
        dims: meta.dims,
        triangles: meta.triangles,
        points: meta.points,
      };
      setViewerOverlay(null);
      updateStatsDom(state.currentStats);
    },
    onError: (file, err) => {
      if (file.id !== state.selectedFileId) return;
      state.currentStats = null;
      updateStatsDom(null);
      setViewerOverlay('error', err?.message || 'Ce modèle n’a pas pu être chargé.');
    },
  });
  viewer.setWireframe(state.wireframe);
  viewer.setAutoRotate(state.autoRotate);
} catch (err) {
  viewerInitError = err;
  console.warn('[Atelier 3D] WebGL indisponible :', err);
}

materialDotsEl.innerHTML = Object.entries(MATERIALS).map(([key, material]) => `
  <button type="button" class="material-dot" data-action="set-material" data-material="${key}" style="--dot:${material.color}" title="Matière : ${escapeHtml(material.label)}" aria-label="Matière ${escapeHtml(material.label)}" aria-pressed="false"></button>`).join('');
syncViewerButtons();

/* ------------------------------------------------------------------ */
/*  Modales                                                            */
/* ------------------------------------------------------------------ */

function paintModal(html, { focusSelector = null } = {}) {
  modalRoot.innerHTML = `<div class="modal-backdrop" data-modal-backdrop>${html}</div>`;
  thumbs.disconnectFloating();
  const modalEl = modalRoot.querySelector('.modal');
  if (modalEl) {
    modalEl.setAttribute('tabindex', '-1');
    if (modalState?.type === 'add-files') requestAnimationFrame(() => thumbs.observe(modalEl, { floating: true }));
    const focusTarget = focusSelector ? modalEl.querySelector(focusSelector) : modalEl;
    requestAnimationFrame(() => {
      if (!focusTarget?.isConnected) return;
      focusTarget.focus({ preventScroll: true });
      if (focusTarget instanceof HTMLInputElement && focusTarget.type !== 'checkbox' && focusTarget.type !== 'radio') focusTarget.select?.();
    });
  }
}

function openModal(html, modal, options = {}) {
  lastFocusedBeforeModal = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  modalState = modal;
  paintModal(html, options);
}

function openModalAndFocus(html, modal) {
  lastFocusedBeforeModal = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  modalState = modal;
  paintModal(html);
}

function closeModal() {
  if (!modalState) return;
  browserRequestSeq++;
  const previous = lastFocusedBeforeModal;
  modalRoot.innerHTML = '';
  modalState = null;
  thumbs.disconnectFloating();
  lastFocusedBeforeModal = null;
  if (previous?.isConnected) previous.focus({ preventScroll: true });
}

function openFolderModal() {
  openModal(T.renderFolderModal(), { type: 'folder' }, { focusSelector: '#folder-path' });
}

function openFolderFormModal(draft, { focusSubmit = false } = {}) {
  modalState = { type: 'folder', draft };
  paintModal(T.renderFolderModal(draft), { focusSelector: focusSubmit ? '#folder-submit' : '#folder-path' });
}

function paintFolderBrowser() {
  if (modalState?.type !== 'folder-browser') return;
  const focusSelector = modalState.loading
    ? null
    : modalState.error
      ? '[data-action="browser-retry"]'
      : modalState.info?.entries?.length
        ? '.browser-folder-row'
        : '.browser-up:not([disabled])';
  paintModal(T.renderFolderBrowserModal(modalState), { focusSelector });
}

function openFolderBrowser() {
  if (modalState?.type !== 'folder') return;
  const pathInput = document.getElementById('folder-path');
  const recursiveInput = document.getElementById('folder-recursive');
  const draft = {
    path: pathInput?.value.trim() || '',
    recursive: recursiveInput ? recursiveInput.checked : true,
  };
  const startTarget = draft.path || lastBrowsePath || '';
  modalState = { type: 'folder-browser', draft, info: null, loading: true, error: null, lastTargetPath: startTarget };
  paintFolderBrowser();
  loadBrowserDirectory(startTarget);
}

function returnToFolderForm() {
  if (modalState?.type !== 'folder-browser') return;
  browserRequestSeq++;
  const draft = modalState.draft || { path: '', recursive: true };
  openFolderFormModal(draft, { focusSubmit: Boolean(draft.path) });
}

function chooseBrowserFolder() {
  if (modalState?.type !== 'folder-browser') return;
  const info = modalState.info;
  if (!info?.path || modalState.loading || modalState.error || info.error) return;
  lastBrowsePath = info.path;
  openFolderFormModal({ ...(modalState.draft || {}), path: info.path }, { focusSubmit: true });
}

async function loadBrowserDirectory(targetPath = '') {
  if (modalState?.type !== 'folder-browser') return;
  const token = ++browserRequestSeq;
  modalState.loading = true;
  modalState.error = null;
  modalState.lastTargetPath = targetPath;
  paintFolderBrowser();
  try {
    const query = targetPath ? `?path=${encodeURIComponent(targetPath)}` : '';
    const info = await api(`/api/fs/list${query}`);
    if (token !== browserRequestSeq || modalState?.type !== 'folder-browser') return;
    modalState.info = info;
    modalState.loading = false;
    modalState.error = null;
    lastBrowsePath = info.path;
    paintFolderBrowser();
  } catch (err) {
    if (token !== browserRequestSeq || modalState?.type !== 'folder-browser') return;
    modalState.loading = false;
    modalState.error = err.message;
    paintFolderBrowser();
  }
}

function openProjectForm({ project = null, assignFileId = null } = {}) {
  const assignFile = assignFileId ? fileIndex.get(assignFileId) : null;
  openModal(T.renderProjectFormModal({ project, assignFile }), {
    type: 'project-form',
    projectId: project?.id || null,
  }, { focusSelector: '#project-name' });
}

function openAddFilesModal(projectId) {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return;
  const candidates = state.files
    .filter((file) => !project.fileIds.includes(file.id))
    .sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt) || a.name.localeCompare(b.name, 'fr'));
  openModal(T.renderAddFilesModal({
    project,
    candidates,
    ctx: { thumbReady: thumbs.ready, thumbErrors: thumbs.errors },
  }), {
    type: 'add-files',
    projectId,
    selected: new Set(),
    candidates: candidates.map((file) => file.id),
  }, { focusSelector: '#add-files-search' });
}

function openFolderConfirmModal(folder) {
  openModalAndFocus(T.renderFolderConfirmModal(folder), { type: 'confirm-folder', folderId: folder.id });
}

function openProjectDeleteModal(project) {
  openModalAndFocus(T.renderProjectDeleteModal(project), { type: 'confirm-project', projectId: project.id });
}

function setFormBusy(form, busy) {
  const submit = form.querySelector('button[type="submit"]');
  if (!submit) return;
  if (busy) {
    if (!submit.dataset.originalHtml) submit.dataset.originalHtml = submit.innerHTML;
    submit.disabled = true;
    submit.classList.add('is-busy');
    submit.innerHTML = `<span class="spinner spinner-sm"></span><span>Un instant…</span>`;
  } else {
    submit.disabled = false;
    submit.classList.remove('is-busy');
    if (submit.dataset.originalHtml) submit.innerHTML = submit.dataset.originalHtml;
  }
}

/* ------------------------------------------------------------------ */
/*  Opérations : dossiers, projets, fichiers                           */
/* ------------------------------------------------------------------ */

async function refreshLibrary({ notify = true } = {}) {
  if (state.refreshing) return;
  state.refreshing = true;
  renderSidebar();
  if (document.activeElement?.id !== 'global-search') renderTopbar();
  try {
    const payload = await api('/api/refresh', { method: 'POST' });
    applyServerState(payload);
    normalizeNavigation();
    refreshAll({ rerenderTopbar: document.activeElement?.id !== 'global-search' });
    if (notify) showToast('Bibliothèque actualisée.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    state.refreshing = false;
    renderSidebar();
    const search = document.getElementById('global-search');
    if (document.activeElement?.id !== 'global-search') {
      renderTopbar();
      if (search && document.activeElement === search) search.focus();
    }
  }
}

async function loadDemo() {
  try {
    state.busy = true;
    const payload = await api('/api/demo', { method: 'POST' });
    applyServerState(payload);
    state.page = 'library';
    state.pageIndex = 0;
    state.folderFilter = null;
    state.search = '';
    state.format = 'all';
    normalizeNavigation();
    refreshAll();
    viewEl.scrollTop = 0;
    showToast('Modèles de démonstration ajoutés à la bibliothèque.', 'success');
  } catch (err) {
    showToast(err.message, 'error');
  } finally {
    state.busy = false;
  }
}

async function handleAddFolder(form) {
  const input = form.querySelector('#folder-path');
  const folderPath = input.value.trim();
  if (!folderPath) {
    input.classList.add('is-invalid');
    input.focus();
    showToast('Indiquez le chemin du dossier à ajouter.', 'error');
    return;
  }
  input.classList.remove('is-invalid');
  const recursive = form.querySelector('#folder-recursive').checked;
  const before = new Set(state.folders.map((f) => f.id));
  setFormBusy(form, true);
  try {
    const payload = await api('/api/folders', { method: 'POST', body: { path: folderPath, recursive } });
    applyServerState(payload);
    const added = state.folders.find((f) => !before.has(f.id));
    const addedCount = added?.count ?? 0;
    closeModal();
    state.page = 'library';
    state.pageIndex = 0;
    state.currentProjectId = null;
    state.folderFilter = added?.id || null;
    state.search = '';
    state.format = 'all';
    normalizeNavigation();
    refreshAll();
    viewEl.scrollTop = 0;
    if (addedCount > 0) showToast(`Dossier ajouté — ${formatNumber(addedCount)} ${addedCount > 1 ? 'modèles détectés' : 'modèle détecté'}.`, 'success');
    else showToast('Dossier ajouté. Aucun modèle pris en charge détecté pour l’instant.', 'info');
  } catch (err) {
    setFormBusy(form, false);
    showToast(err.message, 'error');
  }
}

async function handleRemoveFolder(folderId, button) {
  const folder = state.folders.find((f) => f.id === folderId);
  if (!folder) return;
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = `<span class="spinner spinner-sm spinner-light"></span><span>Retrait…</span>`;
  try {
    const payload = await api(`/api/folders/${encodeURIComponent(folderId)}`, { method: 'DELETE' });
    applyServerState(payload);
    closeModal();
    if (state.folderFilter === folderId) state.folderFilter = null;
    normalizeNavigation();
    refreshAll();
    if (state.page === 'library') viewEl.scrollTop = 0;
    showToast(`Dossier « ${folder.label} » retiré. Aucun fichier n’a été supprimé.`, 'info');
  } catch (err) {
    if (button.isConnected) {
      button.disabled = false;
      button.innerHTML = original;
    }
    showToast(err.message, 'error');
  }
}

async function handleToggleRecursive(checkbox) {
  const id = checkbox.dataset.id;
  const recursive = checkbox.checked;
  checkbox.disabled = true;
  try {
    const payload = await api(`/api/folders/${encodeURIComponent(id)}`, { method: 'PATCH', body: { recursive } });
    applyServerState(payload);
    normalizeNavigation();
    refreshAll();
    showToast(recursive ? 'Les sous-dossiers sont de nouveau inclus.' : 'Analyse limitée au dossier principal.', 'success');
  } catch (err) {
    checkbox.checked = !recursive;
    checkbox.disabled = false;
    showToast(err.message, 'error');
  }
}

function showProjectNameError(message) {
  const input = document.getElementById('project-name');
  const errorEl = document.getElementById('project-name-error');
  if (input) {
    input.classList.toggle('is-invalid', Boolean(message));
    input.setAttribute('aria-invalid', message ? 'true' : 'false');
  }
  if (errorEl) {
    errorEl.textContent = message;
    errorEl.hidden = !message;
  }
}

async function handleProjectForm(form) {
  const editingId = form.dataset.projectId || '';
  const assignId = form.dataset.assignFile || '';
  const nameInput = form.querySelector('#project-name');
  const name = nameInput.value.trim().replace(/\s+/g, ' ');
  const description = form.querySelector('#project-description').value.trim();
  const color = form.querySelector('#project-color').value;
  if (!name) {
    showProjectNameError('Donnez un nom à votre projet.');
    nameInput.focus();
    return;
  }
  showProjectNameError('');
  const before = new Set(state.projects.map((p) => p.id));
  setFormBusy(form, true);
  try {
    if (editingId) {
      const payload = await api(`/api/projects/${encodeURIComponent(editingId)}`, { method: 'PATCH', body: { name, description, color } });
      applyServerState(payload);
      closeModal();
      normalizeNavigation();
      refreshAll();
      showToast('Projet mis à jour.', 'success');
      return;
    }
    let payload = await api('/api/projects', { method: 'POST', body: { name, description, color } });
    applyServerState(payload);
    let created = state.projects.find((p) => !before.has(p.id));
    if (assignId && created) {
      payload = await api(`/api/projects/${encodeURIComponent(created.id)}/files`, { method: 'POST', body: { fileIds: [assignId] } });
      applyServerState(payload);
      created = state.projects.find((p) => p.id === created.id) || created;
    }
    closeModal();
    if (assignId && created) {
      normalizeNavigation();
      refreshAll();
      showToast(`Projet « ${created.name} » créé — modèle ajouté.`, 'success');
    } else if (created) {
      state.page = 'project';
      state.pageIndex = 0;
      state.currentProjectId = created.id;
      state.folderFilter = null;
      state.search = '';
      state.format = 'all';
      normalizeNavigation();
      refreshAll();
      viewEl.scrollTop = 0;
      showToast(`Projet « ${created.name} » créé. Ajoutez-lui vos premiers modèles.`, 'success');
    } else {
      normalizeNavigation();
      refreshAll();
    }
  } catch (err) {
    setFormBusy(form, false);
    showToast(err.message, 'error');
  }
}

async function addFilesToProject(projectId, fileIds, { notify = true } = {}) {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) {
    showToast('Projet introuvable.', 'error');
    return null;
  }
  try {
    const payload = await api(`/api/projects/${encodeURIComponent(projectId)}/files`, { method: 'POST', body: { fileIds } });
    const added = payload.added ?? 0;
    applyServerState(payload);
    normalizeNavigation();
    ensureValidSelection();
    renderSidebar();
    renderView();
    syncInspector();
    if (notify) {
      if (added > 0) showToast(`${formatNumber(added)} ${added > 1 ? 'modèles ajoutés' : 'modèle ajouté'} à « ${project.name} ».`, 'success');
      else showToast(`Ce modèle est déjà dans « ${project.name} ».`, 'info');
    }
    return added;
  } catch (err) {
    showToast(err.message, 'error');
    return null;
  }
}

async function removeFileFromProject(projectId, fileId, { notify = true } = {}) {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return false;
  try {
    const payload = await api(`/api/projects/${encodeURIComponent(projectId)}/files/${encodeURIComponent(fileId)}`, { method: 'DELETE' });
    applyServerState(payload);
    normalizeNavigation();
    ensureValidSelection();
    renderSidebar();
    renderView();
    syncInspector();
    if (notify) showToast(`Modèle retiré de « ${project.name} ».`, 'info');
    return true;
  } catch (err) {
    showToast(err.message, 'error');
    return false;
  }
}

async function toggleMembership(projectId, fileId) {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return;
  if (project.fileIds.includes(fileId)) {
    const removed = await removeFileFromProject(projectId, fileId, { notify: false });
    if (removed) showToast(`Modèle retiré de « ${project.name} ».`, 'info');
  } else {
    const added = await addFilesToProject(projectId, [fileId], { notify: false });
    if (added !== null) showToast(`Modèle ajouté à « ${project.name} ».`, 'success');
  }
}

async function handleDeleteProject(projectId, button) {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) return;
  const original = button.innerHTML;
  button.disabled = true;
  button.innerHTML = `<span class="spinner spinner-sm spinner-light"></span><span>Suppression…</span>`;
  try {
    const wasCurrent = state.page === 'project' && state.currentProjectId === projectId;
    const payload = await api(`/api/projects/${encodeURIComponent(projectId)}`, { method: 'DELETE' });
    applyServerState(payload);
    closeModal();
    if (wasCurrent) {
      state.page = 'projects';
      state.currentProjectId = null;
    }
    normalizeNavigation();
    ensureValidSelection();
    refreshAll();
    viewEl.scrollTop = 0;
    showToast(`Projet « ${project.name} » supprimé. Vos fichiers restent dans la bibliothèque.`, 'info');
  } catch (err) {
    if (button.isConnected) {
      button.disabled = false;
      button.innerHTML = original;
    }
    showToast(err.message, 'error');
  }
}

async function openIndexedFile(fileId, mode) {
  try {
    await api(`/api/files/${encodeURIComponent(fileId)}/open`, { method: 'POST', body: { mode } });
  } catch (err) {
    showToast(err.message, 'error');
  }
}

/* -------------------------- Ajout de fichiers --------------------- */

function visibleAddFileRows() {
  return [...modalRoot.querySelectorAll('.add-file-row')].filter((row) => !row.hidden);
}

function updateAddFilesSelectionUi() {
  if (!modalState || modalState.type !== 'add-files') return;
  const count = modalState.selected.size;
  const countEl = document.getElementById('add-files-count');
  if (countEl) countEl.textContent = count > 0 ? `${formatNumber(count)} sélectionné${count > 1 ? 's' : ''}` : 'Aucun modèle sélectionné';
  const submit = document.getElementById('add-files-submit');
  if (submit && !submit.classList.contains('is-busy')) submit.disabled = count === 0;
  const rows = [...modalRoot.querySelectorAll('.add-file-row')];
  for (const row of rows) {
    const checkbox = row.querySelector('.add-file-check');
    row.classList.toggle('is-selected', Boolean(checkbox?.checked));
  }
  const visible = visibleAddFileRows();
  const checkedVisible = visible.filter((row) => row.querySelector('.add-file-check')?.checked);
  const selectAll = document.getElementById('add-files-select-all');
  if (selectAll) {
    const allSelected = visible.length > 0 && checkedVisible.length === visible.length;
    const label = selectAll.querySelector('span');
    if (label) label.textContent = allSelected ? 'Tout désélectionner' : 'Tout sélectionner';
    selectAll.disabled = visible.length === 0;
  }
  const noResult = document.getElementById('add-files-no-result');
  const searchInput = document.getElementById('add-files-search');
  if (noResult) noResult.hidden = !(rows.length > 0 && visible.length === 0 && Boolean(searchInput?.value.trim()));
}

function filterAddFileRows(query) {
  const terms = T.searchTerms(query);
  for (const row of modalRoot.querySelectorAll('.add-file-row')) {
    const haystack = row.dataset.search || '';
    row.hidden = !terms.every((term) => haystack.includes(term));
  }
  updateAddFilesSelectionUi();
}

function toggleSelectAllAddFiles() {
  if (!modalState || modalState.type !== 'add-files') return;
  const visible = visibleAddFileRows();
  if (!visible.length) return;
  const allSelected = visible.every((row) => row.querySelector('.add-file-check')?.checked);
  for (const row of visible) {
    const checkbox = row.querySelector('.add-file-check');
    if (!checkbox) continue;
    checkbox.checked = !allSelected;
    if (checkbox.checked) modalState.selected.add(checkbox.value);
    else modalState.selected.delete(checkbox.value);
  }
  updateAddFilesSelectionUi();
}

async function handleAddFilesSubmit() {
  if (!modalState || modalState.type !== 'add-files') return;
  const selectedIds = [...modalState.selected];
  if (!selectedIds.length) return;
  const projectId = modalState.projectId;
  const project = state.projects.find((p) => p.id === projectId);
  const button = document.getElementById('add-files-submit');
  if (!button) return;
  const original = button.innerHTML;
  button.classList.add('is-busy');
  button.disabled = true;
  button.innerHTML = `<span class="spinner spinner-sm spinner-light"></span><span>Ajout…</span>`;
  try {
    const payload = await api(`/api/projects/${encodeURIComponent(projectId)}/files`, { method: 'POST', body: { fileIds: selectedIds } });
    const added = payload.added ?? 0;
    applyServerState(payload);
    closeModal();
    normalizeNavigation();
    ensureValidSelection();
    refreshAll();
    if (added > 0) showToast(`${formatNumber(added)} ${added > 1 ? 'modèles ajoutés' : 'modèle ajouté'} au projet « ${project?.name || ''} ».`, 'success');
    else showToast('Ces modèles sont déjà dans le projet.', 'info');
  } catch (err) {
    if (button.isConnected) {
      button.classList.remove('is-busy');
      button.disabled = false;
      button.innerHTML = original;
    }
    showToast(err.message, 'error');
  }
}

/* ------------------------------------------------------------------ */
/*  Navigation et sélection                                            */
/* ------------------------------------------------------------------ */

function blurSearchIfNeeded() {
  const input = document.getElementById('global-search');
  if (input && document.activeElement === input) input.blur();
}

function navigateTo(page) {
  if (state.expanded) setExpanded(false);
  state.page = page;
  state.pageIndex = 0;
  state.currentProjectId = null;
  state.folderFilter = null;
  state.search = '';
  state.format = 'all';
  refreshAll();
  viewEl.scrollTop = 0;
  blurSearchIfNeeded();
}

function openProject(projectId) {
  const project = state.projects.find((p) => p.id === projectId);
  if (!project) {
    showToast('Projet introuvable.', 'error');
    return;
  }
  if (state.expanded) setExpanded(false);
  state.page = 'project';
  state.pageIndex = 0;
  state.currentProjectId = projectId;
  state.folderFilter = null;
  state.search = '';
  state.format = 'all';
  refreshAll();
  viewEl.scrollTop = 0;
  blurSearchIfNeeded();
}

function openFolder(folderId) {
  const folder = state.folders.find((f) => f.id === folderId);
  if (!folder) return;
  if (state.expanded) setExpanded(false);
  const wasSameFilter = state.page === 'library' && state.folderFilter === folderId;
  state.page = 'library';
  state.pageIndex = 0;
  state.currentProjectId = null;
  state.folderFilter = wasSameFilter ? null : folderId;
  state.search = '';
  state.format = 'all';
  refreshAll();
  viewEl.scrollTop = 0;
  blurSearchIfNeeded();
}

function selectFileCard(fileId) {
  if (state.selectedFileId === fileId) return;
  selectFileModel(fileId);
  for (const card of viewEl.querySelectorAll('.file-card')) {
    const selected = card.dataset.id === fileId;
    card.classList.toggle('is-selected', selected);
    card.setAttribute('aria-pressed', String(selected));
  }
  syncInspector();
}

function changePage(targetIndex) {
  const all = T.visibleFiles(state);
  const pages = T.pageCount(all.length);
  const index = Math.min(Math.max(0, targetIndex), pages - 1);
  if (index === state.pageIndex) return;
  state.pageIndex = index;
  const firstOnPage = all[index * T.PAGE_SIZE];
  if (firstOnPage) selectFileModel(firstOnPage.id);
  ensureValidSelection();
  renderView();
  syncInspector();
  viewEl.scrollTop = 0;
}

function onSearchChanged() {
  state.pageIndex = 0;
  if (state.page === 'library' || state.page === 'project') {
    ensureValidSelection();
    renderView();
    syncInspector();
  } else {
    renderView();
  }
}

function resetFilters() {
  state.search = '';
  state.format = 'all';
  state.pageIndex = 0;
  const input = document.getElementById('global-search');
  if (input) input.value = '';
  if (state.page === 'library' || state.page === 'project') {
    ensureValidSelection();
    renderView();
    syncInspector();
  } else {
    renderView();
  }
}

/* ------------------------------------------------------------------ */
/*  Événements : clics                                                 */
/* ------------------------------------------------------------------ */

async function handleActionClick(event) {
  if (event.target.matches?.('[data-modal-backdrop]')) {
    closeModal();
    return;
  }
  const colorChoice = event.target.closest?.('[data-color-choice]');
  if (colorChoice) {
    const hidden = document.getElementById('project-color');
    if (hidden) hidden.value = colorChoice.dataset.colorChoice;
    for (const button of modalRoot.querySelectorAll('.color-swatch')) {
      const active = button === colorChoice;
      button.classList.toggle('is-active', active);
      button.setAttribute('aria-pressed', String(active));
    }
    return;
  }
  const actionEl = event.target.closest?.('[data-action]');
  if (!actionEl) return;
  const action = actionEl.dataset.action;
  switch (action) {
    case 'nav':
      navigateTo(actionEl.dataset.page);
      break;
    case 'open-project':
      openProject(actionEl.dataset.id);
      break;
    case 'back-projects':
      navigateTo('projects');
      break;
    case 'open-folder':
      openFolder(actionEl.dataset.id);
      break;
    case 'browse-folder':
      openFolder(actionEl.dataset.id);
      break;
    case 'clear-folder':
      state.folderFilter = null;
      state.format = 'all';
      state.pageIndex = 0;
      refreshAll();
      viewEl.scrollTop = 0;
      break;
    case 'select-file':
      selectFileCard(actionEl.dataset.id);
      break;
    case 'filter-format':
      state.format = actionEl.dataset.format || 'all';
      state.pageIndex = 0;
      ensureValidSelection();
      renderView();
      syncInspector();
      break;
    case 'page-prev':
      changePage((state.pageIndex || 0) - 1);
      break;
    case 'page-next':
      changePage((state.pageIndex || 0) + 1);
      break;
    case 'reset-filters':
      resetFilters();
      break;
    case 'refresh':
      await refreshLibrary();
      break;
    case 'add-folder':
      openFolderModal();
      break;
    case 'close-modal':
      closeModal();
      break;
    case 'pick-folder':
      openFolderBrowser();
      break;
    case 'browse-path':
      await loadBrowserDirectory(actionEl.dataset.path || '');
      break;
    case 'browser-retry':
      if (modalState?.type === 'folder-browser') await loadBrowserDirectory(modalState.lastTargetPath || '');
      break;
    case 'folder-browser-back':
      returnToFolderForm();
      break;
    case 'folder-browser-choose':
      chooseBrowserFolder();
      break;
    case 'remove-folder':
    case 'delete-project': {
      if (action === 'remove-folder') {
        const folder = state.folders.find((f) => f.id === actionEl.dataset.id);
        if (folder) openFolderConfirmModal(folder);
      } else {
        const project = state.projects.find((p) => p.id === actionEl.dataset.id);
        if (project) openProjectDeleteModal(project);
      }
      break;
    }
    case 'confirm-remove-folder':
      await handleRemoveFolder(actionEl.dataset.id, actionEl);
      break;
    case 'confirm-delete-project':
      await handleDeleteProject(actionEl.dataset.id, actionEl);
      break;
    case 'new-project':
      openProjectForm({ project: null, assignFileId: actionEl.dataset.assignFile || null });
      break;
    case 'edit-project': {
      const project = state.projects.find((p) => p.id === actionEl.dataset.id);
      if (project) openProjectForm({ project });
      break;
    }
    case 'add-files-to-project':
      openAddFilesModal(actionEl.dataset.id || state.currentProjectId);
      break;
    case 'add-files-select-all':
      toggleSelectAllAddFiles();
      break;
    case 'add-files-submit':
      await handleAddFilesSubmit();
      break;
    case 'toggle-membership':
      await toggleMembership(actionEl.dataset.project, actionEl.dataset.file);
      break;
    case 'remove-from-project':
      await removeFileFromProject(actionEl.dataset.project, actionEl.dataset.file);
      break;
    case 'open-file':
      await openIndexedFile(actionEl.dataset.id, 'open');
      break;
    case 'reveal-file':
      await openIndexedFile(actionEl.dataset.id, 'reveal');
      break;
    case 'set-material': {
      const key = actionEl.dataset.material;
      if (!MATERIALS[key]) break;
      state.viewerMaterial = key;
      if (state.selectedFileId) state.materialOverrides.set(state.selectedFileId, key);
      viewer?.setMaterial(key);
      syncMaterialDots();
      break;
    }
    case 'toggle-wireframe':
      state.wireframe = !state.wireframe;
      viewer?.setWireframe(state.wireframe);
      syncViewerButtons();
      break;
    case 'toggle-autorotate':
      state.autoRotate = !state.autoRotate;
      viewer?.setAutoRotate(state.autoRotate);
      syncViewerButtons();
      break;
    case 'reset-view':
      viewer?.resetView();
      break;
    case 'expand-viewer':
      setExpanded(true);
      break;
    case 'collapse-viewer':
      setExpanded(false);
      break;
    case 'retry-viewer': {
      const file = fileIndex.get(state.selectedFileId);
      if (file) loadViewerFor(file);
      break;
    }
    case 'load-demo':
      await loadDemo();
      break;
    default:
      break;
  }
}

app.addEventListener('click', (event) => {
  handleActionClick(event).catch((err) => {
    console.error('[Atelier 3D]', err);
    showToast('Une erreur inattendue est survenue.', 'error');
  });
});

/* ------------------------------------------------------------------ */
/*  Événements : formulaires, recherche, tri, modales                  */
/* ------------------------------------------------------------------ */

topbarEl.addEventListener('input', (event) => {
  if (event.target.id !== 'global-search') return;
  if (event.target.value === state.search) return;
  state.search = event.target.value;
  onSearchChanged();
});

topbarEl.addEventListener('search', (event) => {
  if (event.target.id !== 'global-search') return;
  if (event.target.value === state.search) return;
  state.search = event.target.value;
  onSearchChanged();
});

viewEl.addEventListener('change', (event) => {
  if (event.target.id === 'sort-select') {
    state.sort = event.target.value;
    state.pageIndex = 0;
    ensureValidSelection();
    renderView();
    syncInspector();
    return;
  }
  if (event.target.matches?.('[data-action="toggle-folder-recursive"]')) {
    handleToggleRecursive(event.target);
  }
});

modalRoot.addEventListener('input', (event) => {
  const target = event.target;
  if (target.id === 'project-name') {
    if (target.value.trim()) showProjectNameError('');
  } else if (target.id === 'add-files-search') {
    filterAddFileRows(target.value);
  } else if (target.id === 'folder-path') {
    target.classList.remove('is-invalid');
  }
});

modalRoot.addEventListener('change', (event) => {
  const target = event.target;
  if (target.classList?.contains('add-file-check') && modalState?.type === 'add-files') {
    if (target.checked) modalState.selected.add(target.value);
    else modalState.selected.delete(target.value);
    updateAddFilesSelectionUi();
  }
});

modalRoot.addEventListener('submit', (event) => {
  event.preventDefault();
  const form = event.target;
  if (form.dataset.form === 'folder') handleAddFolder(form);
  else if (form.dataset.form === 'project') handleProjectForm(form);
});

/* ------------------------------------------------------------------ */
/*  Événements : clavier, glisser-déposer                              */
/* ------------------------------------------------------------------ */

app.addEventListener('keydown', (event) => {
  if (event.key !== 'Enter' && event.key !== ' ') return;
  if (event.target.matches?.('input, textarea, select, button, a')) return;
  const card = event.target.closest?.('.file-card, .project-card');
  if (card) {
    event.preventDefault();
    card.click();
  }
});

function focusSearch() {
  const input = document.getElementById('global-search');
  if (input) {
    input.focus();
    input.select();
  }
}

document.addEventListener('keydown', (event) => {
  const key = event.key.toLowerCase();
  if ((event.ctrlKey || event.metaKey) && key === 'k') {
    event.preventDefault();
    if (!modalState) focusSearch();
    return;
  }
  if (event.key === 'Escape') {
    if (modalState) {
      if (modalState.type === 'folder-browser') returnToFolderForm();
      else closeModal();
      return;
    }
    if (state.expanded) {
      setExpanded(false);
      return;
    }
    const active = document.activeElement;
    if (active?.id === 'global-search' && active.value) {
      active.value = '';
      state.search = '';
      onSearchChanged();
    }
    return;
  }
  if (event.key === '/' && !event.ctrlKey && !event.metaKey && !event.altKey && !modalState) {
    const target = event.target;
    const editable = target instanceof HTMLElement && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);
    if (!editable) {
      event.preventDefault();
      focusSearch();
    }
  }
});

function clearDragState() {
  dragFileId = null;
  for (const el of document.querySelectorAll('.is-dragging, .is-dragover')) el.classList.remove('is-dragging', 'is-dragover');
}

app.addEventListener('dragstart', (event) => {
  const card = event.target.closest?.('.file-card');
  if (!card) return;
  dragFileId = card.dataset.id;
  card.classList.add('is-dragging');
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'copy';
    event.dataTransfer.setData('text/plain', dragFileId);
  }
});

app.addEventListener('dragend', clearDragState);

app.addEventListener('dragover', (event) => {
  if (!dragFileId) return;
  const target = event.target.closest?.('[data-drop-project]');
  if (!target) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
  for (const el of document.querySelectorAll('.is-dragover')) if (el !== target) el.classList.remove('is-dragover');
  target.classList.add('is-dragover');
});

app.addEventListener('dragleave', (event) => {
  const target = event.target.closest?.('[data-drop-project]');
  if (!target) return;
  if (!event.relatedTarget || !target.contains(event.relatedTarget)) target.classList.remove('is-dragover');
});

app.addEventListener('drop', (event) => {
  if (!dragFileId) return;
  const target = event.target.closest?.('[data-drop-project]');
  if (!target) return;
  event.preventDefault();
  const projectId = target.dataset.dropProject;
  const fileId = dragFileId;
  clearDragState();
  addFilesToProject(projectId, [fileId]);
});

/* ------------------------------------------------------------------ */
/*  Synchronisation périodique                                         */
/* ------------------------------------------------------------------ */

async function pollState() {
  if (document.hidden || modalState || state.busy || state.refreshing || !state.revision) return;
  // Les très grandes bibliothèques sont synchronisées moins souvent pour
  // laisser le navigateur et le disque respirer ; l’actualisation manuelle
  // reste immédiate.
  const minimumGap = state.files.length > 3000 ? 14000 : 4500;
  if (Date.now() - lastPollAt < minimumGap) return;
  lastPollAt = Date.now();
  try {
    const light = await api('/api/revision');
    if (modalState) return;
    if (light.revision && light.revision !== state.revision) {
      const data = await api('/api/state');
      if (modalState || data.revision === state.revision) return;
      applyServerState(data);
      normalizeNavigation();
      ensureValidSelection();
      renderSidebar();
      if (document.activeElement?.id !== 'global-search') renderTopbar();
      renderView();
      syncInspector();
    } else {
      state.scannedAt = light.scannedAt || state.scannedAt;
      const timeEl = document.getElementById('scan-time');
      if (timeEl) timeEl.textContent = `Analysé ${relativeTime(state.scannedAt)}`;
    }
  } catch {
    /* silencieux : la prochaine tentative recyclera l’état */
  }
}

/* ------------------------------------------------------------------ */
/*  Démarrage                                                          */
/* ------------------------------------------------------------------ */

async function boot() {
  renderSidebar();
  renderTopbar();
  syncViewerButtons();
  try {
    const data = await api('/api/state');
    applyServerState(data);
    normalizeNavigation();
    refreshAll();
    lastPollAt = Date.now();
    state.loading = false;
  } catch (err) {
    state.loading = false;
    viewEl.innerHTML = `
      <div class="empty-stage inline">
        <div class="empty-art small" aria-hidden="true"><span class="empty-core">${icon('alertCircle', 34)}</span></div>
        <div class="empty-copy">
          <h2>Impossible de joindre le serveur local</h2>
          <p>${escapeHtml(err.message)}</p>
          <div class="empty-actions"><button type="button" class="btn btn-primary" data-action="refresh">${icon('refresh', 16)}<span>Réessayer</span></button></div>
        </div>
      </div>`;
  }
}

window.addEventListener('beforeunload', () => {
  viewer?.setActive(false);
});

setInterval(pollState, 5000);
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) pollState();
});

boot();
