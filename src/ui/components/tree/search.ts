import { PASSIVE_NODES, REGION_NAMES, type PassiveNode } from '../../../data/passiveTree';
import { describeStats } from '../../../data/statText';
import { TREE_BUILDS } from '../../../data/tree/builds';
import type { StatKey } from '../../../engine/types';
import { isRoad } from './RoadShape';

/** The quick keywords, as they go into the search box. */
export const KEYWORDS = [
  'Bleed', 'Poison', 'Crit', 'Totem', 'Minion', 'Warcry', 'Curse', 'Mark', 'Doom', 'Storm', 'Block', 'Flask', 'Life', 'Energy Shield', 'Mana',
  'Armour', 'Evasion', 'Resistances', 'Leech', 'Strength', 'Dexterity', 'Intelligence', 'Fire', 'Cold', 'Lightning', 'Chaos', 'Physical', 'Ignite', 'Ailment',
  'Attack Speed', 'Cast Speed', 'Spell', 'Melee', 'Projectile', 'Area', 'Accuracy', 'Stun', 'Exert', 'Wind-up', 'Thorns', 'Absorb', 'Guard',
  'Bow', 'Sword', 'Axe', 'Mace', 'Dagger', 'Sceptre', 'Wand', 'Staff', 'Movement Speed', 'Rarity',
];

/** Other words players use for the same thing. */
const ALIAS: Record<string, string[]> = {
  crit: ['critical'], crits: ['critical'], es: ['energy shield'], str: ['strength'], dex: ['dexterity'], int: ['intelligence'], res: ['resistance'],
  aoe: ['area'], dot: ['damage over time'], ms: ['movement speed'], resistances: ['resistance'], staves: ['staff'],
  exertion: ['exert'], slam: ['slam', 'wind-up'], slams: ['slam', 'wind-up'], windup: ['wind-up'], 'wind-up': ['slam'],
  warcries: ['warcry'], shout: ['warcry'], armor: ['armour'], burn: ['ignite'], burning: ['ignite'], pen: ['ignores'], penetration: ['ignores'], iir: ['rarity'],
};

/** Words whose nodes are also found by the stats behind them, even where the text says it another way. */
const STAT_WORDS: Record<string, string> = {
  bleed: 'bleed', poison: 'poison', crit: 'crit', critical: 'crit', totem: 'totem', minion: 'minion', storm: 'storm', warcry: 'warcry', curse: 'curse', mark: 'mark', doom: 'doom', flask: 'flask', stun: 'stun', exert: 'exertion',
};
const KEYS = Object.fromEntries(TREE_BUILDS.map((b) => [b.id, b.keys])) as Record<string, StatKey[]>;

export interface Term {
  text: string;
  /** typed in quotes: the whole phrase, exactly */
  exact: boolean;
}

/** `life "attack speed"` -> two terms. An unclosed quote runs to the end. */
export function parseQuery(query: string): Term[] {
  const out: Term[] = [];
  for (const m of query.matchAll(/"([^"]*)"?|([^\s"]+)/g)) {
    const text = (m[1] ?? m[2]).trim().toLowerCase();
    if (text) out.push({ text, exact: m[1] !== undefined });
  }
  return out;
}

const isWordChar = (c: string | undefined) => !!c && /[a-z0-9]/.test(c);

/** Is `term` in the text, starting at the start of a word (and, if exact, ending at the end of one)? */
function has(text: string, term: string, exact: boolean): boolean {
  for (let i = text.indexOf(term); i >= 0; i = text.indexOf(term, i + 1)) {
    if (!isWordChar(term[0]) || !isWordChar(text[i - 1])) {
      if (!exact || !isWordChar(text[i + term.length])) return true;
    }
  }
  return false;
}

interface Entry {
  node: PassiveNode;
  road: boolean;
  text: string;
  keys: Set<string>;
}

function kindWords(n: PassiveNode): string {
  if (n.region === 'forbidden') return 'keystone, forbidden, celestial';
  if (n.kind === 'gateway') return 'gateway, cosmic gateway, portal';
  if (n.kind === 'doomed') return 'doomed gate, debuff';
  return isRoad(n) ? 'road, attribute' : n.kind;
}

let entries: Entry[] | null = null;
function index(): Entry[] {
  return (entries ??= PASSIVE_NODES.map((node) => ({
    node,
    road: isRoad(node),
    // joined by something no one types, so a phrase can't run from one line into the next
    text: [node.name, node.pocket, ...describeStats(node.stats), node.desc, ...(node.options ?? []).map((o) => o.label), kindWords(node), REGION_NAMES[node.region]]
      .filter(Boolean)
      .join(' | ')
      .toLowerCase(),
    keys: new Set([...Object.entries(node.stats), ...(node.options ?? []).flatMap((o) => Object.entries(o.stats))].filter(([, v]) => v).map(([k]) => k)),
  })));
}

