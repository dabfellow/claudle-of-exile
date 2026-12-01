import { describe, expect, it } from 'vitest';
import type { ClassId } from '../src/data/classes';
import { PASSIVE_NODES } from '../src/data/passiveTree';
import { zoneDef } from '../src/data/zones';
import { infusionDef } from '../src/data/alchemy';
import { combatStep, flaskActive, makeMonster, startCombat, useFlask } from '../src/engine/combat';
import { makeCtx } from '../src/engine/context';
import { newFlask } from '../src/engine/flasks';
import { createSkillGem, createSupportGem } from '../src/engine/gems';
import { seeded } from '../src/engine/rng';
import { deserialize, serialize } from '../src/engine/save';
import { newGame } from '../src/engine/state';
import { deriveStats } from '../src/engine/stats';
import type { Buff, FlaskInstance, GameEvent, GameState, StatKey } from '../src/engine/types';
import { ACTIVE_GEMS } from '../src/data/gems';
import { buffChip, EXTRA_BUFFS } from '../src/ui/buffName';
import { readFileSync } from 'node:fs';
import { armFor, trainingDummy, veteran } from './helpers';

describe('buff chips on the Combat page', () => {
  it('every buff the engine makes has a name', () => {
    const src = readFileSync('src/engine/combat.ts', 'utf8');
    const ids = [...src.matchAll(/id: '(\w+)',\s*source: 'skill'/g)].map((m) => m[1]);
    expect(ids).toEqual(expect.arrayContaining(['slaughter', 'clarity', 'clinging_hull', 'momentum_surge', 'stand_fast']));
    expect(ids.filter((id) => !EXTRA_BUFFS[id] && !ACTIVE_GEMS.some((g) => g.id === id))).toEqual([]);
  });

  it('names skills, flasks, echoes and anything unknown', () => {
    expect(buffChip({ id: 'slaughter', source: 'skill' }).name).toBe('Slaughter');
    expect(buffChip({ id: 'battle_cry', source: 'skill' }).name).toBe('Battle Cry');
    expect(buffChip({ id: 'granite', source: 'flask' }).name).toBe('Granite');
    expect(buffChip({ id: 'echo_granite', source: 'echo' }).name).toBe('Echo: Granite');
    expect(buffChip({ id: 'some_new_buff', source: 'skill' }).name).toBe('Some New Buff');
  });

  it('a Slaughter kill leaves a buff the page can show', () => {
    const { s, ctx, dummy } = fight('warrior', ['heavy_strike']);
    // Slaughter's level requirement is above this character's
    veteran(s, 85);
    s.skillBar[0]!.extraSlots = 2;
    s.skillBar[0]!.supports = [createSupportGem(s, 'slaughter')];
    dummy.life = 1;
    run(s, ctx, 5000, () => s.combat!.buffs.some((b) => b.id === 'slaughter'));
    expect(s.combat!.buffs.map((b) => buffChip(b).name)).toContain('Slaughter');
  });
});

const gear = (stats: Partial<Record<StatKey, number>>): Buff => ({ id: 'test', source: 'skill', remainingMs: 1e9, durationMs: 1e9, stats });
const infusion = (id: string) => ({ id, strength: 1, strain: infusionDef(id)!.herb });

function fight(classId: ClassId, gems: string[], stat?: StatKey) {
  const s = veteran(newGame(1, { name: 't', classId }), 70);
  if (stat) s.passives.push(PASSIVE_NODES.find((n) => n.stats[stat])!.id);
  s.flaskSlots = s.flaskSlots.map(() => null);
  s.skillBar = s.skillBar.map(() => null);
  gems.forEach((g, i) => {
    s.skillBar[i] = createSkillGem(s, g);
    s.skillBar[i]!.rules = [{ when: 'always' }];
    armFor(s, g);
  });
  s.settings.autoFlee = false;
  const ctx = makeCtx(seeded(7));
  startCombat(s, ctx, 'mudflats');
  const dummy = trainingDummy(makeMonster(zoneDef('mudflats').monsters[0], false, 1));
  dummy.life = dummy.maxLife = 1e7;
  dummy.attackMs = 1e9;
  s.combat!.monsters = [dummy];
  s.combat!.spawnMs = 1e12;
  s.life = deriveStats(s).maxLife;
  return { s, ctx, dummy };
}

function run(s: GameState, ctx: ReturnType<typeof makeCtx>, ms: number, until?: () => boolean, buffs?: Buff[]) {
  for (let t = 0; t < ms && s.combat && !until?.(); t += 50) {
    s.mana = 1e6;
    combatStep(s, ctx, 50, deriveStats(s, buffs && [...s.combat.buffs, ...buffs]));
  }
}

