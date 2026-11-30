import { UNIQUES } from '../data/bases';
import {
  BESTIARY_TIERS,
  COLLECTION_TIERS,
  MAX_PINNED_BESTIARY,
  REALM_BESTIARY_BONUS,
  REALM_BESTIARY_MILESTONE,
} from '../data/codex';
import type { MonsterArchetype } from '../data/monsterProfiles';
import { RELIC_FORMS } from '../data/relics';
import { addStats } from './stats';
import type { GameState, Stats } from './types';

export function recordBestiaryKill(s: GameState, family: MonsterArchetype): void {
  s.bestiary ??= {};
  s.bestiary[family] = (s.bestiary[family] ?? 0) + 1;
  s.account.bestiary ??= {};
  s.account.bestiary[family] = (s.account.bestiary[family] ?? 0) + 1;
}

export function recordRelicSeen(s: GameState, formId: string): void {
  s.account.relicsSeen ??= [];
  if (!s.account.relicsSeen.includes(formId)) {
    s.account.relicsSeen.push(formId);
  }
}

export function togglePinnedBestiary(s: GameState, family: MonsterArchetype): void {
  const cur = s.pinnedBestiary ?? [];
  if (cur.includes(family)) {
    s.pinnedBestiary = cur.filter((f) => f !== family);
  } else if (cur.length < MAX_PINNED_BESTIARY) {
    s.pinnedBestiary = [...cur, family];
  }
}

export function bestiaryBonusFor(
  s: GameState,
  family: MonsterArchetype,
): { charKills: number; realmKills: number; dmgPct: number; ailmentReductionPct: number; rarityPct: number; realmUnlocked: boolean } {
  const charKills = s.bestiary?.[family] ?? 0;
  const realmKills = s.account.bestiary?.[family] ?? 0;

  let dmgPct = 0;
  let ailmentReductionPct = 0;
  let rarityPct = 0;
  for (const tier of BESTIARY_TIERS) {
    if (charKills >= tier.kills) {
      dmgPct = tier.dmgPct;
      ailmentReductionPct = tier.ailmentReductionPct;
      rarityPct = tier.rarityPct;
    }
  }
  const realmUnlocked = realmKills >= REALM_BESTIARY_MILESTONE;
  if (realmUnlocked) {
    dmgPct += REALM_BESTIARY_BONUS.dmgPct;
    rarityPct += REALM_BESTIARY_BONUS.rarityPct;
  }

  return { charKills, realmKills, dmgPct, ailmentReductionPct, rarityPct, realmUnlocked };
}

export function collectionProgress(s: GameState): {
  uniquesFound: number;
  uniquesTotal: number;
  relicsFound: number;
  relicsTotal: number;
  found: number;
  total: number;
  pct: number;
  stats: Partial<Stats>;
} {
  const uniquesTotal = UNIQUES.length;
  const relicsTotal = RELIC_FORMS.length;
  const uniquesFound = new Set(s.account.uniquesSeen ?? []).size;
  const relicsFound = new Set(s.account.relicsSeen ?? []).size;
  const found = uniquesFound + relicsFound;
  const total = Math.max(1, uniquesTotal + relicsTotal);
  const pct = Math.min(100, Math.floor((found / total) * 100));

  const stats: Partial<Stats> = {};
  let bestTier: (typeof COLLECTION_TIERS)[number] | null = null;
  for (const tier of COLLECTION_TIERS) {
    if (pct >= tier.pct) bestTier = tier;
  }
  if (bestTier) addStats(stats, bestTier.stats);

  return { uniquesFound, uniquesTotal, relicsFound, relicsTotal, found, total, pct, stats };
}
