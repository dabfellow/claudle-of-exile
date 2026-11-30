import { describe, expect, it } from 'vitest';
import { zoneDef } from '../src/data/zones';
import { DEFAULT_ATTACK } from '../src/data/gems';
import { combatStep, makeMonster, startCombat } from '../src/engine/combat';
import { makeCtx } from '../src/engine/context';
import { ailmentNumbers, createSkillGem, skillNumbers, skillSummary } from '../src/engine/gems';
import { seeded } from '../src/engine/rng';
import { newGame } from '../src/engine/state';
import { deriveStats, type Derived } from '../src/engine/stats';
import { avoidsAilments, skillIncreased, slamPhys, treePen } from '../src/engine/treeRules/stacking';
import { activeGemDef } from '../src/data/gems';
import type { Buff, GameState, StatKey } from '../src/engine/types';
import { armFor, trainingDummy, veteran } from './helpers';

type Part = Partial<Record<StatKey, number>>;
const gear = (stats: Part): Buff => ({ id: 'test', source: 'skill', remainingMs: 1e9, durationMs: 1e9, stats });
const flask = (id: string): Buff => ({ id, source: 'flask', remainingMs: 1e9, durationMs: 1e9 });

/** Stats with and without the stat under test, on the same base. */
function pair(stat: Part, base: Part = {}, extra: Buff[] = []): { off: Derived; on: Derived } {
  const s = newGame(1);
  return { off: deriveStats(s, [gear(base), ...extra]), on: deriveStats(s, [gear(base), gear(stat), ...extra]) };
}
const pct = (d: Derived, t: 'phys' | 'fire' | 'cold' | 'light' | 'chaos') => d.typeMult[t] * 100;
/** Every damage type's own increase rose by this much. */
function expectGeneral({ off, on }: { off: Derived; on: Derived }, by: number) {
  for (const t of ['phys', 'fire', 'cold', 'light', 'chaos'] as const) expect(pct(on, t) - pct(off, t)).toBeCloseTo(by, 5);
  expect(on.physMult).toBe(on.typeMult.phys);
}

function arena(gems: string[], stats: Part = {}) {
  const s = veteran(newGame(1, { name: 't', classId: 'exile' }), 70);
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
  const dummy = trainingDummy(makeMonster(zoneDef('mudflats').monsters[0], false, 1));
  dummy.life = dummy.maxLife = 1e8;
  dummy.attackMs = 1e9;
  dummy.cell = 0;
  s.combat!.monsters = [dummy];
  s.combat!.spawnMs = 1e12;
  const buffs = [gear({ str: 900, dex: 900, int: 900 }), gear(stats)];
  s.combat!.buffs = buffs;
  s.life = deriveStats(s).maxLife;
  s.mana = deriveStats(s).maxMana;
  return { s, ctx, dummy };
}

function run(s: GameState, ctx: ReturnType<typeof makeCtx>, ms: number) {
  for (let t = 0; t < ms && s.combat; t += 50) {
    s.mana = 1e5;
    combatStep(s, ctx, 50, deriveStats(s));
  }
}

/** Damage done to the dummy in 20s with the same rolls. */
function dealt(gem: string, stats: Part = {}, res = 0): number {
  const { s, ctx, dummy } = arena([gem], stats);
  for (const t of ['fire', 'cold', 'light', 'chaos'] as const) dummy.res[t] = res;
  run(s, ctx, 20000);
  return 1e8 - dummy.life;
}

