import type { StatKey } from '../../engine/types';

/**
 * The builds the character tree supports, by the stats that feed each one. A node supports a build when it carries any
 * of the build's stats, so this is never tagged by hand. The tree page filters by it and tests/treeSupport.test.ts
 * checks every build has enough of the tree. `next` builds have tree support waiting for skills and items to come.
 */
export interface TreeBuild {
  id: string;
  name: string;
  group: 'Weapons and attacks' | 'Spells and elements' | 'Ailments' | 'Summons and effects' | 'Defence' | 'Stacking' | 'Playstyle';
  keys: StatKey[];
  next?: boolean;
}

const b = (id: string, name: string, group: TreeBuild['group'], keys: StatKey[], next?: true): TreeBuild => ({ id, name, group, keys, ...(next ? { next } : {}) });

export const TREE_BUILDS: TreeBuild[] = [
  b('slam', 'Slams and wind-ups', 'Weapons and attacks', ['heavyPct', 'windupSpeed', 'twoHandPct', 'lifeSlam', 'windupStore', 'moreMelee']),
  b('melee', 'Melee', 'Weapons and attacks', ['meleePct', 'nearPct', 'physMin', 'physMax', 'moreMelee', 'steelTempest']),
  b('one_hand', 'One-handed and dual wield', 'Weapons and attacks', ['oneHandPct', 'dualWieldSpeed', 'swordPct', 'daggerPct']),
  b('two_hand', 'Two-handed', 'Weapons and attacks', ['twoHandPct', 'heavyPct']),
  b('sword', 'Swords', 'Weapons and attacks', ['swordPct']),
  b('axe', 'Axes', 'Weapons and attacks', ['axePct']),
  b('mace', 'Maces', 'Weapons and attacks', ['macePct']),
  b('dagger', 'Daggers', 'Weapons and attacks', ['daggerPct']),
  b('bow', 'Bows', 'Weapons and attacks', ['bowPct']),
  b('sceptre', 'Sceptres', 'Weapons and attacks', ['sceptrePct']),
  b('wand', 'Wands', 'Weapons and attacks', ['wandPct']),
  b('staff', 'Staves', 'Weapons and attacks', ['staffPct']),
  b('fast_attacks', 'Fast attacks', 'Weapons and attacks', ['attackSpeedPct', 'attackSpeedMore', 'dualWieldSpeed', 'evadeSpeed', 'moveToSpeed']),
  b('projectile', 'Projectiles', 'Weapons and attacks', ['projectilePct', 'moreProjectile', 'ricochet', 'extraChains', 'venomVolley']),
  b('sniper', 'Far shots', 'Weapons and attacks', ['farPct', 'critFullLife', 'projectilePct', 'bossDamagePct']),
  b('crit', 'Critical strikes', 'Weapons and attacks', ['critChancePct', 'critMulti', 'spellCritPct', 'spellCritMulti', 'critFullLife', 'dexCrit']),
  b('accuracy', 'Accuracy', 'Weapons and attacks', ['accuracy', 'accuracyCrit', 'accuracyDamage']),
  b('elemental_attack', 'Elemental attacks', 'Weapons and attacks', ['elemAttackPct', 'physAsFire', 'physAsLight', 'elemPen', 'spellToAttack']),
  b('stun', 'Stuns', 'Weapons and attacks', ['stunChance', 'stunDuration', 'stunnedVuln', 'stunSplash', 'rupture']),
  b('exertion', 'Exertion', 'Weapons and attacks', ['exertedPct', 'exertionRate', 'exertedRefund', 'exertTwice', 'exertionFloor']),
  b('riposte', 'Ripostes and blocks', 'Weapons and attacks', ['blockChance', 'blockHeal', 'blockDamage', 'holyRetort', 'blockWard']),
  b('area', 'Pack clearing', 'Weapons and attacks', ['areaPct', 'crowdPct', 'overkillHeal', 'extraChains', 'killPct']),
  b('boss', 'Boss killing', 'Weapons and attacks', ['bossDamagePct', 'duelPct', 'lowLifeDamage', 'elemPen', 'armourBreakChance']),
  b('spell', 'Spells', 'Spells and elements', ['spellPct', 'castSpeedPct', 'spellCritPct', 'spellCritMulti', 'attackToSpell', 'spellRepeatFree']),
  b('fire', 'Fire', 'Spells and elements', ['firePct', 'ignitePct', 'igniteSpread', 'physAsFire', 'burnChance']),
  b('cold', 'Cold', 'Spells and elements', ['coldPct', 'chilledDamagePct', 'chillOnHit', 'chillChance', 'coldShatter', 'glacialBulwark', 'moreCold', 'manaAttack']),
  b('lightning', 'Lightning', 'Spells and elements', ['lightPct', 'lightCrit', 'shockedDamagePct', 'shockChance', 'shockArc', 'physAsLight', 'intSpell']),
  b('chaos', 'Chaos', 'Spells and elements', ['chaosPct', 'chaosDotPct', 'witherDot', 'spellChaosMin', 'spellChaosMax', 'chaosPen', 'damageAsChaos', 'poisonBlast']),
  b('cooldown', 'Cooldown and combo skills', 'Spells and elements', ['cooldownPct', 'cooldownRecovery', 'cooldownOnKill', 'rotation']),
  b('repeat', 'Repeats', 'Spells and elements', ['repeatMore', 'exertTwice', 'guardEcho']),
  b('bleed', 'Bleeding', 'Ailments', ['bleedPct', 'bleedOnHit', 'bleedVuln', 'bleedStacks', 'bleedDuration', 'critBleed', 'rupture']),
  b('poison', 'Poison', 'Ailments', ['poisonPct', 'poisonOnHit', 'poisonDuration', 'poisonWeaken', 'poisonSpread', 'poisonCrit', 'poisonBlast', 'morePoison']),
  b('ailment', 'All ailments', 'Ailments', ['ailmentPct', 'ailmentDuration', 'ailingPct', 'multiAilmentVuln', 'dotPct', 'critToDot']),
  b('minion', 'Minions', 'Summons and effects', ['minionPct', 'minionLifePct', 'minionSpeedPct', 'minionMax', 'minionTaken', 'minionRevive', 'minionActivePct', 'minionDeathPct', 'moreMinion']),
  b('totem', 'Totems', 'Summons and effects', ['totemPct', 'totemLifePct', 'totemSpeedPct', 'totemDuration', 'totemMax', 'totemActivePct', 'totemFull', 'moreTotem']),
  b('storm', 'Storms', 'Summons and effects', ['stormPct', 'stormDuration', 'stormSpeedPct', 'stormExtra', 'stormActivePct', 'moreStorm']),
  b('curse', 'Curses', 'Summons and effects', ['curseEffect', 'curseDuration', 'cursedDamagePct', 'extraCurse', 'cursePerPct']),
  b('mark', 'Marks', 'Summons and effects', ['markPct', 'markDuration', 'markedDamagePct', 'markPersist', 'markHits', 'markBurstSplash', 'moreMark']),
  b('doom', 'Doom', 'Summons and effects', ['doomPct', 'doomRate', 'doomHalf', 'doomHits']),
  b('warcry', 'Warcries', 'Summons and effects', ['warcryEffect', 'warcryCooldown', 'warcryActivePct', 'warcryLinger', 'warcryCount', 'warcryBoss', 'moreWarcry']),
  b('nova', 'Holy novas', 'Summons and effects', ['novaElem', 'recoupPct', 'lightPct', 'resOverDamage']),
  b('flask', 'Flasks', 'Summons and effects', ['flaskEffect', 'flaskCharges', 'utilityFlaskDuration', 'flaskActivePct', 'flaskStackPct', 'flaskOnCrit']),
  b('thorns', 'Thorns and retaliation', 'Defence', ['thornsFlat', 'thornsPct', 'thornsCrit', 'thornsBlock', 'forgeThorns', 'revenge']),
  b('absorb', 'Absorb shields', 'Defence', ['shieldEffect', 'moreShield', 'shieldUpPct', 'livingRampart', 'guardDuration']),
  b('guard', 'Guard skills', 'Defence', ['guardDuration', 'guardCooldown', 'afterGuardDamage', 'guardArmourPct', 'extraBlocks', 'guardEcho']),
  b('evasion_es', 'Evasion and Energy Shield', 'Defence', ['evasionPct', 'ghostDance', 'evadeHeal', 'evadeBlade']),
  b('energy_shield', 'Energy Shield', 'Defence', ['energyShield', 'energyShieldPct', 'esRechargePct', 'esSteady', 'esSpell', 'esRegenPct', 'critWard']),
  b('low_life', 'Low Life', 'Playstyle', ['lowLifePct', 'defianceLowLife', 'deathWard', 'revenge']),
  b('life_cost', 'Life-cost skills', 'Playstyle', ['lifeCostPct', 'lifeCostRefund', 'bloodPact']),
  b('leech', 'Leech', 'Playstyle', ['lifeLeech', 'critLeech', 'lifeOnKillPct', 'overkillHeal']),
  b('recoup', 'Taking hits', 'Playstyle', ['recoupPct', 'manaRecoupPct', 'revenge', 'windupStore', 'thornsFlat']),
  b('shield', 'Shield bearers', 'Playstyle', ['shieldDamagePct', 'blockChance', 'extraBlocks']),
  b('execute', 'Executions', 'Playstyle', ['lowLifeDamage', 'beheading', 'killPct']),
  b('strength', 'Strength stacking', 'Stacking', ['str', 'strDamage', 'highestAttrPct']),
  b('dexterity', 'Dexterity stacking', 'Stacking', ['dex', 'dexCrit', 'highestAttrPct']),
  b('intelligence', 'Intelligence stacking', 'Stacking', ['int', 'intSpell', 'highestAttrPct']),
  b('attributes', 'Balanced attributes', 'Stacking', ['allAttr', 'lowestAttrPct', 'attrBalancedPct']),
  b('life', 'Life stacking', 'Stacking', ['life', 'lifePct', 'lifeSlam']),
  b('mana', 'Mana stacking', 'Stacking', ['mana', 'manaPct', 'manaAttack', 'manaAsEs', 'mindOverFlesh', 'manaRecoupPct']),
  b('resistance', 'Resistance stacking', 'Stacking', ['allRes', 'maxElemRes', 'resOvercap', 'resOverDamage']),
  b('rarity', 'Rarity and gold', 'Stacking', ['itemRarity', 'goldFind', 'rarityDamage']),
  b('armour', 'Armour as damage', 'Stacking', ['armourAttack', 'armourPct', 'armourMore'], true),
  b('evasion', 'Evasion as damage', 'Stacking', ['evasionAttack', 'evasionPct'], true),
  b('move_speed', 'Movement speed', 'Stacking', ['moveSpeedPct', 'moveToSpeed'], true),
  b('ring', 'Ring control', 'Playstyle', ['ringMove', 'nearPct', 'farPct'], true),
  b('one_skill', 'One skill', 'Playstyle', ['oneSkill', 'basicPct'], true),
  b('rotation', 'Skill rotation', 'Playstyle', ['rotation', 'cooldownPct'], true),
  b('hybrid', 'Attack and spell hybrid', 'Playstyle', ['spellToAttack', 'attackToSpell'], true),
];

