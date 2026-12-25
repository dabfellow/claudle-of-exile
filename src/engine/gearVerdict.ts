import { monsterDamage } from '../data/zones';
import { compareItem } from './compare';
import { equipReason } from './equipment';
import { armourReduction, deriveStats, evadeChance, type Derived } from './stats';
import type { EquipSlot, GameState, Item } from './types';

/** What putting an item on would do to you, in two numbers: percent change in damage and in staying alive. */
export interface GearVerdict {
  /** better: nothing goes down. worse: nothing goes up. mixed: some of each */
  kind: 'better' | 'worse' | 'mixed' | 'same';
  damage: number;
  toughness: number;
  /** the slot it would go in was empty */
  empty: boolean;
}

/** Changes under this many percent don't count: they're rounding, not an upgrade. */
const NOISE = 0.5;

/** How much incoming damage, half physical and half elemental, it takes to kill you. */
export function toughness(d: Derived): number {
  const level = d.combatLevel;
  const phys = (1 - armourReduction(d.armour, monsterDamage(level))) * (1 - evadeChance(d.evasion, level));
  const elem = 1 - (d.res.fire + d.res.cold + d.res.light) / 300;
  return (d.maxLife + d.maxEs) / Math.max(0.05, (phys + elem) / 2);
}

const change = (before: number, after: number) => (before > 0 ? (after / before - 1) * 100 : after > 0 ? 100 : 0);

const cache = new Map<number, { key: string; verdict: GearVerdict }>();

/** null for something you already wear or can't put on. Remembered until the item or your gear changes. */
export function gearVerdict(s: GameState, item: Item, into?: EquipSlot): GearVerdict | null {
  if (equipReason(s, item)) return null;
  const key = JSON.stringify([
    into, item, Object.values(s.equipment).map((x) => [x?.uid, x?.quality, x?.rune, x?.prefixes, x?.suffixes]),
    s.passives.length, s.passives.at(-1), s.skills.combat, s.skillBar.map((g) => [g?.uid, g?.level, g?.supports.map((x) => x?.supportId)]),
  ]);
  const known = cache.get(item.uid);
  if (known?.key === key) return known.verdict;
  const cmp = compareItem(s, item, into);
  if (!cmp) return null;
  const gains = cmp.skills.map((k) => (k.blocked ? -100 : change(k.before, k.after)));
  const damage = gains.length ? gains.reduce((a, b) => a + b, 0) / gains.length : 0;
  const equipment = { ...s.equipment, [cmp.slot]: item };
  if (cmp.alsoRemoves) delete equipment[cmp.slot === 'weapon' ? 'offhand' : 'weapon'];
  const tough = change(toughness(deriveStats(s, [])), toughness(deriveStats({ ...s, equipment }, [])));
  const up = damage > NOISE || tough > NOISE;
  const down = damage < -NOISE || tough < -NOISE;
  const verdict: GearVerdict = { kind: up && down ? 'mixed' : up ? 'better' : down ? 'worse' : 'same', damage, toughness: tough, empty: !cmp.worn };
  if (cache.size > 3000) cache.clear();
  cache.set(item.uid, { key, verdict });
  return verdict;
}
