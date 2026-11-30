import { describe, expect, it } from 'vitest';
import type { ClassId } from '../src/data/classes';
import { zoneDef } from '../src/data/zones';
import { combatStep, enterZone, makeMonster, startCombat } from '../src/engine/combat';
import { makeCtx } from '../src/engine/context';
import { createSkillGem } from '../src/engine/gems';
import { seeded } from '../src/engine/rng';
import { newGame } from '../src/engine/state';
import { deriveStats } from '../src/engine/stats';
import { thornsPhys } from '../src/engine/treeRules/events';
import type { Buff, StatKey } from '../src/engine/types';
import { armFor, trainingDummy, veteran } from './helpers';

type Stats = Partial<Record<StatKey, number>>;
const gear = (stats: Stats): Buff => ({ id: 'test', source: 'skill', remainingMs: 1e9, durationMs: 1e9, stats });

/** A lone dummy that never swings, and a character with these gems and stats. */
function arena(classId: ClassId, gems: string[], stats: Stats = {}, seed = 7) {
  const s = veteran(newGame(1, { name: 't', classId }), 70);
  s.flaskSlots = s.flaskSlots.map(() => null);
  s.skillBar = s.skillBar.map(() => null);
  gems.forEach((g, i) => {
    s.skillBar[i] = createSkillGem(s, g);
    armFor(s, g);
    s.skillBar[i]!.rules = [{ when: 'always' }];
  });
  s.settings.autoFlee = false;
  const ctx = makeCtx(seeded(seed));
  startCombat(s, ctx, 'mudflats');
  const dummy = trainingDummy(makeMonster(zoneDef('mudflats').monsters[0], false, 1));
  dummy.life = dummy.maxLife = 1e7;
  dummy.attackMs = 1e9;
  s.combat!.monsters = [dummy];
  s.combat!.spawnMs = 1e12;
  s.combat!.buffs.push(gear(stats));
  // nothing from you unless a test asks for it
  if (!gems.length) s.combat!.actionMs = 1e9;
  const d = deriveStats(s);
  s.life = d.maxLife;
  s.mana = d.maxMana;
  return { s, ctx, dummy, d, c: s.combat! };
}
type Arena = ReturnType<typeof arena>;

function run(a: Arena, ms: number, until?: () => boolean) {
  for (let t = 0; t < ms && a.s.combat && !until?.(); t += 50) {
    a.s.mana = 1e6;
    combatStep(a.s, a.ctx, 50, deriveStats(a.s));
  }
}

/** The dummy lands one swing of this size. */
function swing(a: Arena, damage: number, block = false) {
  a.dummy.damage = damage;
  a.dummy.dmgType = 'phys';
  a.dummy.attackTimer = a.dummy.attackMs = 1e9;
  if (block) a.c.blocks = 1;
  combatStep(a.s, a.ctx, 50, deriveStats(a.s));
  a.dummy.attackTimer = 0;
}

describe('Living Rampart', () => {
  it('keeps a shield past its timer', () => {
    const held = (livingRampart: number) => {
      const a = arena('templar', ['bulwark'], { livingRampart });
      a.s.skillBar[0]!.rules = [{ when: 'notActive' }];
      run(a, 3000, () => a.c.shield > 0);
      a.s.skillBar[0] = null;
      a.c.actionMs = 1e9;
      run(a, 10_000);
      return a.c.shield;
    };
    expect(held(0)).toBe(0);
    expect(held(50)).toBeGreaterThan(0);
  });

  it('adds a share of a broken shield to the next hit, once', () => {
    const a = arena('templar', [], { livingRampart: 50, steadyHand: 1 });
    a.c.shield = a.c.shieldMax = 5;
    swing(a, 100);
    expect(a.c.shield).toBe(0);
    expect(a.c.rampartStored).toBeCloseTo(2.5);
    a.c.rampartStored = 1e5;
    a.c.actionMs = 0;
    run(a, 5000, () => !a.c.rampartStored);
    expect(1e7 - a.dummy.life).toBeGreaterThan(9e4);
    expect(a.c.rampartStored).toBe(0);
  });
});

