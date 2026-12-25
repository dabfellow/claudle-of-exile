import { affixDef, AFFIXES } from '../data/affixes';
import { baseDef } from '../data/bases';
import { fossilDef } from '../data/craftMats';
import {
  ANOINT_NOTABLES,
  CATALYST_DEFS,
  CELESTIAL_BLESSINGS,
  CONTRABAND_ENCHANTS,
  CULTURAL_INFLUENCES,
  DEEP_SEAM_FOSSILS,
  EXPERIMENTED_FRAMES,
  HEARTWOOD_IMPLICITS,
  HEARTWOOD_SLOTS,
  HORTI_TAG_GROUPS,
  LIFEFORCE_ASPECTS,
  METALLURGICAL_TEMPERS,
  MIST_ORBS,
  RESONATORS,
  type CatalystKind,
  type ContrabandEnchantId,
  type GemAltQuality,
  type HortiTag,
  type InfluenceId,
  type LifeforceAspect,
  type MetallurgicalTemperId,
  type MistOrbId,
} from '../data/skillingCraft';
import { canAfford, hasItem, payCost } from './bank';
import type { Ctx } from './context';
import { findItem as findOwnedItem, isCraftLocked, ORBS } from './crafting';
import { findFlask } from './flasks';
import { addRandomMod, allMods, eligibleAffixes, itemName, maxAffixes, rerollMods, rollValues, spawnWeight, type ModBias } from './items';
import { pick, pickWeighted, rInt } from './rng';
import { skillLevel } from './skills';
import { stashedItems } from './storage';
import type { GameState, Item, RolledMod, SkillGemInstance, SupportGemInstance } from './types';

function pay(s: GameState, cost: Record<string, number>): void {
  payCost(s, cost);
}

/** Sealed by a Valor Orb, being auto-crafted, or a profession tool: none of these crafts may touch it. */
export function sealedFromCrafting(s: GameState, item: Item): boolean {
  return !!item.corrupted || isCraftLocked(s, item.uid) || !!baseDef(item.baseId).projectOnly;
}

function findItem(s: GameState, uid: number): Item | undefined {
  const item = findOwnedItem(s, uid);
  return item && !sealedFromCrafting(s, item) ? item : undefined;
}

function notUniqueOrRelic(item: Item): string | null {
  if (item.rarity === 'unique') return 'Cannot modify unique items';
  if (item.relic) return 'Cannot modify restored Relics';
  return null;
}

export function isProtectedMod(m: RolledMod): boolean {
  return !!m.fractured || !!m.elevated || m.affixId.startsWith('meta_');
}

function removeItemFromOwner(s: GameState, uid: number): void {
  const bagIdx = s.inventory.findIndex((i) => i.uid === uid);
  if (bagIdx >= 0) { s.inventory.splice(bagIdx, 1); return; }
  for (const tab of s.storage.stash) {
    const idx = tab.findIndex((i) => i.uid === uid);
    if (idx >= 0) { tab.splice(idx, 1); return; }
  }
  for (const [slot, worn] of Object.entries(s.equipment)) {
    if (worn?.uid === uid) { delete s.equipment[slot as keyof GameState['equipment']]; return; }
  }
}

// ---------- 1. MINING: Multi-Fossil Resonance & Deep-Seam Fossils ----------

export function combinedFossilBias(fossilIds: string[]): ModBias {
  const bias: ModBias = {};
  for (const id of fossilIds) {
    const std = (() => { try { return fossilDef(id); } catch { return null; } })();
    if (std) {
      for (const g of std.more) bias[g] = (bias[g] ?? 1) * std.mult;
      for (const g of std.block) bias[g] = 0;
      continue;
    }
    const ds = DEEP_SEAM_FOSSILS.find((f) => f.id === id);
    if (ds) {
      for (const g of ds.more) bias[g] = (bias[g] ?? 1) * ds.mult;
      for (const g of ds.block) bias[g] = 0;
      bias[`__deepSeam:${ds.id}`] = 1;
    }
  }
  return bias;
}

export function resonantOrbReason(s: GameState, orbId: string, uid: number, fossilIds: string[], useCoreShard = false): string | null {
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const orb = ORBS[orbId];
  if (!orb) return 'Unknown orb';
  const err = orb.canApply(item);
  if (err) return err;
  if (!hasItem(s, orbId, 1)) return `Needs 1 ${orbId}`;
  const uniqueFossils = [...new Set(fossilIds)];
  if (uniqueFossils.length !== fossilIds.length) return 'Cannot socket duplicate fossils';
  for (const fid of fossilIds) {
    if (!hasItem(s, fid, 1)) return `Needs 1 ${fid}`;
  }
  if (fossilIds.length >= 2) {
    const res = RESONATORS.find((r) => r.slots === fossilIds.length);
    if (!res) return 'Invalid fossil count';
    if (skillLevel(s, 'mining') < res.minMining) return `Requires Mining ${res.minMining}`;
    if (!hasItem(s, res.id, 1)) return `Needs 1 ${res.name}`;
  }
  if (useCoreShard) {
    if (skillLevel(s, 'mining') < 90) return 'Requires Mining 90';
    if (!hasItem(s, 'primal_core_shard', 1)) return 'Needs 1 Primal Core Shard';
    if (!fossilIds.some((id) => DEEP_SEAM_FOSSILS.some((f) => f.id === id))) return 'Socket a Deep-Seam Fossil to use a Core Shard';
  }
  return null;
}

