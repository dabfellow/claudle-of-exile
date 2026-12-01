import { describe, expect, it } from 'vitest';
import { BOSS_TABLES, CAMPAIGN_UNIQUE_FLASK, DROP_TABLES } from '../src/data/drops';
import { ZONES, zoneDef } from '../src/data/zones';
import { makeMonster } from '../src/engine/combat';
import type { Ctx } from '../src/engine/context';
import { rollLoot } from '../src/engine/loot';
import { seeded } from '../src/engine/rng';
import { newGame } from '../src/engine/state';
import { deriveStats } from '../src/engine/stats';

/** Uniques (gear and flasks) from `kills` of one zone's monster or boss. */
function found(zoneId: string, boss: boolean, beaten: boolean, kills: number): number {
  const s = newGame(1, { name: 'T', classId: 'warrior' });
  const zone = zoneDef(zoneId);
  const d = deriveStats(s);
  let n = 0;
  const ctx = {
    rng: seeded(7), now: 0,
    emit: (e) => { if (e.t === 'loot' && (e.item?.rarity === 'unique' || e.flask?.rarity === 'unique')) n++; },
  } as Ctx;
  if (beaten) s.bossesDefeated.push(zoneId);
  for (let i = 0; i < kills; i++) {
    s.ground = [];
    rollLoot(s, ctx, makeMonster(boss ? zone.boss : zone.monsters[0], boss, i + 1), zone, d);
  }
  return n;
}

describe('campaign Unique pacing', () => {
  it('gives about ten Uniques over a rushed campaign, and under one in Act 1', () => {
    const expected = (zones: typeof ZONES) => zones.reduce((sum, z) =>
      sum + z.bossEvery * (z.killScale ?? 1) * DROP_TABLES[z.tier].uniqueChance * 1.2 + BOSS_TABLES[z.tier].uniqueChance + (z.act >= 4 ? CAMPAIGN_UNIQUE_FLASK.first : 0), 0);
    expect(expected(ZONES)).toBeGreaterThan(9);
    expect(expected(ZONES)).toBeLessThan(12);
    expect(expected(ZONES.filter((z) => z.act === 1))).toBeLessThan(1);
  });

  it('keeps ordinary monsters and repeat bosses rare, and first boss kills rewarding', () => {
    const last = ZONES.filter((z) => z.act === 7).at(-1)!.id;
    for (const id of [ZONES[0].id, last]) {
      expect(found(id, false, true, 4_000)).toBeLessThan(6);
      const repeat = found(id, true, true, 1_000);
      expect(repeat).toBeGreaterThan(1);
      expect(repeat).toBeLessThan(20);
      expect(found(id, true, false, 1_000)).toBeGreaterThan(repeat * 3);
    }
  }, 30_000);
});