describe('Exertion', () => {
  const exerted = (stats: Stats) => {
    const a = arena('warrior', ['gut_punch'], { steadyHand: 1, ...stats });
    a.c.exertion = 5;
    run(a, 5000, () => a.dummy.life < 1e7);
    return { lost: 1e7 - a.dummy.life, exertion: a.c.exertion! };
  };

  it('exertTwice doubles an Exerted skill, and halves what hits build', () => {
    const plain = exerted({});
    const twice = exerted({ exertTwice: 1 });
    expect(twice.lost / plain.lost).toBeGreaterThan(1.5);
    expect(plain.exertion).toBe(2);
    // two hits at half each
    expect(twice.exertion).toBe(2);
  });

  it('exertionFloor holds after an Exerted skill, with no fight on, and short of full', () => {
    expect(exerted({ exertionFloor: 2 }).exertion).toBe(4);
    const a = arena('warrior', [], { exertionFloor: 9 });
    a.c.monsters = [];
    run(a, 5000);
    expect(a.c.exertion).toBe(4);
  });
});

describe('evadeBlade', () => {
  it('stores up to 5 blades and the next attack throws them', () => {
    const lost = (evadeBlade: number) => {
      const a = arena('ranger', ['heavy_strike'], { evadeBlade, steadyHand: 1 });
      a.c.actionMs = 1e9;
      a.c.evadeMs = 1e9;
      for (let i = 0; i < 7; i++) swing(a, 10);
      expect(a.c.blades ?? 0).toBe(evadeBlade ? 5 : 0);
      a.c.actionMs = 0;
      run(a, 5000, () => a.dummy.life < 1e7);
      expect(a.c.blades ?? 0).toBe(0);
      return 1e7 - a.dummy.life;
    };
    expect(lost(1000) - lost(0)).toBeGreaterThanOrEqual(5 * 40);
  });
});

/** 1000 thorns, with a warrior's increased physical damage from Strength */
const THORNS = Math.round(1000 * thornsPhys(arena('warrior', []).d));

describe('blocking', () => {
  it('blockWard raises a shield', () => {
    const a = arena('templar', [], { blockWard: 10 });
    swing(a, 50, true);
    expect(a.c.shield).toBeCloseTo(a.d.maxLife * 0.1 * (1 + a.d.raw.shieldEffect / 100));
    swing(a, 50, true);
    expect(a.c.shield).toBeCloseTo(a.d.maxLife * 0.1 * (1 + a.d.raw.shieldEffect / 100));
  });

  it('thornsBlock lets thorns answer blocked hits', () => {
    const lost = (thornsBlock: number) => {
      const a = arena('warrior', [], { thornsFlat: 1000, thornsBlock });
      swing(a, 50, true);
      return 1e7 - a.dummy.life;
    };
    expect(lost(0)).toBe(0);
    expect(lost(1)).toBe(THORNS);
  });
});

