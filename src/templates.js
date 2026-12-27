/**
 * Gabarits HTML de l’interface Atelier 3D.
 * Fonctions pures : elles reçoivent l’état et un contexte de rendu.
 */
import {
  FORMATS,
  MATERIALS,
  PROJECT_COLORS,
  SUPPORTED_EXTENSIONS,
  APP_VERSION,
  THUMBNAIL_MAX_BYTES,
  VIEWER_MAX_BYTES,
} from '../shared/catalog.js';
import { icon, LOGO } from './icons.js';
import {
  escapeHtml,
  formatBytes,
  formatDimensions,
  formatNumber,
  formatTriangles,
  formatDateTime,
  relativeTime,
  plural,
  normalizeText,
} from './utils.js';

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

export function defaultMaterialFor(file) {
  return FORMATS[file.ext]?.material || 'argile';
}

export function materialForFile(file, key) {
  return MATERIALS[key] || MATERIALS[defaultMaterialFor(file)] || MATERIALS.argile;
}

export function formatInfo(file) {
  return FORMATS[file.ext] || { label: file.format || String(file.ext || '').toUpperCase(), longLabel: '', material: 'argile' };
}

export function stageStyle(file) {
  const material = materialForFile(file);
  return `--stage-a:${material.stageA};--stage-b:${material.stageB};--accent:${material.accent};--dot:${material.color}`;
}

export function hexToRgba(hex, alpha = 1) {
  const clean = String(hex).replace('#', '');
  const value = clean.length === 3 ? clean.split('').map((c) => c + c).join('') : clean;
  const int = Number.parseInt(value, 16);
  if (!Number.isFinite(int)) return `rgba(232,117,73,${alpha})`;
  const r = (int >> 16) & 255, g = (int >> 8) & 255, b = int & 255;
  return `rgba(${r},${g},${b},${alpha})`;
}

export function projectColor(project) {
  return PROJECT_COLORS[project.color] || PROJECT_COLORS.argile;
}

export function thumbContent(file, ctx = {}) {
  if (file.hasThumb || ctx.thumbReady?.has(file.id)) {
    return `<img class="thumb-img" src="/api/files/${encodeURIComponent(file.id)}/thumb?v=${file.mtime}" alt="" draggable="false" decoding="async">`;
  }
  if (ctx.thumbErrors?.has(file.id)) {
    return `<div class="thumb-fallback">${icon('cube', 34)}<span>Aperçu indisponible</span></div>`;
  }
  if (file.size > VIEWER_MAX_BYTES) {
    return `<div class="thumb-fallback thumb-large">${icon('cube', 32)}<span>Fichier très volumineux</span><small>${formatBytes(file.size)} · aperçu 3D désactivé</small></div>`;
  }
  if (file.size > THUMBNAIL_MAX_BYTES) {
    return `<div class="thumb-fallback thumb-large">${icon('cube', 32)}<span>Fichier volumineux</span><small>${formatBytes(file.size)} · aperçu à la sélection</small></div>`;
  }
  return `<div class="thumb-loading" aria-hidden="true"><span class="thumb-loading-icon">${icon('cube', 24)}</span><span class="thumb-loading-bar"></span></div>`;
}

/* ------------------------------------------------------------------ */
/*  Filtres, tri et recherche                                          */
/* ------------------------------------------------------------------ */

export function searchTerms(query) {
  return normalizeText(query).split(/\s+/).filter(Boolean);
}

function fileHaystack(file) {
  const info = formatInfo(file);
  return normalizeText(`${file.name} ${file.location} ${file.folderLabel || ''} ${file.format} ${info.longLabel || ''} ${file.ext}`);
}

export function filesInScope(state) {
  if (state.page === 'project') {
    const project = state.projects.find((p) => p.id === state.currentProjectId);
    if (!project) return [];
    const byId = new Map(state.files.map((f) => [f.id, f]));
    return project.fileIds.map((id) => byId.get(id)).filter(Boolean);
  }
  let files = state.files;
  if (state.folderFilter) files = files.filter((f) => f.folderId === state.folderFilter);
  return files;
}

function sortFiles(files, sort) {
  const list = [...files];
  if (sort === 'name') {
    return list.sort((a, b) => a.name.localeCompare(b.name, 'fr', { sensitivity: 'base', numeric: true }));
  }
  if (sort === 'size') {
    return list.sort((a, b) => b.size - a.size || a.name.localeCompare(b.name, 'fr'));
  }
  return list.sort((a, b) => b.modifiedAt.localeCompare(a.modifiedAt) || a.name.localeCompare(b.name, 'fr'));
}

export function visibleFiles(state) {
  let files = filesInScope(state);
  const terms = searchTerms(state.search);
  if (terms.length) files = files.filter((file) => { const haystack = fileHaystack(file); return terms.every((term) => haystack.includes(term)); });
  if (state.format && state.format !== 'all') files = files.filter((f) => f.ext === state.format);
  return sortFiles(files, state.sort);
}

export const PAGE_SIZE = 48;

export function pageCount(total) {
  return Math.max(1, Math.ceil(total / PAGE_SIZE));
}

export function pageInfo(state, total) {
  const pages = pageCount(total);
  const index = Math.min(Math.max(0, state.pageIndex || 0), pages - 1);
  return {
    total,
    pages,
    index,
    start: total === 0 ? 0 : index * PAGE_SIZE + 1,
    end: Math.min(total, (index + 1) * PAGE_SIZE),
  };
}

/**
 * Ne renvoie que les modèles de la page courante : la grille reste fluide
 * même avec plusieurs dizaines de milliers de fichiers indexés.
 */
export function pagedFiles(state, files = visibleFiles(state)) {
  const info = pageInfo(state, files.length);
  return files.slice(info.index * PAGE_SIZE, (info.index + 1) * PAGE_SIZE);
}

export function formatCounts(state) {
  let files = filesInScope(state);
  const terms = searchTerms(state.search);
  if (terms.length) files = files.filter((file) => { const haystack = fileHaystack(file); return terms.every((term) => haystack.includes(term)); });
  const counts = { all: files.length };
  for (const ext of SUPPORTED_EXTENSIONS) counts[ext] = 0;
  for (const file of files) if (Object.hasOwn(FORMATS, file.ext)) counts[file.ext]++;
  return counts;
}

export function filteredProjects(state) {
  const terms = searchTerms(state.search);
  const list = state.projects.filter((project) => {
    if (!terms.length) return true;
    const byId = new Map(state.files.map((f) => [f.id, f]));
    const haystack = normalizeText(`${project.name} ${project.description} ${project.fileIds.map((id) => byId.get(id)?.name || '').join(' ')}`);
    return terms.every((term) => haystack.includes(term));
  });
  return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
}

export function filteredFolders(state) {
  const terms = searchTerms(state.search);
  if (!terms.length) return state.folders;
  return state.folders.filter((folder) => {
    const haystack = normalizeText(`${folder.label} ${folder.path} ${folder.resolvedPath || ''}`);
    return terms.every((term) => haystack.includes(term));
  });
}

/* ------------------------------------------------------------------ */
/*  Barre latérale                                                     */
/* ------------------------------------------------------------------ */

