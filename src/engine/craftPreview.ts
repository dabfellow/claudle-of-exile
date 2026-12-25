import { AFFIXES, affixDef, type AffixDef } from '../data/affixes';
import { baseDef, uniqueDef } from '../data/bases';
import { VALOR_ORB } from '../data/corruption';
import { essenceDef, fossilDef, modBias } from '../data/craftMats';
import { INSTILL_CONDITIONS } from '../data/flasks';
import { BENCH_CRAFTS } from '../data/hideout';
import { runeDef } from '../data/runes';
import {
  ANOINT_NOTABLES,
  CATALYST_DEFS,
  CELESTIAL_BLESSINGS,
  CONTRABAND_ENCHANTS,
  CULTURAL_INFLUENCES,
  DEEP_SEAM_FOSSILS,
  ENKINDLING_OPTIONS,
  EXPERIMENTED_FRAMES,
  HEARTWOOD_IMPLICITS,
  HORTI_TAG_GROUPS,
  LIFEFORCE_ASPECTS,
  METALLURGICAL_TEMPERS,
  GEM_ALT_QUALITY_BONUSES,
  type CatalystKind,
  type GemAltQuality,
  type HortiTag,
  type InfluenceId,
  type LifeforceAspect,
  type MetallurgicalTemperId,
} from '../data/skillingCraft';
import { makeCtx, type Ctx } from './context';
import { badCorruptions, corruptionReason, numericMod } from './corruption';
import {
  annulTargets,
  applyEssence,
  applyOrb,
  applyWhetstone,
  benchCraft,
  benchCraftReason,
  DOOM_IMPLICITS,
  elevateTargets,
  elevateValue,
  essenceReason,
  findItem,
  fractureTargets,
  impressionReason,
  ORBS,
  orbReason,
  removeCrafted,
  removeCraftedReason,
  restoreImpression,
  restoreReason,
  takeImpression,
  whetstoneReason,
} from './crafting';
import { applyFlaskOrb, enchantFlask, findFlask, flaskEligible, flaskOrbReason, type FlaskOrb } from './flasks';
import { affixRangeText, allMods, describeMod, affixRoom, eligibleAffixes, itemName, keptOnReroll, maxAffixes, modCount, RARE_MOD_COUNTS, sideLocks, spawnWeight, type ModBias } from './items';
import { seeded } from './rng';
import { inscribeRune, itemRune, runeReason, runeText } from './runes';
import {
  applyAbyssalScaleOil,
  applyAmuletAnoint,
  applyBoundarySalt,
  applyCelestialBlessing,
  applyContrabandBlueprint,
  applyCulturalSeal,
  applyEnkindlingBrew,
  applyExperimentedFrame,
  applyHeartwoodGraft,
  applyHeartwoodSynthesis,
  applyJewelleryCatalyst,
  applyKrotenCipher,
  applyMasterworkHoning,
  applyMetallurgicalTemper,
  applyPurifiedFlux,
  applyResonantOrb,
  applyTriSealAwakener,
  combinedFossilBias,
  hortiAugmentTag,
  hortiKeepSide,
  hortiPruneGraft,
  hortiReforgeAspect,
  hortiSwapRes,
  isProtectedMod,
  recombineItems,
  unveilKrotenCipher,
} from './skillingCraft';
import { accessoryMod } from './stats';
import type { FlaskInstance, GameState, InstillCondition, Item, Rarity, RolledMod, SkillGemInstance, SupportGemInstance } from './types';

/**
 * What a craft would do to an item, worked out from the same rules the craft itself uses, so the crafting panel can show
 * it before anything is spent. It describes every result that's possible and never the roll that would come up.
 * `tests/craftPreview.test.ts` runs each craft many times and checks every result against its preview.
 */

type Kind = 'prefix' | 'suffix';
type ResId = 'fire_res' | 'cold_res' | 'light_res';

/** One use of one crafting tool on a piece of gear. */
export type CraftOp =
  | { k: 'orb'; id: string; fossil?: string | null; seal?: string | null }
  | { k: 'essence'; id: string }
  | { k: 'bench'; id: string }
  | { k: 'removeCrafted' }
  | { k: 'whetstone'; affix: string }
  | { k: 'wax' }
  | { k: 'restore' }
  | { k: 'rune'; id: string }
  | { k: 'resonant'; orb: string; fossils: string[]; core?: boolean }
  | { k: 'graft' }
  | { k: 'synthesis' }
  | { k: 'reforge'; aspect: LifeforceAspect }
  | { k: 'keepSide'; side: 'prefixes' | 'suffixes' }
  | { k: 'swapRes'; from: ResId; to: ResId }
  | { k: 'prune'; tag: HortiTag }
  | { k: 'sacred'; tag: HortiTag }
  | { k: 'cipher' }
  | { k: 'unveil'; affix: string }
  | { k: 'blueprint' }
  | { k: 'influence'; id: InfluenceId }
  | { k: 'triSeal'; donor: number; mod: string; donorMod: string }
  | { k: 'flux' }
  | { k: 'temper'; id: MetallurgicalTemperId }
  | { k: 'masterHone' }
  | { k: 'recombine'; donor: number }
  | { k: 'frame'; id: string }
  | { k: 'catalyst'; kind: CatalystKind }
  | { k: 'anoint'; id: string }
  | { k: 'blessing'; id: keyof typeof CELESTIAL_BLESSINGS }
  | { k: 'salt' }
  | { k: 'scaleOil'; orb: 'divine' | 'annul' | 'fractured'; affix: string };

/**
 * What happens to a modifier already on the item: it stays, is replaced by a fresh roll, is removed, might be the one
 * that's removed, keeps its tier but rolls new values, becomes something known, or might be the one that's marked.
 */
export type ModFate = 'keep' | 'reroll' | 'remove' | 'risk' | 'values' | 'change' | 'mark';

