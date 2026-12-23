import { affixDef } from '../data/affixes';
import { CORRUPTION_IMPLICITS } from '../data/corruption';
import { ANOINT_NOTABLES, CATALYST_DEFS, EXPERIMENTED_FRAMES } from '../data/skillingCraft';
import { perkTotals } from '../data/achievements';
import { actBossZone, zoneDef } from '../data/zones';
import { astrologyStats, unlockedInRegion } from './astrology';
import { classDef } from '../data/classes';
import { BASE_ATTACK_MS, RESERVE_PCT } from '../data/gems';
import { baseDef, type WeaponFamily } from '../data/bases';
import { flaskDef } from '../data/flasks';
import { FISHING_FLASK } from '../data/fishing';
import { MAP_RARITY } from '../data/hideout';
import { ASCENDANCY_BY_ID, ASCENDANCY_NODE_BY_ID } from '../data/ascendancies';
import { PASSIVE_BY_ID } from '../data/passiveTree';
import { STAT_KEYS, type Buff, type DamageType, type GameState, type Item, type RolledMod, type StatKey, type Stats } from './types';
import { ascendancyOf, unwrittenNodeOf } from './ascendancy';
import { characterLevel } from './character';
import { hasFishingPrize } from './fishing';
import { collectionProgress } from './codex';
import { globalSkillBuffStats } from './globalBuffs';
import { MEGA_CRIT_MULTI, mechanicStats } from './mechanics';
import { prepStats } from './prep';
import { forgeImplicits } from '../data/forging';
import { woodImplicits } from './woodcrafting';
import { attackPhys, generalIncreased, kindIncreased, spellLight, VEIL_ELEM, weaponIncreased, type TreeIncreased } from './treeRules/stacking';
import { applyClassFavor } from './uniqueRules';

// built once: deriveStats runs every tick, and rebuilding this took most of a sim run
let zeroStats: Stats | null = null;

export function emptyStats(): Stats {
  zeroStats ??= Object.fromEntries(STAT_KEYS.map((k) => [k, 0])) as Stats;
  return { ...zeroStats };
}

/** `into` can be a sparse total: pass `{}` rather than emptyStats() for anything rawStats adds every step. */
export function addStats(into: Partial<Stats>, from: Partial<Record<StatKey, number>>, mult = 1): void {
  for (const k in from) into[k as StatKey] = (into[k as StatKey] ?? 0) + (from[k as StatKey] ?? 0) * mult;
}

export function accessoryMod(item: Item, mod: RolledMod): RolledMod {
  if (!item.quality || mod.crafted) return mod;
  const slot = baseDef(item.baseId).slot;
  if (slot !== 'ring' && slot !== 'amulet' && slot !== 'belt') return mod;
  const multiplier = 1 + item.quality / 100;
  return { ...mod, values: mod.values.map((value) => Math.round(value * multiplier)) };
}

const PHYS_ENCHANT_KEYS = new Set<StatKey>(['physMin', 'physMax', 'localPhysPct', 'physPct', 'bleedPct']);
const DEF_ENCHANT_KEYS = new Set<StatKey>(['armour', 'evasion', 'energyShield', 'localArmourPct', 'localEvasionPct', 'localEsPct', 'armourPct', 'evasionPct', 'energyShieldPct']);

