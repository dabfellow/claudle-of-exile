import type { MaterialDef } from './materials';
import type { StatKey } from '../engine/types';

// ---------- 1. MINING: Deep-Seam Fossils & Resonators ----------

export interface DeepSeamFossilDef {
  id: string;
  name: string;
  color: string;
  more: string[];
  mult: number;
  block: string[];
  exclusiveAffixes: string[];
  desc: string;
}

export const DEEP_SEAM_FOSSILS: DeepSeamFossilDef[] = [
  {
    id: 'sealstone_fossil',
    name: 'Sealstone Fossil',
    color: '#8da2b5',
    more: ['flat_armour', 'inc_armour', 'flat_life', 'block_chance'],
    mult: 5,
    block: ['flat_evasion', 'inc_evasion', 'flat_es', 'inc_es'],
    exclusiveAffixes: ['ds_sealstone_armour', 'ds_sealstone_fortress'],
    desc: 'More Armour, Block & Life, no Evasion or ES. Unlocks Sealstone Deep-Seam mods.',
  },
  {
    id: 'creep_root_fossil',
    name: 'Creep-Root Fossil',
    color: '#6e4e8a',
    more: ['chaos_res', 'inc_chaos', 'life_leech', 'poison_pct'],
    mult: 5,
    block: ['added_fire', 'added_cold', 'added_light', 'spell_fire', 'spell_cold', 'spell_light'],
    exclusiveAffixes: ['ds_creep_gorged', 'ds_creep_venom'],
    desc: 'More Chaos, Leech & Poison, no Elemental damage. Unlocks Creep-Root Deep-Seam mods.',
  },
  {
    id: 'bell_brass_fossil',
    name: 'Bell-Brass Fossil',
    color: '#d4af37',
    more: ['flat_mana', 'mana_regen', 'cast_speed', 'spell_crit_chance', 'spell_crit_multi'],
    mult: 5,
    block: ['added_phys', 'inc_phys', 'inc_phys_global', 'attack_speed'],
    exclusiveAffixes: ['ds_bell_foundry', 'ds_bell_resonance'],
    desc: 'More Mana & Caster mods, no Physical or Attack Speed. Unlocks Bell-Brass Deep-Seam mods.',
  },
  {
    id: 'rime_vein_fossil',
    name: 'Rime-Vein Fossil',
    color: '#6ec6f5',
    more: ['added_cold', 'spell_cold', 'inc_cold', 'cold_res', 'flat_es', 'inc_es'],
    mult: 5,
    block: ['added_fire', 'spell_fire', 'inc_fire', 'fire_res'],
    exclusiveAffixes: ['ds_old_winter', 'ds_rime_ward'],
    desc: 'More Cold & Energy Shield, no Fire modifiers. Unlocks Rime-Vein Deep-Seam mods.',
  },
];

export const RESONATORS = [
  { id: 'resonator_2', name: '2-Slot Resonator', slots: 2, minMining: 50, color: '#9c8c6c', desc: 'Mining 50: Socket up to 2 Fossils into a single orb craft.' },
  { id: 'resonator_3', name: '3-Slot Resonator', slots: 3, minMining: 70, color: '#c4a86e', desc: 'Mining 70: Socket up to 3 Fossils into a single orb craft.' },
  { id: 'resonator_4', name: '4-Slot Resonator', slots: 4, minMining: 90, color: '#e6c87a', desc: 'Mining 90: Socket up to 4 Fossils into a single orb craft.' },
] as const;

// ---------- 2. WOODCUTTING: Living Heartwood Grafting ----------

export interface HeartwoodImplicitDef {
  id: string;
  slots: string[];
  stat: StatKey;
  range: [number, number];
  text: (v: number) => string;
}

export const HEARTWOOD_SLOTS: string[] = ['wand', 'staff', 'bow', 'shield', 'boots', 'gloves'];