export interface CraftPreview {
  /** why it can't be used right now, or null */
  reason: string | null;
  /** whether the item could take it at all, whatever the player owns or has unlocked */
  fits: boolean;
  /** one line saying what it does */
  headline: string;
  /** the rest of what matters */
  notes: string[];
  rarity: [Rarity, Rarity];
  /** the item's modifiers, prefixes then suffixes. `text` is what the line becomes. */
  mods: { mod: RolledMod; fate: ModFate; text?: string }[];
  /** every number of random [prefixes, suffixes] it can add */
  adds: [number, number][];
  /** modifiers it's certain to add, values still to roll */
  fixed: { kind: Kind; affixId: string; text: string }[];
  /** the modifiers a random one is drawn from, by affix id */
  pool: Record<Kind, string[]>;
  /** the item itself may be lost */
  danger?: boolean;
}

// ---------- doing it ----------

export function applyCraft(s: GameState, ctx: Ctx, uid: number, op: CraftOp): string | null {
  switch (op.k) {
    case 'orb': return applyOrb(s, ctx, op.id, uid, op.fossil, op.seal);
    case 'essence': return applyEssence(s, ctx, op.id, uid);
    case 'bench': return benchCraft(s, ctx, op.id, uid);
    case 'removeCrafted': return removeCrafted(s, ctx, uid);
    case 'whetstone': return applyWhetstone(s, ctx, uid, op.affix);
    case 'wax': return takeImpression(s, ctx, uid);
    case 'restore': return restoreImpression(s, ctx, uid);
    case 'rune': return inscribeRune(s, ctx, op.id, uid);
    case 'resonant': return applyResonantOrb(s, ctx, op.orb, uid, op.fossils, op.core);
    case 'graft': return applyHeartwoodGraft(s, ctx, uid);
    case 'synthesis': return applyHeartwoodSynthesis(s, ctx, uid);
    case 'reforge': return hortiReforgeAspect(s, ctx, uid, op.aspect);
    case 'keepSide': return hortiKeepSide(s, ctx, uid, op.side);
    case 'swapRes': return hortiSwapRes(s, uid, op.from, op.to);
    case 'prune': return hortiPruneGraft(s, ctx, uid, op.tag);
    case 'sacred': return hortiAugmentTag(s, ctx, uid, op.tag);
    case 'cipher': return applyKrotenCipher(s, ctx, uid);
    case 'unveil': return unveilKrotenCipher(s, ctx, uid, op.affix);
    case 'blueprint': return applyContrabandBlueprint(s, ctx, uid);
    case 'influence': return applyCulturalSeal(s, ctx, uid, op.id);
    case 'triSeal': return applyTriSealAwakener(s, ctx, uid, op.donor, op.mod, op.donorMod);
    case 'flux': return applyPurifiedFlux(s, ctx, uid);
    case 'temper': return applyMetallurgicalTemper(s, ctx, uid, op.id);
    case 'masterHone': return applyMasterworkHoning(s, ctx, uid);
    case 'recombine': return recombineItems(s, ctx, uid, op.donor);
    case 'frame': return applyExperimentedFrame(s, ctx, uid, op.id);
    case 'catalyst': return applyJewelleryCatalyst(s, ctx, uid, op.kind);
    case 'anoint': return applyAmuletAnoint(s, ctx, uid, op.id);
    case 'blessing': return applyCelestialBlessing(s, ctx, uid, op.id);
    case 'salt': return applyBoundarySalt(s, ctx, uid);
    case 'scaleOil': return applyAbyssalScaleOil(s, ctx, uid, op.orb, op.affix);
  }
}

// ---------- whether it can be done ----------

/** Has everything: used to tell "you're missing something" from "this item can't take it". */
const plenty = <T extends object>(value: number) => new Proxy({} as T, { get: () => value, set: () => true, has: () => true });

/** A throwaway copy holding only the items involved, so a trial run can't touch the real game. */
function sandbox(s: GameState, uids: number[], rich: boolean): GameState {
  const items = uids.map((uid) => findItem(s, uid)).filter((i): i is Item => !!i);
  return {
    ...s,
    inventory: items.map((i) => structuredClone(i)),
    equipment: {},
    lifetime: { ...s.lifetime },
    skills: rich ? plenty(1e12) : s.skills,
    storage: { ...s.storage, bank: rich ? plenty(1e9) : { ...s.storage.bank }, stash: [], overflow: [], uniqueStash: [] },
  } as GameState;
}

/** Why the craft can't be used, asked of the craft's own rules. */
function reasonIn(s: GameState, uid: number, op: CraftOp, rich: boolean): string | null {
  const uids = 'donor' in op ? [uid, op.donor] : [uid];
  // a Valor Orb needs the item taken off, which only the real game knows
  if (op.k === 'orb' && op.id === VALOR_ORB && !rich) return corruptionReason(s, uid);
  const box = sandbox(s, uids, rich);
  switch (op.k) {
    case 'orb': return orbReason(box, op.id, uid, op.fossil, op.seal);
    case 'essence': return essenceReason(box, op.id, uid);
    case 'bench': {
      if (!rich) return benchCraftReason(box, op.id, uid);
      const need = BENCH_CRAFTS.find((c) => c.id === op.id)!.benchLevel;
      return benchCraftReason({ ...box, account: { ...s.account, hideout: { ...s.account.hideout, bench: Math.max(need, s.account.hideout.bench ?? 1) } } }, op.id, uid);
    }
    case 'removeCrafted': return removeCraftedReason(box, uid);
    case 'whetstone': return whetstoneReason(box, uid, op.affix);
    case 'wax': return impressionReason(box, uid);
    case 'restore': return restoreReason(box, uid);
    case 'rune': return runeReason(box, op.id, uid);
    // the rest only say what's wrong when they're tried
    default: {
      const err = applyCraft(box, makeCtx(seeded(1)), uid, op);
      // these two pick a modifier to replace first, and only some of the picks may work out
      if (!err || (op.k !== 'prune' && op.k !== 'cipher')) return err;
      for (let seed = 2; seed < 14; seed++) if (!applyCraft(sandbox(s, uids, rich), makeCtx(seeded(seed)), uid, op)) return null;
      return err;
    }
  }
}

/** Whether the item could take this craft, whatever the player owns or has unlocked. */
export const craftFits = (s: GameState, uid: number, op: CraftOp): boolean => !reasonIn(s, uid, op, true);

