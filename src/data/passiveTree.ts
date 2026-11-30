import type { StatKey } from '../engine/types';
import { LANDMARKS, POCKETS, ROAD_LINKS, ROAD_NODES, SPURS } from './passiveTreeLayout';
import { placePocket } from './passiveTreeShapes';
import { REGIONS } from './tree';
import { KEYSTONE_SLOTS, ROAD_ATTRIBUTE, ROAD_OVERLAP, type KeystoneSlot } from './tree/schema';

/**
 * The character passive skill tree: six classes around the Exile's central crossing, joined by a web of attribute roads
 * with pockets hanging off them, 3 paired Cosmic Gateways, 6 Doomed Gates unlocking god-tier pockets and 12 Forbidden
 * keystones on the rim. The design is in docs/PASSIVE_TREE.md.
 *
 * What each pocket holds is in src/data/tree. Where everything sits is baked data in passiveTreeLayout.ts, made by
 * scripts/tree-layout.ts. Pocket, notable and keystone ids don't depend on the layout; road ids do, and an allocation
 * whose roads moved is refunded on load (see settleTreeLayout).
 */

export type PassiveKind = 'start' | 'small' | 'large' | 'travel' | 'highway' | 'notable' | 'doomed' | 'mastery' | 'gateway' | 'keystone';
export type ClassRegion = 'str' | 'duelist' | 'dex' | 'shadow' | 'int' | 'templar';
export type TreeRegion = ClassRegion | 'center' | 'forbidden';
export type Mechanic = 'rage' | 'riposte' | 'momentum' | 'malice' | 'manaPower' | 'martyr';

type StatMap = Partial<Record<StatKey, number>>;

export interface MasteryOption {
  label: string;
  stats: StatMap;
}

export interface PassiveNode {
  id: string;
  name: string;
  kind: PassiveKind;
  region: TreeRegion;
  /** shared by every node of one pocket */
  cluster?: string;
  /** how many nodes in from the road, counting from 1, for nodes of a pocket */
  depth?: number;
  /** the pocket's name */
  pocket?: string;
  x: number;
  y: number;
  stats: StatMap;
  links: string[];
  /** roads drawn as curves: linked node id -> the curve's two control points [x1, y1, x2, y2], leaving this node */
  curves?: Record<string, [number, number, number, number]>;
  desc?: string;
  /** a mastery's bonuses; GameState.masteries holds the one picked */
  options?: MasteryOption[];
  gatewayPair?: string;
}

const m = (label: string, stats: StatMap): MasteryOption => ({ label, stats });

// ---------- Masteries: shared by theme, like PoE ----------

