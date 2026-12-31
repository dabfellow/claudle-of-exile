import { ACTIVE_GEMS, activeGemDef, DEFAULT_ATTACK, gemReqLevel, SKILL_BAR_SLOTS, supportGemDef, type ActiveGemDef, type SkillAim, type TacticRule, type TargetStatus } from '../data/gems';
import { isHardcore } from './challenge';
import { bestiaryBonusFor, recordBestiaryKill } from './codex';
import { clearPrepOnDeath } from './prep';
import { flaskHasInfusion, flaskInfusionBuffStats } from './alchemy';
import { CAMPAIGN_GEAR_CHECKS } from '../data/campaignGearChecks';
import { groundAtRisk, groundOnDeath } from './storage';
import {
  actOpen,
  BOSS_ADDS,
  BOSS_DMG_MULT,
  BOSS_LIFE_MULT,
  BOSS_SLAM_DEFAULT,
  BOSS_SLAM_EVERY_MS,
  BOSS_SLAM_MULT,
  BOSS_ENRAGE_AT,
  BOSS_ENRAGE_DMG,
  BOSS_ENRAGE_SPEED,
  BOSS_MARTYR_AT,
  BOSS_MARTYR_COUNT,
  BOSS_NOVA_DEFAULT,
  BOSS_NOVA_EVERY_MS,
  BOSS_NOVA_MULT,
  BOSS_SCORCH_DPS,
  BOSS_CHANNEL_DEFAULT,
  BOSS_CHANNEL_EVERY_MS,
  BOSS_CHANNEL_LAND_MULT,
  BOSS_CHANNEL_PULSE_MAX,
  BOSS_CHANNEL_PULSE_MIN,
  BOSS_CHANNEL_PULSE_MS,
  BOSS_CHANNEL_STAGGER_MS,
  BOSS_CHANNEL_SURGE,
  BOSS_SCORCH_EVERY_MS,
  BOSS_SCORCH_MS,
  BOSS_SUMMON_COUNT,
  BOSS_SUMMON_EVERY_MS,
  BOSS_WARD_AT,
  BOSS_WARD_HEAL,
  BOSS_WARD_MS,
  BOSS_WARD_PCT,
  MARTYR,
  actBossZone,
  CLEAR_XP_MULT,
  monsterDamage,
  monsterLife,
  BOSS_FROSTBITE_CLEANSE,
  BOSS_FROSTBITE_EVERY_MS,
  BOSS_FROSTBITE_FREEZE_MS,
  BOSS_FROSTBITE_INSTILL_AT,
  BOSS_FROSTBITE_MAX,
  BOSS_FROSTBITE_SHATTER,
  BOSS_FROSTBITE_SLOW_PCT,
  zoneDef,
  nextZones,
  type BossMechanic,
  type MonsterDef,
  echoMechanics,
  MECHANIC_INFO,
} from '../data/zones';
import { MONSTER_MODS, monsterMod, type MonsterModId } from '../data/monsterMods';
import { absorbMonsterEs, applyCampaignGearCheck, applyMonsterProfile, calibrateMonsterDamage, calibrateMonsterPool, monsterMitigation, rechargeMonsterEs, witherTaken, scaleMonsterPools } from './monsters';
import {
  advanceMinions,
  advanceMonsters,
  AUTO_FLEE_AT,
  AUTO_FLEE_RESUME,
  FLEE_BREATHER_REGEN,
  BOSS_CELL,
  BOSS_ENTRY,
  cellDistance,
  cellRing,
  driftCell,
  drawIn,
  EDGE_CELLS,
  FLEE_SHAKE_MS,
  FRONT_CELL,
  freeEdge,
  freeNear,
  inReach,
  incomingApproachRate,
  encounterTravelStage,
  pullCloser,
  reachable,
  RINGS,
  MONSTER_STEP_MS,
  MOVEMENT,
  areaCells,
  CELLS,
  chainFrom,
  CHILLED_GROUND_SLOW,
  FROZEN_GROUND_SLOW,
  STORMWATER_COOLDOWN,
  UNHOLY_RECOVERY,
  GROUND,
  groundUnderPlayer,
  monsterGround,
  knockBack,
  layGround,
  MINION_CAP,
  minionCells,
  minionInWay,
  minionTarget,
  neighbors,
  PLAYER_SPOT,
  SHOCKED_GROUND_TAKEN,
  STEP_OUT_RATE,
  stepOutOfGround,
  type AreaShape,
} from './battlefield';
import { ascendancyOf, hasAscNode, newAscendancyRuntime, onBossFirstKill, onMapBossKill } from './ascendancy';
import { applyDeathPenalty, areaXpMultiplier, characterLevel } from './character';
import { bossLeftToRules, castOrder, ruleLockReason, rulesPass, skillAim } from './automation';
import type { Ctx } from './context';
import { flaskStats } from './flasks';
import { FISHING_FLASK } from '../data/fishing';
import { hasFishingPrize } from './fishing';
import { FLASK_SLOT_TYPES } from '../data/flasks';
import { EMPOWER_DAMAGE, MELEE_MANA, ailmentNumbers, BURN_MS, BURN_SHARE, chainFalloff, gemChains, gemUseReason, IGNITE_MS, IGNITE_SHARE, grantGemXp, LIFE_RESERVE_PCT, MIN_COOLDOWN_MS, minionStats, skillNumbers, stormStats, SPELL_ADDED_EFFECTIVENESS, spellBaseAt, weaponPctAt, type SkillNumbers } from './gems';
import { newUid } from './items';
import { isKeyedBossZone, TIER_MOD_RULES } from '../data/maps';
import { rollLoot } from './loot';
import { mapPackLeft, onMapFieldLost, onMapPack, recordAtlasBossClear, rollMapDrops, runModifiers, topUpKingMaps } from './maps';
import { chance, pick, rInt } from './rng';
import { grantXp } from './skills';
import { settlePassivePoints } from './passives';
import {
  ANVIL_THORNS_PCT,
  ANVIL_THORNS_PER_RAGE,
  BLOOM_MORE,
  CHARGE_MANA,
  coupMulti,
  DRAUGHT_MORE,
  ECSTASY_SPEED,
  ensureMechanicFields,
  gainMana,
  fervorThreshold,
  flaskCapacity,
  FLASK_BURST_PER_LEVEL,
  gainMeter,
  HAWK_DAMAGE,
  hawkInterval,
  HEAD_START_MOMENTUM,
  HOLD_THE_LINE_RAGE,
  HUNGER_MS,
  longshotMore,
  manaFraction,
  manaPowerMore,
  recordManaSpent,
  mechanicOf,
  MEGA_CRIT_MULTI,
  meterFull,
  meterMax,
  MORTIFY_MORE,
  NO_MERCY_HOLD_MS,
  NOVA_STORE,
  novaStore,
  OVERCLOCK_HEAT_MS,
  OVERHEAT_MS,
  PHALANX_MULT,
  PLAGUE_MALICE_PER_S,
  RAGE_DECAY_PER_S,
  rageMore,
  RAMPAGE_KILL_MS,
  RAMPAGE_MS,
  rampaging,
  RESERVE_MORE,
  RIPTIDE_ECHO,
  RIPOSTE_COOLDOWN_MS,
  RIPOSTE_LANDED_MULT,
  SCOURGE_DAMAGE,
  SELF_HARM_FERVOR,
  SELF_HARM_PCT,
  SHARP_AXE_MORE,
  STAND_FAST_ARMOUR,
  STOOP_MULT,
  streakCap,
  STREAK_MORE,
  THE_BLOCK_AT,
  TONIC_MANA,
  VESPERS_SHIELD,
  SPRINGWARD_ES,
  SURGE_MORE,
  surgeReady,
  exertionFull,
} from './mechanics';
import { armourReduction, deriveStats, zoneDebuffEffect,ES_RECHARGE_DELAY_MS, evadeChance, hitChance, type Derived } from './stats';
import { autoChallengeUnlocked, autoFleeUnlocked, autoNextZoneUnlocked, FINAL_ACT, gemsArrivingAt } from './hideout';
import { openReachedZones } from './progress';
import type { CombatRuntime, DamageType, Dot, FlaskInstance, GameState, Ground, GroundKind, InstillCondition, Minion, MonsterInstance, Movement, SkillGemInstance, StatKey, Storm, TargetPriority, Targeting } from './types';
import { sumOfAllMultiplier, WORLDHEART_TAKEN } from './pinnacles';
import { DREAD_PER_ENEMY, noteUse, OPPORTUNISM_MS, supportMoreAgainst, supportMoreNow, supportTypeMore, SURGE_SPEED, SURGE_STACK_MS, SURGE_STACKS } from './supportRules';
import { CANDLE_MAX, CANDLE_MS, GRIEF_MS, MUTUAL_TAKEN, SECOND_HAWK } from './uniqueRules';
import { deathBursts, doomBurst, doublePoisons, markEcho, markGain, markSplash, novaAdded, novaMore, noteTaken, oneSkillMore, ringMoved, ringSpots, rotate, storeDoom, stunSplash, takenAsDamage, tickTreeHits, totemHit, treeIncreased, treeMore, treeOnHit } from './treeRules/hits';
import { avoidsAilments, dotScale, dotTaken, isSlamSkill, killRecovery, skillIncreased, slamPhys, treePen } from './treeRules/stacking';
import { blockWard, deathWard, exertionFloor, rampartAdded, rampartEnd, rampartSoak, spellIsFree, storeBlade, thornsAnswer, thornsHit, thornsPhys, throwBlades, tickTreeEvents, treeCrit, treeKill, treeMinionDeath, treePaid, warcryExtra, warDrumCount } from './treeRules/events';

export const SPAWN_DELAY_MS = 2400;
const BOSS_ENTRY_DELAY_MS = 900;
/** closing in on a monster out of reach takes this long, shortened by movement speed */
export const CLOSE_IN_MS = 500;
/** with nothing in reach and no way in, the player waits this long before looking again */
const IDLE_MS = 250;
export const DEATH_LIFE_FRACTION = 0.25;
/** each monster in a pack of 2+ is weaker; xp and loot scale with it */
export const PACK_LIFE_SCALE = 0.6;
export const PACK_DMG_SCALE = 0.65;

const DAMAGE_TYPES: DamageType[] = ['phys', 'fire', 'cold', 'light', 'chaos'];
/** a farmed boss comes back this long after it dies */
export const BOSS_RESPAWN_MS = 5000;
/** chilled monsters attack this much slower (plus any chillOnHit) */
export const CHILL_SLOW_PCT = 15;
/** a kill with a heavy skill swings on: the next wind-up takes this share of its time, or LONG_DRAW_CARRY with Long Draw */
export const WINDUP_CARRY = 0.5;
export const LONG_DRAW_CARRY = 0.1;
/** Rage a heavy hit is worth, so one huge hit every few seconds isn't punished for being one hit */
export const HEAVY_RAGE = 4;
/** a boss's Stagger: stuns fill it, and when it's full the boss reels for longer and loses any wind-up. Each time takes STAGGER_GROWTH times as much */
export const STAGGER_FULL = 100;
export const STAGGER_GROWTH = 1.5;
export const STAGGER_PER_STUN = 10;
export const BOSS_STAGGER_MS = 1500;
/** Doom stays put this long after the last Doom hit before it fades by 1 a second, so slow casts can still build it */
export const DOOM_GRACE_MS = 4000;
/** how many enemies each monster counts as for warcry scaling: a lone boss still fills most of a warcry */
export const WARCRY_WEIGHT: Record<'normal' | 'magic' | 'rare' | 'unique', number> = { normal: 1, magic: 2, rare: 3, unique: 5 };
export const BOSS_STAGGER_CAP_MS = 3000;
/** Recoil's stun, and the Stagger it adds */
const RECOIL_STUN_MS = 2000;
const RECOIL_STAGGER = 25;
/** Reprisal and Succession: the fewest ms between two firings, on top of the skill's own cooldown */
export const TRIGGER_COOLDOWN_MS = 1000;
/** Goaded: the share of a wind-up each hit taken cuts off */
const GOADED_CUT = 0.15;
/** Unmoved: % less damage from hits during a wind-up */
const UNMOVED_LESS = 25;
/** Dying Oath: the share of a fallen legionary's life that becomes shield, and the most shield it can leave, as a share of your life */
const DYING_OATH_SHARE = 0.5;
const DYING_OATH_CAP = 0.5;
/** Collective Guilt: the share of the debt enemies next to the target pay */
const COLLECTIVE_SHARE = 0.5;
/** Reaping Wind: how much longer each kill keeps the storm */
const REAPING_MS = 1000;
/** Eyewall: the share of the shield each enemy struck gives back */
const EYEWALL_SHARE = 0.02;
/** Funeral Rites: the fallen minion's last strike, as a multiple of its hit */
const FUNERAL_MULT = 3;
/** supports: Thin Ward's shield, Bristling, Wide Arc, Afterimage, Riposte Form and Falcon's Share */
const THIN_WARD = 0.04;
const BRISTLING_MS = 5000;
const BRISTLING_PCT = 40;
const WIDE_ARC = 0.5;
const AFTERIMAGE_MS = 4000;
const RIPOSTE_FORM = 0.5;
const FALCONS_SHARE = 0.4;
/** Malice from a Curse that runs out or jumps, and each second something is poisoned */
export const CURSE_MALICE = 2;
export const POISON_MALICE_PER_S = 1;
/** Rage from stunning, and Momentum from a Mark's burst and from a crit on an unhurt enemy */
export const STUN_RAGE = 2;
export const MARK_MOMENTUM = 3;
export const FIRST_BLOOD_MOMENTUM = 2;
/** Mana is Power: how much of maximum Mana a Doom burst and a storm's strike count as spending */
export const DOOM_MANA = 0.05;
export const STORM_MANA = 0.01;
/** Fervor each hit of yours or a totem's with elemental damage fills, as a share of the meter */
export const ELEMENT_FERVOR = 0.005;
/** Crowd's Roar: Accuracy for each 1% of Riposte damage, and the wait between crits that count */
const CROWD_ACCURACY = 50;
const CROWD_CRIT_MS = 1000;
/** Bloodlust: bleeds during a Rampage */
const BLOODLUST_BLEED = 1.4;
/** Next: minions' Coups */
const NEXT_MINION_COUP = 1.3;
/** Reserve: elemental attack damage per stored nova */
const RESERVE_ATTACK = 0.1;
/** Wake: Doom a Surge adds */
const WAKE_DOOM = 5;
/** Absolution: what a nova gives totems and minions back */
const ABSOLUTION_HEAL = 0.3;
/** your hits: % increased damage for each of your Curses on the enemy */
export const CURSE_HIT_INC = 8;
/** Ghost Dance: the % of Evasion attacks gain as physical damage at full Energy Shield */
export const GHOST_DANCE_SHARE = 2;
/** Cord of the Seven Scourges: self-harm stops at this share of Life, and its damage bonus starts below the other */
const MARTYR_FLOOR = 0.35;
const MARTYR_LOW_LIFE = 0.6;
/** Bloodiron Carapace: Life each Rampage hit gives back, as a share of maximum */
const RAMPAGE_LEECH = 0.02;
/** Bastion of the Unmoved: physical damage crushed enemies take, and for how long */
const CRUSH_MORE = 1.2;
const CRUSH_MS = 4000;
/** Standard of the Iron Phalanx: what a block's Riposte gives back */
const PHALANX_HEAL = 0.03;
/** The Executioner's Hood: bosses fall only below this, and keep this share of the meter full */
const HOOD_BOSS_AT = 0.15;
const HOOD_REFUND = 0.5;
/** Patient Zero: how much of its time a burst ailment comes back with */
const FESTER_TIME = 0.5;
/** Void Totem: how often it drains, and the share of remaining Life it takes (a boss's, a fifth of that) */
const VOID_DRAIN_CHANCE = 0.2;
const VOID_DRAIN = 0.05;
/** Martyrdom Brand: the share of what the shield absorbed that comes back */
export const BRAND_RETALIATION = 3;
/** Doomsday: how much stronger its burst is per 5 Doom on the target */
export const DOOMSDAY_PER_5 = 0.5;
/** Crowned Storm: the fewest rings a storm around you covers */
const CROWNED_RINGS = 2;

// ---------- entering & leaving ----------

function newRuntime(zoneId: string): CombatRuntime {
  return {
    zoneId,
    monsters: [],
    spawnMs: 0,
    actionMs: 0,
    actionTotal: 1,
    using: null,
    cooldowns: Array(SKILL_BAR_SLOTS).fill(0),
    queued: null,
    buffs: [],
    heals: [],
    shield: 0,
    shieldMax: 0,
    esDelayMs: 0,
    blocks: 0,
    evadeMs: 0,
    glacial: false,
    retaliate: false,
    ambush: false,
    flurryStacks: 0,
    empowered: false,
    fleeing: false,
    shakeMs: FLEE_SHAKE_MS,
    mech: 0,
    mechDamage: 0,
    riposteMs: 0,
    riposting: false,
    manaFrac: 1,
    manaSpent: [],
    momentumHitGraceMs: 0,
    heatMs: 0,
    overheatMs: 0,
    hungerMs: HUNGER_MS,
    asc: newAscendancyRuntime(),
    ground: [],
    groundAcc: 0,
    groundTimer: 0,
    dealt: [0],
    dealtMs: 0,
  };
}

export function startCombat(s: GameState, ctx: Ctx, zoneId: string): string | null {
  if (!s.unlockedZones.includes(zoneId)) return 'Zone is locked';
  // a save carried over from a preview build can hold areas of an act that isn't out yet
  if (!actOpen(zoneDef(zoneId).act)) return "This act isn't open yet";
  enterZone(s, ctx, zoneId);
  return null;
}

/** Start a fresh fight in an area, whatever got you there. */
export function enterZone(s: GameState, ctx: Ctx, zoneId: string): void {
  keepMalice(s);
  s.action = { kind: 'combat', zoneId };
  const deathWardMs = s.combat?.deathWardMs;
  s.combat = newRuntime(zoneId);
  if (bossCalled(s, zoneId)) s.combat.spawnMs = BOSS_ENTRY_DELAY_MS;
  if (deathWardMs) s.combat.deathWardMs = deathWardMs;
  s.combat.mech = s.ascendancy.carry;
  s.ascendancy.carry = 0;
  // Retain legacy gate data and the seeded entry draws for saved-fight compatibility.
  s.combat.gates = EDGE_CELLS.map(() => gateTimer(ctx, zoneId) * ctx.rng.next());
  ctx.emit({ t: 'info', text: `Entered ${zoneDef(zoneId).name}` });
  ctx.emit({ t: 'combatStart', zoneId });
}

/** Next: the Malice you walk away with waits for the next fight. */
function keepMalice(s: GameState): void {
  if (s.combat && hasAscNode(s, 'headsman_next')) s.ascendancy.carry = s.combat.mech;
}

function leaveCombat(s: GameState): void {
  keepMalice(s);
  s.combat = null;
  s.action = null;
}

/** Walking back to the hideout refills every flask on the belt. Dying doesn't. */
export function retreat(s: GameState): void {
  leaveCombat(s);
  for (const f of s.flaskSlots) if (f) f.charges = flaskCapacity(s, f);
}

/** Picking a pace by hand also takes back control from auto-flee. */
export function setMovement(s: GameState, movement: Movement): void {
  s.settings.movement = movement;
  s.settings.posture = undefined;
  if (s.combat) s.combat.fleeing = false;
}

/** The selected pace. Emergency flee pauses arrivals separately. */
export function currentMovement(s: GameState): Movement {
  return s.settings.movement ?? 'walk';
}

// ---------- monsters ----------

/** Global kill-xp knob (docs/DEVELOPMENT.md). */
export const KILL_XP_SCALE = 0.8;

/** Base character xp for a kill, before the area level multiplier. */
export function monsterXp(mon: MonsterInstance): number {
  return Math.round((5 + mon.level * 3) * (mon.isBoss ? 10 : 1) * (mon.hulking ? HULKING.xp : 1) * mon.scale * (mon.xpMult ?? 1) * KILL_XP_SCALE);
}

/**
 * The share of a kill's loot and xp this one pays. Campaign zones and maps ask for many more kills than they used to,
 * so ordinary kills pay in proportion and a full clear pays the same. Bosses and the fixed Elite packs always pay in full.
 */
export function killShare(s: GameState, mon: Pick<MonsterInstance, 'isBoss' | 'elite'>): number {
  if (mon.isBoss || mon.elite || !s.combat) return 1;
  return s.maps.run ? s.maps.run.killScale ?? 1 : zoneDef(s.combat.zoneId).killScale ?? 1;
}

/** Whether this fight is one of the longer clears, which are worth CLEAR_XP_MULT in all. */
function longClear(s: GameState): boolean {
  return (s.maps.run ? s.maps.run.killScale ?? 1 : zoneDef(s.combat!.zoneId).killScale ?? 1) < 1;
}

/**
 * Hulking monsters, from Act 3 on: now and then one of a pack is a big, slow brute that hits hard and is worth a lot
 * of xp, and area and chain hits mostly glance off it. It rewards a heavy single-target blow over a screen-clearing
 * spell, so skills that only clear can't race through the later acts.
 */
export const HULKING = { fromAct: 4, chance: 0.2, life: 5, damage: 2, xp: 5, slow: 2, areaTaken: 0.4 };

function makeHulking(m: MonsterInstance): void {
  m.hulking = true;
  scaleMonsterPools(m, HULKING.life, HULKING.damage);
  m.moveMs *= HULKING.slow;
  m.stepMs *= HULKING.slow;
}

/** A monster resists the type it deals by this %. */
export const MONSTER_OWN_RES = 30;
const RESIST_BY_TYPE: Record<DamageType, Partial<MonsterInstance['res']>> = {
  phys: {},
  fire: { fire: MONSTER_OWN_RES },
  cold: { cold: MONSTER_OWN_RES },
  light: { light: MONSTER_OWN_RES },
  chaos: { chaos: MONSTER_OWN_RES },
};

export function makeMonster(def: MonsterDef, boss: boolean, uid = 0, scale = 1): MonsterInstance {
  const life = Math.round(monsterLife(def.level) * (def.lifeMult ?? 1) * (boss ? BOSS_LIFE_MULT : 1) * scale);
  const dmgScale = scale < 1 ? PACK_DMG_SCALE : 1;
  const mechanics: BossMechanic[] = boss ? echoMechanics(def, 0) : [];
  const mon: MonsterInstance = {
    uid,
    defId: def.id,
    name: def.name,
    level: def.level,
    maxLife: life,
    life,
    damage: Math.round(monsterDamage(def.level) * (def.dmgMult ?? 1) * (boss ? BOSS_DMG_MULT : 1.2) * dmgScale),
    dmgType: def.dmgType,
    attackName: def.basic.name,
    attackKind: def.basic.kind,
    attackMs: def.basic.ms,
    attackTimer: 0,
    isBoss: boss,
    rarity: boss ? 'unique' : 'normal',
    mods: [],
    xpMult: 1,
    lootMult: 1,
    regenPct: 0,
    evasionPen: 0,
    leechPct: 0,
    areaTaken: 1,
    mechanics,
    // offset the first casts so a boss doesn't open with everything at once
    timers: boss
      ? {
          slam: BOSS_SLAM_EVERY_MS * 0.6,
          nova: BOSS_NOVA_EVERY_MS * 0.8,
          summon: BOSS_SUMMON_EVERY_MS * 0.7,
          scorch: BOSS_SCORCH_EVERY_MS * 0.5,
          frostbite: BOSS_FROSTBITE_EVERY_MS,
          channel: BOSS_CHANNEL_EVERY_MS * 0.7,
          plating: 5000,
          choir: 6000,
          tide: 3000,
          regents: 8000,
          mirror: 12000,
        }
      : {},
    novaType: def.novaType ?? def.dmgType,
    slamType: def.slamType,
    echoes: boss ? def.echoes : undefined,
    casting: -1,
    castKind: null,
    castTotal: 1,
    casts: { slam: def.slam ?? BOSS_SLAM_DEFAULT, nova: def.nova ?? BOSS_NOVA_DEFAULT, channel: def.channel ?? BOSS_CHANNEL_DEFAULT },
    enraged: false,
    ward: 0,
    wardMax: 0,
    wardMs: 0,
    wardsUsed: 0,
    res: { fire: 0, cold: 0, light: 0, chaos: 0, ...RESIST_BY_TYPE[def.dmgType] },
    dots: [],
    stunMs: 0,
    frozenMs: 0,
    vulnMs: 0,
    chillMs: 0,
    scale,
    dotAcc: 0,
    dotTimer: 0,
    dead: false,
    cell: boss ? BOSS_CELL : FRONT_CELL,
    stepMs: def.moveMs ?? MONSTER_STEP_MS,
    moveMs: def.moveMs ?? MONSTER_STEP_MS,
    attackGround: !!def.basic.ground,
    rime: def.rime,
    groundKind: def.groundKind,
    chained: mechanics.includes('martyrs') || undefined,
    plated: mechanics.includes('plating') || mechanics.includes('crownless') || undefined,
    crownlessPhase: mechanics.includes('crownless') ? 1 : undefined,
    ruinPhase: mechanics.includes('ruin_cycle') ? 1 : undefined,
    voidShielded: mechanics.includes('void_shield') || undefined,
    voidBuildup: mechanics.includes('void_shield') ? 0 : undefined,
  };
  // Martyrs are encounter objects rather than combat archetypes.
  if (def.id !== MARTYR.id) applyMonsterProfile(mon, def);
  return mon;
}

export const MONSTER_RARITY = {
  magicPackChance: 0.15,
  rareChance: 0.05,
  // life/damage/xp match PoE's hidden baseline mods (MonsterMagic2/5, MonsterRare2/5);
  // loot is intentionally lower than PoE's 7×/15× — idle economy can't support that
  magic: { life: 2.5, damage: 1.3, xp: 3.5, loot: 2 },
  rare: { life: 5.0, damage: 1.5, xp: 8.5, loot: 4 },
} as const;

/** Give a non-boss monster its rarity and visible modifiers. A magic pack passes one shared mod. */
export function makeMonsterRarity(mon: MonsterInstance, rarity: 'magic' | 'rare', rng: Ctx['rng'], shared: MonsterModId[] = []): void {
  const tuning = MONSTER_RARITY[rarity];
  mon.rarity = rarity;
  mon.xpMult = tuning.xp;
  mon.lootMult = tuning.loot;
  scaleMonsterPools(mon, tuning.life, tuning.damage);
  const wanted = rarity === 'magic' ? 1 : 3;
  const picked = [...shared];
  while (picked.length < wanted) {
    const used = new Set(picked.map((id) => monsterMod(id).group));
    const pool = MONSTER_MODS.filter((m) => (m.minLevel ?? 1) <= mon.level && !used.has(m.group));
    const next = pick(rng, pool).id;
    if (!picked.includes(next)) picked.push(next);
  }
  mon.mods = picked;
  for (const id of picked) {
    const mod = monsterMod(id);
    if (mod.life || mod.damage) scaleMonsterPools(mon, mod.life ?? 1, mod.damage ?? 1);
    if (mod.attackSpeed) {
      mon.attackMs = Math.max(250, Math.round(mon.attackMs / mod.attackSpeed));
      if (mon.budget) mon.budget.attackMs /= mod.attackSpeed;
    }
    if (mod.moveSpeed) mon.moveMs = mon.stepMs = Math.round(mon.moveMs * mod.moveSpeed);
    if (mod.allRes) for (const type of ['fire', 'cold', 'light', 'chaos'] as const) mon.res[type] += mod.allRes;
    if (mod.regenPct) mon.regenPct += mod.regenPct;
    if (mod.evasionPen) mon.evasionPen = Math.max(mon.evasionPen, mod.evasionPen);
    if (mod.leechPct) mon.leechPct += mod.leechPct;
    if (mod.areaTaken) mon.areaTaken *= mod.areaTaken;
    if (mod.damageType) {
      mon.dmgType = mod.damageType;
      if (mon.budget) mon.budget.damageType = mod.damageType;
    }
  }
  calibrateMonsterPool(mon);
  calibrateMonsterDamage(mon);
}

export function bossIsNext(s: GameState, zoneId: string): boolean {
  if (s.maps.run?.zoneId === zoneId) return !mapPackLeft(s);
  return (s.zoneKills[zoneId] ?? 0) >= zoneDef(zoneId).bossEvery;
}

/** Living monsters, nearest first. */
export function aliveMonsters(c: CombatRuntime): MonsterInstance[] {
  return c.monsters.filter((m) => m.life > 0).sort((a, b) => cellRing(a.cell) - cellRing(b.cell) || a.uid - b.uid);
}

/** A ready boss waits to be challenged, so an area can be farmed for as long as you like. A map's boss or keyed arena boss always comes. */
export function bossCalled(s: GameState, zoneId: string): boolean {
  return bossIsNext(s, zoneId) && (s.maps.run?.zoneId === zoneId || isKeyedBossZone(zoneId) || (s.settings.autoBoss && autoChallengeUnlocked(s)) || !!s.combat?.challenged);
}

/** Send for the boss: it comes once the field is clear. */
export function challengeBoss(s: GameState): void {
  if (s.combat && bossIsNext(s, s.combat.zoneId)) s.combat.challenged = true;
}

/** Until your rules can handle it a boss has to be fought in person: offline, it stays in hiding and you keep farming trash. */
function bossCanSpawn(s: GameState, ctx: Ctx, zoneId: string): boolean {
  return bossCalled(s, zoneId) && (!ctx.offline || bossLeftToRules(s, zoneDef(zoneId)));
}

/** A boss you've beaten can be farmed in its own area. Maps and keyed boss arenas have their own boss rules. */
export function canBossFarm(s: GameState, zoneId: string): boolean {
  return s.bossesDefeated.includes(zoneId) && !s.maps.run && !isKeyedBossZone(zoneId);
}

/** Start or stop farming the boss of the area you're in. */
export function toggleBossFarm(s: GameState): void {
  const c = s.combat;
  if (!c) return;
  if (c.bossFarm) c.bossFarm = false;
  else if (canBossFarm(s, c.zoneId)) {
    c.bossFarm = true;
    c.bossRespawnMs = BOSS_RESPAWN_MS;
  }
}

/** Leaving mid boss fight when your rules can't handle it: the boss and its adds go back into hiding, ready for your return. */
export function clearBossFight(s: GameState): void {
  const c = s.combat;
  if (!c || !c.monsters.some((m) => m.isBoss) || bossLeftToRules(s, zoneDef(c.zoneId))) return;
  c.monsters = [];
  c.using = null;
}

/** Each gate's next timer: the zone's pace spread over every gate, so monsters arrive about as often as one wave timer sent them. */
function gateTimer(ctx: Ctx, zoneId: string): number {
  return zoneDef(zoneId).spawnEveryMs * EDGE_CELLS.length * (0.6 + 0.8 * ctx.rng.next());
}

/** Plan the actual pack outside the field, without counting a map pack or
 * triggering kills/loot/pack-start effects before it becomes targetable. */
function planPack(s:GameState,ctx:Ctx,gate:number):CombatRuntime['incomingPack'] {
  const c=s.combat!,zone=zoneDef(c.zoneId);
  if(!mapPackLeft(s))return undefined;
  const [lo,hi]=zone.packSize,n=rInt(ctx.rng,lo,hi),scale=n>1?PACK_LIFE_SCALE:1;
  const alive=aliveMonsters(c).length;
  const room=MOVEMENT[currentMovement(s)].maxField-alive;
  const others=freeEdge(bodies(c)).filter(i=>i!==gate).sort((a,b)=>cellDistance(a,gate)-cellDistance(b,gate));
  const cells=[gate,...others].slice(0,Math.min(n,room));
  if(!cells.length)return undefined;
  const gearCheck=!s.maps.run?CAMPAIGN_GEAR_CHECKS[zone.id]:undefined;
  const checkLeader=gearCheck&&(c.campaignPacks??0)%3===0?zone.monsters.find(m=>m.id===gearCheck.monsterId):undefined;
  const magic=ctx.rng.next()<MONSTER_RARITY.magicPackChance;
  const rare=!magic&&ctx.rng.next()<MONSTER_RARITY.rareChance?rInt(ctx.rng,0,cells.length-1):-1;
  const sharedMagicMod=magic?[pick(ctx.rng,MONSTER_MODS.filter(m=>(m.minLevel??1)<=zone.levelRange[1])).id]:[];
  const hulk=!magic&&rare<0&&zone.act>=HULKING.fromAct&&ctx.rng.next()<HULKING.chance?0:-1;
  const members=cells.map((cell,i)=>{
    const regular=pick(ctx.rng,zone.monsters);
    const leader=checkLeader&&i<(gearCheck?.major&&cells.length>=4?2:1)?checkLeader:undefined;
    const m=makeMonster(leader??regular,false,newUid(s),scale);
    if(gearCheck&&leader)applyCampaignGearCheck(m,gearCheck);
    else{
      if(magic)makeMonsterRarity(m,'magic',ctx.rng,sharedMagicMod);
      else if(i===rare)makeMonsterRarity(m,'rare',ctx.rng);
      if(i===hulk)makeHulking(m);
    }
    m.cell=cell;
    return m;
  });
  // A spatial lead-in, not a spawn countdown. Travel speed is relative to
  // the area's established encounter density, with the same movement caps.
  const distance=alive ? .80+ctx.rng.next()*.45 : .22+ctx.rng.next()*.12;
  return {members,gate,distance,totalDistance:distance,gearCheck:!!gearCheck,gearCheckName:checkLeader?gearCheck?.name:undefined};
}

/** A pack reserved before a pace change may exceed the new field cap. Let
 * that single already-generated group enter the empty field intact; do not
 * admit excess monsters alongside an existing fight or reroll its members. */
function incomingPackRoom(maxField:number,alive:number,reserved:number):number {
  return alive ? maxField-alive : Math.max(maxField,reserved);
}

/** Only now has a real group crossed the field boundary. Map mods and the
 * encounter counter use the actual entering pack number (including retreats). */
function enterPack(s:GameState,ctx:Ctx,incoming:NonNullable<CombatRuntime['incomingPack']>):boolean{
  const c=s.combat!,zone=zoneDef(c.zoneId),members=incoming.members;
  if(!mapPackLeft(s))return false;
  const available=freeEdge(bodies(c));
  const room=incomingPackRoom(MOVEMENT[currentMovement(s)].maxField,aliveMonsters(c).length,members.length);
  if(room<members.length||available.length<members.length)return false;
  const cells=available.sort((a,b)=>cellDistance(a,incoming.gate)-cellDistance(b,incoming.gate)).slice(0,members.length);
  for(const x of c.minions??[])x.risen=undefined;
  if(c.bossFarm||bossIsNext(s,zone.id))ctx.emit({t:'bossWaiting',name:zone.boss.name});
  if(incoming.gearCheck)c.campaignPacks=(c.campaignPacks??0)+1;
  const packNum=onMapPack(s),mapMods=s.maps.run?runModifiers(s):null;
  const isElitePack=!!(s.maps.run?.elitePacks&&packNum>0&&s.maps.run.elitePacks.includes(packNum));
  const isPermEnraged=mapMods?.tierMod==='enrage'||mapMods?.tierMod==='pinnacle';
  const isRevenantPack=!!mapMods?.doomedMods.has('revenant_packs')&&packNum>0&&packNum%3===0;
  const isHulkingSurge=!!mapMods?.doomedMods.has('hulking_surge')&&packNum>0&&packNum%4===0;
  members.forEach((m,i)=>{
    if(isHulkingSurge&&i===0&&!m.hulking)makeHulking(m);
    if(mapMods){
      if(mapMods.monsterLifeMult!==1||mapMods.monsterDmgMult!==1)scaleMonsterPools(m,mapMods.monsterLifeMult,mapMods.monsterDmgMult);
      if(mapMods.monsterXpDropMult!==1){m.xpMult=(m.xpMult??1)*mapMods.monsterXpDropMult;m.lootMult=(m.lootMult??1)*mapMods.monsterXpDropMult;}
    }
    if(isElitePack){m.elite=true;scaleMonsterPools(m,TIER_MOD_RULES.eliteLife,TIER_MOD_RULES.eliteDamage);m.xpMult=(m.xpMult??1)*TIER_MOD_RULES.eliteXp;m.lootMult=(m.lootMult??1)*TIER_MOD_RULES.eliteLoot;}
    if(isPermEnraged){m.enraged=true;m.permEnrage=true;}
    if(isRevenantPack)m.revenant=true;
    // Reassign uniquely if a scripted add occupied a reserved gate.
    m.cell=cells[i];
    c.monsters.push(m);
  });
  const name=members.length>1?(incoming.gearCheckName?incoming.gearCheckName+' pack':members.length+' monsters'):members[0].name;
  ctx.emit({t:'spawn',name,boss:false});
  triggerInstilled(s,ctx,'packStart');
  return true;
}

/** The boss walks in through the top gate with its adds at its side. */
function spawnBoss(s: GameState, ctx: Ctx): void {
  const c = s.combat!;
  const zone = zoneDef(c.zoneId);
  const boss = makeMonster(zone.boss, true, newUid(s));
  const mapMods = s.maps.run ? runModifiers(s) : null;
  if (mapMods) {
    if (mapMods.monsterLifeMult !== 1 || mapMods.monsterDmgMult !== 1) {
      scaleMonsterPools(boss, mapMods.monsterLifeMult, mapMods.monsterDmgMult);
    }
    if (mapMods.monsterXpDropMult !== 1) {
      boss.xpMult = (boss.xpMult ?? 1) * mapMods.monsterXpDropMult;
      boss.lootMult = (boss.lootMult ?? 1) * mapMods.monsterXpDropMult;
    }
    if (mapMods.tierMod === 'enrage' || mapMods.tierMod === 'pinnacle') {
      boss.enraged = true;
      boss.permEnrage = true;
    }
    if (mapMods.bossEchoes) {
      boss.echoes = [...(boss.echoes ?? []), mapMods.bossEchoes];
      boss.mechanics = [...new Set([...boss.mechanics, ...mapMods.bossEchoes])];
      if (boss.mechanics.includes('martyrs')) boss.chained = true;
    }
  }
  c.challenged = false;
  boss.cell = BOSS_ENTRY;
  c.monsters.push(boss);
  const near = freeNear(bodies(c), BOSS_ENTRY, ctx.rng);
  let nearIdx = 0;
  if (boss.mechanics.includes('regents') && nearIdx < near.length) {
    const luna = makeMonster(
      {
        ...zone.boss,
        id: 'boss_regent_luna',
        name: 'Regent Luna',
        dmgType: 'cold',
        novaType: 'fire',
        slam: { name: 'Frost Decree', kind: 'attack', ms: 2000 },
        nova: { name: 'Solar Eclipse', kind: 'spell', ms: 2200 },
      },
      true,
      newUid(s),
    );
    luna.regentPartner = boss.uid;
    boss.regentPartner = luna.uid;
    luna.cell = near[nearIdx++];
    c.monsters.push(luna);
  }
  if ((mapMods?.tierMod === 'twin' || mapMods?.tierMod === 'pinnacle') && nearIdx < near.length) {
    const lt = makeMonster(zone.boss, false, newUid(s), TIER_MOD_RULES.twinStatScale);
    lt.name = `${zone.boss.name}'s Lieutenant`;
    lt.rarity = 'unique';
    lt.isTwin = true;
    lt.twinOf = boss.uid;
    boss.twinOf = lt.uid;
    lt.maxLife = boss.maxLife;
    lt.life = boss.life;
    if (mapMods.monsterDmgMult !== 1) lt.damage = Math.round(lt.damage * mapMods.monsterDmgMult);
    if (boss.permEnrage) {
      lt.enraged = true;
      lt.permEnrage = true;
    }
    lt.cell = near[nearIdx++];
    c.monsters.push(lt);
  }
  const addCount = BOSS_ADDS + (mapMods?.doomedMods.has('preassembled_adds') ? 3 : 0);
  for (let i = 0; i < addCount && nearIdx < near.length; i++, nearIdx++) {
    const m = makeMonster(pick(ctx.rng, zone.monsters), false, newUid(s), PACK_LIFE_SCALE);
    if (mapMods && (mapMods.monsterLifeMult !== 1 || mapMods.monsterDmgMult !== 1)) {
      scaleMonsterPools(m, mapMods.monsterLifeMult, mapMods.monsterDmgMult);
    }
    if (boss.permEnrage) {
      m.enraged = true;
      m.permEnrage = true;
    }
    m.cell = near[nearIdx];
    c.monsters.push(m);
  }
  ctx.emit({ t: 'spawn', name: boss.name, boss: true });
  triggerInstilled(s, ctx, 'bossCast');
}

/** Real roaming packs walk in from outside the field, including while the
 * hero is fighting. Distance, not a visible spawn clock, controls entry. */
function advanceSpawns(s:GameState,ctx:Ctx,dt:number):void{
  const c=s.combat!,zone=zoneDef(c.zoneId);
  if(c.fleeing)return;
  if(c.monsters.some(m=>m.isBoss&&!m.dead)){c.incomingPack=undefined;return;}
  const alive=aliveMonsters(c).length;
  if(c.bossFarm&&(!ctx.offline||bossLeftToRules(s,zone))){
    c.incomingPack=undefined;
    c.bossRespawnMs=Math.max(0,(c.bossRespawnMs??0)-dt);
    if(!c.bossRespawnMs&&!alive)spawnBoss(s,ctx);
    return;
  }
  const boss=bossCanSpawn(s,ctx,zone.id),pace=MOVEMENT[currentMovement(s)];
  if(boss){
    c.incomingPack=undefined;
    if(alive)return;
    if(c.spawnMs<=0)c.spawnMs=BOSS_ENTRY_DELAY_MS;
    c.spawnMs=Math.max(0,c.spawnMs-dt*pace.spawnRate);
    if(!c.spawnMs)spawnBoss(s,ctx);
    return;
  }
  if(s.maps.run&&!mapPackLeft(s)){c.incomingPack=undefined;if(!alive)ctx.emit({t:'bossWaiting',name:zone.boss.name});return;}
  // Preserve explicit disabled-spawn legacy fixtures and harmless old save
  // fields. Normal gameplay never sets a countdown for ordinary packs.
  if(c.spawnMs>=60000)return;
  c.spawnMs=0;c.spawnCell=undefined;
  if(!c.incomingPack&&alive<pace.maxField){
    const free=freeEdge(bodies(c));
    if(free.length)c.incomingPack=planPack(s,ctx,pick(ctx.rng,free));
  }
  const incoming=c.incomingPack;
  if(!incoming)return;
  const room=incomingPackRoom(pace.maxField,alive,incoming.members.length);
  if(room<incoming.members.length){
    incoming.stage??=encounterTravelStage(incoming,pace.spawnRate,alive>0,zone.spawnEveryMs).stage;
    return;
  }
  incoming.distance=Math.max(0,incoming.distance-dt*incomingApproachRate(pace.spawnRate,alive>0,incoming.totalDistance??incoming.distance)/Math.max(800,zone.spawnEveryMs));
  incoming.stage=encounterTravelStage(incoming,pace.spawnRate,alive>0,zone.spawnEveryMs).stage;
  if(incoming.distance===0&&enterPack(s,ctx,incoming))c.incomingPack=undefined;
}

/** Ordinary groups are shown approaching in world space, never as a timer.
 * Only the existing scripted boss entry/farm countdown is returned. */
export function nextArrival(s:GameState):{cell:number;ms:number}|null{
  const c=s.combat;
  if(!c||c.fleeing||c.monsters.some(m=>m.isBoss&&!m.dead))return null;
  const alive=aliveMonsters(c).length;
  if(alive)return null;
  if(c.bossFarm)return {cell:BOSS_ENTRY,ms:c.bossRespawnMs??0};
  if(!bossCalled(s,c.zoneId))return null;
  const pace=MOVEMENT[currentMovement(s)];
  return {cell:BOSS_ENTRY,ms:(c.spawnMs>0?c.spawnMs:BOSS_ENTRY_DELAY_MS)/pace.spawnRate};
}

/** Fleeing outpaces the field: every so often the monster furthest behind loses track of you. Bosses keep up. */
function shakeOff(s: GameState, ctx: Ctx, dt: number): void {
  const c = s.combat!;
  if (!c.fleeing) {
    c.shakeMs = FLEE_SHAKE_MS;
    return;
  }
  c.shakeMs -= dt;
  if (c.shakeMs > 0) return;
  c.shakeMs = FLEE_SHAKE_MS;
  const far = aliveMonsters(c).filter((m) => !m.isBoss && !m.martyr && !m.weakPoint && !m.choir).at(-1);
  if (!far) return;
  c.monsters = c.monsters.filter((m) => m !== far);
  ctx.emit({ t: 'info', text: `Left ${far.name} behind` });
  if (!c.monsters.length) onMapFieldLost(s);
}

/** Auto next zone (a War Table upgrade): once this area's boss is down and the way on is open, move on. Fleeing still wins. */
export function autoNextZoneStep(s: GameState, ctx: Ctx): void {
  const c = s.combat;
  if (!c || !s.settings.autoNextZone || !autoNextZoneUnlocked(s)) return;
  if (s.maps.run || c.fleeing || c.bossFarm || c.challenged || c.monsters.some((m) => m.isBoss)) return;
  const zone = zoneDef(c.zoneId);
  if (isKeyedBossZone(zone.id) || !s.bossesDefeated.includes(zone.id)) return;
  const open = nextZones(zone.id).filter((z) => s.unlockedZones.includes(z.id));
  const next = open.find((z) => !s.bossesDefeated.includes(z.id));
  if (!next) return;
  enterZone(s, ctx, next.id);
}

/** Auto-flee: on low life, back off until healed, then go back to the chosen pace. */
function autoFlee(s: GameState, ctx: Ctx, d: Derived): void {
  const c = s.combat!;
  const enabled = s.settings.autoFlee && autoFleeUnlocked(s);
  if (!enabled) c.fleeing = false;
  else if (!c.fleeing && s.life < d.maxLife * AUTO_FLEE_AT && c.monsters.length) {
    c.fleeing = true;
    ctx.emit({ t: 'info', text: 'Badly hurt: fleeing until you recover' });
  } else if (c.fleeing && s.life >= d.maxLife * AUTO_FLEE_RESUME) {
    c.fleeing = false;
    ctx.emit({ t: 'info', text: `Recovered: ${MOVEMENT[currentMovement(s)].name.toLowerCase()} resumed` });
  }
}

/** Damage a monster hit does to the player after mitigation. */
export function mitigate(d: Derived, raw: number, type: DamageType): number {
  if (type === 'phys') {
    const brittle = d.raw.doomedBrittleBones > 0 ? 1.35 : 1;
    return Math.max(1, Math.round(raw * (1 - armourReduction(d.armour, raw)) * brittle));
  }
  const res = d.res[type];
  return Math.max(1, Math.round(raw * (1 - res / 100)));
}

// ---------- flasks ----------

export function flaskActive(s: GameState, flaskId: string): boolean {
  return !!s.combat?.buffs.some((b) => b.source === 'flask' && b.id === flaskId);
}

/** Multiplier on what a flask recovers or grants: its own mods, flask effect and life/mana flask recovery. */
function flaskPotency(d: Derived, f: FlaskInstance): number {
  const st = flaskStats(f);
  const kind = st.def.kind;
  const recovery = 1 + (kind === 'life' ? d.raw.lifeFlaskRecovery : kind === 'mana' ? d.raw.manaFlaskRecovery : 0) / 100;
  return (1 + d.flaskEffect / 100) * st.effectMult * recovery;
}

/** Life or mana one drink recovers for this character, or 0 for a utility flask. */
export function flaskRecoveryAmount(d: Derived, f: FlaskInstance): number {
  if (d.raw.doomedWitheredVeins > 0) return 0;
  const st = flaskStats(f);
  if (st.def.kind === 'life' && d.raw.bloodGodsFrenzy > 0) return 0;
  const heal = st.def.heal;
  return heal ? Math.round(heal * flaskPotency(d, f)) : 0;
}

export function useFlask(s: GameState, ctx: Ctx, slot: number, auto = false): string | null {
  const f = s.flaskSlots[slot];
  if (!f) return 'Empty slot';
  if (f.flaskId === FISHING_FLASK && !hasFishingPrize(s, 4)) return 'This flask belongs to Saltmere’s champions.';
  if (!s.combat) return 'Only usable in combat';
  const st = flaskStats(f);
  if (f.charges < st.chargesPerUse) return 'Not enough charges';
  const d = deriveStats(s);
  if (d.raw.doomedWitheredVeins > 0) return 'Flasks are disabled by Withered Veins';
  const kind = st.def.kind;
  if (kind === 'life' && d.raw.bloodGodsFrenzy > 0) return 'Life flasks are disabled';
  // Crucible's Cord: an Alchemist's drink is sometimes free
  if (!(d.raw.alchemistVolatile > 0 && ascendancyOf(s) === 'alchemist' && chance(ctx.rng, 0.5))) f.charges -= st.chargesPerUse;
  const effect = flaskPotency(d, f);
  const duration = st.durationMs * (kind === 'utility' ? 1 + d.raw.utilityFlaskDuration / 100 : 1);
  const c = s.combat;
  const infStats = flaskInfusionBuffStats(s, f);
  c.buffs = c.buffs.filter((b) => !(b.source === 'flask' && b.id === f.flaskId));
  c.buffs.push({
    id: f.flaskId,
    source: 'flask',
    remainingMs: duration,
    durationMs: duration,
    mult: st.effectMult,
    ...(Object.keys(infStats).length ? { stats: infStats } : {}),
  });
  if (flaskHasInfusion(f, 'cleansing') && c.playerDots) {
    c.playerDots = c.playerDots.filter((dot) => dot.kind !== 'bleed' && dot.kind !== 'poison');
  }
  const echoInf = flaskHasInfusion(f, 'echo');
  if (echoInf) {
    const nextFlask = s.flaskSlots[(slot + 1) % s.flaskSlots.length];
    if (nextFlask && nextFlask.uid !== f.uid) {
      const share = 0.3 * echoInf.strength;
      const nextStats = flaskInfusionBuffStats(s, nextFlask, share, false);
      const next = flaskStats(nextFlask);
      // its own effect too. All-or-nothing unique effects (worth exactly 1) have no 30% to give
      if (nextFlask.flaskId !== FISHING_FLASK || hasFishingPrize(s, 4)) {
        for (const [k, v] of Object.entries(next.def.buff ?? {}) as [StatKey, number][]) {
          if (v !== 1) nextStats[k] = (nextStats[k] ?? 0) + v * share * next.effectMult * (1 + d.flaskEffect / 100);
        }
      }
      if (next.def.heal && !(next.def.kind === 'life' && d.raw.bloodGodsFrenzy > 0)) {
        c.heals.push({ resource: next.def.kind === 'mana' ? 'mana' : 'life', perMs: (next.def.heal * flaskPotency(d, nextFlask) * share) / next.durationMs, remainingMs: next.durationMs, isFlask: true, flaskId: nextFlask.flaskId });
      }
      if (Object.keys(nextStats).length) {
        c.buffs = c.buffs.filter((b) => b.id !== `echo_${nextFlask.flaskId}`);
        c.buffs.push({ id: `echo_${nextFlask.flaskId}`, source: 'echo', remainingMs: duration, durationMs: duration, stats: nextStats });
      }
    }
  }
  if (st.def.heal && d.raw.doomedWitheredVeins <= 0) {
    const resource = kind === 'mana' ? 'mana' : 'life';
    const instantInf = flaskHasInfusion(f, 'instant');
    const overflowInf = flaskHasInfusion(f, 'overflow');
    if (f.flaskId === 'u_flask_still_heart') {
      c.heals = c.heals.filter((h) => !(h.isFlask && h.flaskId === f.flaskId));
    }
    if (resource === 'life' && d.raw.borrowedTomorrow > 0) {
      ctx.emit({ t: 'info', text: 'Borrowed Tomorrow blocks Life recovery from flasks.', tone: 'warn' });
    }
    if (instantInf) {
      const amount = st.def.heal * effect * 0.7;
      if (resource === 'life' && d.raw.borrowedTomorrow <= 0) {
        const before = s.life;
        s.life = Math.min(d.maxLife, s.life + amount);
        const excess = Math.max(0, amount - (s.life - before));
        if (overflowInf && excess > 0) s.es = Math.min(d.maxEs, s.es + excess * 0.2 * overflowInf.strength);
      } else if (resource === 'mana') {
        s.mana = Math.min(d.maxMana, s.mana + amount);
      }
    } else {
      c.heals.push({
        resource,
        perMs: (st.def.heal * effect) / duration,
        remainingMs: duration,
        isFlask: true,
        flaskId: f.flaskId,
        karuiEndFull: !!st.def.buff?.karuiBlood || undefined,
      });
    }
  }
  if (kind === 'utility' && d.raw.flaskReel > 0) {
    const rings = d.raw.ringMove ? ringSpots(c.monsters) : undefined;
    for (const m of aliveMonsters(c)) {
      if (!m.isBoss && !m.martyr && !m.weakPoint) {
        while (cellRing(m.cell) > 1 && pullCloser(c.monsters, m, army(c)));
      }
      if (!d.raw.wintersPyre) m.chillMs = Math.max(m.chillMs, 2000);
    }
    if (rings) ringMoved(s, ctx, d, rings);
  }
  if (kind === 'utility' && st.def.buff?.lionsRoarMoreMelee) {
    const rings = d.raw.ringMove ? ringSpots(c.monsters) : undefined;
    knockBack(c.monsters, army(c));
    if (rings) ringMoved(s, ctx, d, rings);
  }
  s.lifetime.flasksDrunk += 1;
  c.frostbite = 0;
  c.frozenMs = 0;
  ctx.emit({ t: 'flask', slot, flaskId: f.flaskId, auto });
  if (aliveMonsters(c).length) fireTriggered(s, ctx, d, 'draught');
  if (ascendancyOf(s) === 'alchemist') {
    recordManaSpent(s, st.chargesPerUse * CHARGE_MANA);
    alchemistDrink(s, ctx, d, st.effectMult);
  }
  return null;
}

/** Alchemist: every drink bursts on your target, for fire damage that grows with level and Flask Effect. */
function alchemistDrink(s: GameState, ctx: Ctx, d: Derived, effectMult: number): void {
  const c = s.combat!;
  if (hasAscNode(s, 'alchemist_tonic')) s.mana = Math.min(d.maxMana, s.mana + d.maxMana * TONIC_MANA);
  // Tonic: the brew takes after your strongest element
  const type = hasAscNode(s, 'alchemist_tonic') ? (['fire', 'cold', 'light'] as const).reduce((a, t) => (d.typeMult[t] > d.typeMult[a] ? t : a)) : 'fire';
  if (d.raw.wintersPyre && type !== 'cold') return;
  const target = focusTarget(s);
  if (!target) return;
  const burst = FLASK_BURST_PER_LEVEL * d.combatLevel * (1 + d.flaskEffect / 100) * effectMult * d.typeMult[type] * (1 + manaPowerMore(s, d, manaFraction(s, d)) / 100) * (1 + d.raw.alchemistVolatile / 100);
  const near = hasAscNode(s, 'alchemist_volatile_mix') ? new Set(neighbors(target.cell)) : new Set<number>();
  for (const m of aliveMonsters(c)) {
    if (m !== target && !near.has(m.cell)) continue;
    const amount = secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(m, burst, type, treePen(d, type)))));
    damageMonster(s, m, amount);
    ctx.emit({ t: 'hit', target: 'monster', amount, dmgType: type, monsterUid: m.uid });
  }
}

/** a Low Mana flask drinks itself below this share of maximum Mana */
const INSTILL_LOW_MANA = 0.3;
/** a hit is savage when it takes at least this share of maximum Life */
const SAVAGE_HIT = 0.2;

/** Hit-enchanted flasks answer the hit that just landed on you. */
function triggerOnHit(s: GameState, ctx: Ctx, d: Derived, taken: number, type: DamageType): void {
  if (taken >= d.maxLife * SAVAGE_HIT) {
    triggerInstilled(s, ctx, 'savageHit');
    if (d.raw.clingingHull > 0 && s.combat) {
      s.combat.buffs = s.combat.buffs.filter((b) => b.id !== 'clinging_hull');
      s.combat.buffs.push({
        id: 'clinging_hull',
        source: 'skill',
        remainingMs: 4000,
        durationMs: 4000,
        stats: { armourMore: 50, coldRes: 20, moveSpeedPct: -15 },
      });
    }
  }
  if (type === 'fire' || type === 'cold' || type === 'light') triggerInstilled(s, ctx, 'elemHit');
  if (type === 'chaos') triggerInstilled(s, ctx, 'chaosHit');
}

function triggerInstilled(s: GameState, ctx: Ctx, cond: InstillCondition): void {
  s.flaskSlots.forEach((f, i) => {
    if (!f || f.instill !== cond) return;
    if (flaskActive(s, f.flaskId)) return;
    useFlask(s, ctx, i, true);
  });
}

/** Share of each flask's capacity restored by one kill. */
export const KILL_FLASK_REFILL: Record<MonsterInstance['rarity'], number> = {
  normal: 0.1,
  magic: 0.2,
  rare: 0.35,
  unique: 0.5,
};

export function gainCharges(s: GameState, amount: number, d: Derived): void {
  for (const f of s.flaskSlots) {
    if (!f) continue;
    const st = flaskStats(f);
    f.charges = Math.min(flaskCapacity(s, f), f.charges + amount * (1 + d.flaskCharges / 100) * st.gainMult);
  }
}

export function gainKillCharges(s: GameState, rarity: MonsterInstance['rarity'], d: Derived): void {
  for (const f of s.flaskSlots) {
    if (!f) continue;
    const st = flaskStats(f);
    const capacity = flaskCapacity(s, f);
    f.charges = Math.min(capacity, f.charges + capacity * KILL_FLASK_REFILL[rarity] * (1 + d.flaskCharges / 100) * st.gainMult);
  }
}

// ---------- targeting ----------

const DEFAULT_TARGETING: Targeting = { priority: 'none', order: 'closest' };

function inPriority(p: TargetPriority, m: MonsterInstance): boolean {
  if (p === 'boss') return m.isBoss;
  if (p === 'ranged') return m.attackKind === 'spell';
  if (p === 'ailing') return hasAilment(m);
  return false;
}

/** Whether a rule's aim picks this monster out. */
function inAim(aim: SkillAim | undefined, m: MonsterInstance): boolean {
  if (aim === 'martyrs') return !!m.martyr;
  if (aim === 'weakPoint') return !!m.weakPoint;
  if (aim === 'choir') return !!m.choir;
  return false;
}

const CHOIR_RANK: Record<NonNullable<MonsterInstance['choir']>, number> = { mending: 0, wall: 1, haste: 2 };

/**
 * Every living monster in the order skills want them: a clicked monster first, then what the skill aims at, then the
 * priority group, then the order; nearest breaks ties. Martyrs and weak points are nobody's target unless clicked or
 * aimed at (areas and chains aim at them by themselves), and a chained or guarded boss comes last, so the adds or
 * unguarded partner get cleared first.
 */
export function targetOrder(s: GameState, aim?: SkillAim): MonsterInstance[] {
  const c = s.combat;
  if (!c) return [];
  const t = s.settings.targeting ?? DEFAULT_TARGETING;
  const group = (m: MonsterInstance) =>
    m.uid === c.lockedUid ? 0 : m.chained || (m.guardedMs ?? 0) > 0 ? 4 : inAim(aim, m) ? 1 : inPriority(t.priority, m) ? 2 : 3;
  const subGroup = (m: MonsterInstance) => (aim === 'choir' && m.choir ? CHOIR_RANK[m.choir] : 0);
  const key = (m: MonsterInstance) =>
    t.order === 'farthest' ? -cellRing(m.cell) : t.order === 'lowest' ? m.life : t.order === 'highest' ? -m.life : cellRing(m.cell);
  return aliveMonsters(c)
    .filter((m) => (!m.martyr && !m.weakPoint) || m.uid === c.lockedUid || inAim(aim, m))
    .sort((a, b) => group(a) - group(b) || subGroup(a) - subGroup(b) || key(a) - key(b) || cellRing(a.cell) - cellRing(b.cell) || a.uid - b.uid);
}

/** The monster the fight is about: the one your last skill went for, else the first in targeting order. */
export function focusTarget(s: GameState): MonsterInstance | undefined {
  const c = s.combat;
  if (!c) return undefined;
  return c.monsters.find((m) => m.uid === c.lockedUid && m.life > 0 && !m.dead)
    ?? c.monsters.find((m) => m.uid === c.targetUid && m.life > 0 && !m.dead)
    ?? targetOrder(s)[0];
}

/** Click a monster to focus it until it dies; click it again to let the targeting setting choose. */
export function lockTarget(s: GameState, uid: number): void {
  if (!s.combat) return;
  s.combat.lockedUid = s.combat.lockedUid === uid ? undefined : uid;
  s.combat.targetUid = undefined;
}

/** How many rings out a skill reaches: its own range, else melee attacks 1 (bows and a wand's basic attack shoot) and the rest the whole field. */
export function skillRange(d: Derived, def: ActiveGemDef): number {
  if (def.range) return def.range;
  if (def.tags.includes('melee')) return 1;
  if (!def.tags.includes('attack') || def.tags.includes('projectile') || (d.ranged && !def.tags.includes('melee'))) return RINGS;
  if (def.id === DEFAULT_ATTACK.id && d.weaponFamily === 'wand') return RINGS;
  return 1;
}

/** Why a skill gem cannot be used right now (level/attr/weapon mismatch, or melee attack with a bow). */
export function skillBlockedReason(d: Derived, gem: SkillGemInstance): string | null {
  const reason = gemUseReason(d.combatLevel, d.attributes, gem, d.weaponFamily);
  if (reason) return reason;
  const def = activeGemDef(gem.gemId);
  if (d.weaponFamily === 'bow' && def.tags.includes('melee')) {
    return 'Melee skills cannot be used with a bow';
  }
  return null;
}

/** A hit with an area or a chain: it goes for martyrs by itself, with no click or rule. */
function spreads(d: Derived, nums: SkillNumbers): boolean {
  const e = nums.def.effect;
  return needsTarget(nums.def) && (skillArea(nums) !== 'target' || (e.targets === 'chain' ? gemChains(nums.def, nums.level) + d.raw.extraChains : 0) + nums.mods.chains > 0);
}

/**
 * Who a skill goes for: the first monster in targeting order that's in range or that you can close in on (a clear
 * way in). Area skills aim at whoever in range puts the most monsters under the hit, within the same priority.
 * Null when nothing can be reached.
 */
export function skillTarget(s: GameState, d: Derived, nums: SkillNumbers, ruleAim?: SkillAim): { mon: MonsterInstance; closeIn: boolean } | null {
  const c = s.combat!;
  const range = skillRange(d, nums.def);
  // every skill goes for martyrs by itself, so a chained boss never needs a click or a rule
  const autoAim: SkillAim | undefined = c.monsters.some((m) => m.martyr && m.life > 0)
    ? 'martyrs'
    : spreads(d, nums)
      ? c.monsters.some((m) => m.weakPoint && m.life > 0)
        ? 'weakPoint'
        : c.monsters.some((m) => m.choir && m.life > 0)
          ? 'choir'
          : 'martyrs'
      : undefined;
  const aim = ruleAim ?? autoAim;
  const order = targetOrder(s, aim);
  // the chains hold a martyr or weak point in reach of any skill: adds and a summoning boss could otherwise wall melee off from it
  const fits = (m: MonsterInstance) => cellRing(m.cell) <= range || !!m.martyr || !!m.weakPoint || !!m.choir;
  const first = order.find((m) => fits(m) || (range < RINGS && reachable(c.monsters, m, range)));
  if (!first) return null;
  if (!fits(first)) return { mon: first, closeIn: true };
  const shape = skillArea(nums);
  if (first.uid === c.lockedUid || inAim(aim, first) || (shape !== 'splash' && shape !== 'arc')) return { mon: first, closeIn: false };
  const t = s.settings.targeting ?? DEFAULT_TARGETING;
  const same = order.filter((m) => fits(m) && inPriority(t.priority, m) === inPriority(t.priority, first));
  const under = (m: MonsterInstance) => {
    const cells = new Set(facetedAreaCells(nums, shape, m.cell, nums.def.effect.radius));
    return order.filter((o) => cells.has(o.cell)).length;
  };
  let best = first;
  let most = under(first);
  for (const m of same) {
    const n = under(m);
    if (n > most) [best, most] = [m, n];
  }
  return { mon: best, closeIn: false };
}

// ---------- tactics ----------

export interface RuleContext {
  lifePct: number;
  manaPct: number;
  enemies: number;
  dangerousPack: boolean;
  targetLifePct: number;
  /** a slam or nova winding up */
  casting: boolean;
  /** a channel under way, which a rule can tell from a wind-up */
  channeling: boolean;
  boss: boolean;
  meterFull: boolean;
  exertionFull: boolean;
  targetStatus: Set<TargetStatus>;
  /** the ground under the player */
  ground: Set<GroundKind>;
  /** Frostbite stacks on the player */
  frostbite: number;
}

/** Every status a monster has right now, as skill rules see it. */
export function monsterStatuses(m: MonsterInstance | undefined): Set<TargetStatus> {
  const out = new Set<TargetStatus>();
  if (!m) return out;
  if (m.dots.some((x) => x.kind === 'bleed')) out.add('bleeding');
  if (m.dots.some((x) => x.kind === 'poison')) out.add('poisoned');
  if (m.dots.some((x) => x.kind === 'ignite' || x.kind === 'burn')) out.add('ignited');
  if (m.stunMs > 0) out.add('stunned');
  if (m.frozenMs > 0) out.add('frozen');
  if (m.chillMs > 0) out.add('chilled');
  if ((m.shockMs ?? 0) > 0) out.add('shocked');
  if (m.vulnMs > 0) out.add('armourBroken');
  if (m.curse) out.add('cursed');
  return out;
}

export function ruleContext(s: GameState, d: Derived): RuleContext {
  const alive = s.combat ? aliveMonsters(s.combat).filter((m) => !m.martyr && !m.weakPoint) : [];
  const target = focusTarget(s);
  return {
    lifePct: (s.life / d.maxLife) * 100,
    manaPct: d.maxMana ? (s.mana / d.maxMana) * 100 : 0,
    enemies: alive.length,
    dangerousPack: alive.some((m) => !!m.gearCheckWarning),
    targetLifePct: target ? (target.life / target.maxLife) * 100 : 0,
    casting: alive.some((m) => m.casting >= 0 && !channeling(m)),
    channeling: alive.some(channeling),
    boss: alive.some((m) => m.isBoss),
    meterFull: meterFull(s, d),
    exertionFull: exertionFull(s),
    targetStatus: monsterStatuses(target),
    ground: groundUnderPlayer(s.combat?.ground ?? []),
    frostbite: s.combat?.frostbite ?? 0,
  };
}

/** Guards whose absorb shield ends with their buff. */
const SHIELD_SKILLS = ACTIVE_GEMS.filter((g) => g.effect.shieldPct).map((g) => g.id);

/** Whether a skill's own effect is currently up (buff, guard, or its ailment on the target). */
export function skillIsActive(c: CombatRuntime, gemId: string): boolean {
  // a stacking buff or Rend only counts once it's at its most, so "while not active" keeps building it up
  const max = activeGemDef(gemId).effect.buff?.maxStacks;
  if (c.buffs.some((b) => b.source === 'skill' && b.id === gemId && (!max || (b.stacks ?? 0) >= max))) return true;
  const rend = activeGemDef(gemId).effect.rend;
  if (rend) {
    const target = c.monsters.find((m) => m.uid === c.targetUid && m.life > 0) ?? aliveMonsters(c)[0];
    return !!target?.rend && target.rend.stacks >= rend.maxStacks;
  }
  // minions and storms count once the gem has all it can keep up, or the field has no room for more
  const called = army(c).filter((x) => x.gemId === gemId);
  if ((called.length && called.length >= called[0].max) || (army(c).length >= MINION_CAP && activeGemDef(gemId).effect.minion)) return true;
  const storms = (c.storms ?? []).filter((x) => x.gemId === gemId);
  if (storms.length && storms.length >= storms[0].max) return true;
  const own = activeGemDef(gemId).effect;
  if (own.blocks && c.blocks > 0) return true;
  if (own.evadeMs && c.evadeMs > 0) return true;
  if (SHIELD_SKILLS.includes(gemId) && c.shield > 0) return true;
  const target = c.monsters.find((m) => m.uid === c.targetUid && m.life > 0) ?? aliveMonsters(c)[0];
  return !!target?.dots.some((x) => x.gemId === gemId) || target?.curse?.gemId === gemId;
}

export function ruleAllows(rule: TacticRule, rc: RuleContext, active: boolean): boolean {
  const v = rule.value ?? 0;
  switch (rule.when) {
    case 'always':
      return true;
    case 'manual':
      return false;
    case 'enemyCasting':
      return rc.casting;
    case 'enemyChannels':
      return rc.channeling;
    case 'onGround':
      return !!rule.ground && rc.ground.has(rule.ground);
    case 'frostbite':
      return rc.frostbite > 0 && rc.frostbite >= v;
    case 'lifeBelow':
      return rc.lifePct < v;
    case 'lifeAbove':
      return rc.lifePct > v;
    case 'manaAbove':
      return rc.manaPct > v;
    case 'manaBelow':
      return rc.manaPct < v;
    case 'enemiesAtLeast':
      return rc.enemies >= v;
    case 'dangerousPack':
      return rc.dangerousPack;
    case 'targetLifeAbove':
      return rc.targetLifePct > v;
    case 'notActive':
      return !active;
    case 'bossOnly':
      return rc.boss;
    case 'meterFull':
      return rc.meterFull;
    case 'exertionFull':
      return rc.exertionFull;
    case 'targetHas':
      return !!rule.status && rc.targetStatus.has(rule.status);
    case 'targetLacks':
      return !rule.status || !rc.targetStatus.has(rule.status);
  }
}

/** Cast a skill-bar slot at the next opportunity, ignoring its rule. */
export function queueSkill(s: GameState, slot: number): string | null {
  if (!s.combat) return 'Not in combat';
  const gem = s.skillBar[slot];
  if (!gem) return 'Empty slot';
  if (s.combat.cooldowns[slot] > 0) return 'On cooldown';
  s.combat.queued = slot;
  return null;
}

/** What a skill costs right now, after anything your ascendancy waives. */
function skillCost(s: GameState, d: Derived, nums: SkillNumbers): number {
  if (d.raw.laviangaZeroMana > 0) return 0;
  if (nums.def.tags.includes('spell') && d.raw.blueprintRuin > 0 && ((s.combat?.spellCount ?? 0) + 1) % 4 === 0) return 0;
  if (d.raw.spellRepeatFree && spellIsFree(s, d, nums)) return 0;
  if (surgeWaiting(s, d, nums)) return 0;
  if (s.life < d.maxLife / 2 && hasAscNode(s, 'flagellant_ecstasy')) return 0;
  if (nums.manaMode === 'empower' && !d.raw.bloodPact && s.mana < nums.manaCost) return 0;
  return nums.manaCost;
}

/** Wellspring: a full Overflow goes to the next spell that deals damage, not to a ward or a summon. */
function surgeWaiting(s: GameState, d: Derived, nums: SkillNumbers): boolean {
  const e = nums.def.effect;
  return nums.def.tags.includes('spell') && !!e.base && !e.minion && (!e.storm || hasAscNode(s, 'wellspring_wake')) && surgeReady(s, d);
}

/**
 * Whether a skill's Life cost can be met: a rule keeps LIFE_RESERVE_PCT back, so nothing left running bleeds you
 * out, while your own press can go down to your last point of Life. Neither can ever kill you.
 */
export function canSpendLife(s: GameState, d: Derived, cost: number, manual: boolean): boolean {
  if (!cost || d.raw.overclock) return true;
  return s.life - cost >= (manual ? 1 : (d.maxLife * LIFE_RESERVE_PCT) / 100);
}

/** Blood Pact pays skill costs with life instead of mana. */
function canPay(s: GameState, d: Derived, nums: SkillNumbers, manual: boolean): boolean {
  if (!canSpendLife(s, d, nums.lifeCost, manual)) return false;
  if (d.raw.overclock) return true;
  const cost = skillCost(s, d, nums);
  return d.raw.bloodPact ? s.life - nums.lifeCost > cost : s.mana >= cost;
}

function ready(s: GameState, d: Derived, slot: number, nums: SkillNumbers, manual = false): boolean {
  return s.combat!.cooldowns[slot] <= 0 && canPay(s, d, nums, manual);
}

export interface SkillChoice {
  slot: number;
  nums: SkillNumbers;
  manual: boolean;
  /** who it goes for; none for a guard or buff, or when there's nothing to do */
  target?: MonsterInstance;
  /** the target is out of reach: run at it instead of using the skill */
  closeIn?: boolean;
  /** where the skill's rules send it */
  aim?: SkillAim;
}

/** Damage skills need someone in reach; guards, buffs and sustain skills (Consecrate's heal) go off regardless, but a drain has nothing to give without a hit. */
function needsTarget(def: ActiveGemDef): boolean {
  const drains = def.effect.leechLife || def.effect.leechMana;
  return !!(def.effect.weaponPct || def.effect.base || def.effect.markKind) && def.role !== 'guard' && def.role !== 'buff' && (def.role !== 'sustain' || !!drains) && def.role !== 'summon';
}

/**
 * Pick what to do next: a queued manual cast; else the first skill in cast order (see castOrder) whose rules all
 * pass and that you can pay for; else a free default attack.
 * A damage skill only counts with a target in range. When none has one, the first that could reach a monster
 * by closing in comes back with `closeIn`; with nothing reachable at all, slot -1 and no target means wait.
 */
export function chooseSkill(s: GameState, d: Derived): SkillChoice {
  const c = s.combat!;
  const later: { approach?: SkillChoice } = {};
  const consider = (slot: number, nums: SkillNumbers, manual: boolean): SkillChoice | null => {
    const gem = s.skillBar[slot];
    const aim = gem ? skillAim(s, gem) : undefined;
    const found = skillTarget(s, d, nums, aim);
    if (!needsTarget(nums.def)) return { slot, nums, manual, target: found && !found.closeIn ? found.mon : undefined, aim };
    if (!found) return null;
    const choice = { slot, nums, manual, target: found.mon, closeIn: found.closeIn, aim };
    if (!found.closeIn) return choice;
    later.approach ??= choice;
    return null;
  };
  if (c.queued !== null) {
    const slot = c.queued;
    const gem = s.skillBar[slot];
    const nums = skillNumbers(d, gem);
    c.queued = null;
    if (gem && ready(s, d, slot, nums, true) && !skillBlockedReason(d, gem)) {
      const got = consider(slot, nums, true);
      if (got) return got;
      // out of reach: keep it queued while you close in
      if (later.approach) c.queued = slot;
    }
  }
  const rc = ruleContext(s, d);
  for (const i of castOrder(s)) {
    const gem = s.skillBar[i]!;
    if (skillBlockedReason(d, gem)) continue;
    const nums = skillNumbers(d, gem);
    if (triggered(nums) || !ready(s, d, i, nums) || stackedUp(c, gem.gemId) || !rulesPass(s, gem.rules, (r) => ruleAllows(r, rc, skillIsActive(c, gem.gemId)))) continue;
    const got = consider(i, nums, false);
    if (got) return got;
  }
  const basic = skillNumbers(d, null);
  return consider(-1, basic, false) ?? later.approach ?? { slot: -1, nums: basic, manual: false };
}

/** A stacking skill whose stacks are full won't top them up again until they're within this long of running out. */
export const RESTACK_MS = 2000;

/**
 * A stacking skill (Quick Slash, Rending Cut) at its most, with time to spare: its rules don't get a say, it waits
 * its turn, so the big blow behind it goes instead. A press of your own still uses it.
 */
function stackedUp(c: CombatRuntime, gemId: string): boolean {
  const e = activeGemDef(gemId).effect;
  if (e.buff?.maxStacks) {
    const b = c.buffs.find((x) => x.source === 'skill' && x.id === gemId);
    return !!b && (b.stacks ?? 0) >= e.buff.maxStacks && b.remainingMs > RESTACK_MS;
  }
  if (e.rend) {
    const target = c.monsters.find((m) => m.uid === c.targetUid && m.life > 0) ?? aliveMonsters(c)[0];
    return !!target?.rend && target.rend.stacks >= e.rend.maxStacks && target.rend.remainingMs > RESTACK_MS;
  }
  return false;
}

/** Reprisal, Succession and Opportunism take a skill out of the turn order: it fires on what they say, whatever its rules are. */
function triggered(nums: SkillNumbers): boolean {
  return nums.mods.specials.has('reprisal') || nums.mods.specials.has('succession') || nums.mods.specials.has('opportunism');
}

/**
 * Fire a skill from inside something else, in no time and without disturbing what you're in the middle of. It needs
 * something in reach: nothing closes in. Returns whether it went off.
 */
function fireSkill(s: GameState, ctx: Ctx, d: Derived, slot: number, nums: SkillNumbers, paid: boolean): boolean {
  const c = s.combat!;
  const aim = skillAim(s, s.skillBar[slot]!);
  const found = skillTarget(s, d, nums, aim);
  if (needsTarget(nums.def) && (!found || found.closeIn)) return false;
  const { using, closingUid, targetUid } = c;
  performSkill(s, ctx, d, slot, nums, false, found && !found.closeIn ? found.mon : undefined, aim, paid);
  c.using = using;
  c.closingUid = closingUid;
  c.targetUid = targetUid;
  return true;
}

/** Chain Reaction: the skill whose hit just killed goes off once more, free and off its cooldown. What that use kills doesn't count. */
function fireChainReaction(s: GameState, ctx: Ctx, d: Derived): void {
  const c = s.combat!;
  const id = c.chainFire;
  c.chainFire = undefined;
  if (!id || c.chainFiring) return;
  const slot = s.skillBar.findIndex((g) => g?.gemId === id);
  const gem = s.skillBar[slot];
  if (!gem || skillBlockedReason(d, gem)) return;
  c.chainFiring = true;
  fireSkill(s, ctx, d, slot, skillNumbers(d, gem), true);
  c.chainFiring = undefined;
}

/** Reprisal, Succession and Opportunism: every skill waiting on this moment goes off, as far as it's ready and can be paid for. */
function fireTriggered(s: GameState, ctx: Ctx, d: Derived, special: 'reprisal' | 'succession' | 'opportunism' | 'choir' | 'draught'): void {
  const c = s.combat!;
  s.skillBar.forEach((gem, slot) => {
    if (!gem || skillBlockedReason(d, gem)) return;
    const nums = skillNumbers(d, gem);
    if (!nums.mods.specials.has(special)) return;
    if (special === 'choir' || special === 'draught') {
      // these come on top of the skill's own uses: free, off its cooldown, on a wait of their own
      if ((c.extraMs?.[special] ?? 0) > 0) return;
      if (fireSkill(s, ctx, d, slot, nums, true)) (c.extraMs ??= {})[special] = TRIGGER_COOLDOWN_MS;
      return;
    }
    if (!ready(s, d, slot, nums)) return;
    if (fireSkill(s, ctx, d, slot, nums, false)) c.cooldowns[slot] = Math.max(c.cooldowns[slot], special === 'opportunism' ? OPPORTUNISM_MS : TRIGGER_COOLDOWN_MS);
  });
}

/** Royal Decree: the other spells on the bar go off with it, free and at once, heavy ones included. */
function callSpells(s: GameState, ctx: Ctx, d: Derived, nums: SkillNumbers): void {
  const c = s.combat!;
  const absolute = nums.mods.specials.has('absolute');
  c.decreeMult = nums.def.effect.decree! / 100;
  s.skillBar.forEach((gem, slot) => {
    if (!gem || skillBlockedReason(d, gem)) return;
    const called = skillNumbers(d, gem);
    const { def } = called;
    if (def.effect.decree || !def.tags.includes('spell') || !def.tags.includes('hit') || (c.cooldowns[slot] > 0 && !absolute)) return;
    if (!fireSkill(s, ctx, d, slot, called, true)) return;
    c.cooldowns[slot] = Math.max(MIN_COOLDOWN_MS, called.cooldownMs);
    ctx.emit({ t: 'skill', slot, gemId: def.id, manual: false });
  });
  c.decreeMult = undefined;
}

/** Run at a monster out of reach: it ends up a ring closer. Movement speed makes it quicker. */
function closeIn(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance): void {
  const c = s.combat!;
  pullCloser(c.monsters, mon, army(c));
  c.using = null;
  c.closingUid = c.targetUid = mon.uid;
  const time = CLOSE_IN_MS / (1 + d.raw.moveSpeedPct / 100);
  c.actionTotal = time;
  c.actionMs = Math.max(c.actionMs + time, time * 0.5);
  ctx.emit({ t: 'closeIn', monsterUid: mon.uid });
}

/**
 * Heavy skills take their time before the hit, not after it. What they cost is paid now, and landBlow brings the
 * blow down when the time is up.
 */
function startWindup(s: GameState, ctx: Ctx, d: Derived, choice: SkillChoice): void {
  const c = s.combat!;
  const { slot, nums, manual, target } = choice;
  paySkill(s, ctx, d, slot, nums, manual);
  c.using = nums.def.id;
  c.closingUid = undefined;
  c.targetUid = target?.uid;
  c.windup = { gemUid: s.skillBar[slot]!.uid, targetUid: target?.uid, manual, manaFrac: c.manaFrac, goaded: nums.mods.specials.has('goaded') || undefined, braced: nums.mods.specials.has('unmoved') || undefined };
  const time = nums.actionMs * (c.windupCarry ?? 1);
  c.windupCarry = undefined;
  c.actionTotal = time;
  c.actionMs = Math.max(c.actionMs + time, time * 0.5);
}

/**
 * Bring a wound-up blow down on its target, or on the next in reach if that one's gone. With nothing in reach it's held,
 * closing in if there's a way, until there is. Returns false while it's held. It's only lost if the gem leaves the bar.
 */
function landBlow(s: GameState, ctx: Ctx, d: Derived): boolean {
  const c = s.combat!;
  const w = c.windup!;
  const slot = s.skillBar.findIndex((g) => g?.uid === w.gemUid);
  if (slot < 0) {
    c.windup = undefined;
    return true;
  }
  const gem = s.skillBar[slot]!;
  const nums = skillNumbers(d, gem);
  const aim = skillAim(s, gem);
  const held = c.monsters.find((m) => m.uid === w.targetUid && m.life > 0 && (cellRing(m.cell) <= skillRange(d, nums.def) || !!m.martyr || !!m.weakPoint || !!m.choir));
  const found = held ? { mon: held, closeIn: false } : skillTarget(s, d, nums, aim);
  if (!found) {
    c.actionTotal = IDLE_MS;
    c.actionMs = Math.max(c.actionMs + IDLE_MS, IDLE_MS * 0.5);
    return false;
  }
  if (found.closeIn) {
    closeIn(s, ctx, d, found.mon);
    return false;
  }
  c.windup = undefined;
  c.manaFrac = w.manaFrac;
  c.storedDamage = w.stored;
  performSkill(s, ctx, d, slot, nums, w.manual, found.mon, aim, true);
  c.storedDamage = undefined;
  if (found.mon.life <= 0) c.windupCarry = nums.mods.specials.has('longdraw') ? LONG_DRAW_CARRY : WINDUP_CARRY;
  reapDead(s, ctx, d);
  return true;
}

/**
 * A long wind-up mustn't leave you open: a guard whose rule calls for it, or that you press, goes up at once, and the
 * blow waits that much longer.
 */
function guardBreaksIn(s: GameState, ctx: Ctx, d: Derived): void {
  const c = s.combat!;
  let rc: RuleContext | undefined;
  for (const i of castOrder(s)) {
    const gem = s.skillBar[i]!;
    if (activeGemDef(gem.gemId).role !== 'guard' || skillBlockedReason(d, gem)) continue;
    const nums = skillNumbers(d, gem);
    const manual = c.queued === i;
    if (!ready(s, d, i, nums, manual)) continue;
    rc ??= ruleContext(s, d);
    if (!manual && !rulesPass(s, gem.rules, (r) => ruleAllows(r, rc!, skillIsActive(c, gem.gemId)))) continue;
    if (manual) c.queued = null;
    const using = c.using;
    performSkill(s, ctx, d, i, nums, manual);
    c.using = using;
    c.actionMs += nums.actionMs;
    c.actionTotal += nums.actionMs;
    return;
  }
}

// ---------- damage ----------

type ByType = Record<DamageType, number>;

function moreDamageFromBuffs(c: CombatRuntime): number {
  return c.buffs.reduce((a, b) => a + (b.moreDamage ?? 0), 0);
}

/** A Warcry's buff is running. */
function warcryActive(c: CombatRuntime): boolean {
  return c.buffs.some((b) => b.source === 'skill' && b.warcry);
}

/**
 * The passive tree's conditional "increased damage" (docs/PASSIVE_TREE.md): against bosses, Cursed, Marked,
 * Chilled or Shocked enemies, by weapon, area, Exertion, and while a Warcry, Totem or Storm is up.
 */
function situationalInc(s: GameState, d: Derived, def: ActiveGemDef, mon: MonsterInstance, isAttack: boolean): number {
  const r = d.raw;
  const c = s.combat!;
  let inc = 0;
  if (mon.isBoss || mon.rarity === 'rare') inc += r.bossDamagePct;
  if (mon.curse) inc += r.cursedDamagePct + CURSE_HIT_INC * (mon.curse.count ?? 1);
  if (mon.mark) inc += r.markedDamagePct;
  if (mon.chillMs > 0 || mon.frozenMs > 0) inc += r.chilledDamagePct;
  if ((mon.shockMs ?? 0) > 0) inc += r.shockedDamagePct;
  if (def.tags.includes('area')) inc += r.areaPct;
  if (def.tags.includes('storm')) inc += r.stormPct;
  if (isAttack && d.weaponFamily) inc += d.twoHanded ? r.twoHandPct : r.oneHandPct;
  if (d.holdingShield) inc += r.shieldDamagePct;
  if (c.exerting) inc += r.exertedPct;
  if (r.warcryActivePct && warcryActive(c)) inc += r.warcryActivePct;
  if (c.totems?.length) inc += r.totemActivePct;
  return inc;
}

/** Bleeding, poisoned, burning, ignited, chilled, frozen or shocked. */
function hasAilment(mon: MonsterInstance): boolean {
  return mon.dots.length > 0 || mon.chillMs > 0 || mon.frozenMs > 0 || (mon.shockMs ?? 0) > 0;
}

/** Roll one hit of a skill. Returns null for a missed attack; `sure` hits can't miss. */
function rollHit(
  s: GameState,
  ctx: Ctx,
  d: Derived,
  nums: SkillNumbers,
  mon: MonsterInstance,
  sure = false,
  surge = false,
): { byType: ByType; crit: boolean; mega: boolean; coup: boolean } | null {
  const c = s.combat!;
  const { def, mods, level } = nums;
  const r = d.raw;
  const isAttack = def.tags.includes('attack');
  const sureCrit = c.asc.sureCrit;
  c.asc.sureCrit = false;
  if (isAttack && !sure && !c.ambush && !r.steadyHand && !r.knifesEdge && !chance(ctx.rng, hitChance(d.accuracy, mon.level, mon.evasion))) return null;

  const byType: ByType = { phys: 0, fire: 0, cold: 0, light: 0, chaos: 0 };
  // taken before Battering Ram spends its shield, so that shield's share waits for the hit after
  const rampart = rampartAdded(c, d);
  if (isAttack) {
    const pct = weaponPctAt(def, level) / 100;
    for (const t of DAMAGE_TYPES) {
      const [lo, hi] = d.hit[t];
      if (hi > 0) byType[t] += rInt(ctx.rng, lo, hi) * pct;
    }
    byType.phys += slamPhys(d, def) * pct;
    // Ghost Dance: while Energy Shield is full, Evasion is damage
    if (r.ghostDance > 0 && d.maxEs > 0 && s.es >= d.maxEs) byType.phys += ((d.evasion * GHOST_DANCE_SHARE) / 100) * d.physMult * pct;
    // conversion: the moved damage scales with its new type's increases instead of physical ones
    const conv = def.effect.convert;
    if (conv) {
      const share = Math.min(100, conv.pct + (def.id === 'judgement_hammer' ? r.hammerConvert : 0)) / 100;
      const moved = byType.phys * share;
      byType.phys -= moved;
      byType[conv.type] += (moved / d.physMult) * d.typeMult[conv.type];
    }
    if (def.effect.shieldToDamage) {
      // Battering Ram spends the shield for all of it
      const ram = mods.specials.has('ram');
      byType.phys += ram ? c.shield : (c.shield * def.effect.shieldToDamage) / 100;
      if (ram) {
        rampartEnd(c, d);
        c.shield = 0;
      }
    }
    if (def.effect.storedToDamage) byType.phys += ((c.storedDamage ?? 0) * def.effect.storedToDamage) / 100;
  } else {
    const [lo, hi] = spellBaseAt(def, level);
    const type = def.effect.type ?? 'fire';
    const fromShield = (c.shield * (def.effect.shieldToDamage ?? 0)) / 100;
    byType[type] += (rInt(ctx.rng, lo, hi) + (nums.lifeCost * ((def.effect.lifeToDamage ?? 0) + r.lifeCostSpell)) / 100 + fromShield) * d.typeMult[type];
    // a spell that hits several times takes only its share of flat added damage on each hit (Frost Needle: a third)
    const share = def.effect.addedShare ?? 1;
    for (const t of ['fire', 'cold', 'light'] as const) {
      const [alo, ahi] = d.hitForSpells[t];
      if (ahi > 0) byType[t] += rInt(ctx.rng, alo, ahi) * SPELL_ADDED_EFFECTIVENESS * share;
      // "Adds X to Y Damage to Spells" counts in full
      const [slo, shi] = d.spellHit[t];
      if (shi > 0) byType[t] += rInt(ctx.rng, slo, shi) * share;
    }
    if (d.spellHit.chaos[1] > 0) byType.chaos += rInt(ctx.rng, d.spellHit.chaos[0], d.spellHit.chaos[1]) * share;
    byType.phys += slamPhys(d, def) * share;
  }
  const taken = takenAsDamage(s, d, nums);
  if (taken) byType[isAttack ? 'phys' : (def.effect.type ?? 'fire')] += taken;
  if (c.guardEcho) markEcho(c, byType);

  // a bow turns every non-melee attack into a ranged projectile
  const projectile = def.tags.includes('projectile') || (isAttack && d.ranged && !def.tags.includes('melee'));
  if (def.tags.includes('melee')) {
    byType.phys *= (1 + r.meleePct / 100) * (1 + (r.lionsRoarMoreMelee ?? 0) / 100);
  }
  let inc = projectile ? r.projectilePct : 0;
  if (def.tags.includes('spell')) inc += r.spellPct;
  inc += situationalInc(s, d, def, mon, isAttack);
  inc += treeIncreased(s, d, nums, mon);
  inc += skillIncreased(d, def);
  if (c.minionDeathMs) inc += r.minionDeathPct || 0;
  if (inc) for (const t of DAMAGE_TYPES) byType[t] *= 1 + inc / 100;
  if (isAttack && r.elemAttackPct) for (const t of ['fire', 'cold', 'light'] as const) byType[t] *= 1 + r.elemAttackPct / 100;
  if (isAttack && c.asc.novas && hasAscNode(s, 'lightkeeper_reserve')) for (const t of ['fire', 'cold', 'light'] as const) byType[t] *= 1 + RESERVE_ATTACK * c.asc.novas;
  if (isAttack && r.holyRetort && c.retort) {
    byType.fire += c.retort * d.typeMult.fire;
    c.retort = 0;
  }
  if (rampart) byType.phys += rampart;
  if (mods.noElemental || r.noElemDamage) byType.fire = byType.cold = byType.light = 0;
  const total = DAMAGE_TYPES.reduce((a, t) => a + byType[t], 0);
  for (const x of mods.extras) byType[x.type] += (total * x.pct) / 100;
  if (r.damageAsChaos) byType.chaos += (total * r.damageAsChaos) / 100;
  if (r.physAsLight && !r.noElemDamage) byType.light += (byType.phys * r.physAsLight) / 100;
  if (r.physAsFire && !r.noElemDamage) byType.fire += (byType.phys * r.physAsFire) / 100;
  if (r.permafrostConvert > 0 && !r.noElemDamage) {
    const movedPhys = byType.phys * 0.5;
    byType.phys -= movedPhys;
    byType.cold += movedPhys;
    const movedFire = byType.fire * 0.5;
    byType.fire -= movedFire;
    byType.cold += movedFire;
  }
  if (r.abyssalPact > 0) {
    // what it turns keeps its own increases and gains chaos ones too
    byType.chaos += (byType.fire + byType.cold + byType.light) * (1 + r.chaosPct / 100);
    byType.fire = byType.cold = byType.light = 0;
  }
  // Void Touch: a spell cast above 80% Mana turns wholly to chaos. Chaos Infusion: 40% of the hit does. Dark Howl: any spell might
  const howl = def.tags.includes('spell') ? c.buffs.reduce((a, b) => Math.max(a, b.spellChaos ?? 0), 0) : 0;
  const toChaos = (mods.specials.has('void_touch') && def.tags.includes('spell') && s.mana > d.maxMana * 0.8) || (howl && chance(ctx.rng, howl / 100)) ? 1 : mods.specials.has('chaos_infusion') ? 0.4 : 0;
  if (toChaos) {
    for (const t of ['phys', 'fire', 'cold', 'light'] as const) {
      const moved = byType[t] * toChaos;
      byType[t] -= moved;
      byType.chaos += moved;
    }
  }
  if (r.voidTouch > 0 && hasAilment(mon)) {
    byType.chaos += ((byType.phys + byType.fire + byType.cold + byType.light) * r.voidTouch) / 100;
  }
  byType.phys *= 1 + mods.morePhys / 100;
  // Diadem of the Unbroken Dawn: every nova you hold back lights your hits
  if (r.lightkeeperPrism > 0 && c.asc.novas > 0) for (const t of ['fire', 'cold', 'light'] as const) byType[t] *= 1 + (r.lightkeeperPrism * c.asc.novas) / 100;
  const highLife = s.life > d.maxLife * 0.8 ? r.highLifeElem : 0;
  for (const t of ['fire', 'cold', 'light'] as const) byType[t] *= (1 + mods.moreElem / 100) * (1 + highLife / 100);
  supportTypeMore(mods, byType);
  let more = (1 + mods.moreDamage / 100) * (1 + moreDamageFromBuffs(c) / 100) * supportMoreNow(s, c, d, nums);
  if (r.buffMore && c.buffs.some((b) => b.source === 'skill')) more *= 1 + r.buffMore / 100;
  if (c.decreeMult) {
    more *= c.decreeMult;
    // Writ of Succession: a court of many elements
    if (r.decreeElements > 0) {
      const kinds = new Set(s.skillBar.flatMap((g) => (g && activeGemDef(g.gemId).tags.includes('spell') && activeGemDef(g.gemId).effect.base ? [activeGemDef(g.gemId).effect.type ?? 'fire'] : [])));
      more *= 1 + (r.decreeElements * kinds.size) / 100;
    }
  }
  if (c.empowered) {
    more *= 1 + r.afterGuardDamage / 100;
    c.empowered = false;
  }
  if (mon.life < mon.maxLife * 0.3) more *= 1 + r.lowLifeDamage / 100;
  if (def.effect.moreVsAiling && hasAilment(mon)) more *= 1 + def.effect.moreVsAiling / 100;
  if (mods.specials.has('gnaw') && mon.dots.some((x) => x.kind === 'bleed')) more *= 1.3;
  if (mods.lowLifeMore && s.life < d.maxLife * 0.5) more *= 1 + mods.lowLifeMore / 100;
  // (Parting Shot's own hit doesn't spend the bonus Feigned Retreat just gave)
  if (isAttack && c.counterweightMore && def.id !== 'parting_shot') {
    more *= 1 + c.counterweightMore / 100;
    c.counterweightMore = 0;
  }
  if (def.id === 'feint' && mods.specials.has('misdirection') && c.misdirect) {
    more *= 2;
    c.misdirect = false;
  }
  if (isAttack) {
    more *= (1 + rageMore(s, d) / 100) * (1 + longshotMore(s, d, cellRing(mon.cell)) / 100);
    if (r.ravagerFrenzy > 0 && rampaging(s) && !d.ranged) more *= 1 + r.ravagerFrenzy / 100;
  }
  if (r.flagellantMartyr > 0 && s.life < d.maxLife * MARTYR_LOW_LIFE && ascendancyOf(s) === 'flagellant') more *= 1 + r.flagellantMartyr / 100;
  if (!projectile && r.dyingSunProj > 0) {
    more *= 1 + (r.dyingSunProj * 15) / 100;
  }
  if (def.tags.includes('spell')) more *= 1 + manaPowerMore(s, d, c.manaFrac) / 100;
  // the Doomed wheels' few "more" multipliers
  if (def.tags.includes('melee')) more *= 1 + r.moreMelee / 100;
  if (projectile) more *= 1 + r.moreProjectile / 100;
  if (def.tags.includes('storm')) more *= 1 + r.moreStorm / 100;
  if (r.oneSkill || r.rotation) more *= treeMore(s, d, nums);
  if (r.moreWarcry && warcryActive(c)) more *= 1 + r.moreWarcry / 100;
  byType.cold *= 1 + r.moreCold / 100;
  if (surge) more *= (1 + SURGE_MORE / 100) * (1 + r.wellspringCascade / 100);
  if (s.life < d.maxLife / 2 && hasAscNode(s, 'flagellant_mortify')) more *= 1 + MORTIFY_MORE / 100;
  if (hasAscNode(s, 'alchemist_philosophers_draught')) more *= 1 + (DRAUGHT_MORE * c.buffs.filter((b) => b.source === 'flask').length) / 100;
  for (const t of DAMAGE_TYPES) byType[t] *= more;
  if (r.wintersPyre) byType.fire = byType.light = 0;
  if (r.witchglassActive > 0) {
    const elem = byType.fire + byType.cold + byType.light;
    byType.chaos += elem;
    byType.fire = 0;
    byType.cold = 0;
    byType.light = 0;
  }

  const spellType = def.effect.type;
  const bottledBase = r.bottledFaithCrit > 0 ? 2 : 0;
  const hypoBonus = r.hypothermicCrit > 0 && (mon.chillMs > 0 || mon.frozenMs > 0) ? 50 : 0;
  let critChance = isAttack
    ? (d.critChance + bottledBase) * (1 + (mods.critChance + hypoBonus) / 100)
    : ((def.effect.crit ?? 5) + bottledBase) * (1 + (r.critChancePct + r.spellCritPct + (spellType === 'light' ? r.lightCrit : 0) + mods.critChance + hypoBonus) / 100);
  // Perfect Rhythm: once an attack can't miss, 1% increased crit chance per 100 Accuracy
  if (isAttack && r.accuracyCrit && hitChance(d.accuracy, mon.level, mon.evasion) >= 0.95) critChance *= 1 + (r.accuracyCrit * d.accuracy) / 10000;
  if (c.riposting) critChance *= 1 + r.riposteCrit / 100;
  critChance = r.steadyHand || r.noCrit > 0 ? 0 : Math.min(95, critChance);

  // Mega Crits: a flat 400% that ignores crit multiplier, only from Knife's Edge, Ambush and Coup de Grâce
  const malice = mechanicOf(s) === 'malice';
  let megaMulti = r.knifesEdge || (surge && hasAscNode(s, 'wellspring_deluge')) ? MEGA_CRIT_MULTI : 0;
  if (isAttack && c.ambush) {
    megaMulti = Math.max(megaMulti, MEGA_CRIT_MULTI);
    c.ambush = false;
  }
  const coup = malice && !r.noCrit && meterFull(s, d);
  if (coup) {
    megaMulti = Math.max(megaMulti, coupMulti(d) * (c.proxying && hasAscNode(s, 'headsman_next') ? NEXT_MINION_COUP : 1));
    c.mech = 0;
    ctx.emit({ t: 'info', text: 'Coup de Grâce!', tone: 'good' });
  }
  if (megaMulti && !r.woundmaker && !r.noCrit) {
    for (const t of DAMAGE_TYPES) byType[t] *= megaMulti;
    return { byType, crit: true, mega: true, coup };
  }
  const crit = !r.woundmaker && !r.noCrit && (sureCrit || chance(ctx.rng, critChance / 100));
  if (malice) {
    // a normal crit empties the meter (unless a passive says otherwise); every other hit fills it
    if (!crit || r.thousandCuts) gainMeter(s, d, 1 + (r.maliceOnHit ?? 0));
    // (Sharp Axe: not one on an unhurt enemy)
    else if (!(mon.life >= mon.maxLife && hasAscNode(s, 'headsman_sharp_axe'))) c.mech = Math.min(c.mech, r.maliceCritKeep);
  }
  if (crit) {
    const hypoMulti = r.hypothermicCrit > 0 && (mon.chillMs > 0 || mon.frozenMs > 0) ? 30 : 0;
    let multi = (d.critMulti + mods.critMulti + hypoMulti + (isAttack ? 0 : r.spellCritMulti)) / 100;
    if (mon.life >= mon.maxLife) multi *= 1 + r.critFullLife / 100;
    for (const t of DAMAGE_TYPES) byType[t] *= multi;
  }
  return { byType, crit, mega: false, coup: false };
}

function mainType(byType: ByType): DamageType {
  return DAMAGE_TYPES.reduce((best, t) => (byType[t] > byType[best] ? t : best), 'phys' as DamageType);
}

export { isSlamSkill };

/** A skill hit counts as a projectile: projectile skills, and non-melee attacks from a bow. */
function isProjectileHit(d: Derived, def: ActiveGemDef): boolean {
  return def.tags.includes('projectile') || (def.tags.includes('attack') && d.ranged && !def.tags.includes('melee'));
}

/** `cap`: how many bleeds of this kind may run at once (Crimson Flood: 2); past it, the weakest is replaced. */
function applyDot(mon: Pick<MonsterInstance, 'dots'>, dot: Dot, cap = 1): void {
  if (dot.dps <= 0) return;
  if (dot.kind === 'poison') {
    mon.dots.push(dot);
    return;
  }
  if (dot.kind === 'bleed' && cap > 1) {
    const bleeds = mon.dots.filter((x) => x.kind === 'bleed');
    if (bleeds.length < cap) mon.dots.push(dot);
    else {
      const weakest = bleeds.reduce((a, b) => (b.dps < a.dps || (cap === 8 && b.dps === a.dps && b.remainingMs < a.remainingMs) ? b : a));
      if (dot.dps >= weakest.dps) Object.assign(weakest, dot);
    }
    return;
  }
  // burns pool: what's left of the old one runs on in the new one
  const burning = dot.kind === 'burn' && mon.dots.find((x) => x.kind === 'burn');
  if (burning) {
    const left = (burning.dps * burning.remainingMs) / 1000 + (dot.dps * dot.remainingMs) / 1000;
    const sources = burning.sources || dot.sources ? ailmentSources([burning, dot], left) : undefined;
    Object.assign(burning, dot, { dps: (left * 1000) / dot.remainingMs, sources });
    return;
  }
  // bleed / ignite: only the strongest of each kind applies
  const existing = mon.dots.find((x) => x.kind === dot.kind);
  if (!existing) mon.dots.push(dot);
  else if (dot.dps >= existing.dps) Object.assign(existing, dot);
}

/** A chained boss takes nothing; a weak point takes nothing but a blow aimed at it, so ailments, ground and novas pass it by. Martyrs take everything. */
export function shielded(mon: MonsterInstance): boolean {
  return !!mon.chained || !!mon.weakPoint || (mon.immuneMs ?? 0) > 0;
}

/** The DPS meter updates once per window, and holds its number until the next window ends. */
export const DPS_WINDOW_MS = 2000;
/** How many finished windows the meter averages, so a slow attack or cast doesn't read as 0 between hits. */
export const DPS_WINDOWS = 3;

/** Average of the finished windows kept (the fight's first windows count only those that exist). */
function windowAverage(finished: number[]): number {
  if (!finished.length) return 0;
  return (finished.reduce((a, n) => a + n, 0) * 1000) / (finished.length * DPS_WINDOW_MS);
}

/** Damage per second actually dealt over the last few finished windows: hits, skills, ailments, ground and the rest. */
export function liveDps(c: CombatRuntime): number {
  return windowAverage(c.dealt.slice(0, -1).slice(-DPS_WINDOWS));
}

export function monsterDps(mon: MonsterInstance): number {
  return windowAverage(mon.recentDealtToPlayer ?? (mon.lastDealtToPlayer !== undefined ? [mon.lastDealtToPlayer] : []));
}

function tickDpsMeter(c: CombatRuntime, dt: number): void {
  c.dealtMs += dt;
  while (c.dealtMs >= DPS_WINDOW_MS) {
    c.dealtMs -= DPS_WINDOW_MS;
    c.dealt.push(0);
    for (const m of c.monsters) {
      const recent = m.recentDealtToPlayer ?? (m.lastDealtToPlayer !== undefined ? [m.lastDealtToPlayer] : []);
      recent.push(m.dealtToPlayer ?? 0);
      if (recent.length > DPS_WINDOWS) recent.splice(0, recent.length - DPS_WINDOWS);
      m.recentDealtToPlayer = recent;
      m.lastDealtToPlayer = undefined;
      m.dealtToPlayer = undefined;
    }
  }
  if (c.dealt.length > DPS_WINDOWS + 1) c.dealt.splice(0, c.dealt.length - DPS_WINDOWS - 1);
}

/** Auxiliary hits share Woundmaker's delivery penalty; ongoing ailments keep their seed. */
export function secondaryHitDamage(d: Derived, amount: number): number {
  return d.raw.woundmaker ? amount * 0.4 : amount;
}

/**
 * Take life from a monster, through its ward first. Every source of the wearer's damage (hits, ailments, minions,
 * totems, triggers) ends here, so The Sum of All Things multiplies it exactly once at this point. Ailments seed from
 * the hit before this, so they are not multiplied twice. `prescaled` marks damage that already carries it (overkill).
 */
export function damageMonster(s: GameState, mon: MonsterInstance, amount: number, direct = false, chaosShare = 0, prescaled = false): void {
  if (mon.chained || (mon.immuneMs ?? 0) > 0 || (mon.weakPoint && !direct)) return;
  // Marked for Death and Intimidate: more from everything. Ailments seed from the hit before this, so each tick gets it once
  if (!prescaled && mon.curse?.allTaken) amount *= 1 + mon.curse.allTaken / 100;
  // a Death Warrant debt is paid back through here, so it records what the hit was before the multiplier
  if (mon.curse?.warrant) mon.curse.owed = (mon.curse.owed ?? 0) + (prescaled ? amount / sumOfAllMultiplier(s) : amount);
  if (!prescaled) amount *= sumOfAllMultiplier(s);
  const dealt = s.combat?.dealt;
  if (dealt) dealt[dealt.length - 1] += amount;
  if (mon.ward > 0) {
    const absorbed = Math.min(mon.ward, amount);
    mon.ward -= absorbed;
    amount -= absorbed;
  }
  mon.life -= absorbMonsterEs(mon, amount, chaosShare);
  if (mon.twinOf && s.combat) {
    const twin = s.combat.monsters.find((m) => m.uid === mon.twinOf);
    if (twin) twin.life = mon.life;
  }
}

/** Set a monster's Life for an execution while keeping a shared-life twin in lockstep. */
export function setMonsterLife(s: GameState, mon: MonsterInstance, life: number): void {
  mon.life = life;
  if (mon.twinOf && s.combat) {
    const twin = s.combat.monsters.find((m) => m.uid === mon.twinOf);
    if (twin) twin.life = life;
  }
}

/** A damage-over-time ailment from a hit, with the player's ailment modifiers. */
function makeAilment(d: Derived, nums: SkillNumbers, mon: MonsterInstance, dealt: number, a: { kind: Dot['kind']; pctPerSec: number; durationMs: number }, coldSource = false): Dot {
  const r = d.raw;
  const { def, mods } = nums;
  let { pctPerSec, durationMs: duration } = ailmentNumbers(d, nums, a);
  let dps = ((dealt * pctPerSec) / 100) * (a.kind === 'bleed' && mon.isBoss ? 1 + r.bleedBossMore / 100 : 1);
  const isIgnite = a.kind === 'ignite' || a.kind === 'burn';
  if (r.wintersPyre && isIgnite) dps = coldSource ? dps * 2 : 0;
  if (isIgnite && r.slothPyre > 0) {
    duration *= 1.4;
    dps = (dps * (1 + r.slothPyre / 100)) / 1.4;
  }
  if (a.kind === 'poison' && r.plaguewrightFester > 0) {
    dps *= 1 + r.plaguewrightFester / 100;
  }
  // poison is chaos damage over time
  if (a.kind === 'poison') dps *= (1 + r.chaosDotPct / 100) * (1 + r.morePoison / 100);
  const treeSpread = a.kind === 'poison' && (r.poisonSpread > 0 || r.venomVolley > 0);
  return {
    kind: a.kind,
    coldSource: coldSource || undefined,
    dps,
    remainingMs: duration,
    durationMs: duration,
    dealt: 0,
    gemId: def.id,
    burst: mods.specials.has('hemorrhage') ? 0.5 : undefined,
    spreads: mods.specials.has('virulence') || mods.specials.has('bloodtrail') || (isIgnite && r.slothPyre > 0) || (a.kind === 'poison' && r.plaguewrightFester > 0) || treeSpread || undefined,
    pyre: (isIgnite && mods.specials.has('pyre')) || undefined,
  };
}

/** The most of your life Transfusion gives back in one go. */
const TRANSFUSION_CAP = 0.25;
/** Tithe: this share of the Life spent flows back over its time. */
const TITHE_SHARE = 1 / 3;
const TITHE_MS = 4000;
/** Barbed Ward: the broken shield hits back for this many times the Life spent on it. */
const BARBED_WARD_RETURN = 2;
/** Radiance: the broken shield strikes for this share of what it held. */
const RADIANCE_SHARE = 0.5;
/** Dead Weight: damage to stunned enemies under the curse. */
const DEAD_WEIGHT_MORE = 1.25;

/** A dot's damage per second on this monster: Stigmata deepens bleeds. */
function bleedDps(mon: MonsterInstance, dot: Dot): number {
  return dot.dps * (dot.kind === 'bleed' ? 1 + (mon.curse?.bleedTaken ?? 0) / 100 : 1);
}

/** Coup de Grace with Needleworker's Wraps: also poisons and ignites. */
const COUP_POISON = { kind: 'poison', pctPerSec: 30, durationMs: 4000 } as const;
const COUP_IGNITE = { kind: 'ignite', pctPerSec: 40, durationMs: 3000 } as const;
/** "Hits have X% chance to Poison" from gear */
export const GEAR_POISON = { kind: 'poison', pctPerSec: 20, durationMs: 4000 } as const;
/** Hood of the Last Confession, Crown of the Slack Tide, Corposant and The Briar Key */
const LAST_CONFESSION_AT = 0.12;
const SLACK_TIDE_MALICE = 4;
const CORPOSANT_MORE = 25;
const BRIAR_MS = 4000;
/** the bleed the tree's critical strikes cause */
const GEAR_BLEED = { kind: 'bleed', pctPerSec: 20, durationMs: 4000 } as const;

/** Burn, chill and shock fill up against this % of a target's life, so big enemies take much longer. */
export const AILMENT_THRESHOLD_PCT = 40;
/** Buildup fades by this % of the threshold each second. */
export const AILMENT_DECAY_PCT = 10;
export const CHILL_MS = 3000;
export const SHOCK_MS = 4000;
export const FREEZE_MS = 1500;
export const BOSS_FREEZE_MS = 600;
/** How much more damage a shocked target takes: from a touch of buildup to a full threshold. */
export const SHOCK_MIN_PCT = 5;
export const SHOCK_MAX_PCT = 40;

export function ailmentThreshold(mon: MonsterInstance): number {
  return (mon.maxLife * AILMENT_THRESHOLD_PCT) / 100;
}

export function shockPct(mon: MonsterInstance): number {
  if (!mon.shockMs) return 0;
  return SHOCK_MIN_PCT + (SHOCK_MAX_PCT - SHOCK_MIN_PCT) * Math.min(1, (mon.build?.shock ?? 0) / ailmentThreshold(mon));
}

/** Fire burns, cold chills, lightning shocks: each rolls on its own, and what lands builds toward the next stage. */
function applyElementAilments(c: CombatRuntime, ctx: Ctx, d: Derived, nums: SkillNumbers, mon: MonsterInstance, dealtBy: ByType, chillBonus: boolean, sure: boolean, coldIgnite = 0): void {
  if (d.raw.witchglassActive > 0) return;
  const { def, mods } = nums;
  const e = def.effect;
  const r = d.raw;
  const skill = e.ailmentChance ?? 0;
  const lands = (amount: number, pct: number) => amount > 0 && (sure || (pct > 0 && chance(ctx.rng, pct / 100)));
  const build = (mon.build ??= { burn: 0, chill: 0, shock: 0 });
  const full = ailmentThreshold(mon);
  if (r.wintersPyre && lands(coldIgnite, skill + r.burnChance)) {
    applyDot(mon, makeAilment(d, nums, mon, coldIgnite, { kind: 'ignite', pctPerSec: IGNITE_SHARE / (IGNITE_MS / 1000), durationMs: IGNITE_MS }, true));
  }
  if (lands(dealtBy.fire, skill + r.burnChance)) {
    const burn = makeAilment(d, nums, mon, dealtBy.fire, { kind: 'burn', pctPerSec: BURN_SHARE / (BURN_MS / 1000), durationMs: BURN_MS });
    const spread = (dot: Dot) => {
      applyDot(mon, dot);
      if (mods.specials.has('inferno')) {
        const near = new Set(neighbors(mon.cell));
        for (const other of aliveMonsters(c)) if (other !== mon && near.has(other.cell)) applyDot(other, { ...dot });
      }
      // Ember of Faith: Infernal Blow's fires spread to the nearest enemies
      if (def.id === 'infernal_blow' && r.infernalSpread > 0) {
        for (const other of chainFrom(mon, aliveMonsters(c), r.infernalSpread).slice(1)) applyDot(other, { ...dot });
      }
    };
    spread(burn);
    build.burn += dealtBy.fire;
    if (build.burn >= full) {
      spread(makeAilment(d, nums, mon, build.burn, { kind: 'ignite', pctPerSec: IGNITE_SHARE / (IGNITE_MS / 1000), durationMs: IGNITE_MS }));
      build.burn = 0;
    }
  }
  if (!r.wintersPyre && lands(dealtBy.cold, e.chillMs || chillBonus ? 100 : skill + r.chillChance)) {
    mon.chillMs = Math.max(mon.chillMs, (e.chillMs ?? CHILL_MS) * nums.durationMult);
    build.chill += dealtBy.cold;
    if (build.chill >= full) {
      mon.frozenMs = Math.max(mon.frozenMs, mon.isBoss ? BOSS_FREEZE_MS : FREEZE_MS);
      build.chill = 0;
    }
  }
  const shockDmg = dealtBy.light + (r.physCanShock ? dealtBy.phys : 0);
  if (lands(shockDmg, mods.specials.has('staticfield') ? 100 : skill + r.shockChance + (r.physCanShock && dealtBy.phys > 0 ? 35 : 0))) {
    mon.shockMs = SHOCK_MS * nums.durationMult;
    build.shock = Math.min(full, build.shock + shockDmg);
  }
}

/** Apply a rolled hit to one monster, with its resistances and the skill's on-hit effects. */
function hitMonster(
  s: GameState,
  ctx: Ctx,
  d: Derived,
  nums: SkillNumbers,
  mon: MonsterInstance,
  byType: ByType,
  crit: boolean,
  factor: number,
  mega = false,
  coup = false,
  wake = false,
): number {
  const path = s.combat?.arrowPath;
  if (path && !s.combat?.returningArrow && !path.includes(mon.uid)) path.push(mon.uid);
  if (mon.chained || (mon.immuneMs ?? 0) > 0) {
    ctx.emit({ t: 'hit', target: 'monster', gemId: nums.def.id, allyUid: nums.allyUid, amount: 0, dmgType: 'phys', blocked: true, monsterUid: mon.uid });
    return 0;
  }
  const poisons = crit && d.raw.poisonCrit ? new Set(mon.dots) : undefined;
  const dealt = landHit(s, ctx, d, nums, mon, byType, crit, factor, mega, coup, wake);
  if (dealt > 0) afterSupportHit(s, ctx, d, nums, mon, crit, dealt);
  // Headhunter: a killing Coup carries on (as a plain blow, so it can't carry on again)
  if (coup && mon.life <= 0 && nums.mods.specials.has('headhunter')) {
    const next = chainFrom(mon, [mon, ...aliveMonsters(s.combat!).filter((m) => m !== mon && !shielded(m))], 1)[1];
    if (next) hitMonster(s, ctx, d, nums, next, byType, crit, factor, mega);
  }
  if (poisons) doublePoisons(mon, poisons);
  if (dealt > 0 && crit) treeCrit(s, ctx, d);
  const c = s.combat!;
  // Steel Tempest: this 5th attack also hits every other enemy in its reach
  if (!c.returningArrow && tempestGem === nums.def.id) {
    tempestGem = null;
    const reach = skillRange(d, nums.def);
    for (const m of aliveMonsters(c)) if (m !== mon && !shielded(m) && cellRing(m.cell) <= reach) hitMonster(s, ctx, d, nums, m, byType, crit, factor, mega, coup);
  }
  // Ricochet: a projectile that kills carries on to the next enemy (once)
  if (!c.returningArrow && d.raw.ricochet && !ricocheting && mon.life <= 0 && isProjectileHit(d, nums.def)) {
    const next = chainFrom(mon, [mon, ...aliveMonsters(c).filter((m) => m !== mon && !shielded(m))], 1)[1];
    if (next) {
      ricocheting = true;
      hitMonster(s, ctx, d, nums, next, byType, crit, factor, mega, coup);
      ricocheting = false;
    }
  }
  return dealt;
}

/** Steel Tempest: the skill whose next landed hit also strikes everything else in reach. */
let tempestGem: string | null = null;
/** Ricochet is carrying a projectile on, so that hit doesn't carry on again. */
let ricocheting = false;

/** What a skill's supports do once one of its hits has landed (src/data/gems.ts `special`). */
function afterSupportHit(s: GameState, ctx: Ctx, d: Derived, nums: SkillNumbers, mon: MonsterInstance, crit: boolean, dealt: number): void {
  const c = s.combat!;
  const { def, mods } = nums;
  if (mon.life <= 0 && !mon.dead) {
    creditKill(s, nums);
    // Follow-Through: Exerted kills give Exertion back
    if (c.exerting && d.raw.exertedRefund) c.exertion = Math.min(5, (c.exertion ?? 0) + d.raw.exertedRefund);
  }
  if (crit && mods.specials.has('afterimage') && (c.extraMs?.afterimage ?? 0) <= 0) {
    c.evadeNext = true;
    (c.extraMs ??= {}).afterimage = AFTERIMAGE_MS;
  }
  // Hair Trigger: a crit refills Exertion (at most once a second, so Exerted crits can't chain forever)
  if (crit && (c.hairTriggerMs ?? 0) <= 0 && barHas(s, d, 'hair_trigger')) {
    c.exertion = 5;
    c.hairTriggerMs = HAIR_TRIGGER_MS;
  }
  if (mon.life <= 0) return;
  if (mods.specials.has('primal_force') && mon.stunMs > 0) mon.weakenMs = Math.max(mon.weakenMs ?? 0, mon.stunMs);
  if (mods.specials.has('chain_doom') && c.exerting) addDoom(s, ctx, d, mon, 2, mods.specials, true, dealt);
  // Void Touch: a chaos spell sometimes poisons. Void Voice: so does any hit while Dark Howl's echo lasts
  const buffPoison = c.buffs.reduce((a, b) => Math.max(a, b.poisonChance ?? 0), 0);
  const touch = mods.specials.has('void_touch') && def.tags.includes('spell') ? 15 : 0;
  if ((touch || buffPoison) && chance(ctx.rng, Math.max(touch, buffPoison) / 100)) applyDot(mon, makeAilment(d, nums, mon, dealt, GEAR_POISON));
  // Vile Efficiency
  if (mods.poisonChance && chance(ctx.rng, mods.poisonChance / 100)) applyDot(mon, makeAilment(d, nums, mon, dealt, GEAR_POISON));
  // Dark Leech: Void Pact eats the target's Doom for Energy Shield
  if (mods.specials.has('dark_leech') && (mon.doom ?? 0) > 0) {
    s.es = Math.min(d.maxEs, s.es + (d.maxEs * mon.doom!) / 100);
    mon.doom = 0;
  }
}

/** The hit itself, past immunity: mitigation, damage, ailments and on-hit effects. Returns the damage dealt. */
function landHit(
  s: GameState,
  ctx: Ctx,
  d: Derived,
  nums: SkillNumbers,
  mon: MonsterInstance,
  byType: ByType,
  crit: boolean,
  factor: number,
  mega: boolean,
  coup: boolean,
  wake: boolean,
): number {
  const c = s.combat!;
  const { def, mods } = nums;
  const e = def.effect;
  const block = def.tags.includes('attack') ? mon.blockChance : mon.spellBlockChance;
  if (block && chance(ctx.rng, Math.min(75, block) / 100)) {
    ctx.emit({ t: 'hit', target: 'monster', gemId: nums.def.id, allyUid: nums.allyUid, amount: 0, dmgType: mainType(byType), blocked: true, monsterUid: mon.uid });
    return 0;
  }
  let dealt = 0;
  let physPart = 0;
  const dealtBy: ByType = { phys: 0, fire: 0, cold: 0, light: 0, chaos: 0 };
  // Hulking and Sentinel monsters shrug off hits that spread: areas, chains, piercing.
  const glance = spreads(d, nums) ? (mon.hulking ? HULKING.areaTaken : 1) * (mon.areaTaken ?? 1) : 1;
  for (const t of DAMAGE_TYPES) {
    let amt = byType[t] * factor * glance;
    const penetration = treePen(d, t) + (t === 'fire' || t === 'cold' || t === 'light' ? nums.facets?.penetration ?? 0 : 0);
    amt = monsterMitigation(mon, amt, t, t === 'phys' ? 0 : (mon.curse?.resPen ?? 0) + penetration);
    if (t === 'phys') amt *= (1 + ((mon.curse?.physTaken ?? 0) + (mon.briarPct ?? 0) + (mon.rend ? mon.rend.stacks * mon.rend.pctPerStack : 0)) / 100) * ((mon.crushMs ?? 0) > 0 ? CRUSH_MORE : 1);
    dealtBy[t] = amt;
    dealt += amt;
    if (t === 'phys') physPart = amt;
  }
  // the physical share of the hit, for physical vs elemental leech
  const physShare = dealt > 0 ? physPart / dealt : 0;
  const beforeMore = dealt;
  if (d.raw.wintersPyre && beforeMore <= 0) return 0;
  const r = d.raw;
  if (r.tectonicRupture > 0 && (def.tags.includes('heavy') || def.tags.includes('melee'))) {
    mon.vulnMs = Math.max(mon.vulnMs, 4000);
    dealt += (physPart * r.tectonicRupture) / 200;
  }
  if (r.voidTouch > 0) dealt += dealtBy.chaos * 0.2;
  if (r.bottledFaithCrit > 0) dealt *= 1 + r.bottledFaithCrit / 100;
  if (mon.vulnMs > 0) dealt *= 1.15;
  dealt *= supportMoreAgainst(mods, mon);
  dealt *= 1 + shockPct(mon) / 100;
  if (mods.specials.has('shatterpoint') && mon.chillMs > 0) dealt *= 1.15;
  if (mods.specials.has('shatter') && mon.stunMs > 0) dealt *= 1.3;
  if (mon.stunMs > 0) dealt *= (1 + r.stunnedVuln / 100) * (1 + (e.moreVsStunned ?? 0) / 100) * (mon.curse?.crushing ? DEAD_WEIGHT_MORE : 1);
  if (mon.dots.some((x) => x.kind === 'bleed')) dealt *= 1 + r.bleedVuln / 100;
  if (new Set(mon.dots.map((x) => x.kind)).size >= 2) dealt *= 1 + r.multiAilmentVuln / 100;
  if (coup && mon.life < mon.maxLife / 2 && hasAscNode(s, 'headsman_sharp_axe')) dealt *= 1 + SHARP_AXE_MORE / 100;
  if (mon.plated && (mon.platingBreakMs ?? 0) <= 0) dealt *= 0.35;
  if ((mon.guardedMs ?? 0) > 0) dealt *= 0.2;
  if (mon.isBoss && (mon.mechanics.includes('choir') || (mon.mechanics.includes('crownless') && mon.crownlessPhase === 2)) && c.monsters.some((m) => m.choir === 'wall' && m.life > 0)) dealt *= 0.6;
  if (mon.mirrorStance && mon.mirrorStance === c.lastPlayerStyle) dealt *= 0.7;
  if (mon.voidShielded && (mon.voidVulnMs ?? 0) <= 0) dealt *= 0.4;
  if ((mon.voidVulnMs ?? 0) > 0) dealt *= 1.35;
  // Death's Door: when target is above 70% Life, monster takes 35% less damage
  if (r.deathsDoor > 0 && r.openedDoor <= 0 && mon.life > mon.maxLife * 0.7) dealt *= 0.65;
  const wasChilledOrFrozen = mon.chillMs > 0 || mon.frozenMs > 0;
  const coldIgniteScale = beforeMore > 0 ? dealt / beforeMore : 0;
  const bleedSeed = r.woundmaker ? physPart * (beforeMore > 0 ? dealt / beforeMore : 0) : dealt;
  if (r.woundmaker) dealt *= .4;
  if (r.handsForgottenChoir > 0) {
    ctx.emit({ t: 'hit', target: 'monster', gemId: nums.def.id, allyUid: nums.allyUid, amount: 0, dmgType: mainType(byType), monsterUid: mon.uid });
    return 0;
  }
  if (mon.archetype) {
    const b = bestiaryBonusFor(s, mon.archetype);
    if (b.dmgPct > 0) dealt *= 1 + b.dmgPct / 100;
  }
  dealt = Math.max(1, Math.round(dealt));
  const wasUnhurt = mon.life >= mon.maxLife;
  damageMonster(s, mon, dealt, true, beforeMore > 0 ? dealtBy.chaos / beforeMore : 0);
  if (r.coldEngine > 0 && r.overclock) c.engineDealt = (c.engineDealt ?? 0) + dealt;
  // Last Morsel: a boss is a meal too
  if (r.hungerBoss > 0 && mon.isBoss) c.hungerMs = HUNGER_MS;
  // Death's Door: instant cull on any monster/boss below 30% Life
  if (r.deathsDoor > 0 && mon.life > 0 && mon.life <= mon.maxLife * 0.3) {
    c.dealt[c.dealt.length - 1] += Math.max(0, mon.life);
    setMonsterLife(s, mon, 0);
  }
  if (mon.voidShielded && (mon.voidVulnMs ?? 0) <= 0 && mon.life > 0) {
    mon.voidBuildup = (mon.voidBuildup ?? 0) + (e.addsDoom ? 2 : 1);
    if (mon.voidBuildup >= 15) {
      mon.voidBuildup = 0;
      mon.voidShielded = false;
      mon.voidVulnMs = 10000;
      ctx.emit({ t: 'bossPhase', name: mon.name, text: 'Void Carapace shatters — exposed for 10s!' });
    }
  }
  if (channeling(mon) && (mon.mechanics.includes('tide') || mon.mechanics.includes('crownless')) && mon.life > 0) {
    mon.channelDmgTaken = (mon.channelDmgTaken ?? 0) + dealt;
    if (mon.channelDmgTaken >= mon.maxLife * 0.1) breakChannel(ctx, mon, c);
  }
  if (coup) afterCoup(s, ctx, d, mon);
  if (coup && r.coupCull > 0 && !mon.isBoss && mon.life > 0 && mon.life < mon.maxLife * LAST_CONFESSION_AT) {
    c.dealt[c.dealt.length - 1] += Math.max(0, mon.life);
    setMonsterLife(s, mon, 0);
  }
  if (coup && r.headsmanGuillotine > 0 && mon.life > 0 && mon.life <= mon.maxLife * (mon.isBoss ? Math.min(HOOD_BOSS_AT, r.headsmanGuillotine / 100) : r.headsmanGuillotine / 100)) {
    c.dealt[c.dealt.length - 1] += Math.max(0, mon.life);
    setMonsterLife(s, mon, 0);
  }
  if (coup && r.slackTideRefund > 0 && mon.life <= 0) gainMeter(s, d, SLACK_TIDE_MALICE);
  if (coup && r.headsmanGuillotine > 0 && mon.isBoss) c.mech = Math.max(c.mech, meterMax('malice', r) * HOOD_REFUND);
  if (r.ravagerFrenzy > 0 && rampaging(s) && !d.ranged && def.tags.includes('attack') && s.life > 0) s.life = Math.min(d.maxLife, s.life + d.maxLife * RAMPAGE_LEECH);
  // Abyssal Pact: chaos damage Withers
  if (r.abyssalPact > 0 && dealtBy.chaos > 0) {
    mon.wither = Math.min(10, ((mon.witherMs ?? 0) > 0 ? (mon.wither ?? 0) : 0) + 1);
    mon.witherMs = Math.max(mon.witherMs ?? 0, 4000);
  }
  if (r.witchglassActive <= 0 && !r.wintersPyre && crit && def.tags.includes('spell') && r.unblinkingFlare > 0 && mon.life > 0 && mon.dots.some((x) => x.kind === 'ignite' || x.kind === 'burn')) {
    const flare = Math.max(1, Math.round((dealt * r.unblinkingFlare) / 100));
    damageMonster(s, mon, flare);
    ctx.emit({ t: 'hit', target: 'monster', amount: flare, crit: true, dmgType: 'fire', monsterUid: mon.uid });
  }
  // Anarchist's Gambit: 30% chance on hit to trigger Elemental Cataclysm (500% area burst + Freeze, Shock, Ignite)
  if (r.witchglassActive <= 0 && !r.wintersPyre && r.anarchistsGambit > 0 && chance(ctx.rng, 0.3)) {
    const cataclysmCells = new Set(areaCells('splash', mon.cell, 2));
    const cataclysmTargets = [mon, ...aliveMonsters(c).filter((m) => m !== mon && !shielded(m) && cataclysmCells.has(m.cell))];
    const cataclysmDmg = secondaryHitDamage(d, Math.max(1, Math.round(dealt * 5)));
    for (const m of cataclysmTargets) {
      if (m.life > 0) {
        // Loaded Dice: the blast takes whichever element the target resists least, and its resistance counts for nothing
        const weakest = r.loadedDice > 0 ? (['fire', 'cold', 'light'] as const).reduce((a, t) => (m.res[t] < m.res[a] ? t : a)) : 'fire';
        const blast = r.loadedDice > 0 ? Math.round(cataclysmDmg * (1 + Math.max(0, r.loadedDice - m.res[weakest]) / 100)) : cataclysmDmg;
        damageMonster(s, m, blast);
        ctx.emit({ t: 'hit', target: 'monster', amount: blast, crit: !r.woundmaker, dmgType: weakest, monsterUid: m.uid });
      }
      if (!d.raw.wintersPyre) m.chillMs = Math.max(m.chillMs, CHILL_MS);
      m.frozenMs = Math.max(m.frozenMs, m.isBoss ? BOSS_FREEZE_MS : FREEZE_MS);
      m.shockMs = Math.max(m.shockMs ?? 0, SHOCK_MS);
      const b = (m.build ??= { burn: 0, chill: 0, shock: 0 });
      b.shock = Math.max(b.shock, ailmentThreshold(m));
      applyDot(m, makeAilment(d, nums, m, cataclysmDmg, { kind: 'ignite', pctPerSec: IGNITE_SHARE / (IGNITE_MS / 1000), durationMs: IGNITE_MS }));
      if (r.deathsDoor > 0 && m.life > 0 && m.life <= m.maxLife * 0.3) {
        c.dealt[c.dealt.length - 1] += Math.max(0, m.life);
        setMonsterLife(s, m, 0);
      }
    }
  }
  const canLeechLife = r.stillHeartActive <= 0;
  if (crit && r.critLeech && canLeechLife) {
    let gain = (dealt * r.critLeech) / 100;
    if (r.borrowedTomorrow > 0) {
      const now = s.clock;
      c.instantLeechLog = (c.instantLeechLog ?? []).filter((e) => now - e.time < 1000);
      const usedInWindow = c.instantLeechLog.reduce((sum, e) => sum + e.amount, 0);
      const windowRemaining = Math.max(0, 0.20 * d.maxLife - usedInWindow);
      const hitCapped = Math.min(gain, 0.10 * d.maxLife);
      gain = Math.min(hitCapped, windowRemaining);
      if (gain > 0) c.instantLeechLog.push({ time: now, amount: gain });
    }
    s.life = Math.min(d.maxLife, s.life + gain);
  }
  if (mon.life < 0 && r.overkillHeal) s.life = Math.min(d.maxLife, s.life + (-mon.life * r.overkillHeal) / 100);
  // Permafrost freezes what's already chilled, before this hit chills it again
  if (r.witchglassActive <= 0 && !r.wintersPyre && mods.specials.has('permafrost') && mon.chillMs > 0) mon.frozenMs = Math.max(mon.frozenMs, mon.isBoss ? 600 : 1500);
  if (r.witchglassActive <= 0 && !r.wintersPyre && crit && mods.specials.has('shatterpoint')) mon.chillMs = Math.max(mon.chillMs, 3000);
  if (mods.specials.has('twist')) {
    for (const x of mon.dots) x.remainingMs = Math.max(x.remainingMs, x.durationMs ?? 0);
    if (r.witchglassActive <= 0 && !r.wintersPyre && mon.chillMs > 0) mon.chillMs = Math.max(mon.chillMs, 3000);
  }
  // A physical hit can carry an element even when physical damage dominates.
  const element = DAMAGE_TYPES.slice(1).reduce((best,t) => byType[t] > byType[best] ? t : best, 'fire' as DamageType);
  ctx.emit({ t: 'hit', target: 'monster', gemId: nums.def.id, allyUid: nums.allyUid, amount: Math.round(dealt * sumOfAllMultiplier(s)), crit, mega: mega || undefined, riposte: c.riposting || undefined, dmgType: mainType(byType), monsterUid: mon.uid,
    strike: nums.def.tags.includes('spell') ? 'spell' : d.weaponFamily ?? 'unarmed',
    heavyHit: crit || mega || nums.def.tags.includes('heavy') || isSlamSkill(nums.def.id) || nums.def.id === 'heavy_strike',
    element: byType[element] > 0 ? element : undefined, hitCell: mon.cell });
  treeOnHit(s, ctx, d, mon, byType, factor * glance, dealt, crit);
  // Rage and Momentum count every hit dealt, so multi-hit and area skills fill them fastest
  if (mechanicOf(s) === 'rage' && ascendancyOf(s) !== 'anvil') gainMeter(s, d, def.tags.includes('heavy') ? HEAVY_RAGE : 1);
  if (mechanicOf(s) === 'momentum' && def.tags.includes('attack') && (!c.asc.hawking || hasAscNode(s, 'falconer_bond'))) gainMeter(s, d, 1);
  if (cellRing(mon.cell) > 1 && hasAscNode(s, 'longshot_pin')) mon.stepMs = Math.min(mon.moveMs * 2, mon.stepMs + mon.moveMs / 2);

  if (mechanicOf(s) === 'momentum' && crit && wasUnhurt && !c.asc.hawking) gainMeter(s, d, FIRST_BLOOD_MOMENTUM);
  // a Templar's elemental hits keep the light fed
  if (mechanicOf(s) === 'martyr' && dealtBy.fire + dealtBy.cold + dealtBy.light > 0) martyrFill(s, ctx, d, fervorThreshold(d) * ELEMENT_FERVOR * Math.min(1, factor));
  // Crowd's Roar: the crowd loves a clean cut
  if (crit && !c.riposting && ascendancyOf(s) === 'matador' && def.tags.includes('attack') && (c.asc.crowdMs ?? 0) <= 0 && hasAscNode(s, 'matador_crowds_roar')) {
    c.asc.crowdMs = CROWD_CRIT_MS;
    c.asc.streak = Math.min(streakCap(s), c.asc.streak + 1);
  }
  // Pin: what you slow walking in is chilled, and its Mark deepens. Talons: so does what the hawk strikes
  if (cellRing(mon.cell) > 1 && hasAscNode(s, 'longshot_pin')) {
    if (!r.wintersPyre && r.witchglassActive <= 0) mon.chillMs = Math.max(mon.chillMs, CHILL_MS);
    if (mon.mark) mon.mark.stacks += 1;
  }
  if (c.asc.hawking && mon.mark && hasAscNode(s, 'falconer_talons')) mon.mark.stacks += 1;
  if (wake) addDoom(s, ctx, d, mon, WAKE_DOOM, mods.specials, true, dealt, nums.level);

  // Maps mechanics — Doom, Marks, Exertion
  // Exertion builds on every player hit (not minion/hawk hits)
  if (!c.asc.hawking) c.exertion = Math.min(5, (c.exertion ?? 0) + ((e.exertionPerHit ?? 1) + (mods.specials.has('hasty_exertion') ? 1 : 0)) * (1 + r.exertionRate / 100) * (r.exertTwice ? 0.5 : 1));
  // Doom: only doom-tagged skills add doom. Doom Accelerant adds one more; Cursed Blow's physical half adds one too
  if (def.id === 'doomsday') {
    if (mon.life > 0 && !shielded(mon)) {
      storeDoom(mon, dealt);
      burstDoom(s, ctx, d, mon, mods.specials, true, 1 + DOOMSDAY_PER_5 * Math.floor((mon.doom ?? 0) / 5), nums.level);
    }
  } else if (e.addsDoom) addDoom(s, ctx, d, mon, (e.doomPerHit ?? 1) + (mods.specials.has('doom_accelerant') ? 1 : 0) + (mods.specials.has('cursed_blow') && physPart > 0 ? 1 : 0), mods.specials, true, dealt, nums.level);
  // Marks: any hit on a marked monster increments its stacks. Execute bursts a cursed target's mark at 3
  const mark = mon.mark;
  if (mark && mon.life > 0) {
    mark.stacks++;
    mark.remainingMs = markMs(d);
    mark.dealt = (mark.dealt ?? 0) + dealt;
    // Marked for Death: its victims' Marks need one hit fewer
    const most = mon.curse?.gemId === 'marked_for_death' ? Math.min(4, mark.maxStacks) : mark.maxStacks;
    const need = mark.specials?.includes('execute_mark') && mon.curse ? Math.min(3, most) : most;
    if (mark.stacks >= need) {
      if (mechanicOf(s) === 'momentum') gainMeter(s, d, MARK_MOMENTUM);
      fireMarkBurst(s, ctx, d, mon);
      mon.mark = r.markChange > 0 && mon.life > 0 ? nextMark(d, mark) : undefined;
      // Spreading Brand, Hunter's Brand: the nearest unmarked enemy picks the mark up with two stacks
      if (mark.specials?.includes('spreading_brand') || r.markPersist) {
        const next = chainFrom(mon, [mon, ...aliveMonsters(c).filter((m) => m !== mon && !m.mark && !shielded(m))], 1)[1];
        if (next) next.mark = { ...mark, stacks: 2, remainingMs: markMs(d), dealt: undefined };
      }
    }
  }

  // leech (Blood God's Frenzy grants instant leech below 20% Life)
  const frenzyInstantLeech = r.bloodGodsFrenzy > 0 && s.life <= d.maxLife * 0.2;
  const lifeLeech = canLeechLife ? (d.leechPct + mods.lifeLeech + (e.leechLife ?? 0) + r.physLeech * physShare + r.elemLeech * (1 - physShare) + (frenzyInstantLeech ? Math.max(5, d.leechPct) : 0)) : 0;
  if (lifeLeech > 0) {
    let gain = (dealt * lifeLeech) / 100;
    if (r.borrowedTomorrow > 0) {
      const now = s.clock;
      c.instantLeechLog = (c.instantLeechLog ?? []).filter((e) => now - e.time < 1000);
      const usedInWindow = c.instantLeechLog.reduce((sum, e) => sum + e.amount, 0);
      const windowRemaining = Math.max(0, 0.20 * d.maxLife - usedInWindow);
      const hitCapped = Math.min(gain, 0.10 * d.maxLife);
      gain = Math.min(hitCapped, windowRemaining);
      if (gain > 0) c.instantLeechLog.push({ time: now, amount: gain });
    }
    const overflow = s.life + gain - d.maxLife;
    s.life = Math.min(d.maxLife, s.life + gain);
    if (overflow > 0 && mods.specials.has('soultap')) {
      c.shield = Math.min(d.maxLife * 0.5, c.shield + overflow);
      c.shieldMax = Math.max(c.shieldMax, c.shield);
    }
  }
  const manaLeech = r.manaLeech + mods.manaLeech + (e.leechMana ?? 0);
  if (manaLeech > 0) gainMana(s, d, (dealt * manaLeech) / 100);

  // stun / armour break
  const stunChance = (e.stunChance ?? 0) + (mods.stunChance + r.stunChance) / 100;
  if (stunChance > 0 && chance(ctx.rng, stunChance)) {
    const longer = (r.stunDuration + (mon.curse?.stunTaken ?? 0)) / 100;
    mon.stunMs = Math.max(mon.stunMs, (mon.isBoss ? 400 : (e.stunMs ?? 1000)) * (1 + longer) * (mods.specials.has('buried') ? 2 : 1));
    // a repeat of the hit counts for what it deals, so Multistrike adds no more than its share
    if (mon.isBoss) addStagger(ctx, d, mon, (e.stagger ?? STAGGER_PER_STUN) * (1 + mods.stagger / 100) * (mods.specials.has('sunder') ? 1.5 : 1) * Math.min(1, factor), c);
    if (mechanicOf(s) === 'rage' && ascendancyOf(s) !== 'anvil') gainMeter(s, d, STUN_RAGE);
    if (r.stunSplash) stunSplash(s, ctx, d, mon, byType, factor * glance);
    // Rupture: the stun tears its Bleeds open, dealing what they had left at once
    if (r.rupture) {
      const bleeds = mon.dots.filter((x) => x.kind === 'bleed');
      const left = secondaryHitDamage(d, bleeds.reduce((a, x) => a + (bleedDps(mon, x) * x.remainingMs) / 1000, 0));
      if (left > 0 && !shielded(mon)) {
        mon.dots = mon.dots.filter((x) => x.kind !== 'bleed');
        damageMonster(s, mon, left);
        ctx.emit({ t: 'hit', target: 'monster', amount: Math.round(left), crit: !r.woundmaker, dmgType: 'phys', monsterUid: mon.uid });
      }
    }
  }
  if (mods.specials.has('shatter') || mods.specials.has('flay') || mods.specials.has('sunder')) mon.vulnMs = 4000;
  if (r.stunSplash && mods.specials.has('rundown') && mon.stunMs < (mon.isBoss ? 400 : 1000)) stunSplash(s, ctx, d, mon, byType, factor * glance);
  if (mods.specials.has('rundown')) mon.stunMs = Math.max(mon.stunMs, mon.isBoss ? 400 : 1000);
  // Rend: one more stack per use (a repeat adds none), and every stack's duration starts over
  if (e.rend && !mega && factor >= 1) {
    const stacks = Math.min(e.rend.maxStacks, (mon.rend?.stacks ?? 0) + 1);
    mon.rend = { gemId: def.id, stacks, pctPerStack: e.rend.pctPerStack, remainingMs: e.rend.durationMs * nums.durationMult };
  }

  if (e.consumeBleed) consumeBleed(s, ctx, d, nums, mon);

  // ailments
  if (coup && r.coupAilment) {
    applyDot(mon, makeAilment(d, nums, mon, dealt, COUP_POISON));
    if (r.witchglassActive <= 0) applyDot(mon, makeAilment(d, nums, mon, dealt, COUP_IGNITE));
  }
  if (e.ailment) {
    // Marked Arrow: on a target with 10+ Doom, the poison lasts twice as long
    const a = mods.specials.has('marked_arrow') && e.ailment.kind === 'poison' && (mon.doom ?? 0) >= 10 ? { ...e.ailment, durationMs: e.ailment.durationMs * 2 } : e.ailment;
    const dot = makeAilment(d, nums, mon, a.kind === 'bleed' ? bleedSeed : dealt, a);
    applyDot(mon, dot, r.woundmaker ? 8 : r.bleedStacks ? 2 : 1);
    if (a.kind === 'bleed' && mods.specials.has('arterial')) {
      const near = new Set(neighbors(mon.cell));
      for (const other of aliveMonsters(c)) if (other !== mon && near.has(other.cell)) applyDot(other, { ...dot });
    }
  } else if (crit && r.critBleed && def.tags.includes('attack')) {
    // the tree's critical strikes bleed below, whatever the skill itself causes
  } else if ((c.riposting && r.riposteBleed) || (c.asc.hawking && hasAscNode(s, 'falconer_talons')) || mods.specials.has('serrated') || mon.curse?.weeping || (r.bleedOnHit && def.tags.includes('attack') && chance(ctx.rng, r.bleedOnHit / 100))) {
    // axes, Serrated Edge and Weeping Wounds: a hit can open a wound (20% of the hit per second for 4s)
    const duration = 4000 * (1 + (r.ailmentDuration + r.bleedDuration) / 100) + r.bleedDurationFlat;
    applyDot(mon, {
      kind: 'bleed',
      dps: ((bleedSeed * 20) / 100) * (1 + (r.bleedPct + r.ailmentPct + (d.dotInc ?? 0)) / 100) * (d.dotMore ?? 1) * (1 + mods.moreBleed / 100) * (mon.isBoss ? 1 + r.bleedBossMore / 100 : 1),
      remainingMs: duration,
      durationMs: duration,
      dealt: 0,
      gemId: def.id,
    }, r.woundmaker ? 8 : r.bleedStacks ? 2 : 1);
  }
  if (c.exerting && r.exertedBleeds > 0 && def.tags.includes('attack') && e.ailment?.kind !== 'bleed') applyDot(mon, makeAilment(d, nums, mon, bleedSeed, GEAR_BLEED), r.woundmaker ? 8 : r.bleedStacks ? 2 : 1);
  if (crit && r.critBleed && def.tags.includes('attack') && e.ailment?.kind !== 'bleed') applyDot(mon, makeAilment(d, nums, mon, bleedSeed, GEAR_BLEED), r.woundmaker ? 8 : r.bleedStacks ? 2 : 1);
  // Venom Volley: projectiles always poison
  if (r.venomVolley && isProjectileHit(d, def)) applyDot(mon, makeAilment(d, nums, mon, dealt, GEAR_POISON));
  // gear: a chance for any hit to poison. Wake: a Surge's chaos always does
  if ((wake && dealtBy.chaos > 0) || (c.asc.hawking && hasAscNode(s, 'falconer_talons')) || (r.poisonOnHit && chance(ctx.rng, r.poisonOnHit / 100))) applyDot(mon, makeAilment(d, nums, mon, dealt, GEAR_POISON));
  // chaos skills innate poison chance
  if (e.poisonChance && chance(ctx.rng, e.poisonChance)) applyDot(mon, makeAilment(d, nums, mon, dealt, GEAR_POISON));
  const scale = beforeMore > 0 ? dealt / beforeMore : 0;
  const coldIgnite = (r.wintersPyre && r.witchglassActive <= 0) ? monsterMitigation(mon, byType.cold * factor * glance, 'fire', (mon.curse?.resPen ?? 0) + treePen(d, 'fire')) * coldIgniteScale : 0;
  if (r.witchglassActive <= 0) {
    applyElementAilments(c, ctx, d, nums, mon, { phys: dealtBy.phys * scale, fire: dealtBy.fire * scale, cold: dealtBy.cold * scale, light: dealtBy.light * scale, chaos: 0 }, !!r.chillOnHit, wake, coldIgnite);
  }
  // Cryo-Shatter: critical strikes on chilled/frozen enemies trigger a cold explosion dealing 20% target max life
  if (crit && r.cryoShatter > 0 && (wasChilledOrFrozen || mon.chillMs > 0 || mon.frozenMs > 0)) {
    const shatterCells = new Set(areaCells('splash', mon.cell, 1));
    const shatterTargets = [mon, ...aliveMonsters(c).filter((m) => m !== mon && !shielded(m) && shatterCells.has(m.cell))];
    for (const m of shatterTargets) {
      if (m.life <= 0) continue;
      const shatterDmg = Math.max(1, Math.round(monsterMitigation(m, mon.maxLife * 0.2, 'cold', treePen(d, 'cold'))));
      damageMonster(s, m, shatterDmg);
      ctx.emit({ t: 'hit', target: 'monster', amount: shatterDmg, crit: true, dmgType: 'cold', monsterUid: m.uid });
      if (r.deathsDoor > 0 && m.life > 0 && m.life <= m.maxLife * 0.3) {
        c.dealt[c.dealt.length - 1] += Math.max(0, m.life);
        setMonsterLife(s, m, 0);
      }
    }
  }
  return dealt;
}

/** Stagger a boss needs to fill, more each time. */
export function staggerMax(mon: MonsterInstance): number {
  return STAGGER_FULL * STAGGER_GROWTH ** (mon.staggers ?? 0);
}

/** Cut a wind-up off, and it starts its wait over. */
function interruptCast(ctx: Ctx, mon: MonsterInstance, c?: CombatRuntime): void {
  if (mon.casting < 0) return;
  if (channeling(mon)) return breakChannel(ctx, mon, c);
  if (mon.castKind) mon.timers[mon.castKind] = mon.castKind === 'nova' ? BOSS_NOVA_EVERY_MS : BOSS_SLAM_EVERY_MS;
  mon.casting = -1;
  mon.castKind = null;
  ctx.emit({ t: 'interrupt', name: mon.name });
}

/** Fill a boss's Stagger. When it's full the boss reels: a long stun, and any wind-up is lost. */
function addStagger(ctx: Ctx, d: Derived, mon: MonsterInstance, amount: number, c?: CombatRuntime): void {
  mon.stagger = (mon.stagger ?? 0) + amount * (1 + (mon.curse?.stunTaken ?? 0) / 100);
  if (mon.stagger < staggerMax(mon)) return;
  mon.stagger = 0;
  mon.staggers = (mon.staggers ?? 0) + 1;
  mon.stunMs = Math.max(mon.stunMs, Math.min(BOSS_STAGGER_CAP_MS, BOSS_STAGGER_MS * (1 + d.raw.stunDuration / 100)));
  interruptCast(ctx, mon, c);
  ctx.emit({ t: 'bossPhase', name: mon.name, text: 'staggers under the weight!' });
}

/** Fire a Mark's burst when it reaches max stacks. Supports on the gem that laid it change the burst (src/data/gems.ts). */
/** How long a Mark lasts between hits. */
function markMs(d: Derived): number {
  return 6000 * (1 + d.raw.markDuration / 100);
}

/** Sevenfold Brand: the Marks a burst can leave behind, in turn. */
const MARK_GEMS = ACTIVE_GEMS.filter((g) => g.effect.markBurst && (g.effect.markBurst.damage[1] > 0 || g.effect.markBurst.weaponPct));
function nextMark(d: Derived, mark: NonNullable<MonsterInstance['mark']>): NonNullable<MonsterInstance['mark']> {
  const at = MARK_GEMS.findIndex((g) => g.effect.markKind === mark.kind);
  const gem = MARK_GEMS[(at + 1) % MARK_GEMS.length];
  return { ...mark, kind: gem.effect.markKind!, stacks: 1, maxStacks: gem.effect.markMaxStacks ?? 5, remainingMs: markMs(d), burst: gem.effect.markBurst!, dealt: undefined };
}

function fireMarkBurst(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance): void {
  const c = s.combat!;
  const mark = mon.mark!;
  const sp = new Set(mark.specials ?? []);
  const { damage, type, extraEffect } = mark.burst;
  const radius = sp.has('shatter_burst') ? Math.max(2, mark.burst.radius ?? 0) : mark.burst.radius;
  const [lo, hi] = damage;
  const scale = (1 + d.raw.markPct / 100) * (1 + d.raw.moreMark / 100);
  // a weapon's Mark bursts for a share of a weapon hit; that already carries its increases
  const weapon = mark.burst.weaponPct ? DAMAGE_TYPES.reduce((a, t) => a + (d.hit[t][0] + d.hit[t][1]) / 2, 0) * (mark.burst.weaponPct / 100) : 0;
  // what the hits that built it dealt joins any burst that deals damage of its own
  const built = hi > 0 || weapon > 0 ? ((mark.dealt ?? 0) * MARK_HIT_SHARE) / 100 : 0;
  const baseDmg = rInt(ctx.rng, lo, hi) * (mark.power ?? 1) * scale;
  const typM = type === 'phys' ? d.typeMult.phys : (d.typeMult[type as 'fire' | 'cold' | 'light' | 'chaos'] ?? 1);
  const cells = radius ? new Set(areaCells('splash', mon.cell, radius)) : null;
  const targets = cells ? [mon, ...aliveMonsters(c).filter((m) => m !== mon && cells.has(m.cell))] : [mon];
  const burst = baseDmg * typM + (weapon * (mark.power ?? 1) + built) * scale + markGain(d, mark);
  if (mark.kind === 'martyrdom_brand' && c.brandAbsorbed && mon.life > 0 && !shielded(mon) && d.raw.handsForgottenChoir <= 0) {
    thornsHit(s, ctx, d, mon, c.brandAbsorbed * BRAND_RETALIATION * scale);
    c.brandAbsorbed = 0;
  }
  for (const t of targets) {
    if (shielded(t) || (baseDmg <= 0 && burst <= 0) || (d.raw.wintersPyre && (type === 'fire' || type === 'light'))) continue;
    const resisted = secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(t, burst, type, treePen(d, type)))));
    damageMonster(s, t, resisted, false, type === 'chaos' ? 1 : 0);
    ctx.emit({ t: 'hit', target: 'monster', amount: resisted, dmgType: type, monsterUid: t.uid });
  }
  if (d.raw.markBurstSplash && burst > 0) markSplash(s, ctx, d, mon, burst, type);
  if (extraEffect === 'armourBreak') for (const t of targets) t.vulnMs = 4000;
  if (extraEffect === 'stun' || sp.has('shatter_burst')) for (const t of targets) t.stunMs = Math.max(t.stunMs, sp.has('shatter_burst') && !t.isBoss ? 2000 : 1000);
  if (!d.raw.wintersPyre && (extraEffect === 'ignite' || sp.has('flashpoint'))) {
    for (const t of targets) applyDot(t, { kind: 'ignite', dps: ((baseDmg * typM * 10) / 100) * dotScale(d), remainingMs: 5000, durationMs: 5000, dealt: 0, gemId: mark.kind });
  }
  if (extraEffect === 'poison') for (const t of targets) applyDot(t, { kind: 'poison', dps: ((baseDmg * 20) / 100) * dotScale(d), remainingMs: 4000, durationMs: 4000, dealt: 0, gemId: mark.kind });
  if (extraEffect === 'chaos_res_strip') for (const t of targets) t.res.chaos = Math.max(t.res.chaos - 20, -100);
  if (sp.has('corrosion')) for (const t of targets) shredChaos(t, 20, 4000);
  if (sp.has('nihil')) for (const t of targets) shredChaos(t, 15, 6000);
  // Execute: weakened enemies fall outright; anything tougher loses a tenth of the Life it's already missing
  if (sp.has('execute_mark')) {
    for (const t of targets) {
      if (shielded(t) || t.life <= 0) continue;
      if (!t.isBoss && t.life <= t.maxLife * EXECUTE_AT && d.raw.handsForgottenChoir <= 0) {
        c.dealt[c.dealt.length - 1] += t.life;
        ctx.emit({ t: 'hit', target: 'monster', amount: Math.round(t.life), dmgType: 'phys', monsterUid: t.uid });
        setMonsterLife(s, t, 0);
      } else if (d.raw.handsForgottenChoir <= 0) {
        const amount = secondaryHitDamage(d, Math.max(1, Math.round((t.maxLife - t.life) * EXECUTE_MISSING)));
        damageMonster(s, t, amount);
        ctx.emit({ t: 'hit', target: 'monster', amount, dmgType: 'phys', monsterUid: t.uid });
      }
    }
  }
  // Payback: the brand pays back half of its shield to the whole pack
  if (sp.has('payback') && c.shieldMax && d.raw.handsForgottenChoir <= 0) {
    for (const t of aliveMonsters(c)) {
      if (shielded(t)) continue;
      const amount = secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(t, c.shieldMax * PAYBACK_SHARE * d.typeMult.phys, 'phys'))));
      damageMonster(s, t, amount);
      ctx.emit({ t: 'hit', target: 'monster', amount, dmgType: 'phys', monsterUid: t.uid });
    }
  }
}

/** A blow on every enemy that isn't one of your hits, through their defences. */
function strikeAll(s: GameState, ctx: Ctx, d: Derived, raw: number, type: DamageType): void {
  if (raw < 1 || d.raw.handsForgottenChoir > 0 || (d.raw.wintersPyre && (type === 'fire' || type === 'light'))) return;
  for (const m of aliveMonsters(s.combat!)) {
    if (shielded(m)) continue;
    const amount = secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(m, raw, type, treePen(d, type)))));
    damageMonster(s, m, amount, false, type === 'chaos' ? 1 : 0);
    ctx.emit({ t: 'hit', target: 'monster', amount, dmgType: type, monsterUid: m.uid });
  }
}

/** Martyrdom Brand: what its shield soaks brands the attacker, and the fifth brand pays it back. */
function brandSoak(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, absorbed: number): void {
  const c = s.combat!;
  if (absorbed <= 0 || mon.life <= 0 || !c.buffs.some((b) => b.id === 'martyrdom_brand')) return;
  c.brandAbsorbed = (c.brandAbsorbed ?? 0) + absorbed;
  if (mon.mark) {
    mon.mark.stacks += 1;
    mon.mark.remainingMs = markMs(d);
  } else {
    const brand = s.skillBar.find((g) => g?.gemId === 'martyrdom_brand');
    const nums = brand && skillNumbers(d, brand);
    mon.mark = {
      kind: 'martyrdom_brand',
      stacks: 1,
      maxStacks: nums?.def.effect.markMaxStacks ?? 5,
      remainingMs: markMs(d),
      burst: { damage: [0, 0], type: 'phys' },
      specials: nums?.mods.specials.size ? [...nums.mods.specials] : undefined,
    };
  }
  if (mon.mark.stacks < mon.mark.maxStacks) return;
  fireMarkBurst(s, ctx, d, mon);
  mon.mark = undefined;
}

// ---------- Maps support effects: the `special` of a support gem in src/data/gems.ts ----------

/** Execute: a non-boss at or under this share of Life dies to the burst; anything else loses this share of its missing Life. */
export const EXECUTE_AT = 0.2;
export const EXECUTE_MISSING = 0.1;
/** Payback: the Martyrdom Brand burst deals this share of the brand's shield to every enemy */
export const PAYBACK_SHARE = 0.5;
/** Endless Dread: Doom reaches this high, and each point past the usual 20 makes the burst this much stronger */
export const ENDLESS_DOOM_MAX = 30;
export const ENDLESS_DOOM_PER_POINT = 0.5;
/** a Mark's burst gains this % of what your hits dealt to the enemy while it was Marked */
export const MARK_HIT_SHARE = 20;
/** a Doom burst deals this % more per gem level of the skill that set it off */
export const DOOM_PER_LEVEL = 6;
/** Hair Trigger can refill Exertion from a crit at most this often */
export const HAIR_TRIGGER_MS = 1000;

/** Corrosion, Corruptor, Nihil: take chaos resistance away for a while. The strongest holds; the timer refreshes. */
function shredChaos(mon: MonsterInstance, pct: number, ms: number): void {
  if ((mon.chaosShredMs ?? 0) <= 0) mon.chaosShred = 0;
  mon.chaosShred = Math.max(mon.chaosShred ?? 0, pct);
  mon.chaosShredMs = Math.max(mon.chaosShredMs ?? 0, ms);
}

/** Whether a usable skill on the bar carries this support special (effects that work "while it's on the bar"). */
function barHas(s: GameState, d: Derived, special: string): boolean {
  return s.skillBar.some((g) => g?.supports.some((x) => x && gemReqLevel(x.supportId) <= d.combatLevel && supportGemDef(x.supportId).mods.special === special));
}

/** Doom: add to an enemy's meter. Full, it bursts for chaos damage. `specials` are the supports of the skill adding it. */
function addDoom(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, amount: number, specials: Set<string>, spread = true, hitDealt = 0, level = 1): void {
  if (mon.life <= 0 || amount <= 0 || shielded(mon)) return;
  const max = doomMax(specials);
  mon.doomDecayMs = 0;
  storeDoom(mon, hitDealt);
  mon.doom = Math.min(max, (mon.doom ?? 0) + amount * (1 + d.raw.doomRate / 100));
  if (mon.doom >= max) burstDoom(s, ctx, d, mon, specials, spread, 1 + ENDLESS_DOOM_PER_POINT * (max - 20), level);
}

function doomMax(specials: Set<string>): number {
  return specials.has('endless_dread') ? ENDLESS_DOOM_MAX : 20;
}

/** The Doom on an enemy bursts, whatever its meter holds. `level` is the gem's that set it off. */
function burstDoom(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, specials: Set<string>, spread: boolean, power: number, level: number): void {
  const c = s.combat!;
  recordManaSpent(s, d.maxMana * DOOM_MANA);
  const max = doomMax(specials);
  const burstDmg = doomBurst(d, mon, (50 + mon.level * 3) * (1 + (DOOM_PER_LEVEL / 100) * (level - 1)) * power * (1 + d.raw.doomPct / 100), 1 + d.raw.doomPct / 100);
  const dealt = secondaryHitDamage(d, monsterMitigation(mon, burstDmg, 'chaos', treePen(d, 'chaos')));
  damageMonster(s, mon, dealt, false, 1);
  ctx.emit({ t: 'hit', target: 'monster', amount: Math.round(dealt), dmgType: 'chaos', monsterUid: mon.uid });
  // Void Hunger: sometimes the meter stays all but full, so the next Doom bursts it again
  // Inevitable: the meter halves instead of emptying
  const held = mon.doom ?? 0;
  mon.doom = specials.has('void_hunger') && chance(ctx.rng, 0.3) ? Math.min(max - 1, held) : d.raw.doomHalf ? held / 2 : 0;
  // what's left of the meter keeps its share of what the hits dealt
  if (mon.doomDealt) mon.doomDealt *= held ? mon.doom / held : 0;
  // The Patient Bell: the whole ring hears it
  if (d.raw.doomRing > 0) {
    for (const m of aliveMonsters(c)) {
      if (m === mon || shielded(m) || cellRing(m.cell) !== cellRing(mon.cell)) continue;
      const toll = secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(m, (burstDmg * d.raw.doomRing) / 100, 'chaos', treePen(d, 'chaos')))));
      damageMonster(s, m, toll, false, 1);
      ctx.emit({ t: 'hit', target: 'monster', amount: toll, dmgType: 'chaos', monsterUid: m.uid });
    }
  }
  if (specials.has('doom_echo')) {
    for (const m of aliveMonsters(c)) {
      if (m === mon || shielded(m)) continue;
      const echo = secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(m, burstDmg * 0.3, 'chaos', treePen(d, 'chaos')))));
      damageMonster(s, m, echo, false, 1);
      ctx.emit({ t: 'hit', target: 'monster', amount: echo, dmgType: 'chaos', monsterUid: m.uid });
    }
  }
  if (spread && specials.has('cascade')) {
    const near = new Set(areaCells('splash', mon.cell, 1));
    for (const m of aliveMonsters(c)) if (m !== mon && near.has(m.cell)) addDoom(s, ctx, d, m, 2, specials, false);
  }
}

/** A skill's hit (not a minion's or totem's) took this enemy's last Life. */
function creditKill(s: GameState, nums: SkillNumbers): void {
  const c = s.combat!;
  const { mods } = nums;
  if (mods.specials.has('cascading_force') && c.exerting) c.exertion = Math.min(5, (c.exertion ?? 0) + 2);
  // (a storm's strikes keep their own time, so a kill by one doesn't call another; nor does a returning arrow's)
  if (mods.specials.has('chain_reaction') && !c.chainFiring && !c.returningArrow && !nums.def.effect.storm && !nums.def.effect.minion) c.chainFire = nums.def.id;
  if (mods.specials.has('momentum_surge')) {
    const prev = c.buffs.find((b) => b.id === 'momentum_surge');
    const stacks = Math.min(SURGE_STACKS, (prev?.stacks ?? 0) + 1);
    c.buffs = c.buffs.filter((b) => b !== prev);
    c.buffs.push({ id: 'momentum_surge', source: 'skill', remainingMs: SURGE_STACK_MS, durationMs: SURGE_STACK_MS, stacks, stats: { attackSpeedPct: SURGE_SPEED * stacks, castSpeedPct: SURGE_SPEED * stacks } });
  }
  if (mods.specials.has('slaughter')) {
    const prev = c.buffs.find((b) => b.id === 'slaughter');
    const stacks = Math.min(10, (prev?.stacks ?? 0) + 1);
    c.buffs = c.buffs.filter((b) => b !== prev);
    c.buffs.push({ id: 'slaughter', source: 'skill', remainingMs: 3000, durationMs: 3000, stacks, moreDamage: 2 * stacks });
  }
}

/**
 * Totems: each attacks the nearest enemy on its own timer, with its gem's poison and the supports it was placed with.
 * A totem whose time is up (or that Totem Vanguard's taunt wore down) ends.
 */
function totemStep(s: GameState, ctx: Ctx, d: Derived, dt: number): void {
  const c = s.combat!;
  c.exerting = false;
  const alive = aliveMonsters(c);
  const ended: NonNullable<CombatRuntime['totems']> = [];
  c.totems = c.totems!.filter((t) => {
    t.remainingMs -= dt;
    if (t.tauntMs) t.tauntMs = Math.max(0, t.tauntMs - dt);
    if (t.life > 0 && t.remainingMs > 0) return true;
    ended.push(t);
    return false;
  });
  for (const t of ended) totemEnds(s, ctx, d, t);
  // Resounding Cry: those warcries' more damage carries over to totems
  const resounding = 1 + c.buffs.reduce((a, b) => a + (b.resounding ? (b.moreDamage ?? 0) : 0), 0) / 100;
  for (const totem of c.totems) {
    totem.nextAttackMs -= dt;
    if (totem.nextAttackMs > 0) continue;
    const target = alive[0];
    if (!target) { totem.nextAttackMs = 1000; continue; }
    const nums = callerNumbers(s, d, totem.gemId);
    if (!nums) { totem.life = 0; continue; }
    const sp = new Set(totem.specials ?? []);
    const e = nums.def.effect;
    const totemEff = 0.6 * (1 + d.raw.totemPct / 100) * (1 + d.raw.moreTotem / 100) * oneSkillMore(s, d) * supportMoreNow(s, c, d, nums);
    const pct = e.weaponPct ? weaponPctAt(nums.def, nums.level) / 100 : 0;
    const [lo, hi] = e.weaponPct
      ? [Math.max(1, Math.round(d.hit.phys[0] * pct)), Math.max(1, Math.round(d.hit.phys[1] * pct))]
      : spellBaseAt(nums.def, nums.level);
    const type: DamageType = (e.type ?? (e.weaponPct ? 'phys' : 'fire')) as DamageType;
    // (weapon damage already carries the tree's increases of every kind)
    const typMult = type === 'phys' ? (e.weaponPct ? 1 : d.typeMult.phys) : (d.typeMult[type as 'fire' | 'cold' | 'light' | 'chaos'] ?? 1);
    // Long Siege: the shot carries on to the next enemy
    const targets = sp.has('long_siege') && alive[1] ? [target, alive[1]] : [e.totemAlternates && totem.second && alive[1] ? alive[1] : target];
    if (e.totemAlternates) totem.second = !totem.second;
    for (const m of targets) {
      if (m.life <= 0 || shielded(m) || (d.raw.wintersPyre && (type === 'fire' || type === 'light'))) continue;
      const tBase = rInt(ctx.rng, lo, hi) * totemEff * typMult * resounding;
      const full = totemHit(ctx, d, nums, m, tBase, type, totemEff * resounding);
      const tDmg = secondaryHitDamage(d, Math.max(1, Math.round(full.amount)));
      damageMonster(s, m, tDmg, false, full.chaosShare);
      ctx.emit({ t: 'hit', target: 'monster', gemId: totem.gemId, amount: tDmg, crit: full.crit || undefined, dmgType: type, monsterUid: m.uid });
      if (mechanicOf(s) === 'martyr' && (type === 'fire' || type === 'cold' || type === 'light')) martyrFill(s, ctx, d, fervorThreshold(d) * ELEMENT_FERVOR);
      // Void Totem: some hits drain the target, and feed you
      if (totem.gemId === 'void_totem' && m.life > 0 && chance(ctx.rng, VOID_DRAIN_CHANCE)) {
        const drain = secondaryHitDamage(d, Math.max(1, Math.round(m.life * VOID_DRAIN * (m.isBoss ? 0.2 : 1))));
        damageMonster(s, m, drain, false, 1);
        ctx.emit({ t: 'hit', target: 'monster', amount: drain, dmgType: 'chaos', monsterUid: m.uid });
        s.life = Math.min(d.maxLife, s.life + Math.min(drain, d.maxLife * 0.02));
      }
      // its gem's poison (Venom Totem: twice) and chaos poison chance
      if (e.ailment?.kind === 'poison') for (let i = 0; i < (sp.has('venom_totem') ? 2 : 1); i++) applyDot(m, makeAilment(d, nums, m, tDmg, e.ailment));
      if (e.poisonChance && chance(ctx.rng, e.poisonChance)) applyDot(m, makeAilment(d, nums, m, tDmg, GEAR_POISON));
      if (nums.mods.poisonChance && chance(ctx.rng, nums.mods.poisonChance / 100)) applyDot(m, makeAilment(d, nums, m, tDmg, GEAR_POISON));
      if (sp.has('corruptor')) shredChaos(m, 15, 4000);
      if (!d.raw.wintersPyre && sp.has('pyre_totem')) layGround(c.ground, m.cell, 'burning', tDmg * 0.25 * dotScale(d), 3000);
      // Soul Siphon: some hits drain Life and Mana back to you
      if (sp.has('soul_siphon') && chance(ctx.rng, 0.4)) {
        s.life = Math.min(d.maxLife, s.life + d.maxLife * 0.02);
        gainMana(s, d, d.maxMana * 0.02);
      }
      if (sp.has('battle_totem') && m.life <= 0 && mechanicOf(s) === 'rage') gainMeter(s, d, 1);
    }
    totem.nextAttackMs = (e.totemAttackMs ?? 1500) / (1 + d.raw.totemSpeedPct / 100);
  }
}

/** A totem's time ran out or it was destroyed: Blizzard Totem explodes, Cascading Totems puts up one replacement. */
function totemEnds(s: GameState, ctx: Ctx, d: Derived, totem: NonNullable<CombatRuntime['totems']>[number]): void {
  const c = s.combat!;
  const sp = new Set(totem.specials ?? []);
  const nums = callerNumbers(s, d, totem.gemId);
  if (!nums) return;
  if (sp.has('blizzard_totem')) {
    const [lo, hi] = nums.def.effect.base ?? [5, 10];
    for (const m of aliveMonsters(c)) {
      if (shielded(m)) continue;
      const amount = secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(m, rInt(ctx.rng, lo, hi) * 4 * d.typeMult.cold, 'cold', treePen(d, 'cold')))));
      damageMonster(s, m, amount);
      ctx.emit({ t: 'hit', target: 'monster', amount, dmgType: 'cold', monsterUid: m.uid });
      if (!d.raw.wintersPyre) m.chillMs = Math.max(m.chillMs, CHILL_MS);
    }
  }
  if (sp.has('cascading_totems') && !totem.replacement) {
    const life = Math.round(totem.maxLife / 2);
    (c.totems ??= []).push({ ...totem, life, maxLife: life, remainingMs: (nums.def.effect.totemDurationMs ?? 20000) / 2, nextAttackMs: 0, tauntMs: 0, replacement: true });
  }
}

/** Follow Through: what a killing blow had to spare lands on the nearest enemy. */
function carryOverkill(s: GameState, ctx: Ctx, mon: MonsterInstance): void {
  const next = chainFrom(mon, aliveMonsters(s.combat!).filter((m) => !shielded(m)), 1)[1];
  if (!next) return;
  damageMonster(s, next, -mon.life, false, 0, true);
  ctx.emit({ t: 'hit', target: 'monster', amount: Math.round(-mon.life), dmgType: 'phys', monsterUid: next.uid });
}

/** Transfusion: the rest of the target's bleed lands now, and part of it comes back to you. */
function consumeBleed(s: GameState, ctx: Ctx, d: Derived, nums: SkillNumbers, mon: MonsterInstance): void {
  const bleed = mon.dots.find((x) => x.kind === 'bleed');
  if (!bleed || shielded(mon)) return;
  mon.dots = mon.dots.filter((x) => x !== bleed);
  const left = (bleedDps(mon, bleed) * bleed.remainingMs) / 1000;
  damageMonster(s, mon, left);
  ctx.emit({ t: 'hit', target: 'monster', amount: Math.round(left), dmgType: 'phys', dot: true, monsterUid: mon.uid });
  const back = Math.min((left * nums.def.effect.consumeBleed!) / 100, d.maxLife * TRANSFUSION_CAP);
  s.life = Math.min(d.maxLife, s.life + back);
  if (nums.mods.specials.has('communion')) gainMana(s, d, back);
}

/** Everything using a skill costs: mana or Life, the cooldown and what your class and ascendancy do on a use. */
function paySkill(s: GameState, ctx: Ctx, d: Derived, slot: number, nums: SkillNumbers, manual: boolean): void {
  const c = s.combat!;
  const { def, mods } = nums;
  const r = d.raw;
  const cost = skillCost(s, d, nums);
  if (nums.manaMode === 'empower' && (cost || !nums.manaCost || r.overclock || s.mana >= nums.manaCost)) mods.moreDamage += EMPOWER_DAMAGE;
  if (nums.manaMode === 'generate') s.mana = Math.min(d.maxMana, s.mana + MELEE_MANA);
  if (surgeWaiting(s, d, nums)) startSurge(s, ctx, d);
  // Overclock: no costs, and cooldowns at the minimum
  if (!r.overclock) {
    if (r.bloodPact) s.life -= cost;
    else {
      s.mana -= cost;
      recordManaSpent(s, cost);
    }
    if (nums.lifeCost) {
      s.life = Math.max(1, s.life - nums.lifeCost);
      if (mods.specials.has('tithe')) c.heals.push({ resource: 'life', perMs: (nums.lifeCost * TITHE_SHARE) / TITHE_MS, remainingMs: TITHE_MS });
    }
  }
  const lifePaid = r.overclock ? 0 : nums.lifeCost + (r.bloodPact ? cost : 0);
  treePaid(c, d, nums, lifePaid);
  // a Templar's Life costs fill Fervor; Scourge: as self-harm does
  if (lifePaid > 0) {
    const scourge = hasAscNode(s, 'flagellant_scourge');
    martyrFill(s, ctx, d, lifePaid * (scourge ? SELF_HARM_FERVOR : 1), scourge ? SCOURGE_DAMAGE : 1);
  }
  c.manaFrac = manaFraction(s, d);
  if (slot >= 0) c.cooldowns[slot] = Math.max(MIN_COOLDOWN_MS, nums.cooldownMs);
  if (slot >= 0 && ascendancyOf(s) === 'flagellant') selfHarm(s, ctx, d);
  if (mechanicOf(s) === 'rage' && def.id === 'war_cry') gainMeter(s, d, 10);
  if (slot >= 0) ctx.emit({ t: 'skill', slot, gemId: def.id, manual });
}

/** Wellspring: Overflow is spent, and the spell paying for it Surges when it lands. */
function startSurge(s: GameState, ctx: Ctx, d: Derived): void {
  const c = s.combat!;
  c.mech = d.raw.wellspringCascade > 0 ? c.mech / 2 : 0;
  c.asc.surging = true;
  if (hasAscNode(s, 'wellspring_springward')) s.es = Math.min(d.maxEs, s.es + d.maxMana * SPRINGWARD_ES);
  ctx.emit({ t: 'info', text: 'Surge!', tone: 'good' });
}

/** A heavy skill paid when it started winding up, so `paid` skips that when it lands. */
function performSkill(s: GameState, ctx: Ctx, d: Derived, slot: number, nums: SkillNumbers, manual: boolean, aimed?: MonsterInstance, aimRule?: SkillAim, paid = false): void {
  const c = s.combat!;
  const { def, mods, level } = nums;
  const e = def.effect;
  const r = d.raw;
  c.using = def.id;
  noteUse(c, def.id);
  c.closingUid = undefined;
  c.lastPlayerStyle = def.tags.includes('spell') ? 'spell' : def.tags.includes('projectile') || (d.ranged && !def.tags.includes('melee')) ? 'projectile' : 'melee';
  c.skillCount = (c.skillCount ?? 0) + 1;
  // Steel Tempest: every 5th attack
  if (r.steelTempest && def.tags.includes('attack')) {
    c.attackCount = (c.attackCount ?? 0) + 1;
    tempestGem = c.attackCount % 5 === 0 ? def.id : null;
  }
  if (!paid) paySkill(s, ctx, d, slot, nums, manual);
  if (r.exileEcho > 0 && c.skillCount % 5 === 0) {
    const echoRaw = (20 + d.combatLevel * 4) * (r.exileEcho / 100) * d.physMult;
    for (const m of aliveMonsters(c).filter((x) => !shielded(x))) {
      const amount = secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(m, echoRaw, 'phys'))));
      damageMonster(s, m, amount);
      ctx.emit({ t: 'hit', target: 'monster', amount, dmgType: 'phys', monsterUid: m.uid });
    }
  }

  // utility effects
  if (e.blocks) {
    c.blocks = Math.max(c.blocks, e.blocks + r.extraBlocks + (def.id === 'parry' ? r.parryBlocks : 0));
    c.retaliate = mods.specials.has('retaliate');
    c.counterweight = mods.specials.has('counterweight');
  }
  if (e.restoreManaPct) gainMana(s, d, (d.maxMana * e.restoreManaPct) / 100);
  if (def.id === 'meditate') {
    if (r.meditateEs) s.es = Math.min(d.maxEs, s.es + (d.maxEs * r.meditateEs) / 100);
    if (mods.specials.has('clarity')) {
      c.buffs = c.buffs.filter((b) => b.id !== 'clarity');
      c.buffs.push({ id: 'clarity', source: 'skill', remainingMs: 4000, durationMs: 4000, stats: { manaCostReduction: 30 } });
    }
  }
  if (e.evadeMs) {
    c.evadeMs = e.evadeMs * nums.durationMult + (def.id === 'smoke_step' ? r.smokeExtra : 0);
    if (mods.specials.has('ambush')) c.ambush = true;
  }
  if (e.shieldPct) {
    // one shield at a time: a new one takes over from the old, whose timer would otherwise end it
    c.buffs = c.buffs.filter((b) => !(b.source === 'skill' && SHIELD_SKILLS.includes(b.id)));
    if (c.shield > 0) rampartEnd(c, d);
    c.shield = ((d.maxLife + (e.shieldEs ? d.maxEs : 0)) * e.shieldPct * (1 + 0.03 * (level - 1)) * (1 + r.shieldEffect / 100) * (1 + mods.shieldMore / 100)) / 100;
    c.shieldMax = c.shield;
    if (def.id === 'martyrdom_brand') c.brandAbsorbed = 0;
    c.glacial =mods.specials.has('glacial');
    c.barbedWard = mods.specials.has('barbedward') ? nums.lifeCost * BARBED_WARD_RETURN : undefined;
    c.recoil = mods.specials.has('recoil') || undefined;
    c.radiance = mods.specials.has('radiance') ? c.shield * RADIANCE_SHARE : undefined;
    c.holdShield = mods.specials.has('eternal') || undefined;
    c.chaosAbsorb = mods.chaosAbsorb || undefined;
  }
  if (r.rotation) rotate(c, def.id);
  if (mods.specials.has('thin_ward')) {
    c.shield = Math.max(c.shield, d.maxLife * THIN_WARD * (1 + r.shieldEffect / 100));
    c.shieldMax = Math.max(c.shieldMax, c.shield);
  }
  if (mods.specials.has('bristling')) {
    c.buffs = c.buffs.filter((b) => b.id !== 'bristling');
    c.buffs.push({ id: 'bristling', source: 'skill', remainingMs: BRISTLING_MS, durationMs: BRISTLING_MS, stats: { forgeThorns: BRISTLING_PCT } });
  }
  if (def.role === 'guard') {
    if (r.guardEcho) c.guardEcho = true;
    c.ground = stepOutOfGround(c.ground);
    thaw(c);
    // Stand Fast: raising your guard counts as a block
    if (hasAscNode(s, 'vanguard_stand_fast')) {
      standFast(c);
      const front = aliveMonsters(c).find((m) => !shielded(m) && cellRing(m.cell) <= 1);
      if (front) riposte(s, ctx, d, front, 'block');
    }
    if (r.afterGuardDamage) c.empowered = true;
    if (r.guardArmourPct) {
      c.buffs = c.buffs.filter((b) => b.id !== 'guard_armour');
      c.buffs.push({ id: 'guard_armour', source: 'skill', remainingMs: 3000, durationMs: 3000, stats: { armourPct: r.guardArmourPct } });
    }
  }
  if (def.id === 'war_cry' && r.warCryHeal) s.life = Math.min(d.maxLife, s.life + (d.maxLife * r.warCryHeal) / 100);

  // Maps mechanics: warcry scaling, exertion check, mark application, totem placement
  let warcryScale = 1;
  if (e.warcry && e.warcryScaling) {
    // tougher enemies count as several, so a warcry still matters against a lone boss
    // (Hold the Line: the ones next to you count twice)
    const holdLine = hasAscNode(s, 'anvil_hold_the_line');
    const weight = aliveMonsters(c).reduce((sum, m) => sum + WARCRY_WEIGHT[m.isBoss ? 'unique' : m.rarity] * (holdLine && cellRing(m.cell) <= 1 ? 2 : 1), 0);
    // Powerful Voice: every enemy counts twice
    warcryScale = Math.max(1, Math.min(e.warcryScaling.maxEnemies, weight * (mods.specials.has('powerful_voice') ? 2 : 1))) + warcryExtra(c, d);
  }
  // a Warrior's Warcries raise Rage by how many hear them
  if (e.warcry && mechanicOf(s) === 'rage') gainMeter(s, d, warcryScale);
  // War Drum: Rage for every enemy within two rings
  if (mods.specials.has('war_drum') && mechanicOf(s) === 'rage') gainMeter(s, d, 8 * warDrumCount(c, d));
  // Exertion: when skill is exertion-tagged and exertion is full, it fires Exerted (its hits read c.exerting)
  // Sure Thing: the first Quickdraw on an enemy comes Exerted, and costs no Exertion
  const sureThing = r.quickdrawFirst > 0 && def.id === 'quickdraw' && !!aimed && !aimed.quickdrawn;
  if (sureThing) aimed!.quickdrawn = true;
  const exerted = !!e.exertion && ((c.exertion ?? 0) >= 5 || sureThing);
  c.exerting = exerted;
  if (exerted) {
    if (!sureThing) c.exertion = Math.max(mods.specials.has('overcharge') ? 2 : 0, exertionFloor(d));
    if (aimed && !shielded(aimed)) riposte(s, ctx, d, aimed, 'blood');
    if (mods.specials.has('exerted_momentum')) {
      if (mechanicOf(s) === 'momentum') gainMeter(s, d, 3);
      if (mechanicOf(s) === 'rage') gainMeter(s, d, 2);
    }
    if (mods.specials.has('dark_drain')) s.life = Math.min(d.maxLife, s.life + d.maxLife * 0.08);
  }
  // Mark application: set the mark on the aimed target (or first alive monster)
  if (e.markKind && e.markBurst) {
    const markTarget = aimed ?? aliveMonsters(c)[0];
    // an area's Mark lands on everything in it
    const marked = new Set(markTarget && e.area && !e.curse ? facetedAreaCells(nums, e.area, markTarget.cell, e.radius) : []);
    for (const m of markTarget ? [markTarget, ...aliveMonsters(c).filter((x) => x !== markTarget && marked.has(x.cell))] : []) {
      // using the skill again keeps what's built, and a curse's empty Mark leaves a real one alone
      if (m.mark && (m.mark.kind === e.markKind || e.curse)) {
        m.mark.remainingMs = markMs(d);
        continue;
      }
      m.mark = {
        kind: e.markKind,
        stacks: 1,
        maxStacks: e.markMaxStacks ?? 5,
        remainingMs: markMs(d),
        burst: e.markBurst,
        power: e.weaponPct ? weaponPctAt(def, level) / e.weaponPct : e.base ? spellBaseAt(def, level)[1] / e.base[1] : undefined,
        specials: mods.specials.size ? [...mods.specials] : undefined,
      };
    }
  }
  // Mass Doom: every enemy in the fight takes a point of Doom
  if (mods.specials.has('mass_doom')) for (const m of aliveMonsters(c)) addDoom(s, ctx, d, m, 1, mods.specials);
  // Totem placement
  if (e.totem) {
    const totemLife = Math.round((300 + d.combatLevel * 10) * (1 + r.totemLifePct / 100));
    const totems = (c.totems ??= []);
    const maxTotems = 1 + r.totemMax + (mods.specials.has('twin_totems') || totems.some((t) => t.specials?.includes('twin_totems')) ? 1 : 0);
    const totemMs = (e.totemDurationMs ?? 20000) * (1 + r.totemDuration / 100);
    const spawns = r.handsForgottenChoir > 0 ? 2 : 1;
    for (let i = 0; i < spawns; i++) {
      while (totems.length >= maxTotems) {
        const removed = totems.shift()!;
        totemEnds(s, ctx, d, removed);
      }
      totems.push({
        gemId: def.id,
        life: totemLife,
        maxLife: totemLife,
        remainingMs: totemMs,
        nextAttackMs: e.totemAttackMs ?? 1500,
        specials: mods.specials.size ? [...mods.specials] : undefined,
        // Ancestral Bond: it taunts for as long as it stands
        tauntMs: r.totemTaunt ? totemMs : mods.specials.has('totem_vanguard') ? 4000 : undefined,
      });
    }
  }
  // Rally the Fallen: a healing warcry also restores 1% Life per recent corpse, up to 10%
  if (mods.specials.has('rally_fallen') && e.warcry && e.warcryScaling?.perEnemy && 'lifeRegenPct' in e.warcryScaling.perEnemy) {
    s.life = Math.min(d.maxLife, s.life + (d.maxLife * Math.min(10, c.corpses ?? 0)) / 100);
  }

  if (e.buff) {
    const dur = e.buff.durationMs * nums.durationMult + (def.role === 'buff' ? r.buffDurationFlat : 0);
    // a stacking buff gains a stack with each use, up to its most, and every stack's duration starts over
    const prev = c.buffs.find((b) => b.source === 'skill' && b.id === def.id);
    const stacks = e.buff.maxStacks ? Math.min(e.buff.maxStacks, (prev?.stacks ?? 0) + 1) : undefined;
    const facetEffect = 1 + (nums.facets?.defence ?? 0) / 100;
    const own = Object.fromEntries(Object.entries(e.buff.stats ?? {}).map(([k, v]) => [k, v * (stacks ?? 1) * facetEffect]));
    c.buffs = c.buffs.filter((b) => !(b.source === 'skill' && b.id === def.id));
    c.buffs.push({
      id: def.id,
      source: 'skill',
      remainingMs: dur,
      durationMs: dur,
      stacks,
      stats: {
        ...own,
        ...(mods.specials.has('galerider') && { cooldownRecovery: 25 }),
        ...(mods.specials.has('overflow') && { manaCostReduction: 25 }),
        ...(mods.specials.has('bloodoath') && { lifeLeech: 3 }),
        ...(mods.specials.has('immovable') && { stunDuration: 50 }),
        ...(mods.specials.has('pack_rush') && { evasionPct: (own.evasionPct ?? 0) + 20 }),
        // Dark Communion: 1% chaos resistance per point of Doom on the most Doomed enemy
        ...(mods.specials.has('dark_communion') && { chaosRes: (own.chaosRes ?? 0) + Math.max(0, ...aliveMonsters(c).map((m) => m.doom ?? 0)) }),
      },
      resounding: mods.specials.has('resounding_cry') || undefined,
      warcry: !!e.warcry || undefined,
      poisonChance: mods.specials.has('void_voice') ? 20 : undefined,
      carnage: mods.specials.has('carnage') || undefined,
      rattle: e.deathBurstPct ? e.deathBurstPct * warcryScale * (1 + r.warcryEffect / 100) : undefined,
      spellChaos: e.spellChaosChance ? Math.min(e.spellChaosChance * e.warcryScaling!.maxEnemies, e.spellChaosChance * warcryScale * (1 + r.warcryEffect / 100)) : undefined,
      outpace: e.buff.outpace,
      moreDamage: e.buff.moreDamage ? (e.buff.moreDamage + (level - 1)) * (stacks ?? 1) * warcryScale * facetEffect : undefined,
      regenPct: (e.buff.regenPct ?? 0) * facetEffect + (mods.specials.has('rally') ? 2 : 0) || undefined,
      esRegenPct: mods.specials.has('holyground') ? 1 : undefined,
      extendMaxMs: mods.specials.has('bloodfrenzy') ? 12000 : undefined,
    });
    // warcry stat scaling (attack speed, etc.)
    if (e.warcry && e.warcryScaling && warcryScale > 1) {
      const scaledBuf = c.buffs[c.buffs.length - 1];
      if (scaledBuf.stats && e.warcryScaling.perEnemy) {
        for (const [k, v] of Object.entries(e.warcryScaling.perEnemy)) {
          (scaledBuf.stats as Record<string, number>)[k] = ((scaledBuf.stats as Record<string, number>)[k] ?? 0) + (v as number) * (warcryScale - 1);
        }
      }
      if (e.warcryScaling.moreDamagePerEnemy && scaledBuf.moreDamage != null) {
        scaledBuf.moreDamage += e.warcryScaling.moreDamagePerEnemy * (warcryScale - 1);
      }
    }
    // increased Warcry Effect from the tree strengthens everything the buff grants
    if (e.warcry && r.warcryEffect) {
      const buf = c.buffs[c.buffs.length - 1];
      const f = 1 + r.warcryEffect / 100;
      if (buf.stats) for (const k of Object.keys(buf.stats)) (buf.stats as Record<string, number>)[k] *= f;
      if (buf.moreDamage != null) buf.moreDamage *= f;
    }
  }
  // warcry life recovery (Rallying Cry etc.) — outside buff block so it fires even without a buff
  if (e.warcry && e.warcryScaling?.perEnemy && 'lifeRegenPct' in e.warcryScaling.perEnemy) {
    const pct = (e.warcryScaling.perEnemy.lifeRegenPct ?? 0) * warcryScale;
    s.life = Math.min(d.maxLife, s.life + (d.maxLife * pct) / 100);
  }
  const shoved = e.knockback && r.ringMove ? ringSpots(c.monsters) : undefined;
  if (e.knockback && knockBack(c.monsters, army(c))) ctx.emit({ t: 'area', gemId: def.id, cells: areaCells('nova', 0, 1) });
  if (shoved) ringMoved(s, ctx, d, shoved);
  if (e.interrupts) {
    for (const m of aliveMonsters(c)) {
      if (m.casting < 0) continue;
      interruptCast(ctx, m, c);
      if (mods.specials.has('rally')) m.stunMs = Math.max(m.stunMs, 1000);
    }
  }

  if (e.stepOut) stepOut(s, ctx, mods.specials.has('surefoot'));
  if (e.charge && aimed && !aimed.isBoss) while (cellRing(aimed.cell) > 1 && pullCloser(c.monsters, aimed, army(c)));
  if (mods.specials.has('hitfade')) c.evadeMs = Math.max(c.evadeMs, 1500);
  if (mods.specials.has('feignedretreat')) c.counterweightMore = Math.max(c.counterweightMore ?? 0, 40);
  if (e.curse) curseEnemies(s, ctx, d, nums, aimed);

  // Flurry ramps attack speed on consecutive Twin Strikes
  if (def.id === 'twin_strike' && mods.specials.has('flurry')) c.flurryStacks = Math.min(5, c.flurryStacks + 1);
  else c.flurryStacks = 0;

  if (mods.specials.has('deeptoll')) for (const x of army(c)) x.life = Math.min(x.maxLife, x.life + x.maxLife * DEEP_TOLL_HEAL);
  if (e.minion) return callMinions(s, ctx, d, nums, aimed);
  if (e.storm) return raiseStorm(s, ctx, nums, aimed);
  if (!e.weaponPct && !e.base) return;
  if (e.decree) callSpells(s, ctx, d, nums);
  if (def.tags.includes('attack')) stormsAnswer(s, ctx, d);

  let passes = 1 + mods.repeats;
  if (def.tags.includes('spell') && r.blueprintRuin > 0) {
    c.spellCount = (c.spellCount ?? 0) + 1;
    c.buffs = c.buffs.filter((b) => b.id !== 'blueprint_ruin');
    c.buffs.push({ id: 'blueprint_ruin', source: 'skill', remainingMs: 4000, durationMs: 4000, stats: { spellBlock: 10 } });
    if (c.spellCount % 4 === 0) passes += 2;
  }
  if (mods.specials.has('aftershock') && chance(ctx.rng, 0.35)) passes += 1;
  if (mods.specials.has('hailstorm') && chance(ctx.rng, 0.3)) passes += 1;
  const volley = mods.specials.has('volley');
  const isProjSkill = def.tags.includes('projectile') || (def.tags.includes('attack') && d.ranged && !def.tags.includes('melee'));
  const homecoming = !!r.homecoming && d.ranged && def.tags.includes('attack') && isProjSkill;
  const returnState = homecoming ? { ...s, combat: { ...c, asc: { ...c.asc }, buffs: structuredClone(c.buffs) } } : undefined;
  if (homecoming) c.arrowPath = [];
  const hitsPerPass = (exerted && r.exertTwice ? 2 : 1) * (homecoming ? 1 :
    (e.hits ?? 1) +
    (def.id === 'twin_strike' && mods.specials.has('flurry') ? 1 : 0) +
    (def.id === 'pummel' ? r.pummelHits : 0) +
    (def.id === 'barrage' ? r.barrageArrows + (volley ? 1 : 0) : 0) +
    (isProjSkill ? r.dyingSunProj : 0));
  // Tenderise: each consecutive blow on the same target hits 10% harder
  let lastTarget = -1;
  let streak = 0;
  const shape = homecoming && skillArea(nums) !== 'beam' ? 'target' : skillArea(nums);
  // Inferno's blast scorches the ground around the target
  let ground = mods.specials.has('inferno')
    ? { kind: 'burning' as const, pctPerSec: 25, durationMs: 3000, area: 'splash' as const }
    : mods.specials.has('cataclysm')
      ? { kind: 'burning' as const, pctPerSec: 25, durationMs: 4000, area: 'splash' as const }
      : e.ground;
  if (ground && mods.specials.has('embertrail')) ground = { ...ground, pctPerSec: ground.pctPerSec * 2 };
  let grounded = false;
  let target = aimed;
  // Rampage: melee hits sweep the rings next to you. Last Arrow: the shot runs the whole line
  const melee = def.tags.includes('attack') && skillRange(d, def) === 1;
  // Trample and Press Forward: an Exerted blow sweeps as far, Rampage or not
  const sweeps = exerted && (hasAscNode(s, 'ravager_trample') || hasAscNode(s, 'vanguard_press_forward'));
  const reach = melee && (rampaging(s) || sweeps) ? (sweeps || hasAscNode(s, 'ravager_trample') ? 2 : 1) : 0;
  const lastArrow = !!aimed && def.tags.includes('attack') && meterFull(s, d) && hasAscNode(s, 'longshot_last_arrow');
  if (lastArrow) {
    c.mech = (c.mech * Math.min(100, r.longshotSnipe)) / 100;
    if (hasAscNode(s, 'longshot_steady_aim')) c.exertion = 5;
    c.asc.sureCrit = true;
    ctx.emit({ t: 'info', text: 'Last Arrow!', tone: 'good' });
  }

  // a Surge covers the whole cast. Riptide: an area grows, a chain reaches further, anything else fires again
  const surge = c.asc.surging && def.tags.includes('spell');
  if (surge) c.asc.surging = false;
  const riptide = surge && hasAscNode(s, 'wellspring_riptide');
  const wake = surge && hasAscNode(s, 'wellspring_wake');
  const chains = (e.targets === 'chain' ? gemChains(def, nums.level) + r.extraChains : 0) + mods.chains;
  const widens = riptide && (shape === 'splash' || shape === 'nova');
  const reaches = riptide && shape === 'target' && chains > 0;
  const echo = riptide && !widens && !reaches;
  if (echo) passes += 1;
  const voidEcho = r.echoesOfTheVoid > 0 && (def.tags.includes('attack') || def.tags.includes('spell'));
  if (voidEcho) passes += 1;
  const radius = widens ? (e.radius ?? (shape === 'nova' ? 2 : 1)) + 1 : e.radius;
  if (homecoming) passes = 1;

  for (let pass = 0; pass < passes; pass++) {
    const isVoidEchoPass = voidEcho && pass === passes - 1;
    const isRiptideEchoPass = echo && pass === (voidEcho ? passes - 2 : passes - 1);
    const passMult = isVoidEchoPass
      ? 0.8 * (1 + r.repeatMore / 100)
      : isRiptideEchoPass
        ? RIPTIDE_ECHO
        : pass === 0
          ? 1
          : (mods.repeatDamage / 100) * (1 + r.repeatMore / 100);
    for (let h = 0; h < hitsPerPass; h++) {
      // the target died mid-skill: the next one in reach takes the rest
      if (!target || target.life <= 0) {
        const aim = skillTarget(s, d, nums, aimRule);
        if (!aim || aim.closeIn) return;
        target = aim.mon;
      }
      c.targetUid = target.uid;
      // areas and chains catch martyrs and weak points wherever they land; anything else has to be aimed at one
      const struck = target;
      const alive = aliveMonsters(c).filter((m) => (!m.martyr && !m.weakPoint) || struck.martyr || struck.weakPoint || spreads(d, nums));
      let targets: MonsterInstance[];
      let chained = false;
      if (shape !== 'target') {
        const cells = new Set(facetedAreaCells(nums, shape, target.cell, radius));
        targets = [target, ...alive.filter((m) => m !== target && cells.has(m.cell))];
        if (pass === 0 && h === 0) ctx.emit({ t: 'area', gemId: def.id, cells: [...cells] });
      } else {
        targets = chainFrom(target, alive, chains + (reaches ? 1 : 0));
        chained = targets.length > 1;
        if (chained && pass === 0 && h === 0) ctx.emit({ t: 'area', gemId: def.id, cells: targets.map((m) => m.cell) });
      }
      if (reach) targets = [...targets, ...alive.filter((m) => !targets.includes(m) && cellRing(m.cell) <= reach)];
      if (lastArrow) {
        const line = new Set(areaCells('beam', target.cell));
        targets = [...targets, ...alive.filter((m) => !targets.includes(m) && line.has(m.cell) && cellRing(m.cell) <= cellRing(target!.cell))];
      }
      // Exerted: the powered version's extra targets, then the supports that reach further (side hits deal a share)
      const side: [MonsterInstance, number][] = [];
      if (exerted && !homecoming) {
        const x = e.exertedEffect;
        if (x?.extraTargets === 'all') targets = [...targets, ...alive.filter((m) => !targets.includes(m))];
        const nearestPct = x?.extraTargets === 'nearest' ? (x.extraPct ?? 100) : mods.specials.has('dark_surge') ? 50 : 0;
        const nearest = nearestPct ? chainFrom(target, [target, ...alive.filter((m) => !targets.includes(m))], 1)[1] : undefined;
        if (nearest) side.push([nearest, nearestPct / 100]);
        if (mods.specials.has('violent_release')) for (const m of alive) if (!targets.includes(m) && m !== nearest) side.push([m, 0.5]);
      }
      if (mods.specials.has('wide_arc') && !homecoming) {
        const arcTo = chainFrom(target, [target, ...alive.filter((m) => !targets.includes(m))], 1)[1];
        if (arcTo) side.push([arcTo, WIDE_ARC]);
      }
      streak = target.uid === lastTarget ? streak + 1 : 0;
      lastTarget = target.uid;
      const tender = mods.specials.has('tenderise') ? 1 + 0.1 * streak : 1;
      const stunned = target.stunMs > 0;
      const chilled = target.chillMs > 0;
      if (mods.specials.has('cheapshot') && stunned) c.asc.sureCrit = true;
      if (homecoming) for (const m of targets) if (!c.arrowPath!.includes(m.uid)) c.arrowPath!.push(m.uid);
      // a blow you waited for doesn't miss
      const roll = rollHit(s, ctx, d, nums, target, c.asc.sureCrit || def.tags.includes('heavy') || (volley && h === hitsPerPass - 1), surge);
      if (!roll) {
        ctx.emit({ t: 'hit', target: 'monster', gemId: nums.def.id, allyUid: nums.allyUid, amount: 0, dmgType: 'phys', evaded: true, monsterUid: target.uid });
        continue;
      }
      const aim = target;
      const exertMult = exerted ? 1 + (e.exertedEffect?.moreDamage ?? 0) / 100 : 1;
      let aimDealt = 0;
      const isSlam = isSlamSkill(def.id);
      const validSlamTargets = isSlam && r.theBuriedGrudge > 0 && (s.buriedGrudgeCharge ?? 0) > 0 ? targets.filter((m) => m.life > 0 && !shielded(m)) : [];
      const storedGrudge = validSlamTargets.length > 0 ? (s.buriedGrudgeCharge ?? 0) : 0;
      if (storedGrudge > 0) s.buriedGrudgeCharge = 0;
      targets.forEach((m, i) => {
        // each hop deals 15% less than the one before, never under 20% (chainFalloff); "more damage per chain" adds back
        const chainMult = chained ? chainFalloff(i) * (1 + (((mods.specials.has('overload') ? 20 : 0) + r.chainMore) / 100) * i) : 1;
        const dealt = hitMonster(s, ctx, d, nums, m, roll.byType, roll.crit, passMult * chainMult * tender * exertMult, roll.mega, roll.coup, wake);
        if (m === aim) aimDealt = dealt;
        if (e.drag && pass === 0) {
          const ring = r.ringMove ? ringSpots([m]) : undefined;
          dragIn(c, m, nums);
          if (ring) ringMoved(s, ctx, d, ring);
        }
        if (ground && !grounded && m === aim && !(r.wintersPyre && (ground.kind === 'burning' || ground.kind === 'shocked'))) {
          grounded = true;
          const dps = ((dealt * ground.pctPerSec) / 100) * dotScale(d);
          for (const cell of facetedAreaCells(nums, ground.area ?? 'target', aim.cell)) layGround(c.ground, cell, ground.kind, dps, ground.durationMs * nums.durationMult);
        }
        if (m === aim && m.life < 0 && mods.specials.has('followthrough')) carryOverkill(s, ctx, m);
      });
      if (storedGrudge > 0 && validSlamTargets.length > 0 && r.handsForgottenChoir <= 0) {
        const perTarget = storedGrudge / validSlamTargets.length;
        for (const m of validSlamTargets) {
          const shockwaveDmg = secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(m, perTarget, 'phys'))));
          // damageMonster applies The Sum of All Things once; the number shown matches what lands
          damageMonster(s, m, shockwaveDmg);
          ctx.emit({ t: 'hit', target: 'monster', amount: Math.round(shockwaveDmg * sumOfAllMultiplier(s)), dmgType: 'phys', monsterUid: m.uid });
        }
      }
      if (c.blades && def.tags.includes('attack')) throwBlades(s, ctx, d, targets);
      for (const [m, share] of side) {
        if (m.life <= 0) continue;
        hitMonster(s, ctx, d, nums, m, roll.byType, roll.crit, passMult * tender * exertMult * share, roll.mega, roll.coup, wake);
        // Follow Through: the second target is stunned too
        if (mods.specials.has('follow_blow') && share < 1 && m === side[0][0]) m.stunMs = Math.max(m.stunMs, m.isBoss ? 500 : 1000);
      }
      // Hemorrhage: an Exerted Rend opens a fresh bleed on everything next to its target
      if (exerted && mods.specials.has('hemorrhage_exert') && e.ailment && aimDealt > 0) {
        const near = new Set(areaCells('splash', aim.cell, 1));
        for (const m of aliveMonsters(c)) if (m !== aim && near.has(m.cell) && !shielded(m)) applyDot(m, makeAilment(d, nums, m, aimDealt, e.ailment));
      }
      // Verdict arcs off stunned targets, Splinter shatters off chilled ones, Shockwave off anything
      const arc = mods.specials.has('verdict') && stunned ? 0.5 : mods.specials.has('splinter') && chilled ? 0.4 : mods.specials.has('shockwave') ? 0.3 : 0;
      if (arc && !homecoming) {
        const others = chainFrom(target, aliveMonsters(c).filter((m) => !targets.includes(m) && !m.martyr), 2).slice(1);
        if (others.length && pass === 0) ctx.emit({ t: 'area', gemId: def.id, cells: others.map((m) => m.cell) });
        for (const m of others) hitMonster(s, ctx, d, nums, m, roll.byType, roll.crit, passMult * arc);
      }
    }
  }
  if (homecoming && returnState) {
    const saved = returnState.combat;
    (c.pendingArrows ??= []).push({ remainingMs: 500, derived: structuredClone(d),
      numbers: { ...structuredClone(nums), mods: { ...structuredClone(mods), specials: [...mods.specials] } },
      targetUids: [...new Set(c.arrowPath)].reverse(),
      actor: structuredClone({ character: s.character, ascendancy: s.ascendancy, life: returnState.life, mana: returnState.mana, settings: s.settings }),
      offence: structuredClone({ asc: saved.asc, ambush: saved.ambush, empowered: saved.empowered, counterweightMore: saved.counterweightMore,
        shield: saved.shield, retort: saved.retort, storedDamage: saved.storedDamage, buffs: saved.buffs, manaFrac: saved.manaFrac,
        riposting: saved.riposting, decreeMult: saved.decreeMult, misdirect: saved.misdirect, skillCount: saved.skillCount, mech: saved.mech, mechDamage: saved.mechDamage }),
    });
    delete c.arrowPath;
  }
}

/** At impact, return legs roll independently against surviving saved targets, using the original offence. */
function returnArrows(s: GameState, ctx: Ctx, dt: number): void {
  const c = s.combat!;
  if (!c.pendingArrows?.length) return;
  const due = (c.pendingArrows ?? []).filter((arrow) => (arrow.remainingMs -= dt) <= 0);
  c.pendingArrows = (c.pendingArrows ?? []).filter((arrow) => arrow.remainingMs > 0);
  c.returningArrow = true;
  for (const arrow of due) {
    const nums = { ...arrow.numbers, mods: { ...arrow.numbers.mods, specials: new Set(arrow.numbers.mods.specials) } };
    const actor = { ...s, ...arrow.actor, combat: { ...c, ...structuredClone(arrow.offence) } };
    for (const uid of arrow.targetUids) {
      const mon = c.monsters.find((m) => m.uid === uid && m.life > 0 && !m.dead);
      if (!mon) continue;
      const roll = rollHit(actor, ctx, arrow.derived, nums, mon);
      if (!roll) ctx.emit({ t: 'hit', target: 'monster', gemId: nums.def.id, allyUid: nums.allyUid, amount: 0, dmgType: 'phys', evaded: true, monsterUid: mon.uid });
      else hitMonster(s, ctx, arrow.derived, nums, mon, roll.byType, roll.crit, 1, roll.mega, roll.coup);
    }
  }
  c.returningArrow = false;
}

/** Curses are this much weaker on bosses, and grow this many % with each gem level. */
export const CURSE_BOSS_EFFECT = 0.5;
export const CURSE_PCT_PER_LEVEL = 2;

/** Lay a skill's curse where it lands. An enemy carries one curse, so a new one replaces the old. */
function curseEnemies(s: GameState, ctx: Ctx, d: Derived, nums: SkillNumbers, aimed?: MonsterInstance): void {
  const c = s.combat!;
  const { def, mods, level } = nums;
  const curse = def.effect.curse!;
  const target = aimed ?? aliveMonsters(c)[0];
  if (!target) return;
  const cells = new Set(facetedAreaCells(nums, mods.specials.has('widehex') ? 'field' : skillArea(nums), target.cell, def.effect.radius));
  ctx.emit({ t: 'area', gemId: def.id, cells: [...cells] });
  const durationMs = curse.durationMs * nums.durationMult;
  const effect = (1 + (CURSE_PCT_PER_LEVEL / 100) * (level - 1)) * (1 + (mods.curseEffect + (nums.facets?.defence ?? 0) + d.raw.mutualCurse) / 100);
  const enemies = aliveMonsters(c).length;
  for (const m of aliveMonsters(c)) {
    if (!cells.has(m.cell)) continue;
    // Twin Hexes: a different curse already on it keeps its effect alongside the new one
    const prev = d.raw.extraCurse && m.curse && m.curse.gemId !== def.id && m.curse.remainingMs > 0 ? { ...(m.curse.own ?? m.curse) } : undefined;
    collectDebt(s, ctx, m, m);
    const f = effect * (m.isBoss ? CURSE_BOSS_EFFECT : 1);
    m.curse = {
      gemId: def.id,
      remainingMs: durationMs,
      durationMs,
      physTaken: (curse.physTaken ?? 0) * f,
      resPen: (curse.resPen ?? 0) * f,
      dealLess: (curse.dealLess ?? 0) * f,
      slow: (curse.slow ?? 0) * f,
      allTaken: curse.allTaken ? (curse.allTaken + (mods.specials.has('dread_shout') ? DREAD_PER_ENEMY * enemies : 0)) * f : undefined,
      attackSlow: curse.attackSlow ? curse.attackSlow * f : undefined,
      spreads: mods.specials.has('contagion') || undefined,
      withers: mods.specials.has('witherwill') || undefined,
      bleedTaken: curse.bleedTaken ? curse.bleedTaken * f : undefined,
      weeping: mods.specials.has('weeping') || undefined,
      stunTaken: curse.stunTaken ? curse.stunTaken * f : undefined,
      crushing: mods.specials.has('deadweight') || undefined,
      warrant: curse.warrant ? curse.warrant * f : undefined,
      collective: mods.specials.has('collective') || undefined,
    };
    if (prev) {
      const cur = m.curse;
      cur.own = { ...cur };
      cur.count = 2;
      cur.physTaken += prev.physTaken;
      cur.resPen += prev.resPen;
      cur.dealLess += prev.dealLess;
      cur.slow += prev.slow;
      if (prev.allTaken) cur.allTaken = (cur.allTaken ?? 0) + prev.allTaken;
      if (prev.attackSlow) cur.attackSlow = (cur.attackSlow ?? 0) + prev.attackSlow;
      if (prev.bleedTaken) cur.bleedTaken = (cur.bleedTaken ?? 0) + prev.bleedTaken;
      if (prev.stunTaken) cur.stunTaken = (cur.stunTaken ?? 0) + prev.stunTaken;
      if (prev.warrant) cur.warrant = Math.max(cur.warrant ?? 0, prev.warrant);
      cur.spreads ||= prev.spreads;
      cur.withers ||= prev.withers;
      cur.weeping ||= prev.weeping;
      cur.crushing ||= prev.crushing;
      cur.collective ||= prev.collective;
    }
    if (mods.specials.has('crackedhide')) m.vulnMs = Math.max(m.vulnMs, durationMs);
    if (mods.specials.has('snare')) m.stunMs = Math.max(m.stunMs, m.isBoss ? 400 : 1000);
  }
}

/**
 * Death Warrant comes due: what `mon` owes lands on `payer`, itself unless it died first. The curse is spent either
 * way, so what this deals can't add to the debt.
 */
function collectDebt(s: GameState, ctx: Ctx, mon: MonsterInstance, payer: MonsterInstance | undefined): void {
  const curse = mon.curse;
  if (!curse?.warrant) return;
  mon.curse = undefined;
  const debt = ((curse.owed ?? 0) * curse.warrant) / 100;
  if (debt < 1 || !payer) return;
  const pay = (m: MonsterInstance, amount: number) => {
    amount = secondaryHitDamage(deriveStats(s), amount);
    damageMonster(s, m, amount);
    ctx.emit({ t: 'hit', target: 'monster', amount: Math.round(amount), crit: !deriveStats(s).raw.woundmaker, dmgType: 'phys', monsterUid: m.uid });
  };
  pay(payer, debt);
  if (!curse.collective) return;
  const near = new Set(neighbors(payer.cell));
  for (const m of aliveMonsters(s.combat!)) if (near.has(m.cell) && m !== payer && !shielded(m)) pay(m, debt * COLLECTIVE_SHARE);
}

/** Where a skill's hit lands on the battlefield: Imperial Reach takes in the whole field, Pierce turns any projectile into a beam to the edge; 'all' means the whole field. */
export function skillArea(nums: SkillNumbers): AreaShape {
  const e = nums.def.effect;
  if (nums.mods.specials.has('reach')) return 'field';
  if (nums.mods.specials.has('pierce')) return 'beam';
  return e.area ?? (e.targets === 'all' ? 'field' : 'target');
}

/** Round fractional coverage to the nearest outer tile on the battlefield. */
export function facetedAreaCells(nums: SkillNumbers, shape: AreaShape, center: number, radius?: number): number[] {
  const cells = areaCells(shape, center, radius);
  const pct = nums.facets?.area ?? 0;
  if (!pct || shape === 'target' || shape === 'field') return cells;
  const used = new Set(cells);
  const outer = CELLS.map((_, index) => index).filter((index) => !used.has(index));
  outer.sort((a, b) => {
    if (shape === 'nova') return cellRing(a) - cellRing(b);
    return cellDistance(a, center) - cellDistance(b, center);
  });
  return [...cells, ...outer.slice(0, Math.max(1, Math.round(cells.length * pct / 100)))];
}

// ---------- kills & death ----------

/** The last martyr's death breaks the chains. Martyrs give no xp or loot: they're only the way to the boss. */
function onMartyrDeath(c: CombatRuntime, ctx: Ctx, mon: MonsterInstance): void {
  if (c.monsters.some((m) => m.martyr && m !== mon && m.life > 0)) return;
  const boss = c.monsters.find((m) => m.isBoss && m.chained);
  if (!boss) return;
  boss.chained = undefined;
  ctx.emit({ t: 'bossPhase', name: boss.name, text: 'loses its martyrs: strike now!' });
}

/** Shattering Ossuar's Cracked Fault breaks its bone plating and exposes it; manual focus extends the window. */
function onWeakPointDeath(c: CombatRuntime, ctx: Ctx, mon: MonsterInstance): void {
  const boss = c.monsters.find((m) => m.isBoss && m.life > 0);
  if (!boss) return;
  const manualBonus = c.lockedUid === mon.uid;
  boss.plated = false;
  boss.platingBreakMs = manualBonus ? 14000 : 10000;
  boss.vulnMs = Math.max(boss.vulnMs, boss.platingBreakMs);
  ctx.emit({ t: 'bossPhase', name: boss.name, text: 'bone plating shatters — Armour Broken!' });
}

/** Killing one Choir Singer scatters the rest of the wave; manual focus also staggers Mother Vael. */
function onChoirDeath(c: CombatRuntime, ctx: Ctx, mon: MonsterInstance): void {
  for (const m of c.monsters) {
    if (m.choir && m !== mon && m.life > 0) {
      m.life = 0;
      m.dead = true;
    }
  }
  const boss = c.monsters.find((m) => m.isBoss && m.life > 0);
  if (!boss) return;
  if (c.lockedUid === mon.uid) {
    boss.stunMs = Math.max(boss.stunMs, 1500);
    boss.vulnMs = Math.max(boss.vulnMs, 5000);
    ctx.emit({ t: 'bossPhase', name: boss.name, text: 'reels as the Choir is silenced!' });
  } else {
    ctx.emit({ t: 'bossPhase', name: boss.name, text: 'the Choir scatters as its singer falls!' });
  }
}

function onMonsterDeath(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance): void {
  const c = s.combat!;
  const zone = zoneDef(c.zoneId);
  if (mon.martyr) return onMartyrDeath(c, ctx, mon);
  if (mon.weakPoint) return onWeakPointDeath(c, ctx, mon);
  if (mon.choir) return onChoirDeath(c, ctx, mon);
  if (mon.isTwin) return;
  ctx.emit({ t: 'kill', name: mon.name, boss: mon.isBoss, cell: mon.cell, monsterUid: mon.uid });
  c.hungerMs = HUNGER_MS;
  // Candle Between Breaths: at 1 Life every kill thickens your guard
  if (d.raw.candleKills > 0 && s.life <= 1) {
    const stacks = Math.min(CANDLE_MAX, (c.buffs.find((b) => b.id === 'candle')?.stacks ?? 0) + 1);
    c.buffs = c.buffs.filter((b) => b.id !== 'candle');
    c.buffs.push({ id: 'candle', source: 'skill', remainingMs: CANDLE_MS, durationMs: CANDLE_MS, stacks, stats: { evasionPct: d.raw.candleKills * stacks, energyShieldPct: d.raw.candleKills * stacks } });
  }
  killRecovery(s, d);
  treeKill(c, d);
  c.corpses = Math.min(10, (c.corpses ?? 0) + 1);
  // Carnage: while Death Rattle lasts, the fallen burst onto the nearest enemy for a tenth of their Life
  if (c.buffs.some((b) => b.carnage)) {
    const next = chainFrom(mon, [mon, ...aliveMonsters(c).filter((m) => m !== mon && !shielded(m))], 1)[1];
    if (next) {
      const amount = secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(next, mon.maxLife * 0.1, 'phys'))));
      damageMonster(s, next, amount);
      ctx.emit({ t: 'hit', target: 'monster', amount, dmgType: 'phys', monsterUid: next.uid });
    }
  }
  // Death Rattle: the next corpse bursts over everything
  const rattle = c.buffs.find((b) => b.rattle);
  if (rattle) {
    const raw = (mon.maxLife * rattle.rattle!) / 100;
    rattle.rattle = undefined;
    for (const m of aliveMonsters(c)) {
      if (m === mon || shielded(m)) continue;
      const amount = secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(m, raw, 'phys'))));
      damageMonster(s, m, amount);
      ctx.emit({ t: 'hit', target: 'monster', amount, dmgType: 'phys', monsterUid: m.uid });
    }
  }
  ascendancyKill(s, mon);
  s.lifetime.kills += 1;
  if (mon.archetype) recordBestiaryKill(s, mon.archetype);
  if (!mon.isBoss && mon.rarity === 'rare') s.lifetime.rareKills = (s.lifetime.rareKills ?? 0) + 1;
  const share = killShare(s, mon);
  const pays = share >= 1 || chance(ctx.rng, share);
  const xp = monsterXp(mon) * share * (longClear(s) ? CLEAR_XP_MULT : 1) * areaXpMultiplier(characterLevel(s), zone.levelRange);
  grantXp(s, ctx, 'combat', xp * (1 + d.charXp / 100));
  grantGemXp(s, ctx, xp, d.attributes);
  const rarity = mon.rarity ?? (mon.isBoss ? 'unique' : 'normal');
  gainKillCharges(s, rarity, d);
  const deathsDoorBonus = d.raw.deathsDoor > 0 && (mon.isBoss || (mon.lootMult ?? 1) > 1);
  const prevLootMult = mon.lootMult;
  const goldBefore = s.storage.bank.gold ?? 0;
  let lootCtx = ctx;
  if (deathsDoorBonus) {
    mon.lootMult = (mon.lootMult ?? 1) * 1.5;
    if (mon.isBoss) {
      lootCtx = { ...ctx, event: { xp: ctx.event?.xp ?? 1, ...ctx.event, loot: (ctx.event?.loot ?? 1) * 1.5 } };
    }
  }
  const bestiaryRarity = mon.archetype ? bestiaryBonusFor(s, mon.archetype).rarityPct : 0;
  const lootDerived = bestiaryRarity > 0 ? { ...d, itemRarity: d.itemRarity + bestiaryRarity } : d;
  if (pays) rollLoot(s, lootCtx, mon, zone, lootDerived);
  if (deathsDoorBonus) {
    mon.lootMult = prevLootMult;
    const goldGained = (s.storage.bank.gold ?? 0) - goldBefore;
    if (goldGained > 0) {
      const baseGold = Math.round(goldGained / 1.5);
      const extraGold = baseGold * 2 - goldGained;
      if (extraGold > 0) s.storage.bank.gold = (s.storage.bank.gold ?? 0) + extraGold;
    }
  }
  if (pays) rollMapDrops(s, ctx, mon);

  // Doomed Map Searing Aftermath: packs leave Burning Ground for 4s on death
  if (!mon.isBoss && s.maps.run?.doomedMods?.includes('searing_aftermath') && !aliveMonsters(c).some((m) => !m.isBoss && m !== mon)) {
    layGround(c.ground, PLAYER_SPOT, 'burning', mon.damage * MONSTER_GROUND_DPS * 1.5, 4000, mon.uid);
  }

  // Virulence: poisons jump to another enemy
  const spreading = mon.dots.filter((x) => x.kind === 'poison' && x.spreads && x.remainingMs > 0);
  const next = aliveMonsters(c)[0];
  if (spreading.length && next) for (const p of spreading) next.dots.push({ ...p, dealt: 0 });
  // Blood Trail: so does the bleed
  const bleed = mon.dots.find((x) => x.kind === 'bleed' && x.spreads && x.remainingMs > 0);
  if (bleed && next) applyDot(next, { ...bleed, dealt: 0 });
  const ignite = mon.dots.find((x) => (x.kind === 'ignite' || x.kind === 'burn') && x.remainingMs > 0);
  if (ignite && d.raw.slothPyre > 0) {
    for (const m of aliveMonsters(c)) if (m !== mon) applyDot(m, { ...ignite, dealt: 0 });
  } else if (d.raw.igniteSpread && ignite && next) {
    applyDot(next, { ...ignite, dealt: 0 });
  }
  // Pyre: a burning corpse bursts over the pack
  if (ignite?.pyre && !d.raw.wintersPyre) {
    for (const m of aliveMonsters(c).filter((x) => !shielded(x))) {
      const amount = Math.max(1, Math.round(monsterMitigation(m, mon.maxLife * 0.1, 'fire', treePen(d, 'fire'))));
      damageMonster(s, m, amount);
      ctx.emit({ t: 'hit', target: 'monster', amount, dmgType: 'fire', monsterUid: m.uid });
    }
  }
  deathBursts(s, ctx, d, mon);
  // Death Warrant: a debt outlives the debtor
  collectDebt(s, ctx, mon, chainFrom(mon, aliveMonsters(c).filter((m) => !shielded(m)), 1)[1]);
  // Contagion: the curse moves on with the time it had left; Wither Will: it pays you back
  if (mon.curse && (mon.curse.spreads || hasAscNode(s, 'plaguewright_contagion')) && next && !next.curse) {
    next.curse = { ...mon.curse };
    if (mechanicOf(s) === 'malice') gainMeter(s, d, CURSE_MALICE);
  }
  // a Duelist answers a bleeding enemy's death on the next one
  if (mon.dots.some((x) => x.kind === 'bleed' && x.remainingMs > 0) && cellRing(mon.cell) <= 2) {
    const answer = aliveMonsters(c).find((m) => m !== mon && !shielded(m) && cellRing(m.cell) <= 2);
    if (answer) riposte(s, ctx, d, answer, 'blood');
  }
  if (mon.curse?.withers) s.life = Math.min(d.maxLife, s.life + d.maxLife * 0.04);
  // Blood Frenzy: kills keep Berserk going
  const frenzy = c.buffs.find((b) => b.extendMaxMs && b.durationMs < b.extendMaxMs);
  if (frenzy) {
    const add = Math.min(1000, frenzy.extendMaxMs! - frenzy.durationMs);
    frenzy.durationMs += add;
    frenzy.remainingMs += add;
  }

  if (mon.isBoss) {
    const finalBoss = !c.monsters.some((m) => m.isBoss && m !== mon && m.life > 0 && !m.dead);
    if (!finalBoss) return;
    c.monsters = c.monsters.filter((m) => !m.martyr && !m.weakPoint && !m.choir);
    if (isKeyedBossZone(zone.id)) {
      for (const m of c.monsters) if (m !== mon) m.dead = true;
    }
    s.lifetime.bossKills += 1;
    if (s.maps.run) {
      s.maps.run.bossDown = true;
      onMapBossKill(s, ctx, s.maps.run.tier);
    }
    s.zoneKills[zone.id] = 0;
    c.bossRespawnMs = BOSS_RESPAWN_MS;
    recordAtlasBossClear(s, ctx, zone.id);
    // Nothing But Will: Ysolde with no unique equipped
    if (zone.id === 'sanctum' && s.character.classId === 'exile' && !Object.values(s.equipment).some((it) => it?.rarity === 'unique')) {
      s.lifetime.exileBareKills = (s.lifetime.exileBareKills ?? 0) + 1;
    }
    if (!s.bossesDefeated.includes(zone.id)) {
      // Unbroken: the Last King, by a character that has never died
      if (zone.id === 'shatteredthrone' && s.lifetime.deaths === 0) s.lifetime.act6Deathless = 1;
      s.bossesDefeated.push(zone.id);
      if (zone.actBoss) settlePassivePoints(s);
      if (zone.actBoss) ctx.emit({ t: 'actComplete', act: zone.act });
      onBossFirstKill(s, ctx, zone.id);
    }
    if (zone.id === 'shatteredthrone') topUpKingMaps(s, ctx);
    // each area opened can put a few more gems on the Gem shop's shelf
    let gems = 0;
    for (const next of openReachedZones(s)) {
      ctx.emit({ t: 'zoneUnlocked', zoneId: next.id });
      gems += gemsArrivingAt(s, next.id);
    }
    if (gems) ctx.emit({ t: 'info', text: `${gems} new gem${gems === 1 ? '' : 's'} in the Town's Gem shop.`, tone: 'good' });
  } else if (!c.monsters.some((m) => m.isBoss)) {
    // adds in a boss fight don't count toward the next boss
    s.zoneKills[zone.id] = (s.zoneKills[zone.id] ?? 0) + 1;
  }
}

/** Resolve deaths after damage and clear the bodies off the field, freeing their cells. */
function reapDead(s: GameState, ctx: Ctx, d: Derived): void {
  const c = s.combat;
  if (!c) return;
  for (const m of c.monsters) {
    if (m.life <= 0 && !m.dead) {
      if (m.revenant) {
        m.revenant = false;
        m.burstKill = undefined;
        m.life = Math.max(1, Math.round(m.maxLife * 0.3));
        m.dots = [];
        ctx.emit({ t: 'info', text: `${m.name} rises again as a Revenant!`, tone: 'warn' });
        continue;
      }
      m.dead = true;
      onMonsterDeath(s, ctx, d, m);
    }
  }
  if (!c.monsters.some((m) => m.dead)) return;
  const keyedCleared = isKeyedBossZone(c.zoneId) && c.monsters.some((m) => m.isBoss && m.dead) && !c.monsters.some((m) => m.isBoss && !m.dead);
  c.monsters = c.monsters.filter((m) => !m.dead);
  fireTriggered(s, ctx, d, 'succession');
  fireChainReaction(s, ctx, d);
  if (keyedCleared) {
    leaveCombat(s);
    return;
  }
  if (!c.monsters.length && !c.windup) c.using = null;
}

/**
 * Dying costs nothing until Maps unlock: no xp, boss progress, Combat Prep or loot on the ground. Hardcore still ends.
 * Maps open for a whole account, so this goes by the character: it has finished the campaign itself, or is in a map.
 */
export function deathCosts(s: GameState): boolean {
  const last = actBossZone(FINAL_ACT);
  return !!s.maps.run || (!!last && s.bossesDefeated.includes(last.id));
}

export function die(s: GameState, ctx: Ctx, d: Derived): void {
  const costs = deathCosts(s);
  if (costs) clearPrepOnDeath(s);
  s.buriedGrudgeCharge = 0;
  s.debtQueue = [];
  s.lifetime.deaths += 1;
  const deathZone = s.combat?.zoneId;
  if (deathZone) (s.lifetime.deathZones ??= {})[deathZone] = (s.lifetime.deathZones?.[deathZone] ?? 0) + 1;
  if (isHardcore(s)) {
    s.fallen = { zoneId: s.combat?.zoneId ?? null, offline: !!ctx.offline };
    ctx.emit({ t: 'death', xpLost: 0 });
    leaveCombat(s);
    return;
  }
  // losing to a boss sends it back into hiding so the zone can be farmed again
  if (costs && s.combat && aliveMonsters(s.combat).some((m) => m.isBoss)) s.zoneKills[s.combat.zoneId] = 0;
  const xpLost = costs ? applyDeathPenalty(s) : 0;
  ctx.emit({ t: 'death', xpLost });
  s.life = Math.max(1, Math.round(d.maxLife * DEATH_LIFE_FRACTION));
  s.es = 0;
  if (!costs) {
    leaveCombat(s);
    return;
  }
  const lost = groundOnDeath(s);
  if (!ctx.offline && lost) ctx.emit({ t: 'info', text: `${lost} unclaimed ${lost === 1 ? 'item' : 'items'} lost on the ground`, tone: 'warn' });
  else if (!ctx.offline && groundAtRisk(s)) ctx.emit({ t: 'info', text: 'Pick up your loot: die again and it is lost', tone: 'warn' });
  leaveCombat(s);
}

/** Debt of Stone: deferred hit damage ticks evenly over its remaining duration as direct life loss (no second mitigation). */
export function tickDebt(s: GameState, ctx: Ctx, dt: number, d: Derived): void {
  if (!s.debtQueue || s.debtQueue.length === 0) return;
  let totalLoss = 0;
  for (let i = s.debtQueue.length - 1; i >= 0; i--) {
    const tranche = s.debtQueue[i];
    const stepMs = Math.min(tranche.remainingMs, dt);
    const loss = tranche.perMs * stepMs;
    totalLoss += loss;
    tranche.remainingMs -= stepMs;
    if (tranche.remainingMs <= 0) {
      s.debtQueue.splice(i, 1);
    }
  }
  if (totalLoss > 0) {
    s.life -= totalLoss;
    if (s.life <= 0) {
      die(s, ctx, d);
    }
  }
}

// ---------- incoming damage ----------

function counterAttack(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance): void {
  const nums = skillNumbers(d, null);
  const roll = rollHit(s, ctx, d, nums, mon);
  if (roll) hitMonster(s, ctx, d, nums, mon, roll.byType, roll.crit, 2, roll.mega, roll.coup);
}

/** Riposte Form, Falcon's Share: one extra hit with the first usable skill that has the support. */
function supportStrike(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, special: string, factor: number): void {
  if (mon.life <= 0) return;
  const gem = s.skillBar.find((g) => g && !skillBlockedReason(d, g) && skillNumbers(d, g).mods.specials.has(special));
  if (!gem) return;
  const nums = skillNumbers(d, gem);
  const roll = rollHit(s, ctx, d, nums, mon);
  if (roll) hitMonster(s, ctx, d, nums, mon, roll.byType, roll.crit, factor, roll.mega, roll.coup);
}

/** Duelist: every hit is answered with a weapon strike, at half damage if it landed. A Matador only answers evades, a Vanguard only blocks. */
function riposte(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, how: 'block' | 'evade' | 'landed' | 'blood', phalanx = false): void {
  const c = s.combat!;
  const r = d.raw;
  const asc = ascendancyOf(s);
  if (mechanicOf(s) !== 'riposte' || mon.life <= 0 || (c.riposteMs > 0 && !r.perfectForm && !phalanx)) return;
  if (how !== 'blood' && ((asc === 'matador' && how !== 'evade') || (asc === 'vanguard' && how !== 'block'))) return;
  c.riposteMs = RIPOSTE_COOLDOWN_MS / (1 + r.riposteCooldown / 100);
  const nums = skillNumbers(d, null);
  const truth = c.asc.streak >= 10 && hasAscNode(s, 'matador_moment_of_truth');
  if (truth) c.ambush = true;
  const factor = (1 + r.ripostePct / 100) * (r.perfectForm ? 0.5 : 1) * (phalanx ? PHALANX_MULT : 1) * (how === 'landed' || how === 'blood' ? RIPOSTE_LANDED_MULT : 1) * (c.asc.streak > 0 && hasAscNode(s, 'matador_crowds_roar') ? 1 + d.accuracy / CROWD_ACCURACY / 100 : 1) * (1 + ((STREAK_MORE + r.matadorGrace) * c.asc.streak) / 100) * (how === 'block' ? 1 + r.vanguardPhalanx / 100 : 1);
  c.riposting = true;
  const roll = rollHit(s, ctx, d, nums, mon);
  if (how === 'block' && r.vanguardPhalanx > 0) {
    s.life = Math.min(d.maxLife, s.life + d.maxLife * PHALANX_HEAL);
    s.es = Math.min(d.maxEs, s.es + d.maxEs * PHALANX_HEAL);
  }
  if (roll) {
    hitMonster(s, ctx, d, nums, mon, roll.byType, roll.crit, factor, roll.mega, roll.coup);
    // Mirror's Edge: the Riposte strikes again
    if (r.mirrorTwin > 0 && mon.life > 0) hitMonster(s, ctx, d, nums, mon, roll.byType, roll.crit, (factor * r.mirrorTwin) / 100, roll.mega, false);
    if (asc === 'vanguard') {
      const reach = hasAscNode(s, 'vanguard_press_forward') ? 2 : 1;
      for (const m of aliveMonsters(c)) if (m !== mon && cellRing(m.cell) <= reach) hitMonster(s, ctx, d, nums, m, roll.byType, roll.crit, factor, roll.mega, roll.coup);
    }
    supportStrike(s, ctx, d, mon, 'riposte_form', factor * RIPOSTE_FORM);
    if (asc === 'matador') c.asc.streak = truth ? 0 : Math.min(streakCap(s), c.asc.streak + (r.matadorGrace > 0 ? 2 : 1));
  }
  c.riposting = false;
  if (r.riposteHeal) s.life = Math.min(d.maxLife, s.life + (d.maxLife * r.riposteHeal) / 100);
}

/** Templar: incoming damage (before mitigation) fills Fervor; full Fervor releases a holy nova. A Lightkeeper stores it instead. */
function martyrFill(s: GameState, ctx: Ctx, d: Derived, raw: number, novaShare = 1): void {
  const c = s.combat!;
  if (mechanicOf(s) !== 'martyr') return;
  c.mechDamage += raw * novaShare;
  c.mech = Math.min(100, c.mech + (raw / fervorThreshold(d)) * 100);
  if (c.mech < 100) return;
  if (ascendancyOf(s) !== 'lightkeeper') {
    const filled = c.mechDamage;
    c.mech = 0;
    c.mechDamage = 0;
    holyNova(s, ctx, d, filled, 1);
  } else if (c.asc.novas < novaStore(d)) {
    c.asc.novas += 1;
    c.asc.novaDamage += c.mechDamage;
    c.mech = 0;
    c.mechDamage = 0;
  }
}

/** One or more novas at once: damage to every enemy from what filled them, a heal for each. */
function holyNova(s: GameState, ctx: Ctx, d: Derived, filled: number, count: number): void {
  const c = s.combat!;
  const r = d.raw;
  // Corposant: on full Energy Shield, as it was when the nova went off
  const corposant = r.corposantSurge > 0 && d.maxEs > 0 && s.es >= d.maxEs ? 1 + (CORPOSANT_MORE * r.corposantSurge) / 100 : 1;
  const dmg =
    (filled *
      0.55 *
      (1 + r.novaPct / 100) *
      novaMore(d) *
      (hasAscNode(s, 'lightkeeper_reserve') ? 1 + RESERVE_MORE * (count - 1) : 1) +
      count * novaAdded(d)) *
    corposant;
  if (!r.saintsSacrifice) s.life = Math.min(d.maxLife, s.life + count * d.maxLife * 0.22 * (1 + r.novaHeal / 100));
  if (hasAscNode(s, 'flagellant_absolution')) {
    for (const x of army(c)) x.life = Math.min(x.maxLife, x.life + x.maxLife * ABSOLUTION_HEAL);
    for (const t of c.totems ?? []) t.life = Math.min(t.maxLife, t.life + t.maxLife * ABSOLUTION_HEAL);
  }
  if (r.novaEs) s.es = Math.min(d.maxEs, s.es + (count * d.maxEs * r.novaEs) / 100);
  ctx.emit({ t: 'info', text: count > 1 ? `Fervor releases ${count} holy novas!` : 'Fervor releases a holy nova!', tone: 'good' });
  const beacon = hasAscNode(s, 'lightkeeper_beacon');
  const dawn = count >= NOVA_STORE && hasAscNode(s, 'lightkeeper_dawn');
  const bare = r.briarThorns > 0 ? skillNumbers(d, null) : undefined;
  for (const m of aliveMonsters(c).filter((x) => !shielded(x))) {
    const rawAmount = r.wintersPyre ? 0 : monsterMitigation(m, dmg, 'light', treePen(d, 'light'));
    if (rawAmount <= 0) continue;
    const amount = secondaryHitDamage(d, Math.max(1, Math.round(rawAmount)));
    damageMonster(s, m, amount);
    ctx.emit({ t: 'hit', target: 'monster', amount, dmgType: 'light', monsterUid: m.uid });
    // Sanctum Thorns: the light leaves wounds that bleed, and bodies that take blows badly
    if (bare && m.life > 0) {
      applyDot(m, makeAilment(d, bare, m, amount, GEAR_BLEED));
      m.briarPct = Math.max(m.briarPct ?? 0, r.briarThorns);
      m.briarMs = BRIAR_MS;
    }
    if (beacon) m.vulnMs = Math.max(m.vulnMs, 4000);
    if (dawn) m.stunMs = Math.max(m.stunMs, m.isBoss ? 400 : 1000);
    if (r.novaShock > 0) {
      m.shockMs = Math.max(m.shockMs ?? 0, 4000);
      const build = (m.build ??= { burn: 0, chill: 0, shock: 0 });
      build.shock = Math.max(build.shock, ailmentThreshold(m) * 0.5);
    }
  }
  if (dawn) c.asc.dawn = true;
  if (hasAscNode(s, 'lightkeeper_vespers')) {
    // grows 1% for each 1% of resistance past the cap
    const over = Math.max(0, r.fireRes + r.coldRes + r.lightRes + 3 * r.allRes - d.res.fire - d.res.cold - d.res.light);
    c.shield = Math.max(c.shield, d.maxLife * VESPERS_SHIELD * (1 + (r.shieldEffect + over) / 100));
    c.shieldMax = Math.max(c.shieldMax, c.shield);
  }
  if (aliveMonsters(c).length) fireTriggered(s, ctx, d, 'choir');
}

/** Lightkeeper: let the stored novas go, with a click or when the release setting says so. */
export function releaseNovas(s: GameState, ctx: Ctx): void {
  const c = s.combat;
  if (!c || c.asc.novas <= 0) return;
  const count = c.asc.novas;
  const filled = c.asc.novaDamage;
  c.asc.novas = 0;
  c.asc.novaDamage = 0;
  holyNova(s, ctx, deriveStats(s), filled, count);
}

/** The Lightkeeper's standing order, if its rule is earned; a setting still locked falls back to releasing at full. */
function novasDue(s: GameState, d: Derived): boolean {
  const c = s.combat!;
  const full = c.asc.novas >= novaStore(d);
  const alive = aliveMonsters(c);
  switch (s.ascendancy.release) {
    case 'manual':
      return false;
    case 'windup':
      if (ruleLockReason(s, 'enemyCasting')) return full;
      return alive.some((m) => m.casting >= 0) || (full && !alive.some((m) => m.isBoss));
    case 'lifeLow':
      if (ruleLockReason(s, 'lifeBelow')) return full;
      return s.life < d.maxLife / 2;
    case 'full':
      return full;
  }
}

/** Flagellant: every skill draws Life, which fills Fervor faster than a hit does. This can kill you. */
function selfHarm(s: GameState, ctx: Ctx, d: Derived): void {
  const cost = (d.maxLife * SELF_HARM_PCT) / 100;
  // Cord of the Seven Scourges: self-harm goes no lower than its floor, and fills Fervor all the same
  s.life -= d.raw.flagellantMartyr > 0 ? Math.max(0, Math.min(cost, s.life - d.maxLife * MARTYR_FLOOR)) : cost;
  if (d.raw.flagellantMartyr > 0 && s.combat) {
    const rawLash = (d.maxLife * d.raw.flagellantMartyr) / 100;
    for (const m of aliveMonsters(s.combat).filter((x) => cellRing(x.cell) <= 1 && !shielded(x))) {
      const amount = secondaryHitDamage(d, Math.max(1, Math.round(monsterMitigation(m, rawLash, 'phys'))));
      damageMonster(s, m, amount);
      ctx.emit({ t: 'hit', target: 'monster', amount, dmgType: 'phys', monsterUid: m.uid });
    }
  }
  martyrFill(s, ctx, d, cost * SELF_HARM_FERVOR, hasAscNode(s, 'flagellant_scourge') ? SCOURGE_DAMAGE : 1);
}

/** Anvil: whoever hits you breaks on your Armour, harder the more Rage you hold. */
function anvilAnswer(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance): void {
  const c = s.combat!;
  const ring1 = aliveMonsters(c).filter((m) => cellRing(m.cell) === 1).length;
  gainMeter(s, d, 1 + (hasAscNode(s, 'anvil_hold_the_line') ? HOLD_THE_LINE_RAGE * ring1 : 0));
  if (mon.life <= 0 || d.raw.handsForgottenChoir > 0) return;
  thornsHit(s, ctx, d, mon, (d.armour + (hasAscNode(s, 'anvil_temper') ? c.shield : 0)) * (ANVIL_THORNS_PCT / 100) * (1 + ANVIL_THORNS_PER_RAGE * c.mech) * (1 + d.raw.anvilRetaliate / 100));
  if (d.raw.anvilRetaliate > 0) mon.crushMs = CRUSH_MS;
  if (meterFull(s, d) && hasAscNode(s, 'anvil_unmoved')) mon.stunMs = Math.max(mon.stunMs, mon.isBoss ? 400 : 1000);
}

/** Everything that happens when a Coup de Grâce lands on an enemy. */
function afterCoup(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance): void {
  const c = s.combat!;
  const asc = ascendancyOf(s);
  if (asc === 'headsman') {
    if (!mon.isBoss && mon.life < mon.maxLife * THE_BLOCK_AT && hasAscNode(s, 'headsman_the_block')) {
      c.dealt[c.dealt.length - 1] += Math.max(0, mon.life);
      setMonsterLife(s, mon, 0);
    }
    if (mon.life <= 0) c.mech = Math.max(c.mech, meterMax('malice', d.raw) / 2);
    else if (hasAscNode(s, 'headsman_marked')) mon.vulnMs = Math.max(mon.vulnMs, 6000);
  }
  if (asc !== 'plaguewright' || !mon.dots.length) return;
  // a burst deals everything its ailments had left, all at once
  const kinds = new Set(mon.dots.map((x) => x.kind)).size;
  const left = mon.dots.reduce((a, x) => a + (x.dps * x.remainingMs) / 1000, 0);
  const burst = secondaryHitDamage(d, Math.round(left * (hasAscNode(s, 'plaguewright_bloom') ? 1 + (BLOOM_MORE * kinds) / 100 : 1) * (1 + d.raw.plaguewrightFester / 100)));
  damageMonster(s, mon, burst);
  ctx.emit({ t: 'hit', target: 'monster', amount: burst, crit: !d.raw.woundmaker, dmgType: 'phys', monsterUid: mon.uid });
  if (hasAscNode(s, 'plaguewright_pandemic')) {
    const ring = cellRing(mon.cell);
    for (const m of aliveMonsters(c)) if (m !== mon && Math.abs(cellRing(m.cell) - ring) <= 1) for (const x of mon.dots) applyDot(m, { ...x, dealt: 0 });
  }
  // Patient Zero: what was burst comes straight back, with part of its time
  mon.dots = d.raw.plaguewrightFester > 0 && mon.life > 0 ? mon.dots.map((x) => ({ ...x, dealt: 0, remainingMs: x.remainingMs * FESTER_TIME })) : [];
}

/** What a kill does for your ascendancy. */
function ascendancyKill(s: GameState, mon: MonsterInstance): void {
  const c = s.combat!;
  if (rampaging(s)) {
    if (hasAscNode(s, 'ravager_bloodlust')) {
      c.asc.rampageMs += RAMPAGE_KILL_MS;
      c.asc.rampageTotal += RAMPAGE_KILL_MS;
    }
    if (hasAscNode(s, 'ravager_no_mercy')) c.asc.holdMs = NO_MERCY_HOLD_MS;
  }
  if (hasAscNode(s, 'plaguewright_contagion')) {
    const nearest = aliveMonsters(c).find((m) => m !== mon);
    if (nearest) for (const x of mon.dots) if (x.remainingMs > 0) applyDot(nearest, { ...x, dealt: 0 });
  }
}

/** Falconer: the hawk flies over the front line, so it goes for anything on the field, by its own targeting. */
export function hawkTarget(s: GameState): MonsterInstance | undefined {
  const { priority, order } = s.ascendancy.hawk;
  const hooded = hasAscNode(s, 'falconer_hooded');
  const group = (m: MonsterInstance) => (hooded && m.attackKind === 'spell' ? 0 : inPriority(priority, m) ? 1 : 2);
  const key = (m: MonsterInstance) => (order === 'farthest' ? -cellRing(m.cell) : order === 'lowest' ? m.life : order === 'highest' ? -m.life : cellRing(m.cell));
  return aliveMonsters(s.combat!).sort((a, b) => group(a) - group(b) || key(a) - key(b) || a.uid - b.uid)[0];
}

function hawkStep(s: GameState, ctx: Ctx, d: Derived, dt: number): void {
  const c = s.combat!;
  c.exerting = false;
  c.asc.hawkMs -= dt;
  if (c.asc.hawkMs > 0) return;
  const mon = hawkTarget(s);
  if (!mon) return;
  c.asc.hawkMs = hawkInterval(s, d);
  const stoop = meterFull(s, d) && hasAscNode(s, 'falconer_stoop');
  const nums = skillNumbers(d, null);
  c.asc.hawking = true;
  const roll = rollHit(s, ctx, d, nums, mon, stoop);
  if (roll) {
    const swoop = HAWK_DAMAGE * (stoop ? STOOP_MULT : 1) * (1 + d.raw.falconerTwin / 100);
    hitMonster(s, ctx, d, nums, mon, roll.byType, roll.crit, swoop, roll.mega, roll.coup);
    if (d.raw.falconerTwin > 0 && mon.life > 0) hitMonster(s, ctx, d, nums, mon, roll.byType, roll.crit, swoop, roll.mega, roll.coup);
    supportStrike(s, ctx, d, mon, 'falcons_share', FALCONS_SHARE);
    // Skybound Jess: a second hawk takes the next enemy, or the same one if it's alone
    if (d.raw.secondHawk > 0) {
      const other = chainFrom(mon, [mon, ...aliveMonsters(c).filter((m) => m !== mon && !shielded(m))], 1)[1] ?? mon;
      if (other.life > 0) hitMonster(s, ctx, d, nums, other, roll.byType, roll.crit, swoop * SECOND_HAWK, roll.mega, false);
    }
  }
  c.asc.hawking = false;
  if (!stoop) return;
  c.mech = 0;
  mon.stunMs = Math.max(mon.stunMs, mon.isBoss ? 400 : 1000);
}

/** Rampages, Head Start, Ecstasy and stored novas. */
function ascendancyStep(s: GameState, ctx: Ctx, d: Derived, dt: number, fighting: boolean): void {
  const c = s.combat!;
  const a = c.asc;
  const asc = ascendancyOf(s);
  if (!asc) return;
  if (fighting && !a.fighting && hasAscNode(s, 'longshot_head_start')) c.mech = Math.max(c.mech, Math.min(HEAD_START_MOMENTUM, meterMax('momentum', d.raw)));
  a.fighting = fighting;
  if (a.crowdMs) a.crowdMs = Math.max(0, a.crowdMs - dt);
  if (asc === 'lightkeeper' && fighting && a.novas > 0 && novasDue(s, d)) releaseNovas(s, ctx);
  if (hasAscNode(s, 'flagellant_ecstasy')) {
    c.buffs = c.buffs.filter((b) => b.id !== 'ecstasy');
    if (s.life < d.maxLife / 2) c.buffs.push({ id: 'ecstasy', source: 'skill', remainingMs: 200, durationMs: 200, stats: { attackSpeedPct: ECSTASY_SPEED, castSpeedPct: ECSTASY_SPEED } });
  }
  if (asc !== 'ravager') return;
  const max = meterMax('rage', d.raw);
  if (a.rampageMs <= 0 && fighting && c.mech >= max) {
    a.rampageMs = a.rampageTotal = RAMPAGE_MS;
    ctx.emit({ t: 'info', text: 'Rampage!', tone: 'good' });
  }
  if (a.rampageMs <= 0) return;
  // the meter follows the clock, so hits landed during a Rampage don't hold it up
  if (a.holdMs > 0) a.holdMs -= dt;
  else a.rampageMs -= dt;
  c.mech = a.rampageMs > 0 ? (max * a.rampageMs) / a.rampageTotal : 0;
}

function onEvade(s: GameState, d: Derived): void {
  const c = s.combat!;
  const r = d.raw;
  c.misdirect = true;
  storeBlade(c, d);
  if (r.evadeHeal) s.life = Math.min(d.maxLife, s.life + (d.maxLife * r.evadeHeal) / 100);
  if (r.ghostDance > 0 && d.maxEs > 0) s.es = Math.min(d.maxEs, s.es + Math.max(1, Math.round(d.evasion * 0.03)));
  if (r.evadeSpeed) {
    c.buffs = c.buffs.filter((b) => b.id !== 'evade_speed');
    c.buffs.push({ id: 'evade_speed', source: 'skill', remainingMs: 4000, durationMs: 4000, stats: { attackSpeedPct: r.evadeSpeed } });
  }
}

/** 'slam' and 'nova' are telegraphed boss casts: Evasion Rating can't dodge either, and blocks don't stop a nova. */
function takeHit(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, raw: number, type: DamageType, kind: 'hit' | 'slam' | 'nova', critical = false, enemyCast: MonsterInstance['castKind'] = kind === 'hit' ? null : kind): void {
  const c = s.combat!;
  const r = d.raw;
  const isCast = kind !== 'hit';
  if (r.ironReflexes > 0) critical = false;
  if (r.deathsDoor > 0 && mon.life > mon.maxLife * 0.7) raw *= 1.2;
  if (
    r.glacialBulwark > 0 &&
    (type === 'phys' || type === 'cold') &&
    (mon.chillMs > 0 || mon.frozenMs > 0 || (c.playerChillMs ?? 0) > 0 || underPlayer(c, 'chilled') || underPlayer(c, 'frozen'))
  ) {
    raw *= 0.85;
  }
  if (mon.curse) raw *= 1 - mon.curse.dealLess / 100;
  if ((mon.weakenMs ?? 0) > 0) raw *= 0.8;
  if (r.mutualCurse > 0 && c.monsters.some((m) => m.life > 0 && m.curse)) raw *= 1 + MUTUAL_TAKEN / 100;
  if (r.voidGaze > 0 && type !== 'phys' && cellRing(mon.cell) <= 1) raw *= 1 - Math.min(75, r.voidGaze) / 100;
  // Totem Vanguard: while it taunts, the totem takes plain hits in your place
  const taunting = kind === 'hit' ? c.totems?.find((t) => (t.tauntMs ?? 0) > 0 && t.life > 0) : undefined;
  if (taunting) {
    taunting.life -= Math.max(1, Math.round(mitigate(d, raw, type)));
    ctx.emit({ t: 'hit', target: 'player', amount: 0, dmgType: type, blocked: true, monsterUid: mon.uid, enemyCast: enemyCast ?? undefined });
    return;
  }
  if (mon.dots.some((x) => x.kind === 'poison')) raw *= 1 - r.poisonWeaken / 100;
  if (kind === 'slam') raw *= 1 - r.slamReduction / 100;
  // the tree's situational reductions, added together and capped
  const reduced =
    (mon.isBoss || mon.rarity === 'rare' ? r.bossTakenReduction : 0) +
    (s.life > d.maxLife * 0.8 ? r.highLifeReduction : 0) +
    (c.totems?.length ? r.totemActiveReduction : 0) +
    (c.storms?.length ? r.stormActiveReduction : 0);
  if (reduced) raw *= 1 - Math.min(50, reduced) / 100;
  if (underPlayer(c, 'shocked')) raw *= SHOCKED_GROUND_TAKEN;
  if ((c.playerShockMs ?? 0) > 0) raw *= 1 + playerShockPct(c, d) / 100;
  // Dawn: the light takes the next wind-up in your place
  if (isCast && c.asc.dawn) {
    c.asc.dawn = false;
    ctx.emit({ t: 'hit', target: 'player', amount: 0, dmgType: type, blocked: true, monsterUid: mon.uid, enemyCast: enemyCast ?? undefined });
    return;
  }
  if (c.evadeMs > 0 || (c.evadeNext && kind === 'hit')) {
    if (c.evadeMs <= 0) c.evadeNext = undefined;
    ctx.emit({ t: 'hit', target: 'player', amount: 0, dmgType: type, evaded: true, monsterUid: mon.uid, enemyCast: enemyCast ?? undefined });
    onEvade(s, d);
    riposte(s, ctx, d, mon, 'evade');
    return;
  }
  if (c.blocks > 0 && kind !== 'nova') {
    c.blocks -= 1;
    if (c.counterweight) c.counterweightMore = Math.min(30, (c.counterweightMore ?? 0) + 15);
    if (c.retaliate) counterAttack(s, ctx, d, mon);
    onBlock(s, ctx, d, mon, raw, type, enemyCast);
    return;
  }
  const blockCap = r.glancingBlows > 0 ? 90 : 75;
  // staves: a flat chance to block, capped at 75% (or 90% with Glancing Blows)
  if (r.blockChance > 0 && kind !== 'nova' && chance(ctx.rng, Math.min(blockCap, r.blockChance) / 100)) {
    onBlock(s, ctx, d, mon, raw, type, enemyCast);
    return;
  }
  // spell block: any monster spell, telegraphed novas included
  if (r.spellBlock > 0 && (kind === 'nova' || (kind === 'hit' && mon.attackKind === 'spell')) && chance(ctx.rng, Math.min(blockCap, r.spellBlock) / 100)) {
    onBlock(s, ctx, d, mon, raw, type, enemyCast);
    return;
  }
  // heavy wind-ups can't be evaded by Evasion Rating (unless Wind Dancer) — guard, interrupt or drink
  if ((!isCast || r.windDancer) && chance(ctx.rng, evadeChance(d.evasion * (1 - (mon.evasionPen ?? 0) / 100), mon.level))) {
    ctx.emit({ t: 'hit', target: 'player', amount: 0, dmgType: type, evaded: true, monsterUid: mon.uid, enemyCast: enemyCast ?? undefined });
    onEvade(s, d);
    riposte(s, ctx, d, mon, 'evade');
    return;
  }
  // the hit lands
  const mech = mechanicOf(s);
  const asc = ascendancyOf(s);
  if (asc === 'matador') c.asc.streak = hasAscNode(s, 'matador_close_call') ? Math.floor(c.asc.streak / 2) : 0;
  if (c.windup?.goaded) c.actionMs -= c.actionTotal * GOADED_CUT;
  if (asc === 'anvil') anvilAnswer(s, ctx, d, mon);
  thornsAnswer(s, ctx, d, mon, raw, type);
  if (r.flagellantMartyr > 0 && r.handsForgottenChoir <= 0) {
    const rawLash = (d.maxLife * r.flagellantMartyr) / 100;
    for (const m of aliveMonsters(c).filter((x) => cellRing(x.cell) <= 1 && !shielded(x))) thornsHit(s, ctx, d, m, rawLash);
  }
  if (mech === 'rage') {
    // Leviathan Hide: an angry wound closes
    if (r.leviathanMend > 0 && c.mech >= 5) s.life = Math.min(d.maxLife, s.life + (d.maxLife * r.leviathanMend) / 100);
    gainMeter(s, d, r.rageOnHitTaken);
  } else if (mech === 'malice') gainMeter(s, d, r.maliceOnHitTaken);
  martyrFill(s, ctx, d, raw);
  let dmg: number;
  if (r.divineFlesh > 0 && (type === 'fire' || type === 'cold' || type === 'light')) {
    dmg = Math.round(mitigate(d, raw * 0.5, type) + mitigate(d, raw * 0.5, 'chaos'));
  } else if (type !== 'phys' && r.armourVsElem) {
    const p = r.armourVsElem / 100;
    dmg = Math.round(mitigate(d, raw * (1 - p), type) + mitigate(d, raw * p, 'phys'));
  } else dmg = mitigate(d, raw, type);
  if (type !== 'phys') dmg = Math.max(1, Math.round(dmg * (1 - r.elemTakenReduction / 100)));
  if (c.windup) {
    c.windup.stored = (c.windup.stored ?? 0) + dmg;
    if (c.windup.braced) dmg = Math.max(1, Math.round(dmg * (1 - UNMOVED_LESS / 100)));
  }
  if (mech === 'momentum' && (c.mech ?? 0) > 0) {
    const momentumMitigation = Math.min(25, (c.mech ?? 0) * 1.5);
    dmg = Math.max(1, Math.round(dmg * (1 - momentumMitigation / 100)));
  }
  // Worldheart: 30% less damage taken, once. Ailments below seed from this reduced hit, so their ticks aren't reduced again.
  if (r.worldheart > 0) dmg = Math.max(1, Math.round(dmg * WORLDHEART_TAKEN));
  const taken = dmg;
  if (r.revenge) noteTaken(c, taken);
  // Shared Grief: remembered until the next time you answer a hit
  if (r.sharedGrief > 0) {
    c.grief = (c.grief ?? 0) + taken;
    c.griefMs = GRIEF_MS;
  }
  if (r.debtOfStone > 0 && dmg > 0) {
    const deferred = dmg * 0.5;
    dmg -= deferred;
    s.debtQueue = s.debtQueue ?? [];
    s.debtQueue.push({ remainingMs: 4000, totalAmount: deferred, perMs: deferred / 4000 });
  }
  if (kind === 'hit' && mon.archetype && !avoidsAilments(d, ctx.rng)) monsterAilments(s, d, mon, dmg, type);
  if (mech === 'momentum' && !r.perpetualMotion && (c.momentumHitGraceMs ?? 0) <= 0) {
    const stacks = taken >= d.maxLife * 0.15 ? 4 : 2;
    // each Momentum-keeping source saves one stack, but a landed hit always costs at least one
    const loss = Math.max(1, stacks - Math.max(0, Math.floor(r.momentumRetain)));
    c.mech = Math.max(0, c.mech - loss);
    c.momentumHitGraceMs = 500;
  }
  const legionary = army(c).find((x) => x.shares && x.life > 0);
  if (legionary) {
    const part = Math.round((dmg * legionary.shares!) / 100);
    legionary.life -= part * (1 - (legionary.tough ?? 0) / 100);
    dmg -= part;
    if (part > 0) ctx.emit({ t: 'hit', target: 'minion', amount: part, dmgType: type, monsterUid: legionary.uid });
  }
  let absorbed = 0;
  if (c.shield > 0) {
    absorbed = Math.min(c.shield, dmg);
    c.shield -= absorbed;
    dmg -= absorbed;
    rampartSoak(c, d, absorbed);
    brandSoak(s, ctx, d, mon, absorbed);
    if (c.shield <= 0 && c.glacial && !r.wintersPyre) {
      mon.frozenMs = 2000;
      c.glacial = false;
    }
    if (c.shield <= 0 && c.barbedWard) {
      if (r.handsForgottenChoir <= 0) {
        thornsHit(s, ctx, d, mon, c.barbedWard);
      }
      c.barbedWard = undefined;
    }
    if (c.shield <= 0 && c.recoil) {
      c.recoil = undefined;
      for (const m of aliveMonsters(c)) {
        if (cellRing(m.cell) > 1) continue;
        m.stunMs = Math.max(m.stunMs, m.isBoss ? 400 : RECOIL_STUN_MS);
        if (m.isBoss) addStagger(ctx, d, m, RECOIL_STAGGER);
      }
    }
    if (c.shield <= 0 && c.radiance) {
      if (r.handsForgottenChoir <= 0) {
        for (const m of aliveMonsters(c)) {
          if (shielded(m) || r.wintersPyre) continue;
          const radiance = secondaryHitDamage(d, monsterMitigation(m, c.radiance, 'light', treePen(d, 'light')));
          damageMonster(s, m, radiance);
          ctx.emit({ t: 'hit', target: 'monster', amount: Math.round(radiance), dmgType: 'light', monsterUid: m.uid });
        }
      }
      c.radiance = undefined;
    }
  }
  // energy shield soaks what's left after mitigation, and any hit that lands delays its recharge
  c.esDelayMs = ES_RECHARGE_DELAY_MS;
  let toEs = 0;
  if ((type !== 'chaos' || r.divineFlesh > 0) && s.es > 0 && dmg > 0) {
    toEs = Math.min(s.es, dmg);
    s.es -= toEs;
    dmg -= toEs;
  }
  if (r.mindOverFlesh && s.mana > 0) {
    const fromMana = Math.min(s.mana, (dmg * r.mindOverFlesh) / 100);
    s.mana -= fromMana;
    recordManaSpent(s, fromMana);
    dmg = Math.round(dmg - fromMana);
  }
  s.life -= dmg;
  if (s.life <= 0) deathWard(s, ctx, d);
  mon.dealtToPlayer = (mon.dealtToPlayer ?? 0) + dmg + toEs + absorbed;
  if ((mon.leechPct ?? 0) > 0 && dmg > 0) mon.life = Math.min(mon.maxLife, mon.life + (dmg * mon.leechPct) / 100);
  ctx.emit({ t: 'hit', target: 'player', amount: dmg, dmgType: type, crit: critical || undefined, absorbed: absorbed || undefined, es: Math.round(toEs) || undefined, monsterUid: mon.uid, enemyCast: enemyCast ?? undefined });
  const totalTaken = dmg + Math.round(toEs) + absorbed;
  if (r.soulTether > 0 && totalTaken > 0 && mon.life > 0 && r.handsForgottenChoir <= 0) {
    thornsHit(s, ctx, d, mon, totalTaken * 0.5 * thornsPhys(d), null);
  }
  if (r.recoupPct > 0 && taken > 0 && s.life > 0) {
    const totalRecoup = (taken * r.recoupPct) / 100;
    c.heals.push({ resource: 'life', perMs: totalRecoup / 4000, remainingMs: 4000 });
  }
  if (r.manaRecoupPct > 0 && taken > 0 && s.life > 0) c.heals.push({ resource: 'mana', perMs: (taken * r.manaRecoupPct) / 100 / 4000, remainingMs: 4000 });
  if (r.anarchistsGambit > 0 && critical && s.life > 0) {
    c.playerStunMs = Math.max(c.playerStunMs ?? 0, 1000);
    c.frozenMs = Math.max(c.frozenMs ?? 0, 1000);
  }
  if (isCast && s.life > 0 && hasAscNode(s, 'anvil_shatter')) c.mech = meterMax('rage', d.raw);
  if (s.life > 0) riposte(s, ctx, d, mon, 'landed');
  if (s.life > 0) fireTriggered(s, ctx, d, 'reprisal');
  if (s.life > 0) fireTriggered(s, ctx, d, 'opportunism');
  if (s.life > 0) triggerOnHit(s, ctx, d, taken, type);
}

function standFast(c: CombatRuntime): void {
  c.buffs = c.buffs.filter((b) => b.id !== 'stand_fast');
  c.buffs.push({ id: 'stand_fast', source: 'skill', remainingMs: 3000, durationMs: 3000, stats: { armourPct: STAND_FAST_ARMOUR } });
}

/** Any block, however it came about. */
function onBlock(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, raw: number, type: DamageType, enemyCast: MonsterInstance['castKind']): void {
  const isCast = !!enemyCast;
  const c = s.combat!;
  const r = d.raw;
  // Holy Retort: the blocked blow comes back as fire on your next attack
  if (r.holyRetort) c.retort = (c.retort ?? 0) + raw;
  let blockedDmg = 0;
  let postMitigation = mitigate(d, raw, type);
  if (type !== 'phys') postMitigation = Math.max(1, Math.round(postMitigation * (1 - r.elemTakenReduction / 100)));
  // Worldheart applies once, before the Grudge stores prevented damage and before Debt of Stone splits the hit.
  if (r.worldheart > 0) postMitigation = Math.max(1, Math.round(postMitigation * WORLDHEART_TAKEN));

  const damageFraction = r.theBuriedGrudge > 0
    ? (r.glancingBlows > 0 ? 0.65 : 0.50)
    : (r.glancingBlows > 0 ? 0.65 : 0);

  const preventedFraction = 1 - damageFraction;

  if (r.theBuriedGrudge > 0 && preventedFraction > 0) {
    const prevented = postMitigation * preventedFraction;
    const maxStorage = 3 * d.maxLife;
    s.buriedGrudgeCharge = Math.min(maxStorage, (s.buriedGrudgeCharge ?? 0) + prevented);
  }

  if (damageFraction > 0) {
    let dmg = postMitigation * damageFraction;
    if (r.revenge) noteTaken(c, dmg);
    if (r.debtOfStone > 0 && dmg > 0) {
      const deferred = dmg * 0.5;
      dmg -= deferred;
      s.debtQueue = s.debtQueue ?? [];
      s.debtQueue.push({ remainingMs: 4000, totalAmount: deferred, perMs: deferred / 4000 });
    }
    let absorbed = 0;
    if (c.shield > 0) {
      absorbed = Math.min(c.shield, dmg);
      c.shield -= absorbed;
      dmg -= absorbed;
      rampartSoak(c, d, absorbed);
      brandSoak(s, ctx, d, mon, absorbed);
    }
    let toEs = 0;
    if ((type !== 'chaos' || r.divineFlesh > 0) && s.es > 0 && dmg > 0) {
      toEs = Math.min(s.es, dmg);
      s.es -= toEs;
      dmg -= toEs;
    }
    if (r.mindOverFlesh && s.mana > 0) {
      const fromMana = Math.min(s.mana, (dmg * r.mindOverFlesh) / 100);
      s.mana -= fromMana;
    recordManaSpent(s, fromMana);
      dmg = Math.round(dmg - fromMana);
    }
    dmg = Math.round(dmg);
    s.life -= dmg;
    if (s.life <= 0) deathWard(s, ctx, d);
    mon.dealtToPlayer = (mon.dealtToPlayer ?? 0) + dmg + toEs + absorbed;
    blockedDmg = dmg;
    const totalTaken = dmg + Math.round(toEs) + absorbed;
    if (r.soulTether > 0 && totalTaken > 0 && mon.life > 0 && r.handsForgottenChoir <= 0) {
      thornsHit(s, ctx, d, mon, totalTaken * 0.5 * thornsPhys(d), null);
    }
  }
  ctx.emit({ t: 'hit', target: 'player', amount: blockedDmg, dmgType: type, blocked: true, monsterUid: mon.uid, enemyCast: enemyCast ?? undefined });
  if (r.blockHeal) s.life = Math.min(d.maxLife, s.life + (d.maxLife * r.blockHeal) / 100);
  if (r.aegisWard > 0 && d.maxEs > 0) s.es = Math.min(d.maxEs, s.es + Math.max(1, Math.round(d.armour * 0.02)));
  if (r.thornsBlock) thornsAnswer(s, ctx, d, mon, raw, type);
  blockWard(c, d);
  if (hasAscNode(s, 'anvil_temper')) anvilAnswer(s, ctx, d, mon);
  if (hasAscNode(s, 'vanguard_stand_fast')) standFast(c);
  martyrFill(s, ctx, d, raw);
  riposte(s, ctx, d, mon, 'block', isCast && mon.isBoss && hasAscNode(s, 'vanguard_phalanx'));
}

// ---------- ground ----------

/** monster ground: damage per second as a fraction of the monster's hit, and how long it lasts */
export const MONSTER_GROUND_DPS = 0.08;
export const MONSTER_GROUND_MS = 3000;
export const BOSS_NOVA_GROUND_DPS = 0.12;
export const BOSS_NOVA_GROUND_MS = 4000;

/** Surefoot: how long hazards under you do nothing after a movement skill. */
export const SUREFOOT_MS = 3000;

const groundProof = (c: CombatRuntime) => (c.groundProofMs ?? 0) > 0;

/** The element a patch of ground deals: unholy ground finds whichever you resist least. */
function groundElement(d: Derived, kind: Ground['kind']): DamageType {
  if (kind !== 'unholy') return GROUND[kind].type;
  return (['fire', 'cold', 'light'] as const).reduce((worst, t) => (d.res[t] < d.res[worst] ? t : worst));
}

function underPlayer(c: CombatRuntime, kind: Ground['kind']): boolean {
  return !groundProof(c) && c.ground.some((g) => g.cell === PLAYER_SPOT && g.kind === kind);
}

/** Royal March: at enough Momentum, fire, chill and floodwater underfoot don't touch you. */
const KINGS_MARCH_MOMENTUM = 5;
function kingsMarch(s: GameState, d: Derived, kind: Ground['kind']): boolean {
  return d.raw.kingsStride > 0 && mechanicOf(s) === 'momentum' && (s.combat?.mech ?? 0) >= KINGS_MARCH_MOMENTUM && (kind === 'burning' || kind === 'chilled' || kind === 'stormwater');
}

/** Void Ward: the shield takes its share of chaos damage that would otherwise get past it. Returns what it took. */
function chaosWarded(c: CombatRuntime, d: Derived, amount: number): number {
  if (!c.chaosAbsorb || c.shield <= 0) return 0;
  const taken = Math.min(c.shield, (amount * Math.min(100, c.chaosAbsorb)) / 100);
  c.shield -= taken;
  rampartSoak(c, d, taken);
  return taken;
}

/** How fast your actions run: cold ground, Frostbite and Undertow's Tide all drag on them. */
function actionPace(s: GameState, c: CombatRuntime, d: Derived): number {
  const ground = underPlayer(c, 'frozen') ? FROZEN_GROUND_SLOW : underPlayer(c, 'chilled') && d.raw.saltCured <= 0 && !kingsMarch(s, d, 'chilled') ? CHILLED_GROUND_SLOW : 1;
  const tideSlow = 1 - Math.min(0.5, ((c.tideStacks ?? 0) * 3) / 100);
  return ground * (1 - ((c.frostbite ?? 0) * BOSS_FROSTBITE_SLOW_PCT) / 100) * ((c.playerChillMs ?? 0) > 0 ? 1 - CHILL_SLOW_PCT / 100 : 1) * tideSlow;
}

/** A movement skill leaves whatever is under you behind: the player stays put on the field, so the hazard goes instead. */
function stepOut(s: GameState, ctx: Ctx, surefoot: boolean): void {
  const c = s.combat!;
  const left = c.ground.filter((g) => g.cell !== PLAYER_SPOT);
  if (left.length < c.ground.length) ctx.emit({ t: 'info', text: 'You step out of the hazard.', tone: 'good' });
  c.ground = left;
  thaw(c);
  if (surefoot) c.groundProofMs = SUREFOOT_MS;
}

/** A guard or a movement skill shakes off some Frostbite. */
function thaw(c: CombatRuntime): void {
  c.frostbite = Math.max(0, (c.frostbite ?? 0) - BOSS_FROSTBITE_CLEANSE);
}

/**
 * Hazards burn whatever stands on them. The player's ground hurts monsters on its cells (through their
 * resistances; chilled ground chills, shocked ground breaks armour). Monster ground sits under the player,
 * hurting through resistances and energy shield. Emergency flee and certain skills leave it behind faster.
 */
function tickGround(s: GameState, ctx: Ctx, d: Derived, dt: number): void {
  const c = s.combat!;
  if (!c.ground.length) return;
  const outPace = c.fleeing || c.buffs.some((b) => b.outpace) ? STEP_OUT_RATE : 1;
  for (const g of c.ground) {
    const t = Math.min(dt, g.remainingMs);
    const type = groundElement(d, g.kind);
    if (g.cell === PLAYER_SPOT) {
      let dmg = groundProof(c) || kingsMarch(s, d, g.kind) ? 0 : (g.dps * t) / 1000;
      if (type !== 'phys') dmg *= (1 - d.res[type] / 100) * (1 - d.raw.elemTakenReduction / 100);
      if (d.raw.worldheart > 0) dmg *= WORLDHEART_TAKEN;
      dmg *= dotTaken(d);
      if (type === 'chaos') dmg -= chaosWarded(c, d, dmg);
      const toEs = Math.min(s.es, dmg);
      s.es -= toEs;
      s.life -= dmg - toEs;
      if (d.raw.revenge) noteTaken(c, dmg);
      const source = g.sourceUid === undefined ? undefined : c.monsters.find((m) => m.uid === g.sourceUid);
      if (source) source.dealtToPlayer = (source.dealtToPlayer ?? 0) + dmg;
      c.groundAcc += dmg;
      g.remainingMs -= dt * outPace;
      continue;
    }
    for (const m of aliveMonsters(c)) {
      if (m.cell !== g.cell || shielded(m)) continue;
      if (d.raw.wintersPyre && (type === 'fire' || type === 'light')) continue;
      const dmg = monsterMitigation(m, (g.dps * t) / 1000, type, treePen(d, type), true);
      damageMonster(s, m, dmg, false, type === 'chaos' ? 1 : 0);
      m.dotAcc += dmg;
      if (!d.raw.wintersPyre && g.kind === 'chilled') m.chillMs = Math.max(m.chillMs, 500);
      if (g.kind === 'shocked') m.vulnMs = Math.max(m.vulnMs, 500);
    }
    g.remainingMs -= dt;
  }
  c.ground = c.ground.filter((g) => g.remainingMs > 0);
  // report ground damage to the player in once-a-second chunks, like damage over time on monsters
  c.groundTimer += dt;
  if (c.groundTimer >= 1000) {
    const g = c.ground.find((x) => x.cell === PLAYER_SPOT);
    if (c.groundAcc >= 1) ctx.emit({ t: 'hit', target: 'player', amount: Math.round(c.groundAcc), dmgType: g ? groundElement(d, g.kind) : 'fire', dot: true });
    c.groundAcc = 0;
    c.groundTimer = 0;
  }
}

// ---------- minions and storms (docs/GAME.md) ----------

/** Fraction of its life a minion recovers each second once the field is clear. */
export const MINION_REST_REGEN = 0.1;
/** Press Gang and Deep Toll: fraction of life they restore. */
const PRESS_GANG_HEAL = 0.15;
const DEEP_TOLL_HEAL = 0.3;
/** Abyssal Hunger: how much longer each kill keeps the Leviathan. */
const ABYSSAL_MS = 2000;
/** Crusted Hide: % less damage the Brute takes. */
const CRUSTED_HIDE = 40;

/** The player's minions. Saves from before minions have no list. */
export function army(c: CombatRuntime): Minion[] {
  return (c.minions ??= []);
}

/** Everything that takes up a hex. */
function bodies(c: CombatRuntime) {
  return [...c.monsters, ...army(c)];
}

/** Drag a monster toward you, past your own minions. */
function dragIn(c: CombatRuntime, m: MonsterInstance, nums: SkillNumbers): void {
  if (m.isBoss || m.martyr || m.life <= 0) return;
  const rings = nums.mods.specials.has('reelin') ? RINGS : nums.def.effect.drag!;
  for (let i = 0; i < rings && cellRing(m.cell) > 1 && pullCloser(c.monsters, m, army(c)); i++);
  if (nums.mods.specials.has('dragunder')) m.stunMs = Math.max(m.stunMs, 1000);
}

/** The gem on the bar a minion or storm answers to: take it off the bar and they go. */
function callerNumbers(s: GameState, d: Derived, gemId: string): SkillNumbers | null {
  const gem = s.skillBar.find((g) => g?.gemId === gemId);
  return gem ? skillNumbers(d, gem) : null;
}

/** Call up the minions the gem is short of, as far as the field has room. The ones still standing stay as they are. */
function callMinions(s: GameState, ctx: Ctx, d: Derived, nums: SkillNumbers, aimed?: MonsterInstance): void {
  const c = s.combat!;
  const { def, mods } = nums;
  const m = def.effect.minion!;
  const st = minionStats(d, nums);
  const mine = army(c).filter((x) => x.gemId === def.id);
  // a temporary minion's clock starts again when it's called back
  for (const x of mine) if (m.durationMs) x.remainingMs = x.durationMs = m.durationMs * nums.durationMult;
  const room = Math.min(st.count - mine.length, MINION_CAP - army(c).length);
  const cells = minionCells(bodies(c), aimed?.cell ?? BOSS_CELL, m.reach > 1, ctx.rng).slice(0, Math.max(0, room));
  for (const cell of cells) {
    army(c).push({
      uid: newUid(s),
      gemId: def.id,
      name: m.name,
      art: m.art,
      cell,
      life: st.life,
      maxLife: st.life,
      max: st.count,
      reach: m.reach,
      tough: mods.specials.has('crustedhide') ? CRUSTED_HIDE : undefined,
      shares: m.shares,
      taunts: m.taunts,
      attackMs: st.attackMs,
      stepMs: 0,
      remainingMs: m.durationMs && m.durationMs * nums.durationMult,
      durationMs: m.durationMs && m.durationMs * nums.durationMult,
    });
  }
  if (cells.length) ctx.emit({ t: 'area', gemId: def.id, cells });
}

/** Roll a hit for a minion or a storm: the damage is yours, but it doesn't use up anything saved for your own next attack. */
function proxyRoll(s: GameState, ctx: Ctx, d: Derived, nums: SkillNumbers, mon: MonsterInstance, sure: boolean) {
  const c = s.combat!;
  const held = { ambush: c.ambush, empowered: c.empowered, counterweightMore: c.counterweightMore, sureCrit: c.asc.sureCrit };
  c.ambush = c.empowered = c.asc.sureCrit = false;
  c.counterweightMore = 0;
  c.manaFrac = manaFraction(s, d);
  const rampart = c.rampartStored;
  if (rampart) c.rampartStored = 0;
  c.proxying = true;
  const roll = rollHit(s, ctx, d, nums, mon, sure);
  c.proxying = false;
  if (rampart) c.rampartStored = rampart;
  c.ambush = held.ambush;
  c.empowered = held.empowered;
  c.counterweightMore = held.counterweightMore;
  c.asc.sureCrit = held.sureCrit;
  return roll;
}

/** One strike of a minion or storm on everything it reaches: supports that repeat a skill's hits repeat this. */
function proxyStrike(s: GameState, ctx: Ctx, d: Derived, nums: SkillNumbers, targets: MonsterInstance[], factor: number, sure: boolean): void {
  const { mods } = nums;
  for (let pass = 0; pass <= mods.repeats; pass++) {
    const passMult = pass === 0 ? 1 : (mods.repeatDamage / 100) * (1 + d.raw.repeatMore / 100);
    const roll = proxyRoll(s, ctx, d, nums, targets[0], sure);
    if (!roll) {
      ctx.emit({ t: 'hit', target: 'monster', gemId: nums.def.id, allyUid: nums.allyUid, amount: 0, dmgType: 'phys', evaded: true, monsterUid: targets[0].uid });
      continue;
    }
    for (const m of targets) if (m.life > 0) hitMonster(s, ctx, d, nums, m, roll.byType, roll.crit, factor * passMult, roll.mega, roll.coup);
  }
}

/** A minion's turn: it hits what's in reach, with the area or chains its gem gives it. */
function minionStrike(s: GameState, ctx: Ctx, d: Derived, nums: SkillNumbers, x: Minion, target: MonsterInstance): void {
  const c = s.combat!;
  const shape = skillArea(nums);
  const alive = aliveMonsters(c).filter((m) => !m.martyr);
  let targets = [target];
  if (shape !== 'target') {
    const cells = new Set(facetedAreaCells(nums, shape, target.cell, nums.def.effect.radius));
    targets = [target, ...alive.filter((m) => m !== target && cells.has(m.cell))];
    ctx.emit({ t: 'area', gemId: nums.def.id, cells: [...cells] });
  } else if (nums.mods.chains) targets = chainFrom(target, alive, nums.mods.chains);
  const before = targets.filter((m) => m.life > 0).length;
  proxyStrike(s, ctx, d, { ...nums, allyUid: x.uid }, targets, (1 + (d.raw.minionPct + (nums.facets?.minionDamage ?? 0)) / 100) * (1 + d.raw.moreMinion / 100) * (1 + (d.raw.minionKinds * Math.max(0, new Set(army(c).map((y) => y.gemId)).size - 1)) / 100), false);
  const kills = before - targets.filter((m) => m.life > 0).length;
  if (!kills) return;
  if (nums.mods.specials.has('pressgang')) for (const y of army(c)) if (y.gemId === x.gemId) y.life = Math.min(y.maxLife, y.life + y.maxLife * PRESS_GANG_HEAL * kills);
  if (nums.mods.specials.has('abyssal') && x.remainingMs !== undefined) {
    x.remainingMs += ABYSSAL_MS * kills;
    x.durationMs = Math.max(x.durationMs ?? 0, x.remainingMs);
  }
}

/** A hit on a minion, through your armour and resistances: it shares your defences, but can't evade or block. */
function hurtMinion(ctx: Ctx, d: Derived, mon: MonsterInstance, x: Minion, raw: number, type: DamageType): void {
  if (mon.curse) raw *= 1 - mon.curse.dealLess / 100;
  if ((mon.weakenMs ?? 0) > 0) raw *= 0.8;
  const amount = Math.max(1, Math.round(mitigate(d, raw, type) * (1 - (x.tough ?? 0) / 100) * (1 - Math.min(75, d.raw.minionTaken) / 100)));
  x.life -= amount;
  ctx.emit({ t: 'hit', target: 'minion', amount, dmgType: type, monsterUid: x.uid, attackerUid: mon.uid });
}

/**
 * Minions walk and fight by themselves, and rest once the field is clear. The fallen go, and so does anyone whose gem
 * left the bar or whose time is up.
 */
function minionStep(s: GameState, ctx: Ctx, d: Derived, dt: number): void {
  const c = s.combat!;
  c.exerting = false;
  // Grave Pact: the fallen rise again, if their gem is still on the bar and there's room
  if (c.rising?.length) {
    for (const r of c.rising) r.ms -= dt;
    for (const r of c.rising.filter((x) => x.ms <= 0)) {
      if (callerNumbers(s, d, r.minion.gemId) && army(c).length < MINION_CAP) army(c).push(r.minion);
    }
    c.rising = c.rising.filter((x) => x.ms > 0);
  }
  if (!c.minions?.length) return;
  advanceMinions(c.minions, c.monsters, dt, c.lockedUid);
  for (const x of c.minions) {
    if (x.remainingMs !== undefined) x.remainingMs -= dt;
    if (!c.monsters.length) x.life = Math.min(x.maxLife, x.life + (x.maxLife * MINION_REST_REGEN * dt) / 1000);
    x.attackMs -= dt;
    if (x.attackMs > 0 || x.life <= 0) continue;
    const target = minionTarget(x, c.monsters, c.lockedUid);
    const nums = callerNumbers(s, d, x.gemId);
    if (!nums) {
      x.life = 0;
      continue;
    }
    if (!target || cellDistance(x.cell, target.cell) > x.reach) {
      x.attackMs = 0;
      continue;
    }
    x.attackMs = minionStats(d, nums).attackMs;
    minionStrike(s, ctx, d, nums, x, target);
  }
  for (const x of c.minions) if (x.life <= 0) minionFalls(s, ctx, d, x);
  c.minions = c.minions.filter((x) => x.life > 0 && (x.remainingMs === undefined || x.remainingMs > 0));
}

/** What a fallen minion leaves behind. One whose gem left the bar just goes. */
function minionFalls(s: GameState, ctx: Ctx, d: Derived, x: Minion): void {
  const c = s.combat!;
  const nums = callerNumbers(s, d, x.gemId);
  if (!nums) return;
  treeMinionDeath(c, d);
  // Grave Pact: it rises again in 3s, once per pack
  if (d.raw.minionRevive && !x.risen && c.monsters.length) {
    (c.rising ??= []).push({ minion: { ...x, uid: newUid(s), life: x.maxLife, risen: true, attackMs: 0, stepMs: 0 }, ms: 3000 });
  }
  if (nums.mods.specials.has('dyingoath')) {
    c.shield = Math.min(Math.max(c.shield, d.maxLife * DYING_OATH_CAP), c.shield + x.maxLife * DYING_OATH_SHARE);
    c.shieldMax = Math.max(c.shieldMax, c.shield);
  }
  if (!nums.mods.specials.has('funeral')) return;
  const cells = new Set(areaCells('splash', x.cell, 1));
  const targets = aliveMonsters(c).filter((m) => cells.has(m.cell) && !m.martyr);
  ctx.emit({ t: 'area', gemId: x.gemId, cells: [...cells] });
  if (targets.length) proxyStrike(s, ctx, d, nums, targets, FUNERAL_MULT, true);
}

/** Whether a storm stays around you, not where it landed. */
function stormAround(nums: SkillNumbers): boolean {
  return !!nums.def.effect.storm!.anchored || nums.mods.specials.has('crowned');
}

/** The cells a storm covers with its centre on `center`. */
function stormCells(nums: SkillNumbers, center: number): number[] {
  const radius = nums.def.effect.radius;
  if (!stormAround(nums)) return facetedAreaCells(nums, skillArea(nums), center, radius);
  return facetedAreaCells(nums, 'nova', center, nums.mods.specials.has('crowned') ? Math.max(radius ?? 0, CROWNED_RINGS) : radius);
}

/** Lay a storm where the skill lands: past what the gem keeps up, the oldest blows out. */
function raiseStorm(s: GameState, ctx: Ctx, nums: SkillNumbers, aimed?: MonsterInstance): void {
  const c = s.combat!;
  const { def } = nums;
  if (!aimed && !stormAround(nums)) return;
  const center = aimed?.cell ?? FRONT_CELL;
  const st = stormStats(nums);
  const storms = (c.storms ??= []);
  const mine = storms.filter((x) => x.gemId === def.id);
  if (mine.length >= st.max) c.storms = storms.filter((x) => !mine.slice(0, mine.length - st.max + 1).includes(x));
  const cells = stormCells(nums, center);
  c.storms!.push({ uid: newUid(s), gemId: def.id, center, cells, max: st.max, pulseMs: 0, remainingMs: st.durationMs, durationMs: st.durationMs, surged: c.asc.surging || undefined });
  // Wake: the storm took the Surge with it
  c.asc.surging = false;
  ctx.emit({ t: 'area', gemId: def.id, cells });
}

/** One strike: everything standing in the storm is hit, whenever it walked in, and it can't miss. */
function stormStrike(s: GameState, ctx: Ctx, d: Derived, nums: SkillNumbers, st: Storm): void {
  const c = s.combat!;
  const e = nums.def.effect;
  const inside = new Set(st.cells);
  const targets = aliveMonsters(c).filter((m) => inside.has(m.cell) && !m.martyr);
  if (targets.length) {
    recordManaSpent(s, d.maxMana * STORM_MANA);
    proxyStrike(s, ctx, d, nums, targets, st.surged ? 1 + (SURGE_MORE / 100) * (1 + d.raw.wellspringCascade / 100) : 1, true);
  }
  if (nums.mods.specials.has('eyewall') && c.shield > 0) c.shield = Math.min(c.shieldMax, c.shield + c.shieldMax * EYEWALL_SHARE * targets.length);
  if (nums.mods.specials.has('reaping')) st.remainingMs += REAPING_MS * targets.filter((m) => m.life <= 0).length;
  if (e.storm!.pull) {
    const rings = d.raw.ringMove ? ringSpots(c.monsters) : undefined;
    drawIn(c.monsters, army(c), st.cells, st.center);
    if (rings) ringMoved(s, ctx, d, rings);
  }
  if (e.storm!.drift && !stormAround(nums)) {
    st.center = driftCell(st.center, c.monsters);
    st.cells = stormCells(nums, st.center);
  }
}

/** Gale of Knives: storms that answer your attacks strike now. */
function stormsAnswer(s: GameState, ctx: Ctx, d: Derived): void {
  for (const st of s.combat!.storms ?? []) {
    const nums = callerNumbers(s, d, st.gemId);
    if (nums?.def.effect.storm!.onAttack) stormStrike(s, ctx, d, nums, st);
  }
}

/** Storms run their course whether or not anything is on the field, and go if their gem leaves the bar. */
function stormStep(s: GameState, ctx: Ctx, d: Derived, dt: number): void {
  const c = s.combat!;
  c.exerting = false;
  if (!c.storms?.length) return;
  // Storm's Landlord: they stay for as long as the pack does
  const held = d.raw.stormLinger > 0 && aliveMonsters(c).length > 0;
  for (const st of c.storms) {
    if (!held) st.remainingMs -= dt;
    st.pulseMs -= dt;
    const nums = callerNumbers(s, d, st.gemId);
    if (!nums || (nums.def.effect.storm!.whileShield && c.shield <= 0)) st.remainingMs = 0;
    else if (st.pulseMs <= 0) {
      st.pulseMs += stormStats(nums).everyMs;
      stormStrike(s, ctx, d, nums, st);
    }
  }
  c.storms = c.storms.filter((st) => st.remainingMs > 0);
}

// ---------- the step ----------

function playerShockPct(c: CombatRuntime, d: Derived): number {
  return SHOCK_MIN_PCT + (SHOCK_MAX_PCT - SHOCK_MIN_PCT) * Math.min(1, (c.playerBuild?.shock ?? 0) / (d.maxLife * AILMENT_THRESHOLD_PCT / 100));
}

function ailmentSources(dots: Dot[], total: number): Record<number, number> {
  const shares: Record<number, number> = {};
  if (total <= 0) return shares;
  for (const dot of dots) {
    const weight = dot.dps * dot.remainingMs / 1000 / total;
    for (const [uid, share] of Object.entries(dot.sources ?? {})) {
      const source = Number(uid);
      shares[source] = (shares[source] ?? 0) + share * weight;
    }
  }
  return shares;
}

/** Ailment damage is paid out of a monster's basic-hit budget. */
export function monsterAilments(s: GameState, d: Derived, mon: MonsterInstance, hit: number, type: DamageType): void {
  if (hit <= 0) return;
  const c = s.combat!;
  const build = (c.playerBuild ??= { burn: 0, chill: 0, shock: 0 });
  const threshold = d.maxLife * AILMENT_THRESHOLD_PCT / 100;
  if (mon.attackAilment && mon.dotShare) {
    const kind = mon.attackAilment;
    const duration = kind === 'bleed' ? Math.min(4000, mon.attackMs) : kind === 'ignite' ? IGNITE_MS : 4000;
    const amount = hit * mon.dotShare / (1 - mon.dotShare);
    const dots = (c.playerDots ??= []);
    applyDot({ dots }, { kind, dps: amount * 1000 / duration, durationMs: duration, remainingMs: duration, dealt: 0, reported: 0, gemId: mon.defId, sources: { [mon.uid]: 1 } });
    if (kind === 'burn') {
      build.burn += amount;
      if (build.burn >= threshold) {
        // Transfer the remaining burn budget into an ignite instead of granting extra free damage.
        const fuel = dots.filter((x) => x.kind === 'burn' || x.kind === 'ignite');
        const remaining = fuel.reduce((sum, x) => sum + x.dps * x.remainingMs / 1000, 0);
        c.playerDots = dots.filter((x) => x.kind !== 'burn' && x.kind !== 'ignite');
        applyDot({ dots: c.playerDots }, { kind: 'ignite', dps: remaining * 1000 / IGNITE_MS, durationMs: IGNITE_MS, remainingMs: IGNITE_MS, dealt: 0, reported: 0, gemId: mon.defId, sources: ailmentSources(fuel, remaining) });
        build.burn = 0;
      }
    }
  }
  if (type === 'cold') {
    c.playerChillMs = CHILL_MS;
    build.chill += hit;
    if (build.chill >= threshold) {
      c.frozenMs = Math.max(c.frozenMs ?? 0, FREEZE_MS);
      build.chill = 0;
    }
  }
  if (type === 'light') {
    c.playerShockMs = SHOCK_MS;
    build.shock = Math.min(threshold, build.shock + hit);
  }
}

function tickPlayerAilments(s: GameState, ctx: Ctx, d: Derived, dt: number): void {
  const c = s.combat!;
  c.playerChillMs = Math.max(0, (c.playerChillMs ?? 0) - dt);
  c.playerShockMs = Math.max(0, (c.playerShockMs ?? 0) - dt);
  if (c.playerBuild) {
    const fade = d.maxLife * AILMENT_THRESHOLD_PCT / 100 * AILMENT_DECAY_PCT / 100 * dt / 1000;
    c.playerBuild.burn = Math.max(0, c.playerBuild.burn - fade);
    c.playerBuild.chill = Math.max(0, c.playerBuild.chill - fade);
    if (!c.playerShockMs) c.playerBuild.shock = Math.max(0, c.playerBuild.shock - fade);
  }
  for (const dot of c.playerDots ?? []) {
    const time = Math.min(dt, dot.remainingMs);
    // Unbroken: Armour weighs against a second of the damage over time, as it would a hit that size
    const amount = (dot.dps * time / 1000) * dotTaken(d) * (d.raw.armourVsDot ? 1 - armourReduction(d.armour, dot.dps) : 1);
    // These ailments came from an already-mitigated hit, so resistances/Armour are not applied twice.
    const type: DamageType = dot.kind === 'poison' ? 'chaos' : dot.kind === 'bleed' ? 'phys' : 'fire';
    const es = type === 'chaos' ? chaosWarded(c, d, amount) : Math.min(s.es, amount);
    if (type !== 'chaos') s.es -= es;
    s.life -= amount - es;
    if (d.raw.revenge) noteTaken(c, amount);
    if (dot.sources) {
      for (const m of c.monsters) {
        const share = dot.sources[m.uid];
        if (share) m.dealtToPlayer = (m.dealtToPlayer ?? 0) + amount * share;
      }
    }
    if (amount > 0) c.esDelayMs = ES_RECHARGE_DELAY_MS;
    const before = dot.dealt;
    dot.dealt += amount;
    dot.remainingMs -= time;
    // Report at roughly one-second boundaries, not every 50ms simulation step.
    if (dot.remainingMs <= 0 || Math.floor(dot.dealt / Math.max(1, dot.dps)) > Math.floor(before / Math.max(1, dot.dps))) {
      ctx.emit({ t: 'hit', target: 'player', amount: Math.round(dot.dealt - (dot.reported ?? 0)), dmgType: type, dot: true });
      dot.reported = dot.dealt;
    }
  }
  c.playerDots = (c.playerDots ?? []).filter((dot) => dot.remainingMs > 0);
}

function tickDots(s: GameState, ctx: Ctx, d: Derived, dt: number): void {
  const c = s.combat!;
  const plague = ascendancyOf(s) === 'plaguewright';
  // (a Plaguewright's ailments already fill it)
  if (mechanicOf(s) === 'malice' && !plague && c.monsters.some((m) => m.life > 0 && m.dots.some((x) => x.kind === 'poison'))) gainMeter(s, d, (POISON_MALICE_PER_S * dt) / 1000);
  const bloodlust = rampaging(s) && hasAscNode(s, 'ravager_bloodlust') ? BLOODLUST_BLEED : 1;
  for (const m of aliveMonsters(c)) {
    if (plague) gainMeter(s, d, (m.dots.length * PLAGUE_MALICE_PER_S * dt) / 1000);
    // Withering Touch: your poison builds a stack of Wither every second, up to 10, and holds it for 2s
    const poisoned = m.dots.some((x) => x.kind === 'poison');
    if (d.raw.witherDot && poisoned) {
      m.witherAcc = (m.witherAcc ?? 0) + dt;
      if ((m.witherMs ?? 0) <= 0) m.wither = 0;
      while (m.witherAcc >= 1000) {
        m.witherAcc -= 1000;
        m.wither = Math.min(10, (m.wither ?? 0) + 1);
      }
      m.witherMs = 2000;
    } else if (m.witherMs) m.witherMs = Math.max(0, m.witherMs - dt);
    for (const dot of m.dots) {
      const t = Math.min(dt, dot.remainingMs);
      const prohibited = d.raw.wintersPyre && (dot.kind === 'ignite' || dot.kind === 'burn') && !dot.coldSource;
      const dmg = shielded(m) || prohibited ? 0 : (bleedDps(m, dot) * t * (dot.kind === 'poison' ? witherTaken(m) : dot.kind === 'bleed' ? bloodlust : 1)) / 1000;
      damageMonster(s, m, dmg, false, dot.kind === 'poison' ? 1 : 0);
      m.dotAcc += dmg;
      dot.dealt += dmg;
      dot.remainingMs -= dt;
      if (dot.remainingMs <= 0 && dot.burst && dot.dealt > 0) {
        const burst = secondaryHitDamage(d, dot.dealt * dot.burst);
        damageMonster(s, m, burst);
        ctx.emit({ t: 'hit', target: 'monster', amount: Math.round(burst), crit: !d.raw.woundmaker, dmgType: 'phys', monsterUid: m.uid });
      }
      if (dot.remainingMs <= 0 && (dot.kind === 'ignite' || dot.kind === 'burn') && d.raw.slothPyre > 0) {
        for (const other of aliveMonsters(c)) {
          if (other !== m) applyDot(other, { ...dot, remainingMs: dot.durationMs ?? 4000, dealt: 0 });
        }
      }
    }
    m.dots = m.dots.filter((x) => x.remainingMs > 0);
    // report damage over time in readable once-a-second chunks
    m.dotTimer += dt;
    if (m.dotTimer >= 1000) {
      if (m.dotAcc >= 1) ctx.emit({ t: 'hit', target: 'monster', amount: Math.round(m.dotAcc), dmgType: 'phys', dot: true, monsterUid: m.uid });
      m.dotAcc = 0;
      m.dotTimer = 0;
    }
  }
}

function monsterTurn(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, dt: number): void {
  if (mon.martyr || mon.weakPoint || mon.choir) return;
  rechargeMonsterEs(mon, dt);
  if ((mon.regenPct ?? 0) > 0 && mon.life > 0) mon.life = Math.min(mon.maxLife, mon.life + (mon.maxLife * mon.regenPct * dt) / 100000);
  mon.vulnMs = Math.max(0, mon.vulnMs - dt);
  if (mon.crushMs) mon.crushMs = Math.max(0, mon.crushMs - dt);
  mon.chillMs = Math.max(0, mon.chillMs - dt);
  if (mon.shockMs) mon.shockMs = Math.max(0, mon.shockMs - dt);
  if (mon.build) {
    const fade = (ailmentThreshold(mon) * AILMENT_DECAY_PCT * dt) / 100000;
    mon.build.burn = Math.max(0, mon.build.burn - fade);
    mon.build.chill = Math.max(0, mon.build.chill - fade);
    if (!mon.shockMs) mon.build.shock = Math.max(0, mon.build.shock - fade);
  }
  if (mon.rend) {
    mon.rend.remainingMs -= dt;
    if (mon.rend.remainingMs <= 0) mon.rend = undefined;
  }
  if (mon.briarMs && (mon.briarMs -= dt) <= 0) mon.briarPct = mon.briarMs = undefined;
  if (mon.curse) {
    mon.curse.remainingMs -= dt;
    if (mon.curse.remainingMs <= 0) {
      if (mechanicOf(s) === 'malice') gainMeter(s, d, CURSE_MALICE);
      collectDebt(s, ctx, mon, mon);
      mon.curse = undefined;
    }
  }
  if (mon.immuneMs && mon.immuneMs > 0) mon.immuneMs = Math.max(0, mon.immuneMs - dt);
  if (mon.isBoss) bossPhases(s, ctx, d, mon, dt);
  // any stun or freeze, whatever it came from, breaks a channel
  if (channeling(mon) && (mon.stunMs > 0 || mon.frozenMs > 0)) breakChannel(ctx, mon, s.combat ?? undefined);
  if (mon.frozenMs > 0) {
    mon.frozenMs -= dt;
    return;
  }
  if (mon.stunMs > 0) {
    mon.stunMs -= dt;
    return;
  }
  const choirHaste = mon.isBoss && s.combat?.monsters.some((m) => m.choir === 'haste' && m.life > 0) ? 1.3 : 1;
  const tetherSpeed = d.raw.soulTether > 0 ? 1.5 : 1;
  if (mon.isBoss && bossCasts(s, ctx, d, mon, dt * choirHaste * tetherSpeed)) return;
  const enrageSpeed = mon.permEnrage ? TIER_MOD_RULES.enrageSpeed : BOSS_ENRAGE_SPEED;
  const speed = (mon.enraged ? enrageSpeed : 1) * choirHaste * tetherSpeed * (d.raw.overclock ? 1.6 : 1) * (1 - Math.min(90, (mon.curse?.slow ?? 0) + (mon.curse?.attackSlow ?? 0)) / 100);
  const chill = Math.min(60, CHILL_SLOW_PCT + d.raw.chillOnHit) / 100;
  mon.attackTimer += (mon.chillMs > 0 ? dt * (1 - chill) : dt) * speed;
  if (mon.attackTimer >= mon.attackMs) {
    const minion = minionInWay(mon, army(s.combat!));
    // a melee monster still walking up holds its swing until it reaches the front rank, or meets a minion
    if (!minion && !inReach(mon)) {
      mon.attackTimer = mon.attackMs;
      return;
    }
    mon.attackTimer -= mon.attackMs;
    const enrageDmg = mon.permEnrage ? TIER_MOD_RULES.enrageDamage : BOSS_ENRAGE_DMG;
    const enrage = mon.enraged ? enrageDmg : 1;
    const critical = !!mon.critChance && chance(ctx.rng, mon.critChance / 100);
    const raw = bossDamage(mon, s.combat ?? undefined) * (mon.basicDamageMult ?? 1) * enrage * (0.85 + ctx.rng.next() * 0.3) * (critical ? mon.critMulti ?? 1.5 : 1);
    // Minions have no ailment state; fold the reserved ailment budget into their immediate damage.
    if (minion) return hurtMinion(ctx, d, mon, minion, raw / (1 - (mon.dotShare ?? 0)), mon.dmgType);
    takeHit(s, ctx, d, mon, raw, mon.dmgType, 'hit', critical);
    // some casters' spells splash hazardous ground at the player's feet
    if (mon.attackGround) layGround(s.combat!.ground, PLAYER_SPOT, monsterGround(mon, mon.dmgType), mon.damage * MONSTER_GROUND_DPS, MONSTER_GROUND_MS, mon.uid);
  }
}

/** Fresh martyrs on the free hexes nearest the boss's place in the field, and the chains go back on. */
function chainMartyrs(s: GameState, ctx: Ctx, boss: MonsterInstance): void {
  const c = s.combat!;
  const cells = freeNear(bodies(c), BOSS_CELL, ctx.rng).filter((i) => cellRing(i) >= 2).slice(0, BOSS_MARTYR_COUNT);
  for (const cell of cells) {
    const m = makeMonster({ ...MARTYR, level: boss.level }, false, newUid(s));
    m.martyr = true;
    m.damage = 0;
    m.cell = cell;
    c.monsters.push(m);
  }
  boss.chained = cells.length > 0 || undefined;
  if (cells.length) ctx.emit({ t: 'bossPhase', name: boss.name, text: "chains its martyrs: it can't be hurt until they die!" });
}

/** Echoes: a boss with several pairs moves on to the next as its life falls, and only ever forward. */
function echoStep(ctx: Ctx, mon: MonsterInstance, lifeFrac: number): void {
  if (!mon.echoes) return;
  const phase = Math.min(mon.echoes.length - 1, Math.floor((1 - lifeFrac) * mon.echoes.length));
  if (phase <= (mon.echoPhase ?? 0)) return;
  mon.echoPhase = phase;
  mon.mechanics = echoMechanics({ mechanics: [...new Set([...mon.mechanics, ...mon.echoes.flat()])], echoes: mon.echoes }, phase);
  const [a, b] = mon.echoes[phase];
  ctx.emit({ t: 'bossPhase', name: mon.name, text: `brings back ${MECHANIC_INFO[a].name.toLowerCase()} and ${MECHANIC_INFO[b].name.toLowerCase()}!` });
}

/** Life-threshold boss mechanics (enrage, ward, martyrs) and timed adds. These run even while the boss is stunned. */
function bossPhases(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, dt: number): void {
  const has = (k: BossMechanic) => mon.mechanics.includes(k);
  const lifeFrac = mon.life / mon.maxLife;
  echoStep(ctx, mon, lifeFrac);
  const mapMods = s.maps.run ? runModifiers(s) : null;
  if (mapMods?.doomedMods.has('unending_enrage') && !mon.enraged && lifeFrac <= 0.75) {
    mon.enraged = true;
    mon.permEnrage = true;
    ctx.emit({ t: 'bossPhase', name: mon.name, text: 'enters an unending rage!' });
  }
  if (mapMods?.doomedMods.has('warded_threshold') && !mon.doomedWardUsed && lifeFrac <= 0.6) {
    mon.doomedWardUsed = true;
    mon.immuneMs = 6000;
    ctx.emit({ t: 'bossPhase', name: mon.name, text: 'raises an impervious ward for 6s!' });
  }
  if (mapMods && (mapMods.tierMod === 'ground' || mapMods.arenaGround) && s.maps.run) {
    s.maps.run.groundMs = (s.maps.run.groundMs ?? 2000) - dt;
    if (s.maps.run.groundMs <= 0) {
      s.maps.run.groundMs = TIER_MOD_RULES.bossGroundEveryMs;
      const kind: GroundKind = mapMods.arenaGround ?? pick(ctx.rng, ['unholy', 'burning', 'frozen'] as const);
      layGround(s.combat!.ground, PLAYER_SPOT, kind, bossDamage(mon, s.combat ?? undefined) * TIER_MOD_RULES.bossGroundDps, TIER_MOD_RULES.bossGroundDurationMs, mon.uid);
      ctx.emit({ t: 'bossPhase', name: mon.name, text: `floods the arena: ${GROUND[kind].name.toLowerCase()} under you!` });
    }
  }
  if (has('enrage') && !mon.enraged && lifeFrac <= BOSS_ENRAGE_AT) {
    mon.enraged = true;
    ctx.emit({ t: 'bossPhase', name: mon.name, text: 'flies into a rage!' });
  }
  if (has('martyrs') && (mon.martyrWaves ?? 0) < BOSS_MARTYR_AT.length && lifeFrac <= BOSS_MARTYR_AT[mon.martyrWaves ?? 0]) {
    mon.martyrWaves = (mon.martyrWaves ?? 0) + 1;
    chainMartyrs(s, ctx, mon);
  }
  if (has('ward')) {
    if (mon.wardMax === 0 && mon.wardsUsed < BOSS_WARD_AT.length && lifeFrac <= BOSS_WARD_AT[mon.wardsUsed]) {
      mon.wardsUsed += 1;
      mon.ward = mon.wardMax = mon.maxLife * BOSS_WARD_PCT;
      mon.wardMs = BOSS_WARD_MS;
      ctx.emit({ t: 'bossPhase', name: mon.name, text: 'raises a ward — break it quickly!' });
    } else if (mon.wardMax > 0) {
      mon.wardMs -= dt;
      if (mon.ward <= 0) {
        mon.wardMax = 0;
        ctx.emit({ t: 'bossPhase', name: mon.name, text: 'loses its ward' });
      } else if (mon.wardMs <= 0) {
        mon.life = Math.min(mon.maxLife, mon.life + mon.maxLife * BOSS_WARD_HEAL);
        if (mon.twinOf && s.combat) {
          const twin = s.combat.monsters.find((m) => m.uid === mon.twinOf);
          if (twin) twin.life = mon.life;
        }
        mon.ward = mon.wardMax = 0;
        ctx.emit({ t: 'bossPhase', name: mon.name, text: 'drinks in its ward and recovers!' });
      }
    }
  }
  if (has('summon')) {
    mon.timers.summon = (mon.timers.summon ?? BOSS_SUMMON_EVERY_MS) - dt;
    if (mon.timers.summon <= 0) {
      mon.timers.summon = BOSS_SUMMON_EVERY_MS;
      const c = s.combat!;
      const adds = aliveMonsters(c).filter((x) => !x.isBoss && !x.martyr && !x.weakPoint && !x.choir).length;
      const zone = zoneDef(c.zoneId);
      const fresh: MonsterInstance[] = [];
      for (let i = adds; i < BOSS_SUMMON_COUNT; i++) fresh.push(makeMonster(pick(ctx.rng, zone.monsters), false, newUid(s), PACK_LIFE_SCALE));
      // new adds appear at the boss's side, in front of it where there's room, to shield it
      const behind = (i: number) => Number(cellRing(i) > cellRing(mon.cell));
      const near = freeNear(bodies(c), mon.cell, ctx.rng).sort((a, b) => behind(a) - behind(b));
      const placed = fresh.slice(0, near.length);
      placed.forEach((m, i) => {
        m.cell = near[i];
        c.monsters.push(m);
      });
      if (placed.length) ctx.emit({ t: 'bossPhase', name: mon.name, text: `calls for aid (+${placed.length})` });
    }
  }
  if (has('scorch')) {
    mon.timers.scorch = (mon.timers.scorch ?? BOSS_SCORCH_EVERY_MS) - dt;
    if (mon.timers.scorch <= 0) {
      mon.timers.scorch = BOSS_SCORCH_EVERY_MS;
      const kind = monsterGround(mon, mon.novaType);
      layGround(s.combat!.ground, PLAYER_SPOT, kind, bossDamage(mon, s.combat ?? undefined) * BOSS_SCORCH_DPS, BOSS_SCORCH_MS, mon.uid);
      ctx.emit({ t: 'bossPhase', name: mon.name, text: `scorches the earth: ${GROUND[kind].name.toLowerCase()} under you!` });
    }
  }
  if (has('frostbite')) frostbiteStep(s, ctx, d, mon, dt);
  if (has('plating')) platingStep(s, ctx, mon, dt);
  if (has('choir')) choirStep(s, ctx, mon, dt);
  if (has('tide')) tideStep(s, mon, dt);
  if (has('regents')) regentsStep(s, ctx, mon, dt);
  if (has('crownless')) crownlessStep(s, ctx, mon, dt);
  if (has('mirror')) mirrorStep(s, ctx, mon, dt);
  if (has('ruin_cycle')) ruinCycleStep(s, ctx, mon);
  if (has('void_shield')) voidShieldStep(ctx, mon, dt);
}

/** Ossuar's bone plating: exposes a Cracked Fault every 25s; shattering it breaks plating, missing it hardens the boss. */
function platingStep(s: GameState, ctx: Ctx, mon: MonsterInstance, dt: number): void {
  const c = s.combat!;
  if ((mon.platingBreakMs ?? 0) > 0) {
    mon.platingBreakMs = Math.max(0, mon.platingBreakMs! - dt);
    if (mon.platingBreakMs <= 0 && !mon.plated) {
      mon.plated = true;
      ctx.emit({ t: 'bossPhase', name: mon.name, text: 'reforms its bone plating!' });
    }
  }
  for (const w of c.monsters) {
    if (!w.weakPoint || w.life <= 0) continue;
    w.weakPointExpireMs = (w.weakPointExpireMs ?? 6000) - dt;
    if (w.weakPointExpireMs <= 0) {
      w.life = 0;
      w.dead = true;
      mon.platingStacks = (mon.platingStacks ?? 0) + 1;
      ctx.emit({ t: 'bossPhase', name: mon.name, text: 'the Cracked Fault seals — bone plating hardens (+15% damage)!' });
    }
  }
  c.monsters = c.monsters.filter((m) => !m.dead);
  if (!mon.plated || c.monsters.some((m) => m.weakPoint && m.life > 0)) return;
  mon.timers.plating = (mon.timers.plating ?? 25000) - dt;
  if (mon.timers.plating > 0) return;
  mon.timers.plating = 25000;
  const cell = freeNear(bodies(c), mon.cell, ctx.rng).find((i) => cellRing(i) >= 2);
  if (cell === undefined) return;
  const wp = makeMonster({ ...MARTYR, id: 'cracked_fault', name: 'Cracked Fault', level: mon.level, lifeMult: 0.35 }, false, newUid(s));
  wp.weakPoint = true;
  wp.weakPointExpireMs = 6000;
  wp.damage = 0;
  wp.cell = cell;
  c.monsters.push(wp);
  ctx.emit({ t: 'bossPhase', name: mon.name, text: 'exposes a Cracked Fault — shatter it within 6s!' });
}

const CHOIR_DEFS: Array<{ kind: NonNullable<MonsterInstance['choir']>; id: string; name: string }> = [
  { kind: 'mending', id: 'choir_mending', name: 'Choir of Mending' },
  { kind: 'wall', id: 'choir_wall', name: 'Choir of the Wall' },
  { kind: 'haste', id: 'choir_haste', name: 'Choir of Haste' },
];

function spawnChoirWave(s: GameState, ctx: Ctx, boss: MonsterInstance): void {
  const c = s.combat!;
  const cells = freeNear(bodies(c), boss.cell, ctx.rng).filter((i) => cellRing(i) >= 2).slice(0, CHOIR_DEFS.length);
  cells.forEach((cell, idx) => {
    const def = CHOIR_DEFS[idx];
    const m = makeMonster({ ...MARTYR, id: def.id, name: def.name, level: boss.level, lifeMult: 0.45 }, false, newUid(s));
    m.choir = def.kind;
    m.damage = 0;
    m.cell = cell;
    c.monsters.push(m);
  });
  if (cells.length) ctx.emit({ t: 'bossPhase', name: boss.name, text: 'summons the Choir of Vael — silence a singer to scatter the rest!' });
}

function choirStep(s: GameState, ctx: Ctx, mon: MonsterInstance, dt: number): void {
  const c = s.combat!;
  if (c.monsters.some((m) => m.choir === 'mending' && m.life > 0)) {
    mon.life = Math.min(mon.maxLife, mon.life + (mon.maxLife * 0.02 * dt) / 1000);
  }
  if (c.monsters.some((m) => m.choir && m.life > 0)) return;
  mon.timers.choir = (mon.timers.choir ?? 28000) - dt;
  if (mon.timers.choir > 0) return;
  mon.timers.choir = 28000;
  spawnChoirWave(s, ctx, mon);
}

function tideStep(s: GameState, mon: MonsterInstance, dt: number): void {
  const c = s.combat!;
  mon.timers.tide = (mon.timers.tide ?? 3000) - dt;
  if (mon.timers.tide > 0) return;
  mon.timers.tide += 3000;
  c.tideStacks = Math.min(10, (c.tideStacks ?? 0) + 1);
}

function regentsStep(s: GameState, ctx: Ctx, mon: MonsterInstance, dt: number): void {
  const c = s.combat!;
  if ((mon.guardedMs ?? 0) > 0) mon.guardedMs = Math.max(0, mon.guardedMs! - dt);
  if (mon.defId !== 'boss_twin_regents') return;
  const partner = c.monsters.find((m) => m.uid === mon.regentPartner && m.life > 0);
  if (!partner) {
    mon.guardedMs = 0;
    return;
  }
  const diff = mon.life / mon.maxLife - partner.life / partner.maxLife;
  if (Math.abs(diff) > 0.25) {
    const donor = diff > 0 ? mon : partner;
    const receiver = diff > 0 ? partner : mon;
    const transfer = (donor.maxLife * 0.04 * dt) / 1000;
    donor.life = Math.max(1, donor.life - transfer);
    receiver.life = Math.min(receiver.maxLife, receiver.life + transfer);
  }
  mon.timers.regents = (mon.timers.regents ?? 16000) - dt;
  if (mon.timers.regents > 0) return;
  mon.timers.regents = 16000;
  const guardSelf = (mon.guardedMs ?? 0) <= 0 && (partner.guardedMs ?? 0) <= 0 ? mon.life <= partner.life : (partner.guardedMs ?? 0) > 0;
  if (guardSelf) {
    mon.guardedMs = 7000;
    partner.guardedMs = 0;
    ctx.emit({ t: 'bossPhase', name: mon.name, text: 'raises Royal Guard — strike Regent Luna!' });
  } else {
    partner.guardedMs = 7000;
    mon.guardedMs = 0;
    ctx.emit({ t: 'bossPhase', name: partner.name, text: 'raises Royal Guard — strike Regent Sol!' });
  }
}

function crownlessStep(s: GameState, ctx: Ctx, mon: MonsterInstance, dt: number): void {
  const c = s.combat!;
  const lifeFrac = mon.life / mon.maxLife;
  const phase = mon.crownlessPhase ?? 1;
  if (phase === 1) {
    if (lifeFrac <= 0.66) {
      mon.crownlessPhase = 2;
      mon.plated = false;
      mon.platingBreakMs = 0;
      c.monsters = c.monsters.filter((m) => !m.weakPoint);
      mon.dmgType = 'cold';
      mon.novaType = 'light';
      spawnChoirWave(s, ctx, mon);
      ctx.emit({ t: 'bossPhase', name: mon.name, text: 'sheds its bone crown and calls the Choir of Vael!' });
      return;
    }
    platingStep(s, ctx, mon, dt);
  } else if (phase === 2) {
    if (lifeFrac <= 0.33) {
      mon.crownlessPhase = 3;
      c.monsters = c.monsters.filter((m) => !m.choir);
      mon.dmgType = 'light';
      mon.novaType = 'chaos';
      mon.timers.channel = 0;
      ctx.emit({ t: 'bossPhase', name: mon.name, text: 'unleashes the Abyssal Undertow and Twin Regent fury!' });
      return;
    }
    choirStep(s, ctx, mon, dt);
  } else {
    tideStep(s, mon, dt);
  }
}

function mirrorStep(s: GameState, ctx: Ctx, mon: MonsterInstance, dt: number): void {
  const c = s.combat!;
  mon.timers.mirror = (mon.timers.mirror ?? 12000) - dt;
  if (mon.timers.mirror > 0) return;
  mon.timers.mirror = 12000;
  mon.mirrorStance = c.lastPlayerStyle ?? 'melee';
  ctx.emit({ t: 'bossPhase', name: mon.name, text: `mirrors your ${mon.mirrorStance} stance (30% less ${mon.mirrorStance} damage taken)!` });
}

const RUIN_THRESHOLDS = [0.84, 0.68, 0.52, 0.36, 0.2] as const;

function ruinCycleStep(s: GameState, ctx: Ctx, mon: MonsterInstance): void {
  const c = s.combat!;
  const lifeFrac = mon.life / mon.maxLife;
  const phase = mon.ruinPhase ?? 1;
  if (phase > RUIN_THRESHOLDS.length || lifeFrac > RUIN_THRESHOLDS[phase - 1]) return;
  mon.ruinPhase = phase + 1;
  if (phase === 1) {
    mon.ward = mon.wardMax = mon.maxLife * BOSS_WARD_PCT;
    mon.wardMs = BOSS_WARD_MS;
    layGround(c.ground, PLAYER_SPOT, 'burning', bossDamage(mon, c) * BOSS_SCORCH_DPS, BOSS_SCORCH_MS, mon.uid);
    ctx.emit({ t: 'bossPhase', name: mon.name, text: 'Phase II: raises an Architect Ward and scorches the arena!' });
  } else if (phase === 2) {
    chainMartyrs(s, ctx, mon);
  } else if (phase === 3) {
    c.frostbite = Math.min(BOSS_FROSTBITE_MAX - 1, (c.frostbite ?? 0) + 4);
    layGround(c.ground, PLAYER_SPOT, 'frozen', bossDamage(mon, c) * BOSS_SCORCH_DPS, BOSS_SCORCH_MS, mon.uid);
    ctx.emit({ t: 'bossPhase', name: mon.name, text: 'Phase IV: freezes the floor and chills your bones!' });
  } else if (phase === 4) {
    mon.timers.channel = 0;
    ctx.emit({ t: 'bossPhase', name: mon.name, text: 'Phase V: channels Worldbreaker!' });
  } else if (phase === 5) {
    mon.enraged = true;
    mon.permEnrage = true;
    layGround(c.ground, PLAYER_SPOT, 'unholy', bossDamage(mon, c) * BOSS_SCORCH_DPS, BOSS_SCORCH_MS, mon.uid);
    ctx.emit({ t: 'bossPhase', name: mon.name, text: 'Final Phase: enters unending ruin and floods Unholy Ground!' });
  }
}

function voidShieldStep(ctx: Ctx, mon: MonsterInstance, dt: number): void {
  if ((mon.voidVulnMs ?? 0) <= 0) return;
  mon.voidVulnMs = Math.max(0, mon.voidVulnMs! - dt);
  if (mon.voidVulnMs <= 0) {
    mon.voidShielded = true;
    mon.voidBuildup = 0;
    ctx.emit({ t: 'bossPhase', name: mon.name, text: 'reforms its Void Carapace!' });
  }
}

/** Frostbite builds through the fight, faster on Frozen ground, until you freeze solid. It stops for the freeze and starts again from nothing. */
function frostbiteStep(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, dt: number): void {
  const c = s.combat!;
  if ((c.frozenMs ?? 0) > 0) return;
  mon.timers.frostbite = (mon.timers.frostbite ?? BOSS_FROSTBITE_EVERY_MS) - dt * (underPlayer(c, 'frozen') ? 2 : 1);
  if (mon.timers.frostbite > 0) return;
  mon.timers.frostbite += BOSS_FROSTBITE_EVERY_MS;
  c.frostbite = (c.frostbite ?? 0) + 1;
  if (c.frostbite < BOSS_FROSTBITE_MAX) return;
  c.frostbite = 0;
  c.frozenMs = BOSS_FROSTBITE_FREEZE_MS;
  ctx.emit({ t: 'bossPhase', name: mon.name, text: 'freezes you solid!' });
  takeHit(s, ctx, d, mon, mon.damage * BOSS_FROSTBITE_SHATTER, 'cold', 'nova');
}

/** A boss's hit, with every channel that has landed behind it, bone plating stacks, and the 5-minute arena enrage. */
function bossDamage(mon: MonsterInstance, c?: CombatRuntime): number {
  const plating = 1 + 0.15 * (mon.platingStacks ?? 0);
  const enrageSteps = c && isKeyedBossZone(c.zoneId) && (c.fightElapsedMs ?? 0) >= 300_000 ? Math.floor(((c.fightElapsedMs ?? 0) - 300_000) / 15_000) + 1 : 0;
  const softEnrage = 1 + 0.25 * enrageSteps;
  return mon.damage * (1 + BOSS_CHANNEL_SURGE * (mon.surges ?? 0)) * plating * softEnrage;
}

function channeling(m: MonsterInstance): boolean {
  return m.casting >= 0 && m.castKind === 'channel';
}

/** A channel broken in time: it fizzles and the boss staggers. */
function breakChannel(ctx: Ctx, mon: MonsterInstance, c?: CombatRuntime): void {
  mon.casting = -1;
  mon.castKind = null;
  mon.channelDmgTaken = 0;
  if (c && (mon.mechanics.includes('tide') || mon.mechanics.includes('crownless'))) c.tideStacks = 0;
  mon.timers.channel = BOSS_CHANNEL_EVERY_MS;
  mon.stunMs = Math.max(mon.stunMs, BOSS_CHANNEL_STAGGER_MS);
  ctx.emit({ t: 'interrupt', name: mon.name });
  ctx.emit({ t: 'bossPhase', name: mon.name, text: `loses ${mon.casts.channel.name} and staggers!` });
}

/** How hard a channel's pulse hits at this point in it (0–1), as a multiple of the boss's hit. */
export function channelPulse(progress: number): number {
  return BOSS_CHANNEL_PULSE_MIN + (BOSS_CHANNEL_PULSE_MAX - BOSS_CHANNEL_PULSE_MIN) * progress;
}

/** The pulses that have come due. A channel lands in the boss's own element, so a boss whose nova is the other one tests both. */
function channelPulses(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, step: number): void {
  mon.channelMs = (mon.channelMs ?? 0) + step;
  while ((mon.pulses ?? 0) < Math.floor(mon.channelMs / BOSS_CHANNEL_PULSE_MS) && s.life > 0) {
    mon.pulses = (mon.pulses ?? 0) + 1;
    takeHit(s, ctx, d, mon, bossDamage(mon, s.combat ?? undefined) * channelPulse(Math.min(1, (mon.pulses * BOSS_CHANNEL_PULSE_MS) / mon.castTotal)), mon.dmgType, 'nova', false, 'channel');
  }
}

/** Wind-ups: slam, nova and channel. Returns true while the boss is busy casting. */
function bossCasts(s: GameState, ctx: Ctx, d: Derived, mon: MonsterInstance, dt: number): boolean {
  if (mon.casting >= 0) {
    const step = dt * (1 - (mon.curse?.slow ?? 0) / 100);
    mon.casting -= step;
    if (channeling(mon) && mon.casting > 0) channelPulses(s, ctx, d, mon, step);
    if (mon.casting <= 0) {
      const kind = mon.castKind ?? 'slam';
      mon.casting = -1;
      mon.castKind = null;
      if (kind === 'channel') {
        mon.timers.channel = BOSS_CHANNEL_EVERY_MS;
        takeHit(s, ctx, d, mon, bossDamage(mon, s.combat ?? undefined) * BOSS_CHANNEL_LAND_MULT, mon.dmgType, 'nova', false, 'channel');
        mon.surges = (mon.surges ?? 0) + 1;
        if (s.combat && (mon.mechanics.includes('tide') || mon.mechanics.includes('crownless'))) {
          s.combat.tideStacks = Math.min(10, (s.combat.tideStacks ?? 0) + 3);
        }
        ctx.emit({ t: 'bossPhase', name: mon.name, text: `lands ${mon.casts.channel.name} and grows stronger!` });
      } else if (kind === 'nova') {
        mon.timers.nova = BOSS_NOVA_EVERY_MS;
        takeHit(s, ctx, d, mon, bossDamage(mon, s.combat ?? undefined) * BOSS_NOVA_MULT, mon.novaType, 'nova');
        // a nova catches everything on the field, so a boss fight wears minions down
        for (const x of army(s.combat!)) hurtMinion(ctx, d, mon, x, bossDamage(mon, s.combat ?? undefined) * BOSS_NOVA_MULT, mon.novaType);
        // the blast leaves the ground under the player burning, frozen or charged
        layGround(s.combat!.ground, PLAYER_SPOT, monsterGround(mon, mon.novaType), bossDamage(mon, s.combat ?? undefined) * BOSS_NOVA_GROUND_DPS, BOSS_NOVA_GROUND_MS, mon.uid);
      } else {
        mon.timers.slam = BOSS_SLAM_EVERY_MS;
        takeHit(s, ctx, d, mon, bossDamage(mon, s.combat ?? undefined) * BOSS_SLAM_MULT, mon.slamType ?? mon.dmgType, 'slam');
      }
    }
    return true;
  }
  for (const kind of ['channel', 'slam', 'nova'] as const) {
    if (!mon.mechanics.includes(kind)) continue;
    const left = (mon.timers[kind] ?? 0) - dt;
    mon.timers[kind] = left;
    if (left <= 0) {
      mon.castKind = kind;
      mon.casting = mon.castTotal = mon.casts[kind].ms;
      mon.channelMs = mon.pulses = 0;
      mon.channelDmgTaken = 0;
      ctx.emit({ t: 'bossCast', name: mon.name, kind, skill: mon.casts[kind].name });
      triggerInstilled(s, ctx, 'bossCast');
      return true;
    }
  }
  return false;
}

/** Advance combat by dt ms. Returns true when active buffs may have changed (stats need recomputing). */
export function combatStep(s: GameState, ctx: Ctx, dt: number, d: Derived): boolean {
  const c = s.combat;
  if (!c) return false;
  for (let i = 0; i < s.flaskSlots.length; i++) {
    const flask = s.flaskSlots[i];
    if (!flask) continue;
    if (flask.flaskId === FISHING_FLASK && hasFishingPrize(s, 4)) {
      flask.charges = Math.min(flaskCapacity(s, flask), flask.charges + dt / 100);
    }
    const evergreen = flaskHasInfusion(flask, 'evergreen');
    if (evergreen) {
      flask.charges = Math.min(flaskCapacity(s, flask), flask.charges + (dt / 5000) * evergreen.strength);
    }
    if (flaskHasInfusion(flask, 'last_breath') && d.maxLife > 0 && s.life / d.maxLife < 0.35 && !flaskActive(s, flask.flaskId)) {
      useFlask(s, ctx, i, true);
    }
  }
  if (isKeyedBossZone(c.zoneId) && c.monsters.some((m) => m.isBoss && m.life > 0)) {
    c.fightElapsedMs = (c.fightElapsedMs ?? 0) + dt;
  }
  tickDpsMeter(c, dt);
  tickTreeEvents(c, dt);
  tickTreeHits(c, dt);
  returnArrows(s, ctx, dt);
  tickPlayerAilments(s, ctx, d, dt);
  tickDebt(s, ctx, dt, d);
  if (checkDeath(s, ctx, d)) return true;

  // timers, buffs and recovery. Warlord's Call: Warcries hold while the pack still stands
  const linger = d.raw.warcryLinger > 0 && aliveMonsters(c).length > 0;
  for (const b of c.buffs) if (!(linger && b.warcry)) b.remainingMs -= dt;
  const expired = c.buffs.filter((b) => b.remainingMs <= 0);
  c.buffs = c.buffs.filter((b) => b.remainingMs > 0);
  if (!c.holdShield && !d.raw.livingRampart && expired.some((b) => b.source === 'skill' && SHIELD_SKILLS.includes(b.id))) {
    // Glass Rampart: a shield that lasts strikes for what it has left
    if (d.raw.glassRampart > 0 && c.shield > 0) strikeAll(s, ctx, d, ((c.shield * d.raw.glassRampart) / 100) * d.typeMult.phys, 'phys');
    c.shield = 0;
    c.glacial = false;
    c.barbedWard = undefined;
    c.recoil = undefined;
    c.radiance = undefined;
  }
  const cooled = underPlayer(c, 'stormwater') && !kingsMarch(s, d, 'stormwater') ? dt * STORMWATER_COOLDOWN : dt;
  for (let i = 0; i < c.cooldowns.length; i++) c.cooldowns[i] = Math.max(0, c.cooldowns[i] - cooled);
  c.evadeMs = Math.max(0, c.evadeMs - dt);
  if (c.extraMs) for (const k of Object.keys(c.extraMs) as (keyof typeof c.extraMs)[]) c.extraMs[k] = Math.max(0, (c.extraMs[k] ?? 0) - dt);
  if (c.usedMs) for (const k of Object.keys(c.usedMs)) c.usedMs[k] = Math.max(0, c.usedMs[k] - dt);
  if (c.groundProofMs) c.groundProofMs = Math.max(0, c.groundProofMs - dt);
  if (c.frozenMs) c.frozenMs = Math.max(0, c.frozenMs - dt);
  if (c.playerStunMs) c.playerStunMs = Math.max(0, c.playerStunMs - dt);
  if (c.frostbite && !c.monsters.some((m) => m.life > 0 && m.mechanics.includes('frostbite'))) c.frostbite = 0;
  if (classMechanicsStep(s, ctx, d, dt)) return true;

  const recovery = (underPlayer(c, 'unholy') ? UNHOLY_RECOVERY : 1) * zoneDebuffEffect(s, c.buffs).recoveryMult;
  for (const h of c.heals) {
    const t = Math.min(dt, h.remainingMs);
    if (h.resource === 'mana') gainMana(s, d, h.perMs * t);
    else if (!(h.isFlask && d.raw.borrowedTomorrow > 0)) s.life += h.perMs * t * recovery;
    h.remainingMs -= dt;
    if (h.remainingMs <= 0 && h.karuiEndFull) s.life = d.maxLife;
  }
  c.heals = c.heals.filter((h) => h.remainingMs > 0);
  const regenPct = c.buffs.reduce((a, b) => a + (b.regenPct ?? 0), 0);
  let regen = d.lifeRegen + (d.maxLife * regenPct) / 100;
  if (d.raw.borrowedTomorrow > 0 || d.raw.stillHeartActive > 0) {
    regen = Math.min(0, regen);
  }
  const regenned = s.life + ((regen > 0 ? regen * recovery : regen) * dt) / 1000;
  // a draining buff (Berserk or Blood God's Frenzy) never kills you by itself
  s.life = Math.min(d.maxLife, regen < 0 || regenPct < 0 ? Math.max(Math.min(s.life, 1), regenned) : regenned);
  const esRegenPct = c.buffs.reduce((a, b) => a + (b.esRegenPct ?? 0), 0);
  if (esRegenPct) s.es = Math.min(d.maxEs, s.es + (d.maxEs * esRegenPct * dt) / 100000);
  if (d.esRecovery > 0 && d.maxEs > 0) {
    s.es = Math.min(d.maxEs, s.es + (d.esRecovery * recovery * dt) / 1000);
  }
  gainMana(s, d, (d.manaRegen * dt) / 1000);
  // there's no natural regen in a fight, so a flight that has shaken off every monster is a breather
  if (c.fleeing && !c.monsters.length) {
    s.life = Math.min(d.maxLife, s.life + (d.maxLife * FLEE_BREATHER_REGEN * dt) / 1000);
    gainMana(s, d, (d.maxMana * FLEE_BREATHER_REGEN * dt) / 1000);
  }
  c.esDelayMs = Math.max(0, c.esDelayMs - dt);
  // Unbroken Ward: being hit only slows the recharge to half
  if ((c.esDelayMs <= 0 || d.raw.esSteady) && d.esRecharge > 0) s.es = Math.min(d.maxEs, s.es + (d.esRecharge * dt * (c.esDelayMs > 0 ? 0.5 : 1)) / 1000);

  // instilled flasks
  if (s.life < d.maxLife * 0.5) {
    triggerInstilled(s, ctx, 'lowLife');
  }
  if (d.maxMana > 0 && s.mana < d.maxMana * INSTILL_LOW_MANA) {
    triggerInstilled(s, ctx, 'lowMana');
  }
  if ((c.frostbite ?? 0) >= BOSS_FROSTBITE_INSTILL_AT) triggerInstilled(s, ctx, 'frostbite');
  if (aliveMonsters(c).some((m) => cellRing(m.cell) > 1)) triggerInstilled(s, ctx, 'enemyRanged');
  for (let i = 0; i < s.flaskSlots.length; i++) {
    const f = s.flaskSlots[i];
    if (f?.instill === 'fullCharges' && f.charges >= flaskCapacity(s, f) && !flaskActive(s, f.flaskId)) {
      useFlask(s, ctx, i, true);
    }
  }

  autoFlee(s, ctx, d);
  advanceSpawns(s, ctx, dt);
  shakeOff(s, ctx, dt);
  stormStep(s, ctx, d, dt);
  // a wind-up goes on across the gap between packs, so the blow is ready for the next one
  if (!c.monsters.length) {
    if (c.windup) c.actionMs = Math.max(0, c.actionMs - dt);
    minionStep(s, ctx, d, dt);
    return expired.length > 0;
  }

  // damage over time
  tickDots(s, ctx, d, dt);
  tickGround(s, ctx, d, dt);
  reapDead(s, ctx, d);
  // burning ground can finish you off even as the last monster falls
  if (checkDeath(s, ctx, d) || !c.monsters.length) return true;

  // the player's turn (an overheated Overclock sits it out, and so does anyone frozen solid or stunned)
  const frozen = (c.frozenMs ?? 0) > 0 || (c.playerStunMs ?? 0) > 0;
  if (c.overheatMs > 0) c.overheatMs -= dt;
  else if (!frozen) c.actionMs -= dt * actionPace(s, c, d);
  if (c.windup && c.actionMs > 0) guardBreaksIn(s, ctx, d);
  if (c.actionMs <= 0 && !frozen) {
    const landed = !c.windup || landBlow(s, ctx, d);
    if (!s.combat || !c.monsters.length) return true;
    // instant skills don't use up the turn: fire them and choose again. Each goes on cooldown,
    // so this ends on a skill that takes time (at worst the Default Attack); the cap is a safety net
    for (let n = 0; landed && n < 8; n++) {
      const choice = chooseSkill(s, d);
      if (choice.closeIn) {
        closeIn(s, ctx, d, choice.target!);
        break;
      }
      if (choice.slot < 0 && !choice.target) {
        // nothing in reach and no way in: wait for the field to change
        c.using = null;
        c.closingUid = undefined;
        c.actionTotal = IDLE_MS;
        c.actionMs = Math.max(c.actionMs + IDLE_MS, IDLE_MS * 0.5);
        break;
      }
      if (!choice.manual && choice.slot >= 0 && choice.slot < 4) c.rotationNext = (choice.slot + 1) % 4;
      if (choice.nums.def.tags.includes('heavy')) {
        startWindup(s, ctx, d, choice);
        break;
      }
      performSkill(s, ctx, d, choice.slot, choice.nums, choice.manual, choice.target, choice.aim);
      reapDead(s, ctx, d);
      if (!s.combat || !c.monsters.length) return true;
      if (choice.nums.actionMs <= 0) continue;
      // Blind Fury: 50% faster while you're under half Life
      const fury = choice.nums.mods.specials.has('blind_fury') && s.life < d.maxLife * 0.5 ? 1.5 : 1;
      const time = choice.nums.actionMs / (1 + 0.06 * c.flurryStacks) / fury;
      c.actionTotal = time;
      c.actionMs = Math.max(c.actionMs + time, time * 0.5);
      break;
    }
  }

  if (ascendancyOf(s) === 'falconer') {
    hawkStep(s, ctx, d, dt);
    reapDead(s, ctx, d);
    if (!c.monsters.length) return true;
  }

  minionStep(s, ctx, d, dt);
  reapDead(s, ctx, d);
  if (!c.monsters.length) return true;

  // Maps mechanics ticks: doom decay, mark expiry, totem attacks
  // Doom Haste and Doom Accelerant on the bar: Doom holds 50% longer and fades half as fast
  const doomSlow = aliveMonsters(c).some((m) => m.doom) && (barHas(s, d, 'doom_haste') || barHas(s, d, 'doom_accelerant'));
  for (const m of aliveMonsters(c)) {
    if (m.doom && m.doom > 0) {
      // Doom holds for a grace period after the last Doom hit, then fades by 1 each second
      m.doomDecayMs = (m.doomDecayMs ?? 0) + dt;
      if (m.doomDecayMs >= DOOM_GRACE_MS * (doomSlow ? 1.5 : 1)) { if (m.doomDealt) m.doomDealt *= Math.max(0, m.doom - 1) / m.doom; m.doom = Math.max(0, m.doom - 1); m.doomDecayMs -= doomSlow ? 2000 : 1000; }
    }
    // Hunter's Brand: marks don't run out
    if (m.mark && !d.raw.markPersist) { m.mark.remainingMs -= dt; if (m.mark.remainingMs <= 0) m.mark = undefined; }
    if (m.chaosShredMs) m.chaosShredMs = Math.max(0, m.chaosShredMs - dt);
    if (m.weakenMs) m.weakenMs = Math.max(0, m.weakenMs - dt);
  }
  if (c.hairTriggerMs) c.hairTriggerMs = Math.max(0, c.hairTriggerMs - dt);
  if (c.corpses) {
    c.corpseFadeMs = (c.corpseFadeMs ?? 0) + dt;
    if (c.corpseFadeMs >= 2000) { c.corpses -= 1; c.corpseFadeMs = 0; }
  }
  if (c.totems?.length) {
    const maxTotems = 1 + d.raw.totemMax + (c.totems.some((t) => t.specials?.includes('twin_totems')) ? 1 : 0);
    while (c.totems.length > maxTotems) {
      const removed = c.totems.shift()!;
      totemEnds(s, ctx, d, removed);
    }
    if (c.totems.length) totemStep(s, ctx, d, dt);
  }

  // the monsters' turn
  advanceMonsters(c.monsters, dt, new Set(c.ground.filter((g) => g.cell >= 0).map((g) => g.cell)), army(c));
  for (const m of aliveMonsters(c)) {
    monsterTurn(s, ctx, d, m, dt);
    if (s.life <= 0) break;
  }
  reapDead(s, ctx, d);
  checkDeath(s, ctx, d);
  return true;
}

/** Die if life ran out (Eternal Hunger: not while it's fed). Returns true when the fight is over. */
function checkDeath(s: GameState, ctx: Ctx, d: Derived): boolean {
  const c = s.combat;
  if (!c) return true;
  if (s.life > 0) return false;
  if (d.raw.eternalHunger && c.hungerMs > 0) {
    s.life = 1;
    return false;
  }
  die(s, ctx, d);
  return true;
}

/** Meter upkeep, Overclock heat and Eternal Hunger. Returns true if the player died. */
function classMechanicsStep(s: GameState, ctx: Ctx, d: Derived, dt: number): boolean {
  const c = s.combat!;
  ensureMechanicFields(c);
  const r = d.raw;
  const fighting = aliveMonsters(c).length > 0;
  c.riposteMs = Math.max(0, c.riposteMs - dt);
  c.momentumHitGraceMs = Math.max(0, (c.momentumHitGraceMs ?? 0) - dt);
  if (c.manaSpent?.length) {
    for (const payment of c.manaSpent) payment.remainingMs -= dt;
    c.manaSpent = c.manaSpent.filter((payment) => payment.remainingMs > 0);
  }
  const mech = mechanicOf(s);
  ascendancyStep(s, ctx, d, dt, fighting);
  if (mech === 'rage' && !fighting && !r.endlessFury && !rampaging(s)) c.mech = Math.max(0, c.mech - (RAGE_DECAY_PER_S * (1 - Math.min(100, r.rageDecay) / 100) * dt) / 1000);
  if (mech === 'momentum' && r.perpetualMotion) c.mech = Math.max(0, c.mech - dt / 1000);
  // Exertion decays out of combat at 1 per second
  if (!fighting && c.exertion) c.exertion = Math.max(0, c.exertion - dt / (barHas(s, d, 'hasty_exertion') ? 2000 : 1000));
  if (r.exertionFloor && (c.exertion ?? 0) < exertionFloor(d)) c.exertion = exertionFloor(d);

  if (r.overclock && fighting && c.overheatMs <= 0) {
    c.heatMs += dt;
    if (c.heatMs >= OVERCLOCK_HEAT_MS) {
      c.heatMs = 0;
      c.overheatMs = OVERHEAT_MS;
      // Cold Engine: the heat leaves as damage
      if (r.coldEngine > 0) strikeAll(s, ctx, d, ((c.engineDealt ?? 0) * r.coldEngine) / 100, 'cold');
      c.engineDealt = 0;
      ctx.emit({ t: 'info', text: 'Overheated! You lock up for 2s.', tone: 'warn' });
    }
  }

  if (r.eternalHunger) {
    if (!fighting) c.hungerMs = HUNGER_MS;
    else {
      c.hungerMs -= dt;
      if (c.hungerMs <= 0) {
        ctx.emit({ t: 'info', text: 'Your Hunger starves, and takes you with it.', tone: 'warn' });
        s.life = 0;
        die(s, ctx, d);
        return true;
      }
    }
  }
  return false;
}

// ---------- flask management ----------

export function equipFlask(s: GameState, uid: number, slot: number): void {
  const idx = s.storage.flaskStash.findIndex((f) => f.uid === uid);
  if (idx < 0) return;
  const f = s.storage.flaskStash[idx];
  const kind = flaskStats(f).def.kind;
  if (FLASK_SLOT_TYPES[slot] && FLASK_SLOT_TYPES[slot] !== kind) {
    const matching = FLASK_SLOT_TYPES.findIndex((k, i) => k === kind && !s.flaskSlots[i]);
    if (matching >= 0) slot = matching;
    else {
      const firstOfType = FLASK_SLOT_TYPES.findIndex((k) => k === kind);
      if (firstOfType >= 0) slot = firstOfType;
    }
  }
  s.storage.flaskStash.splice(idx, 1);
  const prev = s.flaskSlots[slot];
  if (prev) s.storage.flaskStash.push(prev);
  s.flaskSlots[slot] = f;
}

/** Put a spare flask in the first empty belt slot matching its kind (1 Life, 1 Mana, 2 Utility). Returns why it couldn't, or null. */
export function wearFlask(s: GameState, uid: number): string | null {
  const f = s.storage.flaskStash.find((x) => x.uid === uid);
  if (!f) return 'Flask not found';
  const kind = flaskStats(f).def.kind;
  const slot = s.flaskSlots.findIndex((curr, idx) => !curr && FLASK_SLOT_TYPES[idx] === kind);
  if (slot < 0) {
    if (kind === 'life') return 'Your belt already holds a Life flask';
    if (kind === 'mana') return 'Your belt already holds a Mana flask';
    return 'Your belt already holds 2 Utility flasks';
  }
  equipFlask(s, uid, slot);
  return null;
}

export function unequipFlask(s: GameState, slot: number): void {
  const f = s.flaskSlots[slot];
  if (!f) return;
  s.storage.flaskStash.push(f);
  s.flaskSlots[slot] = null;
}
