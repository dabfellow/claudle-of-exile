import { activeGemDef } from '../../data/gems';
import { cellRing, chainFrom, neighbors } from '../battlefield';
import { aliveMonsters, damageMonster, secondaryHitDamage, setMonsterLife, shielded } from '../combat';
import type { Ctx } from '../context';
import { SPELL_ADDED_EFFECTIVENESS, weaponPctAt, type SkillNumbers } from '../gems';
import { monsterMitigation } from '../monsters';
import { chance, rInt } from '../rng';
import type { Derived } from '../stats';
import { supportMoreAgainst, supportTypeMore } from '../supportRules';
import type { CombatRuntime, DamageType, GameState, MonsterInstance } from '../types';
import { skillIncreased, standingIncreased, treePen } from './stacking';

/**
 * The passive tree's rules about your hits (data/tree/stats.ts): increased damage while something is true, and what
 * hits, kills, Marks, Doom and totems do beyond the usual. combat.ts calls these where they apply. Extra damage here
 * goes straight to the monster, so it can't set off more of itself, and nothing draws a random number unless its
 * stat is there.
 */

type ByType = Record<DamageType, number>;
const DAMAGE_TYPES: DamageType[] = ['phys', 'fire', 'cold', 'light', 'chaos'];

export const KILL_MS = 4000;
export const REVENGE_MS = 4000;
/** hits taken this close together share an entry in the Revenge log */
const REVENGE_BUCKET_MS = 200;
export const ARMOUR_BREAK_MS = 4000;
export const ROTATION_MAX = 4;
export const CROWD_MAX = 5;
export const CROWD_RINGS = 2;

/** A hit you make yourself, not one from a minion, storm, hawk or returning arrow: only these use up what's been saved for your next hit. */
function yourOwn(c: CombatRuntime): boolean {
  return !c.proxying && !c.asc.hawking && !c.returningArrow;
}

// ---------- increased damage while something is true ----------

function ailing(mon: MonsterInstance): boolean {
  return mon.dots.length > 0 || mon.chillMs > 0 || mon.frozenMs > 0 || (mon.shockMs ?? 0) > 0;
}

/** % increased damage of this hit, added to rollHit's other situational increases. */
export function treeIncreased(s: GameState, d: Derived, nums: SkillNumbers, mon: MonsterInstance): number {
  const r = d.raw;
  const c = s.combat!;
  let inc = standingIncreased(d, nums);
  if (r.lowLifePct && s.life <= d.maxLife / 2) inc += r.lowLifePct;
  if (r.highLifePct && s.life > d.maxLife * 0.8) inc += r.highLifePct;
  if (r.ailingPct && ailing(mon)) inc += r.ailingPct;
  if (r.nearPct && cellRing(mon.cell) <= 1) inc += r.nearPct;
  if (r.farPct && cellRing(mon.cell) >= 3) inc += r.farPct;
  if (r.crowdPct) inc += r.crowdPct * Math.min(CROWD_MAX, c.monsters.filter((m) => m.life > 0 && cellRing(m.cell) <= CROWD_RINGS).length);
  if (r.duelPct && c.monsters.filter((m) => m.life > 0).length === 1) inc += r.duelPct;
  if (r.flaskActivePct && c.buffs.some((b) => b.source === 'flask')) inc += r.flaskActivePct;
  if (r.killPct && (c.killMs ?? 0) > 0) inc += r.killPct;
  if (r.shieldUpPct && c.shield > 0) inc += r.shieldUpPct;
  if (r.fullEsPct && d.maxEs > 0 && s.es >= d.maxEs) inc += r.fullEsPct;
  if (r.minionActivePct && c.minions?.length) inc += r.minionActivePct;
  if (r.stormActivePct && c.storms?.length) inc += r.stormActivePct;
  if (r.cursePerPct && mon.curse) inc += r.cursePerPct * (mon.curse.count ?? 1);
  return inc;
}

// ---------- "more" rules ----------

