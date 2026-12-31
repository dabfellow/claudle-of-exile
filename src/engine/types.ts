import { TREE_STAT_KEYS } from '../data/tree/stats';
import type { StationId } from '../data/hideout';
import type { Derived } from './stats';
import type { SkillNumbers, CombinedMods } from './gems';
import type { AscendancyId } from '../data/ascendancies';
import type { ClassId } from '../data/classes';
import type { TutorialMode } from '../data/tutorial';
import type { CultureId } from '../data/expedition';
import type { ScriptId } from '../data/deciphering';
import type { RuleUnlock, SkillPriority, TacticRule } from '../data/gems';
import type { MonsterArchetype } from '../data/monsterProfiles';
import type { PrepRuleCondition, PrepSlotKind } from '../data/prep';
import type { BossMechanic, MonsterSkill } from '../data/zones';
import type { FishingPort } from './fishing';
import type { DelveState } from './delve';
import type { SmeltingState } from './smelting';
import type { ForgingState } from './forging';
import type { ForgeSignature, WeaponMasterySignature } from '../data/forging';
import type { WoodcraftingState, WoodPlan } from './woodcrafting';
import type { CutSetup, GemcuttingState } from './gemFacets';
import type { ForagingState } from './foraging';
import type { AlchemyState } from './alchemy';
import type { CartographyState } from './cartography';
import type { SpecialMapKind } from '../data/cartography';
import type { RoughGem } from './roughGems';

export type SkillId = 'combat' | 'mining' | 'woodcutting' | 'harvesting' | 'thieving' | 'agility' | 'archaeology' | 'smelting' | 'smithing' | 'woodcrafting' | 'tailoring' | 'sawmilling' | 'alchemy' | 'gemcutting' | 'runecarving' | 'cooking' | 'cartography' | 'astrology' | 'fishing';
export const SKILL_IDS: SkillId[] = ['combat', 'mining', 'woodcutting', 'harvesting', 'thieving', 'agility', 'archaeology', 'smelting', 'smithing', 'woodcrafting', 'tailoring', 'sawmilling', 'alchemy', 'gemcutting', 'runecarving', 'cooking', 'cartography', 'astrology', 'fishing'];

export type Rarity = 'normal' | 'magic' | 'rare' | 'unique';

export type ItemSlotType =
  | 'weapon'
  | 'offhand'
  | 'helmet'
  | 'body'
  | 'gloves'
  | 'boots'
  | 'belt'
  | 'amulet'
  | 'ring';

/** Four ring fingers; a one-handed weapon can go in the off-hand to dual wield. */
export type EquipSlot = Exclude<ItemSlotType, 'ring'> | 'ring1' | 'ring2' | 'ring3' | 'ring4';

export type Tag =
  | 'weapon'
  /** weapon sub-tags: which mod pool a weapon rolls from (daggers and sceptres have both) */
  | 'attack_weapon'
  | 'caster_weapon'
  /** a weapon's attributes, for attribute mods */
  | 'str_weapon'
  | 'dex_weapon'
  | 'int_weapon'
  | 'shield'
  | 'helmet'
  | 'body'
  | 'gloves'
  | 'boots'
  | 'belt'
  | 'amulet'
  | 'ring'
  | 'armour'
  | 'str_armour'
  | 'dex_armour'
  | 'int_armour'
  /** hybrid armour pieces also carry their pair tag, for hybrid defence mods */
  | 'str_dex_armour'
  | 'str_int_armour'
  | 'dex_int_armour'
  | 'jewellery';

/** Every stat a character can have. Add new ones here; Stats and the stat engine pick them up. */
export const STAT_KEYS = [
  'woundmaker', 'wintersPyre', 'homecoming', 'borrowedTomorrow', 'theBuriedGrudge', 'debtOfStone', 'witchglassActive', 'stillHeartActive',
  'handsForgottenChoir', 'hollowCircuit', 'secondHeresy', 'worldheart', 'sumOfAllMore',
  // build uniques (engine/uniqueRules.ts)
  'exertedBleeds', 'quickdrawFirst', 'markChange', 'doomRing', 'lifeCostSpell', 'glassRampart', 'minionKinds', 'mutualCurse', 'sharedGrief',
  'candleKills', 'coldEngine', 'hungerBoss', 'openedDoor', 'loadedDice', 'stormLinger', 'decreeElements', 'secondHawk',
  'life', 'lifePct', 'lifeMore', 'lifeRegen', 'lifeRegenPct', 'lifeLeech', 'manaLeech', 'physMin', 'physMax', 'physPct',
  'fireMin', 'fireMax', 'coldMin', 'coldMax', 'lightMin', 'lightMax', 'chaosMin', 'chaosMax', 'chaosPct', 'chillChance', 'shockChance', 'elemPct', 'attackSpeedPct', 'moveSpeedPct',
  'attackSpeedMore', 'critChancePct', 'critMulti', 'armour', 'armourPct', 'armourMore', 'evasion',
  'evasionPct', 'fireRes', 'coldRes', 'lightRes', 'allRes', 'chaosRes', 'itemRarity', 'skillSpeed', 'skillXp', 'miningSpeed',
  'flaskEffect', 'flaskCharges', 'str', 'dex', 'int', 'allAttr', 'accuracy', 'mana', 'manaPct',
  'corruptionGemLevels', 'corruptionAllAttrPct', 'corruptionStrPct', 'corruptionDexPct', 'corruptionIntPct',
  'manaRegenPct', 'castSpeedPct', 'firePct', 'coldPct', 'lightPct', 'bleedPct', 'poisonPct', 'ignitePct',
  'ailmentPct', 'ailmentDuration', 'bleedDuration', 'poisonDuration', 'igniteDuration', 'bleedDurationFlat',
  'poisonDurationFlat', 'skillDuration', 'guardDuration', 'cooldownRecovery', 'guardCooldown',
  'manaCostReduction', 'stunChance', 'stunDuration', 'stunnedVuln', 'shieldEffect', 'extraChains',
  'extraBlocks', 'spellCritPct', 'spellCritMulti', 'lightCrit', 'chainMore', 'repeatMore', 'meleePct',
  'spellPct', 'projectilePct', 'bleedOnHit', 'blockChance',
  'dexSkillSpeed', 'buffMore', 'buffDurationFlat', 'warCryHeal', 'smokeExtra', 'afterGuardDamage',
  'guardArmourPct', 'lowLifeDamage', 'critFullLife', 'critLeech', 'overkillHeal', 'highLifeElem',
  'physAsLight', 'bleedBossMore', 'bleedVuln', 'multiAilmentVuln', 'poisonWeaken', 'igniteSpread',
  'chillOnHit', 'slamReduction', 'armourVsElem', 'elemTakenReduction', 'blockHeal', 'evadeHeal',
  'evadeSpeed', 'manaRegenFlat', 'lifeFlaskRecovery', 'manaFlaskRecovery', 'utilityFlaskDuration',
  'bloodPact', 'windDancer', 'mindOverFlesh', 'steadyHand', 'arcaneRecursion', 'bastion', 'energyShield',
  'energyShieldPct', 'esRechargePct',
  // local mods (docs/GAME.md): change only the item they're on
  'localPhysPct', 'localArmourPct', 'localEvasionPct', 'localEsPct',
  'physLeech', 'elemLeech', 'charXp', 'manaAsEs', 'spellBlock', 'poisonOnHit', 'burnChance',
  // flat damage added to spells at full effectiveness
  'spellFireMin', 'spellFireMax', 'spellColdMin', 'spellColdMax', 'spellLightMin', 'spellLightMax',
  // class mechanic knobs (docs/GAME.md): only the class with that mechanic uses them
  'rageMax', 'rageEffect', 'rageDecay', 'rageRegen', 'rageOnHitTaken', 'endlessFury',
  'ripostePct', 'riposteCooldown', 'riposteHeal', 'riposteCrit', 'riposteBleed', 'perfectForm',
  'momentumMax', 'momentumEffect', 'momentumRetain', 'momentumEvasion', 'perpetualMotion',
  'maliceMax', 'coupPct', 'maliceCritKeep', 'coupAilment', 'maliceOnHitTaken', 'thousandCuts', 'maliceOnHit',
  'manaPower', 'manaPowerFull', 'manaPowerEs', 'allOrNothing',
  'fervorPct', 'novaPct', 'novaHeal', 'novaEs', 'saintsSacrifice',
  // skill modifiers on uniques (docs/GAME.md ★): tweak one named skill
  'pummelHits', 'barrageArrows', 'parryBlocks', 'hammerConvert', 'meditateEs', 'infernalSpread',
  // forbidden keystones
  'overclock', 'knifesEdge', 'eternalHunger', 'chaosInoculation', 'abyssalPact', 'bloodGodsFrenzy',
  'ironReflexes', 'glancingBlows', 'soulTether', 'anarchistsGambit', 'deathsDoor', 'echoesOfTheVoid',
  // doomed node debuffs
  'doomedBloodToll', 'doomedBrittleBones', 'doomedGlassVeil', 'doomedWitheredVeins', 'doomedShatteredMind', 'doomedBrokenCovenant',
  // passive tree puzzle stats & gear synergies
  'cryoShatter', 'glacialBulwark', 'hypothermicCrit', 'permafrostConvert', 'aegisWard', 'ghostDance',
  'divineFlesh', 'recoupPct', 'defianceLowLife', 'runicConductor', 'masterArtisan', 'heavyArmorer',
  'jeweledHorizon', 'alchemicalCatalyst',
  'chaosInoculation', 'abyssalPact', 'bloodGodsFrenzy', 'ironReflexes', 'glancingBlows', 'soulTether', 'anarchistsGambit', 'deathsDoor', 'echoesOfTheVoid',
  // doomed node debuffs
  'doomedBloodToll', 'doomedBrittleBones', 'doomedGlassVeil', 'doomedWitheredVeins', 'doomedShatteredMind', 'doomedBrokenCovenant',
  // puzzle & playstyle archetype stats
  'cryoShatter', 'glacialBulwark', 'hypothermicCrit', 'permafrostConvert', 'aegisWard', 'ghostDance', 'divineFlesh', 'recoupPct',
  'defianceLowLife', 'runicConductor', 'masterArtisan', 'heavyArmorer', 'jeweledHorizon', 'alchemicalCatalyst',
  // cosmic gateways
  'gatewaySolar', 'gatewayLunar', 'gatewayAstral', 'gatewayVoid', 'gatewayPrimal', 'gatewayDivine',
  // minions (docs/GAME.md)
  'minionPct', 'minionLifePct', 'minionSpeedPct',
  // passive tree archetypes (docs/PASSIVE_TREE.md): conditional damage
  'bossDamagePct', 'cursedDamagePct', 'markedDamagePct', 'chilledDamagePct', 'shockedDamagePct', 'areaPct',
  'elemAttackPct', 'chaosDotPct', 'twoHandPct', 'oneHandPct', 'shieldDamagePct', 'dualWieldSpeed',
  'warcryActivePct', 'totemActivePct', 'exertedPct', 'physAsFire', 'damageAsChaos', 'forgeThorns', 'woodAccuracyPct', 'woodProjectileSpeed',
  // ...archetype scaling
  'curseEffect', 'curseDuration', 'minionMax', 'minionTaken', 'totemPct', 'totemLifePct', 'totemSpeedPct',
  'totemDuration', 'totemMax', 'markPct', 'markDuration', 'warcryEffect', 'warcryCooldown', 'exertionRate',
  'exertedRefund', 'stormPct', 'stormDuration', 'stormSpeedPct', 'doomPct', 'doomRate', 'poisonSpread',
  // ...defence
  'bossTakenReduction', 'highLifeReduction', 'totemActiveReduction', 'stormActiveReduction', 'maxElemRes',
  // ...the few "more" multipliers (Doomed wheels)
  'moreMelee', 'moreProjectile', 'morePoison', 'moreMinion', 'moreCold', 'moreStorm', 'moreTotem', 'moreMark',
  'moreWarcry', 'moreShield',
  // ...the 18 rule-changing notables
  'armourVsDot', 'warcryLinger', 'bleedStacks', 'steelTempest', 'ricochet', 'markPersist', 'extraCurse',
  'minionRevive', 'stormExtra', 'doomHalf', 'totemTaunt', 'resOvercap', 'rupture', 'accuracyCrit',
  'venomVolley', 'witherDot', 'esSteady', 'holyRetort',
  // unique mechanics & gold scaling
  'clingingHull', 'critGoldScale', 'goldFind', 'slothPyre', 'physCanShock', 'noElemDamage',
  'unblinkingFlare', 'cannotEvade', 'flaskReel', 'unwrittenNotable', 'blueprintRuin',
  'voidTouch', 'tectonicRupture', 'mirrorTwin', 'exileEcho', 'voidGaze', 'briarThorns',
  'novaShock', 'coupCull', 'corposantSurge', 'slackTideRefund', 'leviathanMend', 'kingsStride',
  // ascendancy BIS unique mechanics
  'ravagerFrenzy', 'anvilRetaliate', 'longshotSnipe', 'falconerTwin', 'wellspringCascade',
  'alchemistVolatile', 'matadorGrace', 'vanguardPhalanx', 'flagellantMartyr', 'lightkeeperPrism',
  'headsmanGuillotine', 'plaguewrightFester',
  // unique flask stats
  'karuiBlood', 'laviangaZeroMana', 'lionsRoarMoreMelee', 'bottledFaithCrit', 'dyingSunProj',
  // life skill stats on gear
  'inputSave', 'offlineSpeed', 'patientCrafter',
  'miningSpeed', 'gemChance', 'fossilChance', 'motherlode',
  'woodcuttingSpeed', 'birdsNest', 'resinChance', 'resinIlvl', 'heartwood',
  'harvestingSpeed', 'distiller', 'rareBlooms', 'greenhouse',
  'smithingSpeed', 'steadyTemper', 'smithMagic', 'grandmaster',
  'smeltingSpeed', 'woodcraftingSpeed',
  'alchemySpeed', 'bulkBrewer', 'qualityBrews', 'transmuter',
  'thievingSpeed', 'markerChance', 'alertReduce', 'cleanGetaway',
  'archaeologySpeed', 'artifactChance', 'wareDiscount', 'deepSurvey',
  'gemcuttingSpeed', 'gemcuttingXp', 'gemDustSave', 'masterCutter',
  'runecarvingSpeed', 'secondStroke', 'deepCuts', 'livingScript',
  'cookingSpeed', 'secondHelping', 'slowSimmer', 'headChef',
  'gatheringSpeed', 'productionSpeed',
  'cartographySpeed', 'secondCopy', 'mapFind', 'masterCartographer',
  // the passive tree's own stats (data/tree/stats.ts)
  ...TREE_STAT_KEYS,
  'saltCured',
] as const;