export const HEARTWOOD_IMPLICITS: HeartwoodImplicitDef[] = [
  { id: 'hw_cast_speed', slots: ['wand', 'staff'], stat: 'castSpeedPct', range: [12, 18], text: (v) => `${v}% increased Cast Speed` },
  { id: 'hw_spell_pct', slots: ['wand', 'staff'], stat: 'spellPct', range: [24, 36], text: (v) => `${v}% increased Spell Damage` },
  { id: 'hw_attack_speed', slots: ['bow'], stat: 'attackSpeedPct', range: [14, 22], text: (v) => `${v}% increased Attack Speed` },
  { id: 'hw_crit_multi', slots: ['bow'], stat: 'critMulti', range: [20, 30], text: (v) => `+${v}% to Critical Strike Multiplier` },
  { id: 'hw_block', slots: ['shield'], stat: 'blockChance', range: [4, 6], text: (v) => `+${v}% Chance to Block` },
  { id: 'hw_all_res', slots: ['shield'], stat: 'allRes', range: [12, 18], text: (v) => `+${v}% to all Elemental Resistances` },
  { id: 'hw_move_speed', slots: ['boots', 'gloves'], stat: 'moveSpeedPct', range: [8, 14], text: (v) => `${v}% increased Movement Speed` },
  { id: 'hw_skill_speed', slots: ['boots', 'gloves'], stat: 'skillSpeed', range: [6, 10], text: (v) => `${v}% increased Gathering & Crafting Speed` },
];

// ---------- 3. FORAGING: Creep-Tended Grove (Horti-Crafting) ----------

export type LifeforceAspect = 'vital' | 'cinder' | 'rime' | 'blight';

export const LIFEFORCE_ASPECTS: Record<LifeforceAspect, { id: string; name: string; color: string; groups: string[]; desc: string }> = {
  vital: { id: 'lifeforce_vital', name: 'Vital Lifeforce', color: '#d9534f', groups: ['flat_life', 'life_pct', 'life_regen', 'flat_armour', 'inc_armour', 'flat_evasion', 'inc_evasion', 'flat_es', 'inc_es'], desc: 'Horti-crafting fuel biased toward Life & Defence modifiers.' },
  cinder: { id: 'lifeforce_cinder', name: 'Cinder Lifeforce', color: '#e67e22', groups: ['added_fire', 'spell_fire', 'inc_fire', 'fire_res', 'added_phys', 'inc_phys', 'attack_speed', 'crit_chance', 'crit_multi'], desc: 'Horti-crafting fuel biased toward Fire & Attack modifiers.' },
  rime: { id: 'lifeforce_rime', name: 'Rime Lifeforce', color: '#5bc0de', groups: ['added_cold', 'spell_cold', 'inc_cold', 'cold_res', 'cast_speed', 'spell_crit_chance', 'spell_crit_multi', 'flat_mana', 'mana_regen'], desc: 'Horti-crafting fuel biased toward Cold & Caster modifiers.' },
  blight: { id: 'lifeforce_blight', name: 'Blight Lifeforce', color: '#9b59b6', groups: ['chaos_res', 'inc_chaos', 'poison_pct', 'bleed_pct', 'ignite_pct', 'ailment_duration', 'life_leech'], desc: 'Horti-crafting fuel biased toward Chaos & Ailment modifiers.' },
};

export type HortiTag = 'life' | 'fire' | 'cold' | 'light' | 'phys' | 'chaos' | 'speed' | 'crit';

export const HORTI_TAG_GROUPS: Record<HortiTag, { label: string; groups: string[] }> = {
  life: { label: 'Life', groups: ['flat_life', 'life_pct', 'life_regen'] },
  fire: { label: 'Fire', groups: ['added_fire', 'spell_fire', 'inc_fire', 'fire_res', 'ignite_pct'] },
  cold: { label: 'Cold', groups: ['added_cold', 'spell_cold', 'inc_cold', 'cold_res'] },
  light: { label: 'Lightning', groups: ['added_light', 'spell_light', 'inc_light', 'light_res'] },
  phys: { label: 'Physical', groups: ['added_phys', 'inc_phys', 'inc_phys_global', 'bleed_pct', 'phys_leech'] },
  chaos: { label: 'Chaos', groups: ['chaos_res', 'inc_chaos', 'poison_pct'] },
  speed: { label: 'Speed', groups: ['attack_speed', 'cast_speed', 'move_speed'] },
  crit: { label: 'Critical', groups: ['crit_chance', 'crit_multi', 'spell_crit_chance', 'spell_crit_multi'] },
};