export const MASTERIES: Record<string, MasteryOption[]> = {
  armour: [
    m('15% increased Armour', { armourPct: 15 }),
    m('Armour also applies to 10% of elemental damage', { armourVsElem: 10 }),
    m('10% less damage taken from boss wind-ups', { slamReduction: 10 }),
  ],
  life: [
    m('8% increased maximum Life', { lifePct: 8 }),
    m('Regenerate 1.5% of Life per second', { lifeRegenPct: 1.5 }),
    m('30% increased Life Flask recovery', { lifeFlaskRecovery: 30 }),
  ],
  phys: [
    m('15% increased Physical Damage', { physPct: 15 }),
    m('25% longer Stuns', { stunDuration: 25 }),
    m('15% more damage against Stunned enemies', { stunnedVuln: 15 }),
  ],
  guard: [
    m('Guard skills also grant 30% increased Armour for 3s', { guardArmourPct: 30 }),
    m('25% faster Guard skill Cooldowns', { guardCooldown: 25 }),
    m('Blocking a hit restores 4% of Life', { blockHeal: 4 }),
  ],
  buff: [
    m('10% more damage while a buff skill is active', { buffMore: 10 }),
    m('War Cry restores 8% of Life', { warCryHeal: 8 }),
    m('Buff skills last 3s longer', { buffDurationFlat: 3000 }),
  ],
  bleed: [
    m('Bleeds deal 25% more damage to bosses', { bleedBossMore: 25 }),
    m('Bleeding enemies take 10% more damage', { bleedVuln: 10 }),
    m('Bleeds last 2s longer', { bleedDurationFlat: 2000 }),
  ],
  evasion: [
    m('20% increased Evasion Rating', { evasionPct: 20 }),
    m('Evading a hit restores 3% of Life', { evadeHeal: 3 }),
    m('10% increased Attack Speed for 4s after you evade', { evadeSpeed: 10 }),
  ],
  crit: [
    m('15% increased Critical Strike Chance', { critChancePct: 15 }),
    m('+80 to Accuracy Rating', { accuracy: 80 }),
    m('Crits against full-Life enemies deal 40% more damage', { critFullLife: 40 }),
  ],
  critMulti: [
    m('+20% to Critical Strike Multiplier', { critMulti: 20 }),
    m('25% more damage against enemies below 30% Life', { lowLifeDamage: 25 }),
    m('Critical strikes leech 1.5% of damage as Life', { critLeech: 1.5 }),
  ],
  speed: [
    m('5% increased Attack Speed', { attackSpeedPct: 5 }),
    m('8% increased Attack Speed with Twin Strike and Lacerate', { dexSkillSpeed: 8 }),
    m('Repeats (Multistrike, Spell Echo) deal 15% more damage', { repeatMore: 15 }),
  ],
  poison: [
    m('15% increased Poison Damage', { poisonPct: 15 }),
    m('Poisons last 2s longer', { poisonDurationFlat: 2000 }),
    m('Poisoned enemies deal 8% less damage', { poisonWeaken: 8 }),
  ],
  cooldown: [
    m('Smoke Step lasts 1s longer', { smokeExtra: 1000 }),
    m('15% faster Cooldowns', { cooldownRecovery: 15 }),
    m('After using a guard skill, your next hit deals 30% more damage', { afterGuardDamage: 30 }),
  ],
  fire: [
    m('15% increased Fire Damage', { firePct: 15 }),
    m('Ignites spread to adjacent enemies when the target dies', { igniteSpread: 1 }),
    m('25% longer Ignites', { igniteDuration: 25 }),
  ],
  cold: [
    m('15% increased Cold Damage', { coldPct: 15 }),
    m('25% stronger absorb Shields', { shieldEffect: 25 }),
    m('Cold hits slow enemy attacks by 15% for 3s', { chillOnHit: 15 }),
  ],
  light: [
    m('15% increased Lightning Damage', { lightPct: 15 }),
    m('Chains deal 15% more damage per chain', { chainMore: 15 }),
    m('15% increased Crit Chance with Lightning skills', { lightCrit: 15 }),
  ],
  mana: [
    m('25% increased Mana Regeneration', { manaRegenPct: 25 }),
    m('12% reduced Mana Costs', { manaCostReduction: 12 }),
    m('35% increased Mana Flask recovery', { manaFlaskRecovery: 35 }),
  ],
  cast: [
    m('6% increased Cast Speed', { castSpeedPct: 6 }),
    m('Repeats (Multistrike, Spell Echo) deal 15% more damage', { repeatMore: 15 }),
    m('+20% to Critical Strike Multiplier with Spells', { spellCritMulti: 20 }),
  ],
  flask: [
    m('15% increased Flask Effect', { flaskEffect: 15 }),
    m('25% increased Flask Charges gained', { flaskCharges: 25 }),
    m('Utility Flasks last 30% longer', { utilityFlaskDuration: 30 }),
  ],
  strdex: [
    m('+8 to Strength and Dexterity', { str: 8, dex: 8 }),
    m('15% increased Physical Damage with melee skills', { meleePct: 15 }),
    m('+120 to Accuracy Rating', { accuracy: 120 }),
  ],
  leech: [
    m('+0.8% Life Leech', { lifeLeech: 0.8 }),
    m('+0.5% Life Leech and Regenerate 3 Life per second', { lifeLeech: 0.5, lifeRegen: 3 }),
    m('Overkill damage heals you for 10% of it', { overkillHeal: 10 }),
  ],
  ailment: [
    m('15% increased damage with ailments', { ailmentPct: 15 }),
    m('Ailments last 25% longer', { ailmentDuration: 25 }),
    m('15% more damage against enemies with 2+ ailments', { multiAilmentVuln: 15 }),
  ],
  elemental: [
    m('15% increased Elemental Damage', { elemPct: 15 }),
    m('Gain 8% of Physical damage as extra Lightning', { physAsLight: 8 }),
    m('+10% to all Elemental Resistances', { allRes: 10 }),
  ],
  strint: [
    m('+8 to Strength and Intelligence', { str: 8, int: 8 }),
    m('Regenerate 2 Mana per second', { manaRegenFlat: 2 }),
    m('15% increased Elemental Damage while above 80% Life', { highLifeElem: 15 }),
  ],
  resist: [
    m('+8% to all Elemental Resistances', { allRes: 8 }),
    m('8% reduced elemental damage taken', { elemTakenReduction: 8 }),
    m('Regenerate 4 Life per second', { lifeRegen: 4 }),
  ],
  melee: [
    m('15% increased Physical Damage with melee skills', { meleePct: 15 }),
    m('+35 to maximum Life', { life: 35 }),
    m('+15% chance to Stun on hit', { stunChance: 15 }),
  ],
  block: [
    m('+5% chance to Block hits', { blockChance: 5 }),
    m('Blocking a hit restores 5% of Life', { blockHeal: 5 }),
    m('+100 to Armour', { armour: 100 }),
  ],
  projectile: [
    m('15% increased Projectile Damage', { projectilePct: 15 }),
    m('+90 to Accuracy Rating', { accuracy: 90 }),
    m('+15% to Critical Strike Multiplier with Projectiles', { critMulti: 15 }),
  ],
  accuracy: [
    m('+120 to Accuracy Rating', { accuracy: 120 }),
    m('15% increased Critical Strike Chance', { critChancePct: 15 }),
    m('+15 to Dexterity', { dex: 15 }),
  ],
  es: [
    m('20% increased Energy Shield', { energyShieldPct: 20 }),
    m('35% faster Energy Shield Recharge', { esRechargePct: 35 }),
    m('+35 to maximum Energy Shield', { energyShield: 35 }),
  ],
  spell: [
    m('15% increased Spell Damage', { spellPct: 15 }),
    m('6% increased Cast Speed', { castSpeedPct: 6 }),
    m('+20% to Critical Strike Multiplier with Spells', { spellCritMulti: 20 }),
  ],
  rarity: [
    m('15% increased Item Rarity', { itemRarity: 15 }),
    m('25% increased Flask Charges gained', { flaskCharges: 25 }),
    m('+8 to all Attributes', { allAttr: 8 }),
  ],
  rage: [
    m('+8 to maximum Rage', { rageMax: 8 }),
    m('Rage decays 50% slower', { rageDecay: 50 }),
    m('15% increased Physical Damage', { physPct: 15 }),
  ],
  riposte: [
    m('Ripostes deal 30% increased damage', { ripostePct: 30 }),
    m('Riposte recovers 30% faster', { riposteCooldown: 30 }),
    m('+3% chance to Block hits', { blockChance: 3 }),
  ],
  momentum: [
    m('+3 to maximum Momentum', { momentumMax: 3 }),
    m('Taking a hit removes 1 less Momentum', { momentumRetain: 1 }),
    m('6% increased Attack Speed', { attackSpeedPct: 6 }),
  ],
  malice: [
    m('Malice meter is 2 smaller', { maliceMax: -2 }),
    m('35% increased Coup de Grâce damage', { coupPct: 35 }),
    m('15% increased Critical Strike Chance', { critChancePct: 15 }),
  ],
  manaPower: [
    m('+8% to the Mana is Power bonus', { manaPower: 8 }),
    m('Recent Mana spending counts 8% more toward Mana is Power', { manaPowerFull: 8 }),
    m('+40 to maximum Mana', { mana: 40 }),
  ],
  martyr: [
    m('Fervor fills 15% faster', { fervorPct: 15 }),
    m('The holy nova deals 35% increased damage', { novaPct: 35 }),
    m('+8% to all Elemental Resistances', { allRes: 8 }),
  ],
  crafting: [
    m('8% increased Elemental Damage for each element you add Damage of', { runicConductor: 1 }),
    m('Chest armor base defense value increased by 50%', { heavyArmorer: 1 }),
    m('Ring and Amulet implicit modifiers are 40% stronger', { jeweledHorizon: 1 }),
  ],
  defiance: [
    m('While on Low Life (<35%), take 25% less damage from all hits', { defianceLowLife: 1 }),
    m('20% of damage taken is recouped as Life over 4 seconds', { recoupPct: 20 }),
    m('50% of Elemental damage taken as Chaos damage', { divineFlesh: 1 }),
  ],
  // skill archetypes
  warcry: [
    m('15% increased Warcry Effect', { warcryEffect: 15 }),
    m('20% faster Warcry Cooldown Recovery', { warcryCooldown: 20 }),
    m('15% increased Damage while a Warcry is active', { warcryActivePct: 15 }),
  ],
  exertion: [
    m('20% increased Damage with Exerted skills', { exertedPct: 20 }),
    m('20% increased Exertion gained', { exertionRate: 20 }),
    m('Kills with Exerted skills grant 1 Exertion', { exertedRefund: 1 }),
  ],
  curse: [
    m('12% increased Effect of your Curses', { curseEffect: 12 }),
    m('30% increased Curse Duration', { curseDuration: 30 }),
    m('15% increased Damage against Cursed enemies', { cursedDamagePct: 15 }),
  ],
  minion: [
    m('20% increased Minion Damage', { minionPct: 20 }),
    m('25% increased Minion Life', { minionLifePct: 25 }),
    m('12% increased Minion Attack Speed', { minionSpeedPct: 12 }),
  ],
  totem: [
    m('20% increased Totem Damage', { totemPct: 20 }),
    m('30% increased Totem Life', { totemLifePct: 30 }),
    m('25% increased Totem Duration', { totemDuration: 25 }),
  ],
  mark: [
    m('25% increased Mark burst Damage', { markPct: 25 }),
    m('30% increased Mark Duration', { markDuration: 30 }),
    m('10% increased Damage against Marked enemies', { markedDamagePct: 10 }),
  ],
  storm: [
    m('20% increased Storm Damage', { stormPct: 20 }),
    m('25% increased Storm Duration', { stormDuration: 25 }),
    m('12% faster Storm strikes', { stormSpeedPct: 12 }),
  ],
  doom: [
    m('25% increased Doom burst Damage', { doomPct: 25 }),
    m('15% increased Doom built', { doomRate: 15 }),
    m('15% increased Chaos Damage', { chaosPct: 15 }),
  ],
  chaos: [
    m('15% increased Chaos Damage', { chaosPct: 15 }),
    m('20% increased Chaos Damage over Time', { chaosDotPct: 20 }),
    m('+15% to Chaos Resistance', { chaosRes: 15 }),
  ],
};

