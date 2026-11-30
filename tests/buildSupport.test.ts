import { describe, expect, it } from 'vitest';
import { baseDef, UNIQUES } from '../src/data/bases';
import { activeGemDef, gemAct, gemReqLevel, MAPS_GEM_ACT } from '../src/data/gems';
import { BONUS_UNIQUES } from '../src/data/maps';
import { describeStat } from '../src/data/statText';
import { worldDropUniques } from '../src/data/uniqueDrops';
import { uniqueDropsIn } from '../src/data/uniqueList';
import type { ClassId } from '../src/data/classes';
import { zoneDef } from '../src/data/zones';
import { BRAND_RETALIATION, combatStep, makeMonster, releaseNovas, startCombat } from '../src/engine/combat';
import { makeCtx } from '../src/engine/context';
import { createSkillGem, skillNumbers } from '../src/engine/gems';
import { createUnique } from '../src/engine/items';
import { longshotMore, novaStore } from '../src/engine/mechanics';
import { seeded } from '../src/engine/rng';
import { newGame } from '../src/engine/state';
import { deriveStats, itemStats, rawStats } from '../src/engine/stats';
import type { Buff, GameState, StatKey } from '../src/engine/types';
import { armFor, trainingDummy, veteran } from './helpers';

/** Rules from docs/BUILD_SUPPORT_PLAN.md: skills that do what they say, and damage that grows with gear. */
type Stats = Partial<Record<StatKey, number>>;
const gear = (stats: Stats): Buff => ({ id: 'test', source: 'skill', remainingMs: 1e9, durationMs: 1e9, stats });

function arena(classId: ClassId, gems: string[], stats: Stats = {}, more: number[] = [], setup?: (s: GameState) => void) {
  const s = veteran(newGame(1, { name: 't', classId }), 95);
  s.flaskSlots = s.flaskSlots.map(() => null);
  s.skillBar = s.skillBar.map(() => null);
  gems.forEach((g, i) => {
    s.skillBar[i] = createSkillGem(s, g);
    armFor(s, g);
    s.skillBar[i]!.rules = [{ when: 'always' }];
  });
  s.settings.autoFlee = false;
  setup?.(s);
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
  s.combat!.buffs.push(gear(stats));
  if (!gems.length) s.combat!.actionMs = 1e9;
  const d = deriveStats(s);
  s.life = d.maxLife;
  s.mana = d.maxMana;
  return { s, ctx, d, c: s.combat!, dummy: dummies[0], other: dummies[1] };
}
type Arena = ReturnType<typeof arena>;

function run(a: Arena, ms: number, until?: () => boolean) {
  for (let t = 0; t < ms && a.s.combat && !until?.(); t += 50) {
    a.s.mana = 1e6;
    combatStep(a.s, a.ctx, 50, deriveStats(a.s));
  }
}
function swing(a: Arena, damage: number, type: 'phys' | 'fire' = 'phys') {
  a.dummy.damage = damage;
  a.dummy.dmgType = type;
  a.dummy.attackTimer = a.dummy.attackMs = 1e9;
  combatStep(a.s, a.ctx, 50, deriveStats(a.s));
  a.dummy.attackTimer = 0;
}
const lost = (m: { life: number }) => 1e7 - m.life;

