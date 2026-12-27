/**
 * Génère l’identité visuelle Atelier 3D (SVG sources).
 * Le symbole est un « A » stratifié en volume : les stries horizontales
 * évoquent les couches d’une impression 3D, l’extrusion donne le relief.
 *
 *   node tools/generer-logo.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT = path.join(ROOT, 'branding');
fs.mkdirSync(OUT, { recursive: true });

const COLORS = {
  forest: '#14231e',
  forestDeep: '#0b1512',
  forestMid: '#1e3a30',
  terracotta: '#e86f42',
  terracottaDark: '#b94724',
  terracottaDeeper: '#7a2d15',
  peach: '#ffc491',
  cream: '#f7f1e6',
  paper: '#f3f0e9',
};

/* ------------------------------------------------------------------ */
/*  Géométrie du symbole « A stratifié »                               */
/* ------------------------------------------------------------------ */

const S = 0.88;
const BASE_CENTER = [267, 271];
const point = ([x, y]) => [
  256 + S * (x - BASE_CENTER[0]),
  256 + S * (y - BASE_CENTER[1]),
];
const fmt = (n) => Number(n.toFixed(2));

const apex = point([256, 102]);
const leftFoot = point([126, 422]);
const rightFoot = point([386, 422]);
const barLeft = point([188, 320]);
const barRight = point([324, 320]);
const legWidth = 70 * S;
const barWidth = 56 * S;
const extrudeX = 22 * S;
const extrudeY = 18 * S;

const legsPath = `M ${fmt(leftFoot[0])} ${fmt(leftFoot[1])} L ${fmt(apex[0])} ${fmt(apex[1])} M ${fmt(rightFoot[0])} ${fmt(rightFoot[1])} L ${fmt(apex[0])} ${fmt(apex[1])}`;
const barPath = `M ${fmt(barLeft[0])} ${fmt(barLeft[1])} L ${fmt(barRight[0])} ${fmt(barRight[1])}`;

const hexToRgb = (hex) => {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((i) => parseInt(value.slice(i, i + 2), 16));
};
const rgbToHex = ([r, g, b]) => `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
const mix = (a, b, t) => rgbToHex(hexToRgb(a).map((v, i) => v + (hexToRgb(b)[i] - v) * t));

function markDefinitions(id) {
  return `
    <linearGradient id="${id}-face" x1="110" y1="70" x2="400" y2="440" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#FFD3AA"/>
      <stop offset="0.28" stop-color="#FBA26F"/>
      <stop offset="0.62" stop-color="#F07B4B"/>
      <stop offset="1" stop-color="#D95A30"/>
    </linearGradient>
    <linearGradient id="${id}-sheen" x1="120" y1="80" x2="310" y2="360" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#FFF2E3" stop-opacity="0.5"/>
      <stop offset="0.45" stop-color="#FFF2E3" stop-opacity="0.08"/>
      <stop offset="1" stop-color="#FFF2E3" stop-opacity="0"/>
    </linearGradient>
    <mask id="${id}-cut" maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">
      <rect x="0" y="0" width="512" height="512" fill="#000"/>
      <path d="${legsPath}" fill="none" stroke="#fff" stroke-width="${fmt(legWidth)}" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="${barPath}" fill="none" stroke="#fff" stroke-width="${fmt(barWidth)}" stroke-linecap="round"/>
    </mask>`;
}

/** Contenu du symbole, déjà cadré dans un viewBox 512 × 512. */
function markContent(id) {
  const steps = 18;
  const near = '#D2572E';
  const far = '#6E2611';
  let extrusion = '';
  for (let i = steps; i >= 1; i--) {
    const t = i / steps;
    const dx = extrudeX * t;
    const dy = extrudeY * t;
    const color = mix(near, far, t);
    extrusion += `\n      <g transform="translate(${fmt(dx)} ${fmt(dy)})" stroke="${color}">
        <path d="${legsPath}" stroke-width="${fmt(legWidth)}"/>
        <path d="${barPath}" stroke-width="${fmt(barWidth)}"/>
      </g>`;
  }
  // Stries d'impression : lignes horizontales masquées par la silhouette du A.
  let layers = '';
  for (let y = 99; y <= 432; y += 11.5) {
    layers += `\n        <line x1="80" y1="${fmt(y)}" x2="432" y2="${fmt(y)}"/>`;
  }
  return `
    <defs>${markDefinitions(id)}</defs>
    <g fill="none" stroke-linecap="round" stroke-linejoin="round">
      <g class="mark-extrusion">${extrusion}
      </g>
      <g stroke="url(#${id}-face)">
        <path d="${legsPath}" stroke-width="${fmt(legWidth)}"/>
        <path d="${barPath}" stroke-width="${fmt(barWidth)}"/>
      </g>
      <g stroke="url(#${id}-sheen)">
        <path d="M ${fmt(leftFoot[0] + 3)} ${fmt(leftFoot[1] - 10)} L ${fmt(apex[0] - 2)} ${fmt(apex[1] + 8)}" stroke-width="${fmt(legWidth * 0.34)}" opacity="0.65"/>
      </g>
      <g mask="url(#${id}-cut)" stroke="#6B2610" stroke-width="3.2" opacity="0.27" stroke-linecap="butt">
        ${layers}
      </g>
    </g>`;
}

function markSvg(id = 'mark', { tight = false } = {}) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${tight ? '84 58 344 398' : '0 0 512 512'}" role="img" aria-label="Symbole Atelier 3D — A stratifié en volume">
  <title>Atelier 3D — symbole</title>${markContent(id)}
</svg>
`;
}