/** Stat contributions of one item's implicits and mods (not base defences). */
export function itemStats(item: Item): Partial<Record<StatKey, number>> {
  const out: Partial<Record<StatKey, number>> = {};
  const add = (k: StatKey, v: number) => (out[k] = (out[k] ?? 0) + v);
  const base = baseDef(item.baseId);
  if (!item.lostBaseImplicits) for (const imp of base.implicits ?? []) add(imp.stat, imp.value);
  if (item.corruptionImplicit) {
    const implicit = CORRUPTION_IMPLICITS[item.corruptionImplicit.id];
    if (implicit) add(implicit.stat, item.corruptionImplicit.value);
  }
  for (const imp of forgeImplicits(item)) add(imp.stat, imp.value);
  for (const imp of woodImplicits(item)) add(imp.stat, imp.value);
  for (const m of [...item.prefixes, ...item.suffixes]) {
    const a = affixDef(m.affixId);
    // Momentum keeping became a flat 1 stack (it was a %): uniques found before then still hold the old % value
    if (m.affixId === 'u_momentum_retain') { add('momentumRetain', 1); continue; }
    const { values } = accessoryMod(item, m);
    a.stats.forEach((k, i) => {
      let v = values[a.linked ? 0 : i] ?? 0;
      if (item.catalyst && CATALYST_DEFS[item.catalyst.kind].stats.includes(k)) v = Math.round(v * (1 + item.catalyst.quality / 100));
      if (item.contrabandEnchant === 'weapon_phys_amp' && PHYS_ENCHANT_KEYS.has(k)) v = Math.round(v * 1.15);
      if (item.contrabandEnchant === 'body_def_amp' && DEF_ENCHANT_KEYS.has(k)) v = Math.round(v * 1.12);
      add(k, v);
    });
  }
  if (item.contrabandEnchant === 'weapon_phys_amp') add('attackSpeedPct', -8);
  if (item.heartwoodImplicit) add(item.heartwoodImplicit.stat, item.heartwoodImplicit.value);
  if (item.metallurgicalTemper) {
    const t = item.metallurgicalTemper;
    add(t.stat, t.value);
    if (t.id === 'temper_armour_def') {
      add('localEvasionPct', t.value);
      add('localEsPct', t.value);
    }
  }
  const frame = item.experimentedFrame ? EXPERIMENTED_FRAMES.find((f) => f.id === item.experimentedFrame) : undefined;
  if (frame) for (const [k, v] of Object.entries(frame.stats)) add(k as StatKey, v ?? 0);
  const anoint = item.anointed ? ANOINT_NOTABLES.find((n) => n.id === item.anointed) : undefined;
  if (anoint) for (const [k, v] of Object.entries(anoint.stats)) add(k as StatKey, v ?? 0);
  if (item.celestialBlessing) add(item.celestialBlessing.stat, item.celestialBlessing.value);
  if (item.saltCured) {
    add('allRes', 20);
    add('lifeMore', 10);
    add('saltCured', 1);
  }
  if (item.doomImplicit) {
    if (item.doomImplicit === 'doom_all_res') add('allRes', 16);
    else if (item.doomImplicit === 'doom_damage') { add('physPct', 20); add('elemPct', 20); }
    else if (item.doomImplicit === 'doom_max_life') add('lifePct', 10);
    else if (item.doomImplicit === 'doom_crit') add('critMulti', 35);
  }
  return out;
}

/**
 * Local mods (docs/GAME.md): on an armour piece or shield, flat and % defence mods change only that
 * piece's own armour, evasion and energy shield. On a weapon, flat and % physical damage change only
 * that weapon's damage. Rings, amulets and belts have no local stats: everything there is global.
 */
const LOCAL_DEFENCE_KEYS: StatKey[] = ['armour', 'evasion', 'energyShield', 'localArmourPct', 'localEvasionPct', 'localEsPct'];
const LOCAL_WEAPON_KEYS: StatKey[] = ['physMin', 'physMax', 'localPhysPct'];

/** An armour piece's armour, evasion and energy shield after its local mods. */
export function itemDefences(item: Item): { armour: number; evasion: number; energyShield: number } {
  const base = baseDef(item.baseId);
  const st = itemStats(item);
  const bq = 1 + (item.baseQuality ?? 0) / 100;
  const local = (b: number | undefined, flat: StatKey, pct: StatKey) => Math.round(((b ?? 0) * bq + (st[flat] ?? 0)) * (1 + ((st[pct] ?? 0) + (item.quality ?? 0)) / 100));
  return {
    armour: local(base.armour, 'armour', 'localArmourPct'),
    evasion: local(base.evasion, 'evasion', 'localEvasionPct'),
    energyShield: local(base.energyShield, 'energyShield', 'localEsPct'),
  };
}

/** A weapon's physical damage after its local mods. */
export function weaponPhys(item: Item): [number, number] {
  const base = baseDef(item.baseId);
  const st = itemStats(item);
  const [lo, hi] = base.phys ?? [2, 5];
  const mult = 1 + ((st.localPhysPct ?? 0) + (item.quality ?? 0)) / 100;
  const bq = 1 + (item.baseQuality ?? 0) / 100;
  return [Math.round((lo * bq + (st.physMin ?? 0)) * mult), Math.round((hi * bq + (st.physMax ?? 0)) * mult)];
}

/** Stats from allocated character-tree nodes, including chosen mastery bonuses. */
export function passiveStats(ids: string[], masteries: Record<string, number> = {}): Stats {
  const st = emptyStats();
  for (const id of ids) {
    const n = PASSIVE_BY_ID[id];
    if (!n) continue;
    addStats(st, n.stats);
    if (n.options) {
      const opt = n.options?.[masteries[id] ?? -1];
      if (opt) addStats(st, opt.stats);
    }
  }
  return st;
}

/**
 * The same totals as passiveStats, holding only the stats the tree touches, and remembered while the tree is unchanged.
 * rawStats runs every 50 ms step of a fight, and adding the full stat list each time took most of an offline catch-up.
 * Each stat is summed node by node in the same order, so the numbers come out exactly the same.
 */
