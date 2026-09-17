import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const publicDir = path.resolve('public');

const jobs = [
  { src: 'hero_bg.jpg.jpg', dest: 'hero_bg.webp', width: 1920, quality: 82 },
  { src: 'hero_bg_p2.jpg', dest: 'hero_bg_p2.webp', width: 1920, quality: 82 },
  { src: 'hero_bg_p3.jpg', dest: 'hero_bg_p3.webp', width: 1920, quality: 82 },
  { src: 'hero_bg_p4.jpg', dest: 'hero_bg_p4.webp', width: 1920, quality: 82 },
  { src: 'other_garments_bg.jpg', dest: 'other_garments_bg.webp', width: 1400, quality: 82 },
  { src: 'subject_bangdian.jpg', dest: 'subject_bangdian.webp', width: 1400, quality: 82 },
];

async function compressNamed(srcName, destName, width, quality) {
  const src = path.join(publicDir, srcName);
  const dest = path.join(publicDir, destName);
  if (!fs.existsSync(src)) {
    console.warn('skip missing', srcName);
    return;
  }
  const before = fs.statSync(src).size;
  await sharp(src)
    .rotate()
    .resize({ width, withoutEnlargement: true })
    .webp({ quality, effort: 4 })
    .toFile(dest);
  const after = fs.statSync(dest).size;
  console.log(`${srcName} ${(before / 1024).toFixed(0)}KB -> ${destName} ${(after / 1024).toFixed(0)}KB`);
}

async function compressByPrefix(prefix, destName, width, quality) {
  const file = fs.readdirSync(publicDir).find((name) => name.startsWith(prefix));
  if (!file) {
    console.warn('skip missing prefix', prefix);
    return;
  }
  await compressNamed(file, destName, width, quality);
}

async function main() {
  for (const job of jobs) {
    await compressNamed(job.src, job.dest, job.width, job.quality);
  }
  await compressByPrefix('百家衣', 'baijiayi.webp', 1400, 82);
  await compressByPrefix('The Soul of', 'saekdong.webp', 1400, 82);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