/** Stats any character can use, whatever the build: what keeps a specialised notable from being a dead node. */
export const GENERAL_STATS: ReadonlySet<StatKey> = new Set<StatKey>([
  'life', 'lifePct', 'lifeRegen', 'lifeRegenPct', 'mana', 'manaPct', 'manaRegenPct', 'manaRegenFlat', 'manaCostReduction',
  'armour', 'armourPct', 'evasion', 'evasionPct', 'energyShield', 'energyShieldPct', 'esRechargePct', 'allRes', 'fireRes', 'coldRes',
  'lightRes', 'chaosRes', 'maxElemRes', 'attackSpeedPct', 'castSpeedPct', 'moveSpeedPct', 'critChancePct', 'critMulti', 'physPct', 'elemPct', 'areaPct',
  'bossDamagePct', 'lowLifeDamage', 'highLifePct', 'nearPct', 'crowdPct', 'duelPct', 'killPct', 'flaskActivePct', 'lifeLeech', 'lifeOnKillPct', 'manaOnKillPct',
  'recoupPct', 'manaRecoupPct', 'flaskCharges', 'flaskEffect', 'lifeFlaskRecovery', 'utilityFlaskDuration', 'cooldownRecovery', 'skillDuration',
  'slamReduction', 'bossTakenReduction', 'highLifeReduction', 'elemTakenReduction', 'dotTakenReduction', 'ailmentAvoid', 'stunChance', 'overkillHeal',
  'itemRarity', 'goldFind', 'str', 'dex', 'int', 'allAttr', 'accuracy', 'ailingPct', 'armourBreakChance', 'elemPen', 'blockChance',
]);

export const supportsBuild = (stats: Partial<Record<StatKey, number>>, build: TreeBuild): boolean => build.keys.some((k) => stats[k]);