let passiveCache: { key: string; stats: Readonly<Partial<Record<StatKey, number>>> } | null = null;

function passiveTotals(ids: string[], masteries: Record<string, number> = {}): Readonly<Partial<Record<StatKey, number>>> {
  let key = ids.join(',');
  for (const id of ids) if (PASSIVE_BY_ID[id]?.options) key += `|${id}=${masteries[id] ?? -1}`;
  if (passiveCache?.key === key) return passiveCache.stats;
  const out: Partial<Record<StatKey, number>> = {};
  const add = (from: Partial<Record<StatKey, number>>) => {
    for (const k in from) out[k as StatKey] = (out[k as StatKey] ?? 0) + (from[k as StatKey] ?? 0);
  };
  for (const id of ids) {
    const n = PASSIVE_BY_ID[id];
    if (!n) continue;
    add(n.stats);
    if (n.options) {
      const opt = n.options?.[masteries[id] ?? -1];
      if (opt) add(opt.stats);
    }
  }
  passiveCache = { key, stats: Object.freeze(out) };
  return passiveCache.stats;
}

export interface Attributes {
  str: number;
  dex: number;
  int: number;
}

export interface Derived {
  raw: Stats;
  combatLevel: number;
  attributes: Attributes;
  accuracy: number;
  maxLife: number;
  lifeRegen: number;
  maxMana: number;
  manaRegen: number;
  maxEs: number;
  /** energy shield recharged per second once recharge has started */
  esRecharge: number;
  /** continuous energy shield recovery per second from converted mana regeneration (Hollow Circuit) */
  esRecovery: number;
  armour: number;
  evasion: number;
  hit: Record<DamageType, [number, number]>;
  /** `hit` as spells see it: without the flat damage only attacks gain */
  hitForSpells: Record<DamageType, [number, number]>;
  /** flat elemental and chaos damage added to spells only (full effectiveness) */
  spellHit: Record<'fire' | 'cold' | 'light' | 'chaos', [number, number]>;
  /** flat physical damage wind-up and slam skills gain from Life, increases included */
  slamFlat: number;
  /** increased Damage for attacks or spells only, from other stats */
  treeInc: TreeIncreased;
  /** the % increased Damage of every kind that typeMult already holds */
  generalInc: number;
  /** increased Damage over Time, and the multiplier crit gives it */
  dotInc: number;
  dotMore: number;
  /** increased-damage multipliers, for spells and skills that don't use weapon hits */
  physMult: number;
  elemMult: number;
  /** per-type multipliers (elemental includes the element's own %) */
  typeMult: Record<DamageType, number>;
  /** multiplier on every attack's speed (weapon, increased and more attack speed) */
  attackSpeed: number;
  /** multiplier on every spell and utility skill's speed */
  castSpeed: number;
  /** how long the default attack takes, ms */
  attackMs: number;
  /** wielding a bow: every attack is a ranged projectile, never melee */
  ranged: boolean;
  /** the main hand's weapon family (skills can need one), or null bare-handed */
  weaponFamily: WeaponFamily | null;
  /** the other hand's, when dual wielding */
  offhandFamily: WeaponFamily | null;
  dualWield: boolean;
  /** the main hand takes both hands (bows, staves) */
  twoHanded: boolean;
  /** an armour piece (a shield) in the offhand */
  holdingShield: boolean;
  critChance: number;
  critMulti: number;
  /** chaos isn't resisted yet: nothing deals it to you */
  res: { fire: number; cold: number; light: number; chaos: number };
  leechPct: number;
  itemRarity: number;
  skillSpeed: number;
  gatheringSpeed: number;
  productionSpeed: number;
  skillXp: number;
  charXp: number;
  flaskEffect: number;
  flaskCharges: number;
  avgHit: number;
  dps: number;
}

export const RES_CAP = 75;
/** In a fight nobody regenerates by default: life and mana come back from flasks, gear and passives. */
/** % of max energy shield recharged per second before modifiers. ES gear should refill meaningfully between swings. */
export const ES_RECHARGE_PCT = 30;
/** energy shield starts recharging after this long without being hit */
export const ES_RECHARGE_DELAY_MS = 1000;

/** What each attribute point grants (shown in tooltips too). */
export const ATTRIBUTE_EFFECTS = {
  str: { lifePer: 0.5, physPctPer: 0.2 },
  dex: { accuracyPer: 2, evasionPctPer: 0.2 },
  int: { manaPer: 0.5, elemPctPer: 0.2, esPctPer: 0.2 },
};