export interface KeystoneSpec {
  name: string;
  stats: StatMap;
  desc: string;
}

/** Roughly where the rim road runs. */
export const RIM_RADIUS = 2840;
export const EXILE_START = 'class_exile';

export const CROSSING: [string, StatMap][] = [
  ["Castaway's Grit", { life: 20, allRes: 4 }],
  ['Salt and Steel', { physPct: 12, accuracy: 30 }],
  ['Tidecaller', { elemPct: 12, evasionPct: 6 }],
  ['Scavenger', { itemRarity: 10, flaskCharges: 10 }],
  ['Driftwood Wisdom', { mana: 20, manaRegenPct: 10 }],
  ['Jack of All Trades', { allAttr: 8 }],
];

// ---------- 12 Celestial Forbidden Keystones ----------

export const FORBIDDEN: (KeystoneSpec & { id: string; angle: number })[] = [
  { id: 'forbidden_overclock', angle: 0, name: 'Overclock', stats: { overclock: 1 }, desc: 'Your skills cost nothing and their cooldowns drop to the 0.1s minimum. Every 8 seconds of fighting you overheat and cannot act for 2 seconds.' },
  { id: 'forbidden_knifes_edge', angle: 30, name: "Knife's Edge", stats: { knifesEdge: 1 }, desc: 'Your hits cannot be evaded and are always Mega Crits (400% damage, ignores critical multiplier). Your maximum Life is 1.' },
  { id: 'forbidden_eternal_hunger', angle: 60, name: 'Eternal Hunger', stats: { eternalHunger: 1 }, desc: 'You cannot die while your Hunger is fed. Every kill feeds it for 5 seconds. If it starves while enemies are near, you die.' },
  { id: 'forbidden_chaos_inoculation', angle: 90, name: 'Chaos Inoculation', stats: { chaosInoculation: 1 }, desc: 'Immune to Chaos Damage. Maximum Life is 1. +100% More Maximum Energy Shield. Monster kills instantly recover 10% of Energy Shield.' },
  { id: 'forbidden_abyssal_pact', angle: 120, name: 'Abyssal Pact', stats: { abyssalPact: 1 }, desc: 'All Elemental Damage is converted to Chaos Damage, which keeps its increases and gains Chaos ones. Chaos damage bypasses monster shields and applies Wither.' },
  { id: 'forbidden_blood_gods_frenzy', angle: 150, name: "Blood God's Frenzy", stats: { bloodGodsFrenzy: 1 }, desc: 'Deal up to +200% More Damage the lower your Life is. Below 20% Life, gain +100% Attack/Cast Speed and instant Life Leech. Cannot drink Life Flasks; lose 5% Life/s in combat.' },
  { id: 'forbidden_iron_reflexes', angle: 180, name: 'Iron Reflexes', stats: { ironReflexes: 1 }, desc: 'All Evasion Rating is converted to Armour at 1.5x. Enemies that hit you suffer 50% reflected Physical Damage. Immune to Critical Strikes. You cannot Evade.' },
  { id: 'forbidden_glancing_blows', angle: 210, name: 'Glancing Blows', stats: { glancingBlows: 1 }, desc: 'Chance to Block Attacks and Spells is doubled. Maximum Block Chance is raised to 90%. Blocked hits deal 65% damage to you.' },
  { id: 'forbidden_soul_tether', angle: 240, name: 'Soul Tether', stats: { soulTether: 1 }, desc: '50% of all damage you take from any source is instantly inflicted directly onto the current monster as True Damage. Monsters gain +50% Attack and Cast Speed against you.' },
  { id: 'forbidden_anarchists_gambit', angle: 270, name: "Anarchist's Gambit", stats: { anarchistsGambit: 1 }, desc: '30% chance on hit to trigger Elemental Cataclysm (500% area burst of random element + Freeze, Shock, and Ignite). Skills cost 100% more Mana; enemy crits stun you for 1s.' },
  { id: 'forbidden_deaths_door', angle: 300, name: "Death's Door", stats: { deathsDoor: 1 }, desc: 'Instant Cull on any enemy below 30% Life! Bosses and rare foes drop +50% loot and double Gold. Enemies above 70% Life take 35% less damage and deal 20% more damage.' },
  { id: 'forbidden_echoes_of_the_void', angle: 330, name: 'Echoes of the Void', stats: { echoesOfTheVoid: 1 }, desc: 'Every attack and spell repeats a second time instantly at 80% effectiveness. You have 0 Armour and 0 Energy Shield.' },
];