/** Why this craft can't be used now, the item's own objection first. */
export function craftReason(s: GameState, uid: number, op: CraftOp): string | null {
  return reasonIn(s, uid, op, true) ?? reasonIn(s, uid, op, false);
}

// ---------- what it would do ----------

const RARITY_NAME: Record<Rarity, string> = { normal: 'Normal', magic: 'Magic', rare: 'Rare', unique: 'Unique' };
const uniq = <T>(xs: T[]) => [...new Set(xs)];

/** Every way `n` more random modifiers can land, following which sides still have room and something to roll. */
function spread(base: Item, counts: number[], bias?: ModBias, locks = { prefixLock: false, suffixLock: false }): [number, number][] {
  const pools = poolsOf(base, bias);
  const out: [number, number][] = [];
  const seen = new Set<string>();
  const walk = (p: number, q: number, left: number) => {
    const key = `${p},${q},${left}`;
    if (seen.has(key)) return;
    seen.add(key);
    const kinds = left > 0 ? roomFor(base, pools, p, q).filter((k) => (k === 'prefix' ? !locks.prefixLock : !locks.suffixLock)) : [];
    if (!kinds.length) out.push([p, q]);
    for (const k of kinds) walk(p + Number(k === 'prefix'), q + Number(k === 'suffix'), left - 1);
  };
  for (const n of counts) walk(0, 0, n);
  return pairs(out);
}

const pairs = (xs: [number, number][]) => uniq(xs.map((x) => x.join())).map((x) => x.split(',').map(Number) as [number, number]);
const poolsOf = (item: Item, bias?: ModBias): Record<Kind, AffixDef[]> => ({ prefix: eligibleAffixes(item, 'prefix', bias), suffix: eligibleAffixes(item, 'suffix', bias) });
const ids = (pools: Record<Kind, AffixDef[]>, adds: [number, number][]): Record<Kind, string[]> => ({
  prefix: adds.some(([p]) => p > 0) ? pools.prefix.map((a) => a.id) : [],
  suffix: adds.some(([, q]) => q > 0) ? pools.suffix.map((a) => a.id) : [],
});

/** The sides a random modifier could still go on after `p` prefixes and `q` suffixes have been added (openKinds). */
function roomFor(base: Item, pools: Record<Kind, AffixDef[]>, p: number, q: number): Kind[] {
  const { side, total } = affixRoom(base);
  if (modCount(base) + p + q >= total) return [];
  // two modifiers of one group can't share an item, so a side runs out of groups before it runs out of affixes
  const left = (k: Kind, added: number) => new Set(pools[k].map((a) => a.group)).size > added;
  const kinds: Kind[] = [];
  if (base.prefixes.length + p < side && left('prefix', p)) kinds.push('prefix');
  if (base.suffixes.length + q < side && left('suffix', q)) kinds.push('suffix');
  return kinds;
}

/** The item once a reroll has cleared it, and every way it can fill up again (rerollMods). */
function rerolled(item: Item, rarity: Rarity, bias?: ModBias, keep?: RolledMod) {
  const locks = sideLocks(item);
  const base: Item = { ...item, rarity, ...keptOnReroll(item, keep) };
  const kept = modCount(base);
  const pools = poolsOf(base, bias);
  let adds: [number, number][];
  if (rarity === 'magic') {
    adds = [];
    const room = (p: number, q: number) => roomFor(base, pools, p, q);
    const one = (p: number, q: number): [number, number][] => room(p, q).map((k) => [p + Number(k === 'prefix'), q + Number(k === 'suffix')]);
    // the first roll takes whichever side comes up; a second only ever follows onto an empty suffix
    const first: [number, number][] = !locks.prefixLock && !base.prefixes.length && room(0, 0).includes('prefix') ? one(0, 0) : [[0, 0]];
    for (const [p, q] of first) {
      if (locks.suffixLock || base.suffixes.length + q > 0 || !room(p, q).includes('suffix')) adds.push([p, q]);
      else {
        adds.push(...one(p, q));
        if (kept > 0) adds.push([p, q]);
      }
    }
    adds = pairs(adds);
  } else {
    const total = baseDef(item.baseId).masterwork ? [6] : RARE_MOD_COUNTS;
    adds = spread(base, total.map((n) => Math.max(0, n - kept)), bias, locks);
  }
  return { base, adds, pool: ids(pools, adds) };
}

/** "a random prefix", "a random prefix or suffix", "4 to 6 random modifiers"… */
export function addsText(adds: [number, number][]): string {
  const totals = adds.map(([p, q]) => p + q);
  const [lo, hi] = [Math.min(...totals), Math.max(...totals)];
  if (!adds.length || hi === 0) return 'nothing new';
  if (hi === 1) {
    const kinds = uniq(adds.filter(([p, q]) => p + q).map(([p]) => (p ? 'prefix' : 'suffix')));
    const text = `a random ${kinds.length > 1 ? 'prefix or suffix' : kinds[0]}`;
    return lo === 0 ? `${text}, or nothing` : text;
  }
  if (hi === 2 && adds.every(([p, q]) => p < 2 && q < 2)) {
    const always = [adds.every(([p]) => p) && 'prefix', adds.every(([, q]) => q) && 'suffix'].filter(Boolean);
    if (always.length === 2) return 'a random prefix and a random suffix';
    if (always.length === 1) return `a random ${always[0]}, and sometimes a random ${always[0] === 'prefix' ? 'suffix' : 'prefix'}`;
    return lo === 0 ? 'up to one random prefix and one random suffix' : 'a random prefix, a random suffix or both';
  }
  const sides = [Math.max(...adds.map(([p]) => p)) > 0, Math.max(...adds.map(([, q]) => q)) > 0];
  const what = sides[0] && sides[1] ? 'modifiers' : sides[0] ? 'prefixes' : 'suffixes';
  return `${lo === hi ? lo : `${lo} to ${hi}`} random ${what}`;
}

