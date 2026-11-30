import type { ClassId } from '../data/classes';
import type { GameState, StatKey } from './types';

/**
 * Numbers for the build uniques (docs/BUILD_SUPPORT_PLAN.md). Their rules sit where they apply, in combat.ts.
 */

/** Glass Rampart: what an absorb Shield had left strikes for this share, per point of the stat. */
export const CANDLE_MAX = 10;
/** Candle Between Breaths: how long its kills last. */
export const CANDLE_MS = 8000;
/** Skybound Jess: the second hawk's share of a swoop. */
export const SECOND_HAWK = 0.5;
/** Mutual Regard: % more damage you take while anything is under your Curse. */
export const MUTUAL_TAKEN = 10;
/** Shared Grief remembers hits for this long. */
export const GRIEF_MS = 4000;

/**
 * Attribute uniques are strongest on the class whose attribute they are, and better on its neighbours than on the
 * rest. Anyone can wear one.
 */
const FAVOR: Record<string, { stat: StatKey; own: ClassId; near: ClassId[] }> = {
  mountainblood: { stat: 'strDamage', own: 'warrior', near: ['duelist', 'templar'] },
  hawkweight: { stat: 'dexCrit', own: 'ranger', near: ['duelist', 'shadow'] },
  thinking_stone: { stat: 'intSpell', own: 'mage', near: ['shadow', 'templar'] },
  threefold_cord: { stat: 'lowestAttrPct', own: 'exile', near: ['duelist', 'shadow', 'templar'] },
};
export const FAVOR_OWN = 1.5;
export const FAVOR_NEAR = 1.25;

/** A worn unique's stats with its class's favour. Changes `mods` in place. */
export function applyClassFavor(s: Pick<GameState, 'character'>, uniqueId: string | undefined, mods: Partial<Record<StatKey, number>>): void {
  const favor = uniqueId ? FAVOR[uniqueId] : undefined;
  if (!favor || !mods[favor.stat]) return;
  const id = s.character.classId;
  mods[favor.stat]! *= id === favor.own ? FAVOR_OWN : favor.near.includes(id) ? FAVOR_NEAR : 1;
}
