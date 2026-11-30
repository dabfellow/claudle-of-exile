import type { ItemSlotType, StatKey, Tag } from '../engine/types';
import { describeStat } from './statText';

export interface Implicit {
  stat: StatKey;
  value: number;
  text: string;
}

export interface BaseDef {
  id: string;
  name: string;
  slot: ItemSlotType;
  /** combat level needed to equip, and the item level needed for it to drop */
  reqLevel: number;
  tags: Tag[];
  phys?: [number, number];
  /** weapons: % attack speed the weapon adds to every attack (light blades are quicker than axes) */
  speed?: number;
  crit?: number;
  armour?: number;
  evasion?: number;
  energyShield?: number;
  implicits?: Implicit[];
  /** weapons: which family it belongs to (sets its attributes and built-in mod) */
  family?: WeaponFamily;
  /** takes the offhand slot too */
  twoHanded?: boolean;
  /** no longer drops or sells (`obtainable`), but items already made on it keep working */
  retired?: boolean;
  /** Available only through a profession project, never random loot/shops/cheap bases. */
  projectOnly?: boolean;
  /**
   * Made only at the Masterworks atelier. Every modifier that rolls on it is its affix's top tier (Tier 1), rares
   * always roll six, and orbs work on it as usual, so a Chaos Orb rerolls it into six new Tier 1 modifiers.
   */
  masterwork?: boolean;
}

export type WeaponFamily = 'mace' | 'axe' | 'sword' | 'dagger' | 'bow' | 'sceptre' | 'wand' | 'staff';

export type Attribute = 'str' | 'dex' | 'int';

/** Bases from this level up carry a bonus built-in mod (docs/GAME.md). */
export const IMPLICIT_LEVEL = 40;

/** A bonus implicit's value at level 40 and at level 60. It keeps climbing at that rate past 60. */
type ImplicitRange = [stat: StatKey, lo: number, hi: number];

function bonusImplicit([stat, lo, hi]: ImplicitRange, lvl: number): Implicit {
  const value = Math.round(lo + ((hi - lo) * ((lvl - IMPLICIT_LEVEL) / 20)));
  return { stat, value, text: describeStat(stat, value) };
}

interface FamilyDef {
  name: string;
  attrs: Attribute[];
  /** the built-in mod, scaled by the base's level */
  implicits: (lvl: number) => Implicit[];
  /** a second built-in mod on bases of level 40+ */
  bonus?: ImplicitRange;
  twoHanded?: boolean;
}

/** Each weapon family asks for the same attributes and carries one built-in mod that defines it. */
export const WEAPON_FAMILIES: Record<WeaponFamily, FamilyDef> = {
  mace: {
    name: 'Mace', attrs: ['str'], bonus: ['physPct', 10, 20],
    implicits: (l) => {
      const v = 10 + Math.floor(l / 4);
      return [{ stat: 'stunChance', value: v, text: `+${v}% chance to Stun on hit` }];
    },
  },
  axe: {
    name: 'Axe', attrs: ['str', 'dex'], bonus: ['bleedPct', 15, 30],
    implicits: (l) => {
      const v = 20 + Math.floor(l / 2);
      return [{ stat: 'bleedOnHit', value: v, text: `Attacks have ${v}% chance to cause Bleeding` }];
    },
  },
  sword: {
    name: 'Sword', attrs: ['str', 'dex'], bonus: ['attackSpeedPct', 4, 8],
    implicits: (l) => {
      const v = 30 + 4 * l;
      return [{ stat: 'accuracy', value: v, text: `+${v} to Accuracy Rating` }];
    },
  },
  dagger: {
    name: 'Dagger', attrs: ['dex', 'int'], bonus: ['critMulti', 10, 20],
    implicits: (l) => {
      const v = 20 + Math.floor(l / 2);
      return [{ stat: 'critChancePct', value: v, text: `${v}% increased Critical Strike Chance` }];
    },
  },
  bow: {
    name: 'Bow', attrs: ['dex'], twoHanded: true, bonus: ['critMulti', 10, 20],
    implicits: (l) => {
      const v = 15 + Math.floor(l / 2);
      return [{ stat: 'projectilePct', value: v, text: `${v}% increased Projectile Damage` }];
    },
  },
  sceptre: {
    name: 'Sceptre', attrs: ['str', 'int'], bonus: ['spellPct', 10, 20],
    implicits: (l) => {
      const v = 15 + Math.floor(l / 2);
      return [{ stat: 'elemPct', value: v, text: `${v}% increased Elemental Damage` }];
    },
  },
  wand: {
    name: 'Wand', attrs: ['int'], bonus: ['castSpeedPct', 5, 10],
    implicits: (l) => {
      const v = 30 + l;
      return [{ stat: 'spellPct', value: v, text: `${v}% increased Spell Damage` }];
    },
  },
  staff: {
    name: 'Staff', attrs: ['int'], twoHanded: true, bonus: ['mana', 30, 60],
    implicits: (l) => {
      const v = 60 + 2 * l;
      const b = 8 + Math.floor(l / 5);
      return [
        { stat: 'spellPct', value: v, text: `${v}% increased Spell Damage` },
        { stat: 'blockChance', value: b, text: `${b}% chance to Block hits` },
      ];
    },
  },
};

/** Which weapon mod pool each family rolls from: hybrid attack/caster families roll from both. */
const WEAPON_ROLES: Record<WeaponFamily, Tag[]> = {
  mace: ['attack_weapon'], axe: ['attack_weapon'], sword: ['attack_weapon'], bow: ['attack_weapon'],
  dagger: ['attack_weapon'], sceptre: ['attack_weapon', 'caster_weapon'],
  wand: ['caster_weapon'], staff: ['caster_weapon'],
};

const W = (id: string, name: string, family: WeaponFamily, reqLevel: number, phys: [number, number], speed: number, crit: number): BaseDef => {
  const fam = WEAPON_FAMILIES[family];
  return {
    id, name, slot: 'weapon', reqLevel, speed, crit, family,
    // Templar balance pass (2026-11-01): sceptres hit 10% harder
    phys: family === 'sceptre' ? [Math.round(phys[0] * 1.1), Math.round(phys[1] * 1.1)] : phys,
    tags: ['weapon', ...WEAPON_ROLES[family], ...fam.attrs.map((a) => `${a}_weapon` as const)],
    implicits: [...fam.implicits(reqLevel), ...(fam.bonus && reqLevel >= IMPLICIT_LEVEL ? [bonusImplicit(fam.bonus, reqLevel)] : [])],
    ...(fam.twoHanded ? { twoHanded: true } : {}),
  };
};

type ArmourType = 'str' | 'dex' | 'int' | 'str_dex' | 'str_int' | 'dex_int';
type ArmourSlot = 'helmet' | 'body' | 'gloves' | 'boots' | 'offhand';

/** The bonus implicit an armour piece of level 40+ carries, by armour type and slot. Hybrids get a
 * little less than pure bases, since they already carry two defences. */
const ARMOUR_BONUS: Record<ArmourType, Record<ArmourSlot, ImplicitRange>> = {
  str: { helmet: ['life', 25, 45], body: ['lifePct', 5, 9], gloves: ['physPct', 8, 16], boots: ['lifeRegen', 3, 7], offhand: ['allRes', 4, 8] },
  dex: { helmet: ['accuracy', 80, 160], body: ['evasionPct', 10, 20], gloves: ['attackSpeedPct', 4, 8], boots: ['dex', 10, 20], offhand: ['critChancePct', 10, 20] },
  int: { helmet: ['mana', 20, 40], body: ['energyShieldPct', 10, 20], gloves: ['castSpeedPct', 4, 8], boots: ['manaRegenPct', 15, 30], offhand: ['spellPct', 8, 16] },
  str_dex: { helmet: ['life', 20, 35], body: ['lifePct', 4, 7], gloves: ['attackSpeedPct', 3, 6], boots: ['accuracy', 60, 120], offhand: ['blockChance', 2, 4] },
  str_int: { helmet: ['mana', 15, 30], body: ['allRes', 6, 10], gloves: ['elemPct', 8, 14], boots: ['lifeRegen', 2, 5], offhand: ['spellPct', 6, 12] },
  dex_int: { helmet: ['critChancePct', 8, 15], body: ['energyShieldPct', 8, 15], gloves: ['critMulti', 8, 15], boots: ['manaRegenPct', 10, 20], offhand: ['castSpeedPct', 3, 6] },
};

const A = (
  id: string,
  name: string,
  slot: ArmourSlot,
  reqLevel: number,
  type: ArmourType,
  value: number,
): BaseDef => {
  const attrs = type.split('_') as Attribute[];
  // hybrids carry `value` of armour/evasion each (roughly 60% of a pure base of the same level), and
  // half of it as energy shield, since pure int bases carry about half the number of the others
  const es = attrs.length > 1 ? Math.round(value / 2) : value;
  return {
    id,
    name,
    slot,
    reqLevel,
    tags: [
      slot === 'offhand' ? 'shield' : slot,
      'armour',
      ...attrs.map((a) => `${a}_armour` as const),
      ...(attrs.length > 1 ? [`${type}_armour` as Tag] : []),
    ],
    ...(attrs.includes('str') ? { armour: value } : {}),
    ...(attrs.includes('dex') ? { evasion: value } : {}),
    ...(attrs.includes('int') ? { energyShield: es } : {}),
    ...(reqLevel >= IMPLICIT_LEVEL ? { implicits: [bonusImplicit(ARMOUR_BONUS[type][slot], reqLevel)] } : {}),
  };
};

const J = (id: string, name: string, slot: 'belt' | 'amulet' | 'ring', reqLevel: number, implicits: Implicit[]): BaseDef => ({
  id, name, slot, reqLevel, tags: slot === 'belt' ? ['belt'] : [slot, 'jewellery'], implicits,
});

/** An offhand that isn't there to stop a blow: about half a shield's defence, and two built-in mods of its own. */
const O = (id: string, name: string, reqLevel: number, type: ArmourType, value: number, implicits: [StatKey, number][]): BaseDef => ({
  ...A(id, name, 'offhand', reqLevel, type, value),
  implicits: implicits.map(([stat, v]) => ({ stat, value: v, text: describeStat(stat, v) })),
});

/** A masterwork base: never drops or sells, and keeps the base's own built-in mods ahead of its signature ones. */
const MW = (b: BaseDef, signature: Implicit[]): BaseDef => ({ ...b, implicits: [...(b.implicits ?? []), ...signature], masterwork: true });
const sig = (stat: StatKey, value: number): Implicit => ({ stat, value, text: describeStat(stat, value) });