// ---------- 3 Paired Cosmic Gateways (PoE Style) ----------

export const GATEWAYS = [
  { id: 'gateway_solar', pairId: 'gateway_lunar', name: 'Cosmic Gateway: Solar', stat: 'gatewaySolar' as StatKey },
  { id: 'gateway_lunar', pairId: 'gateway_solar', name: 'Cosmic Gateway: Lunar', stat: 'gatewayLunar' as StatKey },
  { id: 'gateway_astral', pairId: 'gateway_void', name: 'Cosmic Gateway: Astral', stat: 'gatewayAstral' as StatKey },
  { id: 'gateway_void', pairId: 'gateway_astral', name: 'Cosmic Gateway: Void', stat: 'gatewayVoid' as StatKey },
  { id: 'gateway_primal', pairId: 'gateway_divine', name: 'Cosmic Gateway: Primal', stat: 'gatewayPrimal' as StatKey },
  { id: 'gateway_divine', pairId: 'gateway_primal', name: 'Cosmic Gateway: Divine', stat: 'gatewayDivine' as StatKey },
];

// ---------- 6 Doomed Gates (5 Passive Points) ----------

export const DOOMED: (KeystoneSpec & { id: string; sec: ClassRegion; debuff: string })[] = [
  { id: 'doomed_blood_toll', sec: 'str', name: 'Gate of the Blood Toll', stats: { doomedBloodToll: 1 }, debuff: '40% less Maximum Life', desc: '40% less Maximum Life. Unlocks two greatly empowered Warrior wheels.' },
  { id: 'doomed_brittle_bones', sec: 'duelist', name: 'Gate of Brittle Bones', stats: { doomedBrittleBones: 1 }, debuff: 'Take 35% more Physical Damage', desc: 'Take 35% more Physical Damage. Unlocks two greatly empowered Duelist wheels.' },
  { id: 'doomed_glass_veil', sec: 'dex', name: 'Gate of Glass Veil', stats: { doomedGlassVeil: 1 }, debuff: 'Armour and Energy Shield are set to 0', desc: 'Armour and Energy Shield are set to 0. Unlocks two greatly empowered Ranger wheels.' },
  { id: 'doomed_withered_veins', sec: 'shadow', name: 'Gate of Withered Veins', stats: { doomedWitheredVeins: 1 }, debuff: 'Flasks cannot be used', desc: 'Flasks cannot be used. Unlocks two greatly empowered Shadow wheels.' },
  { id: 'doomed_shattered_mind', sec: 'int', name: 'Gate of the Shattered Mind', stats: { doomedShatteredMind: 1 }, debuff: 'Skills cost 150% more Mana', desc: 'Skills cost 150% more Mana. Unlocks two greatly empowered Mage wheels.' },
  { id: 'doomed_broken_covenant', sec: 'templar', name: 'Gate of Broken Covenant', stats: { doomedBrokenCovenant: 1 }, debuff: '-50% to all Elemental and Chaos Resistances', desc: '-50% to all Elemental and Chaos Resistances. Unlocks two greatly empowered Templar wheels.' },
];

