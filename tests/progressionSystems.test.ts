import { describe, expect, it } from 'vitest';
import { affixDef } from '../src/data/affixes';
import { regionDef } from '../src/data/astrology';
import { baseDef } from '../src/data/bases';
import { LATE_CRAFTS } from '../src/data/lateCrafts';
import { isMaterial, materialDef } from '../src/data/materials';
import { actionDef } from '../src/data/skills';
import { MAP_TIERS, mapLootPacks } from '../src/data/maps';
import { actBossZone, BOSS_REQUIREMENT_MULT, ZONES, zoneDef } from '../src/data/zones';
import { die, killShare, makeMonster, startCombat } from '../src/engine/combat';
import { makeCtx } from '../src/engine/context';
import { createSkillGem, gemUpgradeCost, gemUpgradeShort, gemXpForLevel } from '../src/engine/gems';
import { createItem } from '../src/engine/items';
import { seeded } from '../src/engine/rng';
import { applyCulturalSeal, applyPurifiedFlux, recombineItems } from '../src/engine/skillingCraft';
import { newGame, tick } from '../src/engine/state';
import { campaignResPenalty, deriveStats, zoneDebuffEffect } from '../src/engine/stats';
import { xpForLevel } from '../src/engine/xp';

describe('zone hazards', () => {
  it('every hazard names a real zone and sky region', () => {
    const hazards = ZONES.filter((z) => z.debuff);
    expect(hazards).toHaveLength(6);
    for (const z of hazards) {
      expect(zoneDef(z.debuff!.solveZone!).id).toBe(z.debuff!.solveZone);
      expect(regionDef(z.debuff!.solveRegion!)?.stars).toHaveLength(4);
    }
  });

  it('eases with stars and consumables and ends with the linked boss', () => {
    const s = newGame(1, { name: 'Tester', classId: 'warrior' });
    s.combat = { zoneId: 'icevault', monsters: [], buffs: [], heals: [], cooldowns: [] } as never;
    expect(zoneDebuffEffect(s).allRes).toBe(-20);
    const stars = regionDef('anvil')!.stars;
    for (const id of stars.slice(0, 2)) s.astrology.stars[id] = { rank: 1, xp: 0 };
    expect(zoneDebuffEffect(s).allRes).toBe(-10);
    expect(zoneDebuffEffect(s, [{ id: 'granite', source: 'flask', remainingMs: 1, durationMs: 1 }]).allRes).toBe(-6);
    for (const id of stars) s.astrology.stars[id] = { rank: 1, xp: 0 };
    expect(zoneDebuffEffect(s).solved).toBe(true);
    s.astrology.stars = {};
    s.bossesDefeated.push('bonequarry');
    expect(zoneDebuffEffect(s)).toMatchObject({ solved: true, allRes: 0, recoveryMult: 1 });
  });

  it('takes 35% elemental resistance after Act 3 and again after Act 6', () => {
    const s = newGame(1, { name: 'Tester', classId: 'warrior' });
    const base = deriveStats(s, []).res.fire;
    s.bossesDefeated.push(actBossZone(3)!.id);
    expect(deriveStats(s, []).res.fire).toBe(base - 35);
    s.bossesDefeated.push(actBossZone(6)!.id);
    expect(campaignResPenalty(s)).toBe(-70);
    expect(deriveStats(s, []).res.fire).toBe(base - 70);
  });
});

