import { regionDef } from '../data/astrology';
import { zoneDef, type ZoneDebuff } from '../data/zones';

/** A zone hazard in one line: what it does to you right now, and how to end it. */
export function hazardText(h: ZoneDebuff, now?: { allRes: number; recoveryMult: number; solved: boolean }): string {
  if (now?.solved) return `${h.name}: solved. It no longer affects you.`;
  const allRes = now ? now.allRes : h.allRes ?? 0;
  const recovery = now ? now.recoveryMult : h.recoveryMult ?? 1;
  const parts = [allRes ? `${allRes}% to all Elemental Resistances` : '', recovery < 1 ? `${Math.round((1 - recovery) * 100)}% less Life recovery` : ''].filter(Boolean);
  const ways = [
    h.solveZone ? `beat the boss of ${zoneDef(h.solveZone).name}` : '',
    h.solveRegion ? `research the stars of ${regionDef(h.solveRegion)?.name}` : '',
  ].filter(Boolean);
  return `${h.name}: ${parts.join(' and ')}. To end it, ${ways.join(', or ')}. Flasks, Provisions and Elixirs ease it.`;
}
