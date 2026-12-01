import { describe, expect, it } from 'vitest';
import { BASES } from '../src/data/bases';
import type { ClassId } from '../src/data/classes';
import { TREE_STAT_KEYS } from '../src/data/tree/stats';
import { zoneDef } from '../src/data/zones';
import { cellRing, neighbors } from '../src/engine/battlefield';
import { combatStep, makeMonster, releaseNovas, startCombat } from '../src/engine/combat';
import { makeCtx } from '../src/engine/context';
import { createSkillGem, skillNumbers, skillSummary } from '../src/engine/gems';
import { createItem } from '../src/engine/items';
import { seeded } from '../src/engine/rng';
import { newGame } from '../src/engine/state';
import { deriveStats } from '../src/engine/stats';
import { DOOM_HIT_SHARE, doomBurst, markGain, noteTaken, rotate, TOTEM_SHARE, tickTreeHits, totemHit, treeIncreased, treeMore } from '../src/engine/treeRules/hits';
import type { Buff, GameState, MonsterInstance, StatKey } from '../src/engine/types';
import { armFor, trainingDummy, veteran } from './helpers';

type StatMap = Partial<Record<StatKey, number>>;
const gear = (stats: StatMap): Buff => ({ id: 'test', source: 'skill', remainingMs: 1e9, durationMs: 1e9, stats });

/** A level 70 character against training dummies that never act, the first on cell 2 and the rest on the cells given. */
function arena(classId: ClassId, gems: string[], more: number[] = []) {
  const s = veteran(newGame(1, { name: 't', classId }), 70);
  s.flaskSlots = s.flaskSlots.map(() => null);
  s.skillBar = s.skillBar.map(() => null);
  gems.forEach((g, i) => {
    s.skillBar[i] = createSkillGem(s, g);
    armFor(s, g);
    s.skillBar[i]!.rules = [{ when: 'always' }];
  });
  s.settings.autoFlee = false;
  const ctx = makeCtx(seeded(7));
  startCombat(s, ctx, 'mudflats');
  const dummies = [2, ...more].map((cell, i) => {
    const m = trainingDummy(makeMonster(zoneDef('mudflats').monsters[0], false, i + 1));
    m.life = m.maxLife = 1e7;
    m.attackMs = m.moveMs = m.stepMs = 1e9;
    m.cell = cell;
    return m;
  });
  s.combat!.monsters = dummies;
  s.combat!.spawnMs = 1e12;
  s.life = deriveStats(s).maxLife;
  return { s, ctx, c: s.combat!, dummy: dummies[0], other: dummies[1] };
}

function run(s: GameState, ctx: ReturnType<typeof makeCtx>, ms: number, stats: StatMap, until?: () => boolean) {
  for (let t = 0; t < ms && s.combat && !until?.(); t += 50) {
    s.mana = 1e6;
    combatStep(s, ctx, 50, deriveStats(s, [gear(stats)]));
  }
}

const lost = (m: MonsterInstance) => m.maxLife - m.life;
/** An inner-ring cell next to cell 2, and one that isn't. */
const NEXT = neighbors(2).find((x) => cellRing(x) === 1)!;
const ring = (n: number) => Array.from({ length: 60 }, (_, i) => i).find((i) => { try { return cellRing(i) === n; } catch { return false; } })!;

/** Damage the main dummy takes over the same rolls with these stats. */
function damage(classId: ClassId, gems: string[], stats: StatMap, set?: (a: ReturnType<typeof arena>) => void, ms = 20_000) {
  const a = arena(classId, gems);
  set?.(a);
  run(a.s, a.ctx, ms, stats);
  return lost(a.dummy);
}

