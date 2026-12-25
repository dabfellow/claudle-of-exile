/** Turns the pictures from scripts/scenes.py into the small WebP files the game loads. node scripts/pack-scenes.mjs <folder of PNGs> */
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import sharp from 'sharp';
const from = process.argv[2], to = 'src/assets/places';
mkdirSync(to, { recursive: true });
let total = 0;
for (const f of readdirSync(from).filter((x) => x.endsWith('.png'))) {
  const out = `${to}/${f.replace('.png', '.webp')}`;
  const width = f.startsWith('season') ? 440 : f === 'title.png' ? 2400 : f === 'observatory.png' ? 1900 : 1700;
  await sharp(`${from}/${f}`).resize({ width, withoutEnlargement: true }).webp({ quality: 78, effort: 6 }).toFile(out);
  total += statSync(out).size;
}
console.log(`${Math.round(total / 1024)} KB`);