export function renderSidebar(state) {
  const page = state.page;
  const activeProject = page === 'project' ? state.currentProjectId : null;
  const activeFolder = page === 'library' ? state.folderFilter : null;
  const projects = [...state.projects].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  const libraryActive = page === 'library';
  const projectsActive = page === 'projects' || page === 'project';
  const foldersActive = page === 'folders';

  const navItem = (key, label, iconName, count, active) => `
    <button type="button" class="nav-item${active ? ' is-active' : ''}" data-action="nav" data-page="${key}" title="${label}"${active ? ' aria-current="page"' : ''}>
      <span class="nav-icon">${icon(iconName, 18)}</span>
      <span class="nav-label">${label}</span>
      <span class="nav-count">${formatNumber(count)}</span>
    </button>`;

  const folderItems = state.folders.length
    ? state.folders.map((folder) => `
      <button type="button" class="side-folder${activeFolder === folder.id ? ' is-active' : ''}${folder.exists === false ? ' is-missing' : ''}" data-action="open-folder" data-id="${folder.id}" title="${escapeHtml(folder.error || folder.resolvedPath || folder.label)}">
        <span class="side-folder-icon">${icon(folder.exists === false ? 'alertCircle' : 'folder', 16)}</span>
        <span class="side-folder-name">${escapeHtml(folder.label)}</span>
        <span class="side-folder-count">${formatNumber(folder.count)}</span>
      </button>`).join('')
    : `<div class="side-empty">Aucun dossier surveillé.</div>`;

  const projectItems = projects.length
    ? projects.map((project) => {
      const color = projectColor(project);
      return `
      <button type="button" class="side-project${activeProject === project.id ? ' is-active' : ''}" data-action="open-project" data-id="${project.id}" data-drop-project="${project.id}" title="Ouvrir le projet « ${escapeHtml(project.name)} » — déposez ici un modèle pour l’y ajouter">
        <span class="side-project-dot" style="--pdot:${color.value}"></span>
        <span class="side-project-name">${escapeHtml(project.name)}</span>
        <span class="side-project-count">${formatNumber(project.fileIds.length)}</span>
      </button>`;
    }).join('')
    : `<div class="side-empty">Créez un projet pour regrouper vos modèles.</div>`;

  return `
    <div class="brand">
      <span class="brand-mark" aria-hidden="true">${LOGO}</span>
      <span class="brand-text">
        <span class="brand-name">atelier<span class="brand-badge">3D</span></span>
        <span class="brand-tagline">Bibliothèque d’impression</span>
      </span>
    </div>
    <div class="side-scroll">
      <nav class="nav" aria-label="Navigation principale">
        <div class="side-label">Espace de travail</div>
        ${navItem('library', 'Bibliothèque', 'library', state.files.length, libraryActive)}
        ${navItem('projects', 'Projets', 'layers', state.projects.length, projectsActive)}
        ${navItem('folders', 'Dossiers', 'folder', state.folders.length, foldersActive)}
      </nav>
      <div class="side-divider"></div>
      <section class="side-section">
        <div class="side-section-head">
          <span class="side-label">Accès rapide</span>
          <button type="button" class="side-add-btn" data-action="add-folder" title="Ajouter un dossier" aria-label="Ajouter un dossier">${icon('plus', 15)}</button>
        </div>
        <div class="side-list">${folderItems}</div>
      </section>
      <section class="side-section">
        <div class="side-section-head">
          <span class="side-label">Projets</span>
          <button type="button" class="side-add-btn" data-action="new-project" title="Nouveau projet" aria-label="Nouveau projet">${icon('plus', 15)}</button>
        </div>
        <div class="side-list">${projectItems}</div>
      </section>
    </div>
    <div class="sidebar-bottom">
      <div class="watch-card">
        <div class="watch-head">
          <span class="watch-dot" aria-hidden="true"></span>
          <span class="watch-title">Surveillance active</span>
          <button type="button" class="watch-refresh${state.refreshing ? ' is-spinning' : ''}" data-action="refresh" title="Actualiser la bibliothèque" aria-label="Actualiser la bibliothèque">${icon('refresh', 15)}</button>
        </div>
        <div class="watch-stats">${plural(state.files.length, 'modèle')} · ${plural(state.folders.length, 'dossier')}</div>
        <div class="watch-time" id="scan-time">Analysé ${relativeTime(state.scannedAt)}</div>
      </div>
      <div class="sidebar-foot"><span>Atelier 3D</span><span>v${APP_VERSION}</span></div>
    </div>`;
}

/* ------------------------------------------------------------------ */
/*  Barre supérieure                                                   */
/* ------------------------------------------------------------------ */

export function renderTopbar(state) {
  let crumbs = '';
  if (state.page === 'library') {
    const folder = state.folderFilter ? state.folders.find((f) => f.id === state.folderFilter) : null;
    crumbs = `<span class="crumb-root">Atelier 3D</span>${icon('chevronRight', 12)}<span class="crumb-current">Bibliothèque</span>${folder ? `${icon('chevronRight', 12)}<span class="crumb-leaf">${escapeHtml(folder.label)}</span>` : ''}`;
  } else if (state.page === 'projects') {
    crumbs = `<span class="crumb-root">Atelier 3D</span>${icon('chevronRight', 12)}<span class="crumb-current">Projets</span>`;
  } else if (state.page === 'project') {
    const project = state.projects.find((p) => p.id === state.currentProjectId);
    crumbs = `<button type="button" class="crumb-link" data-action="back-projects">Projets</button>${icon('chevronRight', 12)}<span class="crumb-current">${escapeHtml(project?.name || 'Projet')}</span>`;
  } else {
    crumbs = `<span class="crumb-root">Atelier 3D</span>${icon('chevronRight', 12)}<span class="crumb-current">Dossiers</span>`;
  }
  const placeholder = state.page === 'project' ? 'Rechercher dans ce projet…'
    : state.page === 'projects' ? 'Rechercher un projet…'
      : state.page === 'folders' ? 'Rechercher un dossier…' : 'Rechercher un modèle…';
  return `
    <div class="topbar-left">${crumbs}</div>
    <div class="topbar-right">
      <label class="searchbox">
        <span class="search-icon">${icon('search', 17)}</span>
        <input id="global-search" type="search" placeholder="${placeholder}" value="${escapeHtml(state.search)}" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="${placeholder}">
        <kbd class="search-kbd">Ctrl K</kbd>
      </label>
      <button type="button" class="topbar-icon-btn${state.refreshing ? ' is-spinning' : ''}" data-action="refresh" title="Actualiser la bibliothèque" aria-label="Actualiser la bibliothèque">${icon('refresh', 18)}</button>
    </div>`;
}

/* ------------------------------------------------------------------ */
/*  Éléments partagés                                                  */
/* ------------------------------------------------------------------ */

function pageHead({ eyebrow, title, count, subtitle, actions }) {
  return `
    <header class="page-head">
      <div class="page-head-copy">
        <div class="eyebrow">${eyebrow}</div>
        <div class="title-row"><h1 class="page-title">${title}</h1>${count !== undefined ? `<span class="title-count">${formatNumber(count)}</span>` : ''}</div>
        <p class="page-subtitle">${subtitle}</p>
      </div>
      <div class="page-actions">${actions}</div>
    </header>`;
}

function formatBadgeList() {
  return SUPPORTED_EXTENSIONS.filter((ext) => ext !== 'gltf').map((ext) => {
    const info = FORMATS[ext];
    const material = MATERIALS[info.material];
    return `<span class="format-badge format-badge-static" style="--accent:${material.accent};--stage-a:${material.stageA};--stage-b:${material.stageB}">${info.label}</span>`;
  }).join('') + `<span class="format-plus">+ GLTF</span>`;
}

