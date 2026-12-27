/**
 * Construit les icônes Windows .ico multi-tailles à partir des PNG exportés.
 * (Un .ico contient ici des PNG 32 bits : format pris en charge par Windows
 * depuis Vista, y compris pour les raccourcis, la barre des tâches et Explorer.)
 *
 *   node tools/generer-ico.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PNG_DIR = path.join(ROOT, 'branding', 'png');
const OUT_DIR = path.join(ROOT, 'branding', 'windows');
fs.mkdirSync(OUT_DIR, { recursive: true });

const SIZES = [16, 24, 32, 48, 64, 128, 256];
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function buildIco(images) {
  const headerSize = 6 + images.length * 16;
  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type ICON
  header.writeUInt16LE(images.length, 4);
  let offset = headerSize;
  const chunks = [];
  images.forEach(({ size, data }, index) => {
    if (!data.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error(`PNG invalide pour ${size}px`);
    const entry = 6 + index * 16;
    header.writeUInt8(size >= 256 ? 0 : size, entry);       // width (0 = 256)
    header.writeUInt8(size >= 256 ? 0 : size, entry + 1);   // height
    header.writeUInt8(0, entry + 2);                        // palette
    header.writeUInt8(0, entry + 3);                        // reserved
    header.writeUInt16LE(1, entry + 4);                     // color planes
    header.writeUInt16LE(32, entry + 6);                    // bits per pixel
    header.writeUInt32LE(data.length, entry + 8);           // size of PNG data
    header.writeUInt32LE(offset, entry + 12);               // offset
    chunks.push(data);
    offset += data.length;
  });
  return Buffer.concat([header, ...chunks]);
}

function generate(prefix, outFile) {
  const images = SIZES.map((size) => ({
    size,
    data: fs.readFileSync(path.join(PNG_DIR, `${prefix}-${size}.png`)),
  }));
  const ico = buildIco(images);
  fs.writeFileSync(outFile, ico);
  console.log(`${path.relative(ROOT, outFile)} — ${images.length} tailles (${SIZES.join(', ')} px), ${(ico.length / 1024).toFixed(1)} Ko`);
}

generate('atelier3d-icone', path.join(OUT_DIR, 'atelier3d.ico'));
generate('atelier3d-marque', path.join(OUT_DIR, 'atelier3d-marque.ico'));