export function applyResonantOrb(s: GameState, ctx: Ctx, orbId: string, uid: number, fossilIds: string[], useCoreShard = false): string | null {
  const err = resonantOrbReason(s, orbId, uid, fossilIds, useCoreShard);
  if (err) return err;
  const item = findItem(s, uid)!;
  const cost: Record<string, number> = { [orbId]: 1 };
  for (const fid of fossilIds) cost[fid] = (cost[fid] ?? 0) + 1;
  if (fossilIds.length >= 2) {
    const res = RESONATORS.find((r) => r.slots === fossilIds.length)!;
    cost[res.id] = 1;
  }
  if (useCoreShard) cost.primal_core_shard = 1;
  pay(s, cost);

  const bias = fossilIds.length ? combinedFossilBias(fossilIds) : undefined;
  ORBS[orbId].apply(item, ctx.rng, bias);

  if (useCoreShard) {
    const dsIds = fossilIds.filter((id) => DEEP_SEAM_FOSSILS.some((f) => f.id === id));
    const base = baseDef(item.baseId);
    const candidates = AFFIXES.filter((a) => a.deepSeam && dsIds.includes(a.deepSeam) && spawnWeight(a, base, bias) > 0 && a.tiers[0].ilvl <= item.ilvl);
    if (candidates.length) {
      const chosen = pick(ctx.rng, candidates);
      const targetList = chosen.kind === 'prefix' ? item.prefixes : item.suffixes;
      const max = maxAffixes(item.rarity);
      if (targetList.length >= max) {
        const replaceable = targetList.filter((m) => !isProtectedMod(m));
        if (replaceable.length) {
          const drop = pick(ctx.rng, replaceable);
          const idx = targetList.indexOf(drop);
          if (idx >= 0) targetList.splice(idx, 1);
        }
      }
      if (targetList.length < max && !targetList.some((m) => affixDef(m.affixId).group === chosen.group)) {
        targetList.push({ affixId: chosen.id, tier: 0, values: rollValues(chosen, 0, ctx.rng, item.itemTier) });
      }
    }
  }
  item.name = itemName(item);
  return null;
}

// ---------- 2. WOODCUTTING: Living Heartwood Grafting & Synthesis ----------

export function heartwoodGraftReason(s: GameState, uid: number): string | null {
  if (skillLevel(s, 'woodcutting') < 72) return 'Requires Woodcutting 72';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  if (item.doomImplicit) return 'Incompatible with Doom Implicits';
  const slot = baseDef(item.baseId).slot;
  const family = baseDef(item.baseId).family;
  const effectiveSlot = slot === 'weapon' ? family : slot === 'offhand' ? 'shield' : slot;
  if (!effectiveSlot || !HEARTWOOD_SLOTS.includes(effectiveSlot as never)) return 'Only Wands, Staves, Bows, Shields, Boots or Gloves';
  if (!hasItem(s, 'living_heartwood', 1)) return 'Needs 1 Living Heartwood';
  return null;
}

export function applyHeartwoodGraft(s: GameState, ctx: Ctx, uid: number): string | null {
  const err = heartwoodGraftReason(s, uid);
  if (err) return err;
  const item = findItem(s, uid)!;
  const base = baseDef(item.baseId);
  const effSlot = base.slot === 'weapon' ? base.family : base.slot === 'offhand' ? 'shield' : base.slot;
  const pool = HEARTWOOD_IMPLICITS.filter((h) => h.slots.includes(effSlot as never));
  if (!pool.length) return 'No Heartwood implicits for this base';
  pay(s, { living_heartwood: 1 });
  const chosen = pick(ctx.rng, pool);
  const val = rInt(ctx.rng, chosen.range[0], chosen.range[1]);
  item.heartwoodImplicit = { stat: chosen.stat, value: val, text: chosen.text(val) };
  return null;
}

export function heartwoodSynthesisReason(s: GameState, uid: number): string | null {
  if (skillLevel(s, 'woodcutting') < 90) return 'Requires Woodcutting 90';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  if (item.rarity !== 'rare') return 'Item must be Rare';
  if (item.doomImplicit) return 'Incompatible with Doom Implicits';
  const candidates = allMods(item).filter((m) => !isProtectedMod(m));
  if (!candidates.length) return 'No crystallizable explicit modifier';
  if (!hasItem(s, 'living_heartwood', 3)) return 'Needs 3 Living Heartwoods';
  return null;
}

export function applyHeartwoodSynthesis(s: GameState, ctx: Ctx, uid: number): string | null {
  const err = heartwoodSynthesisReason(s, uid);
  if (err) return err;
  const item = findItem(s, uid)!;
  const candidates = allMods(item).filter((m) => !isProtectedMod(m));
  const chosen = pick(ctx.rng, candidates);
  const a = affixDef(chosen.affixId);
  const stat = a.stats[0];
  if (!stat) return 'Selected modifier has no stat';
  const val = chosen.values[0] ?? 1;
  pay(s, { living_heartwood: 3 });
  item.prefixes = item.prefixes.filter((m) => m !== chosen);
  item.suffixes = item.suffixes.filter((m) => m !== chosen);
  item.heartwoodImplicit = { stat, value: val, text: `${a.text.replace('{0}', String(val)).replace('{1}', String(chosen.values[1] ?? val))} (Synthesised)` };
  return null;
}

