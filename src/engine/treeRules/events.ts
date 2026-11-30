/**
 * The passive tree's event rules (docs/PASSIVE_TREE.md, data/tree/stats.ts): what happens when you block, evade, crit,
 * kill, are hit, shout, or a shield or minion ends. Hooked into engine/combat.ts. Every rule costs nothing, and draws
 * no random numbers, while its stat is 0.
 */

import { aliveMonsters, damageMonster, gainCharges, secondaryHitDamage, shielded } from '../combat';
import type { Ctx } from '../context';
import type { SkillNumbers } from '../gems';
import { monsterMitigation } from '../monsters';
import { chance, rInt } from '../rng';
import type { Derived } from '../stats';
import type { CombatRuntime, DamageType, GameState, MonsterInstance } from '../types';
import { cellRing } from '../battlefield';
import { treePen } from './stacking';

const DAMAGE_TYPES: DamageType[] = ['phys', 'fire', 'cold', 'light', 'chaos'];
/** Blades evading can store. */
export const EVADE_BLADE_MAX = 5;
export const MINION_DEATH_MS = 6000;
/** What a boss adds to a Warcry's count. */
export const WARCRY_BOSS_COUNT = 5;
const LIFE_COST_REFUND_MS = 4000;

// ---------- timers ----------

export function tickTreeEvents(c: CombatRuntime, dt: number): void {
  if (c.griefMs) {
    c.griefMs = Math.max(0, c.griefMs - dt);
    if (!c.griefMs) c.grief = 0;
  }
  if (c.deathWardMs) c.deathWardMs = Math.max(0, c.deathWardMs - dt);
  if (c.minionDeathMs) c.minionDeathMs = Math.max(0, c.minionDeathMs - dt);
}

// ---------- absorb shields ----------

/** Living Rampart: what a shield soaked, and its end if that broke it. */
export function rampartSoak(c: CombatRuntime, d: Derived, absorbed: number): void {
  if (!d.raw.livingRampart) return;
  c.rampartSoaked = (c.rampartSoaked ?? 0) + absorbed;
  if (c.shield <= 0) rampartEnd(c, d);
}

/** Living Rampart: a shield ends (broken, replaced or spent), and a share of its size waits for the next hit. Call before it's cleared. */
export function rampartEnd(c: CombatRuntime, d: Derived): void {
  if (!d.raw.livingRampart) return;
  const size = Math.min(c.shieldMax, (c.rampartSoaked ?? 0) + Math.max(0, c.shield));
  c.rampartSoaked = 0;
  if (size > 0) c.rampartStored = (c.rampartStored ?? 0) + (size * d.raw.livingRampart) / 100;
}

/** Living Rampart: your next hit takes what's waiting, as added Physical Damage. A hawk's or a returning arrow's hit leaves it. */
export function rampartAdded(c: CombatRuntime, d: Derived): number {
  if (!c.rampartStored || c.returningArrow || c.asc.hawking) return 0;
  const added = c.rampartStored * d.typeMult.phys;
  c.rampartStored = 0;
  return added;
}

/** A block raises an absorb shield, or tops a smaller one up to its size. */
export function blockWard(c: CombatRuntime, d: Derived): void {
  if (!d.raw.blockWard) return;
  c.shield = Math.max(c.shield, (d.maxLife * d.raw.blockWard * (1 + d.raw.shieldEffect / 100)) / 100);
  c.shieldMax = Math.max(c.shieldMax, c.shield);
}

// ---------- exertion ----------

/** The least Exertion you hold: short of full, or every use would be Exerted. */
export function exertionFloor(d: Derived): number {
  return Math.min(4, d.raw.exertionFloor);
}

// ---------- being hit ----------

/** Raise a thorns, reflection or retaliation amount by its tree stats, and let it crit. */
function thornsRoll(ctx: Ctx, d: Derived): { mult: number; crit: boolean } {
  const r = d.raw;
  const crit = r.thornsCrit > 0 && !r.woundmaker && !r.noCrit && !r.steadyHand && chance(ctx.rng, d.critChance / 100);
  return { mult: (1 + r.thornsPct / 100) * (crit ? d.critMulti / 100 : 1), crit };
}

/** One answer to a hit. `raw` is before mitigation, or the finished amount when `type` is null (true damage). */
export function thornsHit(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, raw: number, type: DamageType | null = 'phys'): void {
  const { mult, crit } = thornsRoll(ctx, d);
  // Shared Grief: the last hits you took join this answer
  const c = s.combat!;
  if (d.raw.sharedGrief > 0 && c.grief) {
    raw += (c.grief * d.raw.sharedGrief) / 100;
    c.grief = 0;
  }
  const amount = type ? secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(mon, raw * mult, type)))) : Math.max(1, Math.round(raw * mult));
  damageMonster(s, mon, amount);
  ctx.emit({ t: 'hit', target: 'monster', amount, crit: crit || undefined, dmgType: type ?? 'chaos', monsterUid: mon.uid });
}

/** Reflected damage grows with this share of your increased Physical Damage. */
const THORNS_PHYS_SHARE = 0.5;
export function thornsPhys(d: Derived): number {
  return 1 + Math.max(0, d.typeMult.phys - 1) * THORNS_PHYS_SHARE;
}

