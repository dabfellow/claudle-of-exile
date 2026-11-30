import type { StatKey } from '../../engine/types';

/**
 * The character tree's content contract (docs/PASSIVE_TREE.md). Each class region is one file in this folder exporting
 * a RegionContent. Slots, and how many notables each holds, are fixed here so content and layout can change separately:
 * where a slot sits is data/passiveTreeLayout.ts.
 */
export type StatMap = Partial<Record<StatKey, number>>;
export type NodeSpec = [name: string, stats: StatMap];

export interface ClusterContent {
  /** the cluster's name, on its mastery and in search */
  name: string;
  /** one or two kinds of small node; with two, they alternate */
  smalls: [NodeSpec] | [NodeSpec, NodeSpec];
  notables: NodeSpec[];
  /** a key of MASTERIES (data/passiveTree.ts); only three-notable clusters show one */
  mastery: string;
}

export interface KeystoneContent {
  name: string;
  stats: StatMap;
  desc: string;
}

const range = (p: string, a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => `${p}${a + i}`);
const of = (keys: string[], n: 1 | 2 | 3) => Object.fromEntries(keys.map((k) => [k, n]));

/** Notables per slot. S: start, H: home, L/R: border with the previous/next class round the tree, G: general, O: rim, D: Doomed. */
export const SLOT_NOTABLES: Record<string, 1 | 2 | 3> = {
  ...of(range('S', 1, 4), 1), ...of(range('S', 5, 6), 2),
  ...of(range('H', 1, 14), 2), ...of(range('H', 15, 20), 3), ...of(range('H', 21, 24), 1),
  ...of(range('L', 1, 3), 2), L4: 3,
  ...of(range('R', 1, 3), 2), R4: 3,
  ...of(range('G', 1, 4), 1),
  ...of(range('O', 1, 2), 3), ...of(range('O', 3, 4), 2),
  ...of(range('D', 1, 2), 3),
};
export const SLOTS = Object.keys(SLOT_NOTABLES);

/** Keystone slots per region. The first three keep ids older saves and achievements know. */
export const KEYSTONE_SLOTS = ['ks0', 'ks1', 'ksm', 'ks3', 'ks4'] as const;
export type KeystoneSlot = (typeof KEYSTONE_SLOTS)[number];

export interface RegionContent {
  clusters: Record<string, ClusterContent>;
  keystones: Record<KeystoneSlot, KeystoneContent>;
}

/** Round the tree: each region's L border is with the one before it, its R border with the one after. */
export const REGION_ORDER = ['str', 'duelist', 'dex', 'shadow', 'int', 'templar'] as const;

/** Attributes a road node gives, and how much of each of two where lands overlap. */
export const ROAD_ATTRIBUTE = 8;
export const ROAD_OVERLAP = 5;
