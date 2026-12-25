import type { UniqueMapDef } from '../../data/maps';
import { placeArt } from '../places/art';
import { anyArtUrl } from './common';

/** The picture on each map tier's card: maps borrow campaign areas at random, so this is only its face. */
const TIER_PICTURE = [
  new URL('../../assets/maps/t1.webp', import.meta.url).href,
  new URL('../../assets/maps/t2.webp', import.meta.url).href,
  new URL('../../assets/maps/t3.webp', import.meta.url).href,
  new URL('../../assets/maps/t4.webp', import.meta.url).href,
  new URL('../../assets/maps/t5.webp', import.meta.url).href,
  new URL('../../assets/maps/t6.webp', import.meta.url).href,
  new URL('../../assets/maps/t7.webp', import.meta.url).href,
  new URL('../../assets/maps/t8.webp', import.meta.url).href,
  new URL('../../assets/maps/t9.webp', import.meta.url).href,
  new URL('../../assets/maps/t10.webp', import.meta.url).href,
];
const DOOMED_PICTURE = [
  new URL('../../assets/maps/d1.webp', import.meta.url).href,
  new URL('../../assets/maps/d2.webp', import.meta.url).href,
  new URL('../../assets/maps/d3.webp', import.meta.url).href,
  new URL('../../assets/maps/d4.webp', import.meta.url).href,
  new URL('../../assets/maps/d5.webp', import.meta.url).href,
];
const UNIQUE_PICTURE: Record<UniqueMapDef['id'], string> = {
  umap_artisans_reliquary: placeArt('dig_reliquary'),
  umap_maelstrom: TIER_PICTURE[8],
  umap_vaults: new URL('../../assets/maps/vaults.webp', import.meta.url).href,
  umap_cowards_trial: new URL('../../assets/maps/trial.webp', import.meta.url).href,
  umap_olmecs: new URL('../../assets/maps/olmec.webp', import.meta.url).href,
  umap_grandmasters: new URL('../../assets/maps/grand.webp', import.meta.url).href,
};
export const tierArt = (tier: number) => TIER_PICTURE[tier - 1];
export const doomedArt = (tier: number) => DOOMED_PICTURE[tier - 1];
export const uniqueMapArt = (id: UniqueMapDef['id']) => UNIQUE_PICTURE[id];

export function zoneArt(zoneId: string): string | undefined {
  return anyArtUrl(`zones/${zoneId}`);
}

/** A map tier's colour, pale to red as maps get harder. */
export function tierColor(tier: number): string {
  if (tier <= 2) return '#a9b4c2';
  if (tier <= 4) return '#7fc2b5';
  if (tier <= 6) return '#e3cf6b';
  if (tier <= 8) return '#e08a4c';
  return '#e0584f';
}
