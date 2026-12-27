/**
 * Génère les modèles de démonstration livrés avec Atelier 3D.
 * Tous les fichiers sont créés de façon procédurale (aucune ressource externe).
 *
 *   npm run samples
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { zipSync, strToU8 } from 'fflate';
import {
  LatheGeometry,
  Vector2,
  Vector3,
  CatmullRomCurve3,
} from 'three';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const DECO = path.join(ROOT, 'echantillons', 'Décoration');
const ATELIER = path.join(ROOT, 'echantillons', 'Atelier');
fs.mkdirSync(DECO, { recursive: true });
fs.mkdirSync(ATELIER, { recursive: true });

/* ------------------------------------------------------------------ */
/*  Utilitaires géométriques                                           */
/* ------------------------------------------------------------------ */

class Mesh {
  constructor() {
    this.positions = [];
    this.triangles = [];
  }
  vertex(x, y, z) {
    this.positions.push([x, y, z]);
    return this.positions.length - 1;
  }
  tri(a, b, c) {
    this.triangles.push([a, b, c]);
  }
  addTriangleCoords(a, b, c) {
    const i = this.vertex(...a);
    this.vertex(...b);
    this.vertex(...c);
    this.tri(i, i + 1, i + 2);
  }
  merge(other) {
    const offset = this.positions.length;
    for (const p of other.positions) this.positions.push([...p]);
    for (const t of other.triangles) this.tri(t[0] + offset, t[1] + offset, t[2] + offset);
    return this;
  }
}

function faceNormal(a, b, c) {
  const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
  const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
  const nx = uy * vz - uz * vy;
  const ny = uz * vx - ux * vz;
  const nz = ux * vy - uy * vx;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function writeBinaryStl(file, mesh, header) {
  const count = mesh.triangles.length;
  const buf = Buffer.alloc(84 + count * 50);
  buf.write(header.slice(0, 79).padEnd(80, ' '), 0, 80, 'ascii');
  buf.writeUInt32LE(count, 80);
  let offset = 84;
  for (const [ia, ib, ic] of mesh.triangles) {
    const a = mesh.positions[ia], b = mesh.positions[ib], c = mesh.positions[ic];
    const n = faceNormal(a, b, c);
    for (const v of [n, a, b, c]) {
      buf.writeFloatLE(v[0], offset); buf.writeFloatLE(v[1], offset + 4); buf.writeFloatLE(v[2], offset + 8);
      offset += 12;
    }
    buf.writeUInt16LE(0, offset);
    offset += 2;
  }
  fs.writeFileSync(file, buf);
  return { triangles: count, bytes: buf.length };
}

function boxMesh(w, d, h, cx = 0, cy = 0, cz = 0) {
  const m = new Mesh();
  const hx = w / 2, hy = d / 2;
  const pts = [
    [cx - hx, cy - hy, cz], [cx + hx, cy - hy, cz], [cx + hx, cy + hy, cz], [cx - hx, cy + hy, cz],
    [cx - hx, cy - hy, cz + h], [cx + hx, cy - hy, cz + h], [cx + hx, cy + hy, cz + h], [cx - hx, cy + hy, cz + h],
  ];
  for (const p of pts) m.vertex(...p);
  const faces = [
    [0, 2, 1], [0, 3, 2], [4, 5, 6], [4, 6, 7],
    [0, 1, 5], [0, 5, 4], [1, 2, 6], [1, 6, 5],
    [2, 3, 7], [2, 7, 6], [3, 0, 4], [3, 4, 7],
  ];
  for (const f of faces) m.tri(...f);
  return m;
}

/** Extrude un polygone convexe (x,z), ordonnée trigonométriquement, sur une épaisseur y. */
function extrudeXZ(points, thickness) {
  const m = new Mesh();
  const n = points.length;
  const t = thickness / 2;
  let cx = 0, cz = 0;
  for (const [x, z] of points) { cx += x; cz += z; }
  cx /= n; cz /= n;
  const front = [], back = [];
  for (const [x, z] of points) {
    front.push(m.vertex(x, -t, z));
    back.push(m.vertex(x, t, z));
  }
  const cf = m.vertex(cx, -t, cz);
  const cb = m.vertex(cx, t, cz);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    m.tri(cf, front[i], front[j]);          // face avant (-y)
    m.tri(cb, back[j], back[i]);            // face arrière (+y)
    m.tri(front[i], back[i], back[j]);      // chant
    m.tri(front[i], back[j], front[j]);
  }
  return m;
}