describe('Marks', () => {
  it('using one Mark skill over and over builds it to a burst', () => {
    const a = arena('warrior', ['sunder_mark'], {}, [3]);
    let seen = 0;
    run(a, 120_000, () => {
      seen = Math.max(seen, a.dummy.mark?.stacks ?? 0);
      return lost(a.other) > 0;
    });
    expect(seen).toBeGreaterThanOrEqual(4);
    expect(lost(a.other)).toBeGreaterThan(0);
  });

  it('a burst grows with the hits that built it', () => {
    const burst = (dealt: number) => {
      const a = arena('warrior', ['heavy_strike'], {}, [3]);
      a.dummy.mark = { kind: 'x', stacks: 4, maxStacks: 5, remainingMs: 1e6, dealt, burst: { damage: [10, 10], type: 'phys', radius: 1 } };
      run(a, 30_000, () => !a.dummy.mark);
      return lost(a.other);
    };
    expect(burst(10_000)).toBeGreaterThan(burst(0) + 1000);
  });

  it('a weapon Mark bursts for its share of the weapon', () => {
    for (const id of ['sunder_mark', 'fracture_mark']) expect(activeGemDef(id).effect.markBurst!.weaponPct).toBeGreaterThan(0);
  });

  it('Martyrdom Brand pays back what its shield absorbed', () => {
    const a = arena('warrior', []);
    a.s.skillBar[0] = createSkillGem(a.s, 'martyrdom_brand');
    a.c.buffs.push({ id: 'martyrdom_brand', source: 'skill', remainingMs: 1e6, durationMs: 1e6 });
    a.c.shield = a.c.shieldMax = 1e6;
    for (let i = 0; i < 4; i++) swing(a, 400);
    expect(a.dummy.mark?.stacks).toBe(4);
    expect(lost(a.dummy)).toBe(0);
    const absorbed = 1e6 - a.c.shield;
    swing(a, 400);
    expect(a.dummy.mark).toBeUndefined();
    expect(lost(a.dummy)).toBeGreaterThanOrEqual(absorbed * BRAND_RETALIATION * 0.5);
  });
});

describe('warcries', () => {
  it('Death Rattle bursts the next corpse, once', () => {
    const a = arena('warrior', [], {}, [3]);
    a.c.buffs.push({ id: 'death_rattle', source: 'skill', remainingMs: 1e6, durationMs: 1e6, rattle: 40 });
    a.dummy.maxLife = 1000;
    a.dummy.life = 0;
    const other = a.other;
    run(a, 100);
    expect(lost(other)).toBeGreaterThan(200);
    expect(a.c.buffs.find((b) => b.id === 'death_rattle')!.rattle).toBeUndefined();
  });

  it('Dark Howl turns spells to chaos', () => {
    const a = arena('mage', ['fireball']);
    a.c.buffs.push({ id: 'dark_howl', source: 'skill', remainingMs: 1e6, durationMs: 1e6, spellChaos: 100 });
    const types = new Set<string>();
    const emit = a.ctx.emit;
    a.ctx.emit = (e) => {
      if (e.t === 'hit' && e.target === 'monster' && !e.dot && e.amount) types.add(e.dmgType!);
      emit(e);
    };
    run(a, 10_000);
    expect([types.has('chaos'), types.has('fire')]).toEqual([true, false]);
  });
});

describe('Doom', () => {
  it('Doomsday bursts at once, harder with more Doom', () => {
    const burst = (doom: number) => {
      const a = arena('mage', ['doomsday'], { steadyHand: 1 });
      a.dummy.doom = doom;
      run(a, 20_000, () => lost(a.dummy) > 100);
      return lost(a.dummy);
    };
    expect(burst(15)).toBeGreaterThan(burst(0) * 1.2);
  });

  it('a burst grows with chaos damage', () => {
    const burst = (stats: Stats) => {
      const a = arena('mage', ['entropy'], { steadyHand: 1, ...stats });
      a.dummy.doom = 19;
      run(a, 20_000, () => a.dummy.doom === 0);
      return lost(a.dummy);
    };
    expect(burst({ chaosPct: 200 })).toBeGreaterThan(burst({}) * 1.5);
  });
});

describe('totems and Chaos Inoculation', () => {
  it('totems use added damage and spell damage', () => {
    const go = (stats: Stats) => {
      const a = arena('templar', ['flame_totem'], { steadyHand: 1, ...stats });
      run(a, 15_000);
      return lost(a.dummy);
    };
    const plain = go({});
    expect(go({ spellPct: 100 })).toBeGreaterThan(plain * 1.2);
    expect(go({ spellFireMin: 200, spellFireMax: 200 })).toBeGreaterThan(plain * 1.5);
  });

  it('Chaos Inoculation gives spells lightning damage', () => {
    const { s } = arena('mage', []);
    const es = { energyShield: 2000 };
    expect(deriveStats(s, [gear({ ...es, chaosInoculation: 1 })]).spellHit.light[0]).toBeGreaterThan(deriveStats(s, [gear(es)]).spellHit.light[0]);
  });
});