/* ------------------------------------------------------------------ */
/*  Icône d’application (fond forêt + symbole)                         */
/* ------------------------------------------------------------------ */

function appIconSvg(id = 'app') {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512" role="img" aria-label="Icône Atelier 3D">
  <title>Atelier 3D — icône d’application</title>
  <defs>
    <linearGradient id="${id}-bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#223D33"/>
      <stop offset="0.48" stop-color="#14271F"/>
      <stop offset="1" stop-color="#09130F"/>
    </linearGradient>
    <radialGradient id="${id}-glow" cx="50%" cy="42%" r="58%">
      <stop offset="0" stop-color="#F18452" stop-opacity="0.34"/>
      <stop offset="0.55" stop-color="#E86F42" stop-opacity="0.10"/>
      <stop offset="1" stop-color="#E86F42" stop-opacity="0"/>
    </radialGradient>
    <radialGradient id="${id}-topglow" cx="28%" cy="14%" r="65%">
      <stop offset="0" stop-color="#FFFFFF" stop-opacity="0.10"/>
      <stop offset="1" stop-color="#FFFFFF" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect x="0" y="0" width="512" height="512" rx="112" fill="url(#${id}-bg)"/>
  <rect x="0" y="0" width="512" height="512" rx="112" fill="url(#${id}-topglow)"/>
  <rect x="0" y="0" width="512" height="512" rx="112" fill="url(#${id}-glow)"/>
  <circle cx="256" cy="258" r="190" fill="none" stroke="#FFFFFF" stroke-opacity="0.055" stroke-width="2"/>
  <circle cx="256" cy="258" r="216" fill="none" stroke="#FFFFFF" stroke-opacity="0.035" stroke-width="1.5"/>
  <rect x="10" y="10" width="492" height="492" rx="104" fill="none" stroke="#FFFFFF" stroke-opacity="0.075" stroke-width="2"/>
  <g class="app-mark">${markContent(`${id}-m`)}
  </g>
</svg>
`;
}

/* ------------------------------------------------------------------ */
/*  Écriture des fichiers SVG de base                                  */
/* ------------------------------------------------------------------ */

fs.writeFileSync(path.join(OUT, 'logo-app.svg'), appIconSvg('app'));
fs.writeFileSync(path.join(OUT, 'logo-marque.svg'), markSvg('mark', { tight: true }));
fs.copyFileSync(path.join(OUT, 'logo-app.svg'), path.join(ROOT, 'public', 'favicon.svg'));

// Le symbole est aussi injecté dans la barre latérale de l’application.
const generatedModule = `/* Généré par tools/generer-logo.mjs — ne pas modifier à la main. */
export const LOGO = ${JSON.stringify(markSvg('brand', { tight: true }).replace('<svg xmlns=', '<svg class="brand-logo" xmlns='))};
`;
fs.writeFileSync(path.join(ROOT, 'src', 'logo-mark.generated.js'), generatedModule, 'utf8');

/* ------------------------------------------------------------------ */
/*  Verrouillage horizontal avec typographies embarquées                */
/* ------------------------------------------------------------------ */

const fontBase64 = (relative) => fs.readFileSync(path.join(ROOT, 'node_modules', relative)).toString('base64');
const FONT_BRICOLAGE = fontBase64('@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2');
const FONT_PLEX = fontBase64('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2');

function fontStyle() {
  return `
    @font-face{font-family:'Bricolage Logo';src:url(data:font/woff2;base64,${FONT_BRICOLAGE}) format('woff2');font-weight:200 800;font-display:block;}
    @font-face{font-family:'Plex Logo';src:url(data:font/woff2;base64,${FONT_PLEX}) format('woff2');font-weight:500;font-display:block;}`;
}

function horizontalSvg(variant = 'light', id = 'lh') {
  const dark = variant === 'dark';
  const ink = dark ? '#F8F2E7' : COLORS.forest;
  const tag = dark ? '#9EB2A6' : '#737D75';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="38 34 718 252" role="img" aria-label="Atelier 3D — Bibliothèque d’impression">
  <title>Atelier 3D — logo horizontal${dark ? ' (version sombre)' : ''}</title>
  <defs>
    <style>${fontStyle()}
    </style>
    <linearGradient id="${id}-badge" x1="0.1" y1="0" x2="0.9" y2="1">
      <stop offset="0" stop-color="#FFAD7B"/>
      <stop offset="0.55" stop-color="#EC7948"/>
      <stop offset="1" stop-color="#D95D32"/>
    </linearGradient>
  </defs>
  <svg x="0" y="10" width="300" height="300" viewBox="0 0 512 512">${markContent(`${id}-mark`)}</svg>
  <text x="272" y="192" font-family="'Bricolage Logo', 'Bricolage Grotesque', sans-serif" font-size="148" font-weight="650" letter-spacing="-5.5" fill="${ink}">atelier</text>
  <g>
    <rect x="653" y="80" width="81" height="62" rx="19" fill="url(#${id}-badge)"/>
    <rect x="653.8" y="80.8" width="79.4" height="60.4" rx="18.2" fill="none" stroke="#FFFFFF" stroke-opacity="0.28" stroke-width="1.6"/>
    <text x="693.5" y="124.5" text-anchor="middle" font-family="'Plex Logo', 'IBM Plex Mono', monospace" font-size="39" font-weight="500" letter-spacing="0.6" fill="#24130C">3D</text>
  </g>
  <text x="276" y="251" font-family="'Plex Logo', 'IBM Plex Mono', monospace" font-size="18.5" font-weight="500" letter-spacing="4.2" fill="${tag}">BIBLIOTHÈQUE D’IMPRESSION 3D</text>
</svg>
`;
}

fs.writeFileSync(path.join(OUT, 'logo-horizontal.svg'), horizontalSvg('light', 'lhl'));
fs.writeFileSync(path.join(OUT, 'logo-horizontal-inverse.svg'), horizontalSvg('dark', 'lhd'));

console.log('Logo généré : symboles, icône d’application, favicon, verrouillages horizontal clair/sombre.');