describe('increased damage while something is true', () => {
  type A = ReturnType<typeof arena>;
  const inc = (a: A, stat: StatKey, slot = 0) => {
    const d = deriveStats(a.s, [gear({ [stat]: 20 })]);
    return treeIncreased(a.s, d, skillNumbers(d, a.s.skillBar[slot]), a.dummy);
  };
  /** off, then on once `set` has made it true */
  const turnsOn = (stat: StatKey, set: (a: A) => void, expected = 20, off: (a: A) => void = () => {}) => {
    const a = arena('warrior', ['heavy_strike']);
    off(a);
    expect(inc(a, stat), `${stat} before`).toBe(0);
    set(a);
    expect(inc(a, stat), `${stat} after`).toBe(expected);
  };

  it('weapon families count either hand', () => {
    const a = arena('warrior', ['heavy_strike']);
    const pick = (family: string) => createItem(a.s, BASES.filter((b) => b.family === family && !b.twoHanded)[0].id, 1, 'normal', seeded(1));
    for (const f of ['sword', 'axe', 'mace', 'dagger', 'sceptre', 'wand'] as const) {
      a.s.equipment.offhand = undefined;
      a.s.equipment.weapon = pick(f);
      expect(inc(a, `${f}Pct`)).toBe(20);
      expect(inc(a, f === 'sword' ? 'axePct' : 'swordPct')).toBe(0);
    }
    a.s.equipment.weapon = pick('sword');
    a.s.equipment.offhand = pick('dagger');
    expect(inc(a, 'swordPct')).toBe(20);
    expect(inc(a, 'daggerPct')).toBe(20);
    for (const f of ['bow', 'staff'] as const) {
      a.s.equipment.offhand = undefined;
      a.s.equipment.weapon = createItem(a.s, BASES.filter((b) => b.family === f)[0].id, 1, 'normal', seeded(1));
      expect(inc(a, `${f}Pct`)).toBe(20);
    }
  });

  it('reads the skill', () => {
    const a = arena('warrior', ['heavy_strike', 'titans_blow', 'fireball', 'blood_ward']);
    expect(inc(a, 'heavyPct', 0)).toBe(0);
    expect(inc(a, 'heavyPct', 1)).toBe(20);
    expect(inc(a, 'basicPct', 0)).toBe(20);
    expect(inc(a, 'basicPct', 2)).toBe(0);
    expect(inc(a, 'cooldownPct', 2)).toBe(20);
    expect(inc(a, 'cooldownPct', 0)).toBe(0);
    expect(inc(a, 'lifeCostPct', 0)).toBe(0);
    expect(inc(a, 'lifeCostPct', 3)).toBe(20);
  });

  it('reads you and the enemy', () => {
    turnsOn('lowLifePct', ({ s }) => (s.life = deriveStats(s).maxLife / 2));
    turnsOn('highLifePct', ({ s }) => (s.life = deriveStats(s).maxLife), 20, ({ s }) => (s.life = 1));
    turnsOn('ailingPct', ({ dummy }) => (dummy.chillMs = 100));
    turnsOn('nearPct', ({ dummy }) => (dummy.cell = 2), 20, ({ dummy }) => (dummy.cell = ring(2)));
    turnsOn('farPct', ({ dummy }) => (dummy.cell = ring(3)));
    turnsOn('flaskActivePct', ({ c }) => c.buffs.push({ id: 'x', source: 'flask', remainingMs: 1, durationMs: 1 }));
    turnsOn('killPct', ({ c }) => (c.killMs = 1));
    turnsOn('shieldUpPct', ({ c }) => (c.shield = 1));
    turnsOn('minionActivePct', ({ c }) => (c.minions = [{} as never]));
    turnsOn('stormActivePct', ({ c }) => (c.storms = [{} as never]));
    turnsOn('cursePerPct', ({ dummy }) => (dummy.curse = { gemId: 'x', remainingMs: 1, durationMs: 1, physTaken: 0, resPen: 0, dealLess: 0, slow: 0 }));
    turnsOn('cursePerPct', ({ dummy }) => (dummy.curse = { gemId: 'x', remainingMs: 1, durationMs: 1, physTaken: 0, resPen: 0, dealLess: 0, slow: 0, count: 2 }), 40);
    const es = arena('mage', ['spark']);
    const d = deriveStats(es.s, [gear({ fullEsPct: 20, energyShield: 100 })]);
    es.s.es = d.maxEs - 1;
    expect(treeIncreased(es.s, d, skillNumbers(d, null), es.dummy)).toBe(0);
    es.s.es = d.maxEs;
    expect(treeIncreased(es.s, d, skillNumbers(d, null), es.dummy)).toBe(20);
  });

  it('counts the pack', () => {
    const a = arena('warrior', ['heavy_strike'], [0, 1, 3, 4, 5, 6]);
    expect(inc(a, 'crowdPct')).toBe(100);
    expect(inc(a, 'duelPct')).toBe(0);
    a.c.monsters = [a.dummy];
    expect(inc(a, 'crowdPct')).toBe(20);
    expect(inc(a, 'duelPct')).toBe(20);
  });

  it('reaches the hits, and a kill starts its 4 seconds', () => {
    expect(damage('warrior', ['heavy_strike'], { nearPct: 100 }) / damage('warrior', ['heavy_strike'], {})).toBeCloseTo(2, 1);
    const a = arena('warrior', ['heavy_strike'], [NEXT]);
    a.other.life = 0;
    run(a.s, a.ctx, 50, { killPct: 10 });
    expect(a.c.killMs).toBeGreaterThan(3900);
    run(a.s, a.ctx, 4000, { killPct: 10 });
    expect(a.c.killMs).toBe(0);
  });
});