/** oneSkill: the multiplier while a single skill on the bar deals damage. Minions, storms and totems are skills too. */
export function oneSkillMore(s: GameState, d: Derived): number {
  if (!d.raw.oneSkill) return 1;
  let dealing = 0;
  for (const gem of s.skillBar) {
    if (!gem) continue;
    const e = activeGemDef(gem.gemId).effect;
    if (e.weaponPct || e.base) dealing += 1;
  }
  return dealing === 1 ? 1 + d.raw.oneSkill / 100 : 1;
}

/** rotation: a skill was used. A different one from the last builds a step, the same one again drops back to none. */
export function rotate(c: CombatRuntime, gemId: string): void {
  // the spells Royal Decree calls are part of the Decree
  if (c.decreeMult) return;
  const stacks = !c.rotation || c.rotation.last === gemId ? 0 : Math.min(ROTATION_MAX, c.rotation.stacks + 1);
  c.rotation = { last: gemId, stacks };
}

/** The tree's "more" multipliers on a roll. */
export function treeMore(s: GameState, d: Derived, nums: SkillNumbers): number {
  const c = s.combat!;
  let more = oneSkillMore(s, d);
  if (d.raw.rotation && c.rotation?.stacks && c.rotation.last === nums.def.id && yourOwn(c) && !c.riposting) more *= 1 + (d.raw.rotation * c.rotation.stacks) / 100;
  return more;
}

// ---------- what your next hit gains ----------

/** revenge: remember damage you took. */
export function noteTaken(c: CombatRuntime, amount: number): void {
  if (amount <= 0) return;
  const log = (c.revenge ??= []);
  const last = log[log.length - 1];
  if (last && last.ms > REVENGE_MS - REVENGE_BUCKET_MS) last.amount += amount;
  else log.push({ amount, ms: REVENGE_MS });
}

export function tickTreeHits(c: CombatRuntime, dt: number): void {
  if (c.killMs) c.killMs = Math.max(0, c.killMs - dt);
  if (c.revenge?.length) {
    for (const x of c.revenge) x.ms -= dt;
    c.revenge = c.revenge.filter((x) => x.ms > 0);
  }
}

/** Flat damage this roll gains from damage you took (revenge, windupStore), spent as it's rolled. */
export function takenAsDamage(s: GameState, d: Derived, nums: SkillNumbers): number {
  const c = s.combat!;
  const r = d.raw;
  if ((!r.revenge && !r.windupStore) || !yourOwn(c)) return 0;
  let gained = 0;
  if (r.revenge && c.revenge?.length) {
    gained += (c.revenge.reduce((a, x) => a + x.amount, 0) * r.revenge) / 100;
    c.revenge = [];
  }
  if (r.windupStore && c.storedDamage && nums.def.tags.includes('heavy')) {
    // Worldbreaker already gives its own back: only what this rule gives past that is added
    const own = nums.def.effect.storedToDamage ?? 0;
    gained += (c.storedDamage * Math.max(0, r.windupStore - own)) / 100;
    if (!own) c.storedDamage = undefined;
  }
  return gained;
}

/** guardEcho: the rolled hit that repeats. Every enemy that one roll lands on takes its repeat. */
let echoRoll: ByType | null = null;

/** A roll of yours is going to land: the first after a guard is the one that repeats. */
export function markEcho(c: CombatRuntime, byType: ByType): void {
  if (!c.guardEcho || !yourOwn(c)) return;
  c.guardEcho = undefined;
  echoRoll = byType;
}

// ---------- when a hit lands ----------

function emitHit(ctx: Ctx, mon: MonsterInstance, amount: number, dmgType: DamageType, crit = false): void {
  ctx.emit({ t: 'hit', target: 'monster', amount: Math.round(amount), crit: crit || undefined, dmgType, monsterUid: mon.uid });
}

