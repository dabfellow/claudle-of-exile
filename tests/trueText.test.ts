import { describe, expect, it } from 'vitest';
import type { ClassId } from '../src/data/classes';
import { supportGemDef } from '../src/data/gems';
import { zoneDef } from '../src/data/zones';
import { unlockEverything } from '../src/engine/automation';
import { combatStep, damageMonster, makeMonster, startCombat } from '../src/engine/combat';
import { makeCtx } from '../src/engine/context';
import { combineMods, createSkillGem, createSupportGem, skillNumbers } from '../src/engine/gems';
import { seeded } from '../src/engine/rng';
import { deriveStats } from '../src/engine/stats';
import { newGame } from '../src/engine/state';
import { supportMoreAgainst, supportMoreNow, supportTypeMore } from '../src/engine/supportRules';
import type { Buff, GameState, MonsterInstance, StatKey } from '../src/engine/types';
import { armFor, veteran } from './helpers';

/** The skills, supports and Uniques whose effects didn't match their words (docs/TEXT_REVIEW.md). */
function arena(gemId: string, supports: string[] = [], opts: { pack?: number; classId?: ClassId; life?: number } = {}) {
  const s = veteran(newGame(1, { name: 't', classId: opts.classId ?? 'warrior' }), 85);
  s.skillBar = s.skillBar.map(() => null);
  const g = createSkillGem(s, gemId);
  g.rules = [{ when: 'always' }];
  g.extraSlots = 3;
  g.supports = supports.map((id) => createSupportGem(s, id));
  s.skillBar[0] = g;
  armFor(s, gemId);
  unlockEverything(s);
  s.unlockedZones = ['mudflats', 'cinderroad'];
  s.settings.autoFlee = false;
  const ctx = makeCtx(seeded(7));
  startCombat(s, ctx, 'cinderroad');
  const monsters: MonsterInstance[] = [];
  for (let i = 0; i < (opts.pack ?? 1); i++) {
    const m = makeMonster(zoneDef('cinderroad').monsters[0], false, i + 1);
    m.life = m.maxLife = opts.life ?? 1_000_000;
    m.attackMs = 1e9;
    m.cell = i;
    m.blockChance = 0;
    m.spellBlockChance = 0;
    m.res = { fire: 0, cold: 0, light: 0, chaos: 0 };
    monsters.push(m);
  }
  s.combat!.monsters = monsters;
  s.combat!.spawnMs = 1e12;
  const d = deriveStats(s);
  s.life = d.maxLife;
  s.mana = d.maxMana;
  return { s, ctx, dummy: monsters[0], monsters };
}

const gear = (stats: Partial<Record<StatKey, number>>): Buff => ({ id: 'test', source: 'skill', remainingMs: 1e9, durationMs: 1e9, stats });

function run(s: GameState, ctx: ReturnType<typeof makeCtx>, ms: number, until?: () => boolean, stats: Partial<Record<StatKey, number>> = {}) {
  for (let t = 0; t < ms && s.combat && !until?.(); t += 50) {
    s.mana = 1e6;
    combatStep(s, ctx, 50, deriveStats(s, [...s.combat.buffs, gear({ accuracy: 1e7, ...stats })]));
  }
}

const used = (ctx: ReturnType<typeof makeCtx>, gemId: string) => ctx.events.filter((e) => e.t === 'skill' && e.gemId === gemId).length;
const mods = (id: string) => combineMods([supportGemDef(id).mods]);