/** Raw stat totals from gear, passives, hideout, your meal and active flask buffs. */
export function rawStats(s: GameState, buffs: Buff[] = s.combat?.buffs ?? []): Stats {
  const st = emptyStats();
  for (const item of Object.values(s.equipment)) {
    if (!item) continue;
    const base = baseDef(item.baseId);
    const mods = itemStats(item);
    if (base.tags.includes('armour')) {
      const def = itemDefences(item);
      st.armour += def.armour;
      st.evasion += def.evasion;
      st.energyShield += def.energyShield;
      for (const k of LOCAL_DEFENCE_KEYS) delete mods[k];
    } else if (base.slot === 'weapon') {
      // counted in the weapon's own damage (weaponPhys)
      for (const k of LOCAL_WEAPON_KEYS) delete mods[k];
    }
    applyClassFavor(s, item.uniqueId, mods);
    addStats(st, mods);
  }
  addStats(st, passiveTotals(s.passives, s.masteries));
  const ascendancy = ascendancyOf(s);
  if (ascendancy) {
    addStats(st, ASCENDANCY_BY_ID[ascendancy].gate.stats);
    for (const id of s.ascendancy.nodes) addStats(st, ASCENDANCY_NODE_BY_ID[id].stats);
  }
  const unwritten = unwrittenNodeOf(s);
  if (unwritten) addStats(st, unwritten.stats);
  const cls = classDef(s.character.classId);
  addStats(st, cls.baseAttributes);
  addStats(st, cls.bonus);
  addStats(st, mechanicStats(s, st));
  if (st.critGoldScale > 0) {
    const bankGold = s.storage.bank.gold ?? 0;
    st.critMulti += Math.min(50, Math.floor(bankGold / 10000)) * st.critGoldScale;
  }
  addStats(st, perkTotals(s.achievements).stats);
  addStats(st, astrologyStats(s));
  addStats(st, prepStats(s));
  addStats(st, collectionProgress(s).stats);
  addStats(st, globalSkillBuffStats(s));
  st.itemRarity += MAP_RARITY[(s.account.hideout.map_device ?? 1) - 1] ?? 0;
  const altarLvl = s.account.hideout.trophy_altar ?? 1;
  if (altarLvl >= 1) {
    st.armourPct += 3;
    st.evasionPct += 3;
  }
  if (altarLvl >= 2) {
    st.manaRegenPct += 5;
  }
  if (altarLvl >= 3) {
    st.allRes += 4;
  }
  if (altarLvl >= 5) {
    st.allAttr += 6;
    st.armourPct += 5;
    st.evasionPct += 5;
  }
  if (altarLvl >= 6) {
    st.lifePct += 5;
  }
  if (altarLvl >= 7) {
    st.allRes += 6;
    st.itemRarity += 15;
  }
  if (altarLvl >= 8) {
    st.charXp += 8;
    st.goldFind += 10;
  }
  if ((s.account.hideout.quartermaster ?? 1) >= 5) {
    st.goldFind += 10;
  }

  const flaskMult = 1 + st.flaskEffect / 100;
  for (const b of buffs) {
    if (b.source === 'flask') {
      if (b.id === FISHING_FLASK && !hasFishingPrize(s, 4)) continue;
      const def = flaskDef(b.id);
      if (def.buff) addStats(st, def.buff, flaskMult * (b.mult ?? 1));
    }
    if (b.stats) addStats(st, b.stats);
  }

  // Gear synergies
  if (s.equipment.offhand?.uniqueId !== 'the_buried_grudge') {
    s.buriedGrudgeCharge = 0;
  }
  if (st.runicConductor > 0) {
    // each element your gear or tree adds to hits or spells
    const elements = [st.fireMax + st.spellFireMax, st.coldMax + st.spellColdMax, st.lightMax + st.spellLightMax].filter((x) => x > 0).length;
    st.elemPct += 8 * elements;
  }
  if (st.heavyArmorer > 0 && s.equipment.body) {
    const bodyDef = itemDefences(s.equipment.body);
    st.armour += Math.round(bodyDef.armour * 0.5);
    st.evasion += Math.round(bodyDef.evasion * 0.5);
    st.energyShield += Math.round(bodyDef.energyShield * 0.5);
    for (const imp of (s.equipment.body.lostBaseImplicits ? [] : baseDef(s.equipment.body.baseId).implicits ?? [])) {
      st[imp.stat] += Math.round(imp.value * 0.5);
    }
  }
  if (st.jeweledHorizon > 0) {
    for (const item of Object.values(s.equipment)) {
      if (!item || item.lostBaseImplicits) continue;
      const base = baseDef(item.baseId);
      if (base.slot === 'ring' || base.slot === 'amulet') {
        for (const imp of base.implicits ?? []) {
          st[imp.stat] += Math.round(imp.value * 0.4 * 100) / 100;
        }
      }
    }
  }
  if (st.masterArtisan > 0) {
    for (const item of Object.values(s.equipment)) {
      if (!item) continue;
      for (const m of [...item.prefixes, ...item.suffixes]) {
        if (!m.crafted) continue;
        const a = affixDef(m.affixId);
        a.stats.forEach((k, i) => {
          if (!LOCAL_DEFENCE_KEYS.includes(k) && !LOCAL_WEAPON_KEYS.includes(k)) {
            st[k] += Math.round((m.values[a.linked ? 0 : i] ?? 0) * 0.25);
          }
        });
      }
    }
  }
  if (st.alchemicalCatalyst > 0 && buffs.some((b) => b.source === 'flask')) {
    st.elemPct += 15;
    st.attackSpeedPct += 10;
    st.castSpeedPct += 10;
  }

  // Doomed debuffs in raw stats
  if (st.doomedShatteredMind > 0) {
    st.manaCostReduction -= 150;
  }
  if (st.doomedBrokenCovenant > 0) {
    st.allRes -= 50;
    st.chaosRes -= 50;
  }

  st.allRes += campaignResPenalty(s) + zoneDebuffEffect(s, buffs).allRes;

  // Glancing Blows: doubles blockChance, raises max block cap to 90%
  if (st.glancingBlows > 0) {
    st.blockChance = Math.min(90, st.blockChance * 2);
    st.spellBlock = Math.min(90, st.spellBlock * 2);
  }
  if (st.chaosInoculation > 0) {
    st.chaosRes = 100;
  }

  return st;
}