export type StatKey = (typeof STAT_KEYS)[number];

export type Stats = Record<StatKey, number>;

export type DamageType = 'phys' | 'fire' | 'cold' | 'light' | 'chaos';

export interface RolledMod {
  affixId: string;
  /** index into the affix's tier list (0 = lowest tier) */
  tier: number;
  values: number[];
  crafted?: boolean;
  fractured?: boolean;
  elevated?: boolean;
  corruptionRange?: [number, number][];
}

export interface Item {
  uid: number;
  baseId: string;
  ilvl: number;
  rarity: Rarity;
  name: string | null;
  prefixes: RolledMod[];
  suffixes: RolledMod[];
  uniqueId?: string;
  corrupted?: true;
  corruptionImplicit?: { id: import('../data/corruption').CorruptionImplicitId; value: number };
  lostBaseImplicits?: true;
  /** Locksmith's Wax: how the item looked when the impression was taken, ready to restore */
  impression?: Pick<Item, 'rarity' | 'name' | 'prefixes' | 'suffixes' | 'honed' | 'fractured' | 'elevated' | 'doomImplicit' | 'voidSlot'>;
  /** the one rune slot (docs/GAME.md): a rune id, apart from the modifiers, so no orb touches it */
  rune?: string;
  /** Ancient Whetstone: the affix id it last raised. Only counts while that modifier is on the item */
  honed?: string;
  /** Fractured Orb: the affix id permanently locked onto the item */
  fractured?: string;
  /** Exile's Doom Sigil: the affix id elevated to Tier 0 Doom tier */
  elevated?: string;
  /** Architect's Doom Sigil: the Doom Implicit modifier on the item */
  doomImplicit?: string;
  /** Void Sigil: whether the 7th modifier slot has been unlocked */
  voidSlot?: boolean;
  /** Tiered loot (1–5): higher tiers feature better mod rolls, higher affix tiers, and natural fractured mods / rare bases at T5 */
  itemTier?: 1 | 2 | 3 | 4 | 5;
  /** restored at the Relic Forge: the relic form id */
  relic?: string;
  /** Thieving 90: Locksmith's Wax restores left on this impression */
  impressionCharges?: number;
  /** Woodcutting: Living Heartwood implicit */
  heartwoodImplicit?: { stat: StatKey; value: number; text: string };
  /** Thieving: unrevealed Kroten Cipher choices (veiled affix ids) */
  veiledChoices?: string[];
  /** Thieving: Contraband Blueprint enchantment */
  contrabandEnchant?: 'weapon_phys_amp' | 'body_def_amp';
  /** Archaeology: Cultural Influences */
  influences?: ('giant' | 'surveyor' | 'rimebound')[];
  /** Smelting: Purified Flux base percentile bonus (0-15) */
  baseQuality?: number;
  /** Smelting: Seal-Steel metallurgical temper */
  metallurgicalTemper?: { id: string; stat: StatKey; value: number; text: string };
  /** Forging: Masterwork Honing has raised the honed modifier */
  masterworkHoned?: boolean;
  /** Woodcrafting: Experimented Frame id */
  experimentedFrame?: string;
  /** Alchemy: Jewellery Catalyst quality (5-20%) */
  catalyst?: { kind: 'vitality' | 'elemental' | 'ailment' | 'prismatic'; quality: number };
  /** Astrology: anointed notable id */
  anointed?: string;
  /** Astrology: ring Celestial Blessing */
  celestialBlessing?: { stat: StatKey; value: number; text: string };
  /** Fishing (Saltmere): Boundary-Salt cured */
  saltCured?: boolean;
  /** Local physical and defence quality earned at the forge. */
  quality?: number;
  forgeSignatures?: ForgeSignature[];
  weaponMasterySignature?: WeaponMasterySignature;
  forgeSinging?: true;
  dials?: number[];
  living?: { growth: number; ms?: number };
  balanced?: number;
}

export type InstillCondition = 'lowLife' | 'lowMana' | 'fullCharges' | 'bossCast' | 'savageHit' | 'elemHit' | 'chaosHit' | 'frostbite' | 'enemyRanged' | 'packStart';

export interface FlaskMod {
  affixId: string;
  value: number;
}

export interface FlaskInfusion {
  id: string;
  strength: number;
  strain: string;
}