// ---------- 4. THIEVING: Kroten Ciphering & Contraband Blueprints ----------

export const CONTRABAND_ENCHANTS = {
  weapon_phys_amp: {
    id: 'weapon_phys_amp',
    label: 'Kroten Tempered Edge',
    slots: ['sword', 'axe', 'mace', 'dagger', 'sceptre', 'bow'] as string[],
    desc: '+15% magnitude to explicit Physical modifiers; 8% reduced Attack Speed',
  },
  body_def_amp: {
    id: 'body_def_amp',
    label: 'Kroten Bonded Lining',
    slots: ['body'] as string[],
    desc: '+12% magnitude to explicit Defence modifiers; +15% Attribute Requirements (visual)',
  },
} as const;

export type ContrabandEnchantId = keyof typeof CONTRABAND_ENCHANTS;

// ---------- 5. ARCHAEOLOGY: Tri-Seal Awakening ----------

export type InfluenceId = 'giant' | 'surveyor' | 'rimebound';

export const CULTURAL_INFLUENCES: Record<InfluenceId, { id: InfluenceId; name: string; sealId: string; sealName: string; color: string; desc: string }> = {
  giant: {
    id: 'giant',
    name: 'Giant',
    sealId: 'seal_giant',
    sealName: 'Giant Seal-Stone',
    color: '#d96b43',
    desc: 'Stamps Giant Influence onto a Rare item, opening a 10-mod Life, Rage & Armour pool.',
  },
  surveyor: {
    id: 'surveyor',
    name: 'Surveyor',
    sealId: 'seal_surveyor',
    sealName: 'Surveyor Seal-Stone',
    color: '#e6c35c',
    desc: 'Stamps Surveyor Influence onto a Rare item, opening a 10-mod Mana, Speed & Utility pool.',
  },
  rimebound: {
    id: 'rimebound',
    name: 'Rimebound',
    sealId: 'seal_rimebound',
    sealName: 'Rimebound Seal-Stone',
    color: '#6ec6f5',
    desc: 'Stamps Rimebound Influence onto a Rare item, opening a 10-mod Cold, ES & Ailment pool.',
  },
};

// ---------- 6. SMELTING: Containment Metallurgy ----------

export const METALLURGICAL_TEMPERS = {
  temper_weapon_phys: {
    id: 'temper_weapon_phys',
    label: 'Containment Edge (+6% Base Phys)',
    kind: 'weapon' as const,
    stat: 'localPhysPct' as StatKey,
    value: 6,
    text: '+6% Base Physical Damage (Metallurgical Temper)',
  },
  temper_weapon_crit: {
    id: 'temper_weapon_crit',
    label: 'Focused Crucible (+15% Crit Chance)',
    kind: 'weapon' as const,
    stat: 'critChancePct' as StatKey,
    value: 15,
    text: '+15% increased Critical Strike Chance (Metallurgical Temper)',
  },
  temper_armour_def: {
    id: 'temper_armour_def',
    label: 'Seal-Steel Plating (+16% Base Defences)',
    kind: 'armour' as const,
    stat: 'localArmourPct' as StatKey,
    value: 16,
    text: '+16% Base Armour, Evasion & Energy Shield (Metallurgical Temper)',
  },
  temper_armour_res: {
    id: 'temper_armour_res',
    label: 'Containment Lining (+8% All Res)',
    kind: 'armour' as const,
    stat: 'allRes' as StatKey,
    value: 8,
    text: '+8% to all Elemental Resistances (Metallurgical Temper)',
  },
} as const;

export type MetallurgicalTemperId = keyof typeof METALLURGICAL_TEMPERS;

// ---------- 8. WOODCRAFTING: Experimented Frames ----------

export interface ExperimentedFrameDef {
  id: string;
  name: string;
  minWoodcrafting: number;
  slots: string[];
  stats: Partial<Record<StatKey, number>>;
  text: string;
}