/** A modifier's text with ranges where its numbers will roll. */
function rangesText(item: Item, mod: RolledMod, rolls: [number, number][]): string {
  // quality on jewellery raises what the item shows, so it raises the range too
  const ends = [0, 1].map((end) => accessoryMod(item, { ...mod, values: rolls.map((r) => r[end]) }).values);
  const ranges = rolls.map((_, i): [number, number] => [ends[0][i], ends[1][i]]);
  // stand-in numbers go through describeMod, so a negative range is worded the way the item words it
  const text = describeMod({ ...mod, values: ranges.map(([, hi], n) => (hi < 0 ? -1 : 1) * (900001 + n)) });
  return text.replace(/90000(\d)/g, (_, n) => {
    const [lo, hi] = ranges[Number(n) - 1];
    const [a, b] = hi < 0 ? [-hi, -lo] : [lo, hi];
    return a === b ? `${a}` : `(${a}–${b})`;
  });
}

/** The values a Divine can give this modifier, or null when it leaves it as it is. */
function divineRanges(item: Item, m: RolledMod): [number, number][] | null {
  const ranges = item.uniqueId ? uniqueDef(item.uniqueId).mods.find((u) => u.affixId === m.affixId)?.ranges : affixDef(m.affixId).tiers[m.tier]?.ranges;
  if (!ranges?.length) return null;
  const out = ranges.map(([lo, hi]): [number, number] => (m.elevated && !item.uniqueId ? [elevateValue(lo), elevateValue(hi)] : [lo, hi]));
  // a single possible value that it already has is no change
  return out.every(([lo, hi], i) => lo === hi && m.values[i] === lo) ? null : out;
}

const listing = (xs: string[]) => (xs.length > 1 ? `${xs.slice(0, -1).join(', ')} or ${xs.at(-1)}` : xs[0]);
const ranged = (text: (v: number) => string, [lo, hi]: readonly [number, number]) => (lo === hi ? text(lo) : text(900001).replace('900001', `(${lo}–${hi})`));
/** Something fixed that takes the place of whatever was there. */
const inPlaceOf = (old: string | undefined | false) => (old ? [`Replaces: ${old}`] : []);

type Effect = Partial<Omit<CraftPreview, 'reason' | 'fits' | 'mods'>> & {
  headline: string;
  fate?: (m: RolledMod) => ModFate | { fate: ModFate; text: string };
};