/** Permanent elemental resistance penalty: -35% after the Act 3 boss and another -35% after the Act 6 boss. */
export function campaignResPenalty(s: GameState): number {
  return [3, 6].reduce((pen, act) => pen - (s.bossesDefeated?.includes(actBossZone(act)?.id ?? '') ? 35 : 0), 0);
}

/** The hazard in the zone you're fighting in, after what you've done about it. */
export function zoneDebuffEffect(s: GameState, buffs: Buff[] = s.combat?.buffs ?? []): { name?: string; allRes: number; recoveryMult: number; solved: boolean } {
  const none = { allRes: 0, recoveryMult: 1, solved: true };
  const zoneId = s.combat?.zoneId;
  if (!zoneId || s.maps?.run) return none;
  const debuff = zoneDef(zoneId).debuff;
  if (!debuff) return none;
  if (debuff.solveZone && s.bossesDefeated?.includes(debuff.solveZone)) return { ...none, name: debuff.name };
  const stars = debuff.solveRegion ? unlockedInRegion(s, debuff.solveRegion) : 0;
  let severity = stars >= 4 ? 0 : stars >= 2 ? 0.5 : 1;
  if (severity > 0 && (s.prep?.active?.provision || s.prep?.active?.elixir || buffs.some((b) => b.source === 'flask'))) severity *= 0.6;
  return {
    name: debuff.name,
    allRes: Math.round((debuff.allRes ?? 0) * severity),
    recoveryMult: 1 - (1 - (debuff.recoveryMult ?? 1)) * severity,
    solved: severity === 0,
  };
}