describe('flask infusions in a fight', () => {
  /** A grand life flask with Echo beside a Granite flask with Onslaught. */
  function drinker(infusions: string[], next: string[]) {
    const f = fight('mage', []);
    const fill = (flaskId: string, grand: boolean, ids: string[]): FlaskInstance => {
      const flask = newFlask(f.s, flaskId, 60, grand);
      flask.charges = 60;
      flask.infusions = ids.map(infusion);
      return flask;
    };
    f.s.flaskSlots[0] = fill('life_grand', true, infusions);
    f.s.flaskSlots[1] = fill('granite', false, next);
    return f;
  }

  it("Echo also gives 30% of the next flask's own effect: its buff, or its recovery", () => {
    const { s, ctx } = drinker(['echo'], []);
    const before = deriveStats(s).raw;
    const fx = 1 + deriveStats(s).flaskEffect / 100;
    expect(useFlask(s, ctx, 0)).toBeNull();
    // Granite: 400 Armour and 40% increased Armour
    expect(deriveStats(s).raw.armour - before.armour).toBeCloseTo(120 * fx, 0);
    expect(deriveStats(s).raw.armourPct - before.armourPct).toBeCloseTo(12 * fx, 1);

    s.flaskSlots[1] = newFlask(s, 'mana_small', 60, false);
    expect(useFlask(s, ctx, 0)).toBeNull();
    const mana = s.combat!.heals.filter((h) => h.resource === 'mana');
    expect(mana).toHaveLength(1);
    expect(mana[0].perMs * mana[0].remainingMs).toBeGreaterThan(0);
    // all-or-nothing unique effects have no 30% to give
    s.flaskSlots[1] = newFlask(s, 'u_flask_lavianga', 60, false);
    expect(useFlask(s, ctx, 0)).toBeNull();
    expect(deriveStats(s).raw.laviangaZeroMana).toBe(0);
  });

  it('Echo gives 30% of the next flask infusions, wears off, and does not crash', () => {
    const { s, ctx } = drinker(['echo'], ['onslaught', 'frostguard']);
    const before = deriveStats(s).raw;
    expect(useFlask(s, ctx, 0)).toBeNull();
    const after = deriveStats(s).raw;
    expect(after.attackSpeedPct - before.attackSpeedPct).toBeCloseTo(2.4, 5);
    expect(after.coldRes - before.coldRes).toBeCloseTo(3, 5);
    // drinking again refreshes it
    expect(useFlask(s, ctx, 0)).toBeNull();
    expect(deriveStats(s).raw.attackSpeedPct).toBeCloseTo(after.attackSpeedPct, 5);
    run(s, ctx, 60_000);
    expect(s.combat!.buffs).toHaveLength(0);
    expect(deriveStats(s).raw.attackSpeedPct).toBeCloseTo(before.attackSpeedPct, 5);
  });

  it('an echo is not an active flask: the echoed flask is not up, and only one flask counts', () => {
    const { s, ctx } = drinker(['echo'], ['onslaught']);
    expect(useFlask(s, ctx, 0)).toBeNull();
    expect(flaskActive(s, 'life_grand')).toBe(true);
    expect(flaskActive(s, 'granite')).toBe(false);
    // Philosopher's Draught, Volatile and Alchemical Catalyst all count these
    expect(s.combat!.buffs.filter((b) => b.source === 'flask')).toHaveLength(1);
    // nor is it a buff skill (Buff Mastery)
    expect(s.combat!.buffs.filter((b) => b.source === 'skill')).toHaveLength(0);
  });

  it("Philosopher's Draught deals the same damage with and without the echo", () => {
    const damage = (infusions: string[]) => {
      const { s, ctx, dummy } = fight('mage', ['fireball']);
      s.ascendancy = { ...s.ascendancy, id: 'alchemist', nodes: ['alchemist_philosophers_draught'] };
      const flask = newFlask(s, 'life_grand', 60, true);
      flask.charges = 60;
      flask.infusions = infusions.map(infusion);
      // Clarity's mana regeneration cannot change a hit
      const next = newFlask(s, 'mana_small', 60, false);
      next.infusions = [infusion('clarity')];
      s.flaskSlots[0] = flask;
      s.flaskSlots[1] = next;
      expect(useFlask(s, ctx, 0)).toBeNull();
      run(s, ctx, 2000);
      return dummy.maxLife - dummy.life;
    };
    const plain = damage([]);
    expect(plain).toBeGreaterThan(0);
    expect(damage(['echo'])).toBe(plain);
  });

  it('a save made while an echo was up loads and plays on', () => {
    const { s, ctx } = drinker(['echo'], ['onslaught']);
    s.combat!.buffs.push({ id: 'echo_granite', source: 'flask', remainingMs: 4000, durationMs: 4000, stats: { attackSpeedPct: 2.4 } });
    const loaded = deserialize(serialize(s));
    expect(() => deriveStats(loaded)).not.toThrow();
    run(loaded, ctx, 5000);
    expect(loaded.combat!.buffs.some((b) => b.id === 'echo_granite')).toBe(false);
  });

  it("a flask's own infusions apply beside its normal effect", () => {
    const plain = drinker([], []);
    expect(useFlask(plain.s, plain.ctx, 1)).toBeNull();
    const infused = drinker([], ['onslaught', 'frostguard']);
    expect(useFlask(infused.s, infused.ctx, 1)).toBeNull();
    const a = deriveStats(plain.s).raw;
    const b = deriveStats(infused.s).raw;
    expect(b.armour).toBe(a.armour);
    expect(b.attackSpeedPct - a.attackSpeedPct).toBeCloseTo(8, 5);
    expect(b.castSpeedPct - a.castSpeedPct).toBeCloseTo(8, 5);
    expect(b.coldRes - a.coldRes).toBeCloseTo(10, 5);
  });
});