/**
 * Extrude un polygone convexe 2D posé dans un plan (xy, yz ou xz) sur une
 * épaisseur donnée. L’orientation des faces est corrigée automatiquement
 * pour pointer vers l’extérieur (formes convexes).
 */
function extrudeConvex(points, plane, thickness) {
  const m = new Mesh();
  const n = points.length;
  const half = thickness / 2;
  const place = (point, offset) => {
    if (plane === 'xy') return [point[0], point[1], offset];
    if (plane === 'yz') return [offset, point[0], point[1]];
    return [point[0], offset, point[1]];
  };
  let cx = 0, cy = 0;
  for (const [a, b] of points) { cx += a; cy += b; }
  cx /= n; cy /= n;
  const front = [], back = [];
  for (const point of points) {
    front.push(m.vertex(...place(point, -half)));
    back.push(m.vertex(...place(point, half)));
  }
  const cf = m.vertex(...place([cx, cy], -half));
  const cb = m.vertex(...place([cx, cy], half));
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    m.tri(cf, front[i], front[j]);
    m.tri(cb, back[j], back[i]);
    m.tri(front[i], back[i], back[j]);
    m.tri(front[i], back[j], front[j]);
  }
  // Corrige l’orientation vers l’extérieur.
  const centroid = [0, 0, 0];
  for (const p of m.positions) { centroid[0] += p[0]; centroid[1] += p[1]; centroid[2] += p[2]; }
  centroid[0] /= m.positions.length; centroid[1] /= m.positions.length; centroid[2] /= m.positions.length;
  m.triangles = m.triangles.map(([ia, ib, ic]) => {
    const a = m.positions[ia], b = m.positions[ib], c = m.positions[ic];
    const nrm = faceNormal(a, b, c);
    const fx = (a[0] + b[0] + c[0]) / 3 - centroid[0];
    const fy = (a[1] + b[1] + c[1]) / 3 - centroid[1];
    const fz = (a[2] + b[2] + c[2]) / 3 - centroid[2];
    return nrm[0] * fx + nrm[1] * fy + nrm[2] * fz < 0 ? [ia, ic, ib] : [ia, ib, ic];
  });
  return m;
}

function rotateTranslate(mesh, { rx = 0, ry = 0, rz = 0, tx = 0, ty = 0, tz = 0 } = {}) {
  const cosX = Math.cos(rx), sinX = Math.sin(rx);
  const cosY = Math.cos(ry), sinY = Math.sin(ry);
  const cosZ = Math.cos(rz), sinZ = Math.sin(rz);
  for (const p of mesh.positions) {
    let [x, y, z] = p;
    // X
    let y1 = y * cosX - z * sinX, z1 = y * sinX + z * cosX;
    // Y
    let x2 = x * cosY + z1 * sinY, z2 = -x * sinY + z1 * cosY;
    // Z
    let x3 = x2 * cosZ - y1 * sinZ, y3 = x2 * sinZ + y1 * cosZ;
    p[0] = x3 + tx; p[1] = y3 + ty; p[2] = z2 + tz;
  }
  return mesh;
}

/* ------------------------------------------------------------------ */
/*  1. Vase spirale — STL binaire (paroi double, fond fermé)           */
/* ------------------------------------------------------------------ */