export const BASES: BaseDef[] = [
  W('rusted_sword', 'Rusted Sword', 'sword', 1, [4, 10], 20, 5),
  W('bronze_shortsword', 'Bronze Shortsword', 'sword', 4, [5, 13], 20, 5),
  W('iron_blade', 'Iron Sword', 'sword', 8, [7, 16], 20, 5),
  W('steel_longsword', 'Steel Longsword', 'sword', 16, [14, 28], 20, 5),
  W('steel_broadsword', 'Steel Broadsword', 'sword', 24, [17, 36], 15, 5),
  W('bastard_sword', 'Bastard Sword', 'sword', 29, [21, 44], 20, 5),
  W('mithril_sabre', 'Mithril Sabre', 'sword', 34, [26, 52], 30, 6),
  W('gladiator_sword', "Gladiator's Sword", 'sword', 41, [31, 62], 20, 6),
  W('corsair_cutlass', 'Corsair Cutlass', 'sword', 48, [36, 71], 25, 6),
  W('bladedancer_sabre', 'Bladedancer Sabre', 'sword', 54, [40, 80], 30, 6),
  W('dragonfang_sword', 'Dragonfang Sword', 'sword', 60, [44, 89], 20, 7),
  W('warbringer_sword', "Warbringer's Sword", 'sword', 66, [48, 98], 25, 7),
  W('slayer_sabre', "Slayer's Sabre", 'sword', 73, [54, 108], 30, 7),
  W('wyrmlord_sword', 'Wyrmlord Sword', 'sword', 80, [59, 119], 20, 8),

  W('whittled_dagger', 'Whittled Dagger', 'dagger', 1, [3, 9], 35, 7),
  W('skinning_knife', 'Skinning Knife', 'dagger', 7, [5, 16], 30, 7),
  W('glinting_dagger', 'Glinting Dagger', 'dagger', 14, [6, 24], 25, 8),
  W('stiletto', 'Stiletto', 'dagger', 21, [9, 32], 30, 8),
  W('shadow_kris', 'Shadow Kris', 'dagger', 28, [12, 40], 30, 9),
  W('nightshade_dirk', 'Nightshade Dirk', 'dagger', 35, [15, 49], 30, 9),
  W('wraith_blade', 'Wraith Blade', 'dagger', 43, [18, 59], 30, 9),
  W('umbral_dagger', 'Umbral Dagger', 'dagger', 51, [21, 69], 35, 9),
  W('voidfang_dagger', 'Voidfang Dagger', 'dagger', 60, [24, 81], 30, 10),
  W('eclipse_dirk', 'Eclipse Dirk', 'dagger', 68, [27, 92], 30, 10),
  W('abyssal_kris', 'Abyssal Kris', 'dagger', 74, [30, 100], 35, 10),
  W('oblivion_fang', 'Oblivion Fang', 'dagger', 80, [32, 108], 30, 11),

  W('rusty_hatchet', 'Rusty Hatchet', 'axe', 1, [5, 11], 5, 5),
  W('felling_axe', 'Felling Axe', 'axe', 10, [12, 24], 0, 5),
  W('war_axe', 'Bearded War Axe', 'axe', 18, [16, 34], 0, 5),
  W('double_axe', 'Double Axe', 'axe', 25, [23, 45], 5, 5),
  W('reaver_axe', 'Reaver Axe', 'axe', 32, [28, 56], 5, 5),
  W('headsman_axe', "Headsman's Axe", 'axe', 39, [33, 67], 0, 5),
  W('butcher_axe', 'Butcher Axe', 'axe', 46, [39, 78], 5, 5),
  W('ravager_axe', 'Ravager Axe', 'axe', 53, [45, 89], 5, 6),
  W('dragonbone_axe', 'Dragonbone Axe', 'axe', 60, [50, 101], 5, 6),
  W('warbringer_axe', "Warbringer's Axe", 'axe', 67, [56, 113], 5, 6),
  W('slayer_axe', "Slayer's Axe", 'axe', 74, [62, 125], 0, 6),
  W('wyrmlord_greataxe', 'Wyrmlord Greataxe', 'axe', 80, [67, 135], 5, 7),

  W('oak_club', 'Oak Club', 'mace', 1, [5, 12], 0, 5),
  W('iron_cudgel', 'Iron Cudgel', 'mace', 6, [8, 18], 0, 5),
  W('spiked_mace', 'Spiked Mace', 'mace', 12, [12, 26], 0, 5),
  W('studded_mace', 'Studded Mace', 'mace', 16, [15, 31], 0, 5),
  W('flanged_mace', 'Flanged Mace', 'mace', 19, [19, 37], 0, 5),
  W('war_hammer', 'Iron Hammer', 'mace', 26, [24, 48], -5, 5),
  W('morning_star', 'Morning Star', 'mace', 33, [29, 59], 5, 5),
  W('warlord_mace', "Warlord's Mace", 'mace', 40, [35, 70], 0, 5),
  W('dreadsteel_hammer', 'Dreadsteel Hammer', 'mace', 47, [41, 81], -5, 6),
  W('champion_flail', "Champion's Flail", 'mace', 54, [47, 93], 5, 6),
  W('sunforged_hammer', 'Sunforged Hammer', 'mace', 60, [52, 103], 0, 6),
  W('colossus_maul', 'Colossus Maul', 'mace', 67, [58, 115], -5, 6),
  W('titan_flail', 'Titan Flail', 'mace', 74, [64, 127], 5, 6),
  W('godforged_hammer', 'Godforged Hammer', 'mace', 80, [69, 138], 0, 7),

  W('short_bow', 'Short Bow', 'bow', 1, [4, 13], 20, 6),
  W('hunting_bow', 'Hunting Bow', 'bow', 8, [9, 26], 15, 6),
  W('ash_longbow', 'Ash Longbow', 'bow', 16, [13, 39], 10, 6),
  W('composite_bow', 'Composite Bow', 'bow', 23, [18, 52], 10, 6),
  W('yew_recurve', 'Yew Recurve', 'bow', 30, [23, 65], 15, 7),
  W('bonehunter_bow', 'Bonehunter Bow', 'bow', 37, [28, 78], 15, 7),
  W('hawkfeather_bow', 'Hawkfeather Bow', 'bow', 44, [32, 92], 20, 7),
  W('thornwarden_longbow', 'Thornwarden Longbow', 'bow', 52, [38, 108], 10, 7),
  W('manticore_greatbow', 'Manticore Greatbow', 'bow', 60, [44, 124], 15, 8),
  W('gryphon_longbow', 'Gryphon Longbow', 'bow', 68, [50, 140], 10, 8),
  W('stagheart_bow', 'Stagheart Bow', 'bow', 74, [54, 153], 20, 8),
  W('wildlord_greatbow', 'Wildlord Greatbow', 'bow', 80, [59, 166], 15, 9),

  W('bone_sceptre', 'Bone Sceptre', 'sceptre', 6, [5, 12], 10, 6),
  W('iron_sceptre', 'Iron Sceptre', 'sceptre', 15, [10, 21], 10, 6),
  W('crystal_sceptre', 'Crystal Sceptre', 'sceptre', 24, [14, 30], 10, 6),
  W('inquisitor_sceptre', "Inquisitor's Sceptre", 'sceptre', 32, [18, 38], 10, 6),
  W('paladin_sceptre', 'Paladin Sceptre', 'sceptre', 40, [22, 47], 10, 7),
  W('zealot_sceptre', "Zealot's Sceptre", 'sceptre', 47, [25, 54], 10, 7),
  W('hallowed_sceptre', 'Hallowed Sceptre', 'sceptre', 54, [29, 62], 10, 7),
  W('archon_sceptre', 'Archon Sceptre', 'sceptre', 60, [32, 69], 10, 8),
  W('exarch_sceptre', "Exarch's Sceptre", 'sceptre', 66, [35, 76], 10, 8),
  W('sanctum_sceptre', 'Sanctum Sceptre', 'sceptre', 73, [39, 84], 10, 8),
  W('empyrean_sceptre', 'Empyrean Sceptre', 'sceptre', 80, [43, 92], 10, 9),

  W('driftwood_wand', 'Driftwood Wand', 'wand', 1, [1, 4], 15, 6),
  W('bone_wand', 'Bone Wand', 'wand', 7, [3, 7], 15, 6),
  W('coral_wand', 'Coral Wand', 'wand', 14, [4, 10], 15, 7),
  W('quartz_wand', 'Quartz Wand', 'wand', 22, [6, 14], 15, 7),
  W('void_wand', 'Void Wand', 'wand', 30, [8, 18], 15, 7),
  W('stargazer_wand', 'Stargazer Wand', 'wand', 37, [10, 22], 15, 7),
  W('raven_wand', 'Raven Wand', 'wand', 44, [11, 25], 15, 7),
  W('hierophant_wand', "Hierophant's Wand", 'wand', 52, [13, 30], 15, 8),
  W('seraph_wand', 'Seraph Wand', 'wand', 60, [15, 34], 15, 8),
  W('oracle_wand', 'Oracle Wand', 'wand', 68, [17, 39], 15, 8),
  W('astral_wand', 'Astral Wand', 'wand', 74, [18, 42], 15, 8),
  W('celestial_wand', 'Celestial Wand', 'wand', 80, [20, 45], 15, 9),

  W('gnarled_staff', 'Gnarled Staff', 'staff', 4, [6, 14], 0, 6),
  W('oak_quarterstaff', 'Oak Quarterstaff', 'staff', 16, [12, 26], 0, 6),
  W('storm_staff', 'Storm Staff', 'staff', 28, [18, 40], 0, 7),
  W('stargazer_staff', 'Stargazer Staff', 'staff', 38, [24, 52], 0, 7),
  W('raven_staff', 'Raven Staff', 'staff', 48, [29, 65], 0, 7),
  W('seraph_staff', 'Seraph Staff', 'staff', 60, [36, 81], 0, 8),
  W('astral_staff', 'Astral Staff', 'staff', 70, [42, 94], 0, 8),
  W('celestial_staff', 'Celestial Staff', 'staff', 80, [48, 108], 0, 9),

  A('plank_shield', 'Splintered Shield', 'offhand', 1, 'str', 14),
  A('banded_shield', 'Banded Shield', 'offhand', 8, 'str', 42),
  A('kite_shield', 'Iron Shield', 'offhand', 16, 'str', 70),
  A('heater_shield', 'Steel Shield', 'offhand', 24, 'str', 120),
  A('tower_shield', 'Mithril Tower Shield', 'offhand', 32, 'str', 170),
  A('warlord_pavise', "Warlord's Pavise", 'offhand', 40, 'str', 220),
  A('dreadsteel_tower', 'Dreadsteel Tower Shield', 'offhand', 47, 'str', 270),
  A('champion_aegis', "Champion's Aegis", 'offhand', 54, 'str', 320),
  A('sunforged_bulwark', 'Sunforged Bulwark', 'offhand', 60, 'str', 370),
  A('buckler', 'Goathide Buckler', 'offhand', 8, 'dex', 30),
  A('hide_targe', 'Hide Targe', 'offhand', 16, 'dex', 72),
  A('wolfpelt_targe', 'Wolfpelt Targe', 'offhand', 24, 'dex', 120),
  A('spiked_buckler', 'Spiked Buckler', 'offhand', 32, 'dex', 170),
  A('bonehunter_buckler', 'Bonehunter Buckler', 'offhand', 40, 'dex', 220),
  A('hawkfeather_buckler', 'Hawkfeather Buckler', 'offhand', 47, 'dex', 270),
  A('thornwarden_targe', 'Thornwarden Targe', 'offhand', 54, 'dex', 320),
  A('manticore_buckler', 'Manticore Buckler', 'offhand', 60, 'dex', 370),
  A('spirit_shield', 'Driftwood Spirit Shield', 'offhand', 6, 'int', 12),
  A('bone_spirit_shield', 'Bone Spirit Shield', 'offhand', 14, 'int', 23),
  A('runic_ward', 'Runic Ward', 'offhand', 22, 'int', 36),
  A('magus_ward', 'Magus Ward', 'offhand', 32, 'int', 57),
  A('stargazer_ward', 'Stargazer Ward', 'offhand', 40, 'int', 74),
  A('raven_spirit_shield', 'Raven Spirit Shield', 'offhand', 47, 'int', 91),
  A('hierophant_ward', "Hierophant's Ward", 'offhand', 54, 'int', 110),
  A('seraph_ward', 'Seraph Ward', 'offhand', 60, 'int', 125),
  // hybrid tiers to level 60 (docs/GAME.md)
  A('studded_round_shield', 'Studded Round Shield', 'offhand', 12, 'str_dex', 36),
  A('wyrmscale_shield', 'Wyrmscale Shield', 'offhand', 24, 'str_dex', 73),
  A('gladiator_buckler', "Gladiator's Buckler", 'offhand', 36, 'str_dex', 115),
  A('corsair_shield', 'Corsair Shield', 'offhand', 44, 'str_dex', 150),
  A('bladedancer_shield', 'Bladedancer Shield', 'offhand', 52, 'str_dex', 185),
  A('dragonscale_shield', 'Dragonscale Shield', 'offhand', 60, 'str_dex', 220),
  A('chaplain_shield', "Chaplain's Shield", 'offhand', 12, 'str_int', 36),
  A('templar_kite_shield', 'Templar Kite Shield', 'offhand', 24, 'str_int', 73),
  A('paladin_shield', 'Paladin Shield', 'offhand', 36, 'str_int', 115),
  A('zealot_aegis', "Zealot's Aegis", 'offhand', 44, 'str_int', 150),
  A('hallowed_shield', 'Hallowed Shield', 'offhand', 52, 'str_int', 185),
  A('archon_aegis', 'Archon Aegis', 'offhand', 60, 'str_int', 220),
  A('wayfarer_buckler', "Wayfarer's Buckler", 'offhand', 12, 'dex_int', 36),
  A('duskweave_ward', 'Duskweave Ward', 'offhand', 24, 'dex_int', 73),
  A('nightshade_ward', 'Nightshade Ward', 'offhand', 36, 'dex_int', 115),
  A('wraith_shield', 'Wraith Shield', 'offhand', 44, 'dex_int', 150),
  A('umbral_ward', 'Umbral Ward', 'offhand', 52, 'dex_int', 185),
  A('voidwalker_ward', 'Voidwalker Ward', 'offhand', 60, 'dex_int', 220),
  // tiers to level 80 (docs/GAME.md): pure 67, 74, 80; hybrid 64, 72, 80
  A('colossus_bulwark', 'Colossus Bulwark', 'offhand', 67, 'str', 425),
  A('titan_aegis', 'Titan Aegis', 'offhand', 74, 'str', 485),
  A('godforged_tower_shield', 'Godforged Tower Shield', 'offhand', 80, 'str', 535),
  A('gryphon_targe', 'Gryphon Targe', 'offhand', 67, 'dex', 425),
  A('stagheart_buckler', 'Stagheart Buckler', 'offhand', 74, 'dex', 485),
  A('wildlord_targe', 'Wildlord Targe', 'offhand', 80, 'dex', 535),
  A('oracle_ward', 'Oracle Ward', 'offhand', 67, 'int', 145),
  A('astral_spirit_shield', 'Astral Spirit Shield', 'offhand', 74, 'int', 165),
  A('celestial_ward', 'Celestial Ward', 'offhand', 80, 'int', 180),
  A('warbringer_shield', "Warbringer's Shield", 'offhand', 64, 'str_dex', 240),
  A('slayer_buckler', "Slayer's Buckler", 'offhand', 72, 'str_dex', 280),
  A('wyrmlord_shield', 'Wyrmlord Shield', 'offhand', 80, 'str_dex', 320),
  A('exarch_aegis', "Exarch's Aegis", 'offhand', 64, 'str_int', 240),
  A('sanctum_shield', 'Sanctum Shield', 'offhand', 72, 'str_int', 280),
  A('empyrean_aegis', 'Empyrean Aegis', 'offhand', 80, 'str_int', 320),
  A('eclipse_ward', 'Eclipse Ward', 'offhand', 64, 'dex_int', 240),
  A('abyssal_shield', 'Abyssal Shield', 'offhand', 72, 'dex_int', 280),
  A('oblivion_ward', 'Oblivion Ward', 'offhand', 80, 'dex_int', 320),

  // war horns, grave idols and reliquaries (docs/BUILD_SUPPORT_PLAN.md)
  O('cracked_horn', 'Cracked War Horn', 24, 'str', 60, [['warcryEffect', 8], ['exertionRate', 8]]),
  O('raiders_horn', "Raider's War Horn", 44, 'str', 120, [['warcryEffect', 12], ['exertionRate', 12]]),
  O('kings_horn', "King's War Horn", 62, 'str', 190, [['warcryEffect', 16], ['exertionRate', 16]]),
  O('godcaller_horn', 'Godcaller Horn', 78, 'str', 250, [['warcryEffect', 20], ['exertionRate', 20]]),
  O('bone_idol', 'Bone Grave Idol', 24, 'dex_int', 36, [['minionPct', 12], ['curseEffect', 6]]),
  O('barrow_idol', 'Barrow Grave Idol', 44, 'dex_int', 75, [['minionPct', 20], ['curseEffect', 9]]),
  O('wraith_idol', 'Wraith Grave Idol', 62, 'dex_int', 110, [['minionPct', 28], ['curseEffect', 12], ['doomRate', 10]]),
  O('oblivion_idol', 'Oblivion Grave Idol', 78, 'dex_int', 150, [['minionPct', 36], ['curseEffect', 15], ['doomRate', 15]]),
  O('chapel_reliquary', 'Chapel Reliquary', 24, 'str_int', 36, [['totemPct', 12], ['novaPct', 12]]),
  O('martyrs_reliquary', "Martyr's Reliquary", 44, 'str_int', 75, [['totemPct', 20], ['novaPct', 20]]),
  O('saints_reliquary', "Saint's Reliquary", 62, 'str_int', 110, [['totemPct', 28], ['novaPct', 28], ['markPct', 15]]),
  O('empyrean_reliquary', 'Empyrean Reliquary', 78, 'str_int', 150, [['totemPct', 36], ['novaPct', 36], ['markPct', 22]]),

  A('iron_hat', 'Iron Hat', 'helmet', 1, 'str', 10),
  A('leather_cap', 'Leather Cap', 'helmet', 1, 'dex', 10),
  A('soldier_helm', 'Soldier Helmet', 'helmet', 16, 'str', 48),
  A('hunter_hood', 'Hunter Hood', 'helmet', 16, 'dex', 48),
  A('great_helm', 'Mithril Helm', 'helmet', 32, 'str', 115),
  A('shadow_mask', 'Shadow Mask', 'helmet', 32, 'dex', 115),
  // pure tiers to level 60 (docs/GAME.md): str, dex, int at 8, 24, 40, 47, 54, 60
  A('blackened_sallet', 'Blackened Sallet', 'helmet', 8, 'str', 28),
  A('knight_helm', 'Knight Helm', 'helmet', 24, 'str', 83),
  A('warlord_helm', "Warlord's Helm", 'helmet', 40, 'str', 150),
  A('dreadsteel_helm', 'Dreadsteel Helm', 'helmet', 47, 'str', 185),
  A('champion_helm', "Champion's Helm", 'helmet', 54, 'str', 220),
  A('sunforged_helm', 'Sunforged Helm', 'helmet', 60, 'str', 250),
  A('woodsman_hood', "Woodsman's Hood", 'helmet', 8, 'dex', 28),
  A('wolfpelt_hood', 'Wolfpelt Hood', 'helmet', 24, 'dex', 83),
  A('bonehunter_mask', 'Bonehunter Mask', 'helmet', 40, 'dex', 150),
  A('hawkfeather_mask', 'Hawkfeather Mask', 'helmet', 47, 'dex', 185),
  A('thornwarden_mask', 'Thornwarden Mask', 'helmet', 54, 'dex', 220),
  A('manticore_mask', 'Manticore Mask', 'helmet', 60, 'dex', 250),
  A('acolyte_hood', "Acolyte's Hood", 'helmet', 8, 'int', 14),
  A('magus_hat', 'Magus Hat', 'helmet', 24, 'int', 40),
  A('stargazer_hat', 'Stargazer Hat', 'helmet', 40, 'int', 72),
  A('raven_cowl', 'Raven Cowl', 'helmet', 47, 'int', 88),
  A('hierophant_mitre', "Hierophant's Mitre", 'helmet', 54, 'int', 105),
  A('seraph_circlet', 'Seraph Circlet', 'helmet', 60, 'int', 120),
  A('riveted_coif', 'Riveted Coif', 'helmet', 8, 'str_dex', 17),
  A('wyrmscale_helm', 'Wyrmscale Helm', 'helmet', 24, 'str_dex', 49),
  A('linen_hood', 'Linen Hood', 'helmet', 1, 'int', 6),
  A('conjurer_hat', 'Conjurer Hat', 'helmet', 16, 'int', 24),
  A('arcanist_cowl', "Arcanist's Cowl", 'helmet', 32, 'int', 55),
  A('chaplain_helm', "Chaplain's Helm", 'helmet', 8, 'str_int', 17),
  A('templar_crown', 'Templar Crown', 'helmet', 24, 'str_int', 49),
  A('wayfarer_hood', "Wayfarer's Hood", 'helmet', 8, 'dex_int', 17),
  A('duskweave_cowl', 'Duskweave Cowl', 'helmet', 24, 'dex_int', 49),
  // hybrid tiers to level 60 (docs/GAME.md)
  A('ringmail_coif', 'Ringmail Coif', 'helmet', 16, 'str_dex', 32),
  A('lamellar_helm', 'Lamellar Helm', 'helmet', 32, 'str_dex', 69),
  A('gladiator_helm', "Gladiator's Helm", 'helmet', 40, 'str_dex', 90),
  A('corsair_helm', 'Corsair Helm', 'helmet', 47, 'str_dex', 110),
  A('bladedancer_helm', 'Bladedancer Helm', 'helmet', 54, 'str_dex', 130),
  A('dragonscale_helm', 'Dragonscale Helm', 'helmet', 60, 'str_dex', 150),
  A('crusader_helm', 'Crusader Helm', 'helmet', 16, 'str_int', 32),
  A('inquisitor_helm', "Inquisitor's Helm", 'helmet', 32, 'str_int', 69),
  A('paladin_crown', 'Paladin Crown', 'helmet', 40, 'str_int', 90),
  A('zealot_helm', "Zealot's Helm", 'helmet', 47, 'str_int', 110),
  A('hallowed_crown', 'Hallowed Crown', 'helmet', 54, 'str_int', 130),
  A('archon_crown', 'Archon Crown', 'helmet', 60, 'str_int', 150),
  A('shade_hood', 'Shade Hood', 'helmet', 16, 'dex_int', 32),
  A('phantom_mask', 'Phantom Mask', 'helmet', 32, 'dex_int', 69),
  A('nightshade_cowl', 'Nightshade Cowl', 'helmet', 40, 'dex_int', 90),
  A('wraith_hood', 'Wraith Hood', 'helmet', 47, 'dex_int', 110),
  A('umbral_mask', 'Umbral Mask', 'helmet', 54, 'dex_int', 130),
  A('voidwalker_cowl', 'Voidwalker Cowl', 'helmet', 60, 'dex_int', 150),
  // tiers to level 80 (docs/GAME.md): 67, 74, 80
  A('colossus_helm', 'Colossus Helm', 'helmet', 67, 'str', 290),
  A('titan_helm', 'Titan Helm', 'helmet', 74, 'str', 325),
  A('godforged_helm', 'Godforged Helm', 'helmet', 80, 'str', 360),
  A('gryphon_hood', 'Gryphon Hood', 'helmet', 67, 'dex', 290),
  A('stagheart_mask', 'Stagheart Mask', 'helmet', 74, 'dex', 325),
  A('wildlord_crown', 'Wildlord Crown', 'helmet', 80, 'dex', 360),
  A('oracle_hood', 'Oracle Hood', 'helmet', 67, 'int', 140),
  A('astral_hat', 'Astral Hat', 'helmet', 74, 'int', 155),
  A('celestial_cowl', 'Celestial Cowl', 'helmet', 80, 'int', 175),
  A('warbringer_helm', "Warbringer's Helm", 'helmet', 67, 'str_dex', 175),
  A('slayer_helm', "Slayer's Helm", 'helmet', 74, 'str_dex', 195),
  A('wyrmlord_helm', 'Wyrmlord Helm', 'helmet', 80, 'str_dex', 215),
  A('exarch_helm', "Exarch's Helm", 'helmet', 67, 'str_int', 175),
  A('sanctum_crown', 'Sanctum Crown', 'helmet', 74, 'str_int', 195),
  A('empyrean_crown', 'Empyrean Crown', 'helmet', 80, 'str_int', 215),
  A('eclipse_hood', 'Eclipse Hood', 'helmet', 67, 'dex_int', 175),
  A('abyssal_cowl', 'Abyssal Cowl', 'helmet', 74, 'dex_int', 195),
  A('oblivion_mask', 'Oblivion Mask', 'helmet', 80, 'dex_int', 215),

  A('plate_vest', 'Plate Vest', 'body', 1, 'str', 22),
  A('shabby_jerkin', 'Shabby Jerkin', 'body', 1, 'dex', 22),
  A('chainmail', 'Chainmail Hauberk', 'body', 16, 'str', 110),
  A('scale_leather', 'Scale Leather', 'body', 16, 'dex', 110),
  A('mithril_plate', 'Mithril Plate', 'body', 32, 'str', 270),
  A('assassin_garb', "Assassin's Garb", 'body', 32, 'dex', 270),
  A('blackened_cuirass', 'Blackened Cuirass', 'body', 8, 'str', 67),
  A('knight_cuirass', "Knight's Cuirass", 'body', 24, 'str', 195),
  A('warlord_plate', "Warlord's Plate", 'body', 40, 'str', 355),
  A('dreadsteel_plate', 'Dreadsteel Plate', 'body', 47, 'str', 430),
  A('champion_plate', "Champion's Plate", 'body', 54, 'str', 510),
  A('sunforged_plate', 'Sunforged Plate', 'body', 60, 'str', 585),
  A('woodsman_jerkin', "Woodsman's Jerkin", 'body', 8, 'dex', 67),
  A('wolfpelt_coat', 'Wolfpelt Coat', 'body', 24, 'dex', 195),
  A('bonehunter_hide', 'Bonehunter Hide', 'body', 40, 'dex', 355),
  A('hawkfeather_vest', 'Hawkfeather Vest', 'body', 47, 'dex', 430),
  A('thornwarden_garb', 'Thornwarden Garb', 'body', 54, 'dex', 510),
  A('manticore_hide', 'Manticore Hide', 'body', 60, 'dex', 585),
  A('acolyte_robe', "Acolyte's Robe", 'body', 8, 'int', 28),
  A('magus_robe', 'Magus Robe', 'body', 24, 'int', 83),
  A('stargazer_robe', 'Stargazer Robe', 'body', 40, 'int', 150),
  A('raven_vestment', 'Raven Vestment', 'body', 47, 'int', 185),
  A('hierophant_vestment', "Hierophant's Vestment", 'body', 54, 'int', 220),
  A('seraph_raiment', 'Seraph Raiment', 'body', 60, 'int', 250),
  A('studded_brigandine', 'Studded Brigandine', 'body', 8, 'str_dex', 38),
  A('wyrmscale_hauberk', 'Wyrmscale Hauberk', 'body', 24, 'str_dex', 114),
  A('simple_robe', 'Simple Robe', 'body', 1, 'int', 12),
  A('silken_vestment', 'Silken Vestment', 'body', 16, 'int', 50),
  A('arcanist_robe', "Arcanist's Robe", 'body', 32, 'int', 115),
  A('chaplain_tabard', "Chaplain's Tabard", 'body', 8, 'str_int', 38),
  A('templar_plate', 'Templar Plate', 'body', 24, 'str_int', 114),
  A('wayfarer_coat', "Wayfarer's Coat", 'body', 8, 'dex_int', 38),
  A('duskweave_raiment', 'Duskweave Raiment', 'body', 24, 'dex_int', 114),
  A('ringmail_hauberk', 'Ringmail Hauberk', 'body', 16, 'str_dex', 75),
  A('lamellar_armour', 'Lamellar Armour', 'body', 32, 'str_dex', 160),
  A('gladiator_plate', "Gladiator's Plate", 'body', 40, 'str_dex', 210),
  A('corsair_coat', 'Corsair Coat', 'body', 47, 'str_dex', 260),
  A('bladedancer_brigandine', 'Bladedancer Brigandine', 'body', 54, 'str_dex', 305),
  A('dragonscale_hauberk', 'Dragonscale Hauberk', 'body', 60, 'str_dex', 350),
  A('crusader_chainmail', 'Crusader Chainmail', 'body', 16, 'str_int', 75),
  A('inquisitor_mail', "Inquisitor's Mail", 'body', 32, 'str_int', 160),
  A('paladin_plate', 'Paladin Plate', 'body', 40, 'str_int', 210),
  A('zealot_hauberk', "Zealot's Hauberk", 'body', 47, 'str_int', 260),
  A('hallowed_plate', 'Hallowed Plate', 'body', 54, 'str_int', 305),
  A('archon_regalia', 'Archon Regalia', 'body', 60, 'str_int', 350),
  A('shade_garb', 'Shade Garb', 'body', 16, 'dex_int', 75),
  A('phantom_coat', 'Phantom Coat', 'body', 32, 'dex_int', 160),
  A('nightshade_raiment', 'Nightshade Raiment', 'body', 40, 'dex_int', 210),
  A('wraith_wrap', 'Wraith Wrap', 'body', 47, 'dex_int', 260),
  A('umbral_leathers', 'Umbral Leathers', 'body', 54, 'dex_int', 305),
  A('voidwalker_vestment', 'Voidwalker Vestment', 'body', 60, 'dex_int', 350),
  // tiers to level 80 (docs/GAME.md): 67, 74, 80
  A('colossus_plate', 'Colossus Plate', 'body', 67, 'str', 675),
  A('titan_plate', 'Titan Plate', 'body', 74, 'str', 765),
  A('godforged_plate', 'Godforged Plate', 'body', 80, 'str', 845),
  A('gryphon_hide', 'Gryphon Hide', 'body', 67, 'dex', 675),
  A('stagheart_coat', 'Stagheart Coat', 'body', 74, 'dex', 765),
  A('wildlord_garb', 'Wildlord Garb', 'body', 80, 'dex', 845),
  A('oracle_robe', 'Oracle Robe', 'body', 67, 'int', 290),
  A('astral_robe', 'Astral Robe', 'body', 74, 'int', 325),
  A('celestial_raiment', 'Celestial Raiment', 'body', 80, 'int', 360),
  A('warbringer_hauberk', "Warbringer's Hauberk", 'body', 67, 'str_dex', 405),
  A('slayer_brigandine', "Slayer's Brigandine", 'body', 74, 'str_dex', 460),
  A('wyrmlord_hauberk', 'Wyrmlord Hauberk', 'body', 80, 'str_dex', 505),
  A('exarch_plate', "Exarch's Plate", 'body', 67, 'str_int', 405),
  A('sanctum_hauberk', 'Sanctum Hauberk', 'body', 74, 'str_int', 460),
  A('empyrean_regalia', 'Empyrean Regalia', 'body', 80, 'str_int', 505),
  A('eclipse_garb', 'Eclipse Garb', 'body', 67, 'dex_int', 405),
  A('abyssal_raiment', 'Abyssal Raiment', 'body', 74, 'dex_int', 460),
  A('oblivion_vestment', 'Oblivion Vestment', 'body', 80, 'dex_int', 505),

  A('iron_gauntlets', 'Iron Gauntlets', 'gloves', 1, 'str', 8),
  A('rawhide_gloves', 'Rawhide Gloves', 'gloves', 1, 'dex', 8),
  A('steel_gauntlets', 'Steel Gauntlets', 'gloves', 20, 'str', 45),
  A('stealth_gloves', 'Stealth Gloves', 'gloves', 20, 'dex', 45),
  // pure tiers to level 60, staggered from helmets and body armour: 8, 28, 36, 44, 52, 60
  A('blackened_gauntlets', 'Blackened Gauntlets', 'gloves', 8, 'str', 19),
  A('knight_gauntlets', "Knight's Gauntlets", 'gloves', 28, 'str', 65),
  A('warlord_gauntlets', "Warlord's Gauntlets", 'gloves', 36, 'str', 88),
  A('dreadsteel_gauntlets', 'Dreadsteel Gauntlets', 'gloves', 44, 'str', 110),
  A('champion_gauntlets', "Champion's Gauntlets", 'gloves', 52, 'str', 140),
  A('sunforged_gauntlets', 'Sunforged Gauntlets', 'gloves', 60, 'str', 165),
  A('woodsman_gloves', "Woodsman's Gloves", 'gloves', 8, 'dex', 19),
  A('wolfpelt_gloves', 'Wolfpelt Gloves', 'gloves', 28, 'dex', 65),
  A('bonehunter_gloves', 'Bonehunter Gloves', 'gloves', 36, 'dex', 88),
  A('hawkfeather_gloves', 'Hawkfeather Gloves', 'gloves', 44, 'dex', 110),
  A('thornwarden_gloves', 'Thornwarden Gloves', 'gloves', 52, 'dex', 140),
  A('manticore_grips', 'Manticore Grips', 'gloves', 60, 'dex', 165),
  A('acolyte_gloves', "Acolyte's Gloves", 'gloves', 8, 'int', 9),
  A('magus_gloves', 'Magus Gloves', 'gloves', 28, 'int', 32),
  A('stargazer_gloves', 'Stargazer Gloves', 'gloves', 36, 'int', 43),
  A('raven_gloves', 'Raven Gloves', 'gloves', 44, 'int', 55),
  A('hierophant_gloves', "Hierophant's Gloves", 'gloves', 52, 'int', 68),
  A('seraph_gloves', 'Seraph Gloves', 'gloves', 60, 'int', 81),
  A('studded_bracers', 'Studded Bracers', 'gloves', 12, 'str_dex', 18),
  A('wyrmscale_gauntlets', 'Wyrmscale Gauntlets', 'gloves', 30, 'str_dex', 39),
  A('wool_gloves', 'Wool Gloves', 'gloves', 1, 'int', 5),
  A('silk_gloves', 'Silk Gloves', 'gloves', 20, 'int', 22),
  A('chaplain_gloves', "Chaplain's Gloves", 'gloves', 12, 'str_int', 18),
  A('templar_gauntlets', 'Templar Gauntlets', 'gloves', 30, 'str_int', 39),
  A('wayfarer_wraps', "Wayfarer's Wraps", 'gloves', 12, 'dex_int', 18),
  A('duskweave_gloves', 'Duskweave Gloves', 'gloves', 30, 'dex_int', 39),
  A('ringmail_gloves', 'Ringmail Gloves', 'gloves', 20, 'str_dex', 27),
  A('gladiator_gauntlets', "Gladiator's Gauntlets", 'gloves', 37, 'str_dex', 55),
  A('corsair_gloves', 'Corsair Gloves', 'gloves', 44, 'str_dex', 67),
  A('bladedancer_gloves', 'Bladedancer Gloves', 'gloves', 52, 'str_dex', 83),
  A('dragonscale_gauntlets', 'Dragonscale Gauntlets', 'gloves', 60, 'str_dex', 99),
  A('crusader_gloves', 'Crusader Gloves', 'gloves', 20, 'str_int', 27),
  A('paladin_gauntlets', 'Paladin Gauntlets', 'gloves', 37, 'str_int', 55),
  A('zealot_gloves', "Zealot's Gloves", 'gloves', 44, 'str_int', 67),
  A('hallowed_gauntlets', 'Hallowed Gauntlets', 'gloves', 52, 'str_int', 83),
  A('archon_gauntlets', 'Archon Gauntlets', 'gloves', 60, 'str_int', 99),
  A('shade_wraps', 'Shade Wraps', 'gloves', 20, 'dex_int', 27),
  A('nightshade_gloves', 'Nightshade Gloves', 'gloves', 37, 'dex_int', 55),
  A('wraith_wraps', 'Wraith Wraps', 'gloves', 44, 'dex_int', 67),
  A('umbral_gloves', 'Umbral Gloves', 'gloves', 52, 'dex_int', 83),
  A('voidwalker_gloves', 'Voidwalker Gloves', 'gloves', 60, 'dex_int', 99),
  // tiers to level 80 (docs/GAME.md): 64, 72, 80
  A('colossus_gauntlets', 'Colossus Gauntlets', 'gloves', 64, 'str', 180),
  A('titan_gauntlets', 'Titan Gauntlets', 'gloves', 72, 'str', 210),
  A('godforged_gauntlets', 'Godforged Gauntlets', 'gloves', 80, 'str', 240),
  A('gryphon_gloves', 'Gryphon Gloves', 'gloves', 64, 'dex', 180),
  A('stagheart_gloves', 'Stagheart Gloves', 'gloves', 72, 'dex', 210),
  A('wildlord_grips', 'Wildlord Grips', 'gloves', 80, 'dex', 240),
  A('oracle_gloves', 'Oracle Gloves', 'gloves', 64, 'int', 88),
  A('astral_gloves', 'Astral Gloves', 'gloves', 72, 'int', 100),
  A('celestial_gloves', 'Celestial Gloves', 'gloves', 80, 'int', 115),
  A('warbringer_gauntlets', "Warbringer's Gauntlets", 'gloves', 64, 'str_dex', 110),
  A('slayer_gloves', "Slayer's Gloves", 'gloves', 72, 'str_dex', 125),
  A('wyrmlord_gauntlets', 'Wyrmlord Gauntlets', 'gloves', 80, 'str_dex', 145),
  A('exarch_gauntlets', "Exarch's Gauntlets", 'gloves', 64, 'str_int', 110),
  A('sanctum_gloves', 'Sanctum Gloves', 'gloves', 72, 'str_int', 125),
  A('empyrean_gauntlets', 'Empyrean Gauntlets', 'gloves', 80, 'str_int', 145),
  A('eclipse_gloves', 'Eclipse Gloves', 'gloves', 64, 'dex_int', 110),
  A('abyssal_wraps', 'Abyssal Wraps', 'gloves', 72, 'dex_int', 125),
  A('oblivion_gloves', 'Oblivion Gloves', 'gloves', 80, 'dex_int', 145),

  A('iron_greaves', 'Iron Greaves', 'boots', 1, 'str', 8),
  A('leather_boots', 'Leather Boots', 'boots', 1, 'dex', 8),
  A('steel_greaves', 'Steel Greaves', 'boots', 20, 'str', 45),
  A('shagreen_boots', 'Shagreen Boots', 'boots', 20, 'dex', 45),
  A('blackened_greaves', 'Blackened Greaves', 'boots', 8, 'str', 19),
  A('knight_sabatons', "Knight's Sabatons", 'boots', 28, 'str', 65),
  A('warlord_greaves', "Warlord's Greaves", 'boots', 36, 'str', 88),
  A('dreadsteel_greaves', 'Dreadsteel Greaves', 'boots', 44, 'str', 110),
  A('champion_sabatons', "Champion's Sabatons", 'boots', 52, 'str', 140),
  A('sunforged_greaves', 'Sunforged Greaves', 'boots', 60, 'str', 165),
  A('woodsman_boots', "Woodsman's Boots", 'boots', 8, 'dex', 19),
  A('wolfpelt_boots', 'Wolfpelt Boots', 'boots', 28, 'dex', 65),
  A('bonehunter_boots', 'Bonehunter Boots', 'boots', 36, 'dex', 88),
  A('hawkfeather_boots', 'Hawkfeather Boots', 'boots', 44, 'dex', 110),
  A('thornwarden_boots', 'Thornwarden Boots', 'boots', 52, 'dex', 140),
  A('manticore_boots', 'Manticore Boots', 'boots', 60, 'dex', 165),
  A('acolyte_slippers', "Acolyte's Slippers", 'boots', 8, 'int', 9),
  A('magus_slippers', 'Magus Slippers', 'boots', 28, 'int', 32),
  A('stargazer_slippers', 'Stargazer Slippers', 'boots', 36, 'int', 43),
  A('raven_slippers', 'Raven Slippers', 'boots', 44, 'int', 55),
  A('hierophant_slippers', "Hierophant's Slippers", 'boots', 52, 'int', 68),
  A('seraph_sandals', 'Seraph Sandals', 'boots', 60, 'int', 81),
  A('studded_boots', 'Studded Boots', 'boots', 12, 'str_dex', 18),
  A('wyrmscale_boots', 'Wyrmscale Boots', 'boots', 30, 'str_dex', 39),
  A('wool_shoes', 'Wool Shoes', 'boots', 1, 'int', 5),
  A('silk_slippers', 'Silk Slippers', 'boots', 20, 'int', 22),
  A('chaplain_boots', "Chaplain's Boots", 'boots', 12, 'str_int', 18),
  A('templar_sabatons', 'Templar Sabatons', 'boots', 30, 'str_int', 39),
  A('wayfarer_boots', "Wayfarer's Boots", 'boots', 12, 'dex_int', 18),
  A('duskweave_boots', 'Duskweave Boots', 'boots', 30, 'dex_int', 39),
  A('ringmail_boots', 'Ringmail Boots', 'boots', 20, 'str_dex', 27),
  A('gladiator_greaves', "Gladiator's Greaves", 'boots', 37, 'str_dex', 55),
  A('corsair_boots', 'Corsair Boots', 'boots', 44, 'str_dex', 67),
  A('bladedancer_boots', 'Bladedancer Boots', 'boots', 52, 'str_dex', 83),
  A('dragonscale_boots', 'Dragonscale Boots', 'boots', 60, 'str_dex', 99),
  A('crusader_boots', 'Crusader Boots', 'boots', 20, 'str_int', 27),
  A('paladin_sabatons', 'Paladin Sabatons', 'boots', 37, 'str_int', 55),
  A('zealot_boots', "Zealot's Boots", 'boots', 44, 'str_int', 67),
  A('hallowed_sabatons', 'Hallowed Sabatons', 'boots', 52, 'str_int', 83),
  A('archon_greaves', 'Archon Greaves', 'boots', 60, 'str_int', 99),
  A('shade_boots', 'Shade Boots', 'boots', 20, 'dex_int', 27),
  A('nightshade_boots', 'Nightshade Boots', 'boots', 37, 'dex_int', 55),
  A('wraith_boots', 'Wraith Boots', 'boots', 44, 'dex_int', 67),
  A('umbral_boots', 'Umbral Boots', 'boots', 52, 'dex_int', 83),
  A('voidwalker_boots', 'Voidwalker Boots', 'boots', 60, 'dex_int', 99),
  // tiers to level 80 (docs/GAME.md): 64, 72, 80
  A('colossus_greaves', 'Colossus Greaves', 'boots', 64, 'str', 180),
  A('titan_sabatons', 'Titan Sabatons', 'boots', 72, 'str', 210),
  A('godforged_greaves', 'Godforged Greaves', 'boots', 80, 'str', 240),
  A('gryphon_boots', 'Gryphon Boots', 'boots', 64, 'dex', 180),
  A('stagheart_boots', 'Stagheart Boots', 'boots', 72, 'dex', 210),
  A('wildlord_boots', 'Wildlord Boots', 'boots', 80, 'dex', 240),
  A('oracle_slippers', 'Oracle Slippers', 'boots', 64, 'int', 88),
  A('astral_slippers', 'Astral Slippers', 'boots', 72, 'int', 100),
  A('celestial_sandals', 'Celestial Sandals', 'boots', 80, 'int', 115),
  A('warbringer_boots', "Warbringer's Boots", 'boots', 64, 'str_dex', 110),
  A('slayer_boots', "Slayer's Boots", 'boots', 72, 'str_dex', 125),
  A('wyrmlord_boots', 'Wyrmlord Boots', 'boots', 80, 'str_dex', 145),
  A('exarch_greaves', "Exarch's Greaves", 'boots', 64, 'str_int', 110),
  A('sanctum_boots', 'Sanctum Boots', 'boots', 72, 'str_int', 125),
  A('empyrean_greaves', 'Empyrean Greaves', 'boots', 80, 'str_int', 145),
  A('eclipse_boots', 'Eclipse Boots', 'boots', 64, 'dex_int', 110),
  A('abyssal_boots', 'Abyssal Boots', 'boots', 72, 'dex_int', 125),
  A('oblivion_boots', 'Oblivion Boots', 'boots', 80, 'dex_int', 145),

  J('chain_belt', 'Chain Belt', 'belt', 1, [{ stat: 'life', value: 12, text: '+12 to maximum Life' }]),
  J('leather_belt', 'Leather Belt', 'belt', 12, [{ stat: 'life', value: 30, text: '+30 to maximum Life' }]),
  J('heavy_belt', 'Heavy Belt', 'belt', 26, [{ stat: 'armour', value: 80, text: '+80 to Armour' }]),
  J('annointed_belt', 'Annointed Belt', 'belt', 75, [{ stat: 'allAttr', value: 25, text: '+25 to all Attributes' }]),

  J('coral_amulet', 'Coral Amulet', 'amulet', 1, [{ stat: 'lifeRegen', value: 2, text: 'Regenerate 2 Life per second' }]),
  J('amber_amulet', 'Amber Amulet', 'amulet', 10, [{ stat: 'physPct', value: 15, text: '15% increased Physical Damage' }]),
  J('jade_amulet', 'Jade Amulet', 'amulet', 10, [{ stat: 'evasionPct', value: 15, text: '15% increased Evasion Rating' }]),
  J('onyx_amulet', 'Onyx Amulet', 'amulet', 24, [{ stat: 'allRes', value: 10, text: '+10% to all Elemental Resistances' }]),
  J('simplex_amulet', 'Simplex Amulet', 'amulet', 75, [{ stat: 'allRes', value: 20, text: '+20% to all Elemental Resistances' }]),

  J('iron_ring', 'Iron Ring', 'ring', 1, [
    { stat: 'physMin', value: 1, text: 'Adds 1 to 4 Physical Damage' },
    { stat: 'physMax', value: 4, text: '' },
  ]),
  J('ruby_ring', 'Ruby Ring', 'ring', 8, [{ stat: 'fireRes', value: 25, text: '+25% to Fire Resistance' }]),
  J('sapphire_ring', 'Sapphire Ring', 'ring', 8, [{ stat: 'coldRes', value: 25, text: '+25% to Cold Resistance' }]),
  J('topaz_ring', 'Topaz Ring', 'ring', 8, [{ stat: 'lightRes', value: 25, text: '+25% to Lightning Resistance' }]),
  J('diamond_ring', 'Diamond Ring', 'ring', 24, [{ stat: 'critChancePct', value: 25, text: '25% increased Critical Strike Chance' }]),
  { id: 'profession_hammer', name: 'Profession Tool', slot: 'weapon', reqLevel: 1, tags: ['weapon'], phys: [1, 2], speed: 0, crit: 0, projectOnly: true },
  { ...W('overhaul_great_axe', 'Relic Great Axe', 'axe', 60, [50, 101], 5, 5), twoHanded: true, projectOnly: true },
  { ...J('overhaul_treasury_amulet', 'Relic Treasury Amulet', 'amulet', 60, []), projectOnly: true },
  // pinnacle bases: no implicit, so each unique's single explicit effect is all it carries
  { ...J('overhaul_plain_ring', 'Pinnacle Ring', 'ring', 80, []), projectOnly: true },
  { ...J('overhaul_plain_belt', 'Pinnacle Belt', 'belt', 80, []), projectOnly: true },
  { ...J('overhaul_plain_amulet', 'Pinnacle Amulet', 'amulet', 80, []), projectOnly: true },
  // Masterworks (docs/MASTERWORKS.md): a little above the best level 80 base, plus one signature built-in mod
  MW(W('mw_starforged_blade', 'Starforged Blade', 'sword', 80, [64, 128], 25, 8), [sig('critMulti', 25)]),
  MW(A('mw_glimmerweave_raiment', 'Glimmerweave Raiment', 'body', 80, 'int', 400), [sig('spellPct', 20)]),
  MW(W('mw_ancientwood_longbow', 'Ancientwood Longbow', 'bow', 80, [76, 152], 10, 8), [sig('attackSpeedPct', 10)]),
  MW(A('mw_rimebound_crown', 'Rimebound Crown', 'helmet', 80, 'str_int', 240), [sig('allRes', 12)]),
  MW(A('mw_colossus_bulwark', 'Bulwark of the Colossus', 'offhand', 80, 'str', 600), [sig('blockChance', 6)]),
  MW(A('mw_wraithstep_boots', 'Wraithstep Boots', 'boots', 80, 'dex_int', 160), [sig('moveSpeedPct', 20)]),
  MW(A('mw_twin_forge_gauntlets', 'Twin Forge Gauntlets', 'gloves', 80, 'str_dex', 160), [sig('physPct', 20)]),
  MW(J('mw_converging_ring', 'Ring of Converging Stars', 'ring', 80, []), [sig('allRes', 15), sig('allAttr', 15)]),
  MW(J('mw_world_tree_amulet', 'Heart of the World Tree', 'amulet', 80, []), [sig('lifePct', 10), sig('allAttr', 20)]),
  MW(W('mw_wanderers_staff', "The Wanderer's Staff", 'staff', 80, [54, 120], 0, 10), [sig('castSpeedPct', 10)]),
];