function renderToolbar(state, counts) {
  const formats = SUPPORTED_EXTENSIONS
    .filter((ext) => counts[ext] > 0 || state.format === ext)
    .map((ext) => {
      const info = FORMATS[ext];
      const material = MATERIALS[info.material];
      const active = state.format === ext;
      return `<button type="button" class="format-chip${active ? ' is-active' : ''}" data-action="filter-format" data-format="${ext}" aria-pressed="${active}">
        <span class="chip-dot" style="--dot:${material.color}"></span>
        <span class="chip-label">${info.label}</span>
        <span class="chip-count">${counts[ext]}</span>
      </button>`;
    }).join('');
  const allActive = !state.format || state.format === 'all';
  const sortOptions = [
    ['recent', 'Plus récents'],
    ['name', 'Nom (A à Z)'],
    ['size', 'Taille (décroissante)'],
  ].map(([value, label]) => `<option value="${value}"${state.sort === value ? ' selected' : ''}>${label}</option>`).join('');
  return `
    <div class="toolbar">
      <div class="format-chips" role="group" aria-label="Filtrer par format">
        <button type="button" class="format-chip format-chip-all${allActive ? ' is-active' : ''}" data-action="filter-format" data-format="all" aria-pressed="${allActive}">
          <span class="chip-label">Tous</span><span class="chip-count">${counts.all}</span>
        </button>
        ${formats}
      </div>
      <label class="sort-control">
        <span class="sort-label">Trier</span>
        <span class="select-wrap">
          <select id="sort-select" aria-label="Trier les modèles">${sortOptions}</select>
          ${icon('chevronDown', 14)}
        </span>
      </label>
    </div>`;
}

function projectsInlineFor(file, state) {
  const projects = state.projects.filter((p) => p.fileIds.includes(file.id));
  if (!projects.length) return '';
  const title = `Dans : ${projects.map((p) => p.name).join(', ')}`;
  const dots = projects.slice(0, 3).map((p) => `<span style="--pdot:${projectColor(p).value}"></span>`).join('');
  return `<span class="card-projects-inline" title="${escapeHtml(title)}" aria-label="${escapeHtml(title)}">${dots}</span>`;
}

export function renderFileCard(file, state, ctx) {
  const selected = state.selectedFileId === file.id;
  const info = formatInfo(file);
  return `
    <article class="file-card${selected ? ' is-selected' : ''}" data-action="select-file" data-id="${file.id}" tabindex="0" role="button" aria-pressed="${selected}" aria-label="${escapeHtml(file.name)}, ${info.label}, ${formatBytes(file.size)}" draggable="true" style="${stageStyle(file)}">
      <div class="card-thumb">
        <div class="thumb-slot" data-thumb-slot="${file.id}">${thumbContent(file, ctx)}</div>
        <span class="format-badge">${info.label}</span>
        <span class="card-selected-mark" aria-hidden="true">${icon('check', 13)}</span>
        ${state.page === 'project' && state.currentProjectId ? `<button type="button" class="card-remove-btn" data-action="remove-from-project" data-project="${state.currentProjectId}" data-file="${file.id}" title="Retirer du projet" aria-label="Retirer ${escapeHtml(file.name)} du projet">${icon('x', 14)}</button>` : ''}
      </div>
      <div class="card-info">
        <h3 class="card-name" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</h3>
        <div class="card-sub" title="${escapeHtml(file.path)}">${escapeHtml(file.location)}</div>
        <div class="card-foot">
          <span class="card-size">${formatBytes(file.size)}</span>
          <span class="card-sep">·</span>
          <span>${relativeTime(file.modifiedAt)}</span>
          ${projectsInlineFor(file, state)}
        </div>
      </div>
    </article>`;
}

function emptyOnboarding(state) {
  return `
    <div class="empty-stage onboarding">
      <div class="empty-art" aria-hidden="true">
        <span class="empty-orbit orbit-one"></span>
        <span class="empty-orbit orbit-two"></span>
        <span class="empty-core">${icon('cube', 46)}</span>
        <span class="empty-tag tag-one">STL</span>
        <span class="empty-tag tag-two">3MF</span>
        <span class="empty-tag tag-three">OBJ</span>
      </div>
      <div class="empty-copy">
        <div class="eyebrow">Premier pas</div>
        <h2>Votre bibliothèque commence ici.</h2>
        <p>Indiquez simplement les dossiers où sont rangés vos fichiers d’impression 3D. Atelier 3D les analyse, crée les aperçus et vous laisse les regrouper en projets — sans jamais déplacer vos fichiers.</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-primary btn-lg" data-action="add-folder">${icon('folderPlus', 18)}<span>Ajouter mon premier dossier</span></button>
          ${state.demoAvailable ? `<button type="button" class="btn btn-secondary btn-lg" data-action="load-demo">${icon('sparkles', 17)}<span>Charger les modèles de démonstration</span></button>` : ''}
        </div>
        <div class="formats-inline"><span class="formats-inline-label">Formats reconnus</span><div class="formats-inline-list">${formatBadgeList()}</div></div>
      </div>
    </div>`;
}

function emptyScope(state, folder) {
  return `
    <div class="empty-stage compact">
      <div class="empty-art small" aria-hidden="true"><span class="empty-core">${icon('folderOpen', 38)}</span></div>
      <div class="empty-copy">
        <h2>Aucun modèle 3D dans ${folder ? `« ${escapeHtml(folder.label)} »` : 'vos dossiers'}</h2>
        <p>${folder ? 'Ce dossier ne contient pas encore de fichier pris en charge. Ajoutez des modèles puis actualisez, ou vérifiez que l’option « Sous-dossiers » est activée.' : 'Vos dossiers surveillés ne contiennent pas encore de fichier STL, OBJ, 3MF, PLY, GLB ou GLTF. Ajoutez un dossier ou actualisez la bibliothèque.'}</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-primary" data-action="add-folder">${icon('folderPlus', 17)}<span>Ajouter un dossier</span></button>
          <button type="button" class="btn btn-secondary" data-action="refresh">${icon('refresh', 16)}<span>Actualiser</span></button>
          ${folder ? `<button type="button" class="btn btn-ghost" data-action="clear-folder">${icon('arrowLeft', 15)}<span>Toute la bibliothèque</span></button>` : `<button type="button" class="btn btn-ghost" data-action="nav" data-page="folders">${icon('folder', 16)}<span>Gérer les dossiers</span></button>`}
        </div>
        <div class="formats-inline"><span class="formats-inline-label">Formats recherchés</span><div class="formats-inline-list">${formatBadgeList()}</div></div>
      </div>
    </div>`;
}

function emptyFiltered() {
  return `
    <div class="empty-stage inline">
      <div class="empty-art small" aria-hidden="true"><span class="empty-core">${icon('search', 32)}</span></div>
      <div class="empty-copy">
        <h2>Aucun modèle ne correspond</h2>
        <p>Essayez un autre mot-clé ou élargissez vos filtres pour retrouver vos modèles.</p>
        <div class="empty-actions">
          <button type="button" class="btn btn-primary" data-action="reset-filters">${icon('refresh', 16)}<span>Réinitialiser la recherche et les filtres</span></button>
        </div>
      </div>
    </div>`;
}

