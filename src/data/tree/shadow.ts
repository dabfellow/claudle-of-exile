import type { ClusterContent, NodeSpec, RegionContent, StatMap } from './schema';

const n = (name: string, stats: StatMap): NodeSpec => [name, stats];
/** A pocket: its small nodes share its name, one or two kinds of them. Its notables run from nearest the road to deepest, and the deeper one sits the stronger it is (docs/PASSIVE_TREE.md). */
const p = (name: string, mastery: string, smalls: [StatMap] | [StatMap, StatMap], ...notables: NodeSpec[]): ClusterContent =>
  ({ name, mastery, smalls: smalls.map((st) => [name, st] as NodeSpec) as ClusterContent['smalls'], notables });

/** Shadow: daggers, crits, poison, chaos, curses, minions and cooldowns. Borders Ranger (L) and Mage (R). */
export const SHADOW: RegionContent = {
  clusters: {
    // ---- next to the start
    S1: p('Night Blood', 'life', [{ life: 6, energyShield: 5 }], n('Dark Vitality', { lifePct: 5, energyShield: 20, energyShieldPct: 8 })),
    S2: p('Veils', 'resist', [{ allRes: 3, chaosRes: 2 }], n('Veiled', { allRes: 7, chaosRes: 10, evasionPct: 8 })),
    S3: p('Needlework', 'crit', [{ critChancePct: 6, life: 4 }], n('Needle Point', { critChancePct: 14, attackSpeedPct: 3, castSpeedPct: 3 })),
    S4: p('Killing Intent', 'phys', [{ physPct: 5, mana: 5 }, { elemPct: 4, chaosPct: 4 }], n('Killing Intent', { physPct: 10, elemPct: 10, chaosPct: 10 })),
    S5: p('Venom', 'poison', [{ poisonPct: 8, accuracy: 15 }], n('Toxic Vector', { poisonPct: 18, poisonOnHit: 8, critChancePct: 6 }), n('Patient Knife', { maliceMax: -1, critMulti: 8 })),
    S6: p('Way Out', 'cooldown', [{ flaskCharges: 4, evasionPct: 3 }, { manaRegenPct: 5, esRechargePct: 4 }], n('Thrifty Malice', { manaCostReduction: 12, esRechargePct: 24 }), n('Prepared Escape', { flaskCharges: 19, moveSpeedPct: 7 })),

    // ---- home
    H1: p('Assassin', 'crit', [{ critChancePct: 7, accuracy: 15 }, { critMulti: 5, life: 5 }], n('Out of the Dark', { critFullLife: 22, spellCritPct: 12, highLifePct: 9 }), n('Fatal Impact', { critChancePct: 26, critMulti: 14 })),
    H2: p('Envenom', 'poison', [{ poisonPct: 8, life: 5 }], n('Virulence', { poisonOnHit: 18, ailingPct: 13 }), n('Weeping Sting', { poisonPct: 24, poisonDuration: 12, moveSpeedPct: 3 })),
    H3: p('Daggers', 'critMulti', [{ daggerPct: 8, critChancePct: 3 }], n('Twin Fangs', { daggerPct: 14, attackToSpell: 18, attackSpeedPct: 4 }), n('Up to the Hilt', { daggerPct: 25, nearPct: 12 })),
    H4: p('Smoke and Silk', 'evasion', [{ evasionPct: 5, energyShield: 5 }], n('Half-Seen', { evadeHeal: 2, evasionPct: 13, moveSpeedPct: 4 }), n('Smoke and Silk', { evasionPct: 20, energyShieldPct: 19 })),
    H5: p('Blight', 'chaos', [{ chaosPct: 8, chaosRes: 4 }], n('Seeping Dark', { chaosDotPct: 20, dotTakenReduction: 6, areaPct: 8 }), n('Blight', { chaosPct: 29, manaRegenPct: 15 })),
    H6: p('Curses', 'curse', [{ curseEffect: 4, manaRegenPct: 5 }, { cursedDamagePct: 6, life: 5 }], n('Named and Damned', { curseDuration: 25, cursedDamagePct: 11, bossDamagePct: 9 }), n('Hexmaster', { curseEffect: 16, manaCostReduction: 7 })),
    H7: p('Servants', 'minion', [{ minionPct: 8, life: 6 }, { minionLifePct: 10, energyShield: 5 }], n('Bone Armour', { minionLifePct: 26, minionTaken: 10, lifePct: 5 }), n('Dark Pact', { minionPct: 31, energyShieldPct: 13 })),
    H8: p('Siphoning', 'leech', [{ lifeLeech: 0.15, physPct: 4 }], n('Feast of Shadows', { lifeOnKillPct: 1.2, esOnKillPct: 1.2, lifeCostPct: 8, lowLifePct: 10 }), n('Siphon', { lifeLeech: 0.7, critLeech: 0.8, critMulti: 10 })),
    H9: p('Cutthroat', 'critMulti', [{ lowLifeDamage: 3, critMulti: 3 }], n('No Loose Ends', { killPct: 20, moveSpeedPct: 5, goldFind: 12 }), n('Execution', { beheading: 4, lowLifeDamage: 10, critChancePct: 8 })),
    H10: p('Still Mind', 'mana', [{ mana: 8, manaRegenPct: 5 }], n('Borrowed Thought', { manaPct: 12, manaRecoupPct: 9 }), n('Deep and Dark', { manaPct: 9, manaAsEs: 7, spellPct: 12 })),
    H11: p('Hidden Knives', 'cooldown', [{ cooldownPct: 8, mana: 6 }, { cooldownRecovery: 3, life: 4 }], n('Sleeves Full of Knives', { projectilePct: 15, basicPct: 12, cooldownRecovery: 6 }), n('Prepared Strike', { rotation: 2, cooldownPct: 18, cooldownRecovery: 5 })),
    H12: p('Bloodletting', 'bleed', [{ bleedPct: 8, life: 5 }], n('Salted Wound', { bleedVuln: 8, poisonPct: 14, ailingPct: 12 }), n('Opened Throat', { bleedOnHit: 22, critChancePct: 18 })),
    H13: p('Cornered', 'defiance', [{ lowLifePct: 8, life: 6 }], n('Cheat the Grave', { lowLifePct: 15, dotTakenReduction: 7, energyShieldPct: 12 }), n('Cornered Rat', { lowLifePct: 24, attackSpeedPct: 4, castSpeedPct: 4 })),
    H14: p('Ill Tidings', 'doom', [{ doomPct: 8, chaosRes: 4 }, { doomRate: 4, energyShield: 5 }], n('Sense of an Ending', { doomRate: 20, bossDamagePct: 12 }), n('Dread Whisper', { doomPct: 20, cursedDamagePct: 10, energyShieldPct: 8 })),
    H15: p('Many Deaths', 'ailment', [{ ailmentPct: 10, life: 8 }, { dotPct: 8, chaosRes: 4 }],
      n('Immune by Habit', { ailmentPct: 22, ailmentAvoid: 14, dotTakenReduction: 6 }),
      n('Three Ways to Die', { multiAilmentVuln: 16, ailmentDuration: 18, ailingPct: 14 }),
      n('Cuts That Fester', { critToDot: 25, dotPct: 16, critMulti: 13 })),
    H16: p('Double Dose', 'poison', [{ poisonPct: 10, critChancePct: 3 }, { poisonDuration: 8, life: 8 }],
      n('Passed Hand to Hand', { poisonSpread: 1, poisonPct: 20, crowdPct: 3 }),
      n('Paralysing Venom', { poisonWeaken: 10, poisonPct: 18, chaosRes: 14 }),
      n('Double Dose', { poisonCrit: 1, poisonOnHit: 12, critChancePct: 16 })),
    H17: p('Hexblade', 'curse', [{ cursedDamagePct: 6, energyShield: 5 }, { curseDuration: 8, manaRegenPct: 5 }],
      n('Spiteful Bones', { cursedDamagePct: 12, minionPct: 14, energyShieldPct: 10 }),
      n('Burden of Curses', { cursePerPct: 12, curseEffect: 7, elemPen: 4 }),
      n('Twin Hexes', { extraCurse: 1, curseEffect: 8, manaRegenPct: 12 })),
    H18: p('Folds of Night', 'es', [{ energyShieldPct: 5, evasionPct: 4 }, { critChancePct: 5, energyShield: 5 }],
      n('Unbroken Night', { fullEsPct: 16, esRechargePct: 17, evasionPct: 12 }),
      n('Dance of Shades', { ghostDance: 1, energyShieldPct: 16, evasionPct: 14 }),
      n('Veil Fed on Blood', { critWard: 2, critChancePct: 11, energyShieldPct: 13 })),
    H19: p('Spellblade', 'spell', [{ spellPct: 8, mana: 8 }, { attackSpeedPct: 2, castSpeedPct: 2 }],
      n('Both Hands Busy', { attackSpeedPct: 4, castSpeedPct: 4, repeatMore: 9 }),
      n('Knife and Candle', { spellPct: 16, daggerPct: 16, critChancePct: 9 }),
      n('Arcane Edge', { spellToAttack: 50, spellPct: 14, manaRegenPct: 14 })),
    H20: p('Void Tongue', 'chaos', [{ chaosPct: 10, energyShield: 8 }, { chaosDotPct: 10, life: 8 }],
      n('Black Words', { spellChaosMin: 6, spellChaosMax: 12, castSpeedPct: 5 }),
      n('Gnawing Void', { chaosPen: 13, duelPct: 18 }),
      n('Shadow Stain', { damageAsChaos: 8, chaosDotPct: 16, physPct: 12 })),
    H21: p('Single Purpose', 'melee', [{ basicPct: 8, life: 6 }], n('Single Purpose', { basicPct: 29, critChancePct: 13 })),
    H22: p('Cutpurse', 'rarity', [{ itemRarity: 4, dex: 3 }, { goldFind: 4, energyShield: 4 }], n('Cutpurse', { itemRarity: 10, goldFind: 10, dex: 12 })),
    H23: p('Mourners', 'minion', [{ minionPct: 8, energyShieldPct: 3 }, { minionActivePct: 5, life: 6 }], n('Grief, Sharpened', { minionDeathPct: 22, minionPct: 10, energyShieldPct: 8 })),
    H24: p('Perfect Murder', 'critMulti', [{ critMulti: 5, duelPct: 3 }, { critFullLife: 6, life: 5 }], n('The Perfect Murder', { critMulti: 13, daggerPct: 12, duelPct: 8 })),

    // ---- Ranger border
    L1: p('Trickery', 'evasion', [{ evasionPct: 5, critChancePct: 4 }], n('Vapour', { evadeSpeed: 10, farPct: 13, esRechargePct: 10 }), n('Trickery', { evasionPct: 17, spellCritPct: 12, critChancePct: 11 })),
    L2: p('Poisoned Darts', 'poison', [{ projectilePct: 7, life: 5 }, { poisonPct: 8, evasionPct: 4 }], n('Poisoned Darts', { projectilePct: 17, poisonOnHit: 12, accuracy: 60 }), n('Lethal Dose', { poisonPct: 24, critMulti: 18 })),
    L3: p('Rooftops', 'projectile', [{ farPct: 8, evasionPct: 4 }, { daggerPct: 8, life: 5 }], n('Drop from Above', { daggerPct: 16, nearPct: 13, armourBreakChance: 8 }), n('Rooftop Archer', { projectilePct: 12, bowPct: 14, farPct: 8, critChancePct: 6 })),
    L4: p('Phantom', 'crit', [{ critChancePct: 7, moveSpeedPct: 1 }, { evasionPct: 6, life: 8 }],
      n('Sly Fingers', { attackSpeedPct: 5, itemRarity: 9, dex: 14 }),
      n('Marked and Cursed', { markedDamagePct: 13, cursedDamagePct: 13, critMulti: 13 }),
      n('Unseen Blade', { critChancePct: 32, highLifePct: 21 })),

    // ---- Mage border
    R1: p('Occultist', 'es', [{ energyShield: 8, cursedDamagePct: 4 }, { areaPct: 5, mana: 5 }], n('Profane Bloom', { chaosPct: 14, areaPct: 10, doomPct: 8 }), n('Occult Ward', { energyShieldPct: 19, esRegenPct: 0.6, curseEffect: 7 })),
    R2: p('Dark Focus', 'spell', [{ spellCritPct: 7, mana: 6 }], n('Whispering Wand', { wandPct: 14, spellToAttack: 20, int: 10 }), n('Hollow Eyes', { spellCritPct: 20, coldPct: 15, esRechargePct: 13 })),
    R3: p('Bound Shades', 'minion', [{ minionPct: 8, energyShieldPct: 3 }, { doomRate: 4, castSpeedPct: 1 }], n('Omen of Ruin', { doomRate: 14, wandPct: 13, castSpeedPct: 3 }), n('Bound Shades', { minionPct: 19, minionActivePct: 14, manaRegenPct: 11 })),
    R4: p('Withering', 'chaos', [{ chaosDotPct: 10, energyShield: 8 }, { chaosPct: 10, mana: 8 }],
      n('Void Touched', { chaosRes: 15, chaosPct: 14, manaPct: 5 }),
      n('Creeping Death', { dotPct: 22, skillDuration: 14, areaPct: 13 }),
      n('Withering Touch', { witherDot: 1, chaosDotPct: 18, energyShieldPct: 12 })),

    // ---- along the main road
    G1: p('Grit', 'life', [{ life: 8 }, { energyShield: 8 }], n('More Lives Than Most', { lifePct: 7, energyShield: 25 })),
    G2: p('Wards', 'resist', [{ allRes: 3 }, { chaosRes: 4, life: 4 }], n('Hide of Smoke', { allRes: 9, chaosRes: 13 })),
    G3: p('Recovery', 'es', [{ evasionPct: 4, esRechargePct: 4 }], n('Licked Wounds', { lifeRegenPct: 1.1, esRechargePct: 20 })),
    G4: p('Sharp Mind', 'rarity', [{ dex: 5 }, { int: 5 }], n('Sharp and Supple', { allAttr: 12, dex: 10, int: 10 })),

    // ---- rim
    O1: p('Lord of the Dead', 'minion', [{ minionPct: 11, life: 8 }, { minionSpeedPct: 4, energyShieldPct: 4 }],
      n('Unholy Might', { minionPct: 24, minionSpeedPct: 8, chaosRes: 10 }),
      n('Grave Pact', { minionRevive: 1, lifePct: 6 }),
      n('Legion', { minionMax: 1, minionActivePct: 12, minionPct: 12, manaRegenPct: 6 })),
    O2: p('Clockwork Murder', 'cooldown', [{ cooldownPct: 10, mana: 8 }, { cooldownRecovery: 4, critChancePct: 4 }],
      n('Rehearsed Violence', { cooldownRecovery: 10, manaCostReduction: 8, afterGuardDamage: 12 }),
      n('Set the Trap', { cooldownPct: 34, critMulti: 15 }),
      n('Chain of Deaths', { cooldownOnKill: 12, cooldownPct: 18, moveSpeedPct: 5 })),
    O3: p('Obsession', 'cast', [{ highLifePct: 6, life: 8 }, { basicPct: 10, mana: 8 }],
      n('One Trick, Perfected', { basicPct: 28, lifeLeech: 0.5 }),
      n('Mastery Above All', { highestAttrPct: 2, dex: 16, int: 16 })),
    O4: p('Toxicologist', 'poison', [{ poisonPct: 11, areaPct: 3 }, { chaosPct: 10, life: 6 }],
      n('Septic Masterwork', { poisonPct: 18, ailmentDuration: 12, bossDamagePct: 10 }),
      n('Bloom of Corpses', { poisonBlast: 8, poisonPct: 18, areaPct: 13 })),

    // ---- behind the Gate of Withered Veins
    D1: p('Toxic Apotheosis', 'poison', [{ poisonPct: 24, life: 15 }, { chaosPct: 20, chaosRes: 10 }],
      n('Noxious Aura', { chaosPct: 45, chaosDotPct: 45 }),
      n('Venom Bloom', { poisonSpread: 1, poisonPct: 55, areaPct: 30 }),
      n('Plague Incarnate', { morePoison: 45, poisonOnHit: 25 })),
    D2: p('Grave Lord', 'minion', [{ minionPct: 24, energyShield: 20 }, { curseEffect: 10, life: 15 }],
      n('Bone Throne', { minionTaken: 30, minionLifePct: 60, coupPct: 50 }),
      n('Malevolence', { curseEffect: 40, cursedDamagePct: 30 }),
      n('Army of One', { moreMinion: 40, minionSpeedPct: 12 })),
  },
  keystones: {
    ks0: { name: 'Arcane Recursion', stats: { arcaneRecursion: 1 }, desc: 'Cooldowns recover 40% faster. Skills cost 50% more Mana.' },
    ks1: { name: 'Venomous Soul', stats: { ailmentPct: 60, lifeMore: -15 }, desc: '60% increased damage with Bleed, Poison, Burn and Ignite. 15% less maximum Life.' },
    ksm: { name: 'Slow Murder', stats: { critToDot: 60, noCrit: 1 }, desc: '60% of your bonus Critical Strike Multiplier also applies to Damage over Time. You cannot deal Critical Strikes.' },
    ks3: { name: 'Sole Obsession', stats: { oneSkill: 30, manaCostReduction: -20 }, desc: '30% more Damage while only one skill on your bar deals damage. 20% increased Mana Costs.' },
    ks4: { name: 'Price of Malediction', stats: { curseEffect: 35, cursePerPct: 12, lifeMore: -20 }, desc: '35% increased Effect of your Curses. 12% increased Damage per Curse on the enemy. 20% less maximum Life.' },
  },
};