function buildVase() {
  const I = 144;            // segments angulaires
  const J = 76;             // anneaux extérieurs
  const K = 68;             // anneaux intérieurs
  const H = 124;
  const thickness = 2.4;
  const floorZ = 5;
  const mesh = new Mesh();

  const radiusOuter = (u, v) => {
    const profile =
      21.5 +
      2.5 * v +
      23.5 * Math.pow(Math.sin(Math.PI * Math.pow(v, 0.9)), 1.22) +
      3.8 * Math.pow(v, 7);
    const amplitude = 0.045 + 0.045 * Math.sin(Math.PI * v);
    const flutes = Math.cos(6 * u - 8.6 * v + 0.5);
    return profile * (1 + amplitude * flutes);
  };
  const point = (u, v, inner = false) => {
    const r = Math.max(radiusOuter(u, v) - (inner ? thickness : 0), 2.2);
    return [r * Math.cos(u), r * Math.sin(u), H * v];
  };

  // Paroi extérieure
  for (let j = 0; j <= J; j++) {
    const v = j / J;
    for (let i = 0; i < I; i++) mesh.vertex(...point((i / I) * Math.PI * 2, v));
  }
  const outerCount = (J + 1) * I;
  // Paroi intérieure
  const vFloor = floorZ / H;
  for (let k = 0; k <= K; k++) {
    const v = vFloor + (1 - vFloor) * (k / K);
    for (let i = 0; i < I; i++) mesh.vertex(...point((i / I) * Math.PI * 2, v, true));
  }
  const innerIndex = (k, i) => outerCount + k * I + ((i + I) % I);

  for (let j = 0; j < J; j++) {
    for (let i = 0; i < I; i++) {
      const A = j * I + i, B = j * I + (i + 1) % I;
      const D = (j + 1) * I + i, C = (j + 1) * I + (i + 1) % I;
      mesh.tri(A, B, D); mesh.tri(B, C, D);
    }
  }
  for (let k = 0; k < K; k++) {
    for (let i = 0; i < I; i++) {
      const A = innerIndex(k, i), B = innerIndex(k, (i + 1) % I);
      const D = innerIndex(k + 1, i), C = innerIndex(k + 1, (i + 1) % I);
      mesh.tri(A, D, B); mesh.tri(B, D, C);
    }
  }
  // Rebord supérieur
  const topOuter = J * I, topInnerBase = outerCount + K * I;
  for (let i = 0; i < I; i++) {
    const oi = topOuter + i, oi1 = topOuter + ((i + 1) % I);
    const ii = topInnerBase + i, ii1 = topInnerBase + ((i + 1) % I);
    mesh.tri(oi, oi1, ii1); mesh.tri(oi, ii1, ii);
  }
  // Dessous extérieur (orienté vers -Z)
  const cBottom = mesh.vertex(0, 0, 0);
  for (let i = 0; i < I; i++) {
    mesh.tri(cBottom, (i + 1) % I, i);
  }
  // Fond intérieur (orienté vers +Z)
  const cFloor = mesh.vertex(0, 0, floorZ);
  for (let i = 0; i < I; i++) {
    mesh.tri(cFloor, innerIndex(0, i), innerIndex(0, (i + 1) % I));
  }
  return mesh;
}

/* ------------------------------------------------------------------ */
/*  2. Support téléphone — STL binaire                                 */
/* ------------------------------------------------------------------ */