describe('thorns', () => {
  const lost = (stats: Stats) => {
    const a = arena('warrior', [], stats);
    swing(a, 50);
    return 1e7 - a.dummy.life;
  };

  it('thornsFlat strikes back, thornsPct raises it and the other answers', () => {
    expect(lost({})).toBe(0);
    expect(lost({ thornsFlat: 1000 })).toBe(THORNS);
    expect(lost({ thornsFlat: 1000, thornsPct: 50 })).toBe(THORNS * 1.5);
    const tether = lost({ soulTether: 1 });
    expect(tether).toBeGreaterThan(0);
    expect(lost({ soulTether: 1, thornsPct: 100 }) / tether).toBeCloseTo(2, 0);
    const lash = lost({ flagellantMartyr: 10 });
    expect(lost({ flagellantMartyr: 10, thornsPct: 100 }) / lash).toBeCloseTo(2, 1);
  });

  it('thornsCrit can crit, at your multiplier, unless you cannot crit', () => {
    expect(lost({ thornsFlat: 1000, critChancePct: 1e5 })).toBe(THORNS);
    const multi = arena('warrior', []).d.critMulti / 100;
    const results = new Set(Array.from({ length: 20 }, (_, i) => {
      const a = arena('warrior', [], { thornsFlat: 1000, thornsCrit: 1, critChancePct: 1000 }, i + 1);
      swing(a, 50);
      return 1e7 - a.dummy.life;
    }));
    expect(results).toEqual(new Set([THORNS, Math.round(THORNS * multi)]));
    expect(lost({ thornsFlat: 1000, thornsCrit: 1, critChancePct: 1e5, noCrit: 1 })).toBe(THORNS);
  });

  it('passes by what nothing can hurt', () => {
    const a = arena('warrior', [], { thornsFlat: 1000 });
    a.dummy.immuneMs = 1e9;
    swing(a, 50);
    expect(a.dummy.life).toBe(1e7);
  });
});

describe('deathWard', () => {
  it('survives one killing hit per cooldown, which carries into the next area', () => {
    const a = arena('warrior', [], { deathWard: 60 });
    swing(a, 1e7);
    expect(a.s.combat).not.toBeNull();
    expect(a.s.life).toBeGreaterThan(0);
    expect(a.c.deathWardMs).toBe(60_000);
    run(a, 1000);
    expect(a.c.deathWardMs).toBe(59_000);
    enterZone(a.s, a.ctx, 'mudflats');
    expect(a.s.combat!.deathWardMs).toBe(59_000);
    a.s.combat!.deathWardMs = 0;
  });

  it('a second killing hit kills', () => {
    const a = arena('warrior', [], { deathWard: 60 });
    swing(a, 1e7);
    swing(a, 1e7);
    expect(a.s.combat).toBeNull();
    expect(a.s.lifetime.deaths).toBe(1);
  });
});

describe('critical strikes', () => {
  it('critWard restores Energy Shield', () => {
    const es = (critWard: number) => {
      const a = arena('shadow', ['heavy_strike'], { critWard, energyShield: 500, critChancePct: 1e5 });
      a.s.es = 0;
      a.c.esDelayMs = 1e9;
      run(a, 8000, () => a.dummy.life < 1e7);
      return a.s.es / deriveStats(a.s).maxEs;
    };
    expect(es(0)).toBe(0);
    expect(es(10)).toBeCloseTo(0.1, 1);
  });

  it('flaskOnCrit grants charges', () => {
    const charges = (flaskOnCrit: number) => {
      const a = arena('shadow', ['heavy_strike'], { flaskOnCrit, critChancePct: 1e5 });
      const f = newGame(1, { name: 'x', classId: 'shadow' }).flaskSlots.find(Boolean)!;
      a.s.flaskSlots[0] = { ...f, charges: 0, instill: null };
      run(a, 4000, () => a.dummy.life < 1e7);
      return a.s.flaskSlots[0]!.charges;
    };
    expect(charges(0)).toBe(0);
    expect(charges(100)).toBeGreaterThanOrEqual(1);
  });
});

describe('kills and minions', () => {
  it('cooldownOnKill cuts what is left of every cooldown', () => {
    const left = (cooldownOnKill: number) => {
      const a = arena('warrior', [], { cooldownOnKill });
      a.c.cooldowns[3] = 10_000;
      a.dummy.life = 0;
      combatStep(a.s, a.ctx, 50, deriveStats(a.s));
      return a.c.cooldowns[3];
    };
    expect(left(0)).toBe(9950);
    expect(left(20)).toBeCloseTo(7960);
  });

  it('minionDeathPct raises damage for 6s after a minion dies', () => {
    const a = arena('shadow', ['drowned_thralls'], { minionDeathPct: 40 });
    run(a, 10_000, () => !!a.c.minions?.length);
    expect(a.c.minionDeathMs).toBeUndefined();
    a.c.minions![0].life = 0;
    run(a, 50);
    expect(a.c.minionDeathMs).toBe(6000);
    run(a, 6000);
    expect(a.c.minionDeathMs).toBe(0);

    const hit = (minionDeathMs: number) => {
      const b = arena('warrior', ['heavy_strike'], { minionDeathPct: 100, steadyHand: 1 });
      b.c.minionDeathMs = minionDeathMs;
      run(b, 5000, () => b.dummy.life < 1e7);
      return 1e7 - b.dummy.life;
    };
    expect(hit(1e6) / hit(0)).toBeCloseTo(2, 1);
  });
});

