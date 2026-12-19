import { baseDef } from '../data/bases';
import { describeStat } from '../data/statText';
import { defaultSlot } from './equipment';
import { itemStats } from './stats';
import type { GameState, Item, StatKey } from './types';

/** Only compare ordinary gear. Special properties and slot conflicts need a human. */
export function lootComparison(s: GameState, item: Item) {
  const old = s.equipment[defaultSlot(s, item)];
  if (!old) return null;
  const a = baseDef(old.baseId), b = baseDef(item.baseId);
  if (a.slot !== b.slot || a.family !== b.family || !!a.twoHanded !== !!b.twoHanded) return null;
  for (const gear of [old, item]) {
    if (gear.uniqueId || gear.relic || gear.rune || gear.corrupted || gear.doomImplicit || gear.anointed ||
      gear.catalyst || gear.heartwoodImplicit || gear.metallurgicalTemper || gear.experimentedFrame ||
      gear.contrabandEnchant || gear.celestialBlessing || gear.veiledChoices || gear.influences ||
      gear.baseQuality || gear.fractured || gear.elevated || gear.honed || gear.saltCured || gear.living ||
      gear.quality || gear.forgeSignatures?.length || gear.weaponMasterySignature || gear.forgeSinging ||
      gear.dials?.length || gear.balanced || gear.lostBaseImplicits || gear.corruptionImplicit || gear.voidSlot) return null;
  }
  const mods = (x: Item) => [...x.prefixes, ...x.suffixes].map(m => m.affixId);
  const left = mods(old), right = mods(item);
  if (!left.some(id => right.includes(id))) return null;
  const same = left.length === right.length && left.every(id => right.includes(id));
  const shared = [...old.prefixes, ...old.suffixes].flatMap(mod => {
    const match = [...item.prefixes, ...item.suffixes].find(x => x.affixId === mod.affixId);
    return match ? mod.values.map((v, i) => match.values[i] - v) : [];
  });
  const improved = shared.some(v => v > 0);
  const declined = shared.some(v => v < 0);
  const before = itemStats(old), after = itemStats(item);
  let up = false, down = false, added = false, removed = false;
  const lines: string[] = [];
  const record = (change: number, label: string) => {
    if (!change) return;
    if (change > 0) up = true;
    else down = true;
    lines.push((change > 0 ? '↑ ' : '↓ ') + label);
  };
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)] as StatKey[])) {
    const start = before[key], end = after[key];
    if (start === undefined || end === undefined) {
      added ||= start === undefined;
      removed ||= end === undefined;
      lines.push((start === undefined ? 'Adds ' : 'Loses ') + describeStat(key, start ?? end ?? 0));
    } else record(end - start, describeStat(key, Math.abs(end - start)));
  }
  for (const k of ['armour', 'evasion', 'energyShield', 'speed', 'crit'] as const) {
    const delta = (b[k] ?? 0) - (a[k] ?? 0);
    record(delta, Math.abs(delta) + ' base ' + ({armour:'Armour', evasion:'Evasion', energyShield:'Energy Shield', speed:'Attack Speed (%)', crit:'Critical Chance (%)'})[k]);
  }
  if (a.phys && b.phys) for (const i of [0,1]) {
    const delta = b.phys[i] - a.phys[i];
    record(delta, Math.abs(delta) + (i ? ' maximum' : ' minimum') + ' physical damage');
  }
  if (!lines.length || (!improved && !declined && !same && !(added && removed))) return null;
  const mixed = (up && down) || (added && removed) || (added && down) || (removed && up && !same);
  const kind = mixed ? 'alternative' : same && !added && !removed ? 'solid' : 'outline';
  const direction = improved !== declined ? improved ? 'up' : 'down' : up === down ? 'mixed' : up ? 'up' : 'down';
  return { kind, direction, lines };
}