/** Round the tree, each class's direction and start. */
export const CLASS_SECTORS: { key: ClassRegion; angle: number; start: string; name: string }[] = [
  { key: 'str', angle: -90, start: 'class_str', name: 'Warrior' },
  { key: 'duelist', angle: -30, start: 'class_strdex', name: 'Duelist' },
  { key: 'dex', angle: 30, start: 'class_dex', name: 'Ranger' },
  { key: 'shadow', angle: 90, start: 'class_dexint', name: 'Shadow' },
  { key: 'int', angle: 150, start: 'class_int', name: 'Mage' },
  { key: 'templar', angle: 210, start: 'class_strint', name: 'Templar' },
];

/** Keystones that kept the id they had before regions shared one set of slots. */
const KEYSTONE_IDS: Record<string, string> = { duelist_ks0: 'duelist_ks', shadow_ks0: 'shadow_ks', templar_ks0: 'templar_ks' };
export const keystoneId = (region: ClassRegion, slot: KeystoneSlot): string => KEYSTONE_IDS[`${region}_${slot}`] ?? `${region}_${slot}`;

/** What a road node gives, by the land it runs through: one attribute, or some of two where lands overlap. */
const ROADS: Record<ClassRegion | 'center', [name: string, stats: StatMap]> = {
  str: ['Strength', { str: ROAD_ATTRIBUTE }],
  duelist: ['Strength and Dexterity', { str: ROAD_OVERLAP, dex: ROAD_OVERLAP }],
  dex: ['Dexterity', { dex: ROAD_ATTRIBUTE }],
  shadow: ['Dexterity and Intelligence', { dex: ROAD_OVERLAP, int: ROAD_OVERLAP }],
  int: ['Intelligence', { int: ROAD_ATTRIBUTE }],
  templar: ['Intelligence and Strength', { int: ROAD_OVERLAP, str: ROAD_OVERLAP }],
  center: ['All Attributes', { allAttr: ROAD_OVERLAP }],
};