describe('curses', () => {
  it('Marked for Death: more damage from every source, not only physical hits', () => {
    const { s, ctx, dummy } = arena('marked_for_death');
    run(s, ctx, 5000, () => !!dummy.curse);
    const before = dummy.life;
    const pct = dummy.curse!.allTaken!;
    expect(pct).toBeGreaterThanOrEqual(25);
    damageMonster(s, dummy, 1000);
    expect(before - dummy.life).toBeCloseTo(1000 * (1 + pct / 100), 3);
  });

  it('Intimidate: more damage taken and slower attacks, with nothing off what they deal', () => {
    const { s, ctx, dummy } = arena('intimidate');
    run(s, ctx, 5000, () => !!dummy.curse);
    expect(dummy.curse!.allTaken).toBeCloseTo(15, 5);
    expect(dummy.curse!.attackSlow).toBeCloseTo(10, 5);
    expect(dummy.curse!.dealLess).toBe(0);
    // walking and wind-ups keep their pace
    expect(dummy.curse!.slow).toBe(0);
    const timer = dummy.attackTimer;
    run(s, ctx, 50);
    expect(dummy.attackTimer - timer).toBeCloseTo(45, 5);
  });

  it('Dread Shout: 3% more for each enemy', () => {
    const { s, ctx, dummy } = arena('intimidate', ['dread_shout'], { pack: 4 });
    run(s, ctx, 5000, () => !!dummy.curse);
    expect(dummy.curse!.allTaken).toBeCloseTo(15 + 12, 5);
  });
});

describe('Shadow Totem', () => {
  it('takes turns between two enemies and grows with your weapon', () => {
    const { s, ctx, monsters } = arena('shadow_totem', [], { pack: 3 });
    run(s, ctx, 5000, () => (s.combat!.totems?.length ?? 0) > 0);
    s.skillBar[0]!.rules = [{ when: 'manual' }];
    s.combat!.actionMs = 1e12;
    const struck: number[] = [];
    for (let i = 0; i < 4; i++) {
      const life = monsters.map((m) => m.life);
      for (const m of monsters) m.dots = [];
      s.combat!.totems![0].nextAttackMs = 0;
      run(s, ctx, 50);
      struck.push(monsters.findIndex((m, j) => life[j] - m.life > 1 && m.dots.length > 0));
    }
    expect(struck).toEqual([0, 1, 0, 1]);
    const nums = skillNumbers(deriveStats(s), s.skillBar[0]!);
    expect(nums.def.effect.weaponPct).toBe(70);
  });
});