/**
 * Retired 2026-11-02: two early wands, so a Mage's weapon upgrades come less often early on (Bone Wand at 7, Quartz
 * Wand at 22). They stay defined, as saves, the stash and Player Market listings may still hold them.
 */
for (const id of ['bone_wand', 'quartz_wand']) BASES.find((b) => b.id === id)!.retired = true;

/** Whether a base can still be found: drops, the shops and crafting new items skip retired ones. */
export const obtainable = (b: BaseDef) => !b.retired && !b.projectOnly && !b.masterwork;

const BY_ID: Record<string, BaseDef> = Object.fromEntries(BASES.map((b) => [b.id, b]));

/** Attribute requirements to equip a base. Weapons follow their family; armour pieces follow their
 * str/dex/int tags (hybrids ask for both). Single-attribute items ask for more of one stat. */
export function attributeReq(b: BaseDef): Partial<Record<Attribute, number>> {
  const attrs: Attribute[] = b.family
    ? WEAPON_FAMILIES[b.family].attrs
    : (['str', 'dex', 'int'] as const).filter((a) => b.tags.includes(`${a}_armour`));
  const each = attrs.length === 1 ? Math.floor(6 + 1.6 * b.reqLevel) : Math.floor(4 + 1.0 * b.reqLevel);
  return Object.fromEntries(attrs.map((a) => [a, each]));
}

