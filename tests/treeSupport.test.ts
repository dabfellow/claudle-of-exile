import { describe, expect, it } from 'vitest';
import { PASSIVE_NODES } from '../src/data/passiveTree';
import { describeStat } from '../src/data/statText';
import { REGIONS } from '../src/data/tree';
import { GENERAL_STATS, TREE_BUILDS, supportsBuild } from '../src/data/tree/builds';
import { SLOT_NOTABLES } from '../src/data/tree/schema';
import { TREE_STAT_KEYS } from '../src/data/tree/stats';
import type { StatKey } from '../src/engine/types';

const notables = PASSIVE_NODES.filter((n) => n.kind === 'notable');
const keys = (stats: object) => Object.keys(stats) as StatKey[];
const pockets = Object.entries(REGIONS).flatMap(([region, r]) => Object.entries(r.clusters).map(([slot, c]) => ({ at: `${region} ${slot}`, slot, c })));

describe('passive tree support (docs/PASSIVE_TREE.md)', () => {
  it('fills every slot with the right number of notables', () => {
    for (const { at, slot, c } of pockets) expect(c.notables.length, at).toBe(SLOT_NOTABLES[slot]);
    expect(pockets).toHaveLength(6 * Object.keys(SLOT_NOTABLES).length);
  });

  it('has no dead nodes: every notable does two things, one of them useful to anyone', () => {
    const bad: string[] = [];
    for (const { at, slot, c } of pockets) {
      if (slot.startsWith('D')) continue;
      for (const [name, stats] of c.notables) {
        if (keys(stats).length < 2 || !keys(stats).some((k) => GENERAL_STATS.has(k))) bad.push(`${at} ${name}`);
      }
      if (!c.smalls.some(([, stats]) => keys(stats).some((k) => GENERAL_STATS.has(k)))) bad.push(`${at} smalls`);
    }
    expect(bad).toEqual([]);
  });

  it('feeds every build from at least two regions', () => {
    const thin: string[] = [];
    for (const build of TREE_BUILDS) {
      const hits = notables.filter((n) => n.region !== 'center' && supportsBuild(n.stats, build));
      const family = build.keys.length === 1 && /^(sword|axe|mace|dagger|bow|sceptre|wand|staff)Pct$/.test(build.keys[0]);
      const need = family || build.next ? 4 : 8;
      const regions = new Set(hits.map((n) => n.region)).size;
      if (hits.length < need || (!family && regions < 2)) thin.push(`${build.id}: ${hits.length} notables in ${regions} regions`);
    }
    expect(thin).toEqual([]);
  });

  it('uses every stat the tree added, with player text', () => {
    const used = new Set(PASSIVE_NODES.flatMap((n) => keys(n.stats)));
    expect(TREE_STAT_KEYS.filter((k) => !used.has(k))).toEqual([]);
    const textless = [...used].filter((k) => describeStat(k, 1) === `${k}: 1` && !PASSIVE_NODES.every((n) => !n.stats[k] || n.kind === 'keystone' || n.kind === 'doomed' || n.kind === 'gateway'));
    expect(textless).toEqual([]);
  });

  it('never repeats a notable name', () => {
    const seen = new Map<string, string>();
    const twice: string[] = [];
    for (const n of notables) {
      if (seen.has(n.name)) twice.push(`${n.name}: ${seen.get(n.name)} and ${n.id}`);
      seen.set(n.name, n.id);
    }
    expect(twice).toEqual([]);
  });

  it('keeps "more" multipliers to rule notables, Doomed wheels and keystones', () => {
    const more = pockets.filter(({ slot }) => !slot.startsWith('D')).flatMap(({ at, c }) => c.notables.filter(([, st]) => keys(st).some((k) => /^more[A-Z]/.test(k) || (/More$/.test(k) && k !== 'repeatMore' && k !== 'buffMore' && k !== 'chainMore'))).map(([name]) => `${at} ${name}`));
    expect(more).toEqual([]);
  });
});
