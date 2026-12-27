/**
 * Exporte les fichiers de marque en PNG et compose la planche d’identité.
 * Nécessite Chrome (CHROME_PATH pour un chemin personnalisé).
 *
 *   node tools/exporter-logo.mjs
 */
import { chromium } from 'playwright-core';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const BRAND = path.join(ROOT, 'branding');
const PNG = path.join(BRAND, 'png');
const CHROME = process.env.CHROME_PATH || 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
fs.mkdirSync(PNG, { recursive: true });

const read = (file) => fs.readFileSync(path.join(BRAND, file), 'utf8');
const fontData = (relative) => fs.readFileSync(path.join(ROOT, 'node_modules', relative)).toString('base64');
const svgDataUri = (file) => `data:image/svg+xml;base64,${Buffer.from(read(file), 'utf8').toString('base64')}`;

const FONT_BRICOLAGE = fontData('@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2');
const FONT_MANROPE = fontData('@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2');
const FONT_PLEX = fontData('@fontsource/ibm-plex-mono/files/ibm-plex-mono-latin-500-normal.woff2');

const BOARD_FONTS = `
  @font-face{font-family:'Bricolage Board';src:url(data:font/woff2;base64,${FONT_BRICOLAGE}) format('woff2');font-weight:200 800;font-display:block;}
  @font-face{font-family:'Manrope Board';src:url(data:font/woff2;base64,${FONT_MANROPE}) format('woff2');font-weight:200 800;font-display:block;}
  @font-face{font-family:'Plex Board';src:url(data:font/woff2;base64,${FONT_PLEX}) format('woff2');font-weight:500;font-display:block;}`;

const browser = await chromium.launch({
  executablePath: CHROME,
  headless: true,
  args: ['--force-color-profile=srgb'],
});