/** Deal some of each type to a monster through its own defences, as damage that isn't a hit. */
function strike(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, byType: Partial<ByType>, factor: number): void {
  if (mon.life <= 0 || shielded(mon)) return;
  let total = 0;
  let chaos = 0;
  let main: DamageType = 'phys';
  let most = 0;
  for (const t of DAMAGE_TYPES) {
    const raw = byType[t] ?? 0;
    if (raw <= 0) continue;
    const amount = monsterMitigation(mon, raw * factor, t, (t === 'phys' ? 0 : (mon.curse?.resPen ?? 0)) + treePen(d, t));
    total += amount;
    if (t === 'chaos') chaos = amount;
    if (amount > most) {
      most = amount;
      main = t;
    }
  }
  if (total <= 0) return;
  const amount = secondaryHitDamage(d, Math.max(1, Math.round(total)));
  damageMonster(s, mon, amount, false, chaos / total);
  emitHit(ctx, mon, amount, main);
}

function nextTo(c: CombatRuntime, mon: MonsterInstance): MonsterInstance[] {
  const near = new Set(neighbors(mon.cell));
  return aliveMonsters(c).filter((m) => m !== mon && near.has(m.cell) && !shielded(m));
}

/** A hit has dealt its damage, and hasn't caused its ailments yet. `factor` is what the roll was scaled by. */
export function treeOnHit(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, byType: ByType, factor: number, dealt: number, crit: boolean): void {
  const r = d.raw;
  const c = s.combat!;
  if (r.armourBreakChance && chance(ctx.rng, r.armourBreakChance / 100)) mon.vulnMs = Math.max(mon.vulnMs, ARMOUR_BREAK_MS);
  if (byType === echoRoll && r.guardEcho && mon.life > 0) {
    const amount = Math.max(1, Math.round((dealt * r.guardEcho) / 100));
    damageMonster(s, mon, amount);
    emitHit(ctx, mon, amount, 'phys');
  }
  if (crit && r.shockArc && (mon.shockMs ?? 0) > 0) {
    const next = chainFrom(mon, [mon, ...aliveMonsters(c).filter((m) => m !== mon && !shielded(m))], 1)[1];
    if (next) strike(s, ctx, d, next, byType, (factor * r.shockArc) / 100);
  }
  if (r.beheading && !mon.isBoss && !mon.isTwin && mon.life > 0 && mon.life < (mon.maxLife * r.beheading) / 100) {
    c.dealt[c.dealt.length - 1] += mon.life;
    setMonsterLife(s, mon, 0);
  }
}

/** stunSplash: the hit that stunned shakes whatever stands next to its target. */
export function stunSplash(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, byType: ByType, factor: number): void {
  for (const m of nextTo(s.combat!, mon)) strike(s, ctx, d, m, byType, (factor * d.raw.stunSplash) / 100);
}

/** poisonCrit: double the poisons a critical hit has just added to its target. */
export function doublePoisons(mon: MonsterInstance, before: Set<MonsterInstance['dots'][number]>): void {
  for (const x of mon.dots.filter((y) => y.kind === 'poison' && !before.has(y))) mon.dots.push({ ...x });
}

// ---------- Marks, Doom and novas ----------

/** markHits: what a Mark's burst gains, before the target's defences. */
export function markGain(d: Derived, mark: NonNullable<MonsterInstance['mark']>): number {
  if (!d.raw.markHits || !mark.dealt) return 0;
  const type = mark.burst.type;
  if (d.raw.noElemDamage && (type === 'fire' || type === 'cold' || type === 'light')) return 0;
  return (mark.dealt * d.raw.markHits) / 100;
}

/** markBurstSplash: a share of a burst also strikes everything next to its target, on top of a burst with an area of its own. */
export function markSplash(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, burst: number, type: DamageType): void {
  if (d.raw.wintersPyre && (type === 'fire' || type === 'light')) return;
  for (const m of nextTo(s.combat!, mon)) strike(s, ctx, d, m, { [type]: burst }, d.raw.markBurstSplash / 100);
}