describe('attributes as damage', () => {
  it('strDamage adds physical attack damage per 10 Strength', () => {
    const { off, on } = pair({ strDamage: 2 }, { str: 500 });
    expect(on.hit.phys[0] - off.hit.phys[0]).toBeCloseTo(((on.attributes.str * 2) / 10) * on.physMult, -0.5);
    expect(on.hit.phys[1] - off.hit.phys[1]).toBeCloseTo(((on.attributes.str * 2 * 1.6) / 10) * on.physMult, -0.5);
    expect(on.dps).toBeGreaterThan(off.dps);
  });

  it('dexCrit adds critical strike multiplier per 10 Dexterity', () => {
    const { off, on } = pair({ dexCrit: 2 }, { dex: 300 });
    expect(on.critMulti - off.critMulti).toBeCloseTo((on.attributes.dex * 2) / 10);
  });

  it('intSpell adds lightning to spells only', () => {
    const { off, on } = pair({ intSpell: 1 }, { int: 300 });
    expect(on.spellHit.light[0]).toBeCloseTo((on.attributes.int / 10) * on.typeMult.light, -0.5);
    expect(on.spellHit.light[1]).toBeCloseTo(((on.attributes.int * 2.5) / 10) * on.typeMult.light, -0.5);
    expect(on.hit).toEqual(off.hit);
  });

  it('lowestAttrPct and highestAttrPct read their attribute', () => {
    const low = pair({ lowestAttrPct: 3 }, { str: 400, dex: 200, int: 100 });
    expectGeneral(low, (low.on.attributes.int * 3) / 10);
    const high = pair({ highestAttrPct: 3 }, { str: 400, dex: 200, int: 100 });
    expectGeneral(high, (high.on.attributes.str * 3) / 25);
  });

  it('attrBalancedPct needs all three within 20%', () => {
    expectGeneral(pair({ attrBalancedPct: 30 }, { allAttr: 500 }), 30);
    expectGeneral(pair({ attrBalancedPct: 30 }, { str: 500 }), 0);
  });

  it('strNoLife, dexNoEvasion and intNoMana take the attribute gains away', () => {
    const life = pair({ strNoLife: 1 }, { str: 400 });
    expect(life.off.maxLife - life.on.maxLife).toBeCloseTo(life.on.attributes.str / 2, -0.5);
    const eva = pair({ dexNoEvasion: 1 }, { dex: 400, evasion: 1000 });
    expect(eva.on.evasion).toBeLessThan(eva.off.evasion);
    expect(eva.on.evasion).toBe(Math.round(1000 * (1 + eva.on.raw.evasionPct / 100)));
    const mana = pair({ intNoMana: 1 }, { int: 400 });
    expect(mana.off.maxMana - mana.on.maxMana).toBeCloseTo(mana.on.attributes.int / 2, -0.5);
  });
});

describe('pools and defences as damage', () => {
  it('manaAttack is cold for attacks, and not for spells', () => {
    const { off, on } = pair({ manaAttack: 5 }, { mana: 1000 });
    expect(on.hit.cold[0] - off.hit.cold[0]).toBeCloseTo(((on.maxMana * 5) / 100) * on.typeMult.cold, -0.5);
    expect(on.hitForSpells).toEqual(off.hit);
    expect(dealt('spark', { manaAttack: 50 })).toBe(dealt('spark'));
    expect(dealt('heavy_strike', { manaAttack: 50 })).toBeGreaterThan(dealt('heavy_strike'));
  });

  it('esSpell is lightning for spells', () => {
    const { on } = pair({ esSpell: 5 }, { energyShield: 2000 });
    expect(on.maxEs).toBeGreaterThan(1500);
    expect(on.spellHit.light[0]).toBeCloseTo(((on.maxEs * 5) / 100) * on.typeMult.light, -0.5);
    expect(dealt('spark', { esSpell: 8, energyShield: 2000 })).toBeGreaterThan(dealt('spark', { energyShield: 2000 }));
  });

  it('evasionAttack and armourAttack read the final defences', () => {
    const eva = pair({ evasionAttack: 5 }, { evasion: 2000 });
    expect(eva.on.hit.phys[0] - eva.off.hit.phys[0]).toBeCloseTo(((eva.on.evasion * 5) / 100) * eva.on.physMult, -0.5);
    const arm = pair({ armourAttack: 5 }, { armour: 2000 });
    expect(arm.on.hit.phys[0] - arm.off.hit.phys[0]).toBeCloseTo(((arm.on.armour * 5) / 100) * arm.on.physMult, -0.5);
    // Bastion moves Evasion to Armour before either is read
    const bastion = pair({ evasionAttack: 5 }, { evasion: 2000, bastion: 1 });
    expect(bastion.on.hit.phys).toEqual(bastion.off.hit.phys);
  });

  it('noArmour leaves no Armour, for armourAttack too', () => {
    const { on } = pair({ noArmour: 1 }, { armour: 2000, evasion: 500 });
    expect(on.armour).toBe(0);
    expect(on.evasion).toBeGreaterThan(0);
    const none = pair({ armourAttack: 5 }, { armour: 2000, noArmour: 1 });
    expect(none.on.hit.phys).toEqual(none.off.hit.phys);
  });

  it('lifeSlam adds to wind-up and slam skills only', () => {
    const { on } = pair({ lifeSlam: 5 }, { life: 2000 });
    const want = ((on.maxLife * 5) / 100) * on.physMult;
    for (const id of ['titans_blow', 'ground_slam', 'meteor', 'siege_shot']) expect(slamPhys(on, activeGemDef(id))).toBeCloseTo(want);
    expect(slamPhys(on, activeGemDef('heavy_strike'))).toBe(0);
    for (const id of ['titans_blow', 'ground_slam', 'meteor']) {
      expect(dealt(id, { lifeSlam: 10 })).toBeGreaterThan(dealt(id));
      const gem = createSkillGem(newGame(1), id);
      const { off, on: more } = pair({ lifeSlam: 10 }, { life: 2000 });
      expect(skillSummary(more, gem).perUse).toBeGreaterThan(skillSummary(off, gem).perUse);
    }
    expect(dealt('heavy_strike', { lifeSlam: 10 })).toBe(dealt('heavy_strike'));
  });
});