export const EXPERIMENTED_FRAMES: ExperimentedFrameDef[] = [
  { id: 'reflex_bow', name: 'Reflex Bow Frame', minWoodcrafting: 70, slots: ['bow'], stats: { attackSpeedPct: 15, localPhysPct: -10 }, text: '+15% Attack Speed, 10% reduced Local Physical Damage' },
  { id: 'choir_wand', name: 'Choir-Tuned Frame', minWoodcrafting: 70, slots: ['wand', 'staff'], stats: { castSpeedPct: 18, manaCostReduction: -15 }, text: '+18% Cast Speed, +15% Mana Cost of Skills' },
  { id: 'harrowgate_silk', name: 'Harrowgate Silk Frame', minWoodcrafting: 70, slots: ['body', 'helmet'], stats: { localEsPct: 15, esRechargePct: 15 }, text: '+15% Local Energy Shield, +15% faster ES Recharge' },
  { id: 'sovereign_bow', name: 'Sovereign Bow Frame', minWoodcrafting: 90, slots: ['bow'], stats: { attackSpeedPct: 12, critMulti: 25 }, text: '+12% Attack Speed, +25% Critical Strike Multiplier' },
  { id: 'sovereign_silk', name: 'Sovereign Silk Frame', minWoodcrafting: 90, slots: ['body', 'helmet'], stats: { localEsPct: 20, spellBlock: 10 }, text: '+20% Local Energy Shield, +10% Spell Block' },
];

// ---------- 9. ALCHEMY: Jewellery Catalysts & Enkindling Brews ----------

export type CatalystKind = 'vitality' | 'elemental' | 'ailment' | 'prismatic';

export const CATALYST_DEFS: Record<CatalystKind, { id: string; name: string; color: string; minAlchemy: number; stats: StatKey[]; desc: string }> = {
  vitality: {
    id: 'catalyst_vitality',
    name: 'Vitality Catalyst',
    color: '#d9534f',
    minAlchemy: 50,
    stats: ['life', 'mana', 'lifeRegen', 'lifeRegenPct', 'manaRegenPct'],
    desc: 'Adds +5% Quality (max 20%) to Jewellery, scaling Life & Mana modifiers.',
  },
  elemental: {
    id: 'catalyst_elemental',
    name: 'Elemental Catalyst',
    color: '#f0ad4e',
    minAlchemy: 50,
    stats: ['firePct', 'coldPct', 'lightPct', 'elemPct', 'fireRes', 'coldRes', 'lightRes', 'allRes'],
    desc: 'Adds +5% Quality (max 20%) to Jewellery, scaling Elemental Damage & Resistance modifiers.',
  },
  ailment: {
    id: 'catalyst_ailment',
    name: 'Ailment Catalyst',
    color: '#9b59b6',
    minAlchemy: 50,
    stats: ['bleedPct', 'poisonPct', 'ignitePct', 'ailmentPct', 'ailmentDuration', 'bleedDuration', 'poisonDuration', 'igniteDuration'],
    desc: 'Adds +5% Quality (max 20%) to Jewellery, scaling Bleed, Poison & Ignite modifiers.',
  },
  prismatic: {
    id: 'catalyst_prismatic',
    name: 'Prismatic Catalyst',
    color: '#4fc1a6',
    minAlchemy: 90,
    stats: ['attackSpeedPct', 'castSpeedPct', 'critChancePct', 'critMulti', 'spellCritPct', 'spellCritMulti'],
    desc: 'Alchemy 90: Adds +5% Quality (max 20%) to Jewellery, scaling Speed & Critical modifiers.',
  },
};

export const ENKINDLING_OPTIONS = {
  effect: { id: 'effect' as const, label: 'Concentrated (+55% Effect, -35% Gain)', effectBonus: 55, gainPenalty: 35, durationBonus: 0, chargesPenalty: 0 },
  duration: { id: 'duration' as const, label: 'Extended (+35% Duration, +25% Cost)', effectBonus: 0, gainPenalty: 0, durationBonus: 35, chargesPenalty: 25 },
};

// ---------- 10. GEMCUTTING: Alternate Faceting & Prism Tempering ----------

export type GemAltQuality = 'divergent' | 'phantasmal';