// ---------- 3. FORAGING: Creep-Tended Grove (Horti-Crafting) ----------

export function hortiReforgeAspect(s: GameState, ctx: Ctx, uid: number, aspect: LifeforceAspect): string | null {
  if (skillLevel(s, 'harvesting') < 50) return 'Requires Foraging 50';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  if (item.rarity !== 'rare') return 'Item must be Rare';
  const def = LIFEFORCE_ASPECTS[aspect];
  if (!hasItem(s, def.id, 5)) return `Needs 5 ${def.name}`;
  pay(s, { [def.id]: 5 });
  const bias: ModBias = Object.fromEntries(def.groups.map((g) => [g, 6]));
  rerollMods(item, ctx.rng, bias);
  item.name = itemName(item);
  return null;
}

export function hortiKeepSide(s: GameState, ctx: Ctx, uid: number, keep: 'prefixes' | 'suffixes'): string | null {
  if (skillLevel(s, 'harvesting') < 68) return 'Requires Foraging 68';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  if (item.rarity !== 'rare') return 'Item must be Rare';
  const cost = { lifeforce_vital: 8, lifeforce_rime: 8 };
  if (!canAfford(s, cost)) return 'Needs 8 Vital & 8 Rime Lifeforce';
  pay(s, cost);
  if (keep === 'prefixes') {
    item.suffixes = item.suffixes.filter((m) => m.fractured);
    const target = rInt(ctx.rng, 1, 3);
    while (item.suffixes.length < target && eligibleAffixes(item, 'suffix').length) {
      const base = baseDef(item.baseId);
      const a = pickWeighted(ctx.rng, eligibleAffixes(item, 'suffix'), (x) => spawnWeight(x, base));
      if (!a) break;
      const tiers = a.tiers.map((t, i) => ({ t, i })).filter((x) => x.t.ilvl <= item.ilvl).slice(-5);
      const chosen = pick(ctx.rng, tiers);
      item.suffixes.push({ affixId: a.id, tier: chosen.i, values: rollValues(a, chosen.i, ctx.rng, item.itemTier) });
    }
  } else {
    item.prefixes = item.prefixes.filter((m) => m.fractured);
    const target = rInt(ctx.rng, 1, 3);
    while (item.prefixes.length < target && eligibleAffixes(item, 'prefix').length) {
      const base = baseDef(item.baseId);
      const a = pickWeighted(ctx.rng, eligibleAffixes(item, 'prefix'), (x) => spawnWeight(x, base));
      if (!a) break;
      const tiers = a.tiers.map((t, i) => ({ t, i })).filter((x) => x.t.ilvl <= item.ilvl).slice(-5);
      const chosen = pick(ctx.rng, tiers);
      item.prefixes.push({ affixId: a.id, tier: chosen.i, values: rollValues(a, chosen.i, ctx.rng, item.itemTier) });
    }
  }
  item.name = itemName(item);
  return null;
}

const RES_IDS = ['fire_res', 'cold_res', 'light_res'] as const;

export function hortiSwapRes(s: GameState, uid: number, fromId: string, toId: string): string | null {
  if (skillLevel(s, 'harvesting') < 68) return 'Requires Foraging 68';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  if (!RES_IDS.includes(fromId as never) || !RES_IDS.includes(toId as never) || fromId === toId) return 'Invalid resistance swap';
  const mod = item.suffixes.find((m) => m.affixId === fromId);
  if (!mod) return 'Source resistance not on item';
  if (item.suffixes.some((m) => m.affixId === toId)) return 'Target resistance already on item';
  if (!hasItem(s, 'lifeforce_cinder', 4)) return 'Needs 4 Cinder Lifeforce';
  pay(s, { lifeforce_cinder: 4 });
  mod.affixId = toId;
  return null;
}

export function hortiPruneGraft(s: GameState, ctx: Ctx, uid: number, tag: HortiTag): string | null {
  if (skillLevel(s, 'harvesting') < 82) return 'Requires Foraging 82';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  if (item.rarity !== 'rare') return 'Item must be Rare';
  const tagGroups = new Set(HORTI_TAG_GROUPS[tag].groups);
  const removable = allMods(item).filter((m) => !isProtectedMod(m) && !tagGroups.has(affixDef(m.affixId).group));
  if (!removable.length) return `No removable non-${HORTI_TAG_GROUPS[tag].label} modifier`;
  if (!hasItem(s, 'lifeforce_blight', 10)) return 'Needs 10 Blight Lifeforce';
  const target = pick(ctx.rng, removable);
  const nextPrefixes = item.prefixes.filter((m) => m !== target);
  const nextSuffixes = item.suffixes.filter((m) => m !== target);
  const clone: Item = { ...item, prefixes: nextPrefixes, suffixes: nextSuffixes };
  const base = baseDef(item.baseId);
  const candidates = (['prefix', 'suffix'] as const)
    .filter((k) => (k === 'prefix' ? clone.prefixes.length : clone.suffixes.length) < 3)
    .flatMap((k) => eligibleAffixes(clone, k).filter((a) => tagGroups.has(a.group)));
  if (!candidates.length) return `No eligible ${HORTI_TAG_GROUPS[tag].label} modifier for this base`;
  pay(s, { lifeforce_blight: 10 });
  item.prefixes = nextPrefixes;
  item.suffixes = nextSuffixes;
  const chosen = pickWeighted(ctx.rng, candidates, (a) => spawnWeight(a, base))!;
  const tiers = chosen.tiers.map((t, i) => ({ t, i })).filter((x) => x.t.ilvl <= item.ilvl).slice(-5);
  const pickedTier = pick(ctx.rng, tiers);
  (chosen.kind === 'prefix' ? item.prefixes : item.suffixes).push({
    affixId: chosen.id,
    tier: pickedTier.i,
    values: rollValues(chosen, pickedTier.i, ctx.rng, item.itemTier),
  });
  return null;
}

