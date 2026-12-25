import { actionDef, actionsFor, type SkillAction } from '../data/skills';
import { recipeMaterialCount } from './bank';
import { upgradeCost } from './cartography';
import type { Ctx } from './context';
import { defaultForgePlan, forgeActionForPlan, forgeRecipes, forgeStartBlocker, startStagedForge, type ForgePlan } from './forging';
import { actionBlocker, skillLevel, startSkillAction } from './skills';
import { mapsHeld } from './maps';
import { smeltingCost } from './smelting';
import type { GameState, SkillId } from './types';
import { nextPart, setGiantPart, targetRegion } from './woodcutting';

/**
 * What a skill's page offers to start with one click: the best thing you can do right now, or, when you can do nothing
 * yet, the one you are closest to and what it still needs.
 */
export interface QuickStart {
  action: SkillAction;
  /** null when it can start right away */
  blocker: string | null;
  missing: MissingMaterial[];
  /** Forging: how the piece is made, or the saved recipe that keeps repeating */
  forge?: { plan: ForgePlan; patternId?: string };
}

export interface MissingMaterial { id: string; have: number; need: number }

/** Recipes that spend something rare, or that need a choice first, are never offered as the one-click start. */
function isEveryday(a: SkillAction): boolean {
  return !a.soon && !a.batchOf && !a.grandFlask && !a.specialMap && !a.purpose && !/^(late_|prep_craft_|inscribe_)|key/.test(a.id)
    && a.id !== 'recycle_gem' && a.id !== 'brew_infusion' && !(a.gem && a.gem.kind !== 'skill' && a.gem.kind !== 'support');
}

/** Benches that make gear and stock alike lead with the gear. */
const isMainWork = (a: SkillAction): boolean => {
  if (a.skill === 'woodcrafting' || a.skill === 'tailoring') return !!a.baseId;
  if (a.skill === 'alchemy') return !!a.flaskId;
  if (a.skill === 'gemcutting') return !!a.gem;
  if (a.skill === 'archaeology') return !a.id.startsWith('sift_') && !a.id.startsWith('restore_');
  if (a.skill === 'astrology') return a.id.startsWith('research_');
  return true;
};

export function missingMaterials(s: GameState, a: SkillAction): MissingMaterial[] {
  const cost = a.skill === 'smelting' ? smeltingCost(s, a, a.inputs ?? {}) : a.inputs ?? {};
  const missing = Object.entries(cost)
    .map(([id, need]) => ({ id, have: recipeMaterialCount(s.storage.bank, id), need }))
    .filter((m) => m.have < m.need);
  if (a.chart?.upgrade) {
    const need = upgradeCost(s, a);
    const have = mapsHeld(s, a.chart.tier - 1);
    if (have < need) missing.push({ id: `map_t${a.chart.tier - 1}`, have, need });
  }
  return missing;
}

/** How much of a recipe you already hold, 0 to 1. */
function progressToward(missing: MissingMaterial[], a: SkillAction): number {
  const total = Object.keys(a.inputs ?? {}).length + (a.chart?.upgrade ? 1 : 0);
  if (!total) return 1;
  return (total - missing.length + missing.reduce((sum, m) => sum + m.have / m.need, 0)) / total;
}

function choose(s: GameState, offers: QuickStart[]): QuickStart | null {
  const ready = offers.filter((o) => !o.blocker);
  if (ready.length) {
    const main = ready.filter((o) => isMainWork(o.action));
    return (main.length ? main : ready).reduce((best, o) => (o.action.level > best.action.level ? o : best));
  }
  const level = (o: QuickStart) => skillLevel(s, o.action.skill);
  const open = offers.filter((o) => o.action.level <= level(o));
  const short = open.filter((o) => o.missing.length);
  const pool = short.length ? short : open.length ? open : offers;
  return pool.reduce<QuickStart | null>((best, o) => {
    if (!best) return o;
    const gain = progressToward(o.missing, o.action) - progressToward(best.missing, best.action);
    return gain > 0 || (gain === 0 && o.action.level < best.action.level) ? o : best;
  }, null);
}

function forgeOffers(s: GameState): QuickStart[] {
  const saved = s.forging.patterns.filter((p) => !forgeStartBlocker(s, p)).map((p): QuickStart =>
    ({ action: forgeActionForPlan(p)!, blocker: null, missing: [], forge: { plan: p, patternId: p.id } }));
  // a saved recipe repeats by itself, so it beats making one piece
  if (saved.length) return saved;
  return forgeRecipes().map((a) => {
    const plan = defaultForgePlan(s, a.baseId!);
    const action = forgeActionForPlan(plan)!;
    return { action, blocker: forgeStartBlocker(s, plan), missing: missingMaterials(s, action), forge: { plan } };
  });
}

export function quickStart(s: GameState, skill: SkillId): QuickStart | null {
  if (skill === 'smithing') return choose(s, forgeOffers(s));
  if (skill === 'woodcutting') {
    const action = actionDef(`giant_${s.giant.current?.region ?? targetRegion(s)}`);
    return { action, blocker: actionBlocker(s, action), missing: [] };
  }
  if (skill === 'mining') return { action: actionDef('delve_work'), blocker: null, missing: [] };
  if (skill === 'alchemy' && s.alchemy.queue.length) {
    const action = actionDef('brew_infusion');
    if (!actionBlocker(s, action)) return { action, blocker: null, missing: [] };
  }
  return choose(s, actionsFor(skill).filter(isEveryday).map((action) => ({ action, blocker: actionBlocker(s, action), missing: missingMaterials(s, action) })));
}

export function startQuick(s: GameState, ctx: Ctx, skill: SkillId): string | null {
  const offer = quickStart(s, skill);
  if (!offer) return 'Nothing to start yet';
  if (offer.forge) return startStagedForge(s, ctx, offer.forge.plan, offer.forge.patternId);
  const blocker = startSkillAction(s, ctx, offer.action.id);
  if (blocker || skill !== 'woodcutting' || !s.giant.current) return blocker;
  const part = nextPart(s, s.giant.current);
  return part ? setGiantPart(s, part) : null;
}