/* ------------------------------------------------------------------ */
/*  Page Bibliothèque                                                  */
/* ------------------------------------------------------------------ */

function renderPager(state, total, { compact = false } = {}) {
  const info = pageInfo(state, total);
  if (info.pages <= 1) return '';
  return `
    <div class="pager${compact ? ' pager-compact' : ''}" role="navigation" aria-label="Pagination des modèles">
      <button type="button" class="pager-btn" data-action="page-prev"${info.index <= 0 ? ' disabled' : ''} aria-label="Page précédente">${icon('arrowLeft', 15)}<span>Précédent</span></button>
      <span class="pager-status"><strong>Page ${formatNumber(info.index + 1)}</strong><span>sur ${formatNumber(info.pages)}</span></span>
      <button type="button" class="pager-btn" data-action="page-next"${info.index >= info.pages - 1 ? ' disabled' : ''} aria-label="Page suivante"><span>Suivant</span>${icon('arrowRight', 15)}</button>
    </div>`;
}

function renderResultsBar(state, total) {
  if (total <= PAGE_SIZE) return '';
  const info = pageInfo(state, total);
  return `
    <div class="results-bar">
      <span class="results-range"><strong>${formatNumber(info.start)}–${formatNumber(info.end)}</strong> sur ${formatNumber(total)} modèles</span>
      <span class="results-hint">Affinez avec la recherche ou les filtres pour cibler un modèle</span>
      ${renderPager(state, total, { compact: true })}
    </div>`;
}

export function renderLibraryPage(state, ctx) {
  const folder = state.folderFilter ? state.folders.find((f) => f.id === state.folderFilter) : null;
  const scopeFiles = filesInScope(state);
  const visible = ctx.files;
  const totalVisible = ctx.totalVisible ?? visible.length;
  const counts = ctx.counts;
  let subtitle;
  if (state.folders.length === 0) {
    subtitle = 'Votre bibliothèque est prête à accueillir ses premiers modèles.';
  } else if (folder) {
    const count = state.files.filter((f) => f.folderId === folder.id).length;
    subtitle = `${plural(count, 'modèle')} dans le dossier « ${escapeHtml(folder.label)} »`;
  } else {
    subtitle = `${plural(state.files.length, 'modèle')} · ${plural(state.folders.length, 'dossier surveillé', 'dossiers surveillés')} · analyse automatique`;
  }
  const actions = `
    ${folder ? `<button type="button" class="btn btn-secondary" data-action="clear-folder">${icon('arrowLeft', 15)}<span>Tous les dossiers</span></button>` : ''}
    <button type="button" class="btn btn-primary" data-action="add-folder">${icon('plus', 16)}<span>Ajouter un dossier</span></button>`;
  const head = pageHead({
    eyebrow: 'Catalogue local',
    title: 'Bibliothèque',
    count: state.files.length,
    subtitle,
    actions,
  });
  let body;
  if (state.folders.length === 0) {
    body = emptyOnboarding(state);
  } else if (scopeFiles.length === 0) {
    body = emptyScope(state, folder);
  } else {
    const toolbar = renderToolbar(state, counts);
    body = toolbar + (totalVisible === 0
      ? emptyFiltered()
      : `${renderResultsBar(state, totalVisible)}<div class="file-grid">${visible.map((file) => renderFileCard(file, state, ctx)).join('')}</div>${renderPager(state, totalVisible)}`);
  }
  return head + body;
}

/* ------------------------------------------------------------------ */
/*  Pages Projets                                                      */
/* ------------------------------------------------------------------ */

function renderProjectCard(project, state, ctx) {
  const color = projectColor(project);
  const files = project.fileIds.map((id) => ctx.fileById.get(id)).filter(Boolean);
  const coverFiles = files.slice(0, 3);
  const totalSize = files.reduce((sum, f) => sum + f.size, 0);
  const stack = coverFiles.length
    ? `<div class="cover-stack count-${coverFiles.length}">${coverFiles.map((file, index) => `
        <div class="cover-tile tile-${index}" data-thumb-slot="${file.id}" style="${stageStyle(file)}">${thumbContent(file, ctx)}</div>`).join('')}</div>`
    : `<div class="project-cover-empty">${icon('layers', 34)}<span>Projet vide</span></div>`;
  return `
    <article class="project-card${project.id === state.currentProjectId && state.page === 'project' ? ' is-current' : ''}" data-action="open-project" data-id="${project.id}" data-drop-project="${project.id}" tabindex="0" role="button" aria-label="Ouvrir le projet ${escapeHtml(project.name)}" style="--project-color:${color.value};--project-soft:${hexToRgba(color.value, 0.13)};--project-softer:${hexToRgba(color.value, 0.06)}">
      <div class="project-cover">
        ${stack}
        <span class="project-color-pill"><span style="--pdot:${color.value}"></span>${escapeHtml(color.label)}</span>
        <div class="project-card-actions">
          <button type="button" class="project-action-btn" data-action="edit-project" data-id="${project.id}" title="Modifier le projet" aria-label="Modifier le projet ${escapeHtml(project.name)}">${icon('edit', 15)}</button>
          <button type="button" class="project-action-btn danger" data-action="delete-project" data-id="${project.id}" title="Supprimer le projet" aria-label="Supprimer le projet ${escapeHtml(project.name)}">${icon('trash', 15)}</button>
        </div>
      </div>
      <div class="project-body">
        <div class="project-title-row">
          <h2 class="project-name">${escapeHtml(project.name)}</h2>
          <span class="project-open-arrow" aria-hidden="true">${icon('arrowUpRight', 19)}</span>
        </div>
        <p class="project-desc">${escapeHtml(project.description || 'Aucune description — un regroupement libre de modèles à retrouver rapidement.')}</p>
        <div class="project-foot">
          <span class="project-count">${icon('cube', 14)} ${plural(files.length, 'modèle')}</span>
          <span class="project-sep">·</span>
          <span>${formatBytes(totalSize)}</span>
          <span class="project-updated">${icon('clock', 13)} Mis à jour ${relativeTime(project.updatedAt)}</span>
        </div>
      </div>
    </article>`;
}

function renderNewProjectCard() {
  return `
    <article class="project-card project-card-new" data-action="new-project" tabindex="0" role="button" aria-label="Créer un nouveau projet">
      <div class="project-new-plus" aria-hidden="true">${icon('plus', 26)}</div>
      <div class="project-new-copy">
        <div class="project-title-row"><h2 class="project-name">Créer un projet</h2><span class="project-open-arrow">${icon('arrowUpRight', 19)}</span></div>
        <p class="project-desc">Regroupez quelques modèles autour d’une idée, d’un client ou d’une prochaine impression. Vous pourrez aussi glisser-déposer un modèle sur un projet.</p>
        <span class="project-new-link">Nouveau projet ${icon('arrowRight', 15)}</span>
      </div>
    </article>`;
}