function buildPhoneStand() {
  const stand = new Mesh();
  // Socle à coins arrondis (92 × 94 × 6 mm)
  const w = 92, d = 94, r = 13, steps = 7;
  const basePts = [];
  const corners = [
    [w / 2 - r, d / 2 - r, 0],
    [-w / 2 + r, d / 2 - r, Math.PI / 2],
    [-w / 2 + r, -d / 2 + r, Math.PI],
    [w / 2 - r, -d / 2 + r, (3 * Math.PI) / 2],
  ];
  for (const [cx, cy, start] of corners) {
    for (let i = 0; i <= steps; i++) {
      const a = start + (i / steps) * (Math.PI / 2);
      basePts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
  }
  stand.merge(extrudeConvex(basePts, 'xy', 6));
  // Butée avant profilée en coin doux, qui retient le téléphone
  const lipPts = [[-46.5, 5.4], [-24.5, 5.4], [-24.5, 8.2], [-40.5, 23.5], [-46.5, 23.5]];
  const lip = extrudeConvex(lipPts, 'yz', 76);
  stand.merge(lip);
  // Dossier incliné à 15°, sommet chanfreiné
  const tilt = (-15 * Math.PI) / 180;
  const backPts = [
    [-41, 0], [41, 0], [41, 56], [23, 89], [-23, 89], [-41, 56],
  ];
  const back = extrudeXZ(backPts, 7.5);
  rotateTranslate(back, { rx: tilt, ty: 20.5, tz: 5.6 });
  stand.merge(back);
  return stand;
}

/* ------------------------------------------------------------------ */
/*  3. Engrenage 18 dents — 3MF                                        */
/* ------------------------------------------------------------------ */

function buildGearMesh() {
  const teeth = 18;
  const pitch = (Math.PI * 2) / teeth;
  const rootR = 27.5, tipR = 35.5, bore = 8.2, thickness = 10;
  const angles = [];
  for (let k = 0; k < teeth; k++) {
    const c = k * pitch;
    for (const rel of [-0.5, -0.3, -0.17, 0, 0.17, 0.3]) angles.push(c + rel * pitch);
  }
  const m = angles.length;
  const radius = (angle) => {
    let phi = ((angle + pitch / 2) % pitch + pitch) % pitch - pitch / 2;
    const a = Math.abs(phi);
    const tipHalf = 0.17 * pitch, rootHalf = 0.3 * pitch;
    if (a <= tipHalf) return tipR;
    if (a >= rootHalf) return rootR;
    return tipR + ((a - tipHalf) / (rootHalf - tipHalf)) * (rootR - tipR);
  };
  const outer = [], inner = [], outerTop = [], innerTop = [];
  for (let i = 0; i < m; i++) {
    const a = angles[i];
    const xo = radius(a) * Math.cos(a), yo = radius(a) * Math.sin(a);
    const xi = bore * Math.cos(a), yi = bore * Math.sin(a);
    outer.push([xo, yo, 0]); outerTop.push([xo, yo, thickness]);
    inner.push([xi, yi, 0]); innerTop.push([xi, yi, thickness]);
  }
  const gear = new Mesh();
  const triCoords = (a, b, c) => gear.addTriangleCoords(a, b, c);
  for (let i = 0; i < m; i++) {
    const j = (i + 1) % m;
    // Dessus (+Z)
    triCoords(outerTop[i], outerTop[j], innerTop[j]);
    triCoords(outerTop[i], innerTop[j], innerTop[i]);
    // Dessous (-Z)
    triCoords(outer[i], inner[j], outer[j]);
    triCoords(outer[i], inner[i], inner[j]);
    // Flanc extérieur
    triCoords(outer[i], outer[j], outerTop[i]);
    triCoords(outer[j], outerTop[j], outerTop[i]);
    // Alésage
    triCoords(inner[i], innerTop[i], inner[j]);
    triCoords(inner[j], innerTop[i], innerTop[j]);
  }
  return gear;
}

function buildGear3mf() {
  const mesh = buildGearMesh();
  const vertices = mesh.positions
    .map(([x, y, z]) => `<vertex x="${x.toFixed(4)}" y="${y.toFixed(4)}" z="${z.toFixed(4)}"/>`)
    .join('');
  const triangles = mesh.triangles
    .map(([a, b, c]) => `<triangle v1="${a}" v2="${b}" v3="${c}"/>`)
    .join('');
  const model = `<?xml version="1.0" encoding="UTF-8"?>
<model unit="millimeter" xml:lang="fr-FR" xmlns="http://schemas.microsoft.com/3dmanufacturing/core/2015/02">
 <metadata name="Title">Engrenage 18 dents</metadata>
 <metadata name="Designer">Atelier 3D</metadata>
 <metadata name="Application">Atelier 3D</metadata>
 <resources>
  <object id="1" type="model" name="Engrenage 18 dents">
   <mesh>
    <vertices>${vertices}</vertices>
    <triangles>${triangles}</triangles>
   </mesh>
  </object>
 </resources>
 <build><item objectid="1"/></build>
</model>`;
  const contentTypes = `<?xml version="1.0" encoding="UTF-8"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/>
</Types>`;
  const rels = `<?xml version="1.0" encoding="UTF-8"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
 <Relationship Target="/3D/3dmodel.model" Id="rel0" Type="http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel"/>
</Relationships>`;
  const zip = zipSync({
    '[Content_Types].xml': strToU8(contentTypes),
    '_rels/.rels': strToU8(rels),
    '3D/3dmodel.model': strToU8(model),
  }, { level: 6 });
  return { zip, triangles: mesh.triangles.length, vertices: mesh.positions.length };
}

/* ------------------------------------------------------------------ */
/*  4. Sapin facetté — PLY ASCII (sommets dupliqués = facettes nettes) */
/* ------------------------------------------------------------------ */

function buildTreeMesh() {
  const mesh = new Mesh();
  // Tronc octogonal
  const trunkSides = 8, trunkR = 5.2, trunkTop = 4.4, trunkH = 16;
  const ringBottom = [];
  for (let i = 0; i < trunkSides; i++) {
    const a = (i / trunkSides) * Math.PI * 2;
    ringBottom.push(mesh.vertex(trunkR * Math.cos(a), trunkR * Math.sin(a), 0));
  }
  const ringTrunkTop = [];
  for (let i = 0; i < trunkSides; i++) {
    const a = (i / trunkSides) * Math.PI * 2;
    ringTrunkTop.push(mesh.vertex(trunkTop * Math.cos(a), trunkTop * Math.sin(a), trunkH));
  }
  const cTrunkBottom = mesh.vertex(0, 0, 0), cTrunkTop = mesh.vertex(0, 0, trunkH);
  for (let i = 0; i < trunkSides; i++) {
    const j = (i + 1) % trunkSides;
    mesh.tri(ringBottom[i], ringBottom[j], ringTrunkTop[i]);
    mesh.tri(ringBottom[j], ringTrunkTop[j], ringTrunkTop[i]);
    mesh.tri(cTrunkBottom, ringBottom[j], ringBottom[i]);
    mesh.tri(cTrunkTop, ringTrunkTop[i], ringTrunkTop[j]);
  }
  // Quatre étages de feuillage
  const tiers = [
    { z0: 13, h: 29, r: 30, rot: 0.2, sides: 9 },
    { z0: 29, h: 27, r: 24.5, rot: 0.0, sides: 9 },
    { z0: 44, h: 25, r: 19, rot: 0.22, sides: 9 },
    { z0: 58, h: 23, r: 13.5, rot: 0.05, sides: 8 },
  ];
  for (const t of tiers) {
    const ring = [];
    for (let i = 0; i < t.sides; i++) {
      const a = t.rot + (i / t.sides) * Math.PI * 2;
      const wobble = 1 + 0.055 * Math.sin(i * 2.7 + t.z0);
      ring.push(mesh.vertex(t.r * wobble * Math.cos(a), t.r * wobble * Math.sin(a), t.z0));
    }
    // Léger décalage du sommet pour un aspect organique
    const apex = mesh.vertex(0.8 * Math.sin(t.z0), 0.5 * Math.cos(t.z0), t.z0 + t.h);
    const center = mesh.vertex(0, 0, t.z0);
    for (let i = 0; i < t.sides; i++) {
      const j = (i + 1) % t.sides;
      mesh.tri(ring[i], ring[j], apex);
      mesh.tri(center, ring[j], ring[i]);
    }
  }
  // Étoile facettée en haut (bipyramide à 10 branches, plan XZ)
  const starCenterZ = 88.5, outerR = 11.2, innerR = 4.6, depth = 4.2;
  const frontY = -depth, backY = depth;
  const starPts = [];
  for (let i = 0; i < 10; i++) {
    const a = Math.PI / 2 + (i / 10) * Math.PI * 2;
    const r = i % 2 === 0 ? outerR : innerR;
    starPts.push([r * Math.cos(a), starCenterZ + r * Math.sin(a)]);
  }
  const frontCenter = mesh.vertex(0, frontY, starCenterZ);
  const backCenter = mesh.vertex(0, backY, starCenterZ);
  const starFront = starPts.map(([x, z]) => mesh.vertex(x, frontY, z));
  const starBack = starPts.map(([x, z]) => mesh.vertex(x, backY, z));
  for (let i = 0; i < 10; i++) {
    const j = (i + 1) % 10;
    // face avant (-Y) : vue depuis -Y, le plan (x,z) trigonométrique est direct
    mesh.tri(starFront[i], starFront[j], frontCenter);
    mesh.tri(starBack[i], backCenter, starBack[j]);
    // chant
    mesh.tri(starFront[i], starBack[i], starBack[j]);
    mesh.tri(starFront[i], starBack[j], starFront[j]);
  }
  return mesh;
}

function writeAsciiPly(file, mesh) {
  const lines = [
    'ply', 'format ascii 1.0', 'comment Atelier 3D - Sapin facette',
    `element vertex ${mesh.positions.length}`,
    'property float x', 'property float y', 'property float z',
    `element face ${mesh.triangles.length}`,
    'property list uchar int vertex_indices', 'end_header',
  ];
  for (const [x, y, z] of mesh.positions) lines.push(`${x.toFixed(4)} ${y.toFixed(4)} ${z.toFixed(4)}`);
  for (const [a, b, c] of mesh.triangles) lines.push(`3 ${a} ${b} ${c}`);
  const text = lines.join('\n') + '\n';
  fs.writeFileSync(file, text, 'utf8');
  return { triangles: mesh.triangles.length, vertices: mesh.positions.length, bytes: Buffer.byteLength(text) };
}

/* ------------------------------------------------------------------ */
/*  5. Cristal facetté — OBJ avec normales par facette                 */
/* ------------------------------------------------------------------ */

function buildCrystalObj() {
  const N = 10;
  const step = (Math.PI * 2) / N;
  const rings = [
    { z: 16, r: 12.0, offset: 0 },   // bas de la pavillon
    { z: 32, r: 22.0, offset: 1 },   // ceinture
    { z: 38, r: 18.5, offset: 0 },
    { z: 45, r: 12.0, offset: 1 },
    { z: 52, r: 4.5, offset: 0 },    // table
  ];
  const ringPoint = (ring, i) => {
    const a = (i + ring.offset * 0.5) * step;
    return [ring.r * Math.cos(a), ring.r * Math.sin(a), ring.z];
  };
  const triangles = [];
  const add = (a, b, c) => triangles.push([a, b, c]);

  // De bas en haut : le profil du bas vers le haut donne des normales extérieures.
  const lower = { z: 16, r: 12, offset: 0 };
  for (let r = 0; r < rings.length - 1; r++) {
    const low = rings[r], up = rings[r + 1];
    for (let i = 0; i < N; i++) {
      const i1 = (i + 1) % N;
      if (up.offset === low.offset) {
        add(ringPoint(low, i), ringPoint(low, i1), ringPoint(up, i1));
        add(ringPoint(low, i), ringPoint(up, i1), ringPoint(up, i));
      } else if (low.offset === 0 && up.offset === 1) {
        add(ringPoint(low, i), ringPoint(low, i1), ringPoint(up, i));
        add(ringPoint(low, i1), ringPoint(up, i1), ringPoint(up, i));
      } else {
        // low.offset = 1, up.offset = 0 : le sommet haut « en avance » est up[i+1]
        add(ringPoint(low, i), ringPoint(low, i1), ringPoint(up, i1));
        add(ringPoint(low, i1), ringPoint(up, (i + 2) % N), ringPoint(up, i1));
      }
    }
  }
  // Pointe inférieure (culet)
  const culet = [0, 0, 2.0];
  for (let i = 0; i < N; i++) {
    const i1 = (i + 1) % N;
    add(ringPoint(rings[0], i), culet, ringPoint(rings[0], i1));
  }
  // Table supérieure (facette plane)
  const table = rings[rings.length - 1];
  const tableCenter = [0, 0, table.z];
  for (let i = 0; i < N; i++) {
    const i1 = (i + 1) % N;
    add(tableCenter, ringPoint(table, i), ringPoint(table, i1));
  }
  // On vérifie l'orientation de chaque facette et on la retourne si nécessaire.
  // Pour une forme convexe, la normale doit pointer à l'extérieur.
  const centroid = [0, 0, 33];
  const orient = ([a, b, c]) => {
    const n = faceNormal(a, b, c);
    const cx = (a[0] + b[0] + c[0]) / 3 - centroid[0];
    const cy = (a[1] + b[1] + c[1]) / 3 - centroid[1];
    const cz = (a[2] + b[2] + c[2]) / 3 - centroid[2];
    if (n[0] * cx + n[1] * cy + n[2] * cz < 0) return [a, c, b];
    return [a, b, c];
  };
  const oriented = triangles.map(orient);

  // Écriture OBJ : sommets uniques + normales par facette.
  const vertexMap = new Map();
  const vertices = [];
  const vIndex = (p) => {
    const key = p.map((v) => v.toFixed(5)).join(',');
    if (!vertexMap.has(key)) {
      vertices.push(p);
      vertexMap.set(key, vertices.length);
    }
    return vertexMap.get(key);
  };
  let obj = '# Atelier 3D - Cristal facette\n# Unites : millimetres - axe Z vers le haut\n';
  obj += 'o Cristal_facette\n';
  const faceLines = [];
  for (const [a, b, c] of oriented) {
    const ia = vIndex(a), ib = vIndex(b), ic = vIndex(c);
    faceLines.push({ ia, ib, ic, n: faceNormal(a, b, c) });
  }
  for (const v of vertices) obj += `v ${v[0].toFixed(4)} ${v[1].toFixed(4)} ${v[2].toFixed(4)}\n`;
  for (const f of faceLines) obj += `vn ${f.n[0].toFixed(5)} ${f.n[1].toFixed(5)} ${f.n[2].toFixed(5)}\n`;
  let nIndex = 1;
  obj += 's off\n';
  for (const f of faceLines) {
    obj += `f ${f.ia}//${nIndex} ${f.ib}//${nIndex} ${f.ic}//${nIndex}\n`;
    nIndex++;
  }
  return { text: obj, triangles: oriented.length, vertices: vertices.length };
}

/* ------------------------------------------------------------------ */
/*  6. Pion d'échecs — GLB (surface de révolution lissée)              */
/* ------------------------------------------------------------------ */

function sampleCurve(points, samples) {
  const curve = new CatmullRomCurve3(points.map(([r, y]) => new Vector3(r, y, 0)), false, 'centripetal');
  const pts = curve.getPoints(samples).map((v) => new Vector2(Math.max(v.x, 0.001), v.y));
  // On retire les doublons trop proches
  const out = [];
  for (const p of pts) if (!out.length || out[out.length - 1].distanceTo(p) > 0.02) out.push(p);
  return out;
}

function buildPawnProfile() {
  const sections = [
    // socle
    [[0.02, 0], [15.0, 0.0], [18.2, 0.65], [19.6, 2.1], [19.6, 4.0], [18.2, 6.0], [15.3, 7.3]],
    // tige
    [[15.3, 7.3], [11.1, 10.4], [8.4, 15.2], [6.75, 22.0], [6.1, 29.2], [6.7, 32.7]],
    // collerette
    [[6.7, 32.7], [8.9, 33.4], [11.5, 34.3], [12.5, 35.8], [11.5, 37.4], [8.6, 38.6], [6.9, 40.2]],
    // raccord vers la tête
    [[6.9, 40.2], [6.45, 41.8], [6.78, 43.2]],
  ];
  const profile = [];
  for (const sec of sections) {
    const pts = sampleCurve(sec, 22);
    for (const p of pts) {
      if (!profile.length || profile[profile.length - 1].distanceTo(p) > 0.02) profile.push(p);
    }
  }
  // Tête sphérique
  const cy = 53.7, R = 12.5, yStart = 43.2;
  const steps = 34;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = yStart + (cy + R - yStart) * t;
    const dy = y - cy;
    const r = Math.sqrt(Math.max(R * R - dy * dy, 0));
    profile.push(new Vector2(Math.max(r, 0.001), y));
  }
  return profile;
}

