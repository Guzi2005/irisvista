import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

function arg(name, fallback = '') {
  const idx = process.argv.indexOf(name);
  return idx >= 0 ? process.argv[idx + 1] : fallback;
}

const inFile = arg('--in');
const outDir = path.resolve(arg('--out', './out'));

if (!inFile) {
  console.error('Usage: node export.mjs --in images.json --out ./out');
  console.error('images.json: [{ ethnic, garment, region, imageId, kind, ext, url? }]');
  process.exit(1);
}

const rows = JSON.parse(fs.readFileSync(inFile, 'utf8'));
if (!Array.isArray(rows)) {
  console.error('images.json must be an array');
  process.exit(1);
}

function safe(part) {
  return String(part || '未标注').replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, '');
}

const lines = ['filename,kind,imageId,url'];
for (const row of rows) {
  const kind = row.kind === '局部' ? '局部' : '主图';
  const ext = String(row.ext || 'jpg').replace(/^\./, '');
  const filename = `${safe(row.ethnic)}_${safe(row.garment)}_${safe(row.region)}_${row.imageId}_${kind}.${ext}`;
  lines.push([filename, kind, row.imageId, row.url || ''].join(','));
}

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'download-manifest.csv'), lines.join('\n'));
const tagsSrc = path.join(path.dirname(fileURLToPath(import.meta.url)), 'tags.json');
const tagsDest = path.join(outDir, 'tags.json');
if (fs.existsSync(tagsSrc)) fs.copyFileSync(tagsSrc, tagsDest);
console.log(`named ${rows.length} files -> ${outDir}`);