export function baseDef(id: string): BaseDef {
  const b = BY_ID[id];
  if (!b) throw new Error(`Unknown base ${id}`);
  return b;
}

export interface UniqueModDef {
  affixId: string;
  values?: number[];
  ranges?: [number, number][];
}

export interface UniqueDef {
  id: string;
  name: string;
  baseId: string;
  mods: UniqueModDef[];
  flavour: string;
  /** can't be listed on the Player Market */
  noTrade?: boolean;
  /** Exclusive completed profession route; excluded from every ordinary drop roll. */
  projectSource?: string;
  /** drops from this level, not from its base's */
  dropLevel?: number;
  weight?: number;
}

export const UNIQUES: UniqueDef[] = [
  {
    id: 'miners_lament', name: "Miner's Lament", baseId: 'iron_hat', flavour: 'The vein runs deeper than the grave.',
    mods: [
      { affixId: 'flat_life', values: [25] },
      { affixId: 'u_mining_speed', values: [20] },
      { affixId: 'u_gem_chance', values: [40] },
      { affixId: 'skill_xp', values: [12] },
    ],
    weight: 100,
  },
  {
    id: 'bloodthirst', name: 'Bloodthirst', baseId: 'rusted_sword', flavour: 'It remembers every throat.',
    mods: [
      { affixId: 'added_phys', ranges: [[4, 6], [10, 14]] },
      { affixId: 'attack_speed', ranges: [[12, 18]] },
      { affixId: 'life_leech', ranges: [[3, 5]] },
      { affixId: 'flat_life', ranges: [[-20, -10]] },
    ],
    weight: 100,
  },
  {
    id: 'emberheart', name: 'Emberheart', baseId: 'plate_vest', flavour: 'A hearth that never cools.',
    mods: [
      { affixId: 'flat_life', ranges: [[40, 55]] },
      { affixId: 'added_fire', ranges: [[3, 5], [7, 11]] },
      { affixId: 'fire_res', ranges: [[35, 50]] },
      { affixId: 'cold_res', ranges: [[-30, -20]] },
    ],
    weight: 50,
  },
  {
    id: 'windstep', name: 'Windstep', baseId: 'leather_boots', flavour: 'Never where the blade falls.',
    mods: [
      { affixId: 'inc_evasion', ranges: [[50, 70]] },
      { affixId: 'item_rarity', ranges: [[20, 35]] },
      { affixId: 'skill_speed', ranges: [[8, 12]] },
    ],
    weight: 50,
  },
  {
    id: 'alchemists_band', name: "Alchemist's Band", baseId: 'iron_ring', flavour: 'Every drop, a second chance.',
    mods: [
      { affixId: 'flask_effect', ranges: [[30, 45]] },
      { affixId: 'flask_charges', ranges: [[30, 45]] },
      { affixId: 'u_regen_pct', values: [1] },
      { affixId: 'chaos_res', ranges: [[-20, -10]] },
    ],
    weight: 50,
  },
  {
    id: 'iron_bulwark', name: 'The Iron Bulwark', baseId: 'kite_shield', flavour: 'Let them break upon me.',
    mods: [
      { affixId: 'u_armour_more', ranges: [[35, 45]] },
      { affixId: 'flat_life', ranges: [[50, 70]] },
      { affixId: 'u_speed_more', ranges: [[-15, -8]] },
    ],
    weight: 50,
  },
  {
    id: 'starforged_edge', name: 'Starforged Edge', baseId: 'mithril_sabre', flavour: 'Cut from a falling star.',
    mods: [
      { affixId: 'added_phys', ranges: [[25, 35], [55, 70]] },
      { affixId: 'crit_chance', ranges: [[35, 50]] },
      { affixId: 'crit_multi', ranges: [[40, 55]] },
      { affixId: 'flat_life', ranges: [[-30, -15]] },
      { affixId: 'u_phys_can_shock', values: [1] },
      { affixId: 'u_no_elem_damage', values: [1] },
    ],
    weight: 20,
  },
  {
    id: 'titans_girth', name: "Titan's Girth", baseId: 'heavy_belt', flavour: 'Mountains bow to no one.',
    mods: [
      { affixId: 'u_life_more', ranges: [[12, 18]] },
      { affixId: 'all_res', ranges: [[12, 18]] },
      { affixId: 'flask_charges', ranges: [[25, 35]] },
      { affixId: 'inc_evasion', ranges: [[-20, -10]] },
    ],
    weight: 20,
  },

  // ---------- class-mechanic uniques (docs/GAME.md) ----------
  // skill tweaks marked ★ in the doc wait for the new skills to exist
  {
    id: 'tavern_brawler', name: 'Tavern Brawler', baseId: 'oak_club', flavour: 'Last one standing buys the round.',
    mods: [
      { affixId: 'added_phys', ranges: [[2, 4], [6, 9]] },
      { affixId: 'attack_speed', ranges: [[6, 12]] },
      { affixId: 'u_rage_max', ranges: [[4, 6]] },
      { affixId: 'accuracy', ranges: [[-120, -80]] },
      { affixId: 'u_pummel_hits', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'thornquill', name: 'Thornquill', baseId: 'ash_longbow', flavour: "Plucked from something that didn't want to give it up.",
    mods: [
      { affixId: 'added_phys', ranges: [[5, 8], [12, 18]] },
      { affixId: 'attack_speed', ranges: [[10, 15]] },
      { affixId: 'u_momentum_max', ranges: [[3, 5]] },
      { affixId: 'flat_life', ranges: [[-35, -15]] },
      { affixId: 'u_barrage_arrows', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'wellspring', name: 'Wellspring', baseId: 'gnarled_staff', flavour: 'Draw deep; the well remembers.',
    mods: [
      { affixId: 'flat_mana', ranges: [[35, 55]] },
      { affixId: 'mana_regen', ranges: [[30, 50]] },
      { affixId: 'u_mana_power_full', ranges: [[8, 15]] },
      { affixId: 'all_res', ranges: [[-15, -8]] },
    ],
    weight: 100,
  },
  {
    id: 'rebuttal', name: 'Rebuttal', baseId: 'iron_blade', flavour: 'Every argument has an answer.',
    mods: [
      { affixId: 'added_phys', ranges: [[3, 5], [8, 12]] },
      { affixId: 'u_riposte_pct', ranges: [[30, 50]] },
      { affixId: 'u_riposte_cooldown', ranges: [[20, 30]] },
      { affixId: 'inc_armour', ranges: [[-20, -10]] },
      { affixId: 'u_parry_blocks', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'ninth_psalm', name: 'The Ninth Psalm', baseId: 'crystal_sceptre', flavour: 'The eight before it were mercy.',
    mods: [
      { affixId: 'added_light', ranges: [[3, 6], [18, 26]] },
      { affixId: 'u_nova_pct', ranges: [[40, 60]] },
      { affixId: 'u_fervor_pct', ranges: [[15, 25]] },
      { affixId: 'inc_evasion', ranges: [[-25, -15]] },
      { affixId: 'u_hammer_convert', values: [60] },
    ],
    weight: 100,
  },
  {
    id: 'last_breath', name: 'Last Breath', baseId: 'shadow_kris', flavour: 'Spend it wisely.',
    mods: [
      { affixId: 'added_phys', ranges: [[6, 10], [16, 24]] },
      { affixId: 'u_malice_on_hit', ranges: [[1, 4]] },
      { affixId: 'u_coup_pct', ranges: [[50, 75]] },
      { affixId: 'u_malice_max', values: [-3] },
      { affixId: 'all_res', ranges: [[-20, -10]] },
    ],
    weight: 100,
  },
  {
    id: 'second_guess', name: 'The Second Guess', baseId: 'buckler', flavour: 'Doubt is a shield, if you hold it right.',
    mods: [
      { affixId: 'inc_evasion', ranges: [[30, 50]] },
      { affixId: 'u_block', ranges: [[6, 10]] },
      { affixId: 'attack_speed', ranges: [[-15, -8]] },
      { affixId: 'u_riposte_heal', values: [2] },
    ],
    weight: 100,
  },
  {
    id: 'bellwether', name: 'Bellwether', baseId: 'kite_shield', flavour: 'It rings before the storm, and after.',
    mods: [
      { affixId: 'flat_life', ranges: [[40, 60]] },
      { affixId: 'all_res', ranges: [[8, 14]] },
      { affixId: 'u_block', ranges: [[6, 10]] },
      { affixId: 'u_fervor_pct', ranges: [[20, 30]] },
    ],
    weight: 100,
  },
  {
    id: 'old_grudge', name: 'The Old Grudge', baseId: 'tower_shield', flavour: 'Forgive nothing. Forget nothing.',
    mods: [
      { affixId: 'u_armour_more', ranges: [[20, 30]] },
      { affixId: 'flat_life', ranges: [[60, 85]] },
      { affixId: 'u_rage_on_hit_taken', ranges: [[1, 3]] },
      { affixId: 'u_speed_more', ranges: [[-15, -8]] },
      { affixId: 'u_rage_regen', values: [0.1] },
    ],
    weight: 100,
  },
  {
    id: 'castaways_kerchief', name: "Castaway's Kerchief", baseId: 'linen_hood', flavour: 'All you came ashore with.',
    mods: [
      { affixId: 'all_attributes', ranges: [[6, 10]] },
      { affixId: 'item_rarity', ranges: [[12, 20]] },
      { affixId: 'life_regen', ranges: [[2, 4]] },
    ],
    weight: 100,
  },
  {
    id: 'lookouts_hood', name: "Lookout's Hood", baseId: 'hunter_hood', flavour: 'First to see it, first to move.',
    mods: [
      { affixId: 'flat_life', ranges: [[35, 50]] },
      { affixId: 'accuracy', ranges: [[100, 150]] },
      { affixId: 'light_res', ranges: [[20, 30]] },
      { affixId: 'u_momentum_retain', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'mask_of_the_patient', name: 'Mask of the Patient', baseId: 'duskweave_cowl', flavour: 'It does not blink. It waits.',
    mods: [
      { affixId: 'inc_es', ranges: [[35, 50]] },
      { affixId: 'inc_evasion', ranges: [[35, 50]] },
      { affixId: 'crit_chance', ranges: [[-60, -40]] },
      { affixId: 'u_malice_on_hit_taken', ranges: [[2, 4]] },
    ],
    weight: 100,
  },
  {
    id: 'stormhide', name: 'Stormhide', baseId: 'studded_brigandine', flavour: 'Tanned from something that bit back.',
    mods: [
      { affixId: 'flat_life', ranges: [[30, 45]] },
      { affixId: 'inc_armour', ranges: [[35, 50]] },
      { affixId: 'inc_evasion', ranges: [[35, 50]] },
      { affixId: 'light_res', ranges: [[-25, -15]] },
      { affixId: 'u_riposte_bleed', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'robe_of_still_waters', name: 'Robe of Still Waters', baseId: 'silken_vestment', flavour: 'Calm water runs the deepest.',
    mods: [
      { affixId: 'inc_es', ranges: [[40, 60]] },
      { affixId: 'mana_regen', ranges: [[25, 40]] },
      { affixId: 'es_recharge', ranges: [[25, 40]] },
      { affixId: 'u_meditate_es', values: [20] },
    ],
    weight: 100,
  },
  {
    id: 'penitents_plate', name: "Penitent's Plate", baseId: 'templar_plate', flavour: 'Every dent a confession.',
    mods: [
      { affixId: 'flat_life', ranges: [[45, 60]] },
      { affixId: 'inc_es', ranges: [[35, 50]] },
      { affixId: 'all_res', ranges: [[10, 15]] },
      { affixId: 'u_nova_es', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  {
    id: 'quickfingers', name: 'Quickfingers', baseId: 'rawhide_gloves', flavour: 'Faster than the eye, faster than the knife.',
    mods: [
      { affixId: 'added_phys', ranges: [[1, 2], [3, 5]] },
      { affixId: 'attack_speed', ranges: [[8, 14]] },
      { affixId: 'dexterity', ranges: [[8, 14]] },
      { affixId: 'u_momentum_effect', ranges: [[15, 25]] },
      { affixId: 'flat_life', ranges: [[-20, -10]] },
    ],
    weight: 100,
  },
  {
    id: 'needleworkers_wraps', name: "Needleworker's Wraps", baseId: 'wayfarer_wraps', flavour: 'A thousand stitches, one cut.',
    mods: [
      { affixId: 'u_cast_speed', ranges: [[8, 14]] },
      { affixId: 'u_poison_pct', ranges: [[15, 25]] },
      { affixId: 'u_coup_ailment', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'knuckledusters', name: 'Knuckledusters', baseId: 'steel_gauntlets', flavour: 'The knuckles do the talking.',
    mods: [
      { affixId: 'flat_armour', ranges: [[50, 75]] },
      { affixId: 'attack_speed', ranges: [[8, 14]] },
      { affixId: 'u_rage_effect', ranges: [[20, 30]] },
      { affixId: 'dexterity', ranges: [[-20, -10]] },
    ],
    weight: 100,
  },
  {
    id: 'slippers_of_the_tide', name: 'Slippers of the Tide', baseId: 'wool_shoes', flavour: 'Soft steps, full tides.',
    mods: [
      { affixId: 'flat_mana', ranges: [[20, 35]] },
      { affixId: 'inc_es', ranges: [[25, 40]] },
      { affixId: 'cold_res', ranges: [[15, 25]] },
      { affixId: 'u_mana_power', ranges: [[4, 8]] },
    ],
    weight: 100,
  },
  {
    id: 'sidestep', name: 'Sidestep', baseId: 'studded_boots', flavour: 'Not there. Then right there.',
    mods: [
      { affixId: 'flat_life', ranges: [[25, 40]] },
      { affixId: 'inc_evasion', ranges: [[35, 50]] },
      { affixId: 'u_block', ranges: [[4, 7]] },
      { affixId: 'u_riposte_crit', ranges: [[40, 60]] },
    ],
    weight: 100,
  },
  {
    id: 'windchaser', name: 'Windchaser', baseId: 'shagreen_boots', flavour: "The wind doesn't stop to fight.",
    mods: [
      { affixId: 'inc_evasion', ranges: [[50, 70]] },
      { affixId: 'light_res', ranges: [[25, 35]] },
      { affixId: 'u_momentum_max', ranges: [[2, 4]] },
      { affixId: 'u_momentum_evasion', ranges: [[2, 4]] },
    ],
    weight: 100,
  },
  {
    id: 'fishermans_knot', name: "Fisherman's Knot", baseId: 'chain_belt', flavour: 'Tied tight against the tide.',
    mods: [
      { affixId: 'flat_life', ranges: [[12, 20]] },
      { affixId: 'flask_charges', ranges: [[20, 30]] },
      { affixId: 'item_rarity', ranges: [[8, 14]] },
      { affixId: 'u_flask_reel', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'herbalists_sash', name: "Herbalist's Sash", baseId: 'leather_belt', flavour: "Pockets full of tomorrow's cures.",
    mods: [
      { affixId: 'u_life_flask_recovery', ranges: [[25, 40]] },
      { affixId: 'skill_speed', ranges: [[8, 14]] },
      { affixId: 'skill_xp', ranges: [[8, 14]] },
      { affixId: 'u_harvesting_yield', ranges: [[12, 20]] },
      { affixId: 'u_harvesting_rare', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  {
    id: 'brawlers_buckle', name: "Brawler's Buckle", baseId: 'heavy_belt', flavour: 'Still swinging at closing time.',
    mods: [
      { affixId: 'flat_life', ranges: [[50, 75]] },
      { affixId: 'strength', ranges: [[16, 25]] },
      { affixId: 'u_rage_decay', ranges: [[40, 60]] },
    ],
    weight: 100,
  },
  {
    id: 'ember_of_faith', name: 'Ember of Faith', baseId: 'amber_amulet', flavour: 'A spark kept close to the heart.',
    mods: [
      { affixId: 'added_fire', ranges: [[2, 4], [5, 9]] },
      { affixId: 'fire_res', ranges: [[20, 30]] },
      { affixId: 'u_nova_heal', ranges: [[25, 40]] },
      { affixId: 'u_infernal_spread', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'gulls_eye', name: "Gull's Eye", baseId: 'jade_amulet', flavour: 'It sees the glint from miles away.',
    mods: [
      { affixId: 'accuracy', ranges: [[60, 100]] },
      { affixId: 'crit_chance', ranges: [[16, 25]] },
      { affixId: 'item_rarity', ranges: [[12, 20]] },
      { affixId: 'u_gold_find', ranges: [[25, 40]] },
    ],
    weight: 100,
  },
  {
    id: 'hollow_locket', name: 'The Hollow Locket', baseId: 'onyx_amulet', flavour: 'Something was kept in here. Something hungry.',
    mods: [
      { affixId: 'crit_multi', ranges: [[20, 30]] },
      { affixId: 'dexterity', ranges: [[12, 20]] },
      { affixId: 'u_malice_crit_keep', values: [5] },
    ],
    weight: 100,
  },
  {
    id: 'barnacle_band', name: 'Barnacle Band', baseId: 'iron_ring', flavour: 'It clung on. So will you.',
    mods: [
      { affixId: 'flat_armour', ranges: [[20, 35]] },
      { affixId: 'life_regen', ranges: [[2, 4]] },
      { affixId: 'cold_res', ranges: [[12, 20]] },
      { affixId: 'u_clinging_hull', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'brimming_band', name: 'Brimming Band', baseId: 'sapphire_ring', flavour: 'Full to the brim, never spilling.',
    mods: [
      { affixId: 'flat_mana', ranges: [[25, 40]] },
      { affixId: 'mana_regen', ranges: [[20, 35]] },
      { affixId: 'u_mana_power', ranges: [[4, 8]] },
    ],
    weight: 100,
  },
  {
    id: 'twin_oaths', name: 'Twin Oaths', baseId: 'diamond_ring', flavour: 'Sworn twice, broken never.',
    mods: [
      { affixId: 'dexterity', ranges: [[12, 20]] },
      { affixId: 'u_riposte_pct', ranges: [[20, 35]] },
      { affixId: 'u_riposte_cooldown', ranges: [[25, 40]] },
    ],
    weight: 100,
  },

  // ---------- Act 2 (docs/GAME.md) ----------
  {
    id: 'sunmane_pelt', name: 'Sunmane Pelt', baseId: 'wyrmscale_hauberk', flavour: 'Still warm.',
    mods: [
      { affixId: 'flat_life', ranges: [[60, 85]] },
      { affixId: 'inc_armour', ranges: [[40, 60]] },
      { affixId: 'fire_res', ranges: [[35, 50]] },
      { affixId: 'u_rage_on_hit_taken', ranges: [[1, 2]] },
    ],
    weight: 100,
  },
  {
    id: 'mirage_veil', name: 'Mirage Veil', baseId: 'duskweave_cowl', flavour: 'What it hides was never there.',
    mods: [
      { affixId: 'inc_evasion', ranges: [[50, 70]] },
      { affixId: 'flat_es', ranges: [[30, 45]] },
      { affixId: 'all_res', ranges: [[8, 14]] },
      { affixId: 'u_malice_on_hit_taken', ranges: [[1, 2]] },
    ],
    weight: 100,
  },
  {
    id: 'khans_tithe', name: "Khan's Tithe", baseId: 'diamond_ring', flavour: 'Every road pays.',
    mods: [
      { affixId: 'added_phys', ranges: [[4, 6], [9, 14]] },
      { affixId: 'crit_chance', ranges: [[16, 25]] },
      { affixId: 'u_gold_find', values: [-50] },
      { affixId: 'u_crit_gold_scale', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'kurgan_crown', name: 'The Kurgan Crown', baseId: 'templar_crown', flavour: 'The dead keep their kings.',
    mods: [
      { affixId: 'flat_life', ranges: [[40, 60]] },
      { affixId: 'flat_es', ranges: [[25, 40]] },
      { affixId: 'cold_res', ranges: [[35, 50]] },
      { affixId: 'u_fervor_pct', ranges: [[16, 25]] },
    ],
    weight: 100,
  },
  {
    id: 'stormrider_greaves', name: 'Stormrider Greaves', baseId: 'wyrmscale_boots', flavour: 'Ride ahead of the thunder.',
    mods: [
      { affixId: 'flat_evasion', ranges: [[90, 130]] },
      { affixId: 'light_res', ranges: [[35, 50]] },
      { affixId: 'u_momentum_effect', ranges: [[16, 25]] },
      { affixId: 'u_momentum_retain', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'pyre_heart', name: 'Heart of the Pyre', baseId: 'onyx_amulet', flavour: "It beats slowly. A sloth's revenge is in no hurry.",
    mods: [
      { affixId: 'added_fire', ranges: [[8, 12], [16, 24]] },
      { affixId: 'inc_elem', ranges: [[20, 30]] },
      { affixId: 'u_cast_speed', ranges: [[8, 14]] },
      { affixId: 'u_sloth_pyre', ranges: [[50, 70]] },
    ],
    weight: 100,
  },

  // ---------- Act 3 (docs/GAME.md): one for each class's meter, each with lightning resistance ----------
  {
    id: 'martyrs_shroud', name: "Martyr's Shroud", baseId: 'warlord_plate', flavour: 'They wore it to the end. So will you.',
    mods: [
      { affixId: 'flat_life', ranges: [[80, 110]] },
      { affixId: 'inc_armour', ranges: [[50, 70]] },
      { affixId: 'light_res', ranges: [[35, 50]] },
      { affixId: 'u_rage_on_hit_taken', ranges: [[2, 3]] },
    ],
    weight: 100,
  },
  {
    id: 'pilgrims_road', name: "The Pilgrim's Road", baseId: 'bonehunter_boots', flavour: 'Worn through, and still walking.',
    mods: [
      { affixId: 'flat_evasion', ranges: [[110, 150]] },
      { affixId: 'light_res', ranges: [[30, 45]] },
      { affixId: 'u_momentum_effect', ranges: [[20, 30]] },
      { affixId: 'u_momentum_retain', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'saints_shard', name: 'Shard of the Saint', baseId: 'onyx_amulet', flavour: 'Some of the holy bones still spark.',
    mods: [
      { affixId: 'spell_light', ranges: [[10, 15], [28, 40]] },
      { affixId: 'inc_light', ranges: [[25, 40]] },
      { affixId: 'light_res', ranges: [[20, 30]] },
      { affixId: 'u_mana_power', ranges: [[12, 18]] },
    ],
    weight: 100,
  },
  {
    id: 'confession_hood', name: 'Hood of the Last Confession', baseId: 'nightshade_cowl', flavour: 'Say it, and it is done.',
    mods: [
      { affixId: 'inc_evasion', ranges: [[55, 75]] },
      { affixId: 'flat_es', ranges: [[35, 50]] },
      { affixId: 'light_res', ranges: [[25, 35]] },
      { affixId: 'u_coup_pct', ranges: [[30, 45]] },
      { affixId: 'u_coup_cull', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'halo_of_wrath', name: 'Halo of Wrath', baseId: 'paladin_crown', flavour: 'It was never meant to be kind.',
    mods: [
      { affixId: 'flat_life', ranges: [[50, 75]] },
      { affixId: 'flat_es', ranges: [[35, 50]] },
      { affixId: 'light_res', ranges: [[35, 50]] },
      { affixId: 'u_nova_pct', ranges: [[25, 40]] },
      { affixId: 'u_nova_shock', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'chainbreaker', name: 'Chainbreaker', baseId: 'gladiator_gauntlets', flavour: 'One link at a time.',
    mods: [
      { affixId: 'flat_life', ranges: [[40, 60]] },
      { affixId: 'attack_speed', ranges: [[8, 14]] },
      { affixId: 'light_res', ranges: [[25, 35]] },
      { affixId: 'u_riposte_bleed', values: [1] },
    ],
    weight: 100,
  },
  // ---------- Act 4 (docs/GAME.md): one for each class's meter, each with cold resistance ----------
  {
    id: 'giants_knuckle', name: "The Giant's Knuckle", baseId: 'dreadsteel_hammer', flavour: 'Cut from the hand of one who was still using it.',
    mods: [
      { affixId: 'inc_phys', ranges: [[100, 140]] },
      { affixId: 'flat_life', ranges: [[50, 75]] },
      { affixId: 'cold_res', ranges: [[25, 35]] },
      { affixId: 'u_rage_effect', ranges: [[20, 30]] },
    ],
    weight: 100,
  },
  {
    id: 'rimewalkers', name: 'Rimewalkers', baseId: 'hawkfeather_boots', flavour: 'They leave no tracks, and neither will you.',
    mods: [
      { affixId: 'flat_evasion', ranges: [[130, 170]] },
      { affixId: 'cold_res', ranges: [[35, 50]] },
      { affixId: 'u_momentum_max', ranges: [[2, 3]] },
      { affixId: 'u_momentum_evasion', ranges: [[2, 4]] },
    ],
    weight: 100,
  },
  {
    id: 'heart_of_winter', name: 'Heart of Winter', baseId: 'onyx_amulet', flavour: 'It beats once a year. You will not like the year it stops.',
    mods: [
      { affixId: 'spell_cold', ranges: [[12, 16], [32, 44]] },
      { affixId: 'inc_cold', ranges: [[30, 45]] },
      { affixId: 'cold_res', ranges: [[25, 35]] },
      { affixId: 'u_mana_power_full', ranges: [[16, 25]] },
    ],
    weight: 100,
  },
  {
    id: 'frostgrip', name: 'Frostgrip', baseId: 'wraith_wraps', flavour: 'Whatever you hold goes still.',
    mods: [
      { affixId: 'flat_es', ranges: [[35, 55]] },
      { affixId: 'attack_speed', ranges: [[8, 14]] },
      { affixId: 'cold_res', ranges: [[30, 45]] },
      { affixId: 'u_malice_on_hit_taken', ranges: [[2, 3]] },
    ],
    weight: 100,
  },
  {
    id: 'crown_of_the_hollow', name: 'Crown of the Hollow', baseId: 'dreadsteel_helm', flavour: 'Heavy enough to empty a king.',
    mods: [
      { affixId: 'flat_life', ranges: [[60, 85]] },
      { affixId: 'inc_armour', ranges: [[45, 65]] },
      { affixId: 'cold_res', ranges: [[35, 50]] },
      { affixId: 'u_fervor_pct', ranges: [[25, 40]] },
    ],
    weight: 100,
  },
  {
    id: 'wolfmother_pelt', name: 'Wolfmother’s Pelt', baseId: 'corsair_coat', flavour: 'She let you have it. You should ask why.',
    mods: [
      { affixId: 'flat_life', ranges: [[85, 120]] },
      { affixId: 'cold_res', ranges: [[35, 50]] },
      { affixId: 'u_riposte_pct', ranges: [[30, 45]] },
      { affixId: 'u_riposte_heal', values: [2] },
    ],
    weight: 100,
  },

  // ---------- Act 5 (docs/GAME.md): one for each class's meter, each with fire and lightning resistance ----------
  {
    id: 'leviathan_hide', name: 'Leviathan Hide', baseId: 'champion_plate', flavour: 'They flensed it a thousand years ago. It has not finished healing.',
    mods: [
      { affixId: 'flat_life', ranges: [[100, 140]] },
      { affixId: 'inc_armour', ranges: [[60, 85]] },
      { affixId: 'fire_res', ranges: [[25, 35]] },
      { affixId: 'light_res', ranges: [[25, 35]] },
      { affixId: 'u_rage_on_hit_taken', ranges: [[2, 4]] },
      { affixId: 'u_leviathan_mend', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'deckwalkers', name: 'Deckwalkers', baseId: 'thornwarden_boots', flavour: 'Sea legs, for a sea that fights back.',
    mods: [
      { affixId: 'flat_evasion', ranges: [[140, 180]] },
      { affixId: 'fire_res', ranges: [[20, 30]] },
      { affixId: 'light_res', ranges: [[20, 30]] },
      { affixId: 'u_momentum_effect', ranges: [[25, 35]] },
      { affixId: 'u_momentum_retain', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'bosuns_oath', name: "The Bosun's Oath", baseId: 'onyx_amulet', flavour: 'Sworn in salt, kept in fire.',
    mods: [
      { affixId: 'spell_fire', ranges: [[15, 22], [28, 40]] },
      { affixId: 'spell_light', ranges: [[10, 15], [36, 52]] },
      { affixId: 'fire_res', ranges: [[16, 25]] },
      { affixId: 'light_res', ranges: [[16, 25]] },
      { affixId: 'u_mana_power', ranges: [[16, 25]] },
    ],
    weight: 100,
  },
  {
    id: 'tide_crown', name: 'Crown of the Slack Tide', baseId: 'umbral_mask', flavour: 'The moment the water stops is the moment it takes you.',
    mods: [
      { affixId: 'inc_evasion', ranges: [[65, 85]] },
      { affixId: 'flat_es', ranges: [[45, 65]] },
      { affixId: 'fire_res', ranges: [[20, 30]] },
      { affixId: 'light_res', ranges: [[20, 30]] },
      { affixId: 'u_coup_pct', ranges: [[35, 55]] },
      { affixId: 'u_slack_tide_refund', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'corposant', name: 'Corposant', baseId: 'hallowed_crown', flavour: 'The fire that burns on the mast and does not burn the mast.',
    mods: [
      { affixId: 'flat_life', ranges: [[70, 95]] },
      { affixId: 'flat_es', ranges: [[45, 65]] },
      { affixId: 'fire_res', ranges: [[25, 35]] },
      { affixId: 'light_res', ranges: [[25, 35]] },
      { affixId: 'u_nova_pct', ranges: [[30, 50]] },
      { affixId: 'u_corposant_surge', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'harpoons_answer', name: "The Harpoon's Answer", baseId: 'bladedancer_gloves', flavour: 'It comes back on the line.',
    mods: [
      { affixId: 'flat_life', ranges: [[60, 85]] },
      { affixId: 'attack_speed', ranges: [[10, 15]] },
      { affixId: 'fire_res', ranges: [[20, 30]] },
      { affixId: 'light_res', ranges: [[20, 30]] },
      { affixId: 'u_riposte_bleed', values: [1] },
    ],
    weight: 100,
  },

  // ---------- Act 6 (docs/GAME.md): one for each class's meter, each with all three resistances ----------
  {
    id: 'oathbreaker', name: 'Oathbreaker', baseId: 'sunforged_hammer', flavour: 'Sworn on by nine guards. Eight of them left it behind.',
    mods: [
      { affixId: 'inc_phys', ranges: [[120, 160]] },
      { affixId: 'flat_life', ranges: [[70, 95]] },
      { affixId: 'all_res', ranges: [[12, 18]] },
      { affixId: 'u_rage_max', ranges: [[4, 6]] },
      { affixId: 'u_rage_effect', ranges: [[25, 35]] },
      { affixId: 'chaos_res', ranges: [[-30, -15]] },
    ],
    weight: 100,
  },
  {
    id: 'kingsmarch', name: "The King's March", baseId: 'manticore_boots', flavour: 'Forty leagues of white stone, and not one step back.',
    mods: [
      { affixId: 'flat_evasion', ranges: [[175, 230]] },
      { affixId: 'all_res', ranges: [[12, 18]] },
      { affixId: 'u_momentum_max', ranges: [[3, 5]] },
      { affixId: 'u_momentum_effect', ranges: [[25, 35]] },
      { affixId: 'u_kings_stride', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'last_decree', name: 'The Last Decree', baseId: 'seraph_wand', flavour: 'Signed, sealed, and read aloud to an empty room.',
    mods: [
      { affixId: 'spell_cold', ranges: [[16, 24], [32, 45]] },
      { affixId: 'spell_fire', ranges: [[16, 24], [32, 45]] },
      { affixId: 'all_res', ranges: [[12, 18]] },
      { affixId: 'u_mana_power', ranges: [[20, 30]] },
      { affixId: 'u_mana_power_full', ranges: [[12, 20]] },
    ],
    weight: 100,
  },
  {
    id: 'crownbreaker_mask', name: "Crownbreaker's Mask", baseId: 'voidwalker_cowl', flavour: 'Worn to the coronation. It went badly for everyone else.',
    mods: [
      { affixId: 'inc_evasion', ranges: [[75, 100]] },
      { affixId: 'flat_es', ranges: [[55, 75]] },
      { affixId: 'all_res', ranges: [[12, 18]] },
      { affixId: 'u_coup_pct', ranges: [[45, 65]] },
      { affixId: 'u_malice_crit_keep', values: [2] },
    ],
    weight: 100,
  },
  {
    id: 'hand_of_the_regent', name: 'Hand of the Regent', baseId: 'dragonscale_gauntlets', flavour: 'It signs for the king, and it answers for him too.',
    mods: [
      { affixId: 'flat_life', ranges: [[75, 100]] },
      { affixId: 'attack_speed', ranges: [[12, 18]] },
      { affixId: 'all_res', ranges: [[12, 18]] },
      { affixId: 'u_riposte_pct', ranges: [[40, 60]] },
      { affixId: 'u_riposte_heal', values: [2] },
    ],
    weight: 100,
  },
  {
    id: 'regents_mantle', name: "The Regent's Mantle", baseId: 'archon_regalia', flavour: 'Held in trust, for a king who will not be needing it.',
    mods: [
      { affixId: 'flat_life', ranges: [[95, 130]] },
      { affixId: 'flat_es', ranges: [[65, 90]] },
      { affixId: 'all_res', ranges: [[12, 18]] },
      { affixId: 'u_nova_pct', ranges: [[35, 55]] },
      { affixId: 'u_nova_heal', ranges: [[28, 42]] },
      { affixId: 'u_corposant_surge', values: [1] },
    ],
    weight: 100,
  },

  // ---------- from the third art pack: a key and a book ----------
  {
    id: 'unblinking_tome', name: 'The Unblinking Tome', baseId: 'magus_ward', flavour: 'Every page is a reading of you.',
    mods: [
      { affixId: 'flat_es', ranges: [[35, 55]] },
      { affixId: 'spell_fire', ranges: [[6, 10], [14, 22]] },
      { affixId: 'cast_speed', ranges: [[6, 12]] },
      { affixId: 'fire_res', ranges: [[20, 30]] },
      { affixId: 'u_unblinking_flare', ranges: [[50, 75]] },
      { affixId: 'u_cannot_evade', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'briar_key', name: 'The Briar Key', baseId: 'paladin_sceptre', flavour: 'It opens every door in the Sanctum. Not all of them lead out.',
    mods: [
      { affixId: 'added_phys', ranges: [[15, 22], [30, 44]] },
      { affixId: 'u_nova_pct', ranges: [[30, 45]] },
      { affixId: 'u_nova_heal', ranges: [[20, 32]] },
      { affixId: 'u_briar_thorns', ranges: [[35, 50]] },
    ],
    weight: 100,
  },

  // ---------- keepsake for characters from before the skill reform: never drops, can't be traded ----------
  {
    id: 'old_covenant', name: 'The Old Covenant', baseId: 'iron_ring', flavour: 'Given to those who were here before the tide turned.', noTrade: true,
    mods: [
      { affixId: 'u_life_leech', values: [3] },
      { affixId: 'u_mana_leech', values: [2] },
    ],
    weight: 100,
  },

  // ---------- reward for the Unbroken achievement (all six acts without ever dying): never drops, can't be traded ----------
  {
    id: 'unbroken_temper', name: 'The Unbroken Temper', baseId: 'onyx_amulet', flavour: 'From the first shore to the Last King, every wound was a prayer, and not one was the last.', noTrade: true,
    mods: [
      { affixId: 'flat_life', ranges: [[80, 105]] },
      { affixId: 'all_res', ranges: [[12, 18]] },
      { affixId: 'u_fervor_pct', ranges: [[20, 30]] },
      { affixId: 'u_nova_heal', ranges: [[25, 40]] },
      { affixId: 'u_regen_pct', values: [1] },
    ],
    weight: 100,
  },

  // ---------- more achievement rewards (src/data/achievements.ts): never drop, can't be traded ----------
  {
    id: 'trophy_takers_stride', name: "Trophy-Taker's Stride", baseId: 'gryphon_boots', flavour: 'Five heads on the wall, and the boots still itch to walk.', noTrade: true,
    mods: [
      { affixId: 'movement_speed', ranges: [[25, 30]] },
      { affixId: 'flat_life', ranges: [[60, 80]] },
      { affixId: 'item_rarity', ranges: [[20, 30]] },
      { affixId: 'u_slam_reduction', ranges: [[20, 30]] },
    ],
    weight: 100,
  },
  {
    id: 'crown_of_the_unmade', name: 'Crown of the Unmade', baseId: 'sanctum_crown', flavour: 'Worn by no king, because every king who could wear it is gone.', noTrade: true,
    mods: [
      { affixId: 'u_life_more', ranges: [[6, 8]] },
      { affixId: 'all_res', ranges: [[15, 20]] },
      { affixId: 'chaos_res', ranges: [[20, 25]] },
      { affixId: 'cooldown_recovery', ranges: [[15, 20]] },
    ],
    weight: 100,
  },
  {
    id: 'journeymans_satchel', name: "Journeyman's Satchel", baseId: 'heavy_belt', flavour: 'Every pocket holds a tool, and every tool remembers the hand.', noTrade: true,
    mods: [
      { affixId: 'skill_speed', ranges: [[12, 15]] },
      { affixId: 'skill_xp', ranges: [[15, 20]] },
      { affixId: 'flat_life', ranges: [[40, 60]] },
      { affixId: 'flask_charges', ranges: [[20, 30]] },
    ],
    weight: 100,
  },
  {
    id: 'ironvow', name: 'Ironvow', baseId: 'titan_plate', flavour: 'One life, sworn once, kept to the end.', noTrade: true,
    mods: [
      { affixId: 'flat_life', ranges: [[100, 130]] },
      { affixId: 'u_life_more', ranges: [[8, 10]] },
      { affixId: 'u_armour_more', ranges: [[15, 20]] },
      { affixId: 'elem_taken', ranges: [[6, 8]] },
      { affixId: 'u_regen_pct', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'self_made', name: 'Self-Made', baseId: 'diamond_ring', flavour: 'No trade, no gift, no help. Only what you found.', noTrade: true,
    mods: [
      { affixId: 'all_attributes', ranges: [[12, 18]] },
      { affixId: 'item_rarity', ranges: [[25, 35]] },
      { affixId: 'inc_life', ranges: [[6, 10]] },
      { affixId: 'attack_speed', ranges: [[6, 8]] },
      { affixId: 'cast_speed', ranges: [[6, 8]] },
    ],
    weight: 100,
  },
  {
    id: 'old_way_grips', name: 'Grips of the Old Way', baseId: 'bladedancer_gloves', flavour: 'Before the crafts and the trades, there was a sword and a hand to hold it.', noTrade: true,
    mods: [
      { affixId: 'added_phys', ranges: [[8, 12], [16, 22]] },
      { affixId: 'attack_speed', ranges: [[12, 16]] },
      { affixId: 'crit_multi', ranges: [[20, 28]] },
      { affixId: 'flat_life', ranges: [[60, 80]] },
      { affixId: 'u_life_leech', values: [1] },
    ],
    weight: 100,
  },

  // ---------- Hard Bosses (docs/design/HARD_BOSSES.md) ----------
  {
    id: 'faultline', name: 'Faultline', baseId: 'colossus_maul', flavour: 'Hit the mountain where the mountain already wants to split.',
    mods: [
      { affixId: 'inc_phys', ranges: [[150, 200]] },
      { affixId: 'added_phys', ranges: [[24, 32], [48, 65]] },
      { affixId: 'flat_life', ranges: [[80, 110]] },
      { affixId: 'u_slam_reduction', ranges: [[20, 30]] },
      { affixId: 'u_tectonic_rupture', ranges: [[25, 35]] },
    ],
    weight: 100,
  },
  {
    id: 'last_hymn', name: 'Last Hymn', baseId: 'onyx_amulet', flavour: 'When the choir falls silent, the bell keeps ringing.',
    mods: [
      { affixId: 'spell_light', ranges: [[14, 18], [42, 55]] },
      { affixId: 'u_cast_speed', ranges: [[14, 20]] },
      { affixId: 'light_res', ranges: [[30, 45]] },
      { affixId: 'u_after_guard_damage', ranges: [[30, 45]] },
    ],
    weight: 100,
  },
  {
    id: 'riptide', name: 'Riptide', baseId: 'stagheart_boots', flavour: 'Step into the current and let it carry the blade.',
    mods: [
      { affixId: 'flat_evasion', ranges: [[200, 280]] },
      { affixId: 'movement_speed', ranges: [[20, 30]] },
      { affixId: 'cold_res', ranges: [[35, 50]] },
      { affixId: 'u_momentum_effect', ranges: [[30, 45]] },
      { affixId: 'u_chill_on_hit', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'twinned_crown', name: 'Twinned Crown', baseId: 'sanctum_crown', flavour: 'Two rulers, one circlet, neither willing to yield.',
    mods: [
      { affixId: 'flat_life', ranges: [[80, 110]] },
      { affixId: 'flat_es', ranges: [[60, 85]] },
      { affixId: 'fire_res', ranges: [[30, 45]] },
      { affixId: 'cold_res', ranges: [[30, 45]] },
      { affixId: 'u_repeat_more', ranges: [[16, 25]] },
    ],
    weight: 100,
  },
  {
    id: 'the_unwritten', name: 'The Unwritten', baseId: 'empyrean_regalia', flavour: 'No house, no crest, no oath left to break.',
    mods: [
      { affixId: 'flat_life', ranges: [[110, 150]] },
      { affixId: 'flat_es', ranges: [[80, 115]] },
      { affixId: 'all_attributes', ranges: [[20, 30]] },
      { affixId: 'all_res', ranges: [[16, 25]] },
      { affixId: 'u_life_more', ranges: [[10, 15]] },
      { affixId: 'u_unwritten_notable', ranges: [[1, 36]] },
    ],
    weight: 100,
  },

  // ---------- Uber Bosses (Pinnacle Encounters) ----------
  {
    id: 'mirrors_edge', name: "Mirror's Edge", baseId: 'wyrmlord_sword', flavour: 'You fought yourself at the end of the road, and kept the sharper half.',
    mods: [
      { affixId: 'inc_phys', ranges: [[180, 240]] },
      { affixId: 'added_phys', ranges: [[30, 42], [62, 84]] },
      { affixId: 'attack_speed', ranges: [[18, 26]] },
      { affixId: 'crit_multi', ranges: [[40, 55]] },
      { affixId: 'u_riposte_pct', ranges: [[55, 75]] },
      { affixId: 'u_mirror_twin', ranges: [[20, 30]] },
    ],
    weight: 100,
  },
  {
    id: 'exiles_covenant', name: "The First Exile's Covenant", baseId: 'onyx_amulet', flavour: 'Every path you walked was carved by the one who walked it first.',
    mods: [
      { affixId: 'all_attributes', ranges: [[25, 35]] },
      { affixId: 'all_res', ranges: [[18, 26]] },
      { affixId: 'u_life_more', ranges: [[12, 18]] },
      { affixId: 'u_mana_power', ranges: [[25, 35]] },
      { affixId: 'u_exile_echo', ranges: [[35, 50]] },
    ],
    weight: 100,
  },
  {
    id: 'architects_compass', name: "Architect's Compass", baseId: 'celestial_ward', flavour: 'Six acts, six ruins, one blueprint.',
    mods: [
      { affixId: 'flat_es', ranges: [[100, 145]] },
      { affixId: 'spell_fire', ranges: [[20, 28], [40, 56]] },
      { affixId: 'spell_light', ranges: [[15, 22], [50, 70]] },
      { affixId: 'cast_speed', ranges: [[15, 22]] },
      { affixId: 'spell_block', ranges: [[10, 15]] },
      { affixId: 'u_blueprint_ruin', values: [1] },
    ],
    weight: 100,
  },
  {
    id: 'ruinforged_mantle', name: 'Ruinforged Mantle', baseId: 'godforged_plate', flavour: 'Built from the load-bearing stones of a fallen empire.',
    mods: [
      { affixId: 'flat_life', ranges: [[130, 175]] },
      { affixId: 'u_armour_more', ranges: [[30, 45]] },
      { affixId: 'all_res', ranges: [[16, 25]] },
      { affixId: 'u_slam_reduction', ranges: [[25, 35]] },
      { affixId: 'u_armour_vs_elem', ranges: [[25, 35]] },
    ],
    weight: 100,
  },
  {
    id: 'void_crown', name: 'Crown of the Void Sovereign', baseId: 'oblivion_mask', flavour: 'Stare into the rift until the rift kneels.',
    mods: [
      { affixId: 'flat_life', ranges: [[95, 130]] },
      { affixId: 'flat_es', ranges: [[75, 105]] },
      { affixId: 'chaos_res', ranges: [[35, 50]] },
      { affixId: 'u_coup_pct', ranges: [[60, 85]] },
      { affixId: 'u_poison_pct', ranges: [[35, 50]] },
      { affixId: 'u_void_gaze', ranges: [[20, 30]] },
    ],
    weight: 100,
  },
  {
    id: 'sovereigns_grasp', name: "Sovereign's Grasp", baseId: 'oblivion_gloves', flavour: 'What the void touches, it keeps.',
    mods: [
      { affixId: 'flat_es', ranges: [[65, 90]] },
      { affixId: 'attack_speed', ranges: [[15, 22]] },
      { affixId: 'cast_speed', ranges: [[15, 22]] },
      { affixId: 'chaos_res', ranges: [[30, 45]] },
      { affixId: 'u_life_leech', ranges: [[3, 5]] },
      { affixId: 'u_void_touch', ranges: [[25, 35]] },
    ],
    weight: 100,
  },

  // ---------- 12 Ascendancy BIS Uniques (1 per Ascendancy) ----------
  {
    id: 'asc_ravager_plate', name: 'Bloodiron Carapace', baseId: 'godforged_plate', flavour: 'The deeper the wound, the louder the warcry.',
    mods: [
      { affixId: 'flat_life', ranges: [[110, 150]] },
      { affixId: 'u_rage_max', ranges: [[5, 8]] },
      { affixId: 'u_life_leech', ranges: [[3, 5]] },
      { affixId: 'u_asc_ravager', ranges: [[25, 35]] },
    ],
    weight: 100,
  },
  {
    id: 'asc_anvil_shield', name: 'Bastion of the Unmoved', baseId: 'godforged_tower_shield', flavour: 'Let the mountain strike the hammer.',
    mods: [
      { affixId: 'u_armour_more', ranges: [[25, 40]] },
      { affixId: 'block_chance', ranges: [[10, 15]] },
      { affixId: 'all_res', ranges: [[15, 22]] },
      { affixId: 'u_asc_anvil', ranges: [[25, 40]] },
    ],
    weight: 100,
  },
  {
    id: 'asc_longshot_bow', name: 'Horizon String', baseId: 'wildlord_greatbow', flavour: 'Nocked in one valley, buried in the next.',
    mods: [
      { affixId: 'inc_phys', ranges: [[150, 200]] },
      { affixId: 'crit_multi', ranges: [[35, 50]] },
      { affixId: 'u_momentum_max', ranges: [[3, 5]] },
      { affixId: 'u_asc_longshot', ranges: [[30, 45]] },
    ],
    weight: 100,
  },
  {
    id: 'asc_falconer_gloves', name: 'Skyhunter Talons', baseId: 'wildlord_grips', flavour: 'Two wings, one kill.',
    mods: [
      { affixId: 'flat_evasion', ranges: [[140, 190]] },
      { affixId: 'attack_speed', ranges: [[16, 24]] },
      { affixId: 'accuracy', ranges: [[180, 260]] },
      { affixId: 'u_asc_falconer', ranges: [[60, 80]] },
    ],
    weight: 100,
  },
  {
    id: 'asc_wellspring_focus', name: 'Font of the Astral Sea', baseId: 'celestial_ward', flavour: 'Drink from the tide between the stars.',
    mods: [
      { affixId: 'flat_es', ranges: [[90, 130]] },
      { affixId: 'flat_mana', ranges: [[100, 150]] },
      { affixId: 'u_mana_power', ranges: [[25, 35]] },
      { affixId: 'u_asc_wellspring', ranges: [[25, 35]] },
    ],
    weight: 100,
  },
  {
    id: 'asc_alchemist_belt', name: "Crucible's Cord", baseId: 'heavy_belt', flavour: 'Three vials of fire, frost, and lightning.',
    mods: [
      { affixId: 'flat_life', ranges: [[75, 105]] },
      { affixId: 'flask_charges', ranges: [[30, 45]] },
      { affixId: 'u_ailment_pct', ranges: [[25, 40]] },
      { affixId: 'u_asc_alchemist', ranges: [[30, 45]] },
    ],
    weight: 100,
  },
  {
    id: 'asc_matador_body', name: "Velvet Bullfighter's Coat", baseId: 'wyrmlord_hauberk', flavour: 'A step to the left, and the blade finds the heart.',
    mods: [
      { affixId: 'flat_life', ranges: [[90, 125]] },
      { affixId: 'u_riposte_pct', ranges: [[45, 65]] },
      { affixId: 'u_riposte_cooldown', ranges: [[30, 45]] },
      { affixId: 'u_asc_matador', ranges: [[30, 45]] },
    ],
    weight: 100,
  },
  {
    id: 'asc_vanguard_shield', name: 'Standard of the Iron Phalanx', baseId: 'wyrmlord_shield', flavour: 'Hold the line, and the line holds you.',
    mods: [
      { affixId: 'flat_life', ranges: [[85, 120]] },
      { affixId: 'block_chance', ranges: [[10, 15]] },
      { affixId: 'u_slam_reduction', ranges: [[20, 30]] },
      { affixId: 'u_asc_vanguard', ranges: [[25, 35]] },
    ],
    weight: 100,
  },
  {
    id: 'asc_flagellant_belt', name: 'Cord of the Seven Scourges', baseId: 'chain_belt', flavour: 'Each knot is a sin paid in advance.',
    mods: [
      { affixId: 'flat_life', ranges: [[95, 135]] },
      { affixId: 'u_nova_pct', ranges: [[35, 55]] },
      { affixId: 'u_nova_heal', ranges: [[30, 45]] },
      { affixId: 'u_asc_flagellant', ranges: [[30, 45]] },
    ],
    weight: 100,
  },
  {
    id: 'asc_lightkeeper_helm', name: 'Diadem of the Unbroken Dawn', baseId: 'empyrean_crown', flavour: 'No shadow falls where the beacon stands.',
    mods: [
      { affixId: 'flat_life', ranges: [[75, 105]] },
      { affixId: 'flat_es', ranges: [[65, 95]] },
      { affixId: 'all_res', ranges: [[16, 24]] },
      { affixId: 'u_asc_lightkeeper', ranges: [[25, 35]] },
    ],
    weight: 100,
  },
  {
    id: 'asc_headsman_helm', name: "The Executioner's Hood", baseId: 'oblivion_mask', flavour: 'The crowd holds its breath; the blade does not.',
    mods: [
      { affixId: 'inc_evasion', ranges: [[70, 95]] },
      { affixId: 'crit_multi', ranges: [[35, 50]] },
      { affixId: 'u_coup_pct', ranges: [[50, 75]] },
      { affixId: 'u_asc_headsman', ranges: [[30, 45]] },
    ],
    weight: 100,
  },
  {
    id: 'asc_plaguewright_dagger', name: 'Patient Zero', baseId: 'oblivion_fang', flavour: 'One scratch is a plague.',
    mods: [
      { affixId: 'inc_phys', ranges: [[130, 175]] },
      { affixId: 'attack_speed', ranges: [[16, 24]] },
      { affixId: 'u_poison_pct', ranges: [[40, 60]] },
      { affixId: 'u_asc_plaguewright', ranges: [[30, 45]] },
    ],
    weight: 100,
  },

  // ---------- build uniques: one for each way of fighting that had none (docs/BUILD_SUPPORT_PLAN.md) ----------
  {
    id: 'long_shout', name: 'The Long Shout', baseId: 'colossus_helm', flavour: 'One man, one mountain, and nowhere for the echo to go.',
    mods: [{ affixId: 'flat_life', ranges: [[80, 110]] }, { affixId: 'inc_armour', ranges: [[60, 85]] }, { affixId: 'u_warcry_effect', ranges: [[20, 30]] }, { affixId: 'u_warcry_boss', values: [1] }],
    weight: 60,
  },
  {
    id: 'coiled_fist', name: 'Coiled Fist', baseId: 'warbringer_gauntlets', flavour: 'It has been waiting to be opened.',
    mods: [{ affixId: 'attack_speed', ranges: [[10, 16]] }, { affixId: 'flat_life', ranges: [[60, 85]] }, { affixId: 'u_exerted_pct', ranges: [[40, 60]] }, { affixId: 'u_exertion_floor', values: [2] }, { affixId: 'u_exerted_bleeds', values: [1] }],
    weight: 60,
  },
  {
    id: 'sure_thing', name: 'Sure Thing', baseId: 'gryphon_longbow', flavour: 'Nobody bets against it twice.',
    mods: [{ affixId: 'inc_phys', ranges: [[140, 185]] }, { affixId: 'attack_speed', ranges: [[12, 18]] }, { affixId: 'crit_multi', ranges: [[30, 45]] }, { affixId: 'u_quickdraw_first', values: [1] }],
    weight: 60,
  },
  {
    id: 'sevenfold_brand', dropLevel: 66, name: 'Sevenfold Brand', baseId: 'diamond_ring', flavour: 'The scar moves when you are not looking.',
    mods: [{ affixId: 'flat_life', ranges: [[40, 60]] }, { affixId: 'all_res', ranges: [[10, 16]] }, { affixId: 'u_mark_pct', ranges: [[40, 60]] }, { affixId: 'u_mark_change', values: [1] }],
    weight: 60,
  },
  {
    id: 'patient_bell', dropLevel: 66, name: 'The Patient Bell', baseId: 'onyx_amulet', flavour: 'It rings once for each of you.',
    mods: [{ affixId: 'spell_damage', ranges: [[25, 40]] }, { affixId: 'u_doom_pct', ranges: [[30, 50]] }, { affixId: 'u_doom_rate', ranges: [[10, 18]] }, { affixId: 'u_doom_ring', ranges: [[60, 80]] }],
    weight: 60,
  },
  {
    id: 'open_vein', name: 'Open Vein', baseId: 'oracle_wand', flavour: 'It drinks first.',
    mods: [{ affixId: 'spell_damage', ranges: [[70, 95]] }, { affixId: 'cast_speed', ranges: [[14, 20]] }, { affixId: 'flat_life', ranges: [[40, 60]] }, { affixId: 'u_life_cost_spell', ranges: [[60, 90]] }],
    weight: 60,
  },
  {
    id: 'glass_rampart', name: 'Glass Rampart', baseId: 'sunforged_bulwark', flavour: 'It was never meant to be hit.',
    mods: [{ affixId: 'flat_life', ranges: [[70, 100]] }, { affixId: 'block_chance', ranges: [[8, 12]] }, { affixId: 'u_shield_effect', ranges: [[25, 40]] }, { affixId: 'u_glass_rampart', ranges: [[150, 220]] }],
    weight: 60,
  },
  {
    id: 'crown_of_the_muster', name: 'Crown of the Muster', baseId: 'eclipse_hood', flavour: 'Every banner answers to it, and no banner answers alone.',
    mods: [{ affixId: 'flat_es', ranges: [[55, 80]] }, { affixId: 'minion_life', ranges: [[40, 60]] }, { affixId: 'u_minion_pct', ranges: [[30, 45]] }, { affixId: 'u_minion_kinds', ranges: [[15, 22]] }],
    weight: 60,
  },
  {
    id: 'mutual_regard', dropLevel: 66, name: 'Mutual Regard', baseId: 'onyx_amulet', flavour: 'You know them now. They know you.',
    mods: [{ affixId: 'flat_es', ranges: [[40, 60]] }, { affixId: 'all_res', ranges: [[12, 18]] }, { affixId: 'cast_speed', ranges: [[8, 12]] }, { affixId: 'u_mutual_curse', ranges: [[60, 80]] }],
    weight: 60,
  },
  {
    id: 'shared_grief', dropLevel: 66, name: 'Shared Grief', baseId: 'iron_ring', flavour: 'Take some of it. There is plenty.',
    mods: [{ affixId: 'flat_life', ranges: [[50, 75]] }, { affixId: 'life_regen_pct', ranges: [[1, 1]] }, { affixId: 'u_thorns_pct', ranges: [[40, 60]] }, { affixId: 'u_shared_grief', ranges: [[60, 90]] }],
    weight: 60,
  },
  {
    id: 'candle_between_breaths', name: 'Candle Between Breaths', baseId: 'abyssal_raiment', flavour: 'It gutters. It does not go out.',
    mods: [{ affixId: 'inc_evasion_es', ranges: [[90, 120]] }, { affixId: 'all_res', ranges: [[14, 20]] }, { affixId: 'es_recharge', ranges: [[20, 30]] }, { affixId: 'u_candle_kills', ranges: [[6, 9]] }],
    weight: 60,
  },
  {
    id: 'cold_engine', dropLevel: 66, name: 'Cold Engine', baseId: 'heavy_belt', flavour: 'Vent it somewhere you dislike.',
    mods: [{ affixId: 'flat_life', ranges: [[60, 85]] }, { affixId: 'cold_res', ranges: [[25, 35]] }, { affixId: 'cooldown_recovery', ranges: [[8, 12]] }, { affixId: 'u_cold_engine', ranges: [[20, 30]] }],
    weight: 60,
  },
  {
    id: 'last_morsel', dropLevel: 66, name: 'Last Morsel', baseId: 'leather_belt', flavour: 'Too big to swallow. Keep chewing.',
    mods: [{ affixId: 'flat_life', ranges: [[70, 100]] }, { affixId: 'strength', ranges: [[25, 35]] }, { affixId: 'u_life_leech', ranges: [[1, 2]] }, { affixId: 'u_hunger_boss', values: [1] }],
    weight: 60,
  },
  {
    id: 'opened_door', name: 'Opened Door', baseId: 'eclipse_gloves', flavour: 'After you.',
    mods: [{ affixId: 'attack_speed', ranges: [[12, 18]] }, { affixId: 'cast_speed', ranges: [[12, 18]] }, { affixId: 'flat_life', ranges: [[50, 70]] }, { affixId: 'u_opened_door', values: [1] }],
    weight: 60,
  },
  {
    id: 'loaded_dice', dropLevel: 66, name: 'Loaded Dice', baseId: 'diamond_ring', flavour: 'Three elements, and a thumb on the scale.',
    mods: [{ affixId: 'inc_elem', ranges: [[25, 35]] }, { affixId: 'all_res', ranges: [[10, 16]] }, { affixId: 'crit_multi', ranges: [[15, 22]] }, { affixId: 'u_loaded_dice', ranges: [[50, 70]] }],
    weight: 60,
  },
  {
    id: 'mountainblood', name: 'Mountainblood', baseId: 'titan_gauntlets', flavour: 'It runs slow, and it does not stop.',
    mods: [{ affixId: 'flat_life', ranges: [[60, 85]] }, { affixId: 'strength', ranges: [[35, 50]] }, { affixId: 'u_str_damage', ranges: [[1, 2]] }],
    weight: 60,
  },
  {
    id: 'hawkweight', name: 'Hawkweight', baseId: 'stagheart_bow', flavour: 'Lighter than the arrow.',
    mods: [{ affixId: 'inc_phys', ranges: [[140, 185]] }, { affixId: 'dexterity', ranges: [[35, 50]] }, { affixId: 'crit_chance', ranges: [[25, 35]] }, { affixId: 'u_dex_crit', ranges: [[2, 3]] }],
    weight: 60,
  },
  {
    id: 'thinking_stone', name: 'Thinking Stone', baseId: 'astral_wand', flavour: 'It had already decided.',
    mods: [{ affixId: 'spell_damage', ranges: [[70, 95]] }, { affixId: 'intelligence', ranges: [[35, 50]] }, { affixId: 'cast_speed', ranges: [[10, 15]] }, { affixId: 'u_int_spell', ranges: [[1, 2]] }],
    weight: 60,
  },
  {
    id: 'threefold_cord', name: 'Threefold Cord', baseId: 'simplex_amulet', flavour: 'It is not quickly broken.',
    mods: [{ affixId: 'all_attributes', ranges: [[25, 35]] }, { affixId: 'flat_life', ranges: [[40, 60]] }, { affixId: 'u_lowest_attr', ranges: [[4, 6]] }],
    weight: 60,
  },
  {
    id: 'storms_landlord', name: 'Storm’s Landlord', baseId: 'astral_staff', flavour: 'The weather pays rent here.',
    mods: [{ affixId: 'spell_damage', ranges: [[90, 125]] }, { affixId: 'cast_speed', ranges: [[14, 20]] }, { affixId: 'u_storm_pct', ranges: [[40, 60]] }, { affixId: 'u_storm_linger', values: [1] }],
    weight: 60,
  },
  {
    id: 'writ_of_succession', name: 'Writ of Succession', baseId: 'celestial_wand', flavour: 'Signed by each of the heirs, in a different ink.',
    mods: [{ affixId: 'spell_damage', ranges: [[80, 105]] }, { affixId: 'cooldown_recovery', ranges: [[10, 15]] }, { affixId: 'flat_mana', ranges: [[60, 90]] }, { affixId: 'u_decree_elements', ranges: [[8, 12]] }],
    weight: 60,
  },
  {
    id: 'reckoner', name: 'Reckoner', baseId: 'slayer_sabre', flavour: 'It has never had to be swung a second time.',
    mods: [{ affixId: 'inc_phys', ranges: [[140, 185]] }, { affixId: 'attack_speed', ranges: [[14, 20]] }, { affixId: 'accuracy', ranges: [[250, 350]] }, { affixId: 'u_accuracy_crit', ranges: [[2, 3]] }],
    weight: 60,
  },
  {
    id: 'skybound_jess', name: 'Skybound Jess', baseId: 'gryphon_hood', flavour: 'Two perches. One has always been empty.',
    mods: [{ affixId: 'flat_evasion', ranges: [[110, 150]] }, { affixId: 'flat_life', ranges: [[60, 85]] }, { affixId: 'u_momentum_effect', ranges: [[15, 25]] }, { affixId: 'u_second_hawk', values: [1] }],
    weight: 60,
  },
  {
    id: 'deep_pocket', dropLevel: 66, name: 'Deep Pocket', baseId: 'iron_ring', flavour: 'There is always a little more room.',
    mods: [{ affixId: 'item_rarity', ranges: [[30, 45]] }, { affixId: 'flat_life', ranges: [[40, 60]] }, { affixId: 'all_res', ranges: [[8, 14]] }, { affixId: 'u_rarity_damage', ranges: [[2, 3]] }],
    weight: 60,
  },

  // ---------- 2 Uniques per Life Skill (20 new + Miners Lament & Herbalists Sash = 22) ----------
  // Mining (2nd item alongside Miner's Lament)
  {
    id: 'delvers_lantern', name: "Delver's Lantern", baseId: 'runic_ward', flavour: 'Burns blue when a rich seam is near.',
    mods: [
      { affixId: 'flat_es', ranges: [[25, 40]] },
      { affixId: 'light_res', ranges: [[20, 30]] },
      { affixId: 'u_mining_yield', ranges: [[15, 25]] },
      { affixId: 'u_mining_rare', ranges: [[10, 18]] },
      { affixId: 'u_mining_double', ranges: [[8, 12]] },
      { affixId: 'u_motherlode', values: [1] },
    ],
    weight: 100,
  },
  // Woodcutting (2 items)
  {
    id: 'fellers_hatchet', name: "Feller's Ironbite", baseId: 'felling_axe', flavour: 'Fells the oak on the second swing.',
    mods: [
      { affixId: 'inc_phys', ranges: [[45, 70]] },
      { affixId: 'u_woodcutting_speed', ranges: [[15, 25]] },
      { affixId: 'u_woodcutting_yield', ranges: [[15, 25]] },
    ],
    weight: 100,
  },
  {
    id: 'heartwood_mantle', name: 'Heartwood Mantle', baseId: 'woodsman_jerkin', flavour: 'Still smells of sap and rain.',
    mods: [
      { affixId: 'flat_life', ranges: [[35, 55]] },
      { affixId: 'cold_res', ranges: [[20, 30]] },
      { affixId: 'u_woodcutting_rare', ranges: [[12, 20]] },
      { affixId: 'u_woodcutting_double', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  // Harvesting (2nd item alongside Herbalist's Sash)
  {
    id: 'bloomwarden_gloves', name: "Bloomwarden's Mitts", baseId: 'woodsman_gloves', flavour: 'Never bruises the petal.',
    mods: [
      { affixId: 'flat_life', ranges: [[25, 40]] },
      { affixId: 'u_harvesting_speed', ranges: [[15, 25]] },
      { affixId: 'u_harvesting_double', ranges: [[10, 16]] },
    ],
    weight: 100,
  },
  // Thieving (2 items)
  {
    id: 'cutpurses_cloak', name: "Cutpurse's Cloak", baseId: 'shade_garb', flavour: 'Twelve inside pockets, none of them yours.',
    mods: [
      { affixId: 'flat_evasion', ranges: [[60, 90]] },
      { affixId: 'u_thieving_speed', ranges: [[15, 25]] },
      { affixId: 'u_thieving_yield', ranges: [[15, 25]] },
    ],
    weight: 100,
  },
  {
    id: 'lockpicks_ring', name: "Tumbler's Band", baseId: 'iron_ring', flavour: 'Listen for the third click.',
    mods: [
      { affixId: 'dexterity', ranges: [[12, 20]] },
      { affixId: 'u_thieving_rare', ranges: [[12, 20]] },
      { affixId: 'u_thieving_double', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  // Archaeology (2 items)
  {
    id: 'surveyors_monocle', name: "Surveyor's Monocle", baseId: 'conjurer_hat', flavour: 'Reads dust the way others read ink.',
    mods: [
      { affixId: 'flat_es', ranges: [[25, 40]] },
      { affixId: 'u_archaeology_speed', ranges: [[15, 25]] },
      { affixId: 'u_archaeology_rare', ranges: [[12, 20]] },
    ],
    weight: 100,
  },
  {
    id: 'excavators_trowel', name: "Relicseeker's Blade", baseId: 'glinting_dagger', flavour: 'Scrape gently; empires are brittle.',
    mods: [
      { affixId: 'crit_chance', ranges: [[15, 25]] },
      { affixId: 'u_archaeology_yield', ranges: [[15, 25]] },
      { affixId: 'u_archaeology_double', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  // Smithing (2 items)
  {
    id: 'forgemasters_apron', name: "Forgemaster's Apron", baseId: 'blackened_cuirass', flavour: 'Scorched by a thousand quenching tubs.',
    mods: [
      { affixId: 'flat_armour', ranges: [[60, 90]] },
      { affixId: 'fire_res', ranges: [[25, 35]] },
      { affixId: 'u_smithing_speed', ranges: [[15, 25]] },
      { affixId: 'u_smithing_save', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  {
    id: 'slagborn_gauntlets', name: 'Slagborn Grips', baseId: 'steel_gauntlets', flavour: 'Can hold white-hot iron barehanded.',
    mods: [
      { affixId: 'strength', ranges: [[15, 25]] },
      { affixId: 'fire_res', ranges: [[20, 30]] },
      { affixId: 'u_smithing_quality', ranges: [[15, 25]] },
      { affixId: 'u_smithing_extra', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  // Alchemy (2 items)
  {
    id: 'apothecaries_gloves', name: "Apothecary's Stained Gloves", baseId: 'silk_gloves', flavour: 'Purple on the thumb, gold on the palm.',
    mods: [
      { affixId: 'flat_es', ranges: [[20, 35]] },
      { affixId: 'u_alchemy_speed', ranges: [[15, 25]] },
      { affixId: 'u_alchemy_save', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  {
    id: 'transmuters_pendant', name: "Alembic's Heart", baseId: 'amber_amulet', flavour: 'Distilled thrice and sealed in glass.',
    mods: [
      { affixId: 'intelligence', ranges: [[15, 25]] },
      { affixId: 'flask_charges', ranges: [[15, 25]] },
      { affixId: 'u_alchemy_quality', ranges: [[15, 25]] },
      { affixId: 'u_alchemy_extra', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  // Gemcutting (2 items)
  {
    id: 'lapidarys_loupe', name: "Lapidary's Crown", baseId: 'acolyte_hood', flavour: 'Finds the flaw before the chisel touches stone.',
    mods: [
      { affixId: 'flat_es', ranges: [[20, 35]] },
      { affixId: 'u_gemcutting_speed', ranges: [[15, 25]] },
      { affixId: 'u_gemcutting_quality', ranges: [[15, 25]] },
    ],
    weight: 100,
  },
  {
    id: 'facet_chisels', name: 'Prism-Cutter Grips', baseId: 'wayfarer_wraps', flavour: 'Sixty-four facets, not one a hair off.',
    mods: [
      { affixId: 'dexterity', ranges: [[15, 25]] },
      { affixId: 'u_gemcutting_save', ranges: [[8, 14]] },
      { affixId: 'u_gemcutting_extra', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  // Runecarving (2 items)
  {
    id: 'runesmiths_chisel', name: "Runesmith's Sceptre", baseId: 'iron_sceptre', flavour: 'Carves the old tongue into cold stone.',
    mods: [
      { affixId: 'inc_elem', ranges: [[20, 30]] },
      { affixId: 'u_runecarving_speed', ranges: [[15, 25]] },
      { affixId: 'u_runecarving_quality', ranges: [[15, 25]] },
    ],
    weight: 100,
  },
  {
    id: 'scriptweaver_wraps', name: 'Scriptweaver Wraps', baseId: 'acolyte_gloves', flavour: 'The ink glows when the glyph is true.',
    mods: [
      { affixId: 'flat_mana', ranges: [[25, 40]] },
      { affixId: 'u_runecarving_save', ranges: [[8, 14]] },
      { affixId: 'u_runecarving_extra', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  // Cooking (2 items)
  {
    id: 'chefs_toque', name: 'Crown of the High Kitchen', baseId: 'linen_hood', flavour: 'None leaves the table hungry.',
    mods: [
      { affixId: 'flat_life', ranges: [[30, 50]] },
      { affixId: 'u_cooking_speed', ranges: [[15, 25]] },
      { affixId: 'u_cooking_quality', ranges: [[15, 25]] },
    ],
    weight: 100,
  },
  {
    id: 'hearthfire_ladle', name: 'Hearthfire Sceptre', baseId: 'bone_sceptre', flavour: 'Simmered since the First Age.',
    mods: [
      { affixId: 'fire_res', ranges: [[20, 30]] },
      { affixId: 'u_cooking_save', ranges: [[8, 14]] },
      { affixId: 'u_cooking_extra', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  // Cartography (2 items)
  {
    id: 'navigators_sextant', name: "Navigator's Ward", baseId: 'spirit_shield', flavour: 'Measures the angle between here and nowhere.',
    mods: [
      { affixId: 'flat_es', ranges: [[25, 40]] },
      { affixId: 'u_cartography_speed', ranges: [[15, 25]] },
      { affixId: 'u_cartography_quality', ranges: [[15, 25]] },
    ],
    weight: 100,
  },
  {
    id: 'wayfinders_boots', name: "Chartmaker's Stride", baseId: 'wayfarer_boots', flavour: 'Every league walked is a league drawn.',
    mods: [
      { affixId: 'movement_speed', ranges: [[15, 20]] },
      { affixId: 'u_cartography_save', ranges: [[8, 14]] },
      { affixId: 'u_cartography_extra', ranges: [[8, 14]] },
    ],
    weight: 100,
  },

  // ---------- 1 Set of General Life Skill Uniques (6-Piece Master Artisan's Regalia) ----------
  {
    id: 'artisan_tool', name: "Guildmaster's Gavel", baseId: 'studded_mace', flavour: 'One strike opens the guildhall.',
    mods: [
      { affixId: 'skill_speed', ranges: [[15, 22]] },
      { affixId: 'skill_xp', ranges: [[12, 18]] },
      { affixId: 'u_all_save', ranges: [[6, 10]] },
    ],
    weight: 100,
  },
  {
    id: 'artisan_helm', name: "Guildmaster's Visor", baseId: 'crusader_helm', flavour: 'Clear eyes for fine work.',
    mods: [
      { affixId: 'skill_xp', ranges: [[15, 25]] },
      { affixId: 'u_all_rare', ranges: [[10, 16]] },
      { affixId: 'u_all_quality', ranges: [[10, 16]] },
    ],
    weight: 100,
  },
  {
    id: 'artisan_body', name: "Guildmaster's Coat", baseId: 'ringmail_hauberk', flavour: 'Worn by seven masters of the bench.',
    mods: [
      { affixId: 'flat_life', ranges: [[45, 65]] },
      { affixId: 'skill_speed', ranges: [[12, 18]] },
      { affixId: 'u_all_yield', ranges: [[12, 20]] },
      { affixId: 'u_all_extra', ranges: [[6, 10]] },
      { affixId: 'u_input_save', ranges: [[8, 14]] },
    ],
    weight: 100,
  },
  {
    id: 'artisan_gloves', name: "Guildmaster's Dexterous Grips", baseId: 'ringmail_gloves', flavour: 'Steady hands never waste a grain.',
    mods: [
      { affixId: 'skill_speed', ranges: [[14, 20]] },
      { affixId: 'u_all_save', ranges: [[8, 12]] },
      { affixId: 'u_all_double', ranges: [[6, 10]] },
    ],
    weight: 100,
  },
  {
    id: 'artisan_boots', name: "Guildmaster's Sabatons", baseId: 'ringmail_boots', flavour: 'From quarry to forge without pause.',
    mods: [
      { affixId: 'movement_speed', ranges: [[15, 22]] },
      { affixId: 'skill_speed', ranges: [[10, 16]] },
      { affixId: 'u_all_yield', ranges: [[10, 16]] },
    ],
    weight: 100,
  },
  {
    id: 'artisan_ring', name: 'Signet of the Guild', baseId: 'iron_ring', flavour: 'Stamped in wax, honoured in every workshop.',
    mods: [
      { affixId: 'skill_xp', ranges: [[12, 20]] },
      { affixId: 'u_all_yield', ranges: [[8, 14]] },
      { affixId: 'u_all_quality', ranges: [[8, 14]] },
    ],
    weight: 100,
  },

  // ---------- 1 Set of General Leveling Uniques (6-Piece Wanderer's Heirloom Set, reqLevel 1) ----------
  {
    id: 'leveling_weapon', name: "Wanderer's Edge", baseId: 'rusted_sword', flavour: 'Light in the hand, eager for the road.',
    mods: [
      { affixId: 'added_phys', ranges: [[6, 10], [14, 20]] },
      { affixId: 'added_fire', ranges: [[5, 8], [11, 16]] },
      { affixId: 'attack_speed', ranges: [[15, 22]] },
      { affixId: 'u_cast_speed', ranges: [[15, 22]] },
      { affixId: 'u_char_xp', ranges: [[10, 15]] },
    ],
    weight: 100,
  },
  {
    id: 'leveling_helm', name: "Wanderer's Crest", baseId: 'iron_hat', flavour: 'Keeps the rain and the arrows off.',
    mods: [
      { affixId: 'flat_life', ranges: [[30, 45]] },
      { affixId: 'all_attributes', ranges: [[10, 16]] },
      { affixId: 'all_res', ranges: [[12, 18]] },
      { affixId: 'u_char_xp', ranges: [[10, 15]] },
    ],
    weight: 100,
  },
  {
    id: 'leveling_body', name: 'Tabula of the Dawn', baseId: 'simple_robe', flavour: 'Clean cloth waiting for a story.',
    mods: [
      { affixId: 'flat_life', ranges: [[40, 60]] },
      { affixId: 'all_attributes', ranges: [[15, 25]] },
      { affixId: 'all_res', ranges: [[15, 20]] },
      { affixId: 'u_mana_cost_red', ranges: [[25, 35]] },
      { affixId: 'u_char_xp', ranges: [[15, 25]] },
    ],
    weight: 100,
  },
  {
    id: 'leveling_gloves', name: "Wanderer's Grips", baseId: 'rawhide_gloves', flavour: 'Broken in on the first mile.',
    mods: [
      { affixId: 'added_phys', ranges: [[3, 5], [7, 11]] },
      { affixId: 'attack_speed', ranges: [[12, 18]] },
      { affixId: 'u_cast_speed', ranges: [[12, 18]] },
      { affixId: 'u_life_leech', ranges: [[2, 3]] },
    ],
    weight: 100,
  },
  {
    id: 'leveling_boots', name: 'Seven-League Treads', baseId: 'leather_boots', flavour: 'Every stride is three.',
    mods: [
      { affixId: 'flat_life', ranges: [[25, 40]] },
      { affixId: 'movement_speed', ranges: [[25, 35]] },
      { affixId: 'all_res', ranges: [[10, 15]] },
      { affixId: 'u_char_xp', ranges: [[10, 15]] },
    ],
    weight: 100,
  },
  {
    id: 'leveling_ring', name: "Pathfinder's Loop", baseId: 'iron_ring', flavour: 'Always points home.',
    mods: [
      { affixId: 'all_attributes', ranges: [[10, 16]] },
      { affixId: 'life_regen', ranges: [[4, 8]] },
      { affixId: 'mana_regen', ranges: [[25, 40]] },
      { affixId: 'u_mana_cost_red', ranges: [[15, 25]] },
      { affixId: 'u_char_xp', ranges: [[10, 15]] },
    ],
    weight: 100,
  },

  // ---------- Gold-Drop Uniques (2 new + Gull's Eye = 3 total) ----------
  {
    id: 'merchants_signet', name: "Coinlord's Signet", baseId: 'diamond_ring', flavour: 'Gold calls to gold.',
    mods: [
      { affixId: 'crit_multi', ranges: [[20, 30]] },
      { affixId: 'item_rarity', ranges: [[20, 30]] },
      { affixId: 'u_gold_find', ranges: [[40, 60]] },
    ],
    weight: 100,
  },
  {
    id: 'greeds_vault', name: 'Coffer-Plate of Avarice', baseId: 'warlord_plate', flavour: 'Lined with velvet and lead.',
    mods: [
      { affixId: 'flat_life', ranges: [[70, 100]] },
      { affixId: 'inc_armour', ranges: [[60, 90]] },
      { affixId: 'all_res', ranges: [[12, 18]] },
      { affixId: 'item_rarity', ranges: [[25, 40]] },
      { affixId: 'u_gold_find', ranges: [[65, 100]] },
    ],
    weight: 100,
  },
];

UNIQUES.push(
  { id: 'woundmaker', name: 'Woundmaker', baseId: 'overhaul_great_axe', projectSource: 'Retired masterwork, no longer made',
    flavour: 'The wound remembers every blow.', mods: [{ affixId: 'u_woundmaker', values: [1] }] },
  { id: 'winters_pyre', name: "Winter's Pyre", baseId: 'seraph_staff', projectSource: 'Retired masterwork, no longer made',
    flavour: 'Even the coldest memory can burn.', mods: [{ affixId: 'u_winters_pyre', values: [1] }] },
  { id: 'the_homecoming', name: 'The Homecoming', baseId: 'manticore_greatbow', projectSource: 'Retired masterwork, no longer made',
    flavour: 'An arrow always knows the way back.', mods: [{ affixId: 'u_homecoming', values: [1] }] },
  { id: 'borrowed_tomorrow', name: 'Borrowed Tomorrow', baseId: 'overhaul_treasury_amulet', projectSource: 'Retired masterwork, no longer made',
    flavour: 'Every second bought on credit comes due.', mods: [{ affixId: 'u_borrowed_tomorrow', values: [1] }] },
  { id: 'the_second_heresy', name: 'The Second Heresy', baseId: 'overhaul_plain_ring', projectSource: 'Retired masterwork, no longer made',
    flavour: 'One sin is a mistake. Two is a doctrine.', mods: [{ affixId: 'u_second_heresy', values: [1] }] },
  { id: 'worldheart', name: 'Worldheart', baseId: 'overhaul_plain_belt', projectSource: 'Retired masterwork, no longer made',
    flavour: 'Beneath every mountain, something is still beating.', mods: [{ affixId: 'u_worldheart', values: [1] }] },
  { id: 'the_sum_of_all_things', name: 'The Sum of All Things', baseId: 'overhaul_plain_amulet', projectSource: 'Retired masterwork, no longer made',
    flavour: 'Everything you ever made, weighed at once.', mods: [{ affixId: 'u_sum_of_all', ranges: [[1, 200]] }] },
  { id: 'the_buried_grudge', name: 'The Buried Grudge', baseId: 'sunforged_bulwark', projectSource: 'Retired masterwork, no longer made',
    flavour: 'The stone breaks before it bends, and remembers what broke it.', mods: [{ affixId: 'u_the_buried_grudge', values: [1] }] },
  { id: 'debt_of_stone', name: 'Debt of Stone', baseId: 'sunforged_plate', projectSource: 'Retired masterwork, no longer made',
    flavour: 'The earth takes what it gave, grain by grain.', mods: [{ affixId: 'u_debt_of_stone', values: [1] }] },
  { id: 'hands_forgotten_choir', name: 'Hands of the Forgotten Choir', baseId: 'seraph_gloves', projectSource: 'Retired masterwork, no longer made',
    flavour: 'Their voices sing what the hands can no longer speak.', mods: [{ affixId: 'u_hands_forgotten_choir', values: [1] }] },
  { id: 'hollow_circuit', name: 'Hollow Circuit', baseId: 'diamond_ring', projectSource: 'Retired masterwork, no longer made',
    flavour: 'The current flows where thought once lingered.', mods: [{ affixId: 'u_hollow_circuit', values: [1] }] },
);

export function uniqueDef(id: string): UniqueDef {
  const u = UNIQUES.find((x) => x.id === id);
  if (!u) throw new Error(`Unknown unique ${id}`);
  return u;
}
