/** Bibliothèque d’icônes SVG dessinées à la main (aucune dépendance). */
const PATHS = {
  library: '<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
  layers: '<path d="m12 2.5 9.5 4.8L12 12.1 2.5 7.3 12 2.5Z"/><path d="m2.5 12 9.5 4.8 9.5-4.8"/><path d="m2.5 16.6 9.5 4.8 9.5-4.8"/>',
  folder: '<path d="M3 7.2A2.2 2.2 0 0 1 5.2 5h4l2.1 2.6h7.5A2.2 2.2 0 0 1 21 9.8v7.9a2.2 2.2 0 0 1-2.2 2.2H5.2A2.2 2.2 0 0 1 3 17.7V7.2Z"/>',
  folderPlus: '<path d="M3 7.2A2.2 2.2 0 0 1 5.2 5h4l2.1 2.6h7.5A2.2 2.2 0 0 1 21 9.8v7.9a2.2 2.2 0 0 1-2.2 2.2H5.2A2.2 2.2 0 0 1 3 17.7V7.2Z"/><path d="M12 11.3v5.2M9.4 13.9h5.2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  search: '<circle cx="10.8" cy="10.8" r="7"/><path d="m16.1 16.1 4.9 4.9"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.3-3.8L4 9.2"/><path d="M4 4.5v4.7h4.7"/><path d="M4 13a8 8 0 0 0 14.3 3.8L20 14.8"/><path d="M20 19.5v-4.7h-4.7"/>',
  rotate: '<path d="M20.5 12a8.5 8.5 0 1 1-2.5-6"/><path d="M20.5 3.5V9h-5.5"/><circle cx="12" cy="12" r="2.1" fill="currentColor" stroke="none"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  chevronDown: '<path d="m6 9 6 6 6-6"/>',
  chevronRight: '<path d="m9 6 6 6-6 6"/>',
  arrowLeft: '<path d="M19 12H5"/><path d="m11 6-6 6 6 6"/>',
  arrowRight: '<path d="M5 12h14"/><path d="m13 6 6 6-6 6"/>',
  arrowUpRight: '<path d="M7 17 17 7"/><path d="M8.5 7H17v8.5"/>',
  check: '<path d="m4.5 12.5 4.6 4.6L19.5 6.7"/>',
  trash: '<path d="M4 7h16"/><path d="M9.2 7V4.5h5.6V7"/><path d="M6.2 7 7.1 20h9.8l.9-13"/><path d="M10.2 11v5M13.8 11v5"/>',
  edit: '<path d="M4 20h4.2L19 9.2a2.2 2.2 0 0 0-3.1-3.1L5 16.9 4 20Z"/><path d="m14.5 7.5 2.9 2.9"/>',
  external: '<path d="M14 4h6v6"/><path d="M20 4 11 13"/><path d="M10 6H6a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-4"/>',
  expand: '<path d="M8.5 3.5h-5v5"/><path d="M15.5 3.5h5v5"/><path d="M20.5 15.5v5h-5"/><path d="M8.5 20.5h-5v-5"/>',
  collapse: '<path d="M3.5 8.5h5v-5"/><path d="M20.5 8.5h-5v-5"/><path d="M15.5 20.5v-5h5"/><path d="M3.5 15.5h5v5"/>',
  wireframe: '<path d="M12 2.5 20.2 7.25v9.5L12 21.5 3.8 16.75v-9.5L12 2.5Z"/><path d="M12 2.5v9.5m0 0 8.2-4.75M12 12 3.8 7.25M12 12v9.5"/>',
  cube: '<path d="m12 2.6 8.4 4.8v9.2L12 21.4l-8.4-4.8V7.4L12 2.6Z"/><path d="m3.8 7.5 8.2 4.7 8.2-4.7M12 12.2v9"/>',
  reset: '<circle cx="12" cy="12" r="5.7"/><path d="M12 2.5v3.8M12 17.7v3.8M2.5 12h3.8M17.7 12h3.8"/><circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none"/>',
  alertCircle: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v5.3"/><circle cx="12" cy="16.4" r="1.05" fill="currentColor" stroke="none"/>',
  checkCircle: '<circle cx="12" cy="12" r="9"/><path d="m8 12.3 2.7 2.7 5.3-5.7"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.3"/><circle cx="12" cy="7.7" r="1.05" fill="currentColor" stroke="none"/>',
  sparkles: '<path d="m12 3 1.5 4.4L18 9l-4.5 1.6L12 15l-1.5-4.4L6 9l4.5-1.6L12 3Z"/><path d="m18.5 15 .8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"/><path d="m5 15 .7 1.8 1.8.7-1.8.7L5 20l-.7-1.8-1.8-.7 1.8-.7L5 15Z"/>',
  more: '<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>',
  clock: '<circle cx="12" cy="12" r="8.7"/><path d="M12 7.5V12l3.1 1.9"/>',
  shield: '<path d="M12 3 4.8 5.8v5.5c0 4.4 2.8 7.7 7.2 9.7 4.4-2 7.2-5.3 7.2-9.7V5.8L12 3Z"/><path d="m9 12 2.1 2.1 4-4.3"/>',
  upload: '<path d="M12 16V4"/><path d="m7.5 8.5 4.5-4.5 4.5 4.5"/><path d="M4.5 15.5v2.8a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-2.8"/>',
  folderOpen: '<path d="M3.2 8V6.7A2 2 0 0 1 5.2 4.7h4l2 2.4h6.9a2 2 0 0 1 2 2v1"/><path d="M3.2 10.2h17.4a1 1 0 0 1 .95 1.3l-2 6.9a2 2 0 0 1-1.92 1.4H5.2a2 2 0 0 1-2-2v-7.6Z"/>',
  grip: '<circle cx="9" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="6" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="12" r="1.2" fill="currentColor" stroke="none"/><circle cx="9" cy="18" r="1.2" fill="currentColor" stroke="none"/><circle cx="15" cy="18" r="1.2" fill="currentColor" stroke="none"/>',
  home: '<path d="m3 11 9-7.5 9 7.5"/><path d="M5.6 9.6V20h12.8V9.6"/><path d="M9.8 20v-5.4h4.4V20"/>',
  monitor: '<rect x="3" y="4" width="18" height="12.5" rx="2"/><path d="M8.5 20.5h7M12 16.5v4"/>',
  fileText: '<path d="M6 3h8l4 4v14H6V3Z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
  download: '<path d="M12 4v11"/><path d="m7.5 11 4.5 4.5 4.5-4.5"/><path d="M5 20h14"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="8.5" cy="9.5" r="1.5"/><path d="m21 15-5-4.5L6 20"/>',
  hardDrive: '<rect x="3" y="4.5" width="18" height="6.3" rx="2"/><rect x="3" y="13.2" width="18" height="6.3" rx="2"/><path d="M7 7.6h.01M7 16.3h.01M11 7.6h6M11 16.3h6"/>',
  cloud: '<path d="M7 18.5h10.2a4.1 4.1 0 0 0 .6-8.15A5.6 5.6 0 0 0 6.8 8.8 4.85 4.85 0 0 0 7 18.5Z"/>',
  arrowUp: '<path d="M12 19V5"/><path d="m6 11 6-6 6 6"/>',
  cornerUpLeft: '<path d="M9 5 4 10l5 5"/><path d="M4 10h9.5a5.5 5.5 0 0 1 5.5 5.5V19"/>',
};

export function icon(name, size = 18, className = '') {
  const content = PATHS[name] || PATHS.info;
  return `<svg class="icon${className ? ` ${className}` : ''}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${content}</svg>`;
}

// Le symbole de marque est généré par tools/generer-logo.mjs.
export { LOGO } from './logo-mark.generated.js';