export const GEM_ALT_QUALITY_BONUSES: Record<GemAltQuality, { label: string; desc: string }> = {
  divergent: { label: 'Divergent', desc: '+0.5% Mana Cost Reduction & +0.6% Ailment Duration per 1% Quality (max +10% / +12% at 20%Q)' },
  phantasmal: { label: 'Phantasmal', desc: '+0.3% Attack/Cast Speed & +0.6% Crit Multi per 1% Quality (max +6% / +12% at 20%Q)' },
};

// ---------- 11. CARTOGRAPHY: Creep-Mist Layering ----------

export type MistOrbId = 'mist_fossilized' | 'mist_blighted' | 'mist_runic' | 'mist_contraband' | 'mist_gilded';

export const MIST_ORBS: Record<MistOrbId, { id: MistOrbId; name: string; color: string; rewardLabel: string; desc: string }> = {
  mist_fossilized: { id: 'mist_fossilized', name: 'Fossilized Mist Orb', color: '#c4a86e', rewardLabel: 'Fossils', desc: 'Adds +15% Pack Size, +12% Monster Life/Damage, and a guaranteed Fossil chest from the Map Boss.' },
  mist_blighted: { id: 'mist_blighted', name: 'Blighted Mist Orb', color: '#9b59b6', rewardLabel: 'Essences & Lifeforce', desc: 'Adds +15% Pack Size, +12% Monster Life/Damage, and a guaranteed Essence/Lifeforce chest from the Map Boss.' },
  mist_runic: { id: 'mist_runic', name: 'Runic Mist Orb', color: '#6ec6f5', rewardLabel: 'Gems & Dust', desc: 'Adds +15% Pack Size, +12% Monster Life/Damage, and a guaranteed Gem & Dust chest from the Map Boss.' },
  mist_contraband: { id: 'mist_contraband', name: 'Contraband Mist Orb', color: '#b5473c', rewardLabel: 'Heist Contraband', desc: 'Adds +15% Pack Size, +12% Monster Life/Damage, and a guaranteed Contraband chest from the Map Boss.' },
  mist_gilded: { id: 'mist_gilded', name: 'Gilded Mist Orb', color: '#f0c14b', rewardLabel: 'Currency Orbs', desc: 'Adds +15% Pack Size, +12% Monster Life/Damage, and a guaranteed Currency chest from the Map Boss.' },
};

// ---------- 12. ASTROLOGY: Astral Anointments & Celestial Blessings ----------

export const ASTRAL_OILS = [
  { id: 'oil_dusk', name: 'Dusk Oil', tier: 1, color: '#6e6a7c', desc: 'Astrology 50: Tier 1 Astral Oil used for Amulet Anointing.' },
  { id: 'oil_pale', name: 'Pale Oil', tier: 2, color: '#a8b8c8', desc: 'Astrology 58: Tier 2 Astral Oil used for Amulet Anointing.' },
  { id: 'oil_amber', name: 'Amber Oil', tier: 3, color: '#e6a23c', desc: 'Astrology 66: Tier 3 Astral Oil used for Amulet Anointing.' },
  { id: 'oil_indigo', name: 'Indigo Oil', tier: 4, color: '#5c6bc0', desc: 'Astrology 74: Tier 4 Astral Oil used for Amulet Anointing.' },
  { id: 'oil_zenith', name: 'Zenith Oil', tier: 5, color: '#f5d76e', desc: 'Astrology 82: Tier 5 Astral Oil used for Amulet Anointing.' },
] as const;

export type AstralOilId = (typeof ASTRAL_OILS)[number]['id'];

export interface AnointNotableDef {
  id: string;
  name: string;
  oils: [AstralOilId, AstralOilId, AstralOilId];
  stats: Partial<Record<StatKey, number>>;
  text: string;
}