describe('Twin Hexes', () => {
  // the node also gives 8% increased effect of Curses
  const NODE = 1.08;
  it('alternating two curses never stacks either one', () => {
    const { s, ctx, dummy } = fight('shadow', ['vulnerability', 'enfeeble'], 'extraCurse');
    const casts: string[] = [];
    let last = '';
    run(s, ctx, 90_000, () => {
      const now = dummy.curse?.gemId ?? '';
      if (now && now !== last) {
        casts.push(now);
        expect(dummy.curse!.physTaken).toBeLessThanOrEqual(30 * NODE + 1e-9);
        expect(dummy.curse!.dealLess).toBeLessThanOrEqual(25 * NODE + 1e-9);
      }
      last = now;
      return casts.length >= 6;
      // long enough curses that the first is still up when its cooldown ends
    }, [gear({ curseDuration: 200 })]);
    expect(casts.length).toBeGreaterThanOrEqual(6);
    expect(dummy.curse!.physTaken).toBeCloseTo(30 * NODE, 5);
    expect(dummy.curse!.dealLess).toBeCloseTo(25 * NODE, 5);
  });

  it('a third curse keeps only the one before it', () => {
    const { s, ctx, dummy } = fight('shadow', ['vulnerability'], 'extraCurse');
    for (const [i, g] of ['vulnerability', 'enfeeble', 'hobble'].entries()) {
      s.skillBar[0] = createSkillGem(s, g);
      s.skillBar[0].rules = [{ when: 'always' }];
      s.combat!.cooldowns[0] = 0;
      run(s, ctx, 5000, () => dummy.curse?.gemId === g);
      expect(dummy.curse?.gemId, `cast ${i}`).toBe(g);
    }
    expect(dummy.curse!.physTaken).toBe(0);
    expect(dummy.curse!.dealLess).toBeCloseTo(25 * NODE, 5);
    expect(dummy.curse!.slow).toBeCloseTo(25 * NODE, 5);
  });
});

describe('attack totems', () => {
  /** The average hit of a totem standing in front of an unarmoured enemy. */
  function totemHit(gemId: string, physPct: number) {
    const { s, ctx, dummy } = fight('templar', [gemId]);
    const buffs = [gear({ physPct })];
    run(s, ctx, 5000, () => (s.combat!.totems?.length ?? 0) > 0, buffs);
    const totem = s.combat!.totems![0];
    totem.remainingMs = 1e9;
    const hits: number[] = [];
    ctx.emit = (e: GameEvent) => {
      if (e.t === 'hit' && e.target === 'monster' && e.monsterUid === dummy.uid && e.amount > 0) hits.push(e.amount);
    };
    // only the totem attacks from here on
    s.combat!.cooldowns[0] = 1e12;
    s.combat!.actionMs = 1e12;
    const d = () => deriveStats(s, buffs);
    for (let i = 0; i < 300; i++) {
      totem.nextAttackMs = 0;
      combatStep(s, ctx, 1, d());
    }
    return { avg: hits.reduce((a, b) => a + b, 0) / hits.length, d: d() };
  }

  it('War Totem counts increased physical damage once', () => {
    const { avg, d } = totemHit('war_totem', 300);
    const weapon = ((d.hit.phys[0] + d.hit.phys[1]) / 2) * 0.8 * 0.6 * (1 + d.raw.totemPct / 100);
    expect(avg / weapon).toBeGreaterThan(0.8);
    expect(avg / weapon).toBeLessThan(1.2);
  });

  it('Siege Totem, with a base of its own, still gains from increased physical damage', () => {
    const { avg, d } = totemHit('siege_totem', 300);
    const base = totemHit('siege_totem', 0);
    expect(avg / base.avg).toBeCloseTo(d.typeMult.phys / base.d.typeMult.phys, 0);
  });
});