describe('supports', () => {
  it('Momentum Surge: kills give attack and cast speed, to 15 stacks', () => {
    const { s, ctx } = arena('heavy_strike', ['momentum_surge'], { life: 1, pack: 3 });
    run(s, ctx, 8000, () => s.combat!.buffs.some((b) => b.id === 'momentum_surge'));
    const b = s.combat!.buffs.find((x) => x.id === 'momentum_surge')!;
    expect(b.stats).toEqual({ attackSpeedPct: 3 * b.stacks!, castSpeedPct: 3 * b.stacks! });
    expect(b.moreDamage).toBeUndefined();
    expect(b.durationMs).toBe(4000);
  });

  it('Cruel Intent and Siege Breaker judge each enemy', () => {
    const { dummy } = arena('heavy_strike');
    expect(supportMoreAgainst(mods('cruel_intent'), dummy)).toBe(1);
    dummy.life = dummy.maxLife * 0.29;
    expect(supportMoreAgainst(mods('cruel_intent'), dummy)).toBeCloseTo(1.35, 5);
    expect(supportMoreAgainst(mods('siege_breaker'), dummy)).toBeCloseTo(0.8, 5);
    dummy.isBoss = true;
    expect(supportMoreAgainst(mods('siege_breaker'), dummy)).toBeCloseTo(1.5, 5);
  });

  it('Chain Reaction: still fires by its rule, and a kill fires it once more for free', () => {
    const plain = arena('heavy_strike', [], { pack: 2 });
    const chain = arena('heavy_strike', ['chain_reaction'], { pack: 2 });
    for (const a of [plain, chain]) {
      a.dummy.life = 1;
      // the kill, and what comes with it, in one go
      run(a.s, a.ctx, 8000, () => a.dummy.life <= 0);
    }
    expect(used(chain.ctx, 'heavy_strike')).toBe(1);
    expect(plain.monsters[1].life).toBe(plain.monsters[1].maxLife);
    expect(chain.monsters[1].life).toBeLessThan(chain.monsters[1].maxLife);
  });

  it('Opportunism: waits for a hit on you, then 2s', () => {
    const { s, ctx, dummy } = arena('heavy_strike', ['opportunism']);
    run(s, ctx, 3000);
    expect(used(ctx, 'heavy_strike')).toBe(0);
    dummy.attackMs = 1;
    dummy.damage = 1;
    const at: number[] = [];
    let seen = 0;
    for (let t = 0; t < 9000; t += 50) {
      s.life = deriveStats(s).maxLife;
      run(s, ctx, 50);
      const n = used(ctx, 'heavy_strike');
      if (n > seen) at.push(t);
      seen = n;
    }
    expect(at.length).toBeGreaterThanOrEqual(2);
    at.slice(1).forEach((t, i) => expect(t - at[i]).toBeGreaterThanOrEqual(1950));
  });

  it('Deep Reserves: only a use within 3s of the last, and War-Scarred: only above 85% Life', () => {
    const { s, ctx } = arena('heavy_strike', ['deep_reserves', 'war_scarred']);
    run(s, ctx, 8000, () => used(ctx, 'heavy_strike') === 1);
    const now = () => {
      const d = deriveStats(s);
      return supportMoreNow(s, s.combat!, d, skillNumbers(d, s.skillBar[0]!));
    };
    expect(now()).toBeCloseTo(1.3, 5);
    run(s, ctx, 8000, () => used(ctx, 'heavy_strike') === 2);
    expect(now()).toBeCloseTo(1.3 * 1.4, 5);
    s.life = deriveStats(s).maxLife * 0.8;
    expect(now()).toBeCloseTo(1.4, 5);
    s.combat!.usedMs = {};
    run(s, ctx, 8000, () => used(ctx, 'heavy_strike') === 3);
    expect(now()).toBeCloseTo(1, 5);
  });

  it('Chaos Mastery: chaos damage alone. Elemental Confluence: only all three together', () => {
    const hit = () => ({ phys: 100, fire: 100, cold: 100, light: 100, chaos: 100 });
    const a = hit();
    supportTypeMore(mods('chaos_mastery'), a);
    expect(a).toEqual({ ...hit(), chaos: 140 });
    const b = hit();
    supportTypeMore(mods('elemental_confluence'), b);
    expect(b.fire + b.cold + b.light).toBeCloseTo(345, 5);
    expect(b.phys + b.chaos).toBe(200);
    const c = { ...hit(), light: 0 };
    supportTypeMore(mods('elemental_confluence'), c);
    expect(c.fire + c.cold).toBe(200);
  });

  it('Vile Efficiency: chaos skills cost less, and hits may poison', () => {
    const cost = (gemId: string, sup: string[]) => {
      const { s } = arena(gemId, sup, { classId: 'mage' });
      return skillNumbers(deriveStats(s), s.skillBar[0]!).manaCost;
    };
    expect(cost('fireball', ['vile_efficiency'])).toBe(cost('fireball', []));
    expect(cost('brand_of_ruin', ['vile_efficiency']) / cost('brand_of_ruin', [])).toBeCloseTo(0.8, 1);
    const { s, ctx, dummy } = arena('fireball', ['vile_efficiency'], { classId: 'mage' });
    run(s, ctx, 60_000, () => dummy.dots.some((x) => x.kind === 'poison'));
    expect(dummy.dots.some((x) => x.kind === 'poison')).toBe(true);
  });

  it('Void Ward: the shield takes a fifth of poison that would pass it', () => {
    const { s, ctx } = arena('frost_ward', ['void_ward'], { classId: 'mage' });
    run(s, ctx, 5000, () => s.combat!.shield > 0);
    expect(s.combat!.chaosAbsorb).toBeCloseTo(20, 5);
    const c = s.combat!;
    s.skillBar[0]!.rules = [{ when: 'manual' }];
    const shield = c.shield;
    const life = (s.life = 500);
    c.playerDots = [{ kind: 'poison', dps: 100, remainingMs: 1000, durationMs: 1000, dealt: 0, gemId: 'x' }];
    run(s, ctx, 50);
    const took = shield - c.shield;
    expect(took).toBeGreaterThan(0);
    expect(took / (took + life - s.life)).toBeGreaterThan(0.1);
  });
});

