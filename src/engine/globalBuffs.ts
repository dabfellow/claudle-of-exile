import { GLOBAL_SKILL_BUFFS } from '../data/globalBuffs';
import { addStats } from './stats';
import { SKILL_IDS, type GameState, type SkillId, type Stats } from './types';
import { levelOf } from './xp';

/** Record the highest level reached in each skill across the realm (non-stacking). */
export function settleAccountSkillLevels(s: GameState): void {
  if (!s.account) return;
  s.account.skillMaxLevels ??= {};
  for (const id of SKILL_IDS) {
    const lvl = levelOf(id, s.skills[id]);
    if (lvl > (s.account.skillMaxLevels[id] ?? 0)) {
      s.account.skillMaxLevels[id] = lvl;
    }
  }
}

export function accountSkillLevel(s: GameState, skill: SkillId): number {
  return Math.max(levelOf(skill, s.skills[skill]), s.account?.skillMaxLevels?.[skill] ?? 0);
}

/** Account-wide, non-stacking 1–99 global buff stats across all professions. */
export function globalSkillBuffStats(s: GameState): Partial<Stats> {
  const st: Partial<Stats> = {};
  for (const [skill, tiers] of Object.entries(GLOBAL_SKILL_BUFFS) as [SkillId, NonNullable<typeof GLOBAL_SKILL_BUFFS[SkillId]>][]) {
    const lvl = accountSkillLevel(s, skill);
    for (const tier of tiers) {
      if (lvl >= tier.level) addStats(st, tier.stats);
    }
  }
  return st;
}