function buildPawnGlb() {
  const profile = buildPawnProfile();
  const geo = new LatheGeometry(profile, 112);
  const nonIndexed = geo.index ? geo.toNonIndexed() : geo;
  if (!nonIndexed.getAttribute('normal')) nonIndexed.computeVertexNormals();
  const pos = nonIndexed.getAttribute('position');
  const nor = nonIndexed.getAttribute('normal');
  const positions = new Float32Array(pos.array);
  const normals = new Float32Array(nor.array);
  const posBuf = Buffer.from(positions.buffer, positions.byteOffset, positions.byteLength);
  const norBuf = Buffer.from(normals.buffer, normals.byteOffset, normals.byteLength);
  // Alignement 4 octets (déjà garanti par des Float32)
  const bin = Buffer.concat([posBuf, norBuf]);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (let i = 0; i < positions.length; i += 3) {
    for (let k = 0; k < 3; k++) {
      min[k] = Math.min(min[k], positions[i + k]);
      max[k] = Math.max(max[k], positions[i + k]);
    }
  }
  const gltf = {
    asset: { version: '2.0', generator: 'Atelier 3D — générateur d’échantillons' },
    scene: 0,
    scenes: [{ name: 'Scène', nodes: [0] }],
    nodes: [{ name: 'Pion d’échecs', mesh: 0 }],
    meshes: [{
      name: 'Pion',
      primitives: [{ attributes: { POSITION: 0, NORMAL: 1 }, material: 0, mode: 4 }],
    }],
    materials: [{
      name: 'Ivoire',
      pbrMetallicRoughness: { baseColorFactor: [0.91, 0.87, 0.81, 1], metallicFactor: 0.04, roughnessFactor: 0.5 },
      doubleSided: true,
    }],
    buffers: [{ byteLength: bin.length }],
    bufferViews: [
      { buffer: 0, byteOffset: 0, byteLength: posBuf.length, target: 34962 },
      { buffer: 0, byteOffset: posBuf.length, byteLength: norBuf.length, target: 34962 },
    ],
    accessors: [
      { bufferView: 0, componentType: 5126, count: positions.length / 3, type: 'VEC3', min, max },
      { bufferView: 1, componentType: 5126, count: normals.length / 3, type: 'VEC3' },
    ],
  };
  let jsonBuf = Buffer.from(JSON.stringify(gltf), 'utf8');
  while (jsonBuf.length % 4 !== 0) jsonBuf = Buffer.concat([jsonBuf, Buffer.from(' ')]);
  const total = 12 + 8 + jsonBuf.length + 8 + bin.length;
  const out = Buffer.alloc(total);
  out.write('glTF', 0, 4, 'ascii');
  out.writeUInt32LE(2, 4);
  out.writeUInt32LE(total, 8);
  out.writeUInt32LE(jsonBuf.length, 12);
  out.writeUInt32LE(0x4e4f534a, 16);
  jsonBuf.copy(out, 20);
  const binOffset = 20 + jsonBuf.length;
  out.writeUInt32LE(bin.length, binOffset);
  out.writeUInt32LE(0x004e4942, binOffset + 4);
  bin.copy(out, binOffset + 8);
  return { buffer: out, triangles: positions.length / 9, vertices: positions.length / 3 };
}