function effectOf(s: GameState, item: Item, op: CraftOp): Effect {
  const mods = allMods(item);
  /** a modifier as the item shows it */
  const shown = (m: RolledMod) => describeMod(accessoryMod(item, m));
  const gone = (targets: RolledMod[]) => (m: RolledMod): ModFate => (targets.includes(m) ? (targets.length > 1 ? 'risk' : 'remove') : 'keep');
  const oneOf = (targets: RolledMod[]) => (targets.length > 1 ? `one of the ${targets.length} highlighted modifiers, at random` : shown(targets[0]));
  const find = (affixId: string) => mods.find((m) => m.affixId === affixId)!;
  const reroll = (rarity: Rarity, bias?: ModBias, keep?: RolledMod): Effect => {
    const r = rerolled(item, rarity, bias, keep);
    const kept = allMods(r.base);
    const upgrade = rarity !== item.rarity ? `Upgrades to ${RARITY_NAME[rarity]} with ` : `Replaces ${kept.length ? 'the highlighted modifiers' : mods.length ? 'every modifier' : 'its modifiers'} with `;
    return { headline: `${upgrade}${addsText(r.adds)}`, rarity: [item.rarity, rarity], adds: r.adds, pool: r.pool, fate: (m) => (kept.includes(m) ? 'keep' : 'reroll') };
  };
  const addOne = (rarity: Rarity, bias?: ModBias): Effect => {
    const base = { ...item, rarity };
    const adds = spread(base, [1], bias);
    const text = addsText(adds);
    return { headline: rarity !== item.rarity ? `Upgrades to ${RARITY_NAME[rarity]} and gains ${text}` : `Gains ${text}`, rarity: [item.rarity, rarity], adds, pool: ids(poolsOf(base, bias), adds) };
  };
  const orb = (id: string, bias?: ModBias, sealed?: string | null): Effect => {
    const keep = sealed ? mods.find((m) => m.affixId === sealed) : undefined;
    switch (id) {
      case 'transmute': return reroll('magic', bias);
      case 'alteration': return reroll('magic', bias, keep);
      case 'alchemy': return reroll('rare', bias);
      case 'chaos': return reroll('rare', bias, keep);
      case 'augment':
      case 'exalted': return addOne(item.rarity, bias);
      case 'regal': return addOne('rare', bias);
      case 'annul': {
        const targets = annulTargets(item, keep);
        return { headline: targets.length ? `Removes ${oneOf(targets)}` : 'Removes nothing: every modifier is protected', fate: gone(targets) };
      }
      case 'scour': {
        const after = { ...item };
        ORBS.scour.apply(after, seeded(1));
        const left = allMods(after);
        return {
          headline: left.length ? `Removes the highlighted modifiers${after.rarity !== item.rarity ? ` and drops to ${RARITY_NAME[after.rarity]}` : ''}` : 'Removes every modifier and drops to Normal',
          rarity: [item.rarity, after.rarity],
          fate: (m) => (left.includes(m) ? 'keep' : 'remove'),
        };
      }
      case 'divine': {
        const locks = item.rarity === 'unique' ? { prefixLock: false, suffixLock: false } : sideLocks(item);
        const fate = (m: RolledMod) => {
          const kind = affixDef(m.affixId).kind;
          if (m === keep || (kind === 'prefix' ? locks.prefixLock : locks.suffixLock)) return 'keep' as const;
          if (m.affixId === 'u_unwritten_notable') return { fate: 'values' as const, text: 'Allocates a random Ascendancy Notable from outside your class' };
          const ranges = divineRanges(item, m);
          return ranges ? { fate: 'values' as const, text: rangesText(item, m, ranges) } : ('keep' as const);
        };
        return { headline: mods.some((m) => fate(m) !== 'keep') ? 'Rerolls the numbers on the highlighted modifiers' : 'Every number is already fixed', notes: ['Modifiers and their tiers stay the same.'], fate };
      }
      case 'fractured': {
        const targets = fractureTargets(item);
        return { headline: `Locks ${oneOf(targets)}, for good`, notes: ['A fractured modifier stays through every later craft.'], fate: (m) => (targets.includes(m) ? 'mark' : 'keep') };
      }
      case 'exile_doom_sigil': {
        const targets = elevateTargets(item);
        return {
          headline: `Raises ${oneOf(targets)} to Doom Tier`,
          fate: (m) => (targets.includes(m) ? { fate: targets.length > 1 ? 'mark' : 'change', text: shown({ ...m, values: m.values.map(elevateValue) }) } : 'keep'),
        };
      }
      case 'architect_doom_sigil': return { headline: 'Adds one Doom Implicit at random', notes: Object.values(DOOM_IMPLICITS) };
      case 'void_sigil': return { headline: 'Opens a seventh modifier slot', notes: ['Fill it with an Exalted Orb. It can be a prefix or a suffix.'] };
      case VALOR_ORB: {
        const bad = badCorruptions(item);
        const text = { destroy: 'the item is destroyed', lower: 'its modifiers drop a tier', remove: 'it loses a modifier', transform: 'it turns into another base with no modifiers', strip: 'it loses its base implicits' };
        return {
          headline: 'Seals the item for good. Good, bad or nothing, each as likely',
          notes: [
            `Good: ${mods.some(numericMod) ? 'a modifier rises a tier, or it gains a corruption implicit' : 'it gains a corruption implicit'}`,
            `Bad: ${listing(bad.map((b) => text[b]))}`,
            'Nothing: only the seal',
          ],
          danger: true,
          fate: () => 'risk',
        };
      }
      default: return { headline: 'Changes the item' };
    }
  };

  switch (op.k) {
    case 'orb': {
      const fx = orb(op.id, op.fossil ? modBias(op.fossil) : undefined, op.seal);
      const f = op.fossil && fossilDef(op.fossil);
      return { ...fx, notes: [...(fx.notes ?? []), ...(f ? [`${f.name}: ${f.desc}`] : []), ...(op.seal ? [`Forger's Seal keeps ${shown(find(op.seal))}`] : [])] };
    }
    case 'resonant': {
      const bias = op.fossils.length ? combinedFossilBias(op.fossils) : undefined;
      const fx = orb(op.orb, bias);
      const notes = op.fossils.map((id) => [fossilDef(id), DEEP_SEAM_FOSSILS.find((f) => f.id === id)].find(Boolean)).map((f) => `${f!.name}: ${f!.desc}`);
      if (!op.core) return { ...fx, notes };
      const base = baseDef(item.baseId);
      const seam = AFFIXES.filter((a) => a.deepSeam && op.fossils.includes(a.deepSeam) && spawnWeight(a, base, bias) > 0 && a.tiers[0].ilvl <= item.ilvl);
      if (!seam.length) return { ...fx, notes: [...notes, 'No Deep-Seam modifier fits this item, so the Core Shard adds nothing.'] };
      const kinds = uniq(seam.map((a) => a.kind));
      const start = (k: Kind) => mods.filter((m) => affixDef(m.affixId).kind === k && (typeof fx.fate !== 'function' || fx.fate(m) === 'keep')).length;
      const adds = pairs((fx.adds ?? []).flatMap(([p, q]): [number, number][] => [
        [p, q],
        // on a full side the Deep-Seam modifier takes another's place, which can be one that was kept; if its type has
        // already rolled elsewhere on the item, that place stays empty
        ...kinds.flatMap((k): [number, number][] => {
          const [a, b] = k === 'prefix' ? [p + 1, q] : [p, q + 1];
          return (k === 'prefix' ? start('prefix') + p : start('suffix') + q) < maxAffixes('rare') ? [[a, b]] : [[a, b], [p, q], k === 'prefix' ? [Math.max(0, p - 1), q] : [p, Math.max(0, q - 1)]];
        }),
      ]));
      return {
        ...fx,
        headline: `${fx.headline}, one of them a Deep-Seam modifier`,
        adds,
        notes: [...notes, `Core Shard: ${listing(seam.map((a) => affixRangeText(a.id, 0)))}. On a full side it replaces a modifier.`],
        fate: (m) => (fx.fate?.(m) === 'reroll' ? 'reroll' : !isProtectedMod(m) && kinds.includes(affixDef(m.affixId).kind) ? 'risk' : 'keep'),
      };
    }
    case 'essence': {
      const ess = essenceDef(op.id)!;
      const affix = affixDef(ess.affixId);
      const frac = mods.find((m) => m.fractured);
      const base: Item = { ...item, rarity: 'magic', prefixes: [], suffixes: [] };
      for (const m of [frac, { affixId: affix.id, tier: ess.tier, values: [] } as RolledMod]) if (m) (affixDef(m.affixId).kind === 'prefix' ? base.prefixes : base.suffixes).push(m);
      const adds = frac ? [] : pairs([[0, 0], ...spread(base, [1])]);
      const text = affixRangeText(affix.id, ess.tier);
      const more = adds.some(([p, q]) => p + q) ? `, and sometimes ${addsText(adds.filter(([p, q]) => p + q))}` : '';
      return {
        headline: `${item.rarity === 'normal' ? 'Upgrades to Magic with' : `Replaces ${frac ? 'the highlighted modifiers' : 'every modifier'} with`} ${text}${more}`,
        rarity: [item.rarity, 'magic'],
        adds,
        pool: ids(poolsOf(base), adds),
        fixed: [{ kind: affix.kind, affixId: affix.id, text }],
        fate: (m) => (m === frac ? 'keep' : 'reroll'),
      };
    }
    case 'bench': {
      const craft = BENCH_CRAFTS.find((c) => c.id === op.id)!;
      const affix = affixDef(craft.affixId);
      const text = affixRangeText(affix.id, craft.tier);
      return { headline: `Adds the ${affix.kind} ${text}`, fixed: [{ kind: affix.kind, affixId: affix.id, text }], notes: ['Every other modifier stays as it is.'] };
    }
    case 'removeCrafted': return { headline: 'Removes the crafted modifiers and nothing else', fate: (m) => (m.crafted ? 'remove' : 'keep') };
    case 'whetstone': {
      const m = find(op.affix);
      const text = rangesText(item, { ...m, tier: m.tier + 1 }, affixDef(m.affixId).tiers[m.tier + 1].ranges);
      return { headline: `Raises ${shown(m)} to ${text}`, notes: ['An item can only have one honed modifier.'], fate: (x) => (x === m ? { fate: 'change', text } : 'keep') };
    }
    case 'wax': return { headline: 'Saves the item as it is now, to restore later', notes: item.impression ? ['Replaces the impression already taken.'] : [] };
    case 'restore': {
      const was = item.impression!;
      const old = [...was.prefixes, ...was.suffixes];
      const same = (a: RolledMod, b: RolledMod) => a.affixId === b.affixId && a.tier === b.tier && a.values.join() === b.values.join() && !!a.elevated === !!b.elevated;
      return {
        headline: 'Puts the item back as it was when the wax was used',
        rarity: [item.rarity, was.rarity],
        fixed: old.filter((m) => !mods.some((x) => x.affixId === m.affixId)).map((m) => ({ kind: affixDef(m.affixId).kind, affixId: m.affixId, text: describeMod(m) })),
        fate: (m) => {
          const before = old.find((x) => x.affixId === m.affixId);
          return !before ? 'remove' : same(before, m) ? 'keep' : { fate: 'change', text: describeMod(before) };
        },
      };
    }
    case 'rune': {
      const rune = runeDef(op.id)!;
      const now = itemRune(item);
      return { headline: `Rune slot: ${runeText(rune, item)}`, notes: [...(now ? [`Destroys the rune there now: ${now.name} (${runeText(now, item)})`] : []), 'Every modifier stays as it is.'] };
    }
    case 'graft': {
      const base = baseDef(item.baseId);
      const slot = base.slot === 'weapon' ? base.family : base.slot === 'offhand' ? 'shield' : base.slot;
      return {
        headline: 'Adds one Heartwood implicit at random',
        notes: [...HEARTWOOD_IMPLICITS.filter((h) => h.slots.includes(slot as string)).map((h) => ranged(h.text, h.range)), ...inPlaceOf(item.heartwoodImplicit?.text)],
      };
    }
    case 'synthesis': {
      const targets = mods.filter((m) => !isProtectedMod(m));
      return { headline: `Turns ${oneOf(targets)} into a permanent implicit`, notes: ['That frees its slot.', ...inPlaceOf(item.heartwoodImplicit?.text)], fate: gone(targets) };
    }
    case 'reforge': {
      const def = LIFEFORCE_ASPECTS[op.aspect];
      return { ...reroll('rare', Object.fromEntries(def.groups.map((g) => [g, 6]))), notes: [def.desc.replace(/^.*biased toward/, 'Favours')] };
    }
    case 'keepSide': {
      const side: Kind = op.side === 'prefixes' ? 'suffix' : 'prefix';
      const list = side === 'prefix' ? item.prefixes : item.suffixes;
      const kept = list.filter((m) => m.fractured);
      const base = { ...item, [side === 'prefix' ? 'prefixes' : 'suffixes']: kept } as Item;
      const pool = eligibleAffixes(base, side);
      const room = new Set(pool.map((a) => a.group)).size;
      const adds = pairs([1, 2, 3].map((n): [number, number] => {
        const add = Math.max(0, Math.min(n - kept.length, room));
        return side === 'prefix' ? [add, 0] : [0, add];
      }));
      return {
        headline: `Keeps every ${op.side === 'prefixes' ? 'prefix' : 'suffix'} and replaces the other side with ${addsText(adds)}`,
        adds,
        pool: { prefix: [], suffix: [], [side]: pool.map((a) => a.id) },
        fate: (m) => (list.includes(m) && !m.fractured ? 'reroll' : 'keep'),
      };
    }
    case 'swapRes': {
      const m = item.suffixes.find((x) => x.affixId === op.from)!;
      const text = shown({ ...m, affixId: op.to });
      return { headline: `Turns ${shown(m)} into ${text}`, fate: (x) => (x === m ? { fate: 'change', text } : 'keep') };
    }
    case 'prune':
    case 'sacred': {
      const tag = HORTI_TAG_GROUPS[op.tag];
      const groups = new Set(tag.groups);
      const targets = op.k === 'prune' ? mods.filter((m) => !isProtectedMod(m) && !groups.has(affixDef(m.affixId).group)) : [];
      // each modifier that could go leaves its own room behind
      const after = op.k === 'prune' ? targets.map((t) => ({ ...item, prefixes: item.prefixes.filter((m) => m !== t), suffixes: item.suffixes.filter((m) => m !== t) })) : [item];
      const pool = { prefix: [] as string[], suffix: [] as string[] };
      for (const it of after) for (const k of ['prefix', 'suffix'] as const) {
        if ((k === 'prefix' ? it.prefixes : it.suffixes).length < 3) pool[k].push(...eligibleAffixes(it, k).filter((a) => groups.has(a.group)).map((a) => a.id));
      }
      pool.prefix = uniq(pool.prefix);
      pool.suffix = uniq(pool.suffix);
      const adds: [number, number][] = [...(pool.prefix.length ? [[1, 0] as [number, number]] : []), ...(pool.suffix.length ? [[0, 1] as [number, number]] : [])];
      const text = addsText(adds).replace('random ', `random ${tag.label} `);
      return { headline: op.k === 'prune' ? `Removes ${oneOf(targets)}, then adds ${text}` : `Gains ${text}`, adds, pool, fate: gone(targets) };
    }
    case 'cipher': {
      const base = baseDef(item.baseId);
      const used = new Set(mods.map((m) => affixDef(m.affixId).group));
      const kinds = new Set(AFFIXES.filter((a) => a.veiledOnly && !used.has(a.group) && base.tags.some((t) => (a.weights[t] ?? 0) > 0)).map((a) => a.kind));
      const room = (kinds.has('prefix') && item.prefixes.length < 3) || (kinds.has('suffix') && item.suffixes.length < 3);
      const targets = room ? [] : mods.filter((m) => !isProtectedMod(m) && kinds.has(affixDef(m.affixId).kind));
      return { headline: `${targets.length ? `Removes ${oneOf(targets)}, then offers` : 'Offers'} up to three hidden modifiers to choose from`, notes: ['You pick one and it is added to the item.'], fate: gone(targets) };
    }
    case 'unveil': {
      const affix = affixDef(op.affix);
      const text = affixRangeText(affix.id, 0);
      return { headline: `Adds the ${affix.kind} ${text}`, fixed: [{ kind: affix.kind, affixId: affix.id, text }], notes: (item.veiledChoices?.length ?? 0) > 1 ? ['The other choices are lost.'] : [] };
    }
    case 'blueprint': {
      const enchant = baseDef(item.baseId).slot === 'body' ? CONTRABAND_ENCHANTS.body_def_amp : CONTRABAND_ENCHANTS.weapon_phys_amp;
      return { headline: `${enchant.label}: ${enchant.desc}`, notes: item.contrabandEnchant ? ['The item already has this.'] : [] };
    }
    case 'influence': {
      const def = CULTURAL_INFLUENCES[op.id];
      const base = baseDef(item.baseId);
      const fit = AFFIXES.filter((a) => a.influence === op.id && a.tiers[0].ilvl <= item.ilvl && spawnWeight(a, base) > 0);
      const pool = { prefix: item.prefixes.length < 3 ? fit.filter((a) => a.kind === 'prefix').map((a) => a.id) : [], suffix: item.suffixes.length < 3 ? fit.filter((a) => a.kind === 'suffix').map((a) => a.id) : [] };
      const adds: [number, number][] = [...(pool.prefix.length ? [[1, 0] as [number, number]] : []), ...(pool.suffix.length ? [[0, 1] as [number, number]] : [])];
      return {
        headline: `Gives it ${def.name} Influence${adds.length ? ` and ${addsText(adds).replace('random ', `random ${def.name} `)}` : ''}`,
        adds,
        pool,
        notes: [`${def.name} modifiers can then roll on it.`, ...(adds.length ? [] : ['There is no room for one right now.'])],
      };
    }
    case 'triSeal': {
      const donor = findItem(s, op.donor)!;
      const theirs = allMods(donor).find((m) => m.affixId === op.donorMod)!;
      const mine = find(op.mod);
      const kept = uniq([mine, theirs, ...mods.filter((m) => m.fractured)]);
      const side = (k: Kind) => kept.filter((m) => affixDef(m.affixId).kind === k).slice(0, 3);
      const base: Item = { ...item, influences: [item.influences![0], donor.influences![0]], prefixes: side('prefix'), suffixes: side('suffix') };
      const adds = spread(base, RARE_MOD_COUNTS.map((n) => Math.max(0, n - modCount(base))));
      return {
        headline: `Keeps one Cultural modifier from each item and rolls the rest again: ${addsText(adds)}`,
        adds,
        pool: ids(poolsOf(base), adds),
        fixed: [{ kind: affixDef(theirs.affixId).kind, affixId: theirs.affixId, text: describeMod(theirs) }],
        notes: [`${itemName(donor)} is destroyed.`],
        fate: (m) => (kept.includes(m) ? 'keep' : 'reroll'),
      };
    }
    case 'flux': {
      const now = item.baseQuality ?? 0;
      return { headline: `Raises the item's base values: +${now}% to +${Math.min(15, now + 5)}%`, notes: ['15% is the most an item can have.'] };
    }
    case 'temper': return { headline: METALLURGICAL_TEMPERS[op.id].text, notes: inPlaceOf(item.metallurgicalTemper?.id !== op.id && item.metallurgicalTemper?.text) };
    case 'masterHone': {
      const m = find(item.honed!);
      const text = shown({ ...m, values: m.values.map((v) => Math.max(1, Math.round(v * 1.1))) });
      return { headline: `Raises the honed modifier to ${text}`, fate: (x) => (x === m ? { fate: 'change', text } : 'keep') };
    }
    case 'recombine': {
      const donor = findItem(s, op.donor)!;
      return {
        headline: `Fuses the two into one item with 4 to 6 of their ${mods.length + allMods(donor).length} modifiers`,
        notes: [`Either ${itemName(item)} or ${itemName(donor)} survives, as likely as each other. The other is destroyed.`, 'No more than three prefixes and three suffixes, and never two of the same type.'],
        danger: true,
        fate: () => 'risk',
      };
    }
    case 'frame': {
      const frame = EXPERIMENTED_FRAMES.find((f) => f.id === op.id)!;
      return { headline: frame.text, notes: inPlaceOf(EXPERIMENTED_FRAMES.find((f) => f.id === item.experimentedFrame)?.text) };
    }
    case 'catalyst': {
      const def = CATALYST_DEFS[op.kind];
      const now = item.catalyst?.kind === op.kind ? item.catalyst.quality : 0;
      return {
        headline: `${def.name} quality: +${now}% to +${Math.min(20, now + 5)}%`,
        notes: [def.desc.replace(/^.*scaling/, 'Strengthens'), ...(item.catalyst && !now ? inPlaceOf(`${CATALYST_DEFS[item.catalyst.kind].name} +${item.catalyst.quality}%`) : [])],
      };
    }
    case 'anoint': {
      const notable = ANOINT_NOTABLES.find((n) => n.id === op.id)!;
      return { headline: `Anoints it with ${notable.name}: ${notable.text}`, notes: inPlaceOf(ANOINT_NOTABLES.find((n) => n.id === item.anointed)?.text) };
    }
    case 'blessing': {
      const def = CELESTIAL_BLESSINGS[op.id];
      return { headline: `Adds ${ranged(def.text, def.range)}`, notes: inPlaceOf(item.celestialBlessing?.text) };
    }
    case 'salt': return { headline: 'Salt-Cures it: +20% to all Elemental Resistances, 10% more Life and Damage', notes: ['Unaffected by Chilled ground.'] };
    case 'scaleOil': {
      const m = find(op.affix);
      if (op.orb === 'annul') return { headline: `Removes ${shown(m)} and nothing else`, fate: gone([m]) };
      if (op.orb === 'fractured') return { headline: `Locks ${shown(m)}, for good`, fate: (x) => (x === m ? 'mark' : 'keep') };
      const text = rangesText(item, m, affixDef(m.affixId).tiers[m.tier].ranges);
      return { headline: `Rerolls the numbers on one modifier: ${text}`, fate: (x) => (x === m ? { fate: 'values', text } : 'keep') };
    }
  }
}

