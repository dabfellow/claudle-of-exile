import { flaskDef } from '../data/flasks';
import { ACTIVE_GEMS } from '../data/gems';
import type { Buff } from '../engine/types';

/** buffs that come from tree effects, supports or Uniques rather than a skill gem */
export const EXTRA_BUFFS: Record<string, string> = {
  guard_armour: 'Guard Armour',
  evade_speed: 'Evasive',
  stand_fast: 'Stand Fast',
  ecstasy: 'Ecstasy',
  bristling: 'Bristling',
  candle: 'Candle',
  slaughter: 'Slaughter',
  clarity: 'Clarity',
  clinging_hull: 'Clinging Hull',
  wellspring_cascade: 'Arcane Font',
  blueprint_ruin: 'Blueprint of Ruin',
  vanguard_phalanx: 'Iron Phalanx',
  corposant_surge: 'St. Elmo’s Fire',
};

/** What a buff's chip says and its colour. A buff nobody named shows its id in plain words, so it can never break the page. */
export function buffChip(b: Pick<Buff, 'id' | 'source'>): { name: string; color: string } {
  if (b.source !== 'skill') {
    const flask = flaskDef(b.id.replace(/^echo_/, ''));
    return { name: (b.source === 'echo' ? 'Echo: ' : '') + flask.name.replace(' Flask', ''), color: flask.color };
  }
  const name = EXTRA_BUFFS[b.id] ?? ACTIVE_GEMS.find((g) => g.id === b.id)?.name ?? b.id.replace(/_/g, ' ').replace(/\b\w/g, (x) => x.toUpperCase());
  return { name, color: 'var(--accent)' };
}
