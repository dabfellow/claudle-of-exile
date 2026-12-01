import { describe, expect, it } from 'vitest';
import { SKILLING_CRAFT_MATERIALS } from '../src/data/skillingCraft';
import { baseDef, UNIQUES } from '../src/data/bases';
import { materialDef } from '../src/data/materials';
import { makeCtx } from '../src/engine/context';
import { seeded } from '../src/engine/rng';
import { createItem, createUnique, droppableBases } from '../src/engine/items';
import { newFlask } from '../src/engine/flasks';
import { newGame } from '../src/engine/state';
import { itemDefences, itemStats, weaponPhys } from '../src/engine/stats';
import {
  applyAbyssalScaleOil,
  applyAmuletAnoint,
  applyBoundarySalt,
  applyCelestialBlessing,
  applyContainmentPrism,
  applyContrabandBlueprint,
  applyCulturalSeal,
  applyEnkindlingBrew,
  applyExperimentedFrame,
  applyFacetDust,
  applyHeartwoodGraft,
  applyHeartwoodSynthesis,
  applyJewelleryCatalyst,
  applyKrotenCipher,
  applyMasterworkHoning,
  applyMetallurgicalTemper,
  applyMistOrb,
  applyPurifiedFlux,
  applyResonantOrb,
  applyTriSealAwakener,
  hortiAugmentTag,
  hortiKeepSide,
  hortiPruneGraft,
  hortiReforgeAspect,
  hortiSwapRes,
  recombineItems,
  unveilKrotenCipher,
} from '../src/engine/skillingCraft';
import { xpForLevel } from '../src/engine/xp';

function setupMaxState() {
  const s = newGame(12345);
  const ctx = makeCtx(seeded(12345));
  for (const sk of ['mining', 'woodcutting', 'harvesting', 'thieving', 'archaeology', 'smelting', 'smithing', 'woodcrafting', 'alchemy', 'gemcutting', 'cartography', 'astrology'] as const) {
    s.skills[sk] = xpForLevel(95);
  }
  for (const m of SKILLING_CRAFT_MATERIALS) {
    s.storage.bank[m.id] = 50;
  }
  s.storage.bank.gilded_stardust = 20;
  s.storage.bank.tempered_alloy = 20;
  s.storage.bank.chaos = 20;
  s.storage.bank.divine = 20;
  s.storage.bank.annul = 20;
  s.storage.bank.fractured = 20;
  s.storage.bank.dense_fossil = 20;
  s.storage.bank.scorched_fossil = 20;
  return { s, ctx };
}