describe('other stats as increases', () => {
  it('moveToSpeed', () => {
    const { off, on } = pair({ moveToSpeed: 4 }, { moveSpeedPct: 50 });
    expect(on.castSpeed - off.castSpeed).toBeCloseTo((on.raw.moveSpeedPct * 4) / 1000);
    expect(on.attackSpeed).toBeGreaterThan(off.attackSpeed);
  });

  it('resOverDamage sums what the three resistances have past the cap', () => {
    const { off, on } = pair({ resOverDamage: 2 }, { fireRes: 85, coldRes: 95, lightRes: 10 });
    const over = on.raw.fireRes - 75 + on.raw.coldRes - 75;
    expect(pct(on, 'fire') - pct(off, 'fire')).toBeCloseTo(2 * over);
    expect(pct(on, 'phys')).toBe(pct(off, 'phys'));
    const under = pair({ resOverDamage: 2 }, { fireRes: 20 });
    expect(pct(under.on, 'fire')).toBe(pct(under.off, 'fire'));
  });

  it('blockDamage stops at the block cap', () => {
    const some = pair({ blockDamage: 1 }, { blockChance: 40 });
    expectGeneral(some, some.on.raw.blockChance);
    expectGeneral(pair({ blockDamage: 1 }, { blockChance: 200 }), 75);
  });

  it('rarityDamage', () => {
    const r = pair({ rarityDamage: 2 }, { itemRarity: 100 });
    expectGeneral(r, (r.on.itemRarity * 2) / 10);
  });

  it('flaskStackPct counts drunk flasks', () => {

    const s = newGame(1);
    const ids = s.flaskSlots.filter((f) => f).map((f) => f!.flaskId).slice(0, 2);
    expect(ids.length).toBeGreaterThan(0);
    expectGeneral(pair({ flaskStackPct: 8 }, {}, ids.map(flask)), 8 * ids.length);
  });

  it('accuracyDamage and spellToAttack help attacks only', () => {
    const acc = pair({ accuracyDamage: 2 }, { accuracy: 1000 });
    expect(skillIncreased(acc.on, DEFAULT_ATTACK)).toBeCloseTo((acc.on.accuracy * 2) / 100);
    expect(skillIncreased(acc.on, activeGemDef('fireball'))).toBe(0);
    expect(acc.on.dps).toBeGreaterThan(acc.off.dps);
    const spell = pair({ spellToAttack: 50 }, { spellPct: 80 });
    expect(skillIncreased(spell.on, DEFAULT_ATTACK)).toBeCloseTo(40);
    expect(skillIncreased(spell.on, activeGemDef('fireball'))).toBe(0);
    expect(dealt('heavy_strike', { spellToAttack: 100, spellPct: 100 }) / dealt('heavy_strike')).toBeCloseTo(2, 1);
  });

  it('attackToSpell gives spells physical and melee increases, physical spells only the melee part', () => {
    const { on } = pair({ attackToSpell: 50 }, { physPct: 60, meleePct: 40 });
    const str = on.attributes.str * 0.2;
    expect(skillIncreased(on, activeGemDef('fireball'))).toBeCloseTo((on.raw.physPct + str + 40) / 2);
    expect(skillIncreased(on, activeGemDef('blood_lance'))).toBeCloseTo(20);
    expect(skillIncreased(on, DEFAULT_ATTACK)).toBe(0);
    const gem = createSkillGem(newGame(1), 'fireball');
    const { off, on: more } = pair({ attackToSpell: 50 }, { physPct: 100 });
    expect(skillSummary(more, gem).perUse).toBeGreaterThan(skillSummary(off, gem).perUse * 1.4);
  });

  it('spellChaos adds chaos to spells', () => {
    const { off, on } = pair({ spellChaosMin: 50, spellChaosMax: 70 }, { chaosPct: 100 });
    expect(on.spellHit.chaos).toEqual([100, 140]);
    const gem = createSkillGem(newGame(1), 'fireball');
    expect(skillSummary(on, gem).perUse).toBeGreaterThan(skillSummary(off, gem).perUse);
    expect(dealt('spark', { spellChaosMin: 50, spellChaosMax: 70 })).toBeGreaterThan(dealt('spark'));
    expect(dealt('heavy_strike', { spellChaosMin: 50, spellChaosMax: 70 })).toBe(dealt('heavy_strike'));
  });

  it('windupSpeed shortens wind-ups and nothing else', () => {
    const { off, on } = pair({ windupSpeed: 25 });
    const s = newGame(1);
    const time = (d: Derived, id: string) => skillNumbers(d, createSkillGem(s, id)).actionMs;
    expect(time(off, 'titans_blow') / time(on, 'titans_blow')).toBeCloseTo(1.25);
    expect(time(on, 'heavy_strike')).toBe(time(off, 'heavy_strike'));
  });
});