export function renderProjectsPage(state, ctx) {
  const all = state.projects;
  const filtered = filteredProjects(state);
  const head = pageHead({
    eyebrow: 'Collections',
    title: 'Projets',
    count: all.length,
    subtitle: `${plural(all.length, 'projet')} pour rassembler vos modèles par envie, par client ou par impression.`,
    actions: `<button type="button" class="btn btn-primary" data-action="new-project">${icon('plus', 16)}<span>Nouveau projet</span></button>`,
  });
  let body;
  if (all.length === 0) {
    body = `
      <div class="empty-stage compact">
        <div class="empty-art small" aria-hidden="true"><span class="empty-core">${icon('layers', 38)}</span></div>
        <div class="empty-copy">
          <h2>Donnez vie à vos regroupements.</h2>
          <p>Créez un projet pour rassembler les modèles d’une même idée ou d’une même impression. Vous pourrez y ajouter des fichiers depuis la bibliothèque ou par glisser-déposer.</p>
          <div class="empty-actions"><button type="button" class="btn btn-primary btn-lg" data-action="new-project">${icon('plus', 18)}<span>Créer mon premier projet</span></button></div>
        </div>
      </div>`;
  } else if (filtered.length === 0) {
    body = `
      <div class="empty-stage inline">
        <div class="empty-art small" aria-hidden="true"><span class="empty-core">${icon('search', 32)}</span></div>
        <div class="empty-copy">
          <h2>Aucun projet ne correspond</h2>
          <p>Essayez un autre mot-clé pour retrouver vos collections.</p>
          <div class="empty-actions"><button type="button" class="btn btn-primary" data-action="reset-filters">${icon('refresh', 16)}<span>Effacer la recherche</span></button></div>
        </div>
      </div>`;
  } else {
    const cards = filtered.map((project) => renderProjectCard(project, state, ctx)).join('');
    const newCard = state.search.trim() ? '' : renderNewProjectCard();
    body = `<div class="project-grid">${cards}${newCard}</div>`;
  }
  return head + body;
}

export function renderProjectPage(state, ctx) {
  const project = state.projects.find((p) => p.id === state.currentProjectId);
  if (!project) return '';
  const color = projectColor(project);
  const allFiles = filesInScope(state);
  const visible = ctx.files;
  const totalVisible = ctx.totalVisible ?? visible.length;
  const totalSize = allFiles.reduce((sum, f) => sum + f.size, 0);
  const formatSet = new Set(allFiles.map((f) => formatInfo(f).label));
  const head = `
    <header class="page-head project-detail-head">
      <div class="page-head-copy">
        <button type="button" class="back-link" data-action="back-projects">${icon('arrowLeft', 14)}<span>Tous les projets</span></button>
        <div class="title-row"><span class="project-title-dot" style="--pdot:${color.value}"></span><h1 class="page-title">${escapeHtml(project.name)}</h1><span class="project-color-name">${escapeHtml(color.label)}</span></div>
        <p class="page-subtitle project-detail-desc">${escapeHtml(project.description || 'Aucune description pour ce projet.')}</p>
        <div class="project-meta-row">
          <span class="meta-pill">${icon('cube', 14)} ${plural(allFiles.length, 'modèle')}</span>
          ${allFiles.length ? `<span class="meta-pill">${formatNumber(formatSet.size)} format${formatSet.size > 1 ? 's' : ''}</span><span class="meta-pill">${formatBytes(totalSize)}</span>` : ''}
          <span class="meta-muted">${icon('clock', 13)} Mis à jour ${relativeTime(project.updatedAt)}</span>
        </div>
      </div>
      <div class="page-actions">
        <button type="button" class="btn btn-secondary" data-action="edit-project" data-id="${project.id}">${icon('edit', 16)}<span>Modifier</span></button>
        <button type="button" class="btn btn-ghost btn-icon" data-action="delete-project" data-id="${project.id}" title="Supprimer le projet" aria-label="Supprimer le projet">${icon('trash', 17)}</button>
        <button type="button" class="btn btn-primary" data-action="add-files-to-project" data-id="${project.id}">${icon('plus', 16)}<span>Ajouter des fichiers</span></button>
      </div>
    </header>`;
  let body;
  if (allFiles.length === 0) {
    body = `
      <div class="empty-stage compact project-empty">
        <div class="empty-art small" aria-hidden="true"><span class="empty-core">${icon('folderPlus', 38)}</span></div>
        <div class="empty-copy">
          <h2>Ce projet n’a pas encore de modèles.</h2>
          <p>Ajoutez directement des fichiers de votre bibliothèque à « ${escapeHtml(project.name)} », ou glissez-déposez une fiche de modèle sur le projet dans la barre latérale.</p>
          <div class="empty-actions">
            <button type="button" class="btn btn-primary btn-lg" data-action="add-files-to-project" data-id="${project.id}">${icon('plus', 18)}<span>Ajouter des fichiers</span></button>
            <button type="button" class="btn btn-secondary btn-lg" data-action="nav" data-page="library">${icon('library', 17)}<span>Parcourir la bibliothèque</span></button>
          </div>
        </div>
      </div>`;
  } else {
    const toolbar = renderToolbar(state, ctx.counts);
    body = toolbar + (totalVisible === 0
      ? emptyFiltered()
      : `${renderResultsBar(state, totalVisible)}<div class="file-grid">${visible.map((file) => renderFileCard(file, state, ctx)).join('')}</div>${renderPager(state, totalVisible)}`);
  }
  return head + body;
}

/* ------------------------------------------------------------------ */
/*  Page Dossiers                                                      */
/* ------------------------------------------------------------------ */

export function renderFoldersPage(state, ctx) {
  const folders = filteredFolders(state);
  const head = pageHead({
    eyebrow: 'Sources locales',
    title: 'Dossiers surveillés',
    count: state.folders.length,
    subtitle: 'Atelier 3D lit ces dossiers en continu, sans jamais modifier vos fichiers.',
    actions: `<button type="button" class="btn btn-primary" data-action="add-folder">${icon('folderPlus', 16)}<span>Ajouter un dossier</span></button>`,
  });
  let body = '';
  if (state.folders.length === 0) {
    return head + emptyOnboarding(state);
  }
  if (folders.length === 0) {
    body = `
      <div class="empty-stage inline">
        <div class="empty-art small" aria-hidden="true"><span class="empty-core">${icon('search', 32)}</span></div>
        <div class="empty-copy">
          <h2>Aucun dossier ne correspond</h2>
          <p>Essayez un autre nom ou un autre chemin.</p>
          <div class="empty-actions"><button type="button" class="btn btn-primary" data-action="reset-filters">${icon('refresh', 16)}<span>Effacer la recherche</span></button></div>
        </div>
      </div>`;
  } else {
    const cards = folders.map((folder) => {
      const missing = folder.exists === false;
      return `
        <article class="folder-card${missing ? ' is-missing' : ''}">
          <div class="folder-icon-tile">${icon(missing ? 'alertCircle' : 'folder', 24)}</div>
          <div class="folder-info">
            <div class="folder-title-row">
              <h2 class="folder-name">${escapeHtml(folder.label)}</h2>
              <span class="folder-count">${plural(folder.count, 'modèle')}</span>
              ${missing ? `<span class="warn-chip">Introuvable</span>` : ''}
            </div>
            <div class="folder-path" title="${escapeHtml(folder.resolvedPath || folder.path)}">${escapeHtml(folder.resolvedPath || folder.path)}</div>
            ${folder.error ? `<div class="folder-error">${icon('alertCircle', 14)}<span>${escapeHtml(folder.error)}</span></div>` : ''}
          </div>
          <div class="folder-controls">
            <label class="switch-label${missing ? ' is-disabled' : ''}" title="Inclure ou non les modèles rangés dans les sous-dossiers">
              <span class="switch">
                <input type="checkbox" data-action="toggle-folder-recursive" data-id="${folder.id}"${folder.recursive ? ' checked' : ''}${missing ? ' disabled' : ''}>
                <span class="switch-track"><span class="switch-thumb"></span></span>
              </span>
              <span>Sous-dossiers inclus</span>
            </label>
            <div class="folder-actions">
              <button type="button" class="btn btn-secondary btn-sm" data-action="browse-folder" data-id="${folder.id}"${missing ? ' disabled' : ''}>${icon('arrowRight', 15)}<span>Voir les modèles</span></button>
              <button type="button" class="btn btn-ghost btn-sm btn-danger-ghost" data-action="remove-folder" data-id="${folder.id}" title="Retirer ce dossier de la surveillance" aria-label="Retirer le dossier ${escapeHtml(folder.label)}">${icon('trash', 16)}<span>Retirer</span></button>
            </div>
          </div>
        </article>`;
    }).join('');
    const errorCount = state.scanErrors?.length || 0;
    body = `
      <div class="folder-list">${cards}</div>
      ${errorCount ? `<div class="scan-warnings">${icon('alertCircle', 17)}<div><strong>${plural(errorCount, 'avertissement', 'avertissements')} pendant l’analyse</strong><span>${escapeHtml(state.scanErrors.slice(0, 3).join(' · '))}</span></div></div>` : ''}
      <div class="folders-note">
        <span class="folders-note-icon">${icon('shield', 19)}</span>
        <p><strong>Vos fichiers restent à leur place.</strong> Atelier 3D ne fait que les lire pour créer les aperçus. Retirer un dossier ou un projet ne supprime jamais rien sur votre disque.</p>
      </div>`;
  }
  return head + body;
}