describe('Late-game skilling crafting items', () => {
  it('registers every skilling craft material in materials.ts', () => {
    for (const m of SKILLING_CRAFT_MATERIALS) {
      expect(materialDef(m.id).id).toBe(m.id);
    }
  });

  it('Mining: multi-fossil resonance + Deep-Seam Primal Core Shard guarantees an exclusive mod', () => {
    const { s, ctx } = setupMaxState();
    const bodyBase = droppableBases(80).find((b) => b.slot === 'body')!.id;
    const body = createItem(s, bodyBase, 84, 'rare', ctx.rng);
    s.inventory.push(body);
    const err = applyResonantOrb(s, ctx, 'chaos', body.uid, ['dense_fossil', 'sealstone_fossil'], true);
    expect(err).toBeNull();
    const all = [...body.prefixes, ...body.suffixes];
    expect(all.some((m) => m.affixId.startsWith('ds_sealstone_'))).toBe(true);
  });

  it('Woodcutting: Living Heartwood Graft & Synthesis apply Heartwood Implicit and stats', () => {
    const { s, ctx } = setupMaxState();
    const bowBase = droppableBases(80).find((b) => b.family === 'bow')!.id;
    const bow = createItem(s, bowBase, 84, 'rare', ctx.rng);
    s.inventory.push(bow);
    expect(applyHeartwoodGraft(s, ctx, bow.uid)).toBeNull();
    expect(bow.heartwoodImplicit).toBeDefined();
    const st = itemStats(bow);
    expect(st[bow.heartwoodImplicit!.stat]).toBeGreaterThanOrEqual(bow.heartwoodImplicit!.value);

    const modCountBefore = bow.prefixes.length + bow.suffixes.length;
    if (modCountBefore > 0) {
      expect(applyHeartwoodSynthesis(s, ctx, bow.uid)).toBeNull();
      expect(bow.prefixes.length + bow.suffixes.length).toBe(modCountBefore - 1);
    }
  });

  it('Foraging: Horti-crafting reforge, keep-side, res swap, prune/graft, and sacred augment work', () => {
    const { s, ctx } = setupMaxState();
    const ringBase = droppableBases(80).find((b) => b.slot === 'ring')!.id;
    const ring = createItem(s, ringBase, 84, 'rare', ctx.rng);
    ring.prefixes = [{ affixId: 'flat_life', tier: 5, values: [55] }];
    ring.suffixes = [{ affixId: 'fire_res', tier: 5, values: [40] }];
    s.inventory.push(ring);

    expect(hortiSwapRes(s, ring.uid, 'fire_res', 'cold_res')).toBeNull();
    expect(ring.suffixes[0].affixId).toBe('cold_res');
    expect(ring.suffixes[0].values[0]).toBe(40);

    expect(hortiKeepSide(s, ctx, ring.uid, 'prefixes')).toBeNull();
    expect(ring.prefixes[0].affixId).toBe('flat_life');

    expect(hortiReforgeAspect(s, ctx, ring.uid, 'vital')).toBeNull();
    ring.prefixes = [{ affixId: 'flat_mana', tier: 5, values: [50] }];
    ring.suffixes = [{ affixId: 'fire_res', tier: 5, values: [35] }];
    expect(hortiPruneGraft(s, ctx, ring.uid, 'life')).toBeNull();
    expect(hortiAugmentTag(s, ctx, ring.uid, 'fire')).toBeNull();
  });

  it('Thieving: Kroten Cipher unveils 1 of 3 hybrids and Contraband Blueprint amplifies stats', () => {
    const { s, ctx } = setupMaxState();
    const swordBase = droppableBases(80).find((b) => b.family === 'sword')!.id;
    const sword = createItem(s, swordBase, 84, 'rare', ctx.rng);
    sword.prefixes = [{ affixId: 'added_phys', tier: 5, values: [20, 40] }];
    sword.suffixes = [];
    s.inventory.push(sword);

    expect(applyKrotenCipher(s, ctx, sword.uid)).toBeNull();
    expect(sword.veiledChoices?.length).toBeGreaterThan(0);
    expect(unveilKrotenCipher(s, ctx, sword.uid, sword.veiledChoices![0])).toBeNull();
    expect(sword.veiledChoices).toBeUndefined();

    expect(applyContrabandBlueprint(s, ctx, sword.uid)).toBeNull();
    expect(sword.contrabandEnchant).toBe('weapon_phys_amp');
    const st = itemStats(sword);
    expect(st.physMin).toBeGreaterThan(20);
  });

  it('Archaeology: Cultural Seals & Tri-Seal Awakener fuse dual influences', () => {
    const { s, ctx } = setupMaxState();
    const helmBase = droppableBases(80).find((b) => b.slot === 'helmet')!.id;
    const helmA = createItem(s, helmBase, 84, 'rare', ctx.rng);
    const helmB = createItem(s, helmBase, 84, 'rare', ctx.rng);
    helmA.prefixes = [];
    helmA.suffixes = [];
    helmB.prefixes = [];
    helmB.suffixes = [];
    s.inventory.push(helmA, helmB);

    expect(applyCulturalSeal(s, ctx, helmA.uid, 'giant')).toBeNull();
    expect(applyCulturalSeal(s, ctx, helmB.uid, 'surveyor')).toBeNull();
    const modA = [...helmA.prefixes, ...helmA.suffixes][0];
    const modB = [...helmB.prefixes, ...helmB.suffixes][0];
    expect(applyTriSealAwakener(s, ctx, helmA.uid, helmB.uid, modA.affixId, modB.affixId)).toBeNull();
    expect(helmA.influences).toEqual(['giant', 'surveyor']);
    expect(s.inventory.some((x) => x.uid === helmB.uid)).toBe(false);
  });

  it('Smelting, Smithing, and Woodcrafting: Metallurgy, Recombination, and Experimented Frames work', () => {
    const { s, ctx } = setupMaxState();
    const bodyBase = droppableBases(80).find((b) => b.slot === 'body')!.id;
    const bodyA = createItem(s, bodyBase, 84, 'rare', ctx.rng);
    const bodyB = createItem(s, bodyBase, 84, 'rare', ctx.rng);
    s.inventory.push(bodyA, bodyB);
    const baseDefBefore = itemDefences(bodyA).armour;
    expect(applyPurifiedFlux(s, ctx, bodyA.uid)).toBeNull();
    expect(itemDefences(bodyA).armour).toBeGreaterThanOrEqual(baseDefBefore);
    expect(applyMetallurgicalTemper(s, ctx, bodyA.uid, 'temper_armour_def')).toBeNull();
    expect(bodyA.metallurgicalTemper?.id).toBe('temper_armour_def');

    bodyA.honed = bodyA.prefixes[0]?.affixId ?? bodyA.suffixes[0]?.affixId;
    if (bodyA.honed) expect(applyMasterworkHoning(s, ctx, bodyA.uid)).toBeNull();

    expect(recombineItems(s, ctx, bodyA.uid, bodyB.uid)).toBeNull();

    const bowBase = droppableBases(80).find((b) => b.family === 'bow')!.id;
    const bow = createItem(s, bowBase, 84, 'rare', ctx.rng);
    s.inventory.push(bow);
    expect(applyExperimentedFrame(s, ctx, bow.uid, 'sovereign_bow')).toBeNull();
    expect(itemStats(bow).critMulti).toBeGreaterThanOrEqual(25);
    expect(weaponPhys(bow)[1]).toBeGreaterThan(0);
  });

  it('Alchemy, Gemcutting, Cartography, Astrology, and Saltmere Fishing work and respect guardrails', () => {
    const { s, ctx } = setupMaxState();
    const uniqueAmmyId = UNIQUES.find((u) => baseDef(u.baseId).slot === 'amulet')!.id;
    const ammy = createUnique(s, uniqueAmmyId, 80, ctx.rng);
    s.inventory.push(ammy);
    // Anointing & Catalysts work on Unique Amulets!
    expect(applyAmuletAnoint(s, ctx, ammy.uid, 'anoint_iron_heart')).toBeNull();
    expect(applyJewelleryCatalyst(s, ctx, ammy.uid, 'vitality')).toBeNull();
    expect(applyBoundarySalt(s, ctx, ammy.uid)).toBeNull();
    const st = itemStats(ammy);
    expect(st.allRes).toBeGreaterThanOrEqual(20);
    expect(st.saltCured).toBe(1);

    const ringBase = droppableBases(80).find((b) => b.slot === 'ring')!.id;
    const ring = createItem(s, ringBase, 84, 'rare', ctx.rng);
    ring.prefixes = [{ affixId: 'flat_life', tier: 5, values: [55] }];
    s.inventory.push(ring);
    expect(applyCelestialBlessing(s, ctx, ring.uid, 'celestial_mana')).toBeNull();
    expect(applyAbyssalScaleOil(s, ctx, ring.uid, 'fractured', 'flat_life')).toBeNull();
    expect(ring.fractured).toBe('flat_life');

    const flask = newFlask(s, 'life_sacred', 80);
    s.storage.flaskStash.push(flask);
    expect(applyEnkindlingBrew(s, ctx, flask.uid, 'effect')).toBeNull();
    expect(flask.enkindled).toBe('effect');

    s.storage.gems.push({ uid: 999, gemId: 'cleave', level: 18, xp: 0, supports: [], extraSlots: 0, rules: [], priority: 'normal' });
    expect(applyFacetDust(s, ctx, 999, false, 'phantasmal')).toBeNull();
    const prism = applyContainmentPrism(s, ctx, 999, false);
    expect(prism.error).toBeUndefined();
    expect(s.storage.gems.find((g) => g.uid === 999)?.corrupted).toBe(true);

    expect(applyMistOrb(s, ctx, 'mist_gilded')).toBeNull();
    expect(s.maps.mistLayers).toEqual(['mist_gilded']);
  });
});