export function hortiAugmentTag(s: GameState, ctx: Ctx, uid: number, tag: HortiTag): string | null {
  if (skillLevel(s, 'harvesting') < 92) return 'Requires Foraging 92';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  if (item.rarity !== 'rare') return 'Item must be Rare';
  const tagGroups = new Set(HORTI_TAG_GROUPS[tag].groups);
  const candidates = (['prefix', 'suffix'] as const)
    .filter((k) => (k === 'prefix' ? item.prefixes.length : item.suffixes.length) < 3)
    .flatMap((k) => eligibleAffixes(item, k).filter((a) => tagGroups.has(a.group)));
  if (!candidates.length) return `No open ${HORTI_TAG_GROUPS[tag].label} affix slot`;
  const cost = { lifeforce_vital: 15, sacred_blossom: 1 };
  if (!canAfford(s, cost)) return 'Needs 15 Vital Lifeforce & 1 Sacred Blossom';
  pay(s, cost);
  const base = baseDef(item.baseId);
  const chosen = pickWeighted(ctx.rng, candidates, (a) => spawnWeight(a, base))!;
  const tiers = chosen.tiers.map((t, i) => ({ t, i })).filter((x) => x.t.ilvl <= item.ilvl).slice(-5);
  const pickedTier = pick(ctx.rng, tiers);
  (chosen.kind === 'prefix' ? item.prefixes : item.suffixes).push({
    affixId: chosen.id,
    tier: pickedTier.i,
    values: rollValues(chosen, pickedTier.i, ctx.rng, item.itemTier),
  });
  return null;
}

// ---------- 4. THIEVING: Kroten Ciphering & Contraband Blueprints ----------

export function applyKrotenCipher(s: GameState, ctx: Ctx, uid: number): string | null {
  if (skillLevel(s, 'thieving') < 50) return 'Requires Thieving 50';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  if (item.rarity !== 'rare') return 'Item must be Rare';
  if (item.veiledChoices?.length) return 'Unveil existing Cipher first';
  if (!hasItem(s, 'kroten_cipher', 1)) return 'Needs 1 Kroten Cipher';

  const base = baseDef(item.baseId);
  const usedGroups = new Set(allMods(item).map((m) => affixDef(m.affixId).group));
  const veiledPool = AFFIXES.filter((a) => a.veiledOnly && !usedGroups.has(a.group) && base.tags.some((t) => (a.weights[t] ?? 0) > 0));
  if (!veiledPool.length) return 'No Veiled Hybrids fit this base';

  const kinds = new Set(veiledPool.map((a) => a.kind));
  const room = (kinds.has('prefix') && item.prefixes.length < 3) || (kinds.has('suffix') && item.suffixes.length < 3);
  if (!room) {
    // make room only where a Veiled Hybrid can go, so a Cipher is never spent on nothing
    const removable = allMods(item).filter((m) => !isProtectedMod(m) && kinds.has(affixDef(m.affixId).kind));
    if (!removable.length) return 'No removable modifier to replace';
    const drop = pick(ctx.rng, removable);
    item.prefixes = item.prefixes.filter((m) => m !== drop);
    item.suffixes = item.suffixes.filter((m) => m !== drop);
  }
  pay(s, { kroten_cipher: 1 });
  const choices: string[] = [];
  const pool = [...veiledPool];
  while (choices.length < 3 && pool.length) {
    const idx = rInt(ctx.rng, 0, pool.length - 1);
    const picked = pool.splice(idx, 1)[0];
    if ((picked.kind === 'prefix' && item.prefixes.length < 3) || (picked.kind === 'suffix' && item.suffixes.length < 3)) {
      choices.push(picked.id);
    }
  }
  if (!choices.length) return 'No open slot for Veiled Hybrids';
  item.veiledChoices = choices;
  return null;
}

export function unveilKrotenCipher(s: GameState, ctx: Ctx, uid: number, affixId: string): string | null {
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  if (!item.veiledChoices?.includes(affixId)) return 'Choice not available';
  const a = affixDef(affixId);
  const target = a.kind === 'prefix' ? item.prefixes : item.suffixes;
  if (target.length >= 3) return `No open ${a.kind} slot`;
  target.push({ affixId, tier: 0, values: rollValues(a, 0, ctx.rng, item.itemTier) });
  delete item.veiledChoices;
  return null;
}

