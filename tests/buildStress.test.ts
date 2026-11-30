import { expect, it } from 'vitest';
import { ASCENDANCIES } from '../src/data/ascendancies';
import { baseDef, UNIQUES } from '../src/data/bases';
import { ACTIVE_GEMS, SUPPORT_GEMS } from '../src/data/gems';
import { ACT_PREVIEW } from '../src/data/zones';
import { combatStep, startCombat } from '../src/engine/combat';
import { makeCtx } from '../src/engine/context';
import { createSkillGem } from '../src/engine/gems';
import { createUnique } from '../src/engine/items';
import { pick, seeded } from '../src/engine/rng';
import { newGame } from '../src/engine/state';
import { deriveStats } from '../src/engine/stats';
import type { EquipSlot } from '../src/engine/types';
import { veteran } from './helpers';

/** Random loadouts of every ascendancy's nodes, any uniques and any skills and supports: nothing may crash or turn into NaN. */
it('odd builds fight without breaking', () => {
  const preview = ACT_PREVIEW.enabled;
  ACT_PREVIEW.enabled = true;
  try {
    ASCENDANCIES.forEach((asc, i) => {
      for (let seed = 0; seed < 3; seed++) {
        const rng = seeded(i * 100 + seed + 1);
        const s = veteran(newGame(1, { name: 't', classId: asc.classId }), 95);
        s.ascendancy.id = asc.id;
        s.ascendancy.nodes = asc.nodes.map((n) => n.id);
        for (const slot of ['weapon', 'offhand', 'helmet', 'body', 'gloves', 'boots', 'belt', 'amulet', 'ring1', 'ring2'] as EquipSlot[]) {
          const kind = slot.replace(/\d/, '');
          s.equipment[slot] = createUnique(s, pick(rng, UNIQUES.filter((u) => baseDef(u.baseId).slot === kind)).id, 90, rng);
        }
        s.skillBar = s.skillBar.map(() => {
          const gem = createSkillGem(s, pick(rng, ACTIVE_GEMS).id);
          gem.rules = [{ when: 'always' }];
          gem.supports = [0, 1, 2].map(() => ({ supportId: pick(rng, SUPPORT_GEMS).id }) as never);
          return gem;
        });
        s.settings.autoFlee = false;
        const ctx = makeCtx(rng);
        startCombat(s, ctx, 'mudflats');
        for (let t = 0; t < 30_000 && s.combat; t += 100) {
          const d = deriveStats(s);
          s.life = d.maxLife;
          s.mana = d.maxMana;
          s.combat.exertion = t % 1000 ? s.combat.exertion : 5;
          combatStep(s, ctx, 100, d);
          if (!s.combat) break;
          const at = `${asc.id} ${seed} at ${t}`;
          expect(Number.isFinite(s.life) && Number.isFinite(s.es) && Number.isFinite(s.mana) && Number.isFinite(s.combat.mech), at).toBe(true);
          expect(s.combat.monsters.every((m) => Number.isFinite(m.life)), at).toBe(true);
        }
      }
    });
  } finally {
    ACT_PREVIEW.enabled = preview;
  }
}, 120_000);