describe('gem levels and specialty affixes', () => {
  it('steepens past level 15 and asks for materials that exist at 17 to 20', () => {
    expect(gemXpForLevel(15)).toBe(Math.floor(60 * Math.pow(14, 2.8)));
    expect(gemXpForLevel(16)).toBeGreaterThan(Math.floor(60 * Math.pow(15, 2.8)));
    expect(gemUpgradeCost(16)).toBeNull();
    for (const n of [17, 18, 19, 20]) for (const id of Object.keys(gemUpgradeCost(n)!)) expect(isMaterial(id)).toBe(true);
    const s = newGame(1);
    const gem = createSkillGem(s, 'heavy_strike', 16);
    expect(gemUpgradeShort(s, gem)).toContain('Facet Dust');
    s.storage.bank.facet_dust = 1;
    expect(gemUpgradeShort(s, gem)).toBeNull();
  });

  it('has the wider specialty affixes', () => {
    for (const id of ['exerted_damage', 'multi_ailment_vuln', 'specialty_cooldown', 'warcry_cooldown', 'mark_damage']) {
      expect(affixDef(id).tiers).toHaveLength(5);
      expect(Object.keys(affixDef(id).weights).length).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('longer clears', () => {
  it('halves boss kills while keeping the original loot allowance per clear', () => {
    const before: Record<string, number> = { mudflats: 10 };
    for (const [id, kills] of Object.entries(before)) {
      const z = zoneDef(id);
      expect(z.bossEvery).toBe(kills * 1.5 * BOSS_REQUIREMENT_MULT);
      expect(z.bossEvery * z.killScale!).toBeCloseTo(kills);
    }
    const s = newGame(1);
    startCombat(s, makeCtx(seeded(1)), 'mudflats');
    expect(killShare(s, { isBoss: true })).toBe(1);
    expect(killShare(s, { isBoss: false })).toBeCloseTo(1 / 7.5);
    for (const t of MAP_TIERS) expect(mapLootPacks(t.tier)).toBeLessThanOrEqual(t.packs / 5);
  });
});

describe('dying before Maps', () => {
  const diesTo = (finished: boolean) => {
    const s = newGame(1);
    const ctx = makeCtx(seeded(1));
    s.skills.combat = 5_000;
    if (finished) s.bossesDefeated.push(actBossZone(7)!.id);
    s.account.campaignDone = true; // another character opened Maps
    const item = createItem(s, Object.values(s.equipment).find(Boolean)!.baseId, 5, 'normal', ctx.rng);
    s.ground = [item];
    s.groundMarked = [item.uid];
    startCombat(s, ctx, 'mudflats');
    s.combat!.monsters = [makeMonster(zoneDef('mudflats').boss, true, 99)];
    s.zoneKills.mudflats = 150;
    die(s, ctx, deriveStats(s));
    return { xp: s.skills.combat, kills: s.zoneKills.mudflats, ground: s.ground.length, deaths: s.lifetime.deaths, fighting: !!s.combat };
  };

  it('costs a character nothing until it finishes the campaign', () => {
    expect(diesTo(false)).toEqual({ xp: 5_000, kills: 150, ground: 1, deaths: 1, fighting: false });
    const after = diesTo(true);
    expect(after.xp).toBeLessThan(5_000);
    expect(after).toMatchObject({ kills: 0, ground: 0 });
  });
});

describe('late-game crafting materials', () => {
  it('every recipe spends and makes real materials, and runs', () => {
    for (const a of LATE_CRAFTS) {
      for (const id of [...Object.keys(a.inputs!), ...Object.keys(a.outputs!)]) expect(materialDef(id).name, `${a.id} ${id}`).not.toBe(id);
      const s = newGame(1);
      s.skills[a.skill] = xpForLevel(99);
      s.account.hideout = { ...s.account.hideout, alchemy_table: 4, smelter: 4, forge: 4, woodcrafting_bench: 4, map_device: 4 };
      s.storage.bank.charcoal = 50;
      for (const [id, n] of Object.entries(a.inputs!)) s.storage.bank[id] = n;
      s.action = { kind: 'skill', actionId: a.id, progress: 0 } as never;
      const ctx = makeCtx(seeded(3));
      for (let t = 0; t < actionDef(a.id).intervalMs * 2 && s.action; t += 500) tick(s, ctx, 500);
      for (const id of Object.keys(a.outputs!)) expect(s.storage.bank[id] ?? 0, a.id).toBeGreaterThan(0);
    }
  });

  it('never changes a sealed item, and combining a worn item does not copy it', () => {
    const s = newGame(1);
    const ctx = makeCtx(seeded(5));
    s.skills.smelting = s.skills.smithing = s.skills.archaeology = xpForLevel(99);
    Object.assign(s.storage.bank, { purified_flux: 5, seal_giant: 5, tempered_alloy: 20, forge_spark: 20 });
    const body = 'plate_vest';
    const id = (() => { try { baseDef(body); return body; } catch { return s.equipment.body?.baseId; } })();
    const make = () => createItem(s, id ?? Object.values(s.equipment)[0]!.baseId, 70, 'rare', ctx.rng);
    const sealed = make();
    sealed.corrupted = true;
    s.inventory.push(sealed);
    expect(applyPurifiedFlux(s, ctx, sealed.uid)).not.toBeNull();
    expect(applyCulturalSeal(s, ctx, sealed.uid, 'giant')).not.toBeNull();
    for (let i = 0; i < 6; i++) {
      const worn = make();
      const bag = make();
      const slot = baseDef(worn.baseId).slot as 'body';
      s.equipment[slot] = worn;
      s.inventory = [bag];
      Object.assign(s.storage.bank, { worldheart_slag: 1 });
      expect(recombineItems(s, ctx, worn.uid, bag.uid)).toBeNull();
      expect([s.equipment[slot], ...s.inventory].filter(Boolean)).toHaveLength(1);
    }
  });
});
