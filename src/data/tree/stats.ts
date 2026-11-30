/**
 * Stats the passive tree added (docs/PASSIVE_TREE.md): key -> player text, `#` is the value. STAT_KEYS (engine/types.ts)
 * and the stat text both read this, so a new one is added here and implemented in engine/treeRules.
 */
export const TREE_STAT_TEXT = {
  // ---- increased damage while something is true (engine/treeRules/hits.ts)
  swordPct: '#% increased Damage while holding a Sword',
  axePct: '#% increased Damage while holding an Axe',
  macePct: '#% increased Damage while holding a Mace',
  daggerPct: '#% increased Damage while holding a Dagger',
  bowPct: '#% increased Damage while holding a Bow',
  sceptrePct: '#% increased Damage while holding a Sceptre',
  wandPct: '#% increased Damage while holding a Wand',
  staffPct: '#% increased Damage while holding a Staff',
  heavyPct: '#% increased Damage with wind-up skills',
  lifeCostPct: '#% increased Damage with skills that cost Life',
  lowLifePct: '#% increased Damage while at or below half Life',
  highLifePct: '#% increased Damage while above 80% Life',
  ailingPct: '#% increased Damage against enemies with an ailment',
  nearPct: '#% increased Damage against enemies in ring 1',
  farPct: '#% increased Damage against enemies in rings 3 and 4',
  crowdPct: '#% increased Damage per enemy within 2 rings, up to 5',
  duelPct: '#% increased Damage while facing a single enemy',
  flaskActivePct: '#% increased Damage while a Flask is active',
  killPct: '#% increased Damage for 4s after a kill',
  shieldUpPct: '#% increased Damage while an absorb Shield holds',
  fullEsPct: '#% increased Damage while on full Energy Shield',
  minionActivePct: '#% increased Damage while you have a Minion',
  stormActivePct: '#% increased Damage while you have a Storm',
  cooldownPct: '#% increased Damage with skills that have a cooldown of 3s or more',
  basicPct: '#% increased Damage with skills that have no cooldown',
  cursePerPct: '#% increased Damage per Curse on the enemy',
  // ---- other scaling
  dotPct: '#% increased Damage over Time',
  windupSpeed: '#% faster wind-ups',
  spellChaosMin: '+# to minimum Chaos Damage with spells',
  spellChaosMax: '+# to maximum Chaos Damage with spells',
  elemPen: 'Damage ignores #% of enemy Elemental Resistances',
  chaosPen: 'Damage ignores #% of enemy Chaos Resistance',
  armourBreakChance: 'Hits have #% chance to break Armour for 4s',
  markBurstSplash: 'Mark bursts also deal #% of their damage to enemies next to the target',
  thornsFlat: 'Deal # Physical Damage to enemies that hit you',
  thornsPct: '#% increased Damage you deal to attackers when hit (thorns, reflection and retaliation)',
  lifeOnKillPct: 'Kills restore #% of Life',
  manaOnKillPct: 'Kills restore #% of Mana',
  esOnKillPct: 'Kills restore #% of Energy Shield',
  esRegenPct: 'Regenerate #% of Energy Shield per second',
  manaRecoupPct: '#% of Damage taken from hits is Recouped as Mana over 4 seconds',
  ailmentAvoid: '#% chance to avoid ailments',
  dotTakenReduction: '#% reduced Damage over Time taken',
  warcryCount: 'Warcries count # more nearby enemies, past their limit',
  // ---- one stat feeds another (engine/treeRules/stacking.ts)
  strDamage: 'Attacks gain # to # Physical Damage per 10 Strength',
  dexCrit: '+#% to Critical Strike Multiplier per 10 Dexterity',
  intSpell: 'Spells gain # to # Lightning Damage per 10 Intelligence',
  lowestAttrPct: '#% increased Damage per 10 of your lowest Attribute',
  highestAttrPct: '#% increased Damage per 25 of your highest Attribute',
  attrBalancedPct: '#% increased Damage while your Attributes are within 20% of each other',
  lifeSlam: 'Wind-up and slam skills gain #% of maximum Life as added Physical Damage',
  manaAttack: 'Attacks gain #% of maximum Mana as added Cold Damage',
  esSpell: 'Spells gain #% of maximum Energy Shield as added Lightning Damage',
  evasionAttack: 'Attacks gain #% of Evasion Rating as added Physical Damage',
  armourAttack: 'Attacks gain #% of Armour as added Physical Damage',
  moveToSpeed: '#% increased Attack and Cast Speed per 10% increased Movement Speed',
  resOverDamage: '#% increased Elemental Damage per 1% your Resistances exceed their cap',
  blockDamage: '#% increased Damage per 1% chance to Block hits',
  accuracyDamage: '#% increased Attack Damage per 100 Accuracy',
  flaskStackPct: '#% increased Damage per active Flask',
  rarityDamage: '#% increased Damage per 10% increased Item Rarity',
  critToDot: '#% of your bonus Critical Strike Multiplier also applies to Damage over Time',
  spellToAttack: 'Increases to Spell Damage also apply to Attacks at #% of their value',
  attackToSpell: 'Increases to Physical and Melee Damage also apply to Spells at #% of their value',
  noArmour: 'You have no Armour',
  noCrit: 'You cannot deal Critical Strikes',
  strNoLife: 'Strength grants no Life',
  dexNoEvasion: 'Dexterity grants no Evasion',
  intNoMana: 'Intelligence grants no Mana',
  // ---- hit rules (engine/treeRules/hits.ts)
  totemFull: 'Your Totems use a further #% of your added damage, critical strikes and increased Spell or Attack Damage',
  markHits: 'Mark bursts gain a further #% of the damage you dealt to the enemy while it was Marked',
  doomHits: 'Doom bursts gain a further #% of the damage of the hits that built them',
  novaElem: 'Holy novas scale with a further #% of your increased Elemental and Lightning Damage',
  stunSplash: 'Stunning an enemy deals #% of the hit to enemies next to it',
  coldShatter: 'Chilled or Frozen enemies you kill burst for #% of their maximum Life as Cold Damage to enemies next to them',
  shockArc: 'Critical strikes on Shocked enemies arc to the nearest other enemy for #% of the hit',
  poisonCrit: 'Critical strikes that Poison do so twice',
  critBleed: 'Critical strikes with attacks always cause Bleeding',
  poisonBlast: 'Poisoned enemies you kill burst for #% of their maximum Life as Chaos Damage to enemies next to them',
  oneSkill: '#% more Damage while only one skill on your bar deals damage',
  rotation: 'Each different skill used in a row deals #% more Damage, up to 4 times; repeating a skill resets it',
  windupStore: 'Wind-up skills gain #% of the damage you took during the wind-up',
  ringMove: 'Pulling or shoving an enemy deals #% of your weapon damage to it per ring moved',
  guardEcho: 'Your first hit after a Guard skill repeats for #% of its damage',
  revenge: 'Your next hit gains #% of the damage you took in the last 4s',
  beheading: 'Enemies below #% Life that are not bosses die to your hits',
  // ---- event rules (engine/treeRules/events.ts)
  livingRampart: 'Absorb Shields do not run out with time, and #% of a Shield that ends is added to your next hit',
  exertTwice: 'Exerted skills hit twice. Exertion builds half as fast',
  exertionFloor: 'Exertion never drops below #',
  evadeBlade: 'Evading stores a blade, up to 5. Your next attack throws them all for #% of weapon damage each',
  blockWard: 'Blocking grants an absorb Shield of #% of your Life',
  critWard: 'Critical strikes restore #% of Energy Shield',
  flaskOnCrit: 'Critical strikes have #% chance to grant a Flask Charge',
  minionDeathPct: '#% increased Damage for 6s after a Minion dies',
  warcryBoss: 'Bosses count as 5 more enemies for Warcries, past their limit',
  thornsCrit: 'Damage you deal to attackers when hit can critically strike',
  thornsBlock: 'Thorns also strike enemies whose hits you Block',
  deathWard: 'A hit that would kill you leaves you at 1 Life instead, once every # seconds',
  cooldownOnKill: 'Kills cut your cooldowns by #%',
  spellRepeatFree: 'Every #th spell costs no Mana',
  lifeCostRefund: '#% of the Life your skills cost returns over 4s',
} as const;

export type TreeStatKey = keyof typeof TREE_STAT_TEXT;
export const TREE_STAT_KEYS = Object.keys(TREE_STAT_TEXT) as TreeStatKey[];

/** strDamage and intSpell give a range: their high end over their low end. */
export const STR_DAMAGE_HIGH = 1.6;
export const INT_SPELL_HIGH = 2.5;

export function treeStatText(key: TreeStatKey, v: number): string {
  const r = (n: number) => String(Math.round(n * 100) / 100);
  const text = TREE_STAT_TEXT[key].replace('#', r(v));
  if (key === 'strDamage') return text.replace('#', r(v * STR_DAMAGE_HIGH));
  if (key === 'intSpell') return text.replace('#', r(v * INT_SPELL_HIGH));
  return text;
}