function build(): PassiveNode[] {
  const nodes: Record<string, PassiveNode> = {};
  const add = (n: Omit<PassiveNode, 'links' | 'stats'> & { stats?: StatMap }) => {
    if (nodes[n.id]) throw new Error(`Duplicate passive node ${n.id}`);
    return (nodes[n.id] = { stats: {}, ...n, links: [] });
  };
  const link = (a: string, b: string, curve?: [number, number, number, number]) => {
    if (!nodes[a] || !nodes[b]) throw new Error(`Tree layout links a missing node: ${nodes[a] ? b : a}`);
    if (!nodes[a].links.includes(b)) nodes[a].links.push(b);
    if (!nodes[b].links.includes(a)) nodes[b].links.push(a);
    if (!curve) return;
    (nodes[a].curves ??= {})[b] = curve;
    (nodes[b].curves ??= {})[a] = [curve[2], curve[3], curve[0], curve[1]];
  };
  const at = (id: string) => {
    const p = LANDMARKS[id];
    if (!p) throw new Error(`Tree layout has no position for ${id}`);
    return { x: p[0], y: p[1] };
  };

  // the Exile's centre, the notables round the crossing, and every class's start
  add({ id: EXILE_START, name: 'Exile', kind: 'start', region: 'center', ...at(EXILE_START) });
  CROSSING.forEach(([name, stats], i) => add({ id: `crossing_n${i}`, name, kind: 'notable', region: 'center', ...at(`crossing_n${i}`), stats }));
  for (const c of CLASS_SECTORS) add({ id: c.start, name: c.name, kind: 'start', region: c.key, ...at(c.start) });

  // roads
  for (const [id, x, y, region, land] of ROAD_NODES) {
    add({ id, name: ROADS[land][0], kind: 'travel', region, x, y, stats: ROADS[land][1] });
  }
  for (const [a, b, x1, y1, x2, y2] of ROAD_LINKS) link(a, b, x1 === undefined ? undefined : [x1, y1!, x2!, y2!]);

  // each class's Doomed Gate, keystones and pockets
  for (const { key } of CLASS_SECTORS) {
    const content = REGIONS[key];
    const doomed = DOOMED.find((d) => d.sec === key)!;
    add({ id: doomed.id, name: doomed.name, kind: 'doomed', region: key, ...at(doomed.id), stats: doomed.stats, desc: doomed.desc });
    for (const slot of KEYSTONE_SLOTS) {
      const ks = content.keystones[slot];
      const id = keystoneId(key, slot);
      add({ id, name: ks.name, kind: 'keystone', region: key, ...at(id), stats: ks.stats, desc: ks.desc });
    }
    for (const [slot, pocket] of Object.entries(content.clusters)) {
      const place = POCKETS[key][slot];
      if (!place) continue; // not a slot; scripts/tree-check.ts says so
      const [shape, x, y, turn, flip, scale, door, host, door2, host2] = place;
      const cluster = `${key}_${slot}`;
      const base = { region: key, cluster, pocket: pocket.name };
      const placed = placePocket(shape, pocket.notables.length as 1 | 2 | 3, x, y, turn, flip, scale, door2 === undefined ? [door] : [door, door2]);
      const count = { s: 0, n: 0, m: 0 };
      const ids = placed.nodes.map((p) => {
        const i = count[p.kind]++;
        const spot = { x: p.x, y: p.y, depth: p.depth };
        if (p.kind === 's') {
          const [name, stats] = pocket.smalls[i % pocket.smalls.length];
          return add({ ...base, id: `${cluster}_s${i + 1}`, name, kind: 'small', ...spot, stats }).id;
        }
        if (p.kind === 'n') {
          const notable = pocket.notables[i] ?? ['Unwritten', {}]; // trees.test.ts checks every slot is full
          return add({ ...base, id: `${cluster}_n${i + 1}`, name: notable[0], kind: 'notable', ...spot, stats: notable[1] }).id;
        }
        return add({ ...base, id: `${cluster}_m`, name: `${pocket.name} Mastery`, kind: 'mastery', ...spot, options: MASTERIES[pocket.mastery] ?? MASTERIES.life }).id;
      });
      for (const [a, b, curve] of placed.links) link(ids[a], ids[b], curve);
      link(host, ids[placed.doors[0]]);
      if (host2) link(host2, ids[placed.doors[1]]);
    }
  }

  for (const gw of GATEWAYS) {
    add({
      id: gw.id, name: gw.name, kind: 'gateway', region: 'center', ...at(gw.id), stats: { [gw.stat]: 1 }, gatewayPair: gw.pairId,
      desc: `Cosmic Gateway linked to ${gw.pairId}. Spend 4 Passive Points to activate conduit.`,
    });
  }
  for (const f of FORBIDDEN) add({ id: f.id, name: f.name, kind: 'keystone', region: 'forbidden', ...at(f.id), stats: f.stats, desc: f.desc });
  for (const [id, host] of SPURS) link(host, id);

  // a small node that leads nowhere gives half as much again, so the tip of a shape is worth a detour
  for (const node of Object.values(nodes)) {
    if (node.kind !== 'small' || node.links.length !== 1) continue;
    const half = (v: number) => (Number.isInteger(v) ? Math.ceil(v * 1.5) : Math.round(v * 15) / 10);
    node.stats = Object.fromEntries(Object.entries(node.stats).map(([k, v]) => [k, half(v ?? 0)]));
  }

  return Object.values(nodes);
}