/** The text and the stats that satisfy one term. */
function forms(t: Term): { words: string[]; keys: StatKey[] } {
  if (t.exact) return { words: [t.text], keys: [] };
  const single = t.text.length > 4 && t.text.endsWith('s') && !t.text.endsWith('ss') ? t.text.slice(0, -1) : t.text;
  const words = [...new Set([t.text, single, ...(ALIAS[t.text] ?? []), ...(ALIAS[single] ?? [])])];
  return { words, keys: [...new Set(words.flatMap((w) => KEYS[STAT_WORDS[w]] ?? []))] };
}

/**
 * The nodes every term of the search is found on, or null when there's nothing to search for. Roads are a third of the
 * tree, so they only count when the search says "road".
 */
export function searchTree(query: string): Set<string> | null {
  if (query.trim().length < 2) return null;
  const terms = parseQuery(query);
  if (!terms.length) return null;
  const wantRoads = terms.some((t) => t.text === 'road' || t.text === 'roads');
  const tests = terms.map((t) => ({ ...forms(t), exact: t.exact }));
  const found = new Set<string>();
  for (const e of index()) {
    if (e.road && !wantRoads) continue;
    if (tests.every((t) => t.words.some((w) => has(e.text, w, t.exact)) || t.keys.some((k) => e.keys.has(k)))) found.add(e.node.id);
  }
  return found;
}

/** A keyword as it's typed: in quotes when it's more than one word. */
export const asTyped = (word: string): string => (word.includes(' ') ? `"${word}"` : word);

const sameTerm = (t: Term, word: string) => t.text === word.toLowerCase();
export const hasTerm = (query: string, word: string): boolean => parseQuery(query).some((t) => sameTerm(t, word));

/** Put a keyword into the search, or take it out. */
export function toggleTerm(query: string, word: string): string {
  const terms = parseQuery(query);
  const write = (t: Term) => (t.exact ? `"${t.text}"` : t.text);
  if (terms.some((t) => sameTerm(t, word))) return terms.filter((t) => !sameTerm(t, word)).map(write).join(' ');
  return `${query.trim()} ${asTyped(word)}`.trim();
}

/** The half-typed end of the search, what comes before it, and whether it's inside a quote. */
export function lastPart(query: string): { before: string; part: string } {
  const open = (query.match(/"/g)?.length ?? 0) % 2 === 1 ? query.lastIndexOf('"') : -1;
  if (open >= 0) return { before: query.slice(0, open), part: query.slice(open + 1) };
  const part = /[^\s"]*$/.exec(query)![0];
  return { before: query.slice(0, query.length - part.length), part };
}

let names: string[] | null = null;
/** Keywords first, then pockets, keystones and notables by name. */
function suggestable(): string[] {
  return (names ??= [
    ...new Set([
      ...KEYWORDS,
      'Keystone', 'Notable', 'Mastery', 'Gateway', 'Doomed', 'Forbidden', 'Road',
      ...PASSIVE_NODES.map((n) => n.pocket ?? ''),
      ...PASSIVE_NODES.filter((n) => n.kind === 'keystone').map((n) => n.name),
      ...PASSIVE_NODES.filter((n) => n.kind === 'notable').map((n) => n.name),
    ]),
  ].filter(Boolean));
}

export function suggest(query: string, max = 7): string[] {
  const part = lastPart(query).part.trim().toLowerCase();
  if (part.length < 2) return [];
  const used = parseQuery(lastPart(query).before).map((t) => t.text);
  const out: string[] = [];
  for (const s of suggestable()) {
    const low = s.toLowerCase();
    if (low === part || used.includes(low) || !has(low, part, false)) continue;
    out.push(s);
    if (out.length >= max) break;
  }
  return out;
}

/** Swap the half-typed end for a suggestion. */
export const takeSuggestion = (query: string, word: string): string => `${lastPart(query).before}${asTyped(word)} `;

export interface SearchStops {
  /** one node for each place worth going to, nearest the start first */
  stops: string[];
  notables: number;
  keystones: number;
}

/** Where "next" and "previous" go: a stop for each pocket with a match, and each keystone, gate or other lone node. */
export function searchStops(found: Set<string>, from: { x: number; y: number }): SearchStops {
  const nodes = PASSIVE_NODES.filter((n) => found.has(n.id));
  const rank = (n: PassiveNode) => (n.kind === 'notable' || n.kind === 'keystone' ? 0 : n.kind === 'small' ? 2 : 1);
  const best = new Map<string, PassiveNode>();
  for (const n of nodes) {
    const place = n.cluster ?? n.id;
    const now = best.get(place);
    if (!now || rank(n) < rank(now)) best.set(place, n);
  }
  const away = (n: PassiveNode) => Math.hypot(n.x - from.x, n.y - from.y);
  return {
    stops: [...best.values()].sort((a, b) => away(a) - away(b)).map((n) => n.id),
    notables: nodes.filter((n) => n.kind === 'notable').length,
    keystones: nodes.filter((n) => n.kind === 'keystone').length,
  };
}