/* ------------------------------------------------------------------ */
/*  Inspecteur                                                         */
/* ------------------------------------------------------------------ */

export function renderInspectorDetails(file, state, ctx) {
  const info = formatInfo(file);
  const material = materialForFile(file, ctx.materialKey);
  const projectsForFile = state.projects.filter((p) => p.fileIds.includes(file.id));
  const stats = ctx.stats && ctx.stats.fileId === file.id ? ctx.stats : null;
  const dimsText = stats ? formatDimensions(stats.dims) : '—';
  const hasTriangles = stats && stats.triangles > 0;
  const hasPoints = stats && !hasTriangles && stats.points > 0;
  const statLabel = hasPoints ? 'Points' : 'Facettes';
  const statText = stats ? (hasTriangles ? formatTriangles(stats.triangles) : hasPoints ? formatTriangles(stats.points) : '—') : '—';

  const checks = state.projects.map((project) => {
    const included = project.fileIds.includes(file.id);
    const color = projectColor(project);
    return `
      <button type="button" class="project-check${included ? ' is-in' : ''}" data-action="toggle-membership" data-project="${project.id}" data-file="${file.id}" role="checkbox" aria-checked="${included}" title="${included ? 'Retirer du projet' : 'Ajouter au projet'} « ${escapeHtml(project.name)} »">
        <span class="check-box">${included ? icon('check', 12) : ''}</span>
        <span class="project-check-dot" style="--pdot:${color.value}"></span>
        <span class="project-check-name">${escapeHtml(project.name)}</span>
        ${included ? `<span class="check-state">Inclus</span>` : ''}
      </button>`;
  }).join('');

  const projectsBlock = state.projects.length
    ? `<div class="project-checks">${checks}</div>`
    : `<p class="insp-projects-empty">Aucun projet pour l’instant. Créez-en un pour ranger ce modèle.</p>`;

  return `
    <div class="inspector-head">
      <h2 class="inspector-title" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</h2>
      <div class="inspector-path" title="${escapeHtml(file.path)}">${icon('folder', 13)}<span>${escapeHtml(file.location)}</span></div>
    </div>
    <div class="info-grid">
      <div class="info-cell">
        <span class="info-label">Format</span>
        <span class="info-value"><span class="format-dot" style="--dot:${material.color}"></span>${escapeHtml(info.label || file.format)}</span>
      </div>
      <div class="info-cell">
        <span class="info-label">Taille</span>
        <span class="info-value">${formatBytes(file.size)}</span>
      </div>
      <div class="info-cell">
        <span class="info-label">Modifié</span>
        <span class="info-value info-date" title="${escapeHtml(formatDateTime(file.modifiedAt))}">${formatDateTime(file.modifiedAt)}</span>
      </div>
    </div>
    <div class="spec-strip">
      <div class="spec-cell spec-dims">
        <span class="spec-label">Dimensions</span>
        <span class="spec-value" data-stat="dimensions">${dimsText}</span>
      </div>
      <div class="spec-cell spec-tris">
        <span class="spec-label">${statLabel}</span>
        <span class="spec-value" data-stat="triangles">${statText}</span>
      </div>
    </div>
    <div class="insp-section">
      <div class="insp-section-head">
        <span>Ranger dans un projet</span>
        ${projectsForFile.length ? `<span class="insp-count">${projectsForFile.length}</span>` : ''}
      </div>
      ${projectsBlock}
      <button type="button" class="new-project-inline" data-action="new-project" data-assign-file="${file.id}">${icon('plus', 15)}<span>Nouveau projet</span></button>
    </div>
    <div class="insp-actions">
      <button type="button" class="btn btn-primary btn-grow" data-action="open-file" data-id="${file.id}" title="Ouvrir avec l’application associée à ce format">${icon('external', 16)}<span>Ouvrir</span></button>
      <button type="button" class="btn btn-secondary btn-grow" data-action="reveal-file" data-id="${file.id}" title="Afficher le fichier dans l’Explorateur">${icon('folderOpen', 16)}<span>Voir dans le dossier</span></button>
    </div>`;
}

/* ------------------------------------------------------------------ */
/*  Modales                                                            */
/* ------------------------------------------------------------------ */

export function renderFolderModal(draft = {}) {
  const draftPath = typeof draft.path === 'string' ? draft.path : '';
  const draftRecursive = draft.recursive !== false;
  const badges = SUPPORTED_EXTENSIONS.filter((ext) => ext !== 'gltf').map((ext) => {
    const info = FORMATS[ext];
    return `<span class="format-badge format-badge-static" style="--accent:${MATERIALS[info.material].accent};--stage-a:${MATERIALS[info.material].stageA};--stage-b:${MATERIALS[info.material].stageB}">${info.label}</span>`;
  }).join('') + `<span class="format-plus">+ GLTF</span>`;
  return `
    <div class="modal modal-md" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button type="button" class="modal-close" data-action="close-modal" aria-label="Fermer">${icon('x', 18)}</button>
      <form id="folder-form" data-form="folder" novalidate>
        <div class="modal-head">
          <span class="modal-icon">${icon('folderPlus', 23)}</span>
          <div>
            <h2 id="modal-title">Ajouter un dossier</h2>
            <p>Parcourez vos dossiers pour choisir un emplacement, ou collez directement son chemin.</p>
          </div>
        </div>
        <div class="modal-body">
          <label class="field-label" for="folder-path">Chemin du dossier</label>
          <div class="path-field">
            <div class="input-with-icon">${icon('folder', 17)}<input id="folder-path" name="path" type="text" placeholder="C:\\Users\\…\\Documents\\Modeles 3D" autocomplete="off" spellcheck="false" required value="${escapeHtml(draftPath)}"></div>
            <button type="button" class="btn btn-secondary" data-action="pick-folder" title="Ouvrir l’explorateur de dossiers intégré">${icon('folderOpen', 16)}<span>Parcourir…</span></button>
          </div>
          <p class="field-hint"><strong>Parcourir…</strong> ouvre un explorateur intégré, sans fenêtre Windows séparée. Vous pouvez aussi coller un chemin local, un partage réseau (<code>\\\\serveur\\partage</code>) ou utiliser <code>%USERPROFILE%</code>.</p>
          <label class="check-row">
            <input type="checkbox" id="folder-recursive"${draftRecursive ? ' checked' : ''}>
            <span class="checkmark">${icon('check', 13)}</span>
            <span class="check-row-text"><strong>Inclure les sous-dossiers</strong><small>Les modèles rangés dans les sous-dossiers seront aussi indexés.</small></span>
          </label>
          <div class="format-note"><span class="format-note-label">Formats reconnus</span><div class="format-note-list">${badges}</div></div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost" data-action="close-modal">Annuler</button>
          <button type="submit" class="btn btn-primary" id="folder-submit">${icon('plus', 16)}<span>Ajouter le dossier</span></button>
        </div>
      </form>
    </div>`;
}