export interface FlaskInstance {
  /** Alchemy 72: Enkindling Brew (replaces an Instilling enchantment) */
  enkindled?: 'effect' | 'duration';
  uid: number;
  flaskId: string;
  charges: number;
  /** flasks are normal, magic (1 prefix + 1 suffix), or unique */
  rarity: 'normal' | 'magic' | 'unique';
  ilvl: number;
  /** Alchemy overhaul: up to 2 infusions, or 3 on a grand flask */
  infusions?: FlaskInfusion[];
  grand?: boolean;
  prefixes: FlaskMod[];
  suffixes: FlaskMod[];
  /** enchantment from an Instilling Orb: use automatically on this condition */
  instill: InstillCondition | null;
  /** Alchemy mastery bonus: expanded charge reservoir */
  extraCharges?: number;
  /** Alchemy mastery bonus: prolonged duration */
  extraDurationPct?: number;
}

export interface Dot {
  /** Share of a player's ailment damage attributable to each monster. */
  sources?: Record<number, number>;
  /** Winter's Pyre exception: this ignite was seeded by cold, never generic fire. */
  coldSource?: boolean;
  /** Player ailment damage already emitted to the combat log. */
  reported?: number;
  kind: 'bleed' | 'poison' | 'ignite' | 'burn';
  dps: number;
  remainingMs: number;
  /** damage dealt so far (Hemorrhage bursts for part of it) */
  dealt: number;
  burst?: number;
  /** which skill applied it */
  gemId: string;
  /** Virulence: spreads to another enemy on death */
  spreads?: boolean;
  /** full duration, for effects that refresh it (Twist the Knife) */
  durationMs?: number;
  /** Pyre: the enemy explodes when it dies while this ignite burns */
  pyre?: boolean;
}

export interface MonsterInstance {
  uid: number;
  /** Damage to the player in the current DPS window, and in the last few completed ones (oldest first). */
  dealtToPlayer?: number;
  recentDealtToPlayer?: number[];
  /** older saves: the one last completed window, read once and then replaced by recentDealtToPlayer */
  lastDealtToPlayer?: number;
  defId: string;
  name: string;
  level: number;
  maxLife: number;
  life: number;
  damage: number;
  /** Archetype damage is for basic attacks; telegraphed boss damage keeps its old budget. */
  basicDamageMult?: number;
  archetype?: import('../data/monsterProfiles').MonsterArchetype;
  armour?: number;
  evasion?: number;
  es?: number;
  maxEs?: number;
  esDelayMs?: number;
  /** Recharge is a stat, not free extra pool: bosses keep their authored ward/recovery mechanics. */
  esRechargePct?: number;
  blockChance?: number;
  spellBlockChance?: number;
  critChance?: number;
  critMulti?: number;
  dotShare?: number;
  attackAilment?: 'poison' | 'bleed' | 'burn' | 'ignite';
  gearCheckWarning?: string;
  /** Original stats used for calibration and subsequent pool scaling. */
  budget?: { life: number; damage: number; attackMs: number; damageType: DamageType };
  dmgType: DamageType;
  /** basic attack or spell: what it's called, which it is, and its attack or cast time */
  attackName: string;
  attackKind: MonsterSkill['kind'];
  attackMs: number;
  attackTimer: number;
  isBoss: boolean;
  /** PoE-style monster rarity and its visible modifiers. Bosses are unique. */
  rarity: 'normal' | 'magic' | 'rare' | 'unique';
  mods: import('../data/monsterMods').MonsterModId[];
  xpMult: number;
  lootMult: number;
  regenPct: number;
  evasionPen: number;
  leechPct: number;
  /** Multiplier for area, chain and piercing hits. */
  areaTaken: number;
  /** boss mechanics and their timers (ms until the next use) */
  mechanics: BossMechanic[];
  timers: Partial<Record<BossMechanic, number>>;
  novaType: DamageType;
  slamType?: DamageType;
  /** Echoes: its pairs of old mechanics, and which pair it's on */
  echoes?: [BossMechanic, BossMechanic][];
  echoPhase?: number;
  /** remaining cast time in ms, or -1 when not casting */
  casting: number;
  /** what is being wound up, and its full cast time */
  castKind: 'slam' | 'nova' | 'channel' | null;
  castTotal: number;
  /** this boss's own wind-ups */
  casts: Record<'slam' | 'nova' | 'channel', MonsterSkill>;
  enraged: boolean;
  /** boss barrier: absorbs damage; heals the boss if still up when wardMs runs out */
  ward: number;
  wardMax: number;
  wardMs: number;
  wardsUsed: number;
  res: { fire: number; cold: number; light: number; chaos: number };
  /** burn, chill and shock built up against its ailment threshold (combat.ts `ailmentThreshold`) */
  build?: { burn: number; chill: number; shock: number };
  dots: Dot[];
  stunMs: number;
  /** a boss's Stagger, filled by your stuns, and how many times it has been staggered (each needs more; combat.ts `staggerMax`) */
  stagger?: number;
  staggers?: number;
  frozenMs: number;
  /** armour broken: takes more damage while > 0 */
  vulnMs: number;
  /** chilled: attacks slowed while > 0 */
  chillMs: number;
  /** shocked: takes more damage while > 0, by how much shock has built up */
  shockMs?: number;
  /** the one curse it carries */
  curse?: Curse;
  /** Rend: stacks of increased physical damage taken, from hits that rend; all fall off together */
  rend?: { gemId: string; stacks: number; pctPerStack: number; remainingMs: number };
  /** Sanctum Thorns: % increased physical damage taken, and how long is left */
  briarPct?: number;
  briarMs?: number;
  /** a boss with living martyrs: nothing can hurt it */
  chained?: boolean;
  /** how many times this boss has chained martyrs */
  martyrWaves?: number;
  /** a Chained Martyr: it stands still, never attacks and only takes hits aimed at it */
  martyr?: boolean;
  /** pack members are scaled down; xp and loot scale with them */
  scale: number;
  /** a Hulking monster: big, slow, hits hard, worth more xp, and shrugs off area and chain hits (see makeHulking) */
  hulking?: boolean;
  /** damage-over-time accumulated since the last report */
  dotAcc: number;
  dotTimer: number;
  /** kill already processed */
  dead: boolean;
  /** where it stands on the battlefield (engine/battlefield.ts), ms until its next step forward, and how long a step takes */
  cell: number;
  stepMs: number;
  moveMs: number;
  /** its basic spell leaves hazardous ground under the player */
  attackGround: boolean;
  /** the high peaks: its cold ground is Frozen, not Chilled */
  rime?: boolean;
  /** the ground it lays, when that isn't what its element leaves behind */
  groundKind?: GroundKind;
  /** channels of this boss that have landed: each leaves it stronger */
  surges?: number;
  /** ms into the channel, and how many of its pulses have gone off */
  channelMs?: number;
  pulses?: number;
  /** Doom meter (0–20): fills with hits from doom skills, detonates at 20 as chaos burst */
  doom?: number;
  /** ms accumulated since last hit, for doom decay (1 per second without a hit) */
  doomDecayMs?: number;
  /** doomHits: what the hits that built its Doom have dealt */
  doomDealt?: number;
  /** killed by a coldShatter or poisonBlast burst, so it doesn't burst itself */
  burstKill?: boolean;
  /** Mark applied by a Mark skill: stacks on every hit, bursts when full */
  mark?: {
    kind: string;
    stacks: number;
    maxStacks: number;
    remainingMs: number;
    burst: { damage: [number, number]; type: DamageType; radius?: number; extraEffect?: string; weaponPct?: number };
    /** how much its gem's level raises the burst */
    power?: number;
    /** the special effects of the supports on the gem that laid it, read when it bursts */
    specials?: string[];
    /** what your hits have dealt while it's on */
    dealt?: number;
  };
  /** Corrosion, Corruptor, Nihil: chaos resistance taken away, for this long */
  chaosShred?: number;
  chaosShredMs?: number;
  /** Withering Touch: each stack is 5% increased chaos damage taken (up to 10), while the timer runs */
  wither?: number;
  witherMs?: number;
  /** Sure Thing: a Quickdraw has already hit it */
  quickdrawn?: boolean;
  /** crushed by an Anvil's armour: takes more physical damage */
  crushMs?: number;
  witherAcc?: number;
  /** Primal Force: deals 20% less damage while this runs */
  weakenMs?: number;
  /** Map tier identity: Elite pack monster */
  elite?: boolean;
  /** Map tier identity: Permanent enrage (30% speed, 40% damage) */
  permEnrage?: boolean;
  /** Map tier identity: Twin boss lieutenant or main boss sharing a Life pool */
  twinOf?: number;
  isTwin?: boolean;
  /** Doomed Maps: Revenant monster revives once at 30% Life */
  revenant?: boolean;
  /** Doomed Maps: Warded threshold (6s damage immunity at 60% Life) */
  doomedWardUsed?: boolean;
  immuneMs?: number;
  /** Hard Boss: Cracked Fault weak point object (0 damage, shatters to break Ossuar/Crownless plating) */
  weakPoint?: boolean;
  weakPointExpireMs?: number;
  /** Hard Boss: Ossuar plated carapace state */
  plated?: boolean;
  platingBreakMs?: number;
  platingStacks?: number;
  /** Hard Boss: Mother Vael Choir Singer role */
  choir?: 'mending' | 'wall' | 'haste';
  /** Hard Boss: Twin Regents guard and bonded partner uid */
  guardedMs?: number;
  regentPartner?: number;
  /** Hard Boss: The Undertow damage taken during a Deep Call channel */
  channelDmgTaken?: number;
  /** Hard Boss: The Crownless current phase (1, 2, 3) */
  crownlessPhase?: 1 | 2 | 3;
  /** Uber Boss: The First Exile adapted stance */
  mirrorStance?: 'melee' | 'projectile' | 'spell';
  /** Uber Boss: The Architect of Ruin current ruin phase (1..6) */
  ruinPhase?: number;
  /** Uber Boss: The Void Sovereign carapace state */
  voidShielded?: boolean;
  voidBuildup?: number;
  voidVulnMs?: number;
}