export function previewCraft(s: GameState, uid: number, op: CraftOp): CraftPreview {
  const item = findItem(s, uid)!;
  const unfit = reasonIn(s, uid, op, true);
  const reason = unfit ?? reasonIn(s, uid, op, false);
  const fx: Effect = unfit ? { headline: unfit } : effectOf(s, item, op);
  return {
    reason,
    fits: !unfit,
    headline: fx.headline,
    notes: fx.notes ?? [],
    rarity: fx.rarity ?? [item.rarity, item.rarity],
    mods: allMods(item).map((mod) => {
      const f = fx.fate?.(mod) ?? 'keep';
      return typeof f === 'string' ? { mod, fate: f } : { mod, ...f };
    }),
    adds: fx.adds?.length ? fx.adds : [[0, 0]],
    fixed: fx.fixed ?? [],
    pool: fx.pool ?? { prefix: [], suffix: [] },
    danger: fx.danger,
  };
}

// ---------- flasks ----------

export type FlaskOp = { k: 'orb'; id: FlaskOrb } | { k: 'instill'; id: InstillCondition } | { k: 'enkindle'; id: 'effect' | 'duration' };

export interface FlaskPreview {
  reason: string | null;
  headline: string;
  notes: string[];
  /** what happens to the modifiers on it */
  fate: 'keep' | 'reroll' | 'remove';
  adds: [number, number][];
}