export const ANOINT_NOTABLES: AnointNotableDef[] = [
  { id: 'anoint_iron_heart', name: 'Iron Heart', oils: ['oil_dusk', 'oil_dusk', 'oil_dusk'], stats: { life: 45, armourPct: 25 }, text: '+45 to maximum Life, 25% increased Armour' },
  { id: 'anoint_fleetfoot', name: 'Fleetfoot', oils: ['oil_dusk', 'oil_dusk', 'oil_pale'], stats: { moveSpeedPct: 10, evasionPct: 20 }, text: '10% increased Movement Speed, 20% increased Evasion' },
  { id: 'anoint_arcane_well', name: 'Arcane Well', oils: ['oil_dusk', 'oil_pale', 'oil_pale'], stats: { mana: 45, manaRegenPct: 25 }, text: '+45 to maximum Mana, 25% increased Mana Regeneration Rate' },
  { id: 'anoint_tempered_skin', name: 'Tempered Skin', oils: ['oil_pale', 'oil_pale', 'oil_pale'], stats: { allRes: 14 }, text: '+14% to all Elemental Resistances' },
  { id: 'anoint_swift_hands', name: 'Swift Hands', oils: ['oil_dusk', 'oil_pale', 'oil_amber'], stats: { attackSpeedPct: 10, castSpeedPct: 10 }, text: '10% increased Attack and Cast Speed' },
  { id: 'anoint_keen_edge', name: 'Keen Edge', oils: ['oil_pale', 'oil_amber', 'oil_amber'], stats: { critChancePct: 30, critMulti: 20 }, text: '30% increased Critical Strike Chance, +20% Critical Strike Multiplier' },
  { id: 'anoint_vital_bloom', name: 'Vital Bloom', oils: ['oil_dusk', 'oil_amber', 'oil_amber'], stats: { lifePct: 10, lifeRegenPct: 1.5 }, text: '10% increased maximum Life, Regenerate 1.5% Life per second' },
  { id: 'anoint_bastion_oath', name: 'Bastion Oath', oils: ['oil_amber', 'oil_amber', 'oil_amber'], stats: { blockChance: 6, spellBlock: 6 }, text: '+6% Chance to Block Hits and Spells' },
  { id: 'anoint_cinder_heart', name: 'Cinder Heart', oils: ['oil_dusk', 'oil_amber', 'oil_indigo'], stats: { firePct: 30, ignitePct: 25 }, text: '30% increased Fire Damage, 25% increased Ignite Damage' },
  { id: 'anoint_rime_heart', name: 'Rime Heart', oils: ['oil_pale', 'oil_amber', 'oil_indigo'], stats: { coldPct: 30, chillChance: 15 }, text: '30% increased Cold Damage, 15% chance to Chill' },
  { id: 'anoint_storm_heart', name: 'Storm Heart', oils: ['oil_amber', 'oil_amber', 'oil_indigo'], stats: { lightPct: 30, shockChance: 15 }, text: '30% increased Lightning Damage, 15% chance to Shock' },
  { id: 'anoint_blight_vein', name: 'Blight Vein', oils: ['oil_dusk', 'oil_indigo', 'oil_indigo'], stats: { chaosPct: 30, poisonPct: 25 }, text: '30% increased Chaos Damage, 25% increased Poison Damage' },
  { id: 'anoint_crimson_cut', name: 'Crimson Cut', oils: ['oil_pale', 'oil_indigo', 'oil_indigo'], stats: { physPct: 30, bleedPct: 25 }, text: '30% increased Physical Damage, 25% increased Bleed Damage' },
  { id: 'anoint_astral_artisan', name: 'Astral Artisan', oils: ['oil_amber', 'oil_indigo', 'oil_indigo'], stats: { skillSpeed: 15, skillXp: 10 }, text: '15% increased Gathering & Crafting Speed, 10% increased Skilling XP' },
  { id: 'anoint_zenith_vitality', name: 'Zenith of Vitality', oils: ['oil_indigo', 'oil_indigo', 'oil_indigo'], stats: { lifePct: 14, allRes: 10 }, text: '14% increased maximum Life, +10% to all Elemental Resistances' },
  { id: 'anoint_zenith_fury', name: 'Zenith of Fury', oils: ['oil_amber', 'oil_indigo', 'oil_zenith'], stats: { critMulti: 35, attackSpeedPct: 12 }, text: '+35% Critical Strike Multiplier, 12% increased Attack Speed' },
  { id: 'anoint_zenith_arcane', name: 'Zenith of the Arcane', oils: ['oil_indigo', 'oil_indigo', 'oil_zenith'], stats: { spellCritMulti: 35, castSpeedPct: 12 }, text: '+35% Spell Critical Strike Multiplier, 12% increased Cast Speed' },
  { id: 'anoint_sovereign_ward', name: 'Sovereign Ward', oils: ['oil_indigo', 'oil_zenith', 'oil_zenith'], stats: { energyShieldPct: 25, esRechargePct: 30 }, text: '25% increased Energy Shield, 30% faster ES Recharge' },
  { id: 'anoint_star_shepherd', name: 'Star Shepherd', oils: ['oil_pale', 'oil_indigo', 'oil_zenith'], stats: { minionPct: 35, minionSpeedPct: 15 }, text: '35% increased Minion Damage, 15% increased Minion Speed' },
  { id: 'anoint_apex_constellation', name: 'Apex Constellation', oils: ['oil_zenith', 'oil_zenith', 'oil_zenith'], stats: { lifePct: 12, physPct: 25, elemPct: 25, skillSpeed: 10 }, text: '12% increased Life, 25% increased Phys & Elemental Damage, 10% Skill Speed' },
];