/** A curse on a monster, with its numbers already scaled for gem level, supports and bosses. */
export interface Curse {
  gemId: string;
  remainingMs: number;
  durationMs: number;
  physTaken: number;
  resPen: number;
  dealLess: number;
  slow: number;
  /** Marked for Death, Intimidate: % more damage taken from everything */
  allTaken?: number;
  /** Intimidate: % slower attacks */
  attackSlow?: number;
  /** Contagion: jumps to another enemy when this one dies */
  spreads?: boolean;
  /** Wither Will: killing this enemy heals you */
  withers?: boolean;
  /** Stigmata: % increased damage taken from bleeding */
  bleedTaken?: number;
  /** Weeping Wounds: your hits on this enemy cause Bleeding */
  weeping?: boolean;
  /** Burden: % longer stuns and % more Stagger */
  stunTaken?: number;
  /** Dead Weight: takes more damage while stunned */
  crushing?: boolean;
  /** Death Warrant: the share of what the enemy takes that lands again, what it has taken so far, and whether its neighbours pay too */
  warrant?: number;
  owed?: number;
  collective?: boolean;
  /** Twin Hexes: how many curses this one carries (1 when left out) */
  count?: number;
  /** Twin Hexes: this curse before the other one's effect was added to it */
  own?: Curse;
}

export type GroundKind = 'burning' | 'chilled' | 'frozen' | 'shocked' | 'caustic' | 'stormwater' | 'unholy';

/** A hazard on a battlefield cell (the player's, hurting monsters) or under the player (cell -1, a monster's). */
export interface Ground {
  cell: number;
  sourceUid?: number;
  kind: GroundKind;
  dps: number;
  remainingMs: number;
  durationMs: number;
}

/** One of the player's minions on the field. Everything it does comes from the skill gem that called it, read live from the bar. */
export interface Minion {
  uid: number;
  gemId: string;
  name: string;
  /** the monster art it wears */
  art: string;
  cell: number;
  life: number;
  maxLife: number;
  /** how many of these the gem keeps up, for "its effect is not active" */
  max: number;
  /** steps it can hit across */
  reach: number;
  /** % less damage taken */
  tough?: number;
  /** takes this % of each hit that lands on the player */
  shares?: number;
  taunts?: boolean;
  /** Grave Pact: it already rose again this pack */
  risen?: boolean;
  /** ms until its next hit, and until its next step */
  attackMs: number;
  stepMs: number;
  /** only temporary minions have these */
  remainingMs?: number;
  durationMs?: number;
}

/** A storm on the field: it hits whatever stands in its cells every so often, until it blows out. */
export interface Storm {
  uid: number;
  gemId: string;
  center: number;
  cells: number[];
  /** how many of these the gem keeps up, for "its effect is not active" */
  max: number;
  /** ms until its next strike */
  pulseMs: number;
  remainingMs: number;
  durationMs: number;
  /** Wake: raised with a Surge */
  surged?: boolean;
}

export interface Buff {
  /** flask id or skill gem id, or echo_<flask id> */
  id: string;
  /** 'echo' is an Echo infusion's share of another flask's infusions: it isn't an active flask */
  source: 'flask' | 'skill' | 'echo';
  remainingMs: number;
  durationMs: number;
  stats?: Partial<Record<StatKey, number>>;
  moreDamage?: number;
  /** % of max life regenerated per second (negative drains, never below 1 life) */
  regenPct?: number;
  /** % of max energy shield restored per second */
  esRegenPct?: number;
  /** Blood Frenzy: kills extend the buff, up to this long */
  extendMaxMs?: number;
  /** Resounding Cry: this warcry's more damage also empowers your totems */
  resounding?: boolean;
  /** a Warcry's buff (Warlord's Call keeps these up until the pack falls) */
  warcry?: boolean;
  /** Void Voice: hits have this % chance to poison while it lasts */
  poisonChance?: number;
  /** Death Rattle: the next corpse bursts for this % of its Life */
  rattle?: number;
  /** Dark Howl: % chance for a spell's hit to turn to chaos */
  spellChaos?: number;
  /** Carnage: kills explode onto the nearest enemy while it lasts */
  carnage?: boolean;
  /** Tailwind: hazards under you burn out as if you were running */
  outpace?: boolean;
  /** flask buffs: the flask's own effect multiplier */
  mult?: number;
  /** a buff that stacks with each use (Battle Rhythm): how many it has, its stats already multiplied in */
  stacks?: number;
}

export interface SupportGemInstance {
  uid: number;
  supportId: string;
  facets?: string[];
  /** Facet Dust and Containment Prisms */
  quality?: number;
  altQuality?: 'divergent' | 'phantasmal';
  corrupted?: boolean;
  rough?: RoughGem;
}

export interface SkillGemInstance {
  uid: number;
  gemId: string;
  level: number;
  xp: number;
  facets?: string[];
  /** Facet Dust and Containment Prisms */
  quality?: number;
  altQuality?: 'divergent' | 'phantasmal';
  corrupted?: boolean;
  rough?: RoughGem;
  supports: (SupportGemInstance | null)[];
  /** extra support sockets from Orbs of Expansion */
  extraSlots: number;
  /** when it fires on its own: every rule has to pass, so a second rule narrows the first */
  rules: TacticRule[];
  priority: SkillPriority;
  reserveMana?: boolean;
}

export interface HealOverTime {
  resource: 'life' | 'mana';
  perMs: number;
  remainingMs: number;
  /** Blood of the Karui: restores full Life when the heal finishes */
  karuiEndFull?: boolean;
  isFlask?: boolean;
  flaskId?: string;
}

export type EncounterTravelStage = 'travel' | 'approach' | 'contact';

