/** The rendered scene behind each page (scripts/scenes.py makes them). Each is its own file, fetched when its page opens. */
const FILES = import.meta.glob('../../assets/places/*.webp', { eager: true, import: 'default', query: '?url' }) as Record<string, string>;

export type Place =
  | 'title' | 'season_christmas' | 'season_halloween' | 'season_valentine'
  | 'mining' | 'woodcutting' | 'harvesting' | 'thieving' | 'archaeology' | 'observatory' | 'fishing' | 'greenhouse'
  | 'dig_cutting' | 'dig_barrow' | 'dig_colossus' | 'dig_adit' | 'dig_heart' | 'dig_reliquary'
  | 'smelting' | 'grove' | 'smithing' | 'sawmilling' | 'woodcrafting' | 'tailoring' | 'alchemy' | 'gemcutting' | 'cartography' | 'mastery'
  | 'town_magic' | 'town_armour' | 'town_gems' | 'town_pawn'
  | 'hideout' | 'vault' | 'guildvault' | 'armoury' | 'codex' | 'portal' | 'shrine';

export function placeArt(place: Place): string {
  return FILES[`../../assets/places/${place}.webp`] ?? '';
}

const THUMBS = import.meta.glob('../../assets/places/thumb/*.webp', { eager: true, import: 'default', query: '?url' }) as Record<string, string>;

/** A small cut of a place's scene, for a page that shows many places at once. Falls back to the full picture. */
export const thumbArt = (place: Place): string => THUMBS[`../../assets/places/thumb/${place}.webp`] ?? placeArt(place);