export const CELESTIAL_BLESSINGS = {
  celestial_ailment: { id: 'celestial_ailment', stat: 'ailmentDuration' as StatKey, range: [12, 15] as [number, number], text: (v: number) => `${v}% increased Ailment Duration (Celestial Blessing)` },
  celestial_mana: { id: 'celestial_mana', stat: 'manaRegenPct' as StatKey, range: [18, 22] as [number, number], text: (v: number) => `${v}% increased Mana Regeneration Rate (Celestial Blessing)` },
};

// ---------- ALL SKILLING CRAFT MATERIALS ----------

export const SKILLING_CRAFT_MATERIALS: MaterialDef[] = [
  // Mining
  ...RESONATORS.map((r): MaterialDef => ({ id: r.id, name: r.name, kind: 'fossil', color: r.color, value: 40, desc: r.desc })),
  ...DEEP_SEAM_FOSSILS.map((f): MaterialDef => ({ id: f.id, name: f.name, kind: 'fossil', color: f.color, value: 80, desc: f.desc })),
  { id: 'primal_core_shard', name: 'Primal Core Shard', kind: 'fossil', color: '#f0b840', value: 150, desc: 'Mining 90: Spend with a Deep-Seam Fossil to guarantee one of its Deep-Seam Exclusive modifiers.' },
  // Woodcutting
  { id: 'living_heartwood', name: 'Living Heartwood', kind: 'component', color: '#58b368', value: 120, desc: 'Woodcutting 72+: Grafts a Heartwood Implicit onto Wands, Staves, Bows, Shields, Boots or Gloves (3 crystallize an explicit mod at Lv 90).' },
  // Foraging
  ...Object.values(LIFEFORCE_ASPECTS).map((a): MaterialDef => ({ id: a.id, name: a.name, kind: 'herb', color: a.color, value: 15, desc: a.desc })),
  { id: 'sacred_blossom', name: 'Sacred Blossom', kind: 'herb', color: '#ffd1dc', value: 250, desc: 'Foraging 92+: Rare Greenhouse drop used for Targeted Horti-Craft Augments.' },
  // Thieving
  { id: 'kroten_cipher', name: 'Kroten Cipher', kind: 'contraband', color: '#9c7ae6', value: 110, desc: 'Thieving 50+: Adds an Unrevealed Cipher to a Rare item; unveil 1 of 3 exclusive Veiled Hybrid modifiers.' },
  { id: 'contraband_blueprint', name: 'Contraband Blueprint', kind: 'contraband', color: '#c9564b', value: 160, desc: 'Thieving 70+: Applies a permanent Contraband Enchantment to a Weapon or Body Armour.' },
  // Archaeology
  ...Object.values(CULTURAL_INFLUENCES).map((inf): MaterialDef => ({ id: inf.sealId, name: inf.sealName, kind: 'artifact', color: inf.color, value: 130, desc: inf.desc })),
  { id: 'tri_seal_awakener', name: 'Tri-Seal Awakener', kind: 'artifact', color: '#f2d14c', value: 350, desc: 'Archaeology 90+: Fuses two influenced Rare items of the same slot, preserving 1 Cultural modifier from each.' },
  // Smelting
  { id: 'purified_flux', name: 'Purified Flux', kind: 'component', color: '#7fc8f8', value: 50, desc: 'Smelting 50+: Upgrades Base Defence or Physical Damage percentile on gear (+5% per use, up to +15%).' },
  { id: 'seal_steel_ingot', name: 'Seal-Steel Ingot', kind: 'component', color: '#a8b8c8', value: 200, desc: 'Smelting 90+: Casts a permanent Metallurgical Temper onto a Weapon, Armour, or Shield.' },
  // Smithing
  { id: 'forge_spark', name: 'Forge-Spark', kind: 'component', color: '#ff8a3d', value: 45, desc: 'Smithing 50+: Used for Masterwork Honing (+10% Honed mod magnitude) and Armour/Shield Recombination.' },
  { id: 'worldheart_slag', name: 'Worldheart Slag', kind: 'component', color: '#ff4f4f', value: 220, desc: 'Smithing 90+: Fuels Worldheart Recombination for Weapons and Jewellery.' },
  // Woodcrafting
  { id: 'resonant_shaving', name: 'Resonant Shaving', kind: 'component', color: '#d4a36a', value: 55, desc: 'Woodcrafting 50+: Shapes Experimented & Sovereign Frames onto Bows, Wands, Staves, Helmets, or Body Armour.' },
  // Alchemy
  ...Object.values(CATALYST_DEFS).map((c): MaterialDef => ({ id: c.id, name: c.name, kind: 'component', color: c.color, value: 45, desc: c.desc })),
  { id: 'enkindling_brew', name: 'Enkindling Brew', kind: 'component', color: '#e67e22', value: 90, desc: 'Alchemy 72+: Enchants a non-unique Flask for massive effect or duration (removes Instilling).' },
  // Gemcutting
  { id: 'facet_dust', name: 'Facet Dust', kind: 'gem', color: '#e080c0', value: 40, desc: 'Gemcutting 50+: Re-facets a Skill or Support Gem into Divergent or Phantasmal Alternate Quality.' },
  { id: 'containment_prism', name: 'Containment Prism', kind: 'gem', color: '#70f0d8', value: 300, desc: 'Gemcutting 90+: Irreversibly double-corrupts a Gem for +1 Level, +Quality, or Alternate Facet.' },
  // Cartography
  { id: 'boundary_ink', name: 'Boundary-Ink', kind: 'chart', color: '#4a5568', value: 50, desc: 'Cartography 50+: Ink used to craft Creep-Mist Orbs and Awakened Sextants.' },
  ...Object.values(MIST_ORBS).map((m): MaterialDef => ({ id: m.id, name: m.name, kind: 'chart', color: m.color, value: 120, desc: m.desc })),
  { id: 'awakened_sextant', name: 'Awakened Sextant', kind: 'chart', color: '#ffd700', value: 240, desc: 'Cartography 90+: Grants +6 Map charges with high-value biome & reward modifiers.' },
  // Astrology
  ...ASTRAL_OILS.map((o): MaterialDef => ({ id: o.id, name: o.name, kind: 'component', color: o.color, value: o.tier * 30, desc: o.desc })),
  // Fishing (Saltmere Hook)
  { id: 'boundary_salt', name: 'Boundary-Salt', kind: 'fish', color: '#d0f0ff', value: 500, desc: 'Saltmere: Permanently Salt-Cures a Ring or Amulet (+20% All Res, +10% more Life & Damage, ground immunity).' },
  { id: 'abyssal_scale_oil', name: 'Abyssal Scale-Oil', kind: 'fish', color: '#4fc1e8', value: 450, desc: 'Saltmere: Applies any standard currency orb directly to one chosen modifier on a Rare item.' },
];

const BY_ID = Object.fromEntries(SKILLING_CRAFT_MATERIALS.map((m) => [m.id, m]));
export function isSkillingCraftMat(id: string): boolean {
  return id in BY_ID;
}