describe('ascendancy uniques do what they say', () => {
  const asc = (id: GameState['ascendancy']['id']) => (s: GameState) => {
    s.ascendancy.id = id;
  };

  it('Diadem holds a fourth nova', () => {
    const a = arena('templar', [], { lightkeeperPrism: 30 }, [], asc('lightkeeper'));
    expect(novaStore(a.d)).toBe(4);
  });

  it('Horizon String counts every ring as far', () => {
    const a = arena('ranger', [], { longshotSnipe: 40 }, [], asc('longshot'));
    a.c.mech = 5;
    expect(longshotMore(a.s, a.d, 1)).toBe(longshotMore(a.s, a.d, 4));
  });

  it('Cord of the Seven Scourges stops self-harm at 35% Life', () => {
    const a = arena('templar', ['heavy_strike'], { flagellantMartyr: 30 }, [], asc('flagellant'));
    let low = Infinity;
    run(a, 60_000, () => {
      low = Math.min(low, a.s.life);
      a.s.life = Math.min(a.s.life, a.d.maxLife * 0.37);
      return false;
    });
    expect(low).toBeGreaterThanOrEqual(a.d.maxLife * 0.349);
  });

  it('Bastion of the Unmoved crushes attackers', () => {
    const a = arena('warrior', [], { anvilRetaliate: 30 }, [], asc('anvil'));
    swing(a, 50);
    expect(a.dummy.crushMs).toBeGreaterThan(0);
  });

  it('Crown of the Void Sovereign softens elemental hits from ring 1', () => {
    const taken = (voidGaze: number) => {
      const a = arena('mage', [], { voidGaze });
      const before = a.s.life + a.s.es;
      swing(a, 200, 'fire');
      return before - a.s.life - a.s.es;
    };
    expect(taken(50)).toBeLessThan(taken(0) * 0.7);
  });
});

