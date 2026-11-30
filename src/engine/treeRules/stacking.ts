import type { WeaponFamily } from '../../data/bases';
import type { ActiveGemDef } from '../../data/gems';
import { INT_SPELL_HIGH, STR_DAMAGE_HIGH } from '../../data/tree/stats';
import type { SkillNumbers } from '../gems';
import { gainMana } from '../mechanics';
import type { Attributes, Derived } from '../stats';
import type { Buff, DamageType, GameState, StatKey, Stats } from '../types';

/**
 * The passive tree's "one stat feeds another" rules (data/tree/stats.ts). deriveStats calls these once the values they
 * read are final, so sheets, skill estimates, minions and totems see them. All of them are cheap when the stat is 0.
 */

/** Attributes count as balanced when the lowest is at least this share of the highest. */
const BALANCED_SHARE = 0.8;
/** A combined cap on reduced Damage over Time taken. */
const DOT_TAKEN_CAP = 75;

/** Increased Damage of every kind (attacks, spells, totems, bursts). It joins every damage type's own increases. */
export function generalIncreased(raw: Stats, attrs: Attributes, buffs: Buff[]): number {
  let inc = 0;
  const { str, dex, int } = attrs;
  if (raw.lowestAttrPct) inc += (raw.lowestAttrPct * Math.max(0, Math.min(str, dex, int))) / 10;
  if (raw.highestAttrPct) inc += (raw.highestAttrPct * Math.max(0, str, dex, int)) / 25;
  if (raw.attrBalancedPct && Math.min(str, dex, int) >= Math.max(str, dex, int) * BALANCED_SHARE) inc += raw.attrBalancedPct;
  if (raw.blockDamage) inc += raw.blockDamage * Math.max(0, Math.min(raw.glancingBlows > 0 ? 90 : 75, raw.blockChance));
  if (raw.rarityDamage) inc += (raw.rarityDamage * Math.max(0, raw.itemRarity)) / 10;
  if (raw.flaskStackPct) {
    // an Echo Infusion's share of another flask isn't a flask you drank
    for (const b of buffs) if (b.source === 'flask' && !b.id.startsWith('echo_')) inc += raw.flaskStackPct;
  }
  return inc;
}

/** Increased Damage for attacks or spells only. `spellPhys`: physical spells already have their physical increases. */
export interface TreeIncreased {
  attack: number;
  spell: number;
  spellPhys: number;
}

export function kindIncreased(raw: Stats, attrPhysPct: number, accuracy: number): TreeIncreased {
  const melee = (raw.attackToSpell * raw.meleePct) / 100;
  return {
    attack: (raw.accuracyDamage * accuracy) / 100 + (raw.spellToAttack * raw.spellPct) / 100,
    spell: melee + (raw.attackToSpell * (raw.physPct + attrPhysPct)) / 100,
    spellPhys: melee,
  };
}

/** The attack-only or spell-only increases for this skill (rollHit and the skill estimate). Arrows in flight in older saves carry stats without them. */
export function skillIncreased(d: Derived, def: ActiveGemDef): number {
  const inc = d.treeInc;
  if (!inc) return 0;
  if (def.tags.includes('attack')) return inc.attack;
  if (!def.tags.includes('spell')) return 0;
  return def.effect.type === 'phys' ? inc.spellPhys : inc.spell;
}

/** cooldownPct counts skills whose own cooldown is at least this */
export const LONG_COOLDOWN_MS = 3000;

const FAMILY_STAT: Record<WeaponFamily, StatKey> = {
  sword: 'swordPct',
  axe: 'axePct',
  mace: 'macePct',
  dagger: 'daggerPct',
  bow: 'bowPct',
  sceptre: 'sceptrePct',
  wand: 'wandPct',
  staff: 'staffPct',
};

/** Increased Damage for the weapons in your hands: each family counts once. */
export function weaponIncreased(raw: Stats, main: WeaponFamily | null | undefined, off: WeaponFamily | null | undefined): number {
  return (main ? raw[FAMILY_STAT[main]] || 0 : 0) + (off && off !== main ? raw[FAMILY_STAT[off]] || 0 : 0);
}