describe('damage over time and crits', () => {
  it('dotPct adds to ailment increases, critToDot multiplies', () => {
    const s = newGame(1);
    const bleed = (d: Derived) => ailmentNumbers(d, skillNumbers(d, createSkillGem(s, 'gash')), { kind: 'bleed', pctPerSec: 10, durationMs: 1000 }).pctPerSec;
    const dot = pair({ dotPct: 50 }, { bleedPct: 50 });
    expect(bleed(dot.off)).toBeCloseTo(15);
    expect(bleed(dot.on)).toBeCloseTo(20);
    const crit = pair({ critToDot: 50 }, { critMulti: 100 });
    expect(bleed(crit.on) / bleed(crit.off)).toBeCloseTo(1 + (crit.on.critMulti - 150) / 200);
  });

  it('noCrit stops every crit, Mega Crits included', () => {
    const { on } = pair({ noCrit: 1 }, { critChancePct: 1000 });
    expect(on.critChance).toBe(0);
    for (const stats of [{ noCrit: 1, critChancePct: 1000, critMulti: 500 }, { noCrit: 1, knifesEdge: 1 }] as Part[]) {
      const { s, ctx } = arena(['heavy_strike'], stats);
      run(s, ctx, 10000);
      const hits = ctx.events.filter((e) => e.t === 'hit' && e.target === 'monster' && !e.dot);
      expect(hits.length).toBeGreaterThan(3);
      expect(hits.some((e) => e.t === 'hit' && e.crit)).toBe(false);
    }
    const gem = createSkillGem(newGame(1), 'heavy_strike');
    const { off, on: none } = pair({ noCrit: 1 }, { critChancePct: 500, critMulti: 200 });
    expect(skillSummary(none, gem).perUse).toBeLessThan(skillSummary(off, gem).perUse);
  });

  it('elemPen and chaosPen cut through resistance', () => {
    const { on } = pair({ elemPen: 10, chaosPen: 20 });
    expect([treePen(on, 'fire'), treePen(on, 'chaos'), treePen(on, 'phys')]).toEqual([10, 20, 0]);
    expect(dealt('spark', { elemPen: 25 }, 50) / dealt('spark', {}, 50)).toBeCloseTo(1.5, 1);
    expect(dealt('spark', { chaosPen: 25 }, 50)).toBe(dealt('spark', {}, 50));
  });
});