export const PASSIVE_NODES: PassiveNode[] = build();
export const PASSIVE_BY_ID: Record<string, PassiveNode> = Object.fromEntries(PASSIVE_NODES.map((n) => [n.id, n]));

/** How many nodes in from the road each pocket's notables are, in order (n1 first). Deeper should mean stronger. */
export const POCKET_DEPTHS: Record<string, number[]> = {};
for (const n of PASSIVE_NODES) if (n.kind === 'notable' && n.cluster) (POCKET_DEPTHS[n.cluster] ??= []).push(n.depth!);

export const REGION_NAMES: Record<TreeRegion, string> = {
  str: 'Warrior',
  duelist: 'Duelist',
  dex: 'Ranger',
  shadow: 'Shadow',
  int: 'Mage',
  templar: 'Templar',
  center: "Exile's Crossing",
  forbidden: 'Forbidden',
};

export const MECHANIC_INFO: Record<Mechanic, { name: string; cls: string }> = {
  rage: { name: 'Rage', cls: 'Warrior' },
  riposte: { name: 'Riposte', cls: 'Duelist' },
  momentum: { name: 'Momentum', cls: 'Ranger' },
  malice: { name: 'Malice', cls: 'Shadow' },
  manaPower: { name: 'Mana is Power', cls: 'Mage' },
  martyr: { name: 'Martyr', cls: 'Templar' },
};
