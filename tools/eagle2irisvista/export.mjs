import fs from 'node:fs';
import path from 'node:path';

function arg(name, fallback = '') {
  const idx = process.argv.indexOf(name);
  return idx >= 0 ? process.argv[idx + 1] : fallback;
}

const library = arg('--library');
const outDir = path.resolve(arg('--out', './out'));

if (!library) {
  console.error('Usage: node export.mjs --library <Eagle.library> --out ./out');
  process.exit(1);
}

const imagesDir = path.join(library, 'images');
if (!fs.existsSync(imagesDir)) {
  console.error('Not an Eagle library: missing images/');
  process.exit(1);
}

const rows = [];
const tags = new Set();

for (const folder of fs.readdirSync(imagesDir)) {
  const metaPath = path.join(imagesDir, folder, 'metadata.json');
  if (!fs.existsSync(metaPath)) continue;
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  const name = meta.name || folder;
  const ext = meta.ext || path.extname(meta.filePath || '').replace('.', '');
  const fileTags = Array.isArray(meta.tags) ? meta.tags : [];
  fileTags.forEach((t) => tags.add(String(t)));
  const localFile = fs.readdirSync(path.join(imagesDir, folder)).find((f) => f !== 'metadata.json');
  rows.push({
    id: meta.id || folder,
    filename: ext ? `${name}.${ext}` : name,
    tags: fileTags.join('|'),
    annotation: (meta.annotation || '').replaceAll('\n', ' '),
    localPath: localFile ? path.join(imagesDir, folder, localFile) : '',
  });
}

fs.mkdirSync(outDir, { recursive: true });
const csv = ['id,filename,tags,annotation,localPath', ...rows.map((r) =>
  [r.id, r.filename, r.tags, `"${r.annotation.replaceAll('"', '""')}"`, r.localPath].join(',')
)].join('\n');
fs.writeFileSync(path.join(outDir, 'manifest.csv'), csv);
fs.writeFileSync(path.join(outDir, 'tags.json'), JSON.stringify([...tags].sort(), null, 2));
console.log(`exported ${rows.length} items, ${tags.size} tags -> ${outDir}`);