describe('build uniques, supports, meters and offhands', () => {
  const asc = (id: GameState['ascendancy']['id'], ...nodes: string[]) => (s: GameState) => {
    s.ascendancy.id = id;
    s.ascendancy.nodes = nodes;
  };

  it('every build unique makes a real item whose stats all have text', () => {
    const s = newGame(1, { name: 't', classId: 'warrior' });
    const first = UNIQUES.findIndex((u) => u.id === 'long_shout');
    const last = UNIQUES.findIndex((u) => u.id === 'deep_pocket');
    expect(last - first).toBe(23);
    for (const u of UNIQUES.slice(first, last + 1)) {
      const item = createUnique(s, u.id, 85, seeded(3));
      for (const [k, v] of Object.entries(itemStats(item))) expect(describeStat(k as StatKey, v!), `${u.id} ${k}`).not.toBe(`${k}: ${v}`);
    }
  });

  it('attribute uniques favour their own class, and work for anyone', () => {
    const worn = (classId: ClassId) => {
      const s = newGame(1, { name: 't', classId });
      s.equipment.gloves = createUnique(s, 'mountainblood', 85, seeded(3));
      return rawStats(s).strDamage;
    };
    expect(worn('mage')).toBeGreaterThan(0);
    expect(worn('templar')).toBeCloseTo(worn('mage') * 1.25);
    expect(worn('warrior')).toBeCloseTo(worn('mage') * 1.5);
  });

  it('Weight of Strength grows with Strength, up to its limit', () => {
    const more = (str: number) => {
      const a = arena('warrior', ['heavy_strike']);
      a.s.skillBar[0]!.supports = [{ supportId: 'weight_of_strength' } as never];
      return skillNumbers(deriveStats(a.s, [gear({ str })]), a.s.skillBar[0]).mods.moreDamage;
    };
    expect(more(200)).toBeGreaterThan(more(0));
    expect(more(1e5)).toBe(40);
  });

  it('a Bleeding enemy dying nearby sets off a Riposte', () => {
    const go = (bleeds: boolean) => {
      const a = arena('duelist', [], { steadyHand: 1 }, [3]);
      if (bleeds) a.dummy.dots.push({ kind: 'bleed', dps: 0.01, remainingMs: 1e6, durationMs: 1e6, dealt: 0, gemId: 'x' });
      a.dummy.life = 0;
      run(a, 100);
      return lost(a.other);
    };
    expect(go(false)).toBe(0);
    expect(go(true)).toBeGreaterThan(0);
  });

  it('Warcries raise Rage, Mark bursts raise Momentum, and Life costs fill Fervor', () => {
    const rage = arena('warrior', ['battle_cry'], {}, [3, 4]);
    run(rage, 3000, () => rage.c.mech > 0);
    expect(rage.c.mech).toBeGreaterThanOrEqual(3);
    const mom = arena('ranger', ['barrage']);
    mom.dummy.mark = { kind: 'x', stacks: 4, maxStacks: 5, remainingMs: 1e6, burst: { damage: [1, 1], type: 'phys' } };
    let before = 0;
    run(mom, 20_000, () => {
      if (mom.dummy.mark) before = mom.c.mech;
      return !mom.dummy.mark;
    });
    expect(mom.c.mech).toBeGreaterThan(before);
    const fervor = arena('templar', ['blood_lance']);
    run(fervor, 10_000, () => fervor.c.mech > 0);
    expect(fervor.c.mech).toBeGreaterThan(0);
  });

  it('Skybound Jess sends a second hawk at the next enemy', () => {
    const go = (secondHawk: number) => {
      const a = arena('ranger', [], { secondHawk, steadyHand: 1 }, [3], asc('falconer'));
      run(a, 10_000);
      return Math.min(lost(a.dummy), lost(a.other));
    };
    expect(go(0)).toBe(0);
    expect(go(1)).toBeGreaterThan(0);
  });

  it('Glass Rampart strikes with what an unbroken shield had left', () => {
    const a = arena('warrior', [], { glassRampart: 200 });
    a.c.shield = a.c.shieldMax = 1000;
    a.c.buffs.push({ id: 'bulwark', source: 'skill', remainingMs: 100, durationMs: 100 });
    run(a, 300);
    expect(lost(a.dummy)).toBeGreaterThan(500);
  });

  it('Answering Choir uses its skill when a nova goes off', () => {
    const go = (support: boolean) => {
      const a = arena('templar', ['fireball'], { steadyHand: 1 }, [], asc('lightkeeper'));
      a.s.skillBar[0]!.rules = [{ when: 'manual' } as never];
      if (support) a.s.skillBar[0]!.supports = [{ supportId: 'answering_choir' } as never];
      a.c.actionMs = 1e9;
      a.c.asc.novas = 1;
      a.c.asc.novaDamage = 1;
      releaseNovas(a.s, a.ctx);
      return lost(a.dummy);
    };
    expect(go(true)).toBeGreaterThan(go(false));
  });

  it('a retired masterwork drops from its boss as a bonus, not from the world', () => {
    const ids = Object.values(BONUS_UNIQUES).flat();
    expect(ids).toHaveLength(11);
    for (const id of ids.filter((x) => !x.startsWith('u_flask_'))) {
      expect(uniqueDropsIn(UNIQUES.find((u) => u.id === id)!).join()).toMatch(/bonus drop/);
      expect(worldDropUniques(100).some((u) => u.id === id)).toBe(false);
    }
  });

  it('war horns, grave idols and reliquaries are offhands with their own built-in mods', () => {
    for (const id of ['godcaller_horn', 'oblivion_idol', 'empyrean_reliquary']) {
      const b = baseDef(id);
      expect(b.slot).toBe('offhand');
      expect(b.implicits!.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('the first gem of each Maps kind is open before Maps', () => {
    for (const id of ['battle_cry', 'ice_totem', 'gut_punch', 'sunder_mark', 'rend', 'doom_bolt', 'void_surge', 'brand_of_ruin']) {
      expect(gemReqLevel(id), id).toBeLessThan(60);
      expect(gemAct(id), id).toBeLessThan(MAPS_GEM_ACT);
    }
  });
});