export interface CombatRuntime {
  pendingArrows?: {
    remainingMs: number;
    derived: Derived;
    numbers: Omit<SkillNumbers, 'mods'> & { mods: Omit<CombinedMods, 'specials'> & { specials: string[] } };
    targetUids: number[];
    actor: Pick<GameState, 'character' | 'ascendancy' | 'life' | 'mana' | 'settings'>;
    offence: Pick<CombatRuntime, 'asc' | 'ambush' | 'empowered' | 'counterweightMore' | 'shield' | 'retort' | 'storedDamage' | 'buffs' | 'manaFrac' | 'riposting' | 'decreeMult' | 'misdirect' | 'skillCount' | 'mech' | 'mechDamage'>;
  }[];
  returningArrow?: boolean;
  arrowPath?: number[];
  zoneId: string;
  /** Architect's Compass / First Exile's Covenant: spell and skill cast counters */
  spellCount?: number;
  skillCount?: number;
  /** Monster-inflicted ailments, independent from ground and the act-specific Frostbite mechanic. */
  playerDots?: Dot[];
  playerChillMs?: number;
  playerShockMs?: number;
  playerBuild?: { burn: number; chill: number; shock: number };
  monsters: MonsterInstance[];
  /** Real monsters approaching from outside the playable field. IDs, rarity
   * and remaining world distance persist across save/load; the pack counts
   * toward the map and becomes targetable only when it reaches a free gate. */
  incomingPack?: { members: MonsterInstance[]; gate: number; distance: number; totalDistance: number; gearCheck: boolean; gearCheckName?: string; stage?: EncounterTravelStage };
  /** the player has sent for the boss; it comes once the field is clear */
  challenged?: boolean;
  /** farming this area's beaten boss: it alone comes back, and bossRespawnMs is the wait until it does */
  bossFarm?: boolean;
  bossRespawnMs?: number;
  /** Boss entry delay, and legacy pre-roaming saves/test fixtures. Ordinary mobs approach by world distance. */
  spawnMs: number;
  /** The randomly chosen entry hex for the next opening pack. */
  spawnCell?: number;
  /** ms until each edge gate (battlefield EDGE_CELLS) sends its next monster */
  gates?: number[];
  /** Number of normal packs spawned in a campaign area that has an authored pack. */
  campaignPacks?: number;
  /** the monster the player clicked to focus, the one the last skill went for, and the one being closed in on */
  lockedUid?: number;
  targetUid?: number;
  closingUid?: number;
  /** time until the player's next action, and how long the current one takes */
  actionMs: number;
  actionTotal: number;
  /** gem id of the skill being used right now (for the UI) */
  using: string | null;
  cooldowns: number[];
  /** skill-bar slot the player asked to cast manually */
  queued: number | null;
  rotationNext?: number;
  buffs: Buff[];
  heals: HealOverTime[];
  /** Borrowed Tomorrow / Blood God's Frenzy: rolling 1s window instant leech log */
  instantLeechLog?: { time: number; amount: number }[];
  shield: number;
  shieldMax: number;
  /** ms until energy shield starts recharging (reset by every hit taken) */
  esDelayMs: number;
  blocks: number;
  evadeMs: number;
  /** signature support state */
  glacial: boolean;
  /** Barbed Ward: what the shield hits back for when it breaks */
  barbedWard?: number;
  /** Recoil: the shield stuns what's in melee range when it breaks */
  recoil?: boolean;
  /** Radiance: what the shield strikes every enemy for when it breaks */
  radiance?: number;
  /** a heavy skill coming down: paid for, it lands when actionMs runs out, and waits there for something to hit */
  windup?: {
    gemUid: number;
    targetUid?: number;
    manual: boolean;
    manaFrac: number;
    /** Worldbreaker: damage taken since it started */
    stored?: number;
    /** Goaded: hits shorten it */
    goaded?: boolean;
    /** Unmoved: hits do less */
    braced?: boolean;
  };
  /** what the blow coming down adds, from `windup.stored` */
  storedDamage?: number;
  /** Royal Decree: the share of their damage the spells it calls deal, only while it's calling them */
  decreeMult?: number;
  /** Eternal Ward: the shield outlives its timer */
  holdShield?: boolean;
  /** a heavy kill swings on: the next wind-up takes this share of its time */
  windupCarry?: number;
  retaliate: boolean;
  ambush: boolean;
  flurryStacks: number;
  /** Phantom mastery: next hit after a guard is stronger */
  empowered: boolean;
  /** Counterweight: Parry with its signature is up, and % more damage stored for the next attack */
  counterweight?: boolean;
  counterweightMore?: number;
  /** Steel Tempest: attacks used this fight */
  attackCount?: number;
  /** Holy Retort: damage blocked since your last attack, added to it as fire */
  retort?: number;
  /** Grave Pact: minions waiting to rise again (once per pack), with ms left */
  rising?: { minion: Minion; ms: number }[];
  /** Misdirection: a hit was evaded since the last Feint */
  misdirect?: boolean;
  /** auto-flee has taken over the player's pace, and ms until fleeing loses the next monster */
  fleeing: boolean;
  shakeMs: number;
  /** hazards on the field and under the player; ground damage to the player is reported once a second */
  ground: Ground[];
  /** Surefoot: hazards under the player do nothing while > 0 */
  groundProofMs?: number;
  /** Frostbite stacks on the player */
  frostbite?: number;
  /** frozen solid: no actions until this runs out */
  frozenMs?: number;
  /** stunned by enemy crit under Anarchist's Gambit: no actions until this runs out */
  playerStunMs?: number;
  groundAcc: number;
  groundTimer: number;
  /** the player's minions and storms; both stay on the field between packs, and neither survives leaving the area */
  minions?: Minion[];
  storms?: Storm[];
  /** the DPS meter: damage dealt in the last finished window and the current one */
  dealt: number[];
  /** how far through the current window the meter is */
  dealtMs: number;
  /** class mechanic meter: Rage, Momentum or Malice stacks, or Fervor % (engine/mechanics.ts) */
  mech: number;
  /** Martyr: incoming damage that filled the current Fervor */
  mechDamage: number;
  /** Riposte cooldown, and whether the hit being rolled is a riposte */
  riposteMs: number;
  riposting: boolean;
  /** Mana is Power: recent-spending fraction when the current skill started. */
  manaFrac: number;
  /** Mana is Power: mana paid during the rolling four-second window. */
  manaSpent?: { amount: number; remainingMs: number }[];
  /** Momentum: landed hits can only strip stacks once during this grace window. */
  momentumHitGraceMs?: number;
  /** Overclock: time spent running hot, and time left locked up */
  heatMs: number;
  overheatMs: number;
  /** Eternal Hunger: time left before you starve */
  hungerMs: number;
  /** what the character's ascendancy keeps track of in a fight */
  asc: AscendancyRuntime;
  /** Exertion charge counter (0–5): builds with player hits, spent by Exertion-tagged skills */
  exertion?: number;
  /** the skill being used right now fired Exerted (its hits read this) */
  exerting?: boolean;
  /** Hair Trigger: time before a crit can refill Exertion again */
  hairTriggerMs?: number;
  // the passive tree's hit rules (engine/treeRules/hits.ts)
  /** time left on the bonus after a kill */
  killMs?: number;
  /** Revenge: damage taken lately, until your next hit */
  revenge?: { amount: number; ms: number }[];
  /** the first hit after a guard will repeat */
  guardEcho?: boolean;
  /** the last skill used, and how many different ones came before it in a row */
  rotation?: { last: string; stacks: number };
  /** a minion's or storm's hit is being rolled */
  proxying?: boolean;
  // the passive tree's event rules (engine/treeRules/events.ts)
  /** Cold Engine: damage dealt since the last overheat. Shared Grief: damage taken and waiting to be reflected */
  engineDealt?: number;
  grief?: number;
  griefMs?: number;
  /** supports that act on a wait of their own: Answering Choir, Draught, Afterimage */
  extraMs?: { choir?: number; draught?: number; afterimage?: number };
  /** Deep Reserves: time left on each skill's last use, and which skills' latest use came within that */
  usedMs?: Record<string, number>;
  usedAgain?: Record<string, boolean>;
  /** Chain Reaction: the skill whose hit just killed, and whether the free use is going off now */
  chainFire?: string;
  chainFiring?: boolean;
  /** Void Ward: % of chaos damage over time the shield takes */
  chaosAbsorb?: number;
  /** Afterimage: the next plain hit misses */
  evadeNext?: boolean;
  /** Martyrdom Brand: what its shield has absorbed and not paid back */
  brandAbsorbed?: number;
  /** Living Rampart: what the shield up now has soaked, and what ended shields add to your next hit */
  rampartSoaked?: number;
  rampartStored?: number;
  /** blades stored by evading, thrown by your next attack */
  blades?: number;
  /** time before a killing hit can be survived again */
  deathWardMs?: number;
  /** a minion died recently */
  minionDeathMs?: number;
  /** spells paid for, toward the next free one */
  paidSpells?: number;
  /** Rally the Fallen: recent kills (one fades every two seconds), and the time toward the next fading */
  corpses?: number;
  corpseFadeMs?: number;
  /** Active totems placed by totem skills. `specials` are its gem's supports; `tauntMs` is Totem Vanguard's taunt left. */
  totems?: { gemId: string; life: number; maxLife: number; remainingMs: number; nextAttackMs: number; specials?: string[]; tauntMs?: number; replacement?: boolean; second?: boolean }[];
  /** Hard Boss: The Undertow cold tide stacks slowing player actions */
  tideStacks?: number;
  /** Hard/Uber Boss: elapsed fight time in ms for the 5-minute escalating enrage */
  fightElapsedMs?: number;
  /** Uber Boss: player's most recent skill style for The First Exile's stance adaptation */
  lastPlayerStyle?: 'melee' | 'projectile' | 'spell';
}

/** Ascendancy state that lasts as long as a fight (engine/combat.ts). Unused fields stay at zero. */
export interface AscendancyRuntime {
  /** Ravager: time left on a Rampage, its full length so far, and how long No Mercy holds the drain */
  rampageMs: number;
  rampageTotal: number;
  holdMs: number;
  /** Falconer: ms to the hawk's next attack, and whether the hit being rolled is the hawk's */
  hawkMs: number;
  hawking: boolean;
  /** Last Arrow: the next hit can't miss and is a crit */
  sureCrit: boolean;
  /** Crowd's Roar: ms until a crit counts again */
  crowdMs?: number;
  /** Matador: Ripostes in a row */
  streak: number;
  /** Wellspring: a Surge is paid for and waiting for its spell to land */
  surging: boolean;
  /** Lightkeeper: novas stored, the damage that filled them, and Dawn waiting to absorb a wind-up */
  novas: number;
  novaDamage: number;
  dawn: boolean;
  /** whether monsters were on the field last step: an empty field starting to fill is a new fight */
  fighting: boolean;
}

/** When a Lightkeeper's stored novas go off on their own. */
export type NovaRelease = 'full' | 'windup' | 'lifeLow' | 'manual';

/** A character's ascendancy (docs/GAME.md). */
export interface AscendancyState {
  id: AscendancyId | null;
  /** allocated nodes; the gate comes free with the choice and isn't listed */
  nodes: string[];
  /** trials passed: the first opens the choice; all four grant points with no node-specific locks */
  trials: number;
  /** points earned */
  points: number;
  /** Next: Malice kept for the next fight */
  carry: number;
  /** Falconer: what the hawk goes for, set apart from the player's own targeting */
  hawk: Targeting;
  release: NovaRelease;
}

/** What a Craft until… activity spends each step: an orb (optionally with a Fossil or Forger's Seal) or an Essence. */
export type CraftMethod = { orb: string; fossil?: string | null; sealed?: string | null } | { essence: string };

/** Woodcutting: Felling giants (docs/WOODCUTTING_GIANTS.md, engine/woodcutting.ts). */
export type GiantPart = 'crown' | 'limbs' | 'trunk' | 'heart';
export type GiantSize = 'small' | 'medium' | 'large' | 'legend' | 'worldtree';
export interface Giant {
  id: string;
  /** the region's wood id (ash, oak, ...) */
  region: string;
  size: GiantSize;
  quirks: string[];
  legendId?: string;
  /** the player's own grown World Tree */
  worldTree?: boolean;
  parts: Record<GiantPart, { hp: number; max: number }>;
  fallen: boolean;
  /** what each part has given so far */
  yields: Record<GiantPart, Record<string, number>>;
  /** splinters the fall made */
  splinters: number;
}
export interface FellingCard {
  id: string;
  region: string;
  size: GiantSize;
  quirks: string[];
  legendId?: string;
  worldTree?: boolean;
  yields: Record<GiantPart, Record<string, number>>;
  splinters: number;
  /** the heart was skipped with Move on */
  movedOn?: boolean;
  at: number;
}
/** `sawmill` is kept only so old saves load: planks moved to Woodcrafting (2026-11-22). */
export type LodgeId = 'scoutTower' | 'dryingShed' | 'whetstone' | 'sapBuckets' | 'logRack' | 'heartChisel' | 'sawmill' | 'trophyWall';
export interface GiantState {
  current: Giant | null;
  /** giants left part-cut when you moved to another region, by region; you pick them back up when you return */
  waiting: Record<string, Giant>;
  /** giants felled per region: familiarity makes that region's special giants more common */
  felled: Record<string, number>;
  order: {
    /** the region you are cutting in; 'auto' is the highest unlocked */
    region: string;
  };
  lodge: Record<LodgeId, number>;
  legends: string[];
  /** when and what each legend gave, for the Trophy Wall */
  legendLog: Record<string, { at: number; yields: Record<string, number> }>;
  worldTree?: { plantedAt: number };
  pendingCards: FellingCard[];
  /** counter for giant ids */
  seq: number;
}