export function applyContrabandBlueprint(s: GameState, _ctx: Ctx, uid: number): string | null {
  if (skillLevel(s, 'thieving') < 70) return 'Requires Thieving 70';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  const base = baseDef(item.baseId);
  let enchant: ContrabandEnchantId | null = null;
  if (base.slot === 'weapon' && base.family && CONTRABAND_ENCHANTS.weapon_phys_amp.slots.includes(base.family)) {
    enchant = 'weapon_phys_amp';
  } else if (base.slot === 'body') {
    enchant = 'body_def_amp';
  }
  if (!enchant) return 'Only Martial Weapons or Body Armour';
  if (!hasItem(s, 'contraband_blueprint', 1)) return 'Needs 1 Contraband Blueprint';
  pay(s, { contraband_blueprint: 1 });
  item.contrabandEnchant = enchant;
  return null;
}

// ---------- 5. ARCHAEOLOGY: Cultural Influence & Tri-Seal Awakening ----------

export function applyCulturalSeal(s: GameState, ctx: Ctx, uid: number, influence: InfluenceId): string | null {
  if (skillLevel(s, 'archaeology') < 55) return 'Requires Archaeology 55';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  if (item.rarity !== 'rare') return 'Item must be Rare';
  const def = CULTURAL_INFLUENCES[influence];
  if (item.influences?.includes(influence)) return `Already has ${def.name} Influence`;
  if ((item.influences?.length ?? 0) >= 2) return 'Maximum 2 Influences per item';
  if (!hasItem(s, def.sealId, 1)) return `Needs 1 ${def.sealName}`;
  const base = baseDef(item.baseId);
  if (!AFFIXES.some((a) => a.influence === influence && a.tiers[0].ilvl <= item.ilvl && spawnWeight(a, base) > 0)) return `No ${def.name} modifiers fit this item`;
  pay(s, { [def.sealId]: 1 });
  item.influences = [...(item.influences ?? []), influence];
  const pool = AFFIXES.filter((a) => a.influence === influence && a.tiers[0].ilvl <= item.ilvl && spawnWeight(a, base) > 0 && ((a.kind === 'prefix' && item.prefixes.length < 3) || (a.kind === 'suffix' && item.suffixes.length < 3)));
  if (pool.length) {
    const chosen = pick(ctx.rng, pool);
    (chosen.kind === 'prefix' ? item.prefixes : item.suffixes).push({
      affixId: chosen.id,
      tier: 0,
      values: rollValues(chosen, 0, ctx.rng, item.itemTier),
    });
  }
  return null;
}

export function applyTriSealAwakener(
  s: GameState,
  ctx: Ctx,
  targetUid: number,
  donorUid: number,
  targetModId: string,
  donorModId: string,
): string | null {
  if (skillLevel(s, 'archaeology') < 90) return 'Requires Archaeology 90';
  if (targetUid === donorUid) return 'Must select two different items';
  const target = findItem(s, targetUid);
  const donor = findItem(s, donorUid);
  if (!target || !donor) return 'This item can’t be changed';
  const u1 = notUniqueOrRelic(target);
  const u2 = notUniqueOrRelic(donor);
  if (u1 || u2) return u1 ?? u2;
  if (target.rarity !== 'rare' || donor.rarity !== 'rare') return 'Both items must be Rare';
  if (baseDef(target.baseId).slot !== baseDef(donor.baseId).slot) return 'Both items must be the same slot';
  if (!target.influences?.length || !donor.influences?.length) return 'Both items must have a Cultural Influence';
  const infA = target.influences[0];
  const infB = donor.influences[0];
  if (infA === infB) return 'Items must have different Cultural Influences';

  const modA = allMods(target).find((m) => m.affixId === targetModId && affixDef(m.affixId).influence === infA);
  const modB = allMods(donor).find((m) => m.affixId === donorModId && affixDef(m.affixId).influence === infB);
  if (!modA || !modB) return 'Select one Cultural modifier from each item';
  if (!hasItem(s, 'tri_seal_awakener', 1)) return 'Needs 1 Tri-Seal Awakener';

  pay(s, { tri_seal_awakener: 1 });
  target.influences = [infA, infB];
  const kept = [modA, { ...modB, values: [...modB.values] }];
  const frac = allMods(target).find((m) => m.fractured);
  if (frac && !kept.includes(frac)) kept.push(frac);

  target.prefixes = kept.filter((m) => affixDef(m.affixId).kind === 'prefix').slice(0, 3);
  target.suffixes = kept.filter((m) => affixDef(m.affixId).kind === 'suffix').slice(0, 3);
  const totalWanted = rInt(ctx.rng, 4, 6);
  while (target.prefixes.length + target.suffixes.length < totalWanted) {
    if (!addRandomMod(target, ctx.rng)) break;
  }
  target.name = itemName(target);
  removeItemFromOwner(s, donorUid);
  return null;
}

// ---------- 6. SMELTING: Containment Metallurgy ----------