export function applyFlaskCraft(s: GameState, ctx: Ctx, uid: number, op: FlaskOp): string | null {
  if (op.k === 'orb') return applyFlaskOrb(s, ctx, op.id, uid);
  return op.k === 'instill' ? enchantFlask(s, ctx, uid, op.id) : applyEnkindlingBrew(s, ctx, uid, op.id);
}

/** Every way `n` rolls can land on a flask, which has room for one prefix and one suffix. */
function flaskAdds(f: FlaskInstance, n: number): [number, number][] {
  const kinds = (['prefix', 'suffix'] as const).filter((k) => !(k === 'prefix' ? f.prefixes : f.suffixes).length && flaskEligible(f, k).length);
  if (n >= 2 && kinds.length === 2) return [[1, 0], [0, 1], [1, 1]];
  return kinds.length ? kinds.map((k): [number, number] => (k === 'prefix' ? [1, 0] : [0, 1])) : [[0, 0]];
}

export function previewFlaskCraft(s: GameState, uid: number, op: FlaskOp): FlaskPreview {
  const f = findFlask(s, uid)!;
  const trial = (rich: boolean) => {
    const box = { ...sandbox(s, [], rich), flaskSlots: [structuredClone(f)] } as GameState;
    return op.k === 'orb' ? flaskOrbReason(box, op.id, box.flaskSlots[0]!) : applyFlaskCraft(box, makeCtx(seeded(1)), uid, op);
  };
  const unfit = trial(true);
  const reason = unfit ?? trial(false);
  const still = { reason, notes: [] as string[], fate: 'keep' as const, adds: [[0, 0]] as [number, number][] };
  if (unfit) return { ...still, headline: unfit };
  const now = f.instill ? INSTILL_CONDITIONS.find((c) => c.id === f.instill)?.label : f.enkindled ? ENKINDLING_OPTIONS[f.enkindled].label : undefined;
  if (op.k === 'instill') return { ...still, headline: `Used automatically: ${INSTILL_CONDITIONS.find((c) => c.id === op.id)!.desc}`, notes: inPlaceOf(now) };
  if (op.k === 'enkindle') return { ...still, headline: ENKINDLING_OPTIONS[op.id].label, notes: inPlaceOf(now) };
  if (op.id === 'augment') {
    const adds = flaskAdds(f, 1);
    return { ...still, headline: `Gains ${addsText(adds)}`, adds };
  }
  if (op.id === 'scour') return { ...still, headline: 'Removes every modifier and drops to Normal', fate: 'remove' };
  const adds = flaskAdds({ ...f, prefixes: [], suffixes: [] }, 2);
  return { ...still, headline: `${op.id === 'transmute' ? 'Upgrades to Magic with' : 'Replaces every modifier with'} ${addsText(adds)}`, fate: 'reroll', adds };
}

