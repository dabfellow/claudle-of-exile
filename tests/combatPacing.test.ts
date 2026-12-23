import { describe, expect, it } from 'vitest';
import { applySetup } from '../src/dev/presets';
import { combatStep } from '../src/engine/combat';
import { makeCtx } from '../src/engine/context';
import { seeded } from '../src/engine/rng';
import { newGame } from '../src/engine/state';
import { deriveStats } from '../src/engine/stats';

describe('crowded sprint combat', () => {
  it('can overwhelm a slightly underlevelled Mage with a small Life regeneration affix', () => {
    const s = newGame(1, { name: 'Pacing', classId: 'mage' });
    const ctx = makeCtx(seeded(4));
    applySetup(s, ctx, { classId: 'mage', level: 1, zone: 'brinecaves' });
    s.settings.movement = 'run';
    s.settings.autoFlee = false;
    const originalRegen = deriveStats(s).lifeRegen;
    const robe = s.equipment.body!;
    robe.rarity = 'magic';
    robe.suffixes = [{ affixId: 'life_regen', tier: 0, values: [3] }];
    expect(deriveStats(s).lifeRegen).toBe(originalRegen + 3);
    for (let elapsed = 0; elapsed < 120_000 && s.combat; elapsed += 50) {
      combatStep(s, ctx, 50, deriveStats(s));
    }
    expect(s.lifetime.deaths).toBe(1);
  });
});