/** When a Craft until… activity stops. `minTier` is an affix tier index (higher is better). */
export type StopRule = { kind: 'has'; affixId: string; minTier?: number } | { kind: 'twoOf'; affixIds: string[] };

export type Action =
  | { kind: 'project'; runId: number }
  /** `double`: a mini-game hit in its double zone, so the next finish pays out twice */
  | { kind: 'skill'; actionId: string; progress: number; focus?: number; double?: boolean; /** Woodcutting: the giant part being cut */ part?: GiantPart; delveLayer?: number; woodPlan?: WoodPlan; cut?: CutSetup }
  | { kind: 'combat'; zoneId: string }
  | { kind: 'craft'; uid: number; method: CraftMethod; rule: StopRule; progress: number; steps: number }
  | { kind: 'heist'; jobId: string; room: number; lastRoom: number; progress: number; take: Record<string, number>; focus?: number; double?: boolean; crew?: string[]; spent?: string[]; tactic?: 'bypass' | 'greed'; tacticRogue?: string; scouted?: number; prep?: string[] }
  | null;

/** Smithing catalyst slot: a Fossil biases the roll of a Magic base, Resin raises item level. */
export interface SmithCatalyst {
  fossil: string | null;
  resin: string | null;
  /** keep smithing until a Magic base rolls one of the Fossil's modifiers */
  until: boolean;
  /** while repeating, salvage the bases that miss */
  salvageMisses: boolean;
  /** With the bench built, salvage new bases when both the inventory and stash are full. */
  salvageFull: boolean;
  /** with the bench built: salvage every new base, for levelling Smithing */
  salvageAll: boolean;
}

/** The three Town shops. */
export type ShopId = 'magic' | 'armour' | 'gems';

export interface VendorOffer {
  id: number;
  shop: ShopId;
  kind: 'item' | 'flask' | 'currency' | 'gem' | 'support';
  item?: Item;
  flask?: FlaskInstance;
  gemId?: string;
  supportId?: string;
  currencyId?: string;
  qty?: number;
  price: number;
}

/** how fast the player pushes through an area: sets how often new monsters arrive */
export type Movement = 'flee' | 'walk' | 'run';
export type Posture = 'brawler' | 'kiter' | 'cautious';

/** Which monster skills go for: a priority group first, then an order inside it (nearest breaks ties). */
export type TargetPriority = 'none' | 'boss' | 'ranged' | 'ailing';
export type TargetOrder = 'closest' | 'farthest' | 'lowest' | 'highest';
export interface Targeting {
  priority: TargetPriority;
  order: TargetOrder;
}

export interface Settings {
  autoSalvage: Record<Rarity, boolean>;
  craftFillFirst?: 'inventory' | 'stash';
  autoSalvageCraftedGear?: boolean;
  /** Class loot filter: automatically salvage non-unique gear that does not fit your class attribute/defences */
  filterOffClassLoot?: boolean;
  /** Active custom loot filter id, or null if using standard settings */
  activeLootFilterId?: string | null;
  /** User-created and preset custom loot filters that can be swapped between */
  customLootFilters?: import('./lootFilter').CustomLootFilter[];
  /** Level-scaled preset, category overrides and ordered custom loot rules. */
  lootFilter?: import('./lootFilter').LayeredLootFilter;
  /** Saved loot filters the player switches between. The active one is edited live in `lootFilter`. */
  lootFilterProfiles?: import('./lootFilter').LootFilterProfile[];
  activeLootFilterProfileId?: string;
  reducedMotion: boolean;
  movement: Movement;
  /** Legacy posture carried in old saves and feedback snapshots. */
  posture?: Posture;
  /** flee on low life, then resume the chosen pace once healed */
  autoFlee: boolean;
  /** a ready boss comes on its own instead of waiting to be challenged */
  autoBoss: boolean;
  /** travel to the next area once this area's boss is down */
  autoNextZone?: boolean;
  targeting: Targeting;
  /** Legacy: the Tree page's old private copy of the profiles. Folded into GameState.passiveProfiles on load. */
  activePassiveProfileId?: number;
  passiveProfiles?: PassiveProfile[];
  /** currencies shown in the top bar, pinned from the Stash (at most 5); none when missing */
  pinnedCurrencies?: string[];
}

export interface PassiveProfile {
  id: number;
  name: string;
  passives: string[];
  masteries: Record<string, number>;
  linkedGearId: number | null;
  linkedSkillId: number | null;
  linkedAtlas: string | null;
  crossLinkGear: boolean;
  crossLinkSkills: boolean;
  crossLinkAtlas: boolean;
}

export interface Lifetime {
  /** Recorded from this update onward; historical death locations were not saved. */
  deathZones?: Record<string, number>;
  kills: number;
  bossKills: number;
  deaths: number;
  itemsLooted: number;
  orbsUsed: number;
  salvaged: number;
  /** drops the loot filter hid (discarded without salvage) */
  hiddenByFilter?: number;
  flasksDrunk: number;
  flasksBrewed: number;
  mealsEaten: number;
  mapsDrawn: number;
  itemsSmithed: number;
  gathered: number;
  benchCrafts: number;
  raresFound: number;
  uniquesFound: number;
  /** Exile achievement: Ysolde kills with no unique equipped */
  exileBareKills?: number;
  /** Unbroken achievement: 1 once the Last King falls to a character that has never died */
  act6Deathless?: number;
  /** rare (non-boss) monsters slain */
  rareKills?: number;
  /** highest Doomed Map tier this character has cleared */
  doomedBest?: number;
  /** Unique Map ids this character has cleared */
  uniqueMaps?: string[];
}

export interface CharacterInfo {
  id: string;
  name: string;
  classId: ClassId;
  /** Exile only: the passive tree start node picked at creation */
  startNode?: string;
  /** chosen at creation and fixed from then on; left out for a normal character */
  challenge?: ChallengeFlags;
  createdAt: number;
}

/** Challenge mode toggles, in any mix: see engine/challenge.ts. */
export interface ChallengeFlags {
  /** one death ends the character */
  hardcore?: boolean;
  /** Solo Self-Found: no Player Market, and a stash of its own */
  ssf?: boolean;
  /** no gathering or crafting skills */
  classic?: boolean;
}

export interface TutorialState {
  /** null until the player has chosen */
  mode: TutorialMode | null;
  /** pages whose tutorial is finished or skipped */
  seen: string[];
  /** how many of the old intro quest's rewards were already paid (index into FIRST_BOSS_REWARDS) */
  step: number;
  /** the first boss reward is settled */
  done: boolean;
}

/** Explicit main-story interactions; combat evidence remains in bossesDefeated. */
export interface CampaignQuestState {
  completed: string[];
}

/** What the account has earned for automation. One-way: nothing ever takes these back. */
export interface AutomationUnlocks {
  rules: RuleUnlock[];
  ruleSlots: number;
  offlineHours: number;
}

/**
 * Which set of hideout, stash and unlocks a character belongs to. Each mix of Hardcore and Classic is a realm with its
 * own AccountState, so it starts fresh, and every Solo Self-Found character is a realm of one. See realmFor.
 */
export type Realm = string;

/** What every character in a realm shares. Saved on its own, never inside a character. See engine/account.ts. */
export interface AccountState {
  id: string;
  realm: Realm;
  /** goes up with every save, so the newest copy can be told from an older one */
  rev: number;
  /** Advances whenever stock moves between a character and the Guild Stash. */
  guildRev?: number;
  /** The latest Guild Stash transfer for each character, used to reject old exported saves. */
  guildTransfers?: Record<string, number>;
  hideout: Record<string, number>;
  automation: AutomationUnlocks;
  /** from before the War Table sold auto flee and auto challenge: keeps both without the upgrades */
  autosKept?: boolean;
  /** stash pages of gear, STASH_PAGE_SIZE each */
  stash: Item[][];
  /** items that didn't fit when stashes were merged: they can only be taken out */
  overflow: Item[];
  /** the Uniques tab: every stashed unique, with no limit on room */
  uniqueStash: Item[];
  /** every unique id anyone on the account has found, for the Uniques tab's collection */
  uniquesSeen: string[];
  /** every Archaeology relic form restored in the realm */
  relicsSeen?: string[];
  /** realm-wide monster family kill counts */
  bestiary?: Partial<Record<MonsterArchetype, number>>;
  /** highest skill levels reached in the realm for non-stacking 1–99 global buffs */
  skillMaxLevels?: Partial<Record<SkillId, number>>;
  /** gold, currency and materials */
  bank: Record<string, number>;
  /** skill gems not on any character's bar */
  gems: SkillGemInstance[];
  /** loose support gems */
  supportGems: SupportGemInstance[];
  /** spare flasks */
  flaskStash: FlaskInstance[];
  /** the next account uid: see ACCOUNT_UID_BASE */
  nextUid: number;
  exileUnlocked: boolean;
  /** some character on the account has beaten the last act, so the Map Device stays awake for all of them */
  campaignDone?: boolean;
  /** maps deposited in the realm's Guild Stash */
  maps?: Record<string, number>;
  /** realm-shared Sextant slots on the Map Device */
  sextants?: (SextantSlot | null)[];
  /** realm-shared Atlas progression and allocated nodes */
  atlas?: AtlasState;
  /** characters and accounts already folded in, so none counts twice */
  absorbed: string[];
  /** what's been taken for a market step the server hasn't confirmed yet: see engine/market.ts */
  marketHolds?: MarketHold[];
  /** Stash tab affinities: routes deposited items to the first tab configured for that kind */
  stashAffinities?: Record<number, StashAffinity>;
  /** realm-shared map safety and auto-rolling preferences */
  mapSettings?: MapSettings;
  /**
   * Achievements whose realm reward (Atlas points, stash tabs) has been added. A character earns its own achievements,
   * but these rewards are shared, so each is added once, the first time any character in the realm earns it.
   */
  achievementRewards?: string[];
  fishingUnlocked?: boolean;
  fishing?: FishingPort;
}

