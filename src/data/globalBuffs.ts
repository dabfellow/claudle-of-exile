import type { SkillId, Stats } from '../engine/types';

export const GLOBAL_BUFF_LEVELS = [10, 30, 50, 70, 90, 99] as const;

export interface GlobalBuffTier {
  level: number;
  label: string;
  stats: Partial<Stats>;
}

export const GLOBAL_SKILL_BUFFS: Partial<Record<SkillId, GlobalBuffTier[]>> = {
  mining: [
    { level: 10, label: '+5 Armour', stats: { armour: 5 } },
    { level: 30, label: '+2% Armour', stats: { armourPct: 2 } },
    { level: 50, label: '+15 Armour', stats: { armour: 15 } },
    { level: 70, label: '+3% Armour', stats: { armourPct: 3 } },
    { level: 90, label: '+30 Armour', stats: { armour: 30 } },
    { level: 99, label: '+5% Armour, +5% Physical Damage', stats: { armourPct: 5, physPct: 5 } },
  ],
  woodcutting: [
    { level: 10, label: '+5 Evasion', stats: { evasion: 5 } },
    { level: 30, label: '+2% Evasion', stats: { evasionPct: 2 } },
    { level: 50, label: '+15 Evasion', stats: { evasion: 15 } },
    { level: 70, label: '+3% Evasion', stats: { evasionPct: 3 } },
    { level: 90, label: '+30 Evasion', stats: { evasion: 30 } },
    { level: 99, label: '+5% Evasion, +3% Attack & Cast Speed', stats: { evasionPct: 5, attackSpeedPct: 3, castSpeedPct: 3 } },
  ],
  harvesting: [
    { level: 10, label: '+5 Life', stats: { life: 5 } },
    { level: 30, label: '+1 Life Regen', stats: { lifeRegen: 1 } },
    { level: 50, label: '+15 Life', stats: { life: 15 } },
    { level: 70, label: '+2% Life', stats: { lifePct: 2 } },
    { level: 90, label: '+25 Life', stats: { life: 25 } },
    { level: 99, label: '+4% Life, +0.5% Life Regen', stats: { lifePct: 4, lifeRegenPct: 0.5 } },
  ],
  thieving: [
    { level: 10, label: '+2% Gold Find', stats: { goldFind: 2 } },
    { level: 30, label: '+2% Crit Chance', stats: { critChancePct: 2 } },
    { level: 50, label: '+4% Gold Find', stats: { goldFind: 4 } },
    { level: 70, label: '+4% Crit Multiplier', stats: { critMulti: 4 } },
    { level: 90, label: '+6% Gold Find', stats: { goldFind: 6 } },
    { level: 99, label: '+8% Gold Find, +5% Crit Chance', stats: { goldFind: 8, critChancePct: 5 } },
  ],
  archaeology: [
    { level: 10, label: '+2% Item Rarity', stats: { itemRarity: 2 } },
    { level: 30, label: '+2% All Elemental Res', stats: { allRes: 2 } },
    { level: 50, label: '+4% Item Rarity', stats: { itemRarity: 4 } },
    { level: 70, label: '+3% All Elemental Res', stats: { allRes: 3 } },
    { level: 90, label: '+6% Item Rarity', stats: { itemRarity: 6 } },
    { level: 99, label: '+8% Item Rarity, +4% All Elemental Res', stats: { itemRarity: 8, allRes: 4 } },
  ],
  smelting: [
    { level: 10, label: '+2% Fire Res', stats: { fireRes: 2 } },
    { level: 30, label: '+10 Armour', stats: { armour: 10 } },
    { level: 50, label: '+4% Fire Res', stats: { fireRes: 4 } },
    { level: 70, label: '+3% Armour', stats: { armourPct: 3 } },
    { level: 90, label: '+6% Fire Res', stats: { fireRes: 6 } },
    { level: 99, label: '+5% Physical Damage, +4% All Elemental Res', stats: { physPct: 5, allRes: 4 } },
  ],
  smithing: [
    { level: 10, label: '+2% Physical Damage', stats: { physPct: 2 } },
    { level: 30, label: '+1–2 Physical Damage', stats: { physMin: 1, physMax: 2 } },
    { level: 50, label: '+3% Armour', stats: { armourPct: 3 } },
    { level: 70, label: '+3% Physical Damage', stats: { physPct: 3 } },
    { level: 90, label: '+5% Armour', stats: { armourPct: 5 } },
    { level: 99, label: '+6% Physical Damage, +5% Melee Damage', stats: { physPct: 6, meleePct: 5 } },
  ],
  woodcrafting: [
    { level: 10, label: '+2% Elemental Damage', stats: { elemPct: 2 } },
    { level: 30, label: '+1% Attack & Cast Speed', stats: { attackSpeedPct: 1, castSpeedPct: 1 } },
    { level: 50, label: '+3% Evasion', stats: { evasionPct: 3 } },
    { level: 70, label: '+2% Attack & Cast Speed', stats: { attackSpeedPct: 2, castSpeedPct: 2 } },
    { level: 90, label: '+5% Evasion', stats: { evasionPct: 5 } },
    { level: 99, label: '+5% Elemental Damage, +3% Move Speed', stats: { elemPct: 5, moveSpeedPct: 3 } },
  ],
  alchemy: [
    { level: 10, label: '+2% Flask Effect', stats: { flaskEffect: 2 } },
    { level: 30, label: '+3% Flask Effect', stats: { flaskEffect: 3 } },
    { level: 50, label: '+3% Chaos Res', stats: { chaosRes: 3 } },
    { level: 70, label: '+5% Flask Effect', stats: { flaskEffect: 5 } },
    { level: 90, label: '+5% Chaos Res', stats: { chaosRes: 5 } },
    { level: 99, label: '+8% Flask Effect, +8% Chaos Res', stats: { flaskEffect: 8, chaosRes: 8 } },
  ],
  gemcutting: [
    { level: 10, label: '+2% Crit Chance', stats: { critChancePct: 2 } },
    { level: 30, label: '+3% Crit Multiplier', stats: { critMulti: 3 } },
    { level: 50, label: '+3% Energy Shield', stats: { energyShieldPct: 3 } },
    { level: 70, label: '+5% Crit Multiplier', stats: { critMulti: 5 } },
    { level: 90, label: '+5% Energy Shield', stats: { energyShieldPct: 5 } },
    { level: 99, label: '+8% Crit Multiplier, +5% Spell Damage', stats: { critMulti: 8, spellPct: 5 } },
  ],
  cartography: [
    { level: 10, label: '+2% Item Rarity', stats: { itemRarity: 2 } },
    { level: 30, label: '+2% Boss Damage', stats: { bossDamagePct: 2 } },
    { level: 50, label: '+3% Item Rarity', stats: { itemRarity: 3 } },
    { level: 70, label: '+4% Boss Damage', stats: { bossDamagePct: 4 } },
    { level: 90, label: '+5% Item Rarity', stats: { itemRarity: 5 } },
    { level: 99, label: '+8% Item Rarity, +6% Boss Damage', stats: { itemRarity: 8, bossDamagePct: 6 } },
  ],
  astrology: [
    { level: 10, label: '+2% Mana Regen', stats: { manaRegenPct: 2 } },
    { level: 30, label: '+2% Elemental Damage', stats: { elemPct: 2 } },
    { level: 50, label: '+4% Mana Regen', stats: { manaRegenPct: 4 } },
    { level: 70, label: '+3% Elemental Damage', stats: { elemPct: 3 } },
    { level: 90, label: '+6% Mana Regen', stats: { manaRegenPct: 6 } },
    { level: 99, label: '+5% Elemental Damage, +3% Character XP', stats: { elemPct: 5, charXp: 3 } },
  ],
  fishing: [
    { level: 10, label: '+2% Cold Res', stats: { coldRes: 2 } },
    { level: 30, label: '+5% Mana Regen', stats: { manaRegenPct: 5 } },
    { level: 50, label: '+4% Cold Res', stats: { coldRes: 4 } },
    { level: 70, label: '+2% Life', stats: { lifePct: 2 } },
    { level: 90, label: '+6% Cold Res', stats: { coldRes: 6 } },
    { level: 99, label: '+5% Life, +5% Cold Res', stats: { lifePct: 5, coldRes: 5 } },
  ],
};