/** doomHits: what the hits building this Doom have dealt. An empty meter starts over. */
export function storeDoom(mon: MonsterInstance, dealt: number): void {
  mon.doomDealt = (mon.doom ? (mon.doomDealt ?? 0) : 0) + dealt;
}

/** Doom bursts gain this % of the hits that built them, and doomHits adds to it. */
export const DOOM_HIT_SHARE = 20;

/** A Doom burst's damage, before the target's defences. `scale` is increased Doom burst damage, for its share of the hits. */
export function doomBurst(d: Derived, mon: MonsterInstance, base: number, scale = 1): number {
  return Math.round(base * d.typeMult.chaos + ((mon.doomDealt ?? 0) * (DOOM_HIT_SHARE * scale + d.raw.doomHits)) / 100);
}

/** Holy novas use this % of your increased Elemental and Lightning Damage, and novaElem adds to it. */
export const NOVA_ELEM_SHARE = 50;
/** ...and this many times your added Lightning Damage. */
export const NOVA_ADDED = 2;

/** A holy nova's damage multiplier. */
export function novaMore(d: Derived): number {
  return 1 + (Math.max(0, d.typeMult.light - 1) * (NOVA_ELEM_SHARE + d.raw.novaElem)) / 100;
}

/** What each nova gains from added Lightning Damage, which already has its increases. */
export function novaAdded(d: Derived): number {
  return ((d.hitForSpells.light[0] + d.hitForSpells.light[1] + d.spellHit.light[0] + d.spellHit.light[1]) / 2) * NOVA_ADDED * (1 + d.raw.novaPct / 100);
}

// ---------- pulling and shoving ----------

export type RingSpots = [MonsterInstance, number][];

/** Which ring everything stands in, before something moves them. */
export function ringSpots(monsters: MonsterInstance[]): RingSpots {
  return monsters.map((m) => [m, cellRing(m.cell)]);
}

/** ringMove: damage for every ring an enemy was pulled or shoved, from your average weapon damage. */
export function ringMoved(s: GameState, ctx: Ctx, d: Derived, before: RingSpots): void {
  if (d.raw.handsForgottenChoir > 0) return;
  for (const [m, ring] of before) {
    const rings = Math.abs(cellRing(m.cell) - ring);
    if (!rings) continue;
    const weapon: Partial<ByType> = {};
    for (const t of DAMAGE_TYPES) weapon[t] = d.raw.wintersPyre && (t === 'fire' || t === 'light') ? 0 : (d.hit[t][0] + d.hit[t][1]) / 2;
    strike(s, ctx, d, m, weapon, (rings * d.raw.ringMove) / 100);
  }
}

// ---------- kills ----------

/** An enemy died: start the kill timer, and burst what was frozen or poisoned. What a burst kills doesn't burst in turn. */
export function deathBursts(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance): void {
  const r = d.raw;
  const c = s.combat!;
  if (r.killPct) c.killMs = KILL_MS;
  if ((!r.coldShatter && !r.poisonBlast) || mon.burstKill || r.handsForgottenChoir > 0) return;
  const burst: Partial<ByType> = {};
  if (r.coldShatter && !r.noElemDamage && (mon.chillMs > 0 || mon.frozenMs > 0)) burst.cold = (mon.maxLife * r.coldShatter) / 100;
  if (r.poisonBlast && mon.dots.some((x) => x.kind === 'poison' && x.remainingMs > 0)) burst.chaos = (mon.maxLife * r.poisonBlast) / 100;
  if (!burst.cold && !burst.chaos) return;
  for (const m of nextTo(c, mon)) {
    strike(s, ctx, d, m, burst, 1);
    if (m.life <= 0) m.burstKill = true;
  }
}

// ---------- totems ----------

/** Totems use your added damage, increases and critical strikes at this % of their value, and totemFull adds to it. */
export const TOTEM_SHARE = 50;