export interface MapSettings {
  /** modifier ids that the player considers deadly and wishes to reroll */
  blockedMods: string[];
  /** whether to automatically spend a Chaos Orb to reroll maps with blocked mods during auto-run or entry */
  autoRerollChaos: boolean;
  /** whether to roll normal maps with random danger & reward affixes */
  rollNormalMaps?: boolean;
}

export type CharacterStorage = Pick<AccountState,
  'bank' | 'stash' | 'overflow' | 'uniqueStash' | 'gems' | 'supportGems' | 'flaskStash' | 'stashAffinities'>;

export type StashAffinity = 'currency' | 'maps' | 'gems' | 'flasks' | 'gear' | 'contraband';

export interface SextantSlot {
  modId: string;
  tier: 'apprentice' | 'journeyman' | 'master';
  charges: number;
}

export interface AtlasState {
  /** tiers (1..10) cleared at least once (+1 pt each) */
  cleared: number[];
  /** tiers (1..10) cleared with all unlocked Sextant slots filled (+1 pt each) */
  slotted: number[];
  /** tiers (1..10) cleared without dying (+1 pt each) */
  deathless: number[];
  /** Doomed Map tiers (1..5) cleared at least once across the realm (+2 pts each) */
  doomedCleared?: number[];
  /** Hard Boss ids cleared at least once across the realm (+3 pts each) */
  hardBossesCleared?: string[];
  /** Uber Boss zone ids cleared at least once across the realm (+5 pts each) */
  uberBossesCleared?: string[];
  /** allocated Atlas node ids */
  nodes: string[];
}

/** An item being listed, or a price being paid, on its way to the Player Market. */
export interface MarketHold {
  /** names the step on the server, so a lost reply can be checked */
  op: string;
  characterId?: string;
  item?: Item;
  currency?: string;
  amount?: number;
}

/** Account data arriving from elsewhere: a pre-account save, a demo, an import. */
export type AccountTransfer = Partial<Pick<AccountState, 'id' | 'hideout' | 'automation' | 'stash' | 'overflow' | 'uniqueStash' | 'uniquesSeen' | 'exileUnlocked' | 'campaignDone' | 'maps' | 'sextants' | 'atlas' | 'mapSettings' | 'achievementRewards'>> & Partial<AccountPool>;

/** The Stash tabs that hold more than gear. */
export type AccountPool = Pick<AccountState, 'bank' | 'gems' | 'supportGems' | 'flaskStash'>;

/** A map being run. Its map is already used up. */
export interface MapRun {
  /** what share of its loot and xp an ordinary kill pays here; runs opened before the longer maps have none */
  killScale?: number;
  /** Creep-Mist Orb layers on this map */
  mistLayers?: string[];
  zoneId: string;
  tier: number;
  /** borrowed campaign area id for visuals and monster roster */
  areaId?: string;
  /** legacy theme field, kept for backward compatibility */
  theme: string;
  /** Doomed Map tier (1..5) and rolled Doomed modifiers when running a Doomed Map */
  doomedTier?: number;
  doomedMods?: import('../data/maps').DoomedModId[];
  /** Unique Map id when running a Unique Map */
  uniqueMapId?: string;
  /** Cartography special map kind and lost place id */
  specialKind?: SpecialMapKind;
  specialLostId?: string;
  /** Rolled normal map modifiers */
  normalMods?: string[];
  packsLeft: number;
  packsTotal: number;
  /** pack numbers (1-indexed by packs spawned) that are Elite packs in this run */
  elitePacks?: number[];
  /** whether all unlocked Sextant slots were filled when the run opened */
  slottedFull?: boolean;
  /** active Sextant modifier ids snapshot for this run */
  sextantMods?: string[];
  /** timer for boss arena dangerous ground in T7–8 */
  groundMs?: number;
  /** game clock when it started */
  startedAt: number;
  /** lifetime deaths when it started: a rise means the run ended in one */
  deaths: number;
  bossDown: boolean;
}

export interface MapState {
  /** Creep-Mist Orb layers queued for the next map */
  mistLayers?: string[];
  /** maps held by this character */
  stock: Record<string, number>;
  run: MapRun | null;
  /** what auto-run keeps opening */
  auto: { tier: number; doomed?: boolean; theme?: string } | null;
  /** running totals, to judge a loop by; runs and clearMs count finished maps */
  tally: { runs: number; clearMs: number; mapsFound: number; favoured: number };
  /** highest normal map tier cleared */
  highestTier?: number;
}

/** Archaeology's Expedition (engine/expedition.ts). A dig is a plain skill action: this is what outlasts it. */
/** Astrology (docs/ASTROLOGY_CONSTELLATIONS.md). */
export interface AstrologyState {
  /** research points per sky region id */
  regions: Record<string, { research: number }>;
  /** unlocked stars only: rank from 1, and star XP towards the next rank */
  stars: Record<string, { rank: number; xp: number }>;
  /** one-of-a-kind stars found while watching; `effect` is a FALLEN_TABLE id, `value` the rolled percent */
  fallen: { uid: string; effect: string; value: number }[];
  /** the charted constellation: star ids or fallen uids, null when empty. Length is the slot count at the character's level */
  chart: { slots: (string | null)[] };
  /** noteworthy sightings, newest last (last 200) */
  log: string[];
  /** set by the save migration: shows the one-time "chart your constellation" notice until dismissed */
  chartNotice?: boolean;
}

export interface ExpeditionState {
  /** digs done at each site: its stratum and finds are worked out from this */
  dug: Record<string, number>;
  /** purchases gone from a shelf as of the clock time `at`; a ware with no entry has a full shelf */
  shelves: Record<string, { sold: number; at: number }>;
  /** one standing order per people, as a ware id */
  orders: Partial<Record<CultureId, string>>;
  tally: { finds: number; traded: number };
  /** sites whose Expedition Passport is stamped (a chapter reward in engine/deciphering.ts) */
  passports?: Record<string, true>;
  /** a Sealed Relic opened at the Relic Forge and waiting to be programmed */
  forge?: { formId: string } | null;
  /** totals for the Logbook */
  relicsRestored?: number;
  /** settle has turned old site access into Passports */
  trailSchema?: number;
}

/** What the player has worked out about one glyph of a script. */
export interface GlyphState {
  cracked: boolean;
  /** the meaning the player has pencilled in; the true one once cracked */
  guess?: string;
  evidence: number;
}

/** A rubbing from a dig: glyphs of one script, and picture hints (true meanings, shuffled) for some of them. */
export interface Inscription {
  id: string;
  culture: ScriptId;
  glyphs: string[];
  hints: string[];
}

/** Archaeology's Deciphering (engine/deciphering.ts). Keys are script ids. */
export interface ArchaeologyState {
  /** fixes every glyph's true meaning for this character */
  seed: number;
  glyphs: Record<string, Record<string, GlyphState>>;
  /** glyphs cracked per script, kept in step with `glyphs` so the codex perks are cheap to read */
  cracks: Record<string, number>;
  /** untranslated inscriptions, oldest first */
  inscriptions: Inscription[];
  nextId: number;
  /** chapters finished */
  chapters: Record<string, number>;
  /** translated inscriptions since the last chapter */
  sinceChapter: Record<string, number>;
  /** inscriptions translated, ever */
  translated: Record<string, number>;
  /** secret chapters opened by a Rosetta stone */
  secret: Record<string, boolean>;
  /** sites whose hidden chamber is open */
  chambers: string[];
  /** relic forms unlocked at the Relic Forge */
  forms: string[];
  title?: string;
  /** inscriptions that came since the desk was last opened */
  newSince: number;
  /** what the return card reports, until the desk is opened */
  arrivals: { inscriptions: Record<string, number>; hints: number; revealed: { culture: string; glyph: string }[] };
}

/** Thieving's Heist board (engine/heist.ts). The job under way lives on `action`, so anything else you start ends it. */
export interface HeistState {
  roster?: Record<string, import('../data/rogues').RogueProgress>;
  /** rogues recruited via Street Marks and available for crew assignment */
  unlockedRogues?: string[];
  /** rank of every rogue hired */
  rogues: Record<string, number>;
  /** rogues on the crew, up to crewSlots() */
  crew: string[];
  /** the room each job walks out after, where it isn't the vault */
  exits: Record<string, number>;
  /** the job that repeats, casing for prep between runs */
  auto: string | null;
  /** the job being prepped for: auto-run starts it once its minimum prep is held */
  planned: string | null;
  /** prep items held, by `prep_<jobId>_<kind>`, up to 3 of each */
  prep: Record<string, number>;
  /** one-time message from a save migration, for the UI to show and clear */
  notice?: string;
  /** running totals: jobs finished, and how many of those ended in an alarm */
  tally: { jobs: number; alarms: number };
  /** equipment target category per job ('all' | 'weapon' | 'armour' | 'jewellery') */
  targets?: Record<string, 'all' | 'weapon' | 'armour' | 'jewellery'>;
}

/** A saved doll: what each slot holds, by item uid. A slot left out comes off when the set goes on. */
export interface GearSet {
  id: number;
  name: string;
  items: Partial<Record<EquipSlot, number>>;
}

/** One saved bar slot. Sockets, rules and priority are part of it, so one skill can be set up for bosses and again for packs. */
export interface SkillSetSlot {
  gem: number;
  supports: (number | null)[];
  rules: TacticRule[];
  priority: SkillPriority;
  reserveMana?: boolean;
}

export interface SkillSet {
  id: number;
  name: string;
  slots: (SkillSetSlot | null)[];
}