/**
 * Explorateur de dossiers intégré à l’application (remplace le sélecteur Windows,
 * qui pouvait s’ouvrir derrière la fenêtre principale).
 */
export function renderFolderBrowserModal(modal) {
  const info = modal.info || null;
  const loading = Boolean(modal.loading);
  const error = modal.error || info?.error || null;
  const currentPath = info?.path || '';
  const normalizedCurrent = currentPath.toLowerCase().replace(/[\\/]+$/, '');
  const isCurrent = (candidate) => Boolean(candidate)
    && candidate.toLowerCase().replace(/[\\/]+$/, '') === normalizedCurrent;
  const trimmed = currentPath.replace(/[\\/]+$/, '');
  const displayName = trimmed.split(/[\\/]/).pop() || currentPath;
  const placeIcons = {
    home: 'home',
    desktop: 'monitor',
    documents: 'fileText',
    downloads: 'download',
    pictures: 'image',
    cloud: 'cloud',
  };
  const places = info?.places || [];
  const drives = info?.drives || [];
  const entries = info?.entries || [];

  const placeButtons = places.map((place) => `
    <button type="button" class="browser-place${isCurrent(place.path) ? ' is-active' : ''}" data-action="browse-path" data-path="${escapeHtml(place.path)}" title="${escapeHtml(place.path)}">
      ${icon(placeIcons[place.kind] || 'folder', 16)}
      <span class="browser-place-name">${escapeHtml(place.label)}</span>
    </button>`).join('');
  const driveButtons = drives.map((drive) => `
    <button type="button" class="browser-place${isCurrent(drive.path) ? ' is-active' : ''}" data-action="browse-path" data-path="${escapeHtml(drive.path)}" title="${escapeHtml(drive.path)}">
      ${icon('hardDrive', 16)}
      <span class="browser-place-name">${escapeHtml(drive.label)}</span>
    </button>`).join('');

  let content = '';
  if (loading) {
    content = `<div class="browser-loading"><span class="spinner"></span><span>Lecture du dossier…</span></div>`;
  } else if (error) {
    content = `
      <div class="browser-error-state">
        ${icon('alertCircle', 30)}
        <strong>${info?.error ? 'Dossier illisible' : 'Lecture impossible'}</strong>
        <span>${escapeHtml(error)}</span>
        ${modal.error ? `<button type="button" class="btn btn-secondary btn-sm" data-action="browser-retry">${icon('refresh', 15)}<span>Réessayer</span></button>` : ''}
      </div>`;
  } else if (!entries.length) {
    content = `
      <div class="browser-empty">
        ${icon('folderOpen', 32)}
        <strong>Aucun sous-dossier ici</strong>
        <span>Vous pouvez tout de même choisir ce dossier pour y rechercher des modèles 3D.</span>
      </div>`;
  } else {
    content = `<div class="browser-folder-list">${entries.map((entry) => `
      <button type="button" class="browser-folder-row" data-action="browse-path" data-path="${escapeHtml(entry.path)}" title="Ouvrir le dossier ${escapeHtml(entry.name)}">
        <span class="browser-folder-icon">${icon('folder', 18)}</span>
        <span class="browser-folder-name">${escapeHtml(entry.name)}</span>
        ${icon('chevronRight', 16)}
      </button>`).join('')}</div>`;
  }

  const canChoose = Boolean(currentPath) && !loading && !error;
  return `
    <div class="modal modal-browser" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button type="button" class="modal-close" data-action="close-modal" aria-label="Fermer">${icon('x', 18)}</button>
      <div class="modal-head">
        <span class="modal-icon">${icon('folderOpen', 23)}</span>
        <div>
          <h2 id="modal-title">Parcourir les dossiers</h2>
          <p>Cliquez sur un dossier pour l’ouvrir. Quand vous avez trouvé celui qui contient vos modèles, choisissez-le.</p>
        </div>
      </div>
      <div class="browser-layout">
        <aside class="browser-sidebar" aria-label="Emplacements rapides">
          ${places.length ? `<div class="browser-side-label">Emplacements rapides</div><div class="browser-place-list">${placeButtons}</div>` : ''}
          ${drives.length ? `<div class="browser-side-label">Disques</div><div class="browser-place-list">${driveButtons}</div>` : ''}
        </aside>
        <section class="browser-main" aria-label="Contenu du dossier">
          <div class="browser-nav">
            <button type="button" class="browser-up" data-action="browse-path" data-path="${info?.parent ? escapeHtml(info.parent) : ''}"${info?.parent ? '' : ' disabled'} title="Remonter au dossier parent" aria-label="Remonter au dossier parent">${icon('arrowUp', 17)}</button>
            <div class="browser-path" title="${escapeHtml(currentPath)}">
              ${icon('folder', 15)}
              <span class="browser-path-text">${loading && !currentPath ? 'Lecture…' : escapeHtml(currentPath || '…')}</span>
            </div>
          </div>
          ${info?.invalidRequested ? `<div class="browser-notice">${icon('info', 16)}<span>Le chemin « ${escapeHtml(info.requestedPath || '')} » n’a pas été trouvé. Voici le dossier <strong>${escapeHtml(displayName)}</strong>.</span></div>` : ''}
          <div class="browser-list${loading ? ' is-loading' : ''}">${content}</div>
        </section>
      </div>
      <div class="modal-foot modal-foot-split browser-foot">
        <div class="browser-current" title="${escapeHtml(currentPath)}">
          ${icon('folder', 15)}
          <span>Dossier affiché :</span>
          <strong>${escapeHtml(displayName || '…')}</strong>
        </div>
        <div class="modal-foot-actions">
          <button type="button" class="btn btn-ghost" data-action="folder-browser-back">${icon('cornerUpLeft', 16)}<span>Retour</span></button>
          <button type="button" class="btn btn-primary" data-action="folder-browser-choose"${canChoose ? '' : ' disabled'}>${icon('check', 16)}<span>Choisir ce dossier</span></button>
        </div>
      </div>
    </div>`;
}

