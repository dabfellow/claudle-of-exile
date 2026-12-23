import { describe, expect, it } from 'vitest';
import { applySetup } from '../src/dev/presets';
import { combatStep } from '../src/engine/combat';
import { makeCtx } from '../src/engine/context';
import { seeded } from '../src/engine/rng';
import { newGame } from '../src/engine/state';
import { zoneDef } from '../src/data/zones';
import { deriveStats } from '../src/engine/stats';

describe('roaming sprint combat', () => {
  it('does not stack successive ordinary packs into a lethal mob swarm on an underlevelled Mage', () => {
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
    let maxEnemies=0,minLife=s.life;
    for (let elapsed = 0; elapsed < 120_000 && s.combat; elapsed += 50) {
      combatStep(s, ctx, 50, deriveStats(s));
      maxEnemies=Math.max(maxEnemies,s.combat?.monsters.filter(m=>m.life>0).length??0);
      minLife=Math.min(minLife,s.life);
    }
    expect(maxEnemies).toBeGreaterThan(0);
    expect(maxEnemies).toBeLessThanOrEqual(zoneDef('brinecaves').packSize[1]);
    expect(minLife).toBeLessThan(deriveStats(s).maxLife);
    expect(s.lifetime.deaths).toBe(0);
  });
});
