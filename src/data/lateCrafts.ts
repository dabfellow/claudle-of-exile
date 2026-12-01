import type { SkillAction } from './skills';
import type { SkillId } from '../engine/types';

const make = (skill: SkillId, out: string, name: string, level: number, intervalMs: number, xp: number, inputs: Record<string, number>, color: string, qty = 1): SkillAction => ({
  id: `late_${out}`, skill, name, level, intervalMs, xp, inputs, outputs: { [out]: qty }, color,
});

/**
 * Level 50–99 recipes for the materials Inventory's Skilling crafts spend (data/skillingCraft.ts).
 * They have their own list on each skill page, and the `late_` id keeps them out of the benches' own recipe lists.
 */
export const LATE_CRAFTS: SkillAction[] = [
  make('smelting', 'purified_flux', 'Purified Flux', 50, 6000, 85, { iron_bar: 2, arcane_dust: 10 }, '#7fc8f8'),
  make('smelting', 'seal_steel_ingot', 'Seal-Steel Ingot', 90, 14000, 280, { world_bar: 2, purified_flux: 2, stone_alloy: 1 }, '#a8b8c8'),
  make('smithing', 'forge_spark', 'Forge-Spark', 50, 6500, 120, { tempered_alloy: 1, arcane_dust: 12 }, '#ff8a3d'),
  make('smithing', 'worldheart_slag', 'Worldheart Slag', 90, 15000, 340, { stone_alloy: 1, forge_spark: 2, void_bar: 2 }, '#ff4f4f'),
  make('woodcrafting', 'resonant_shaving', 'Resonant Shaving', 50, 6500, 120, { yew_plank: 3, arcane_dust: 10 }, '#d4a36a'),
  make('alchemy', 'catalyst_vitality', 'Vitality Catalyst', 50, 6500, 140, { emberroot: 4, sunpetal: 6, arcane_dust: 12 }, '#d9534f'),
  make('alchemy', 'catalyst_elemental', 'Elemental Catalyst', 55, 6500, 155, { frostleaf: 5, emberroot: 4, arcane_dust: 14 }, '#f0ad4e'),
  make('alchemy', 'catalyst_ailment', 'Ailment Catalyst', 60, 7000, 175, { voidbloom: 4, emberroot: 4, arcane_dust: 16 }, '#9b59b6'),
  make('alchemy', 'enkindling_brew', 'Enkindling Brew', 72, 9000, 220, { voidbloom: 6, rough_gem: 2, arcane_dust: 20 }, '#e67e22'),
  make('alchemy', 'catalyst_prismatic', 'Prismatic Catalyst', 90, 12000, 320, { star_bloom: 1, voidbloom: 8, rough_gem: 3, arcane_dust: 30 }, '#4fc1a6'),
  make('gemcutting', 'facet_dust', 'Facet Dust', 50, 6000, 120, { rough_gem: 2, arcane_dust: 15 }, '#e080c0', 2),
  make('gemcutting', 'containment_prism', 'Containment Prism', 90, 25000, 420, { exceptional_crystal: 1, facet_dust: 10, rough_gem: 4 }, '#70f0d8'),
  make('cartography', 'boundary_ink', 'Boundary-Ink', 50, 6500, 140, { arcane_dust: 15, voidbloom: 2 }, '#4a5568'),
  make('cartography', 'mist_fossilized', 'Fossilized Mist Orb', 70, 9000, 210, { boundary_ink: 2, arcane_dust: 20, dense_fossil: 1 }, '#c4a86e'),
  make('cartography', 'mist_blighted', 'Blighted Mist Orb', 70, 9000, 210, { boundary_ink: 2, arcane_dust: 20, voidbloom: 4 }, '#9b59b6'),
  make('cartography', 'mist_runic', 'Runic Mist Orb', 70, 9000, 210, { boundary_ink: 2, arcane_dust: 20, rough_gem: 2 }, '#6ec6f5'),
  make('cartography', 'mist_contraband', 'Contraband Mist Orb', 70, 9000, 210, { boundary_ink: 2, arcane_dust: 20, kroten_cipher: 1 }, '#b5473c'),
  make('cartography', 'mist_gilded', 'Gilded Mist Orb', 70, 9000, 210, { boundary_ink: 2, arcane_dust: 20, alchemy: 1 }, '#f0c14b'),
  make('cartography', 'awakened_sextant', 'Awakened Sextant', 90, 14000, 340, { boundary_ink: 4, fine_vellum: 4, arcane_dust: 40 }, '#ffd700'),
  make('astrology', 'oil_dusk', 'Dusk Oil', 50, 6000, 110, { stardust: 8 }, '#6e6a7c'),
  make('astrology', 'oil_pale', 'Pale Oil', 58, 7000, 140, { stardust: 12, oil_dusk: 1 }, '#a8b8c8'),
  make('astrology', 'oil_amber', 'Amber Oil', 66, 8000, 180, { stardust: 16, oil_pale: 1 }, '#e6a23c'),
  make('astrology', 'oil_indigo', 'Indigo Oil', 74, 9000, 220, { stardust: 22, oil_amber: 1 }, '#5c6bc0'),
  make('astrology', 'oil_zenith', 'Zenith Oil', 82, 11000, 280, { stardust: 30, oil_indigo: 1 }, '#f5d76e'),
];

export const isLateCraft = (a: { id: string }): boolean => a.id.startsWith('late_');

/** Where the gathered materials come from, for the skills that have no recipes of their own here. */
export const LATE_CRAFT_SOURCES: Partial<Record<SkillId, string>> = {
  mining: 'Fossil beds below layer 135 hold Resonators. From layer 225 they also hold Deep-Seam Fossils, and from layer 270 fossil and crystal layers hold Primal Core Shards.',
  woodcutting: 'The hearts of Ancient giants hold Containment Sap. Spirit and Worldwood hearts also hold Living Heartwood.',
  harvesting: 'Patches from level 40 give Lifeforce. Moon and Star Blooms give more. Star Blooms, wild or grown in the Greenhouse, can hold a Sacred Blossom.',
  thieving: 'Marks from level 52 carry Kroten Ciphers, and marks from level 68 carry Contraband Blueprints. Clean heists for level 50 and 70 loot can also hold them.',
  archaeology: 'Digs from level 55 turn up their people’s Seal-Stones. The Sealed Reliquary can hold a Tri-Seal Awakener.',
};

/** Extra loot on the higher marks. */
export function lateMarkLoot(level: number): { id: string; chance: number; qty: number }[] {
  return [
    ...(level >= 52 ? [{ id: 'kroten_cipher', chance: level >= 68 ? 0.025 : 0.015, qty: 1 }] : []),
    ...(level >= 68 ? [{ id: 'contraband_blueprint', chance: 0.01, qty: 1 }] : []),
  ];
}
