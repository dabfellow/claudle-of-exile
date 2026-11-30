import type { ClusterContent, NodeSpec, RegionContent, StatMap } from './schema';

const n = (name: string, stats: StatMap): NodeSpec => [name, stats];
/** A pocket: its small nodes share its name, one or two kinds of them. Its notables run from nearest the road to deepest, and the deeper one sits the stronger it is (docs/PASSIVE_TREE.md). */
const p = (name: string, mastery: string, smalls: [StatMap] | [StatMap, StatMap], ...notables: NodeSpec[]): ClusterContent =>
  ({ name, mastery, smalls: smalls.map((st) => [name, st] as NodeSpec) as ClusterContent['smalls'], notables });

/** Ranger: bows, projectiles, Marks, Evasion, flasks and speed. Borders Duelist (L) and Shadow (R). */
export const RANGER: RegionContent = {
  clusters: {
    // ---- next to the start
    S1: p('Trailcraft', 'life', [{ life: 8, evasionPct: 4 }], n('Survivalist', { lifePct: 8, evasionPct: 17 })),
    S2: p('Keen Sight', 'accuracy', [{ accuracy: 20, physPct: 4 }, { accuracy: 20, elemPct: 4 }], n('Eyes of the Wild', { accuracy: 70, physPct: 10, elemPct: 10 })),
    S3: p('Light Step', 'speed', [{ attackSpeedPct: 2 }, { moveSpeedPct: 1, life: 5 }], n('Wind at Heel', { attackSpeedPct: 6, moveSpeedPct: 5 })),
    S4: p('All Weathers', 'resist', [{ allRes: 3, evasionPct: 3 }], n('Weatherwise', { allRes: 10, evasionPct: 15 })),
    S5: p('Fletching', 'projectile', [{ projectilePct: 8, life: 5 }], n('Barbed Arrows', { projectilePct: 25, attackSpeedPct: 4 }), n('Fleet Stride', { momentumMax: 2, moveSpeedPct: 5 })),
    S6: p('Field Kit', 'flask', [{ flaskCharges: 4, life: 5 }, { manaRegenPct: 6 }], n('Light Pack', { manaCostReduction: 12, evasionPct: 19 }), n('Field Supplies', { lifeFlaskRecovery: 22, flaskCharges: 15, manaRegenPct: 11 })),

    // ---- home
    H1: p('Volleys', 'projectile', [{ projectilePct: 8, accuracy: 15 }], n('Loose and Run', { projectilePct: 17, moveSpeedPct: 4, evasionPct: 10 }), n('True Flight', { projectilePct: 29, accuracy: 100 })),
    H2: p('Fading', 'evasion', [{ evasionPct: 6, life: 5 }], n('Slip Away', { evadeHeal: 3.5, evasionPct: 15 }), n('Windblown Cloak', { evasionPct: 27, ailmentAvoid: 11 })),
    H3: p('Bowcraft', 'projectile', [{ bowPct: 8, critChancePct: 3 }, { bowPct: 8, life: 6 }], n('Quick Nock', { bowPct: 17, attackSpeedPct: 7 }), n('Draw Weight', { bowPct: 20, physPct: 9, stunChance: 4 })),
    H4: p('Open Ground', 'momentum', [{ moveSpeedPct: 2, life: 4 }], n('Choose Your Ground', { moveSpeedPct: 5, nearPct: 11, farPct: 11 }), n('Tailwind', { moveSpeedPct: 9, killPct: 14 })),
    H5: p('Blurred Hands', 'speed', [{ attackSpeedPct: 2, mana: 5 }], n('Blur of Motion', { evadeSpeed: 10, attackSpeedPct: 4, highLifePct: 8 }), n('Flickering Draw', { moveToSpeed: 1, attackSpeedPct: 3, repeatMore: 6 })),
    H6: p('Eagle Eye', 'accuracy', [{ accuracy: 25, critChancePct: 3 }], n('Unwavering Gaze', { accuracy: 110, bossDamagePct: 19 }), n('Eagle Sight', { accuracy: 130, critMulti: 18 })),
    H7: p('Quarry', 'mark', [{ markPct: 10, life: 6 }], n('Tracker', { markDuration: 30, markedDamagePct: 8, moveSpeedPct: 4 }), n('Scent of Prey', { markPct: 26, bossDamagePct: 12 })),
    H8: p('Tinctures', 'flask', [{ flaskCharges: 5, life: 5 }, { flaskActivePct: 6 }], n('Forager', { flaskCharges: 25, itemRarity: 11 }), n('Bracing Draught', { flaskStackPct: 4, flaskActivePct: 14, utilityFlaskDuration: 10 })),
    H9: p('Vital Points', 'critMulti', [{ critChancePct: 6, accuracy: 15 }, { critMulti: 5, life: 5 }], n('Opening Arrow', { critFullLife: 25, critChancePct: 13 }), n('Gap in the Scales', { critMulti: 26, armourBreakChance: 13 })),
    H10: p('Winter Hunt', 'cold', [{ coldPct: 8, coldRes: 4 }, { elemAttackPct: 8, life: 5 }], n('Hobbling Shot', { chillOnHit: 10, coldPct: 12, bowPct: 10, evasionPct: 6 }), n('Brittle Quarry', { coldShatter: 4, chilledDamagePct: 14, critChancePct: 8 })),
    H11: p('Storm Quills', 'light', [{ lightPct: 8, lightRes: 4 }, { elemAttackPct: 8, accuracy: 15 }], n('Static Quills', { shockChance: 12, shockedDamagePct: 12, elemPen: 4 }), n('Skyfire Shafts', { physAsLight: 8, stormPct: 12, lightRes: 10 })),
    H12: p('Long Range', 'projectile', [{ farPct: 8, accuracy: 15 }], n('High Ground', { farPct: 16, bowPct: 10, highLifePct: 11 }), n('Over the Treetops', { farPct: 28, critMulti: 14 })),
    H13: p('Falling Sky', 'projectile', [{ areaPct: 6, life: 5 }], n('Thinning the Herd', { killPct: 19, overkillHeal: 4, goldFind: 10 }), n('Arrow Rain', { areaPct: 23, physAsFire: 6 })),
    H14: p('Coiled Draw', 'exertion', [{ exertedPct: 8, accuracy: 15 }, { exertionRate: 5, life: 5 }], n('Breath Between Shots', { exertionRate: 16, manaOnKillPct: 2, highLifePct: 6 }), n('Arm Like a Spring', { exertedPct: 27, farPct: 11, accuracy: 50 })),
    H15: p('Wild Venoms', 'poison', [{ poisonPct: 10, evasionPct: 5 }, { ailmentPct: 8, life: 8 }],
      n('Dulled Fangs', { poisonWeaken: 8, ailingPct: 12, chaosRes: 8 }),
      n('Long Sickness', { poisonPct: 21, poisonDuration: 18, duelPct: 13 }),
      n('Snakebite Barbs', { poisonOnHit: 20, projectilePct: 16, poisonPct: 13, attackSpeedPct: 2 })),
    H16: p('Ricochet', 'projectile', [{ projectilePct: 10, life: 8 }, { areaPct: 6, accuracy: 20 }],
      n('Split Shot', { extraChains: 1, crowdPct: 3, areaPct: 7 }),
      n('Piercing Volley', { projectilePct: 32, armourBreakChance: 15 }),
      n('Ricochet', { ricochet: 1, projectilePct: 16, areaPct: 12 })),
    H17: p('The Chase', 'mark', [{ markPct: 10, accuracy: 15 }, { markedDamagePct: 4, life: 6 }],
      n('Called by the Scent', { markPct: 15, minionPct: 13, killPct: 10 }),
      n('Splintering Brand', { markBurstSplash: 55, areaPct: 17 }),
      n('Wounds Remembered', { markHits: 15, markPct: 13, bossDamagePct: 10 })),
    H18: p('Feral Grace', 'accuracy', [{ dex: 8, life: 4 }, { accuracy: 25, evasionPct: 5 }],
      n('Sinew and Reed', { dex: 28, evasionPct: 14, lifePct: 4 }),
      n('Born Nimble', { dex: 34, attackSpeedPct: 6 }),
      n('Graceful Kill', { dexCrit: 0.5, dex: 30, critChancePct: 10 })),
    H19: p('Held at Bay', 'phys', [{ nearPct: 7, life: 8 }, { farPct: 9, evasionPct: 4 }],
      n('Room to Breathe', { farPct: 24, highLifeReduction: 7, moveSpeedPct: 5 }),
      n('Nowhere Left to Run', { nearPct: 23, stunChance: 10, chillOnHit: 10 }),
      n('Dragged Through Briars', { ringMove: 40, nearPct: 14, farPct: 14 })),
    H20: p('Weight of Air', 'evasion', [{ evasionPct: 6, evasion: 10 }, { physPct: 5, evasionPct: 3 }],
      n('Swaying Reed', { slamReduction: 7, evadeSpeed: 9, evasionPct: 8 }),
      n('Untouched', { highLifePct: 27, evasionPct: 22 }),
      n('Struck by the Wind', { evasionAttack: 3, evasionPct: 24 })),
    H21: p('Beast Bond', 'minion', [{ minionPct: 8, life: 6 }, { minionLifePct: 10, evasionPct: 4 }], n('Leader of the Pack', { minionPct: 16, minionSpeedPct: 6, moveSpeedPct: 3 })),
    H22: p('Spoils', 'rarity', [{ itemRarity: 4, accuracy: 10 }, { goldFind: 4, evasionPct: 3 }], n("Poacher's Fortune", { rarityDamage: 2, itemRarity: 7 })),
    H23: p('Horizon', 'critMulti', [{ farPct: 10, critMulti: 5 }], n("Falcon's Distance", { farPct: 26, critFullLife: 22, accuracy: 50 })),
    H24: p('Turning Leaves', 'evasion', [{ evasionPct: 6, attackSpeedPct: 1 }, { evadeSpeed: 4, life: 6 }], n('Blades on the Wind', { evadeBlade: 30, evasionPct: 10 })),

    // ---- Duelist border
    L1: p('Skirmisher', 'speed', [{ attackSpeedPct: 2, evasionPct: 3 }], n('Hit and Run', { attackSpeedPct: 5, killPct: 15, manaOnKillPct: 1 }), n('Point Blank', { nearPct: 18, projectilePct: 18 })),
    L2: p('Broadheads', 'bleed', [{ bleedPct: 8, accuracy: 15 }], n('Blood Trail', { bleedPct: 16, markedDamagePct: 5, lifeOnKillPct: 1.2 }), n('Broadhead', { bleedOnHit: 14, projectilePct: 10, physPct: 8 })),
    L3: p('Hedge Fencer', 'strdex', [{ oneHandPct: 8, evasionPct: 4 }, { dualWieldSpeed: 3, life: 5 }], n('Reed and Rapier', { oneHandPct: 16, evasionPct: 12, duelPct: 8 }), n('Crossed Steel', { dualWieldSpeed: 9, swordPct: 16, accuracy: 70 })),
    L4: p('Killing Form', 'critMulti', [{ accuracy: 35, critMulti: 5 }, { attackSpeedPct: 2, life: 8 }],
      n('Answer in Kind', { rotation: 2, blockChance: 2, exertedPct: 12 }),
      n('True Strike', { accuracy: 170, duelPct: 25 }),
      n('Deadly Range', { critMulti: 23, bleedVuln: 7, bossDamagePct: 13 })),

    // ---- Shadow border
    R1: p('Nightshade', 'poison', [{ poisonPct: 8, evasionPct: 4 }], n('Slow Root', { chaosDotPct: 14, ailmentDuration: 14, dotTakenReduction: 6 }), n('Envenomed Fletching', { poisonPct: 18, bowPct: 15, critChancePct: 9 })),
    R2: p('Shade Hunter', 'crit', [{ critChancePct: 6, evasionPct: 4 }], n('Silent Shot', { critFullLife: 28, lowLifeDamage: 8 }), n('Evasive Killer', { critChancePct: 18, evasionPct: 15 })),
    R3: p('Thrown Steel', 'projectile', [{ daggerPct: 8, life: 6 }, { projectilePct: 7, evasionPct: 4 }], n('Dusk Mirage', { ghostDance: 1, evasionPct: 18 }), n('Knife and Quiver', { daggerPct: 16, projectilePct: 14, critMulti: 8 })),
    R4: p('Venom Volley', 'poison', [{ poisonPct: 10, accuracy: 20 }, { projectilePct: 9, life: 8 }],
      n('Hex on the Hunted', { cursedDamagePct: 13, markPct: 18, critChancePct: 10 }),
      n('Bitter Draught', { poisonPct: 22, markedDamagePct: 10, ailingPct: 13 }),
      n('Venom Volley', { venomVolley: 1, poisonPct: 18, evasionPct: 12 })),

    // ---- along the main road
    G1: p('Endurance', 'life', [{ life: 8 }, { lifeRegen: 1, life: 4 }], n("Wayfarer's Heart", { lifePct: 8, lifeRegenPct: 0.6 })),
    G2: p('Sun and Snow', 'resist', [{ allRes: 3, life: 3 }], n('Sun, Snow and Thunder', { allRes: 11, elemTakenReduction: 3 })),
    G3: p('Saddlebags', 'flask', [{ flaskCharges: 5, life: 5 }], n('Deep Saddlebags', { flaskCharges: 15, utilityFlaskDuration: 12, itemRarity: 6 })),
    G4: p('Roads', 'rarity', [{ allAttr: 3 }], n('Roadwise', { allAttr: 20, moveSpeedPct: 4 })),

    // ---- rim
    O1: p('Marksman', 'mark', [{ markPct: 12, life: 8 }, { markedDamagePct: 5, accuracy: 25 }],
      n('Branding Iron', { markPct: 28, markDuration: 30, critMulti: 8 }),
      n('Hunt Them Down', { markedDamagePct: 14, bossDamagePct: 14, accuracy: 70 }),
      n("Hunter's Brand", { markPersist: 1, markPct: 20, moveSpeedPct: 5 })),
    O2: p('Windrunner', 'speed', [{ moveSpeedPct: 2, attackSpeedPct: 2 }, { evasionPct: 8, life: 8 }],
      n('Never Where You Strike', { evasionPct: 18, evadeSpeed: 8, bossTakenReduction: 4 }),
      n('Wanderlust', { moveSpeedPct: 9, dex: 18, itemRarity: 8 }),
      n('Stride into Stroke', { moveToSpeed: 2, moveSpeedPct: 7, evasionPct: 14 })),
    O3: p('Blood and Glass', 'flask', [{ critChancePct: 8, flaskCharges: 5 }, { flaskActivePct: 8, life: 8 }],
      n("Brewer's Volley", { flaskActivePct: 22, flaskEffect: 8, elemPen: 4 }),
      n('Bloodied Vial', { flaskOnCrit: 10, critChancePct: 18, flaskActivePct: 14 })),
    O4: p('Great Game', 'projectile', [{ bowPct: 10, bossDamagePct: 3 }, { farPct: 8, life: 8 }],
      n('Heartwood Bow', { bowPct: 20, critMulti: 10, elemAttackPct: 10 }),
      n('One Arrow, One Grave', { basicPct: 24, duelPct: 22, critFullLife: 18 })),

    // ---- behind the Gate of Glass Veil
    D1: p('Impossible Aim', 'projectile', [{ projectilePct: 20, accuracy: 60 }, { evasionPct: 15, life: 15 }],
      n('Unseen', { evasionPct: 65, evadeHeal: 6, evadeSpeed: 15 }),
      n('Beyond Their Sight', { farPct: 70, critMulti: 50 }),
      n('Spectral Volley', { moreProjectile: 40, attackSpeedPct: 10 })),
    D2: p('Apex Predator', 'mark', [{ markPct: 24, life: 15 }, { critChancePct: 18, accuracy: 50 }],
      n('Relentless Hunt', { exertedPct: 80, killPct: 40, moveSpeedPct: 15 }),
      n("Predator's Instinct", { markedDamagePct: 30, critChancePct: 45 }),
      n('Killing Mark', { moreMark: 55, markBurstSplash: 30 })),
  },
  keystones: {
    ks0: { name: 'Glass Edge', stats: { critMulti: 80, lifeMore: -25 }, desc: '+80% to Critical Strike Multiplier. 25% less maximum Life.' },
    ks1: { name: 'Wind Dancer', stats: { windDancer: 1, armourMore: -40 }, desc: 'Evasion can dodge boss wind-ups. 40% less Armour.' },
    ksm: { name: 'One Clean Shot', stats: { projectilePct: 60, lifePct: -15 }, desc: '60% increased Projectile Damage. 15% reduced maximum Life.' },
    ks3: { name: 'Honed Instinct', stats: { dexCrit: 1.5, dexNoEvasion: 1 }, desc: '+1.5% to Critical Strike Multiplier per 10 Dexterity. Dexterity grants no Evasion.' },
    ks4: { name: 'Bladed Gale', stats: { evasionAttack: 8, noArmour: 1 }, desc: 'Attacks gain 8% of Evasion Rating as added Physical Damage. You have no Armour.' },
  },
};
