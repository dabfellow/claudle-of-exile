import type { MonsterArchetype } from './monsterProfiles';
import type { Stats } from '../engine/types';

export interface BestiaryTier {
  kills: number;
  dmgPct: number;
  ailmentReductionPct: number;
  rarityPct: number;
}

export const BESTIARY_TIERS: BestiaryTier[] = [
  { kills: 1_000, dmgPct: 3, ailmentReductionPct: 0, rarityPct: 0 },
  { kills: 5_000, dmgPct: 5, ailmentReductionPct: 0, rarityPct: 5 },
  { kills: 25_000, dmgPct: 8, ailmentReductionPct: 10, rarityPct: 10 },
  { kills: 100_000, dmgPct: 12, ailmentReductionPct: 15, rarityPct: 15 },
  { kills: 250_000, dmgPct: 18, ailmentReductionPct: 20, rarityPct: 25 },
];

export const REALM_BESTIARY_MILESTONE = 1_000_000;
export const REALM_BESTIARY_BONUS = { dmgPct: 5, rarityPct: 10 };

export const BESTIARY_FAMILIES: MonsterArchetype[] = [
  'brute',
  'armoured',
  'duelist',
  'swarm',
  'venom',
  'beast',
  'caster',
  'spectral',
  'ice_golem',
];

export const MAX_PINNED_BESTIARY = 3;

export interface CollectionTier {
  pct: number;
  label: string;
  stats: Partial<Stats>;
}

/** Account-wide (non-stacking) Collection milestones focused on loot rarity and hunting utility. */
export const COLLECTION_TIERS: CollectionTier[] = [
  { pct: 10, label: '10% Catalog', stats: { itemRarity: 5 } },
  { pct: 25, label: '25% Catalog', stats: { itemRarity: 10, goldFind: 5 } },
  { pct: 50, label: '50% Catalog', stats: { itemRarity: 15, goldFind: 10 } },
  { pct: 75, label: '75% Catalog', stats: { itemRarity: 20, goldFind: 15 } },
  { pct: 100, label: '100% Catalog', stats: { itemRarity: 30, goldFind: 20 } },
];