describe('hit rules', () => {
  it('armourBreakChance breaks Armour', () => {
    const a = arena('warrior', ['heavy_strike']);
    run(a.s, a.ctx, 10_000, { armourBreakChance: 100 }, () => lost(a.dummy) > 0);
    expect(a.dummy.vulnMs).toBeGreaterThan(3900);
  });

  it('markBurstSplash strikes what is next to the target, and markHits feeds the burst', () => {
    const go = (stats: StatMap) => {
      const a = arena('warrior', ['heavy_strike'], [NEXT]);
      // the burst is the only thing that reaches the neighbour
      a.dummy.mark = { kind: 'x', stacks: 1, maxStacks: 3, remainingMs: 1e6, burst: { damage: [100, 100], type: 'phys' } };
      run(a.s, a.ctx, 30_000, stats, () => !a.dummy.mark);
      return { target: lost(a.dummy), next: lost(a.other) };
    };
    const plain = go({});
    expect(plain.next).toBe(0);
    expect(go({ markBurstSplash: 50 }).next).toBeGreaterThan(0);
    const both = go({ markBurstSplash: 100, markHits: 50 });
    expect(both.target).toBeGreaterThan(plain.target);
    expect(both.next).toBeGreaterThan(go({ markBurstSplash: 100 }).next);
    // the burst itself never counts as one of the hits
    const d = deriveStats(newGame(1), [gear({ markHits: 50 })]);
    expect(markGain(d, { kind: 'x', stacks: 1, maxStacks: 3, remainingMs: 1, dealt: 200, burst: { damage: [0, 0], type: 'phys' } })).toBe(100);
  });

  it('doomHits adds a share of the hits that built the burst, and Chaos Damage', () => {
    const base = arena('mage', ['doom_bolt']);
    const d = deriveStats(base.s, [gear({ doomHits: 50, chaosPct: 100 })]);
    base.dummy.doomDealt = 400;
    expect(doomBurst(d, base.dummy, 100)).toBe(Math.round(100 * d.typeMult.chaos + 200 + 4 * DOOM_HIT_SHARE));
    expect(doomBurst(deriveStats(base.s, [gear({ chaosPct: 100 })]), base.dummy, 100)).toBe(Math.round(100 * d.typeMult.chaos + 4 * DOOM_HIT_SHARE));
    const a = arena('mage', ['doom_bolt']);
    run(a.s, a.ctx, 20_000, { doomHits: 50 }, () => (a.dummy.doom ?? 0) >= 4);
    expect(a.dummy.doomDealt).toBeGreaterThan(0);
    // its poison isn't a hit, so doesn't count
    expect(a.dummy.doomDealt).toBeLessThanOrEqual(lost(a.dummy));
    // it fades with the meter
    a.s.skillBar[0] = null;
    a.dummy.cell = ring(4);
    run(a.s, a.ctx, 30_000, { doomHits: 50 }, () => a.dummy.doom === 0);
    expect(a.dummy.doom === 0 ? a.dummy.doomDealt : 0).toBe(0);
  });

  it('novaElem scales holy novas with increased Elemental and Lightning Damage', () => {
    const nova = (stats: StatMap) => {
      const a = arena('templar', []);
      a.c.asc.novas = 1;
      a.c.asc.novaDamage = 10_000;
      a.c.buffs = [gear(stats)];
      releaseNovas(a.s, a.ctx);
      return lost(a.dummy);
    };
    const plain = nova({ elemPct: 100 });
    expect(nova({})).toBeLessThan(plain);
    expect(nova({ elemPct: 100, novaElem: 50 }) / plain).toBeGreaterThan(1.25);
  });

  it('stunSplash hits enemies next to a stunned one', () => {
    const splash = (stats: StatMap) => {
      const a = arena('warrior', ['heavy_strike'], [NEXT]);
      run(a.s, a.ctx, 10_000, { stunChance: 100, ...stats }, () => lost(a.dummy) > 0);
      return [lost(a.dummy), lost(a.other)];
    };
    expect(splash({})[1]).toBe(0);
    const [hit, next] = splash({ stunSplash: 50 });
    expect(next).toBeGreaterThan(hit * 0.3);
    expect(next).toBeLessThan(hit * 0.6);
  });

  it('coldShatter and poisonBlast burst the dead, without setting each other off', () => {
    for (const [stat, set] of [
      ['coldShatter', (m: MonsterInstance) => (m.chillMs = 1e6)],
      ['poisonBlast', (m: MonsterInstance) => m.dots.push({ kind: 'poison', dps: 0.001, remainingMs: 1e6, durationMs: 1e6, dealt: 0, gemId: 'x' })],
    ] as const) {
      const go = (value: number, ail: boolean) => {
        const a = arena('warrior', [], [NEXT, neighbors(NEXT).find((x) => x !== 2 && !neighbors(2).includes(x))!]);
        a.dummy.life = 0;
        a.dummy.maxLife = 1000;
        const third = a.c.monsters[2];
        for (const m of a.c.monsters) if (ail) set(m);
        a.other.life = 1;
        a.c.actionMs = 1e9; // only the burst may touch it, not your next attack
        run(a.s, a.ctx, 50, { [stat]: value });
        return { other: a.other.life, third: lost(third) };
      };
      expect(go(0, true).other).toBeGreaterThan(0);
      expect(go(10, false).other).toBe(1);
      const burst = go(10, true);
      expect(burst.other, stat).toBeLessThanOrEqual(0);
      expect(burst.third, stat).toBeLessThan(5);
    }
  });

  it('shockArc sends a crit on a shocked enemy to the nearest other', () => {
    const go = (stats: StatMap, shocked = true) => {
      const a = arena('warrior', ['heavy_strike'], [NEXT]);
      if (shocked) {
        a.dummy.shockMs = 1e6;
      }
      run(a.s, a.ctx, 20_000, { critChancePct: 10_000, ...stats }, () => lost(a.dummy) > 0);
      return lost(a.other);
    };
    expect(go({})).toBe(0);
    expect(go({ shockArc: 50 }, false)).toBe(0);
    expect(go({ shockArc: 50 })).toBeGreaterThan(0);
  });

  it('poisonCrit doubles a critical poison, and critBleed always bleeds', () => {
    const go = (stats: StatMap, kind: 'poison' | 'bleed', gem = 'heavy_strike') => {
      const a = arena('warrior', [gem]);
      run(a.s, a.ctx, 20_000, stats, () => lost(a.dummy) > 0);
      return a.dummy.dots.filter((x) => x.kind === kind).length;
    };
    expect(go({ poisonOnHit: 100, critChancePct: 10_000 }, 'poison')).toBe(1);
    expect(go({ poisonOnHit: 100, critChancePct: 10_000, poisonCrit: 1 }, 'poison')).toBe(2);
    expect(go({ poisonOnHit: 100, steadyHand: 1, poisonCrit: 1 }, 'poison')).toBe(1);
    expect(go({ critChancePct: 10_000 }, 'bleed')).toBe(0);
    expect(go({ critChancePct: 10_000, critBleed: 1 }, 'bleed')).toBe(1);
    expect(go({ steadyHand: 1, critBleed: 1 }, 'bleed')).toBe(0);
  });

  it('oneSkill holds while one skill on the bar deals damage', () => {
    const more = (gems: string[]) => {
      const a = arena('warrior', gems);
      const d = deriveStats(a.s, [gear({ oneSkill: 30 })]);
      return treeMore(a.s, d, skillNumbers(d, a.s.skillBar[0]));
    };
    expect(more(['heavy_strike', 'war_cry', 'iron_guard'])).toBeCloseTo(1.3);
    expect(more(['heavy_strike', 'ground_slam'])).toBe(1);
    expect(damage('warrior', ['heavy_strike'], { oneSkill: 100 }) / damage('warrior', ['heavy_strike'], {})).toBeCloseTo(2, 1);
  });

  it('rotation builds over different skills and drops on a repeat', () => {
    const a = arena('warrior', ['heavy_strike', 'ground_slam']);
    const d = deriveStats(a.s, [gear({ rotation: 10 })]);
    const heavy = skillNumbers(d, a.s.skillBar[0]);
    const after = (...ids: string[]) => {
      a.c.rotation = undefined;
      for (const id of ids) rotate(a.c, id);
      return treeMore(a.s, d, heavy);
    };
    expect(after('heavy_strike')).toBe(1);
    expect(after('ground_slam', 'heavy_strike')).toBeCloseTo(1.1);
    expect(after('a', 'b', 'c', 'd', 'e', 'f', 'heavy_strike')).toBeCloseTo(1.4);
    expect(after('a', 'b', 'heavy_strike', 'heavy_strike')).toBe(1);
    // a storm or minion of the same skill doesn't take it
    after('ground_slam', 'heavy_strike');
    a.c.proxying = true;
    expect(treeMore(a.s, d, heavy)).toBe(1);
  });

  it('windupStore gives a blow what you took while winding it up, and never on top of Worldbreaker', () => {
    const blow = (gem: string, stats: StatMap, stored: number) => {
      const a = arena('warrior', [gem]);
      run(a.s, a.ctx, 5000, stats, () => !!a.c.windup);
      a.c.windup!.stored = stored;
      run(a.s, a.ctx, 20_000, stats, () => lost(a.dummy) > 0);
      return lost(a.dummy);
    };
    const plain = blow('titans_blow', {}, 5000);
    expect(blow('titans_blow', { windupStore: 100 }, 0)).toBe(plain);
    expect(blow('titans_blow', { windupStore: 100 }, 5000)).toBeGreaterThan(plain + 4000);
    expect(blow('worldbreaker', { windupStore: 100 }, 5000)).toBe(blow('worldbreaker', {}, 5000));
  });

  it('ringMove damages what you pull and shove', () => {
    const pulled = (stats: StatMap) => {
      const a = arena('ranger', ['harpoon']);
      a.dummy.cell = ring(3);
      run(a.s, a.ctx, 20_000, stats, () => lost(a.dummy) > 0);
      return { dealt: lost(a.dummy), ring: cellRing(a.dummy.cell) };
    };
    const plain = pulled({});
    expect(plain.ring).toBe(2);
    expect(pulled({ ringMove: 100 }).dealt).toBeGreaterThan(plain.dealt);
    const shoved = (stats: StatMap) => {
      const a = arena('warrior', ['war_cry']);
      run(a.s, a.ctx, 10_000, stats, () => cellRing(a.dummy.cell) === 2);
      return lost(a.dummy);
    };
    expect(shoved({})).toBe(0);
    expect(shoved({ ringMove: 100 })).toBeGreaterThan(0);
  });

  it('guardEcho repeats the first hit after a guard, once', () => {
    const go = (stats: StatMap) => {
      const a = arena('warrior', ['heavy_strike']);
      a.c.guardEcho = true;
      const amounts: number[] = [];
      let last = 0;
      run(a.s, a.ctx, 30_000, { steadyHand: 1, ...stats }, () => {
        if (lost(a.dummy) > last) amounts.push(lost(a.dummy) - last);
        last = lost(a.dummy);
        return amounts.length >= 2;
      });
      return amounts;
    };
    const plain = go({});
    const echo = go({ guardEcho: 50 });
    expect(echo[0] / plain[0]).toBeCloseTo(1.5, 1);
    expect(echo[1]).toBe(plain[1]);
    const a = arena('warrior', ['iron_guard']);
    run(a.s, a.ctx, 5000, { guardEcho: 50 }, () => a.c.using === 'iron_guard');
    expect(a.c.guardEcho).toBe(true);
  });

  it('revenge gives your next hit what you took in the last 4 seconds', () => {
    const a = arena('warrior', ['heavy_strike']);
    noteTaken(a.c, 100);
    noteTaken(a.c, 50);
    expect(a.c.revenge).toEqual([{ amount: 150, ms: 4000 }]);
    tickTreeHits(a.c, 1000);
    noteTaken(a.c, 20);
    expect(a.c.revenge).toHaveLength(2);
    tickTreeHits(a.c, 3000);
    expect(a.c.revenge).toEqual([{ amount: 20, ms: 1000 }]);

    const go = (stats: StatMap) => {
      const b = arena('warrior', ['heavy_strike']);
      b.c.revenge = [{ amount: 5000, ms: 1e6 }];
      run(b.s, b.ctx, 20_000, stats, () => lost(b.dummy) > 0);
      return { dealt: lost(b.dummy), left: b.c.revenge?.length };
    };
    const plain = go({});
    const back = go({ revenge: 100 });
    expect(back.dealt).toBeGreaterThan(plain.dealt + 3000);
    expect(back.left).toBe(0);
    // hits on you are what fills it
    const hit = arena('warrior', []);
    hit.dummy.damage = 50;
    hit.dummy.attackMs = 500;
    hit.s.life = 1e6;
    hit.c.actionMs = 1e9;
    run(hit.s, hit.ctx, 10_000, { revenge: 100, lifePct: 1e6 }, () => !!hit.c.revenge?.length);
    expect(hit.c.revenge!.length).toBeGreaterThan(0);
  });

  it('a storm leaves revenge and the guard echo for you', () => {
    const a = arena('mage', ['thunderhead']);
    a.c.revenge = [{ amount: 5000, ms: 1e9 }];
    a.c.guardEcho = true;
    // the storm strikes while the player has nothing else to do
    run(a.s, a.ctx, 10_000, { revenge: 100, guardEcho: 50 }, () => !!a.c.storms?.length);
    a.c.actionMs = 1e9;
    run(a.s, a.ctx, 5000, { revenge: 100, guardEcho: 50 }, () => lost(a.dummy) > 0);
    expect(lost(a.dummy)).toBeGreaterThan(0);
    expect(a.c.revenge).toHaveLength(1);
    expect(a.c.guardEcho).toBe(true);
  });

  it('beheading kills what is nearly dead, but never a boss', () => {
    const go = (boss: boolean, stats: StatMap) => {
      const a = arena('warrior', ['heavy_strike']);
      a.dummy.isBoss = boss;
      a.dummy.maxLife = 1e8;
      a.dummy.life = 9e6;
      let dead = false;
      run(a.s, a.ctx, 10_000, stats, () => (dead = a.dummy.life <= 0) || a.dummy.life < 9e6);
      return dead;
    };
    expect(go(false, {})).toBe(false);
    expect(go(false, { beheading: 10 })).toBe(true);
    expect(go(false, { beheading: 5 })).toBe(false);
    expect(go(true, { beheading: 10 })).toBe(false);
  });

  it('totemFull shares added damage, increases and critical strikes with totems', () => {
    const a = arena('templar', ['flame_totem']);
    const hit = (stats: StatMap) => {
      const d = deriveStats(a.s, [gear({ totemFull: 50, steadyHand: 1, ...stats })]);
      a.dummy.res = { fire: 0, cold: 0, light: 0, chaos: 0 };
      return totemHit(makeCtx(seeded(3)), d, skillNumbers(d, a.s.skillBar[0]), a.dummy, 1000, 'fire', 1);
    };
    const plain = hit({}).amount;
    const share = (TOTEM_SHARE + 50) / 100;
    expect(hit({ spellPct: 100 }).amount - plain).toBeCloseTo(1000 * share, 0);
    expect(hit({ spellColdMin: 100, spellColdMax: 100 }).amount).toBeGreaterThan(plain + 40);
    const crit = hit({ steadyHand: 0, critChancePct: 1e6, spellCritPct: 1e6 });
    expect(crit.crit ? crit.amount : plain * 2).toBeGreaterThan(plain);
    const run2 = (stats: StatMap) => {
      const b = arena('templar', ['war_totem']);
      run(b.s, b.ctx, 20_000, stats);
      return lost(b.dummy);
    };
    expect(run2({ totemFull: 100, fireMin: 50, fireMax: 50 })).toBeGreaterThan(run2({ fireMin: 50, fireMax: 50 }));
  });
});

