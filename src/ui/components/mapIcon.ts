import { parseDoomedTier, parseMapTier } from '../../data/maps';

const TIER_ICON = [
  new URL('../../assets/items/maps/t1.png', import.meta.url).href,
  new URL('../../assets/items/maps/t2.png', import.meta.url).href,
  new URL('../../assets/items/maps/t3.png', import.meta.url).href,
  new URL('../../assets/items/maps/t4.png', import.meta.url).href,
  new URL('../../assets/items/maps/t5.png', import.meta.url).href,
  new URL('../../assets/items/maps/t6.png', import.meta.url).href,
  new URL('../../assets/items/maps/t7.png', import.meta.url).href,
  new URL('../../assets/items/maps/t8.png', import.meta.url).href,
  new URL('../../assets/items/maps/t9.png', import.meta.url).href,
  new URL('../../assets/items/maps/t10.png', import.meta.url).href,
];
const PLAIN = new URL('../../assets/items/maps/map.png', import.meta.url).href;
const DOOMED = new URL('../../assets/items/maps/doomed.png', import.meta.url).href;
const UNIQUE = new URL('../../assets/items/maps/unique.png', import.meta.url).href;

/** A map's picture, by its stock id: its tier on a seal, a burnt one for Doomed maps, a copper one for uniques. */
export function mapIcon(id?: string): string {
  if (!id) return PLAIN;
  if (id === 'doomed' || parseDoomedTier(id) !== null) return DOOMED;
  const tier = parseMapTier(id);
  if (tier !== null) return TIER_ICON[tier - 1] ?? PLAIN;
  return id.startsWith('umap_') ? UNIQUE : PLAIN;
}
