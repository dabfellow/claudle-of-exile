// Content check for the passive tree while regions are being written: npx vite-node scripts/tree-check.ts [region]
import { REGIONS } from '../src/data/tree';
import { GENERAL_STATS } from '../src/data/tree/builds';
import { KEYSTONE_SLOTS, SLOT_NOTABLES } from '../src/data/tree/schema';
import { MASTERIES } from '../src/data/passiveTree';
import { describeStat } from '../src/data/statText';
import type { StatKey } from '../src/engine/types';

const only = process.argv[2];
const names = new Map<string, string>();
let bad = 0;
const fail = (m: string) => { bad++; console.log(m); };
for (const [key, region] of Object.entries(REGIONS)) {
  const mine = !only || only === key;
  for (const [slot, count] of Object.entries(SLOT_NOTABLES)) {
    const c = region.clusters[slot];
    if (!c) { if (mine) fail(`${key} ${slot}: missing`); continue; }
    if (mine && c.notables.length !== count) fail(`${key} ${slot}: ${c.notables.length} notables, needs ${count}`);
    if (mine && count === 3 && !MASTERIES[c.mastery]) fail(`${key} ${slot}: no mastery ${c.mastery}`);
    if (mine && !slot.startsWith('D') && !c.smalls.some(([, st]) => Object.keys(st).some((k) => GENERAL_STATS.has(k as StatKey)))) fail(`${key} ${slot}: no general small`);
    for (const [name, st] of c.notables) {
      if (names.has(name) && (mine || names.get(name)!.startsWith(only ?? ''))) fail(`${key} ${slot}: "${name}" also at ${names.get(name)}`);
      names.set(name, `${key} ${slot}`);
      const ks = Object.keys(st) as StatKey[];
      if (!mine) continue;
      for (const k of ks) if (describeStat(k, st[k]!) === `${k}: ${st[k]}`) fail(`${key} ${slot} ${name}: no text for ${k}`);
      if (slot.startsWith('D')) continue;
      if (ks.length < 2) fail(`${key} ${slot} ${name}: one effect`);
      if (!ks.some((k) => GENERAL_STATS.has(k))) fail(`${key} ${slot} ${name}: nothing general`);
    }
    if (mine && Object.keys(region.clusters).some((s) => !SLOT_NOTABLES[s])) fail(`${key}: unknown slot`);
  }
  if (mine) for (const k of KEYSTONE_SLOTS) if (!region.keystones[k]) fail(`${key}: keystone ${k} missing`);
}
console.log(bad ? `${bad} problems` : 'ok');