/** Saved gear sets and skill bars (engine/loadouts.ts). */
export interface Loadouts {
  gear: GearSet[];
  skills: SkillSet[];
  /** the gear set each activity switches to */
  auto: Partial<Record<SkillId, number>>;
  /** the activity last seen, so a switch only happens when it changes */
  lastActivity: SkillId | null;
}

export interface TreeProfile {
  id: string; // 'profile_1' | 'profile_2' | 'profile_3'
  name: string;
  passives: string[];
  masteries: Record<string, number>;
  linkedEquipment?: number; // id of a gear set in loadouts.gear
  linkedSkillBar?: number;  // id of a skill loadout in loadouts.skills
  linkedAtlas?: string;     // atlas profile id
  linkedSkilling?: string;  // skilling profile id
}

export interface GameState {
  version: number;
  /** the shared account block; a running game holds the live one, and saves leave it out */
  account: AccountState;
  /** The character's spendable supplies and personal stash, saved with this character. */
  storage: CharacterStorage;
  guildTransferRev?: number;
  /** account data this character still has to hand over (see settleCharacter) */
  unmerged?: AccountTransfer;
  /** currency, materials, gems and flasks this character still has to hand over (see settleCharacter) */
  unpooled?: Partial<AccountPool>;
  /** from before the skill reform: The Old Covenant waits to be handed over */
  keepsakeDue?: boolean;
  character: CharacterInfo;
  /** a Hardcore character has died here: nothing runs again, and the game deletes it */
  fallen?: { zoneId: string | null; offline: boolean };
  tutorial: TutorialState;
  campaignQuests: CampaignQuestState;
  nextUid: number;
  skills: Record<SkillId, number>;
  /** Character-owned nominal work practiced in explicitly authored non-combat bands. */
  skillingMastery: Record<string, number>;
  professionProgress: import('./professions').ProfessionProgress;
  /** the bag you carry (BAG_SIZE) */
  inventory: Item[];
  /** fresh drops waiting to be picked up, oldest first; kept when you leave an area */
  ground: Item[];
  /** uids on the ground when you last died: dying again loses these */
  groundMarked?: number[];
  /** drops while you were away, oldest first; kept until emptied */
  offlineHaul: Item[];
  equipment: Partial<Record<EquipSlot, Item>>;
  flaskSlots: (FlaskInstance | null)[];
  /** the Maps preview (engine/maps.ts) */
  maps: MapState;
  heist: HeistState;
  expedition: ExpeditionState;
  archaeology: ArchaeologyState;
  /** Astrology: researched sky regions, unlocked stars, fallen stars and the charted constellation (engine/astrology.ts) */
  astrology: AstrologyState;
  /** Woodcutting: the giant being felled, giants waiting in other woods, the chosen woods and the lodge */
  giant: GiantState;
  /** ids of hidden skilling collectibles found (data/collectibles.ts) */
  collectibles: string[];
  delve: DelveState;
  smelting: SmeltingState;
  forging: ForgingState;
  woodcrafting: WoodcraftingState;
  gemcutting: GemcuttingState;
  foraging: ForagingState;
  alchemy: AlchemyState;
  cartography: CartographyState;
  skillBar: (SkillGemInstance | null)[];
  rotationReady?: boolean;
  loadouts: Loadouts;
  action: Action;
  life: number;
  mana: number;
  /** energy shield: soaks damage before life and recharges once you stop being hit */
  es: number;
  /** The Buried Grudge: stored damage prevented by block (up to 300% max Life) */
  buriedGrudgeCharge?: number;
  /** Debt of Stone: incoming hit damage deferred evenly over 4s */
  debtQueue?: { remainingMs: number; totalAmount: number; perMs: number }[];
  combat: CombatRuntime | null;
  zoneKills: Record<string, number>;
  unlockedZones: string[];
  /** Unspent character-tree currency for every node except masteries. */
  passivePoints: number;
  /** Unspent character-tree currency for mastery choices. */
  masteryPoints: number;
  /** Last character level whose tree-point awards were credited. */
  passivePointLevel: number | null;
  /** Act quest-boss point awards already credited. */
  passiveQuestPoints: number | null;
  /** Version tracking for the 5x passive tree overhaul reset */
  characterTreeOverhaul?: number;
  passives: string[];
  /** chosen bonus (0–2) for each allocated mastery */
  masteries: Record<string, number>;
  ascendancy: AscendancyState;
  /** allocated skilling-tree nodes */
  skillPassives: string[];
  /** Passive tree loadout profiles (1–3) */
  passiveProfiles: TreeProfile[];
  activePassiveProfile: string;
  /** Atlas tree loadout profiles (1–3) */
  atlasProfiles: TreeProfile[];
  activeAtlasProfile: string;
  /** Life skills tree loadout profiles (1–3) */
  skillingProfiles: TreeProfile[];
  activeSkillingProfile: string;
  /** campaign act progression */
  campaign?: { act: number };
  /** completed achievement ids */
  achievements: string[];
  /** areas whose boss has been killed at least once */
  bossesDefeated: string[];
  /** what you've eaten: its clock only runs while you fight */
  meal: { id: string; remainingMs: number } | null;
  fishingFlaskClaimed?: boolean;
  /** when a meal runs out, eat another of the same from the bank */
  keepEating: boolean;
  /** Combat Prep loadout, active timers, and unlockable auto-consume rules. */
  prep: PrepLoadoutState;
  /** Per-character monster family kill counts for Bestiary milestones. */
  bestiary?: Partial<Record<MonsterArchetype, number>>;
  /** Pinned Bestiary families shown in the right-hand info bar. */
  pinnedBestiary?: MonsterArchetype[];
  selectedGemRecycleUid?: number | null;
  smithCatalyst: SmithCatalyst;
  /** `rerolls`: paid restocks since the last free one (raises the price) */
  vendor: { stock: VendorOffer[]; refreshAt: number; rerolls?: number };
  settings: Settings;
  lifetime: Lifetime;
  /** total game time simulated, ms */
  clock: number;
  lastSaved: number;
}

export interface PrepActiveBuff {
  id: string;
  remainingMs: number;
}

export interface PrepAutoRule {
  enabled: boolean;
  when: PrepRuleCondition;
}

export interface PrepLoadoutState {
  slots: Record<PrepSlotKind, string | null>;
  active: Record<PrepSlotKind, PrepActiveBuff | null>;
  auto: Record<PrepSlotKind, PrepAutoRule>;
  useOffline: boolean;
  manualUses: number;
}

export type GameEvent =
  | { t: 'masteryProc'; proc: string; text: string; taskName?: string }
  | { t: 'profession'; category: 'discovery' | 'progress' | 'project' | 'spending' | 'work'; id: string; amount: number; materials?: Record<string, number> }
  | {
      t: 'hit';
      target: 'player' | 'monster' | 'minion';
      /** On minion hits monsterUid identifies the victim, not the attacker. */
      attackerUid?: number;
      amount: number;
      crit?: boolean;
      /** a Mega Crit: flat 400%, ignores crit multiplier */
      mega?: boolean;
      /** dealt by a Duelist's Riposte */
      riposte?: boolean;
      dmgType: DamageType;
      evaded?: boolean;
      blocked?: boolean;
      absorbed?: number;
      /** taken by energy shield instead of life */
      es?: number;
      monsterUid?: number;
      gemId?: string;
      allyUid?: number;
      enemyCast?: 'slam' | 'nova' | 'channel';
      strike?: import('../data/bases').WeaponFamily | 'spell' | 'unarmed';
      element?: DamageType;
      hitCell?: number;
      heavyHit?: boolean;
      dot?: boolean;
    }
  | { t: 'skill'; slot: number; gemId: string; manual: boolean }
  | { t: 'interrupt'; name: string }
  | { t: 'area'; gemId: string; cells: number[] }
  | { t: 'closeIn'; monsterUid: number }
  | { t: 'gemLevel'; gemId: string; level: number }
  | { t: 'gemReady'; gemId: string; level: number }
  | { t: 'kill'; name: string; boss: boolean; cell?: number; monsterUid?: number }
  | { t: 'spawn'; name: string; boss: boolean }
  | { t: 'death'; xpLost: number }
  | { t: 'loot'; item?: Item; currencyId?: string; qty?: number; salvaged?: boolean; gemId?: string; supportId?: string; flask?: FlaskInstance; filterSound?: boolean; /** the loot filter hid it: discarded, never placed */ hidden?: boolean }
  | { t: 'levelup'; skill: SkillId; level: number }
  | { t: 'xp'; skill: SkillId; amount: number }
  | { t: 'produce'; skill: SkillId; outputs: Record<string, number>; baseId?: string }
  | { t: 'salvage'; count: number }
  | { t: 'stationUpgraded'; id: StationId; level: number }
  | { t: 'craft'; text: string; uid: number; orbId?: string }
  | { t: 'craftDone'; text: string; uid: number }
  | { t: 'equip'; uid: number }
  | { t: 'allocate'; nodeId: string }
  | { t: 'combatStart'; zoneId: string }
  | { t: 'firstBoss'; rewards: Record<string, number> }
  | { t: 'achievement'; id: string }
  | { t: 'flask'; slot: number; flaskId: string; auto: boolean }
  | { t: 'bossCast'; name: string; kind: 'slam' | 'nova' | 'channel'; skill: string }
  | { t: 'bossPhase'; name: string; text: string }
  | { t: 'actComplete'; act: number }
  | { t: 'trialPassed'; n: number }
  | { t: 'bossWaiting'; name: string }
  | { t: 'zoneUnlocked'; zoneId: string }
  | { t: 'collectible'; id: string; name: string }
  | { t: 'info'; text: string; tone?: 'warn' | 'good' | 'magic' | 'rare' | 'unique' | 'legendary' };