export function applyPurifiedFlux(s: GameState, _ctx: Ctx, uid: number): string | null {
  if (skillLevel(s, 'smelting') < 70) return 'Requires Smelting 70';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  const slot = baseDef(item.baseId).slot;
  if (!['weapon', 'offhand', 'helmet', 'body', 'gloves', 'boots'].includes(slot)) return 'Only Weapons, Shields or Armour';
  if ((item.baseQuality ?? 0) >= 15) return 'Base percentile already at maximum (+15%)';
  if (!hasItem(s, 'purified_flux', 1)) return 'Needs 1 Purified Flux';
  pay(s, { purified_flux: 1 });
  item.baseQuality = Math.min(15, (item.baseQuality ?? 0) + 5);
  return null;
}

export function applyMetallurgicalTemper(s: GameState, _ctx: Ctx, uid: number, temperId: MetallurgicalTemperId): string | null {
  if (skillLevel(s, 'smelting') < 90) return 'Requires Smelting 90';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  const def = METALLURGICAL_TEMPERS[temperId];
  const slot = baseDef(item.baseId).slot;
  const isWeapon = slot === 'weapon';
  const isArmour = ['offhand', 'helmet', 'body', 'gloves', 'boots'].includes(slot);
  if (def.kind === 'weapon' && !isWeapon) return 'Weapon temper requires a Weapon';
  if (def.kind === 'armour' && !isArmour) return 'Armour temper requires Armour or Shield';
  if (!hasItem(s, 'seal_steel_ingot', 1)) return 'Needs 1 Seal-Steel Ingot';
  pay(s, { seal_steel_ingot: 1 });
  item.metallurgicalTemper = { id: def.id, stat: def.stat, value: def.value, text: def.text };
  return null;
}

// ---------- 7. SMITHING: Masterwork Honing & Worldheart Recombination ----------

export function applyMasterworkHoning(s: GameState, _ctx: Ctx, uid: number): string | null {
  if (skillLevel(s, 'smithing') < 50) return 'Requires Smithing 50';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  if (!item.honed) return 'Item must be Honed with an Ancient Whetstone first';
  if (item.masterworkHoned) return 'Already Masterwork Honed';
  if (!hasItem(s, 'forge_spark', 1)) return 'Needs 1 Forge-Spark';
  const mod = allMods(item).find((m) => m.affixId === item.honed);
  if (!mod) return 'Honed modifier is no longer on this item';
  pay(s, { forge_spark: 1 });
  mod.values = mod.values.map((v) => Math.max(1, Math.round(v * 1.1)));
  item.masterworkHoned = true;
  return null;
}

export function recombineItems(s: GameState, ctx: Ctx, uidA: number, uidB: number): string | null {
  if (uidA === uidB) return 'Must select two different items';
  const itemA = findItem(s, uidA);
  const itemB = findItem(s, uidB);
  if (!itemA || !itemB) return 'This item can’t be changed';
  for (const it of [itemA, itemB]) {
    const u = notUniqueOrRelic(it);
    if (u) return u;
    if (it.rarity !== 'rare') return 'Both items must be Rare';
    if (it.doomImplicit || it.voidSlot || it.elevated) return 'Cannot recombine Doom/Void/Elevated items';
  }
  const slotA = baseDef(itemA.baseId).slot;
  const slotB = baseDef(itemB.baseId).slot;
  if (slotA !== slotB) return 'Both items must be the same slot';

  const isWeaponOrJewellery = ['weapon', 'ring', 'amulet', 'belt'].includes(slotA);
  const reqLevel = isWeaponOrJewellery ? 90 : 72;
  if (skillLevel(s, 'smithing') < reqLevel) return `Requires Smithing ${reqLevel}`;
  const cost: Record<string, number> = isWeaponOrJewellery
    ? { worldheart_slag: 1 }
    : { tempered_alloy: 1, forge_spark: 1 };
  if (!canAfford(s, cost)) return isWeaponOrJewellery ? 'Needs 1 Worldheart Slag' : 'Needs 1 Tempered Alloy & 1 Forge-Spark';

  pay(s, cost);
  const keepA = rInt(ctx.rng, 0, 1) === 0;
  const winner = keepA ? itemA : itemB;
  const loser = keepA ? itemB : itemA;

  const keptFrac = allMods(winner).find((m) => m.fractured);
  const pool = [...allMods(winner), ...allMods(loser)].filter((m) => !m.affixId.startsWith('meta_') && m !== keptFrac);
  const newPrefixes: RolledMod[] = [];
  const newSuffixes: RolledMod[] = [];
  const usedGroups = new Set<string>();
  if (keptFrac) {
    const k = affixDef(keptFrac.affixId);
    usedGroups.add(k.group);
    (k.kind === 'prefix' ? newPrefixes : newSuffixes).push(keptFrac);
  }
  const targetCount = rInt(ctx.rng, 4, 6);
  const shuffled = [...pool].sort(() => (rInt(ctx.rng, 0, 1) === 0 ? -1 : 1));
  for (const m of shuffled) {
    if (newPrefixes.length + newSuffixes.length >= targetCount) break;
    const a = affixDef(m.affixId);
    if (usedGroups.has(a.group)) continue;
    const bucket = a.kind === 'prefix' ? newPrefixes : newSuffixes;
    if (bucket.length >= 3) continue;
    usedGroups.add(a.group);
    bucket.push({ ...m, fractured: false, values: [...m.values] });
  }
  winner.prefixes = newPrefixes;
  winner.suffixes = newSuffixes;
  winner.name = itemName(winner);
  removeItemFromOwner(s, loser.uid);
  return null;
}