/** Thorns proper: Briar, reflection and the tree's flat thorns, on the monster whose hit landed (or was blocked, with thornsBlock). */
export function thornsAnswer(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, raw: number, type: DamageType): void {
  const r = d.raw;
  if (r.handsForgottenChoir > 0) return;
  if (r.briarThorns > 0 && mon.life > 0) thornsHit(s, ctx, d, mon, d.armour * 0.1);
  const reflected = (r.ironReflexes > 0 ? raw * 0.5 : 0) + (type === 'phys' ? (raw * r.forgeThorns) / 100 : 0);
  if (reflected > 0 && mon.life > 0) thornsHit(s, ctx, d, mon, reflected * thornsPhys(d));
  if (r.thornsFlat > 0 && mon.life > 0 && !shielded(mon)) thornsHit(s, ctx, d, mon, r.thornsFlat * thornsPhys(d));
}

/** A hit just took your last Life: hold on at 1, if the ward is ready. */
export function deathWard(s: GameState, ctx: Ctx, d: Derived): void {
  const c = s.combat;
  if (!c || !d.raw.deathWard || s.life > 0 || (c.deathWardMs ?? 0) > 0) return;
  // Eternal Hunger already keeps you up while it's fed
  if (d.raw.eternalHunger && c.hungerMs > 0) return;
  s.life = 1;
  c.deathWardMs = d.raw.deathWard * 1000;
  ctx.emit({ t: 'info', text: 'You hold on at 1 Life!', tone: 'warn' });
}

// ---------- evading ----------

export function storeBlade(c: CombatRuntime, d: Derived): void {
  if (d.raw.evadeBlade) c.blades = Math.min(EVADE_BLADE_MAX, (c.blades ?? 0) + 1);
}

/** Throw every stored blade, spread over what the attack hit. With nothing left standing there, they keep. */
export function throwBlades(s: GameState, ctx: Ctx, d: Derived, targets: MonsterInstance[]): void {
  const c = s.combat!;
  const r = d.raw;
  const blades = c.blades ?? 0;
  if (!blades || !r.evadeBlade || r.handsForgottenChoir > 0) return;
  let thrown = 0;
  while (thrown < blades) {
    const alive = targets.filter((m) => m.life > 0 && !shielded(m));
    if (!alive.length) break;
    const mon = alive[thrown % alive.length];
    let total = 0;
    let chaos = 0;
    for (const t of DAMAGE_TYPES) {
      const [lo, hi] = d.hit[t];
      const elem = t === 'fire' || t === 'cold' || t === 'light';
      if (hi <= 0 || (elem && r.noElemDamage) || (r.wintersPyre && (t === 'fire' || t === 'light'))) continue;
      const amount = monsterMitigation(mon, (rInt(ctx.rng, lo, hi) * r.evadeBlade) / 100, t, treePen(d, t));
      total += amount;
      if (t === 'chaos') chaos = amount;
    }
    thrown++;
    if (total <= 0) continue;
    const amount = secondaryHitDamage(d, Math.max(1, Math.round(total)));
    damageMonster(s, mon, amount, false, chaos / total);
    ctx.emit({ t: 'hit', target: 'monster', amount, dmgType: 'phys', monsterUid: mon.uid });
  }
  c.blades = blades - thrown;
}

// ---------- crits, kills, minions ----------

/** A critical strike landed. */
export function treeCrit(s: GameState, ctx: Ctx, d: Derived): void {
  const r = d.raw;
  if (r.critWard && d.maxEs > 0) s.es = Math.min(d.maxEs, s.es + (d.maxEs * r.critWard) / 100);
  if (r.flaskOnCrit && chance(ctx.rng, r.flaskOnCrit / 100)) gainCharges(s, 1, d);
}

export function treeKill(c: CombatRuntime, d: Derived): void {
  if (!d.raw.cooldownOnKill) return;
  const left = 1 - Math.min(100, d.raw.cooldownOnKill) / 100;
  for (let i = 0; i < c.cooldowns.length; i++) c.cooldowns[i] *= left;
}

export function treeMinionDeath(c: CombatRuntime, d: Derived): void {
  if (d.raw.minionDeathPct) c.minionDeathMs = MINION_DEATH_MS;
}

// ---------- warcries ----------

/** Enemies a Warcry counts past what's really there, and past its limit. */
export function warcryExtra(c: CombatRuntime, d: Derived): number {
  const r = d.raw;
  return r.warcryCount + (r.warcryBoss && aliveMonsters(c).some((m) => m.isBoss) ? WARCRY_BOSS_COUNT : 0);
}

/** War Drum: enemies within two rings. */
export function warDrumCount(c: CombatRuntime, d: Derived): number {
  const r = d.raw;
  return aliveMonsters(c).reduce((a, m) => a + (cellRing(m.cell) > 2 ? 0 : m.isBoss && r.warcryBoss ? 1 + WARCRY_BOSS_COUNT : 1), r.warcryCount);
}

// ---------- costs ----------

/** Whether the next spell paid for is the free one. */
export function spellIsFree(s: GameState, d: Derived, nums: SkillNumbers): boolean {
  const every = Math.round(d.raw.spellRepeatFree);
  return every > 0 && nums.def.tags.includes('spell') && ((s.combat?.paidSpells ?? 0) + 1) % every === 0;
}

/** A skill was paid for: count spells, and give back some of the Life it cost. */
export function treePaid(c: CombatRuntime, d: Derived, nums: SkillNumbers, lifePaid: number): void {
  const r = d.raw;
  if (r.spellRepeatFree && nums.def.tags.includes('spell')) c.paidSpells = (c.paidSpells ?? 0) + 1;
  if (r.lifeCostRefund && lifePaid > 0) c.heals.push({ resource: 'life', perMs: (lifePaid * r.lifeCostRefund) / 100 / LIFE_COST_REFUND_MS, remainingMs: LIFE_COST_REFUND_MS });
}