/** One totem hit. `base` is its gem's own damage, `scale` the totem's multipliers. Its supports' damage counts in full. */
export function totemHit(
  ctx: Ctx,
  d: Derived,
  nums: SkillNumbers,
  mon: MonsterInstance,
  base: number,
  type: DamageType,
  scale: number,
): { amount: number; crit: boolean; chaosShare: number } {
  const r = d.raw;
  const { def, mods } = nums;
  const share = (TOTEM_SHARE + r.totemFull) / 100;
  const isAttack = def.tags.includes('attack');
  const byType: ByType = { phys: 0, fire: 0, cold: 0, light: 0, chaos: 0 };
  byType[type] += base;
  // added damage, at the rate the totem's own skill would use it
  const added = def.effect.weaponPct ? weaponPctAt(def, nums.level) / 100 : SPELL_ADDED_EFFECTIVENESS;
  const hit = isAttack ? d.hit : d.hitForSpells;
  for (const t of ['fire', 'cold', 'light', 'chaos'] as const) {
    if (r.wintersPyre && (t === 'fire' || t === 'light')) continue;
    // spells don't take your weapon's chaos damage, as when you cast them yourself
    if (hit[t][1] > 0 && (isAttack || t !== 'chaos')) byType[t] += rInt(ctx.rng, hit[t][0], hit[t][1]) * added * share * scale;
    if (!isAttack && d.spellHit[t][1] > 0) byType[t] += rInt(ctx.rng, d.spellHit[t][0], d.spellHit[t][1]) * share * scale;
  }
  // Melee increases only touch physical damage, as in your own hits
  const projectile = def.tags.includes('projectile') || (isAttack && d.ranged && !def.tags.includes('melee'));
  if (isAttack && !projectile) byType.phys *= 1 + (r.meleePct * share) / 100;
  const inc = (projectile ? r.projectilePct : 0) + (isAttack ? 0 : r.spellPct) + skillIncreased(d, def);
  for (const t of DAMAGE_TYPES) byType[t] *= 1 + (inc * share) / 100;
  if (isAttack && r.elemAttackPct) for (const t of ['fire', 'cold', 'light'] as const) byType[t] *= 1 + (r.elemAttackPct * share) / 100;
  if (mods.noElemental || r.noElemDamage) byType.fire = byType.cold = byType.light = 0;
  const total = DAMAGE_TYPES.reduce((a, t) => a + byType[t], 0);
  for (const x of mods.extras) if (!(r.wintersPyre && (x.type === 'fire' || x.type === 'light'))) byType[x.type] += (total * x.pct) / 100;
  byType.phys *= 1 + mods.morePhys / 100;
  for (const t of ['fire', 'cold', 'light'] as const) byType[t] *= 1 + mods.moreElem / 100;
  supportTypeMore(mods, byType);
  for (const t of DAMAGE_TYPES) byType[t] *= (1 + mods.moreDamage / 100) * supportMoreAgainst(mods, mon);
  // critical strikes come at that share of your chance, with your full multiplier
  let crit = false;
  if (!r.steadyHand && !r.woundmaker && !r.noCrit) {
    const chanceOf = isAttack
      ? d.critChance * (1 + mods.critChance / 100)
      : (def.effect.crit ?? 5) * (1 + (r.critChancePct + r.spellCritPct + (type === 'light' ? r.lightCrit : 0) + mods.critChance) / 100);
    crit = chance(ctx.rng, (Math.min(95, chanceOf) * share) / 100);
    if (crit) {
      const multi = (d.critMulti + mods.critMulti + (isAttack ? 0 : r.spellCritMulti)) / 100;
      for (const t of DAMAGE_TYPES) byType[t] *= multi;
    }
  }
  let amount = 0;
  let chaos = 0;
  for (const t of DAMAGE_TYPES) {
    const dealt = monsterMitigation(mon, byType[t], t, (t === 'phys' ? 0 : (mon.curse?.resPen ?? 0)) + treePen(d, t));
    amount += dealt;
    if (t === 'chaos') chaos = dealt;
  }
  return { amount, crit, chaosShare: amount > 0 ? chaos / amount : 0 };
}
