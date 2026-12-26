/** Trims the logs from scripts/scenes.py and saves them for the chopping block. node scripts/pack-logs.mjs <folder of PNGs> */
import { mkdirSync, readdirSync, statSync } from 'node:fs';
import sharp from 'sharp';
const from = process.argv[2], to = 'src/assets/woodcutting/logs';
mkdirSync(to, { recursive: true });
let total = 0;
for (const f of readdirSync(from).filter((x) => x.startsWith('log_') && x.endsWith('.png'))) {
  const out = `${to}/${f.replace('log_', '').replace('.png', '.webp')}`;
  await sharp(await sharp(`${from}/${f}`).trim({ background: '#0000', threshold: 40 }).toBuffer()).resize({ width: 640 }).webp({ quality: 76, alphaQuality: 80, effort: 6 }).toFile(out);
  total += statSync(out).size;
}
console.log(`${Math.round(total / 1024)} KB`);