export function deriveStats(s: GameState, buffs?: Buff[]): Derived {
  const raw = rawStats(s, buffs);
  for (const g of s.skillBar) {
    if (!g) continue;
    for (const x of [g, ...g.supports]) {
      if (!x?.quality || !x.altQuality) continue;
      if (x.altQuality === 'divergent') {
        raw.manaCostReduction += Math.round(x.quality * 0.5);
        raw.ailmentDuration += Math.round(x.quality * 0.6);
      } else {
        raw.attackSpeedPct += Math.round(x.quality * 0.3);
        raw.castSpeedPct += Math.round(x.quality * 0.3);
        raw.critMulti += Math.round(x.quality * 0.6);
      }
    }
  }
  const combatLevel = characterLevel(s);
  const weaponItem = s.equipment.weapon;
  const offItem = s.equipment.offhand && baseDef(s.equipment.offhand.baseId).slot === 'weapon' ? s.equipment.offhand : null;
  const weapon = weaponItem ? baseDef(weaponItem.baseId) : null;
  const offWeapon = offItem ? baseDef(offItem.baseId) : null;
  const dualWield = !!(weapon && offWeapon);
  // dual wielding alternates hands, so base damage and crit are the average of the two
  const both = <T,>(pick: (w: NonNullable<typeof weapon>) => T, avg: (a: T, b: T) => T, fallback: T): T =>
    weapon ? (offWeapon ? avg(pick(weapon), pick(offWeapon)) : pick(weapon)) : fallback;

  const attributes: Attributes = {
    str: Math.round((raw.str + raw.allAttr) * (1 + (raw.corruptionAllAttrPct + raw.corruptionStrPct) / 100)),
    dex: Math.round((raw.dex + raw.allAttr) * (1 + (raw.corruptionAllAttrPct + raw.corruptionDexPct) / 100)),
    int: Math.round((raw.int + raw.allAttr) * (1 + (raw.corruptionAllAttrPct + raw.corruptionIntPct) / 100)),
  };
  const A = ATTRIBUTE_EFFECTS;

  // Knife's Edge / Chaos Inoculation: life is capped at 1; Doomed Blood Toll: 40% less Life
  const bloodTollMult = raw.doomedBloodToll > 0 ? 0.6 : 1;
  const maxLife = raw.knifesEdge || raw.chaosInoculation ? 1 : Math.max(
    1,
    Math.round(
      (60 + 12 * (combatLevel - 1) + raw.life + (raw.strNoLife > 0 ? 0 : attributes.str * A.str.lifePer)) * (1 + raw.lifePct / 100) * (1 + raw.lifeMore / 100) * bloodTollMult,
    ),
  );
  if (raw.bloodGodsFrenzy > 0) {
    const missingFrac = maxLife > 0 ? Math.max(0, Math.min(1, 1 - (s.life ?? maxLife) / maxLife)) : 0;
    const bonusDmg = Math.round(missingFrac * 200);
    raw.physPct += bonusDmg;
    raw.elemPct += bonusDmg;
    raw.chaosPct += bonusDmg;
    if ((s.life ?? maxLife) <= maxLife * 0.2) {
      raw.attackSpeedPct += 100;
      raw.castSpeedPct += 100;
    }
    raw.lifeRegenPct -= 5;
  }
  if (raw.defianceLowLife > 0 && (s.life ?? maxLife) <= maxLife * 0.35) {
    raw.armourPct += 40;
    raw.evasionPct += 40;
    raw.lifeRegenPct += 3;
  }
  // Blood Pact: no mana at all
  const fullMana = raw.bloodPact
    ? 0
    : Math.max(0, Math.round((30 + 6 * (combatLevel - 1) + raw.mana + (raw.intNoMana > 0 ? 0 : attributes.int * A.int.manaPer)) * (1 + raw.manaPct / 100)));
  const reserved = s.skillBar.filter(g => g?.reserveMana).length * RESERVE_PCT;
  const maxMana = Math.floor(fullMana * (100 - reserved) / 100);
  // mana gained as extra energy shield isn't scaled by increased energy shield; Chaos Inoculation grants +100% More ES
  const ciEsMult = raw.chaosInoculation > 0 ? 2 : 1;
  let maxEs = Math.round((raw.energyShield * (1 + (raw.energyShieldPct + attributes.int * A.int.esPctPer) / 100) + (maxMana * raw.manaAsEs) / 100) * ciEsMult);
  let armour = Math.round(raw.armour * (1 + raw.armourPct / 100) * (1 + raw.armourMore / 100));
  let evasion = Math.round(raw.evasion * (1 + (raw.evasionPct + (raw.dexNoEvasion > 0 ? 0 : attributes.dex * A.dex.evasionPctPer)) / 100));
  if (raw.bastion) {
    armour += evasion;
    evasion = 0;
  }
  if (raw.ironReflexes > 0) {
    armour += Math.round(evasion * 1.5);
    evasion = 0;
  }
  if (raw.cannotEvade > 0) {
    evasion = 0;
  }
  if (raw.noArmour > 0) {
    armour = 0;
  }
  if (raw.doomedGlassVeil > 0) {
    armour = 0;
    maxEs = 0;
  }
  if (raw.echoesOfTheVoid > 0) {
    armour = 0;
    maxEs = 0;
  }
  if (raw.debtOfStone > 0) {
    maxEs = 0;
    s.es = 0;
  }
  if (raw.handsForgottenChoir > 0) {
    raw.totemMax += 2;
  }
  const accuracy = Math.round((2 * combatLevel + raw.accuracy + attributes.dex * A.dex.accuracyPer) * (1 + raw.woodAccuracyPct / 100));

  const mainPhys = weaponItem ? weaponPhys(weaponItem) : null;
  const offPhys = offItem ? weaponPhys(offItem) : null;
  const wPhys: [number, number] = mainPhys ? (offPhys ? [(mainPhys[0] + offPhys[0]) / 2, (mainPhys[1] + offPhys[1]) / 2] : mainPhys) : [2, 5];
  // the cap can be raised; Beyond the Veil raises it 1% for every 5% over it, up to 5%
  const cap = (v: number) => {
    const total = v + raw.allRes;
    const max = RES_CAP + raw.maxElemRes;
    return Math.min(max + (raw.resOvercap ? Math.min(5, Math.floor(Math.max(0, total - max) / 5)) : 0), total);
  };
  const res = { fire: cap(raw.fireRes), cold: cap(raw.coldRes), light: cap(raw.lightRes) };
  // the tree's increases that other stats feed: general ones join every damage type's own, resistance past the cap the elements'
  const general = generalIncreased(raw, attributes, buffs ?? s.combat?.buffs ?? []);
  const resOver = raw.resOverDamage ? raw.resOverDamage * (raw.fireRes + raw.coldRes + raw.lightRes + 3 * raw.allRes - res.fire - res.cold - res.light) : 0;
  const veil = raw.resOvercap ? Math.max(0, Math.max(res.fire, res.cold, res.light) - RES_CAP) * VEIL_ELEM : 0;
  const treeInc = kindIncreased(raw, attributes.str * A.str.physPctPer, accuracy);
  const physMult = 1 + (raw.physPct + attributes.str * A.str.physPctPer + general) / 100;
  const elemBase = raw.elemPct + attributes.int * A.int.elemPctPer + general + resOver + veil;
  const elemMult = raw.noElemDamage > 0 ? 0 : 1 + elemBase / 100;
  const typeMult: Record<DamageType, number> = {
    phys: physMult,
    fire: raw.noElemDamage > 0 ? 0 : 1 + (elemBase + raw.firePct) / 100,
    cold: raw.noElemDamage > 0 ? 0 : 1 + (elemBase + raw.coldPct) / 100,
    light: raw.noElemDamage > 0 ? 0 : 1 + (elemBase + raw.lightPct) / 100,
    chaos: 1 + (raw.chaosPct + general) / 100,
  };
  const [treePhysMin, treePhysMax] = attackPhys(raw, attributes, evasion, armour);
  const hit: Record<DamageType, [number, number]> = {
    phys: [Math.round((wPhys[0] + raw.physMin + treePhysMin) * physMult), Math.round((wPhys[1] + raw.physMax + treePhysMax) * physMult)],
    fire: [Math.round(raw.fireMin * typeMult.fire), Math.round(raw.fireMax * typeMult.fire)],
    cold: [Math.round(raw.coldMin * typeMult.cold), Math.round(raw.coldMax * typeMult.cold)],
    light: [Math.round(raw.lightMin * typeMult.light), Math.round(raw.lightMax * typeMult.light)],
    chaos: [Math.round(raw.chaosMin * typeMult.chaos), Math.round(raw.chaosMax * typeMult.chaos)],
  };
  // Mana as Cold is for attacks only, where other flat elemental damage reaches spells too
  let hitForSpells = hit;
  if (raw.manaAttack > 0) {
    hitForSpells = { ...hit };
    const flat = (raw.manaAttack * maxMana) / 100;
    hit.cold = [Math.round((raw.coldMin + flat) * typeMult.cold), Math.round((raw.coldMax + flat) * typeMult.cold)];
  }
  // "Adds X to Y Damage to Spells": spells only, at full effectiveness
  const [treeLightMin, treeLightMax] = spellLight(raw, attributes, maxEs);
  const spellHit: Derived['spellHit'] = {
    fire: [Math.round(raw.spellFireMin * typeMult.fire), Math.round(raw.spellFireMax * typeMult.fire)],
    cold: [Math.round(raw.spellColdMin * typeMult.cold), Math.round(raw.spellColdMax * typeMult.cold)],
    light: [Math.round((raw.spellLightMin + treeLightMin) * typeMult.light), Math.round((raw.spellLightMax + treeLightMax) * typeMult.light)],
    chaos: [Math.round(raw.spellChaosMin * typeMult.chaos), Math.round(raw.spellChaosMax * typeMult.chaos)],
  };
  // dual wielding swings at the main hand's speed
  const moveSpeed = raw.moveToSpeed ? (raw.moveToSpeed * Math.max(0, raw.moveSpeedPct)) / 10 : 0;
  const attackSpeed = (1 + (weapon?.speed ?? 0) / 100) * (1 + (raw.attackSpeedPct + moveSpeed + (dualWield ? raw.dualWieldSpeed : 0)) / 100) * (1 + raw.attackSpeedMore / 100);
  const castSpeed = 1 + (raw.castSpeedPct + moveSpeed) / 100;
  const attackMs = BASE_ATTACK_MS / attackSpeed;
  // Steady Hand: always hit, never crit
  const critChance = raw.steadyHand || raw.woundmaker || raw.noCrit > 0 ? 0 : Math.min(95, both((w) => w.crit ?? 5, (a, b) => (a + b) / 2, 5) * (1 + raw.critChancePct / 100));
  const critMulti = 150 + raw.critMulti + (raw.dexCrit ? (raw.dexCrit * Math.max(0, attributes.dex)) / 10 : 0);
  const avgHit = Object.values(hit).reduce((a, [lo, hi]) => a + (lo + hi) / 2, 0);
  // Knife's Edge: every hit is a Mega Crit
  const critFactor = raw.knifesEdge && !raw.woundmaker && raw.noCrit <= 0 ? MEGA_CRIT_MULTI : 1 + (critChance / 100) * (critMulti / 100 - 1);

  // as in PoE, increased regeneration rate scales every regeneration source
  const wouldBeManaRegen = maxMana ? (maxMana * 0.08 + raw.manaRegenFlat) * (1 + raw.manaRegenPct / 100) : 0;
  const esRecovery = (raw.hollowCircuit && maxEs > 0 ? Math.max(0, wouldBeManaRegen) : 0) + (maxEs * raw.esRegenPct) / 100;
  const manaRegen = raw.hollowCircuit ? Math.min(0, wouldBeManaRegen) : wouldBeManaRegen;
  const esRecharge = raw.hollowCircuit ? 0 : ((maxEs * ES_RECHARGE_PCT) / 100) * (1 + raw.esRechargePct / 100);

  return {
    raw,
    combatLevel,
    attributes,
    accuracy,
    maxLife,
    lifeRegen: raw.lifeRegen + (maxLife * raw.lifeRegenPct) / 100,
    maxMana,
    manaRegen,
    maxEs,
    esRecharge,
    esRecovery,
    armour,
    evasion,
    hit,
    hitForSpells,
    spellHit,
    slamFlat: ((raw.lifeSlam * maxLife) / 100) * physMult,
    treeInc,
    generalInc: general,
    dotInc: raw.dotPct,
    dotMore: 1 + (raw.critToDot * Math.max(0, critMulti - 150)) / 10000,
    physMult,
    elemMult,
    typeMult,
    attackSpeed,
    castSpeed,
    attackMs,
    ranged: weapon?.family === 'bow',
    weaponFamily: weapon?.family ?? null,
    offhandFamily: (dualWield && offWeapon?.family) || null,
    dualWield,
    twoHanded: !!weapon?.twoHanded,
    holdingShield: !!s.equipment.offhand && baseDef(s.equipment.offhand.baseId).slot !== 'weapon',
    critChance,
    critMulti,
    res: {
      ...res,
      chaos: raw.chaosInoculation > 0 ? 100 : Math.min(RES_CAP + (raw.divineFlesh > 0 ? 10 : 0), raw.chaosRes),
    },
    leechPct: raw.lifeLeech,
    itemRarity: raw.itemRarity,
    skillSpeed: raw.skillSpeed,
    gatheringSpeed: raw.gatheringSpeed,
    productionSpeed: raw.productionSpeed,
    skillXp: raw.skillXp,
    charXp: raw.charXp,
    flaskEffect: raw.flaskEffect,
    flaskCharges: raw.flaskCharges,
    avgHit,
    dps: ((avgHit * 1000) / attackMs) * critFactor * (raw.woundmaker ? .4 : 1) * (raw.handsForgottenChoir ? 0 : 1) * (raw.steadyHand || raw.knifesEdge ? 1 : hitChance(accuracy, combatLevel)) * (1 + raw.sumOfAllMore / 100) * (raw.saltCured > 0 ? 1.1 : 1) * (1 + (treeInc.attack + weaponIncreased(raw, weapon?.family, offWeapon?.family)) / 100),
  };
}

/** Fraction of a physical hit prevented by armour, capped at 90%. */
export function armourReduction(armour: number, damage: number): number {
  if (armour <= 0 || damage <= 0) return 0;
  return Math.min(0.9, armour / (armour + 2 * damage));
}

export function evadeChance(evasion: number, monsterLevel: number): number {
  if (evasion <= 0) return 0;
  const accuracy = 40 + monsterLevel * 18;
  return Math.min(0.85, evasion / (evasion + accuracy * 1.5));
}

export function monsterEvasion(level: number): number {
  return 30 + level * 12;
}

/** PoE-style chance to hit a monster of the given level, clamped to 60–95%. */
export function hitChance(accuracy: number, monsterLevel: number, evasion = monsterEvasion(monsterLevel)): number {
  const eva = evasion;
  const raw = (1.25 * accuracy) / (accuracy + Math.pow(eva * 0.2, 0.9));
  return Math.min(0.95, Math.max(0.6, raw));
}
