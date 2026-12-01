import type { CombinedMods, SkillNumbers } from './gems';
import type { Derived } from './stats';
import type { CombatRuntime, DamageType, GameState, MonsterInstance } from './types';

/** War-Scarred counts your life as high above this share of its maximum. */
export const HIGH_LIFE = 0.85;
/** Cruel Intent: enemies below this share of their life. */
export const EXECUTE_AT = 0.3;
/** Siege Breaker: what's left of the damage against anything but a boss. */
export const SIEGE_PACK = 0.8;
/** Deep Reserves: how long a use is remembered. */
export const AGAIN_MS = 3000;
/** Opportunism's wait between uses. */
export const OPPORTUNISM_MS = 2000;
/** Dread Shout: % more damage taken for each enemy in combat. */
export const DREAD_PER_ENEMY = 3;
/** Momentum Surge: attack and cast speed a stack, the most stacks, and how long they last. */
export const SURGE_SPEED = 3;
export const SURGE_STACKS = 15;
export const SURGE_STACK_MS = 4000;

/** Supports that count only while something is true of you. */
export function supportMoreNow(s: GameState, c: CombatRuntime, d: Derived, nums: SkillNumbers): number {
  const { mods } = nums;
  let more = 1;
  if (mods.highLifeMore && s.life > d.maxLife * HIGH_LIFE) more *= 1 + mods.highLifeMore / 100;
  if (mods.againMore && c.usedAgain?.[nums.def.id]) more *= 1 + mods.againMore / 100;
  return more;
}

/** Supports that count only against some enemies. */
export function supportMoreAgainst(mods: CombinedMods, mon: MonsterInstance): number {
  let more = 1;
  if (mods.executeMore && mon.life < mon.maxLife * EXECUTE_AT) more *= 1 + mods.executeMore / 100;
  if (mods.bossMore && mon.isBoss) more *= 1 + mods.bossMore / 100;
  if (mods.specials.has('siege') && !mon.isBoss) more *= SIEGE_PACK;
  return more;
}

/** Supports that count only for some kinds of damage, once everything in the hit has turned into what it lands as. */
export function supportTypeMore(mods: CombinedMods, byType: Record<DamageType, number>): void {
  if (mods.moreChaos) byType.chaos *= 1 + mods.moreChaos / 100;
  if (mods.triElemMore && byType.fire > 0 && byType.cold > 0 && byType.light > 0) {
    for (const t of ['fire', 'cold', 'light'] as const) byType[t] *= 1 + mods.triElemMore / 100;
  }
}

/** A skill goes off: note it, and whether its last use was recent. */
export function noteUse(c: CombatRuntime, gemId: string): void {
  (c.usedAgain ??= {})[gemId] = (c.usedMs?.[gemId] ?? 0) > 0;
  (c.usedMs ??= {})[gemId] = AGAIN_MS;
}