describe('warcries', () => {
  const cry = (stats: Stats, boss = false) => {
    const a = arena('warrior', ['battle_cry'], stats);
    a.dummy.isBoss = boss;
    run(a, 4000, () => a.c.buffs.some((b) => b.warcry));
    return a.c.buffs.find((b) => b.warcry)!.moreDamage!;
  };

  it('warcryCount counts more enemies', () => {
    const one = cry({});
    const per = cry({ warcryCount: 1 }) - one;
    expect(per).toBeGreaterThan(0);
    expect(cry({ warcryCount: 3 })).toBeCloseTo(one + 3 * per);
  });

  it('warcryBoss makes a boss count for more, past the limit', () => {
    expect(cry({ warcryBoss: 1 })).toBe(cry({}));
    expect(cry({ warcryBoss: 1 }, true)).toBeGreaterThan(cry({}, true));
  });
});

describe('costs', () => {
  it('spellRepeatFree: every Nth spell costs no Mana', () => {
    const a = arena('mage', ['void_surge'], { spellRepeatFree: 3 });
    const costs: number[] = [];
    for (let t = 0; costs.length < 6 && t < 60_000; t += 50) {
      a.s.mana = a.d.maxMana / 2;
      const before = a.c.paidSpells ?? 0;
      combatStep(a.s, a.ctx, 50, deriveStats(a.s));
      if ((a.c.paidSpells ?? 0) > before) costs.push(a.d.maxMana / 2 - a.s.mana);
    }
    expect(costs.map((x) => x > 0)).toEqual([true, true, false, true, true, false]);
  });

  it('lifeCostRefund gives back a share of a Life cost over 4s', () => {
    const a = arena('warrior', ['blood_ward'], { lifeCostRefund: 40 });
    run(a, 3000, () => a.c.heals.length > 0);
    const heal = a.c.heals[0];
    expect(heal.remainingMs).toBeGreaterThan(3900);
    expect(heal.perMs * 4000).toBeCloseTo(a.d.maxLife * 0.1 * 0.4, -1);
    expect(arena('warrior', ['blood_ward']).c.heals).toHaveLength(0);
  });
});

describe('deathWard with rules that change dying', () => {
  for (const [name, stats] of [["Knife's Edge", { knifesEdge: 1 }], ['Chaos Inoculation', { chaosInoculation: 1 }], ['Debt of Stone', { debtOfStone: 1 }]] as const) {
    it(`${name}: one hit is survived at 1 Life, the next one kills`, () => {
      const a = arena('templar', [], { deathWard: 60, ...stats });
      a.s.es = 0;
      a.s.life = 1;
      swing(a, 1e6);
      expect([a.s.combat !== null, a.s.life]).toEqual([true, 1]);
      a.s.debtQueue = [];
      a.s.es = 0;
      swing(a, 1e6);
      expect(a.s.combat).toBeNull();
    });
  }

  it('Eternal Hunger keeps you up by itself and leaves the ward ready', () => {
    const a = arena('templar', [], { deathWard: 60, eternalHunger: 1 });
    a.s.es = 0;
    a.s.life = 1;
    swing(a, 1e6);
    expect([a.s.life, a.c.deathWardMs ?? 0]).toEqual([1, 0]);
  });
});
