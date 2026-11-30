import type { Stats } from '../engine/types';

export type PrepSlotKind = 'provision' | 'elixir' | 'talisman';

export type PrepRuleCondition = 'always' | 'boss' | 'maps' | 'act5_plus';

export const PREP_SLOTS: PrepSlotKind[] = ['provision', 'elixir', 'talisman'];

export const PREP_SLOT_LABELS: Record<PrepSlotKind, string> = {
  provision: 'Provision',
  elixir: 'Elixir / Oil',
  talisman: 'Polish / Talisman',
};

export const PREP_RULE_LABELS: Record<PrepRuleCondition, string> = {
  always: 'Always in combat',
  boss: 'Boss fights',
  maps: 'Maps & arenas',
  act5_plus: 'Act 5+ & Maps',
};

/** Number of manual Prep activations required before auto-consume rules unlock. */
export const PREP_MANUAL_UNLOCK_USES = 3;

export interface PrepDef {
  id: string;
  slot: PrepSlotKind;
  name: string;
  desc: string;
  durationMs: number;
  color: string;
  stats: Partial<Stats>;
}

const MIN = 60_000;

export const PREP_ITEMS: PrepDef[] = [
  // Provision slot (sustained recovery, life, XP, gold)
  {
    id: 'prep_trail_rations',
    slot: 'provision',
    name: "Wayfarer's Rations",
    desc: '30m: +25 Life, +3 Life Regen, +5% Character XP.',
    durationMs: 30 * MIN,
    color: '#d9a45a',
    stats: { life: 25, lifeRegen: 3, charXp: 5 },
  },
  {
    id: 'prep_hearth_tonic',
    slot: 'provision',
    name: 'Hearthstone Draught',
    desc: '45m: +6% Life, +1.5% Life Regen, +20% Mana Regen.',
    durationMs: 45 * MIN,
    color: '#e28b5a',
    stats: { lifePct: 6, lifeRegenPct: 1.5, manaRegenPct: 20 },
  },
  {
    id: 'prep_ironbark_broth',
    slot: 'provision',
    name: 'Ironbark Infusion',
    desc: '45m: +10% Life, +2% Life Regen, +12% Gold Find, +8% Character XP.',
    durationMs: 45 * MIN,
    color: '#7ab872',
    stats: { lifePct: 10, lifeRegenPct: 2, goldFind: 12, charXp: 8 },
  },
  {
    id: 'prep_sovereign_feast',
    slot: 'provision',
    name: "Sovereign's Feast",
    desc: '60m: +14% Life, +2.5% Life Regen, +35% Mana Regen, +15% Item Rarity.',
    durationMs: 60 * MIN,
    color: '#e8c25a',
    stats: { lifePct: 14, lifeRegenPct: 2.5, manaRegenPct: 35, itemRarity: 15 },
  },

  // Elixir / Oil slot (resistances, anti-DoT, elemental edge)
  {
    id: 'prep_ember_oil',
    slot: 'elixir',
    name: 'Ember-Spiced Oil',
    desc: '30m: +3–6 Fire Damage, +10% Fire & Cold Resistance.',
    durationMs: 30 * MIN,
    color: '#e2603f',
    stats: { fireMin: 3, fireMax: 6, fireRes: 10, coldRes: 10 },
  },
  {
    id: 'prep_warding_elixir',
    slot: 'elixir',
    name: 'Warding Elixir',
    desc: '45m: +15% All Elemental Resistances, +15% Chaos Resistance.',
    durationMs: 45 * MIN,
    color: '#7fc8f8',
    stats: { allRes: 15, chaosRes: 15 },
  },
  {
    id: 'prep_antivenom_tonic',
    slot: 'elixir',
    name: 'Purifying Tonic',
    desc: '45m: +25% Chaos Resistance, +10% All Elemental Resistances, 15% of Armour applies to DoTs.',
    durationMs: 45 * MIN,
    color: '#6ed5a9',
    stats: { chaosRes: 25, allRes: 10, armourVsDot: 15 },
  },
  {
    id: 'prep_voidbane_elixir',
    slot: 'elixir',
    name: 'Voidbane Elixir',
    desc: '60m: +20% All Elemental Resistances, +30% Chaos Resistance, 6% Reduced Elemental Damage Taken.',
    durationMs: 60 * MIN,
    color: '#9b6dde',
    stats: { allRes: 20, chaosRes: 30, elemTakenReduction: 6 },
  },

  // Polish / Talisman slot (gear conditioning & zone talismans)
  {
    id: 'prep_copper_whetstone',
    slot: 'talisman',
    name: 'Tempered Whetstone',
    desc: '30m: +2–4 Physical Damage, +80 Armour.',
    durationMs: 30 * MIN,
    color: '#c8743f',
    stats: { physMin: 2, physMax: 4, armour: 80 },
  },
  {
    id: 'prep_resin_coating',
    slot: 'talisman',
    name: 'Heartwood Resin Coat',
    desc: '45m: +120 Evasion, +8% Attack & Cast Speed.',
    durationMs: 45 * MIN,
    color: '#b07a2c',
    stats: { evasion: 120, attackSpeedPct: 8, castSpeedPct: 8 },
  },
  {
    id: 'prep_faceted_polish',
    slot: 'talisman',
    name: 'Prismatic Polish',
    desc: '45m: +20% Crit Chance, +18% Crit Multiplier, +6–10 Spell Fire Damage.',
    durationMs: 45 * MIN,
    color: '#d0569b',
    stats: { critChancePct: 20, critMulti: 18, spellFireMin: 6, spellFireMax: 10 },
  },
  {
    id: 'prep_surveyor_talisman',
    slot: 'talisman',
    name: "Surveyor's Talisman",
    desc: '60m: +25% Item Rarity, +15% Boss Damage, +10% Gold Find.',
    durationMs: 60 * MIN,
    color: '#7fa8d8',
    stats: { itemRarity: 25, bossDamagePct: 15, goldFind: 10 },
  },
];

export const PREP_BY_ID: Record<string, PrepDef> = Object.fromEntries(PREP_ITEMS.map((p) => [p.id, p]));

export function prepDef(id: string): PrepDef | undefined {
  return PREP_BY_ID[id];
}

export function prepItemsForSlot(slot: PrepSlotKind): PrepDef[] {
  return PREP_ITEMS.filter((p) => p.slot === slot);
}