async function renderSvg(file, out, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.setContent(`<!doctype html><html><head><style>
    html,body{margin:0;width:100%;height:100%;background:transparent;overflow:hidden}
    svg{display:block;width:100vw;height:100vh}
  </style></head><body>${read(file)}</body></html>`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(160);
  await page.screenshot({ path: out, omitBackground: true });
  await context.close();
  console.log('PNG :', path.relative(ROOT, out));
}

async function renderHtml(html, out, width, height) {
  const context = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForFunction(() => [...document.images].every((img) => img.complete && img.naturalWidth > 0));
  await page.waitForTimeout(350);
  await page.screenshot({ path: out });
  await context.close();
  console.log('PNG :', path.relative(ROOT, out));
}

/* ------------------------------------------------------------------ */
/*  Exports PNG                                                        */
/* ------------------------------------------------------------------ */

for (const size of [1024, 512, 256, 192, 128, 64, 48, 32, 24, 16]) {
  await renderSvg('logo-app.svg', path.join(PNG, `atelier3d-icone-${size}.png`), size, size);
}
await renderSvg('logo-horizontal.svg', path.join(PNG, 'atelier3d-logo-horizontal-clair.png'), 1436, 504);
await renderSvg('logo-horizontal-inverse.svg', path.join(PNG, 'atelier3d-logo-horizontal-sombre.png'), 1436, 504);
await renderSvg('logo-marque.svg', path.join(PNG, 'atelier3d-marque.png'), 1024, 1024);
for (const size of [16, 24, 32, 48, 64, 128, 256]) {
  await renderSvg('logo-marque.svg', path.join(PNG, `atelier3d-marque-${size}.png`), size, size);
}

// Icônes web prêtes à l’emploi
fs.copyFileSync(path.join(PNG, 'atelier3d-icone-192.png'), path.join(ROOT, 'public', 'icone-192.png'));

/* ------------------------------------------------------------------ */
/*  Bannière README                                                    */
/* ------------------------------------------------------------------ */

const bannerHtml = `<!doctype html><html><head><meta charset="utf-8"><style>
  *{box-sizing:border-box}
  html,body{margin:0;width:1600px;height:560px;overflow:hidden}
  body{
    position:relative;display:flex;align-items:center;justify-content:center;
    background:
      radial-gradient(800px 420px at 82% 0%,rgba(232,111,66,.12),transparent 65%),
      radial-gradient(720px 420px at 10% 100%,rgba(127,184,162,.16),transparent 65%),
      linear-gradient(150deg,#fbf8f2 0%,#f1ece2 100%);
    font-family:'Manrope Board',sans-serif;
  }
  body::before{content:'';position:absolute;inset:0;background-image:radial-gradient(rgba(20,35,30,.09) .8px,transparent .9px);background-size:19px 19px;opacity:.35;-webkit-mask-image:radial-gradient(70% 80% at 50% 50%,#000,transparent 100%);mask-image:radial-gradient(70% 80% at 50% 50%,#000,transparent 100%)}
  .halo{position:absolute;width:720px;height:420px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.8),transparent 67%)}
  .logo{position:relative;z-index:1;width:790px;display:block;filter:drop-shadow(0 24px 28px rgba(60,38,18,.12))}
  .frame{position:absolute;inset:22px;border:1px solid rgba(20,35,30,.08);border-radius:26px}
  .corner{position:absolute;right:44px;top:40px;font:500 10px 'Plex Board',monospace;letter-spacing:.16em;color:#9a7a68;text-transform:uppercase;z-index:2}
  .dots{position:absolute;left:44px;bottom:38px;display:flex;gap:6px;z-index:2}
  .dots i{display:block;width:7px;height:7px;border-radius:50%}
  .dots i:nth-child(1){background:#14231e}.dots i:nth-child(2){background:#e86f42}.dots i:nth-child(3){background:#ffc491}.dots i:nth-child(4){background:#79b49d}
</style></head><body>
  <div class="halo"></div><div class="frame"></div>
  <div class="corner">Identité visuelle · 2026</div>
  <img class="logo" src="${svgDataUri('logo-horizontal.svg')}" alt="Atelier 3D">
  <div class="dots"><i></i><i></i><i></i><i></i></div>
</body></html>`;
await renderHtml(bannerHtml, path.join(BRAND, 'logo-banniere.png'), 1600, 560);

/* ------------------------------------------------------------------ */
/*  Planche d’identité                                                 */
/* ------------------------------------------------------------------ */

const boardHtml = `<!doctype html><html lang="fr"><head><meta charset="utf-8"><style>
  ${BOARD_FONTS}
  *{box-sizing:border-box}
  html,body{margin:0;width:1800px;height:1400px;overflow:hidden}
  body{
    position:relative;
    background:
      radial-gradient(1050px 560px at 86% -12%,#fffaf2 0%,transparent 62%),
      radial-gradient(900px 520px at -5% 105%,rgba(232,111,66,.09),transparent 62%),
      #f3f0e9;
    font-family:'Manrope Board',sans-serif;color:#14231e;
  }
  body::before{content:'';position:absolute;inset:0;background-image:radial-gradient(rgba(20,35,30,.075) .8px,transparent .9px);background-size:18px 18px;opacity:.36;-webkit-mask-image:linear-gradient(135deg,#000 0%,transparent 45%,transparent 70%,#000 100%);mask-image:linear-gradient(135deg,#000 0%,transparent 45%,transparent 70%,#000 100%);pointer-events:none}
  .board{position:relative;z-index:1;height:100%;padding:50px 64px 34px;display:flex;flex-direction:column;gap:22px}
  .head{display:flex;align-items:flex-end;justify-content:space-between;gap:60px;flex:none}
  .eyebrow{display:flex;align-items:center;gap:11px;font-family:'Plex Board',monospace;font-size:11px;font-weight:500;letter-spacing:.16em;text-transform:uppercase;color:#9b5e45}
  .eyebrow .dot{width:8px;height:8px;border-radius:50%;background:#e86f42;box-shadow:0 0 0 4px rgba(232,111,66,.15)}
  .eyebrow .sep{color:#c4b8a9}
  h1{margin:17px 0 0;font-family:'Bricolage Board',sans-serif;font-size:78px;line-height:.95;font-weight:650;letter-spacing:-.045em;color:#14231e}
  h1 em{font-style:normal;color:#e06337}
  .head-right{width:480px;padding-bottom:5px;flex:none}
  .head-right p{margin:0 0 14px;font-size:17px;line-height:1.58;font-weight:500;color:#5f6c64}
  .chips{display:flex;gap:8px;flex-wrap:wrap}
  .chips span{padding:6px 10px;border:1px solid #d9d0c3;border-radius:999px;background:rgba(255,253,249,.62);font-family:'Plex Board',monospace;font-size:8.5px;letter-spacing:.12em;text-transform:uppercase;color:#53645b}
  .showcase{display:grid;grid-template-columns:1.3fr .7fr;gap:22px;height:496px;flex:none}
  .card{position:relative;display:flex;align-items:center;justify-content:center;overflow:hidden;border-radius:32px}
  .card-dark{background:linear-gradient(150deg,#203c32 0%,#14261f 48%,#0a1411 100%);box-shadow:0 34px 64px -38px rgba(10,23,18,.64)}
  .hero .rings{position:absolute;right:-170px;top:-190px;width:650px;height:650px;border-radius:50%;border:1px solid rgba(255,255,255,.06);box-shadow:0 0 0 70px rgba(255,255,255,.022),0 0 0 140px rgba(255,255,255,.015)}
  .hero .glow{position:absolute;left:4%;top:16%;width:560px;height:560px;border-radius:50%;background:radial-gradient(circle,rgba(232,111,66,.23),transparent 65%)}
  .card-label{position:absolute;left:29px;top:26px;z-index:2;font-family:'Plex Board',monospace;font-size:9.5px;font-weight:500;letter-spacing:.15em;text-transform:uppercase;color:#94aa9e}
  .hero-logo{position:relative;z-index:2;display:block;width:76%;max-width:820px;margin-top:6px;filter:drop-shadow(0 18px 22px rgba(0,0,0,.2))}
  .card-meta{position:absolute;left:29px;bottom:23px;z-index:2;font-size:11.5px;font-weight:500;color:#8da297}
  .card-icon{background:radial-gradient(circle at 50% 34%,#fffdf9,#f0ebe1);border:1px solid #e3dcd0;box-shadow:0 22px 52px -38px rgba(20,35,30,.3)}
  .card-icon .card-label{color:#a17b69}
  .card-icon .card-meta{left:28px;color:#8c9188}
  .icon-stage{width:286px;height:286px;margin-top:6px}
  .icon-stage img{display:block;width:100%;height:100%;filter:drop-shadow(0 26px 30px rgba(8,18,14,.3))}
  .icon-sizes{position:absolute;right:26px;bottom:22px;display:flex;align-items:center;gap:9px}
  .icon-sizes img{display:block;width:42px;height:42px;filter:drop-shadow(0 7px 8px rgba(8,18,14,.24))}
  .icon-sizes img.small{width:28px;height:28px}
  .icon-sizes span{margin-left:3px;font-family:'Plex Board',monospace;font-size:8.5px;letter-spacing:.05em;color:#969b91;white-space:nowrap}
  .middle{display:grid;grid-template-columns:1.12fr .82fr 1fr;gap:22px;height:294px;flex:none}
  .card-light{background:#fffdf9;border:1px solid #e4ddd1;box-shadow:0 22px 48px -38px rgba(20,35,30,.26)}
  .card-light .card-label{color:#a57b67}
  .card-light img{width:79%;display:block;margin-top:8px}
  .card-mark{background:linear-gradient(150deg,#f8d8c5 0%,#f3bc9f 56%,#eda982 100%);border:1px solid #f0cbb7;box-shadow:0 22px 48px -38px rgba(120,55,25,.4)}
  .card-mark::before{content:'';position:absolute;width:230px;height:230px;border-radius:50%;background:radial-gradient(circle,rgba(255,255,255,.42),transparent 67%)}
  .card-mark .card-label{color:#8d4d33}
  .card-mark img{position:relative;z-index:1;height:184px;width:auto;display:block;margin-top:8px;filter:drop-shadow(0 20px 18px rgba(112,45,20,.3))}
  .card-construction{display:flex;flex-direction:column;align-items:stretch;justify-content:flex-start;gap:13px;padding:25px 27px;background:rgba(255,253,249,.82);border:1px solid #e4ddd1;box-shadow:0 22px 48px -38px rgba(20,35,30,.25)}
  .card-construction .card-label{position:static;margin-bottom:1px;color:#a57b67}
  .concept-list{display:flex;flex-direction:column;gap:12px}
  .concept-list>div{display:flex;align-items:flex-start;gap:12px}
  .concept-list strong{flex:none;margin-top:2px;padding:4px 6px;border-radius:6px;background:#fbe8dd;color:#c85b32;font-family:'Plex Board',monospace;font-size:8.5px;font-weight:500;line-height:1;letter-spacing:.04em}
  .concept-list span{font-size:12px;line-height:1.5;font-weight:500;color:#6a756d}
  .concept-list b{color:#22352d;font-weight:700}
  .bottom{display:grid;grid-template-columns:1.05fr 1fr;gap:22px;height:220px;flex:none}
  .card-plain{display:flex;flex-direction:column;gap:14px;padding:22px 27px;border:1px solid #e4ddd1;border-radius:28px;background:rgba(255,253,249,.67)}
  .card-label.dark-label{position:static;font-size:9px;color:#a57b67}
  .swatches{display:flex;flex:1;gap:13px;align-items:stretch}
  .swatch{display:flex;flex:1;flex-direction:column;min-width:0}
  .swatch i{display:block;height:70px;border:1px solid rgba(20,35,30,.07);border-radius:14px;box-shadow:inset 0 1px 0 rgba(255,255,255,.24)}
  .swatch b{margin-top:7px;font-size:11.5px;font-weight:700;color:#2e4037;white-space:nowrap}
  .swatch small{font-family:'Plex Board',monospace;font-size:8.5px;font-weight:500;color:#93978e;letter-spacing:-.01em}
  .typo-grid{display:grid;grid-template-columns:1.12fr 1fr 1fr;gap:14px;align-items:center;flex:1}
  .typo-grid>div{display:flex;align-items:center;gap:9px;min-width:0}
  .aa{font-family:'Bricolage Board',sans-serif;font-size:56px;font-weight:650;line-height:1;letter-spacing:-.045em;color:#14231e}
  .body-sample{font-family:'Manrope Board',sans-serif;font-size:46px;font-weight:650;line-height:1;color:#223a30}
  .mono-sample{font-family:'Plex Board',monospace;font-size:40px;font-weight:500;line-height:1;color:#223a30}
  .typo-grid b{display:block;font-size:10.5px;font-weight:700;line-height:1.3;color:#2e4037;white-space:nowrap}
  .typo-grid small{display:block;margin-top:3px;font-size:9.5px;font-weight:500;line-height:1.35;color:#8d938a}
  .foot{display:flex;justify-content:space-between;align-items:center;flex:none;margin-top:auto;padding-top:14px;border-top:1px solid #dcd4c8;font-family:'Plex Board',monospace;font-size:8.5px;font-weight:500;letter-spacing:.12em;text-transform:uppercase;color:#969990}
</style></head><body>
  <div class="board">
    <header class="head">
      <div>
        <div class="eyebrow"><span class="dot"></span>Atelier 3D<span class="sep">/</span>Identité visuelle<span class="sep">/</span>2026</div>
        <h1>Le <em>A stratifié.</em></h1>
      </div>
      <div class="head-right">
        <p>Un monogramme en volume, dont les stries horizontales évoquent les couches d’une impression 3D. Chaleureux comme la terre cuite, précis comme un atelier.</p>
        <div class="chips"><span>Atelier</span><span>Matière</span><span>Précision</span><span>Volume</span></div>
      </div>
    </header>

    <section class="showcase">
      <article class="card card-dark hero">
        <div class="glow"></div><div class="rings"></div>
        <span class="card-label">01 — Logo horizontal · fond sombre</span>
        <img class="hero-logo" src="${svgDataUri('logo-horizontal-inverse.svg')}" alt="Logo Atelier 3D version sombre">
        <span class="card-meta">Symbole « A stratifié » + signature Bricolage Grotesque</span>
      </article>
      <article class="card card-icon">
        <span class="card-label">02 — Icône d’application</span>
        <div class="icon-stage"><img src="${svgDataUri('logo-app.svg')}" alt="Icône Atelier 3D"></div>
        <div class="icon-sizes"><img src="${svgDataUri('logo-app.svg')}" alt=""><img class="small" src="${svgDataUri('logo-app.svg')}" alt=""><span>42 / 28 px</span></div>
        <span class="card-meta">Lisible dès 32 px</span>
      </article>
    </section>

    <section class="middle">
      <article class="card card-light">
        <span class="card-label">03 — Logo horizontal · fonds clairs</span>
        <img src="${svgDataUri('logo-horizontal.svg')}" alt="Logo Atelier 3D version claire">
      </article>
      <article class="card card-mark">
        <span class="card-label">04 — Symbole seul</span>
        <img src="${svgDataUri('logo-marque.svg')}" alt="Symbole Atelier 3D">
      </article>
      <article class="card card-construction">
        <span class="card-label">Le geste</span>
        <div class="concept-list">
          <div><strong>01</strong><span><b>Un A.</b> L’initiale de l’atelier, reconnaissable au premier regard.</span></div>
          <div><strong>02</strong><span><b>18 stries.</b> La matière est construite couche par couche, comme une impression 3D.</span></div>
          <div><strong>03</strong><span><b>Un relief.</b> L’extrusion terre cuite projette le monogramme dans le volume.</span></div>
        </div>
      </article>
    </section>

    <section class="bottom">
      <article class="card-plain">
        <span class="card-label dark-label">Palette</span>
        <div class="swatches">
          <div class="swatch"><i style="background:#14231e"></i><b>Forêt</b><small>#14231E</small></div>
          <div class="swatch"><i style="background:#e86f42"></i><b>Terre cuite</b><small>#E86F42</small></div>
          <div class="swatch"><i style="background:#ffc491"></i><b>Pêche</b><small>#FFC491</small></div>
          <div class="swatch"><i style="background:#f7f1e6"></i><b>Craie</b><small>#F7F1E6</small></div>
          <div class="swatch"><i style="background:#79b49d"></i><b>Céladon</b><small>#79B49D</small></div>
        </div>
      </article>
      <article class="card-plain">
        <span class="card-label dark-label">Typographies</span>
        <div class="typo-grid">
          <div><span class="aa">Aa</span><div><b>Bricolage Grotesque</b><small>Signature & titres · 650</small></div></div>
          <div><span class="body-sample">Aa</span><div><b>Manrope</b><small>Textes & interface</small></div></div>
          <div><span class="mono-sample">Aa</span><div><b>IBM Plex Mono</b><small>Légendes & données</small></div></div>
        </div>
      </article>
    </section>

    <footer class="foot"><span>Atelier 3D — Bibliothèque d’impression</span><span>A stratifié · 18 stries · relief 22 × 18</span></footer>
  </div>
</body></html>`;
await renderHtml(boardHtml, path.join(BRAND, 'planche-identite.png'), 1800, 1400);

await browser.close();
console.log('Export terminé.');