describe('Uniques', () => {
  const coup = (stats: Partial<Record<StatKey, number>>, at: number, boss = false) => {
    const a = arena('heavy_strike', [], { classId: 'shadow' });
    a.dummy.isBoss = boss;
    const c = a.s.combat!;
    let landed = false;
    a.ctx.emit = (e) => { if (e.t === 'info' && e.text === 'Coup de Grâce!') landed = true; };
    a.dummy.life = a.dummy.maxLife * at;
    run(a.s, a.ctx, 20_000, () => { if (!landed) c.mech = 1000; return landed; }, stats);
    return { ...a, c };
  };

  it('Last Confession: a Coup kills below 12%, but not bosses', () => {
    expect(coup({ coupCull: 1 }, 0.11).dummy.life).toBeLessThanOrEqual(0);
    expect(coup({ coupCull: 1 }, 0.2).dummy.life).toBeGreaterThan(0);
    expect(coup({ coupCull: 1 }, 0.11, true).dummy.life).toBeGreaterThan(0);
  });

  it('Slack Tide: only a Coup that kills gives Malice back', () => {
    expect(coup({ slackTideRefund: 1 }, 1).c.mech).toBe(coup({}, 1).c.mech);
    expect(coup({ slackTideRefund: 1 }, 1e-6).c.mech).toBeGreaterThan(coup({}, 1e-6).c.mech);
  });

  it("King's March: at 5 Momentum fire and chill underfoot do nothing, and frozen ground still bites", () => {
    const lost = (mech: number, kind: 'burning' | 'frozen') => {
      const { s, ctx } = arena('heavy_strike', [], { classId: 'ranger' });
      s.skillBar[0]!.rules = [{ when: 'manual' }];
      const c = s.combat!;
      c.mech = mech;
      c.ground = [{ cell: -1, kind, dps: 200, remainingMs: 5000, durationMs: 5000 }];
      s.life = 500;
      s.es = 0;
      run(s, ctx, 50, undefined, { kingsStride: 1 });
      return 500 - s.life;
    };
    expect(lost(8, 'burning')).toBeLessThan(lost(2, 'burning'));
    expect(lost(8, 'frozen')).toBeCloseTo(lost(2, 'frozen'), 0);
  });

  it('Corposant and Sanctum Thorns: what the nova does', () => {
    const nova = (stats: Partial<Record<StatKey, number>>, esFull = true) => {
      const a = arena('heavy_strike', [], { classId: 'templar' });
      a.s.skillBar[0]!.rules = [{ when: 'manual' }];
      const with_ = { energyShield: 500, ...stats };
      let dealt = 0;
      a.ctx.emit = (e) => { if (e.t === 'hit' && e.target === 'monster' && e.dmgType === 'light') dealt += e.amount; };
      a.s.combat!.mech = 99.9;
      a.s.combat!.mechDamage = 10_000;
      a.s.es = esFull ? 1e9 : 0;
      a.dummy.attackMs = 1;
      a.dummy.damage = 1;
      run(a.s, a.ctx, 3000, () => { if (!dealt) { a.s.es = esFull ? 1e9 : 0; a.s.combat!.mech = 99.9; a.s.combat!.mechDamage = 10_000; } return dealt > 0; }, with_);
      return { ...a, dealt };
    };
    const plain = nova({}).dealt;
    expect(plain).toBeGreaterThan(0);
    expect(nova({ corposantSurge: 1 }).dealt / plain).toBeCloseTo(1.25, 1);
    expect(nova({ corposantSurge: 1 }, false).dealt / nova({}, false).dealt).toBeCloseTo(1, 1);
    const briar = nova({ briarThorns: 40 });
    expect(briar.dummy.dots.some((x) => x.kind === 'bleed')).toBe(true);
    expect(briar.dummy.briarPct).toBe(40);
    run(briar.s, briar.ctx, 4100, () => { briar.s.combat!.mech = 0; return false; });
    expect(briar.dummy.briarPct).toBeUndefined();
  });
});