export function renderProjectFormModal({ project = null, assignFile = null }) {
  const editing = Boolean(project);
  const selectedColor = project?.color || 'argile';
  const swatches = Object.entries(PROJECT_COLORS).map(([key, color]) => {
    const active = key === selectedColor;
    return `<button type="button" class="color-swatch${active ? ' is-active' : ''}" data-color-choice="${key}" style="--swatch:${color.value}" aria-label="${escapeHtml(color.label)}" aria-pressed="${active}" title="${escapeHtml(color.label)}"><span class="swatch-check">${icon('check', 14)}</span></button>`;
  }).join('');
  return `
    <div class="modal modal-md" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button type="button" class="modal-close" data-action="close-modal" aria-label="Fermer">${icon('x', 18)}</button>
      <form id="project-form" data-form="project" data-project-id="${project?.id || ''}" data-assign-file="${assignFile?.id || ''}" novalidate>
        <div class="modal-head">
          <span class="modal-icon">${icon(editing ? 'edit' : 'layers', 23)}</span>
          <div>
            <h2 id="modal-title">${editing ? 'Modifier le projet' : 'Nouveau projet'}</h2>
            <p>${assignFile ? `« ${escapeHtml(assignFile.name)} » sera ajouté automatiquement à ce nouveau projet.` : editing ? 'Ajustez le nom, la description ou la couleur de votre collection.' : 'Regroupez des modèles autour d’une idée, d’un client ou d’une prochaine impression.'}</p>
          </div>
        </div>
        <div class="modal-body">
          <label class="field-label" for="project-name">Nom du projet <span class="required">*</span></label>
          <input id="project-name" name="name" class="text-input" type="text" maxlength="80" placeholder="Ex. Déco de saison, Prototypes clients…" autocomplete="off" value="${escapeHtml(project?.name || '')}" required>
          <div class="field-error" id="project-name-error" role="alert" hidden></div>
          <label class="field-label" for="project-description">Description <span class="optional">facultatif</span></label>
          <textarea id="project-description" name="description" class="text-input textarea" rows="3" maxlength="360" placeholder="À quoi sert ce projet ? Une idée, une matière, une échéance…">${escapeHtml(project?.description || '')}</textarea>
          <div class="field-label color-label">Couleur du projet</div>
          <div class="color-swatches" role="group" aria-label="Couleur du projet">${swatches}</div>
          <input type="hidden" id="project-color" name="color" value="${selectedColor}">
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-ghost" data-action="close-modal">Annuler</button>
          <button type="submit" class="btn btn-primary" id="project-submit">${editing ? `${icon('check', 16)}<span>Enregistrer</span>` : `${icon('plus', 16)}<span>Créer le projet</span>`}</button>
        </div>
      </form>
    </div>`;
}

export function renderAddFilesModal({ project, candidates, ctx }) {
  const rows = candidates.map((file) => {
    const info = formatInfo(file);
    return `
      <label class="add-file-row" data-search="${escapeHtml(normalizeText(`${file.name} ${file.location} ${file.format}`))}" style="${stageStyle(file)}">
        <input type="checkbox" class="add-file-check" value="${file.id}">
        <span class="custom-check">${icon('check', 14)}</span>
        <span class="add-file-thumb" data-thumb-slot="${file.id}">${thumbContent(file, ctx)}</span>
        <span class="add-file-info">
          <span class="add-file-name">${escapeHtml(file.name)}</span>
          <span class="add-file-meta">${escapeHtml(file.location)} · ${formatBytes(file.size)}</span>
        </span>
        <span class="add-file-format">${info.label}</span>
      </label>`;
  }).join('');
  return `
    <div class="modal modal-lg" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button type="button" class="modal-close" data-action="close-modal" aria-label="Fermer">${icon('x', 18)}</button>
      <div class="modal-head modal-head-row">
        <div class="modal-head-main">
          <span class="modal-icon">${icon('plus', 23)}</span>
          <div>
            <h2 id="modal-title">Ajouter des fichiers</h2>
            <p>Choisissez les modèles à ajouter au projet « ${escapeHtml(project.name)} ».</p>
          </div>
        </div>
        <button type="button" class="btn btn-ghost btn-sm" data-action="add-files-select-all" id="add-files-select-all">${icon('check', 15)}<span>Tout sélectionner</span></button>
      </div>
      <div class="add-files-toolbar">
        <label class="modal-search">${icon('search', 16)}<input id="add-files-search" type="text" placeholder="Filtrer les modèles…" autocomplete="off" spellcheck="false"></label>
        <span class="add-files-available">${plural(candidates.length, 'modèle disponible', 'modèles disponibles')}</span>
      </div>
      <div class="add-files-list" id="add-files-list">
        ${candidates.length ? rows : `<div class="add-files-empty">${icon('checkCircle', 32)}<strong>Tous vos modèles sont déjà dans ce projet.</strong><span>Ajoutez d’autres fichiers 3D dans vos dossiers surveillés pour enrichir la bibliothèque.</span></div>`}
        <div class="add-files-no-result" id="add-files-no-result" hidden>${icon('search', 24)}<span>Aucun modèle ne correspond à ce filtre.</span></div>
      </div>
      <div class="modal-foot modal-foot-split">
        <span class="selection-count" id="add-files-count">0 sélectionné</span>
        <div class="modal-foot-actions">
          <button type="button" class="btn btn-ghost" data-action="close-modal">Annuler</button>
          <button type="button" class="btn btn-primary" id="add-files-submit" data-action="add-files-submit" disabled>${icon('plus', 16)}<span>Ajouter au projet</span></button>
        </div>
      </div>
    </div>`;
}

export function renderFolderConfirmModal(folder) {
  return `
    <div class="modal modal-sm confirm-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button type="button" class="modal-close" data-action="close-modal" aria-label="Fermer">${icon('x', 18)}</button>
      <div class="confirm-icon danger">${icon('folderOpen', 24)}</div>
      <h2 id="modal-title">Retirer ce dossier de la surveillance ?</h2>
      <p>Les ${plural(folder.count, 'modèle')} de « ${escapeHtml(folder.label)} » ne seront plus indexés et seront retirés des projets qui les contiennent.</p>
      <p class="confirm-note">${icon('shield', 15)}<span>Aucun fichier ne sera supprimé de votre disque. Vous pourrez réajouter ce dossier à tout moment.</span></p>
      <div class="modal-foot confirm-foot">
        <button type="button" class="btn btn-ghost" data-action="close-modal">Annuler</button>
        <button type="button" class="btn btn-danger" data-action="confirm-remove-folder" data-id="${folder.id}">${icon('trash', 16)}<span>Retirer le dossier</span></button>
      </div>
    </div>`;
}

export function renderProjectDeleteModal(project) {
  return `
    <div class="modal modal-sm confirm-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <button type="button" class="modal-close" data-action="close-modal" aria-label="Fermer">${icon('x', 18)}</button>
      <div class="confirm-icon danger">${icon('trash', 24)}</div>
      <h2 id="modal-title">Supprimer le projet « ${escapeHtml(project.name)} » ?</h2>
      <p>Le regroupement de ${plural(project.fileIds.length, 'modèle')} sera supprimé. Aucun fichier 3D ne sera effacé.</p>
      <p class="confirm-note">${icon('shield', 15)}<span>Vos modèles restent intacts dans la bibliothèque et sur votre disque.</span></p>
      <div class="modal-foot confirm-foot">
        <button type="button" class="btn btn-ghost" data-action="close-modal">Annuler</button>
        <button type="button" class="btn btn-danger" data-action="confirm-delete-project" data-id="${project.id}">${icon('trash', 16)}<span>Supprimer le projet</span></button>
      </div>
    </div>`;
}