describe('rules together', () => {
  it('increases that only need a weapon or the skill show in its estimate, as they do in its hits', () => {
    const shown = (classId: ClassId, gem: string, stats: StatMap) => {
      const a = arena(classId, [gem]);
      return skillSummary(deriveStats(a.s, [gear(stats)]), a.s.skillBar[0]).perUse / skillSummary(deriveStats(a.s, [gear({})]), a.s.skillBar[0]).perUse;
    };
    const family = `${deriveStats(arena('warrior', ['heavy_strike']).s).weaponFamily}Pct` as StatKey;
    expect(shown('warrior', 'heavy_strike', { [family]: 30 })).toBeGreaterThan(1.25);
    expect(shown('warrior', 'worldbreaker', { heavyPct: 30 })).toBeGreaterThan(1.25);
    expect(shown('warrior', 'heavy_strike', { basicPct: 30 })).toBeGreaterThan(1.25);
    expect(shown('warrior', 'heavy_strike', { heavyPct: 30, cooldownPct: 30, lifeCostPct: 30 })).toBe(1);
  });

  it("the sheet's DPS counts the weapon in your hands", () => {
    const { s } = arena('warrior', ['heavy_strike']);
    const family = `${deriveStats(s).weaponFamily}Pct` as StatKey;
    expect(deriveStats(s, [gear({ [family]: 30 })]).dps / deriveStats(s, [gear({})]).dps).toBeCloseTo(1.3);
  });

  it('a weapon totem counts increased Damage of every kind once', () => {
    const go = (stats: StatMap) => {
      const a = arena('templar', ['war_totem']);
      run(a.s, a.ctx, 30_000, { physMin: 1000, physMax: 1000, ...stats });
      return lost(a.dummy);
    };
    const a = arena('templar', ['war_totem']);
    const plain = deriveStats(a.s, [gear({})]);
    const more = deriveStats(a.s, [gear({ highestAttrPct: 30 })]);
    expect(go({ highestAttrPct: 30 }) / go({})).toBeCloseTo(more.physMult / plain.physMult, 1);
  });

  it('a meleeless totem hit keeps melee increases to its physical damage', () => {
    const a = arena('templar', ['war_totem']);
    a.dummy.res = { fire: 0, cold: 0, light: 0, chaos: 0 };
    const hit = (meleePct: number) => {
      const d = deriveStats(a.s, [gear({ totemFull: 100, steadyHand: 1, meleePct, fireMin: 1000, fireMax: 1000 })]);
      return totemHit(makeCtx(seeded(3)), d, skillNumbers(d, a.s.skillBar[0]), a.dummy, 0, 'phys', 1).amount;
    };
    expect(hit(100)).toBeCloseTo(hit(0));
  });

  it('one hit after a guard takes Revenge and the Rampart once each, and repeats once', () => {
    const go = (stats: StatMap) => {
      const a = arena('templar', []);
      noteTaken(a.c, 10_000);
      a.c.rampartStored = 10_000;
      a.c.guardEcho = true;
      run(a.s, a.ctx, 5000, { revenge: 100, livingRampart: 50, guardEcho: 100, steadyHand: 1, ...stats }, () => lost(a.dummy) > 0);
      const first = lost(a.dummy);
      expect([a.c.rampartStored, a.c.revenge?.length, a.c.guardEcho]).toEqual([0, 0, undefined]);
      run(a.s, a.ctx, 5000, { revenge: 100, livingRampart: 50, guardEcho: 100, steadyHand: 1, ...stats }, () => lost(a.dummy) > first);
      return [first, lost(a.dummy) - first];
    };
    const [first, second] = go({});
    expect(first).toBeGreaterThan(30_000);
    expect(first).toBeLessThan(100_000);
    expect(second).toBeLessThan(2000);
  });

  it('noCrit leaves Malice full, and no Coup de Grâce fires', () => {
    const a = arena('shadow', []);
    a.c.mech = 1e3;
    let coups = 0;
    const emit = a.ctx.emit;
    a.ctx.emit = (e) => { if (e.t === 'info' && e.text.includes('Coup')) coups += 1; emit(e); };
    run(a.s, a.ctx, 8000, { noCrit: 1, steadyHand: 1 });
    expect(lost(a.dummy)).toBeGreaterThan(0);
    expect(coups).toBe(0);
    expect(a.c.mech).toBeGreaterThan(0);
  });

  it('a Revenant that rose after a burst bursts when it dies for good', () => {
    const a = arena('shadow', [], [NEXT]);
    a.dummy.burstKill = true;
    a.dummy.revenant = true;
    a.dummy.life = 0;
    run(a.s, a.ctx, 50, {});
    expect(a.dummy.life).toBeGreaterThan(0);
    expect(a.dummy.burstKill).toBeUndefined();
  });

  it('an arrow loosed before the tree stats existed still lands for a real number', () => {
    const a = arena('ranger', []);
    const d = deriveStats(a.s) as unknown as Record<string, unknown>;
    for (const k of ['hitForSpells', 'slamFlat', 'treeInc', 'generalInc', 'offhandFamily', 'dotInc', 'dotMore']) delete d[k];
    for (const k of TREE_STAT_KEYS) delete (d.raw as Record<string, unknown>)[k];
    const old = d as unknown as ReturnType<typeof deriveStats>;
    a.c.minionDeathMs = a.c.killMs = 1e6;
    expect(Number.isFinite(treeIncreased(a.s, old, skillNumbers(old, null), a.dummy))).toBe(true);
    expect(treeMore(a.s, old, skillNumbers(old, null))).toBe(1);
  });
});