// ---------- 8. WOODCRAFTING: Experimented Frames ----------

export function applyExperimentedFrame(s: GameState, _ctx: Ctx, uid: number, frameId: string): string | null {
  const frame = EXPERIMENTED_FRAMES.find((f) => f.id === frameId);
  if (!frame) return 'Unknown frame';
  if (skillLevel(s, 'woodcrafting') < frame.minWoodcrafting) return `Requires Woodcrafting ${frame.minWoodcrafting}`;
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  const base = baseDef(item.baseId);
  const effSlot = base.slot === 'weapon' ? base.family : base.slot;
  if (item.experimentedFrame === frame.id) return 'Already has this frame';
  if (!effSlot || !frame.slots.includes(effSlot as never)) return `Frame requires: ${frame.slots.join(', ')}`;
  if (!hasItem(s, 'resonant_shaving', 2)) return 'Needs 2 Resonant Shavings';
  pay(s, { resonant_shaving: 2 });
  item.experimentedFrame = frame.id;
  return null;
}

// ---------- 9. ALCHEMY: Jewellery Catalysts & Enkindling Brews ----------

export function applyJewelleryCatalyst(s: GameState, _ctx: Ctx, uid: number, kind: CatalystKind): string | null {
  const def = CATALYST_DEFS[kind];
  if (skillLevel(s, 'alchemy') < def.minAlchemy) return `Requires Alchemy ${def.minAlchemy}`;
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  if (item.relic) return 'Cannot catalyze Restored Relics';
  const slot = baseDef(item.baseId).slot;
  if (!['ring', 'amulet', 'belt'].includes(slot)) return 'Only Rings, Amulets or Belts';
  if (item.catalyst?.kind === kind && item.catalyst.quality >= 20) return 'Already at 20% Quality';
  if (!hasItem(s, def.id, 1)) return `Needs 1 ${def.name}`;
  pay(s, { [def.id]: 1 });
  const prevQ = item.catalyst?.kind === kind ? item.catalyst.quality : 0;
  item.catalyst = { kind, quality: Math.min(20, prevQ + 5) };
  return null;
}

export function applyEnkindlingBrew(s: GameState, _ctx: Ctx, flaskUid: number, mode: 'effect' | 'duration'): string | null {
  if (skillLevel(s, 'alchemy') < 72) return 'Requires Alchemy 72';
  const f = findFlask(s, flaskUid);
  if (!f) return 'Flask not found';
  if (f.rarity === 'unique') return 'Cannot enkindle unique flasks';
  if (!hasItem(s, 'enkindling_brew', 1)) return 'Needs 1 Enkindling Brew';
  pay(s, { enkindling_brew: 1 });
  f.enkindled = mode;
  f.instill = null;
  return null;
}

// ---------- 10. GEMCUTTING: Alternate Faceting & Prism Tempering ----------

function findGem(s: GameState, uid: number, isSupport: boolean): SkillGemInstance | SupportGemInstance | undefined {
  if (isSupport) {
    for (const g of s.skillBar) {
      if (!g) continue;
      for (const sup of g.supports) if (sup?.uid === uid) return sup;
    }
    return s.storage.supportGems.find((g) => g.uid === uid);
  }
  return s.skillBar.find((g) => g?.uid === uid) ?? s.storage.gems.find((g) => g.uid === uid);
}

export function applyFacetDust(s: GameState, _ctx: Ctx, uid: number, isSupport: boolean, altQuality: GemAltQuality): string | null {
  if (skillLevel(s, 'gemcutting') < 70) return 'Requires Gemcutting 70';
  const gem = findGem(s, uid, isSupport);
  if (!gem) return 'Gem not found';
  if (gem.corrupted) return 'Cannot re-facet a Corrupted gem';
  if (!hasItem(s, 'facet_dust', 2)) return 'Needs 2 Facet Dust';
  pay(s, { facet_dust: 2 });
  gem.altQuality = altQuality;
  gem.quality = Math.min(20, (gem.quality ?? 0) + 10);
  return null;
}

export function applyContainmentPrism(s: GameState, ctx: Ctx, uid: number, isSupport: boolean): { error?: string; outcome?: string } {
  if (skillLevel(s, 'gemcutting') < 90) return { error: 'Requires Gemcutting 90' };
  const gem = findGem(s, uid, isSupport);
  if (!gem) return { error: 'Gem not found' };
  if (gem.corrupted) return { error: 'Gem is already Corrupted' };
  if (!hasItem(s, 'containment_prism', 1)) return { error: 'Needs 1 Containment Prism' };
  pay(s, { containment_prism: 1 });
  gem.corrupted = true;
  const roll = rInt(ctx.rng, 1, 100);
  if (roll <= 25) {
    if ('level' in gem) gem.level = Math.min(21, gem.level + 1);
    gem.quality = Math.min(30, (gem.quality ?? 0) + 10);
    return { outcome: '+1 Gem Level & +10% Quality (Corrupted)' };
  }
  if (roll <= 55) {
    gem.quality = Math.min(30, (gem.quality ?? 0) + 15);
    gem.altQuality = rInt(ctx.rng, 0, 1) === 0 ? 'divergent' : 'phantasmal';
    return { outcome: `+15% Quality & ${gem.altQuality} Facet (Corrupted)` };
  }
  if (roll <= 85) {
    return { outcome: 'No Change (Corrupted)' };
  }
  if ('level' in gem) gem.level = Math.max(1, gem.level - 1);
  return { outcome: '-1 Gem Level (Corrupted)' };
}