/** Increased Damage that depends only on your weapons and the skill, so skill estimates count it too (rollHit does through treeIncreased). */
export function standingIncreased(d: Derived, nums: SkillNumbers): number {
  const r = d.raw;
  const { def } = nums;
  let inc = weaponIncreased(r, d.weaponFamily, d.offhandFamily);
  if (r.heavyPct && def.tags.includes('heavy')) inc += r.heavyPct;
  if (r.lifeCostPct && (nums.lifeCost > 0 || (r.bloodPact && nums.manaCost > 0))) inc += r.lifeCostPct;
  if (r.cooldownPct && def.cooldownMs >= LONG_COOLDOWN_MS) inc += r.cooldownPct;
  if (r.basicPct && def.cooldownMs <= 0) inc += r.basicPct;
  return inc;
}

/** Flat physical damage attacks gain, before increases. */
export function attackPhys(raw: Stats, attrs: Attributes, evasion: number, armour: number): [number, number] {
  const both = (raw.evasionAttack * evasion + raw.armourAttack * armour) / 100;
  const str = (raw.strDamage * Math.max(0, attrs.str)) / 10;
  return [both + str, both + str * STR_DAMAGE_HIGH];
}

/** Chaos Inoculation: the % of maximum Energy Shield spells gain as lightning damage. */
export const CI_SPELL_SHARE = 2;
/** Beyond the Veil: % increased Elemental Damage for each 1% your resistance maximum is raised. */
export const VEIL_ELEM = 4;

/** Flat lightning damage spells gain, before increases. */
export function spellLight(raw: Stats, attrs: Attributes, maxEs: number): [number, number] {
  // Chaos Inoculation: what protects you also feeds your spells
  const es = ((raw.esSpell + (raw.chaosInoculation > 0 ? CI_SPELL_SHARE : 0)) * maxEs) / 100;
  const int = (raw.intSpell * Math.max(0, attrs.int)) / 10;
  return [es + int, es + int * INT_SPELL_HIGH];
}

const SLAM_SKILLS = new Set(['ground_slam', 'avalanche', 'titans_blow', 'worldbreaker', 'deathblow']);
export function isSlamSkill(gemId: string): boolean {
  return SLAM_SKILLS.has(gemId);
}

/** The flat physical damage a wind-up or slam skill gains from Life, increases included. */
export function slamPhys(d: Derived, def: ActiveGemDef): number {
  return d.slamFlat && (def.tags.includes('heavy') || isSlamSkill(def.id)) ? d.slamFlat : 0;
}

/** How far your damage cuts through an enemy's resistance to this type. */
export function treePen(d: Derived, type: DamageType): number {
  if (type === 'phys') return 0;
  return (type === 'chaos' ? d.raw.chaosPen : d.raw.elemPen) || 0;
}

/** Damage over Time increases on ones no ailment stat scales (ground, Mark bursts' ignites and poisons). */
export function dotScale(d: Derived): number {
  return (1 + (d.dotInc ?? 0) / 100) * (d.dotMore ?? 1);
}

/** The share of damage over time that still reaches you. */
export function dotTaken(d: Derived): number {
  return 1 - Math.min(DOT_TAKEN_CAP, d.raw.dotTakenReduction) / 100;
}

/** Whether you shrug off the ailments of a hit: one roll for the whole hit. Draws nothing without the stat. */
export function avoidsAilments(d: Derived, rng: { next(): number }): boolean {
  return d.raw.ailmentAvoid > 0 && rng.next() * 100 < d.raw.ailmentAvoid;
}

/** What a kill gives back. */
export function killRecovery(s: GameState, d: Derived): void {
  const r = d.raw;
  if (r.lifeOnKillPct && s.life > 0) s.life = Math.min(d.maxLife, s.life + (d.maxLife * r.lifeOnKillPct) / 100);
  if (r.manaOnKillPct) gainMana(s, d, (d.maxMana * r.manaOnKillPct) / 100);
  if (r.esOnKillPct) s.es = Math.min(d.maxEs, s.es + (d.maxEs * r.esOnKillPct) / 100);
}
