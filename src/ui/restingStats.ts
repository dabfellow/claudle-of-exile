import { deriveStats, type Derived } from '../engine/stats';
import type { GameState } from '../engine/types';

/** Your stats with nothing going on: no flasks, no stacks built up mid-fight. Every page that shows your sheet uses these, so they agree and hold still. */
export const restingStats = (s: GameState): Derived => deriveStats({ ...s, combat: null }, []);
