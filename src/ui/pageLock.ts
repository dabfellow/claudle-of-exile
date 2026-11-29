import { SKILLS } from '../data/skills';
import { isClassic } from '../engine/challenge';
import { greenhousePlotCount } from '../engine/foraging';
import { stationLockReason } from '../engine/hideout';
import { masteryLockReason, masteryUnlocked } from '../engine/professions';
import type { GameState, SkillId } from '../engine/types';
import { skillLock } from './skillLock';

/** Why a page's feature isn't open to this character yet, or null once it is. */
export function pageLock(s: GameState, page: string): string | null {
  if (page === 'maps') return stationLockReason(s, 'map_device') || null;
  if (page === 'greenhouse') return greenhousePlotCount(s) === 0 ? 'Unlocks at Foraging level 5' : null;
  if (page === 'mastery') return masteryUnlocked(s) ? null : masteryLockReason(s);
  if (page === 'combat' || !(page in SKILLS)) return null;
  const place = skillLock(s, page as SkillId);
  return place && `Unlocks at ${place}`;
}

const isSkilling = (page: string) => page === 'greenhouse' || page === 'mastery' || (page !== 'combat' && page in SKILLS);

/** Pages with nothing to explain yet: locked ones, and skilling on a Classic character. */
export const noTutorialHere = (s: GameState, page: string): boolean => (isClassic(s) && isSkilling(page)) || !!pageLock(s, page);