describe('recovery and damage taken', () => {
  it('esRegenPct regenerates through hits', () => {
    const { off, on } = pair({ esRegenPct: 3 }, { energyShield: 1000 });
    expect(on.esRecovery - off.esRecovery).toBeCloseTo(on.maxEs * 0.03);
    const { s, ctx } = arena([], { esRegenPct: 3, energyShield: 1000 });
    s.es = 0;
    s.combat!.esDelayMs = 1e9;
    run(s, ctx, 1000);
    expect(s.es).toBeCloseTo(deriveStats(s).maxEs * 0.03, 0);
  });

  it('kills restore Life, Mana and Energy Shield', () => {
    const { s, ctx, dummy } = arena([], { lifeOnKillPct: 5, manaOnKillPct: 6, esOnKillPct: 7, energyShield: 1000 });
    s.life = 100;
    s.mana = 0;
    s.es = 0;
    s.combat!.esDelayMs = 1e9;
    dummy.life = 0;
    const d = deriveStats(s);
    const before = { regen: d.lifeRegen + d.manaRegen };
    combatStep(s, ctx, 50, d);
    expect(before.regen).toBeGreaterThanOrEqual(0);
    expect(s.life).toBeGreaterThanOrEqual(100 + d.maxLife * 0.05 - 1);
    expect(s.mana).toBeGreaterThanOrEqual(d.maxMana * 0.06 - 1);
    expect(s.es).toBeCloseTo(d.maxEs * 0.07, 0);
  });

  it('dotTakenReduction cuts damage over time on you', () => {
    const lost = (stats: Part) => {
      const { s, ctx } = arena([], stats);
      s.es = 0;
      s.life = 500;
      s.combat!.playerDots = [{ kind: 'bleed', dps: 100, remainingMs: 2000, durationMs: 2000, dealt: 0, gemId: 'x' }];
      run(s, ctx, 1000);
      return s.combat!.playerDots![0].dealt;
    };
    expect(lost({ dotTakenReduction: 30 }) / lost({})).toBeCloseTo(0.7);
  });

  it('ailmentAvoid rolls once per hit and draws nothing without the stat', () => {
    let drawn = 0;
    const rng = { next: () => (drawn++, 0.4) };
    expect(avoidsAilments(deriveStats(newGame(1), []), rng)).toBe(false);
    expect(drawn).toBe(0);
    expect(avoidsAilments(pair({ ailmentAvoid: 50 }).on, rng)).toBe(true);
    expect(avoidsAilments(pair({ ailmentAvoid: 30 }).on, rng)).toBe(false);

    const chilled = (stats: Part) => {
      const { s, ctx, dummy } = arena([], stats);
      dummy.archetype = makeMonster(zoneDef('mudflats').monsters[0], false, 1).archetype ?? 'brute';
      dummy.dmgType = 'cold';
      dummy.damage = 50;
      dummy.attackMs = dummy.attackTimer = 100;
      run(s, ctx, 500);
      return (s.combat?.playerChillMs ?? 0) > 0;
    };
    expect(chilled({ evasion: 0, cannotEvade: 1 })).toBe(true);
    expect(chilled({ cannotEvade: 1, ailmentAvoid: 100 })).toBe(false);
  });

  it('manaRecoupPct pays hits back as Mana', () => {
    const { s, ctx, dummy } = arena([], { manaRecoupPct: 20, cannotEvade: 1 });
    dummy.damage = 50;
    dummy.attackMs = dummy.attackTimer = 100;
    run(s, ctx, 1500);
    const heals = s.combat!.heals.filter((h) => h.resource === 'mana');
    expect(heals.length).toBeGreaterThan(0);
    expect(heals[0].perMs * 4000).toBeGreaterThan(1);
  });
});