/* ------------------------------------------------------------------ */
/*  Exécution                                                          */
/* ------------------------------------------------------------------ */

const report = [];
const addReport = (file, info) => {
  report.push({ fichier: path.relative(ROOT, file), ...info });
};

{
  const file = path.join(DECO, 'Vase spirale.stl');
  const mesh = buildVase();
  addReport(file, { ...writeBinaryStl(file, mesh, 'Atelier 3D - Vase spirale - echantillon'), triangles: mesh.triangles.length });
}
{
  const file = path.join(ATELIER, 'Support téléphone.stl');
  const mesh = buildPhoneStand();
  addReport(file, { ...writeBinaryStl(file, mesh, 'Atelier 3D - Support telephone - echantillon'), triangles: mesh.triangles.length });
}
{
  const file = path.join(ATELIER, 'Engrenage 18 dents.3mf');
  const { zip, triangles, vertices } = buildGear3mf();
  fs.writeFileSync(file, zip);
  addReport(file, { triangles, vertices, bytes: zip.length });
}
{
  const file = path.join(DECO, 'Sapin facetté.ply');
  const mesh = buildTreeMesh();
  addReport(file, writeAsciiPly(file, mesh));
}
{
  const file = path.join(DECO, 'Cristal facetté.obj');
  const { text, triangles, vertices } = buildCrystalObj();
  fs.writeFileSync(file, text, 'utf8');
  addReport(file, { triangles, vertices, bytes: Buffer.byteLength(text) });
}
{
  const file = path.join(ATELIER, 'Pion d’échecs.glb');
  const { buffer, triangles, vertices } = buildPawnGlb();
  fs.writeFileSync(file, buffer);
  addReport(file, { triangles, vertices, bytes: buffer.length });
}

console.log('Modèles de démonstration générés :');
console.table(report.map((r) => ({ ...r, bytes: `${(r.bytes / 1024).toFixed(1)} Ko` })));

// Dates de modification légèrement échelonnées pour une bibliothèque réaliste
// (le vase, le plus récent, est ainsi mis en avant au premier lancement).
const hoursAgo = {
  'Vase spirale.stl': 0.25,
  'Sapin facetté.ply': 2,
  'Pion d’échecs.glb': 5,
  'Cristal facetté.obj': 26,
  'Support téléphone.stl': 50,
  'Engrenage 18 dents.3mf': 96,
};
const now = Date.now();
for (const r of report) {
  const name = path.basename(r.fichier);
  if (hoursAgo[name] === undefined) continue;
  const date = new Date(now - hoursAgo[name] * 3600 * 1000);
  fs.utimesSync(path.resolve(ROOT, r.fichier), date, date);
}