// ---------- 11. CARTOGRAPHY: Creep-Mist Layering ----------

export function applyMistOrb(s: GameState, _ctx: Ctx, mistId: MistOrbId): string | null {
  if (skillLevel(s, 'cartography') < 70) return 'Requires Cartography 70';
  const layers = (s.maps.mistLayers ??= []);
  if (layers.length >= 3) return 'Maximum 3 Mist layers on the next Map';
  if (!hasItem(s, mistId, 1)) return `Needs 1 ${MIST_ORBS[mistId].name}`;
  pay(s, { [mistId]: 1 });
  layers.push(mistId);
  return null;
}

// ---------- 12. ASTROLOGY: Amulet Anointing & Ring Celestial Blessing ----------

export function applyAmuletAnoint(s: GameState, _ctx: Ctx, uid: number, notableId: string): string | null {
  if (skillLevel(s, 'astrology') < 72) return 'Requires Astrology 72';
  const notable = ANOINT_NOTABLES.find((n) => n.id === notableId);
  if (!notable) return 'Unknown Notable';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  if (item.relic) return 'Cannot anoint Restored Relics';
  if (baseDef(item.baseId).slot !== 'amulet') return 'Only Amulets can be Anointed';
  const cost: Record<string, number> = {};
  for (const oil of notable.oils) cost[oil] = (cost[oil] ?? 0) + 1;
  if (!canAfford(s, cost)) return 'Missing required Astral Oils';
  pay(s, cost);
  item.anointed = notable.id;
  return null;
}

export function applyCelestialBlessing(s: GameState, ctx: Ctx, uid: number, blessingId: keyof typeof CELESTIAL_BLESSINGS): string | null {
  if (skillLevel(s, 'astrology') < 90) return 'Requires Astrology 90';
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  if (baseDef(item.baseId).slot !== 'ring') return 'Only Rings can receive a Celestial Blessing';
  if (item.doomImplicit) return 'Incompatible with Doom Implicits';
  if (!hasItem(s, 'gilded_stardust', 1)) return 'Needs 1 Gilded Stardust';
  pay(s, { gilded_stardust: 1 });
  const def = CELESTIAL_BLESSINGS[blessingId];
  const val = rInt(ctx.rng, def.range[0], def.range[1]);
  item.celestialBlessing = { stat: def.stat, value: val, text: def.text(val) };
  return null;
}

// ---------- 13. FISHING (Saltmere): Boundary-Salt & Abyssal Scale-Oil ----------

export function applyBoundarySalt(s: GameState, _ctx: Ctx, uid: number): string | null {
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  if (item.relic) return 'Cannot Salt-Cure Restored Relics';
  const slot = baseDef(item.baseId).slot;
  if (slot !== 'ring' && slot !== 'amulet') return 'Only Rings or Amulets can be Salt-Cured';
  if (item.saltCured) return 'Already Salt-Cured';
  if (!hasItem(s, 'boundary_salt', 1)) return 'Needs 1 Boundary-Salt';
  pay(s, { boundary_salt: 1 });
  item.saltCured = true;
  return null;
}

export function applyAbyssalScaleOil(s: GameState, ctx: Ctx, uid: number, orbId: 'divine' | 'annul' | 'fractured', affixId: string): string | null {
  const item = findItem(s, uid);
  if (!item) return 'This item can’t be changed';
  const u = notUniqueOrRelic(item);
  if (u) return u;
  if (item.rarity !== 'rare') return 'Item must be Rare';
  const mod = allMods(item).find((m) => m.affixId === affixId);
  if (!mod) return 'Modifier not found on item';
  if (!hasItem(s, 'abyssal_scale_oil', 1)) return 'Needs 1 Abyssal Scale-Oil';
  if (!hasItem(s, orbId, 1)) return `Needs 1 ${orbId}`;

  if (orbId === 'annul') {
    if (mod.fractured) return 'Cannot annul a fractured modifier';
    pay(s, { abyssal_scale_oil: 1, [orbId]: 1 });
    item.prefixes = item.prefixes.filter((m) => m !== mod);
    item.suffixes = item.suffixes.filter((m) => m !== mod);
    return null;
  }
  if (orbId === 'fractured') {
    if (item.fractured) return 'Item already has a fractured modifier';
    pay(s, { abyssal_scale_oil: 1, [orbId]: 1 });
    mod.fractured = true;
    item.fractured = mod.affixId;
    return null;
  }
  // divine: reroll just this single modifier's values within its tier
  pay(s, { abyssal_scale_oil: 1, [orbId]: 1 });
  const a = affixDef(mod.affixId);
  mod.values = rollValues(a, mod.tier, ctx.rng, item.itemTier);
  return null;
}

/** Helper to list all items eligible for recombination / awakener donor selection. */
export function ownedCraftableItems(s: GameState): Item[] {
  return [...s.inventory, ...stashedItems(s)];
}