// ---------- gems ----------

type Gem = Pick<SkillGemInstance, 'quality' | 'altQuality' | 'corrupted'> | Pick<SupportGemInstance, 'quality' | 'altQuality' | 'corrupted'>;

/** What two Facet Dust do to a gem. */
export function facetPreview(gem: Gem, alt: GemAltQuality): string {
  const now = gem.quality ?? 0;
  const label = GEM_ALT_QUALITY_BONUSES[alt].label;
  const swap = gem.altQuality && gem.altQuality !== alt ? `, replacing ${GEM_ALT_QUALITY_BONUSES[gem.altQuality].label}` : '';
  return `Quality ${now}% to ${Math.min(20, now + 10)}%, ${label}${swap}. ${GEM_ALT_QUALITY_BONUSES[alt].desc}`;
}

/** Everything a Containment Prism can do to a gem. */
export function prismPreview(gem: Gem & { level?: number }): string {
  const q = gem.quality ?? 0;
  const lvl = gem.level;
  const up = lvl === undefined ? '' : `level ${lvl} to ${Math.min(21, lvl + 1)} and `;
  const down = lvl === undefined ? 'no change' : `level ${lvl} to ${Math.max(1, lvl - 1)}`;
  return `Corrupts it for good, then one of: ${up}quality ${q}% to ${Math.min(30, q + 10)}%; quality ${q}% to ${Math.min(30, q + 15)}% and a Divergent or Phantasmal facet; no change; or ${down}.`;
}
