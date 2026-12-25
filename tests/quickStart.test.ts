import { describe, expect, it } from 'vitest';
import { MATERIALS } from '../src/data/materials';
import { ZONES } from '../src/data/zones';
import { makeCtx } from '../src/engine/context';
import { quickStart, startQuick } from '../src/engine/quickStart';
import { seeded } from '../src/engine/rng';
import { newGame, tick } from '../src/engine/state';
import type { SkillId } from '../src/engine/types';
import { settleGiant } from '../src/engine/woodcutting';
import { xpForLevel } from '../src/engine/xp';

const GATHERING: SkillId[] = ['mining', 'woodcutting', 'harvesting', 'thieving', 'archaeology', 'astrology'];
const MAKING: SkillId[] = ['smelting', 'smithing', 'sawmilling', 'woodcrafting', 'tailoring', 'alchemy', 'gemcutting', 'cartography'];

function player(level: number, stock: number) {
  const s = newGame(3);
  settleGiant(s, seeded(1));
  s.unlockedZones = ZONES.map((z) => z.id);
  s.bossesDefeated = [...s.unlockedZones];
  for (const skill of [...GATHERING, ...MAKING]) s.skills[skill] = xpForLevel(level);
  if (stock) for (const m of MATERIALS) s.storage.bank[m.id] = stock;
  return s;
}

describe('one-click start on every skill page', () => {
  it.each(GATHERING)('%s starts for a brand new character with empty pockets', (skill) => {
    const s = player(1, 0);
    expect(quickStart(s, skill)?.blocker).toBeNull();
    expect(startQuick(s, makeCtx(seeded(1)), skill)).toBeNull();
    expect(s.action?.kind).toBe('skill');
  });

  it.each([...GATHERING, ...MAKING])('%s starts at every level once there is stock, and keeps going', (skill) => {
    for (const level of [1, 20, 50, 80, 99]) {
      const s = player(level, 500);
      const offer = quickStart(s, skill);
      expect(offer?.blocker, `level ${level} ${offer?.action.id}`).toBeNull();
      const ctx = makeCtx(seeded(2));
      expect(startQuick(s, ctx, skill)).toBeNull();
      tick(s, ctx, 1000);
      expect(s.action?.kind).toBe('skill');
    }
  });

  it.each(MAKING)('%s says exactly what is missing when nothing can be made', (skill) => {
    const s = player(1, 0);
    const offer = quickStart(s, skill)!;
    expect(offer.blocker).toBeTruthy();
    expect(offer.missing.length).toBeGreaterThan(0);
    expect(offer.action.level).toBe(1);
    // bringing exactly that much makes it startable
    for (const m of offer.missing) s.storage.bank[m.id] = m.need;
    expect(quickStart(s, skill)!.blocker).toBeNull();
  });
});
