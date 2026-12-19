import { classDef, startClass, type ClassId } from '../data/classes';
import { flaskDef, FLASK_SLOTS } from '../data/flasks';
import { EXILE_START } from '../data/passiveTree';
import { ensurePersonalStashPages, freshAccount, freshCharacterStorage } from './account';
import { addBank } from './bank';
import { newAscendancyState } from './ascendancy';
import { SKILL_BAR_SLOTS } from '../data/gems';
import { newFlask } from './flasks';
import { createSkillGem, reactionGem } from './gems';
import type { Ctx } from './context';
import { checkAchievements } from './achievements';
import { autoNextZoneStep, combatStep, tickDebt } from './combat';
import { fillOrders, newExpeditionState } from './expedition';
import { newArchaeologyState } from './deciphering';
import { heistAutoStep, heistStep, newHeistState } from './heist';
import { checkCampaignDone, refreshVendor, vendorTick } from './hideout';
import { createItem } from './items';
import { autoSwitchGear, newLoadouts } from './loadouts';
import { settleForbiddenAllowance } from './passives';
import { mapStep, newMapState } from './maps';
import { seeded } from './rng';
import { craftStep } from './craftUntil';
import { skillStep } from './skills';
import { advanceProject, newProfessionProgress } from './professions';
import { deriveStats } from './stats';
import { defaultLayeredLootFilter, defaultLootFilters, starterLootFilterProfiles } from './lootFilter';
import { challengeName } from './challenge';
import { newCampaignQuestState } from './campaignQuests';
import { freshPrepState, prepStep } from './prep';
import { newAstrologyState } from './astrology';
import { initGiant, newGiantState } from './woodcutting';
import { newDelveState } from './delve';
import { initialSmelting } from './smelting';
import { freshForging } from './forging';
import { freshWoodcrafting, woodGrowthStep } from './woodcrafting';
import { freshGemcutting } from './gemFacets';
import { freshForaging } from './foraging';
import { freshAlchemy } from './alchemy';
import { freshCartography } from './cartography';
export { enterZone } from './combat';
export { challengeName };
import type { AccountState, ChallengeFlags, EquipSlot, GameState } from './types';

export const SAVE_VERSION = 72;
export const STEP_MS = 50;
/** out of combat, life refills this fraction of max per second */
export const TOWN_REGEN = 0.25;

export interface NewCharacter {
  name: string;
  classId: ClassId;
  /** Exile only: which class's tree start to begin from */
  startNode?: string;
  id?: string;
  challenge?: ChallengeFlags;
}

const STARTING_BANK = { gold: 25, transmute: 3, augment: 2, arcane_dust: 6 };

export function newCharacterId(): string {
  return `c${Date.now().toString(36)}${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function newGame(seed = Date.now(), who: NewCharacter = { name: 'Exile', classId: 'warrior' }, account: AccountState = freshAccount()): GameState {
  const s: GameState = {
    version: SAVE_VERSION,
    account,
    storage: freshCharacterStorage(),
    character: {
      id: who.id ?? newCharacterId(),
      name: who.name,
      classId: who.classId,
      ...(who.classId === 'exile' && { startNode: who.startNode === EXILE_START ? EXILE_START : startClass('exile', who.startNode).startNode }),
      ...(who.challenge && challengeName(who.challenge) && { challenge: who.challenge }),
      createdAt: Date.now(),
    },
    tutorial: { mode: null, seen: [], step: 0, done: false },
    campaignQuests: newCampaignQuestState(),
    nextUid: 1,
    skills: { combat: 0, mining: 0, woodcutting: 0, harvesting: 0, thieving: 0, agility: 0, archaeology: 0, smelting: 0, smithing: 0, woodcrafting: 0, tailoring: 0, sawmilling: 0, alchemy: 0, gemcutting: 0, runecarving: 0, cooking: 0, cartography: 0, astrology: 0, fishing: 0 },
    astrology: newAstrologyState(),
    giant: newGiantState(),
    collectibles: [],
    delve: newDelveState(seed),
    smelting: initialSmelting(),
    forging: freshForging(),
    woodcrafting: freshWoodcrafting(),
    gemcutting: freshGemcutting(),
    foraging: freshForaging(),
    alchemy: freshAlchemy(),
    cartography: freshCartography(),
    skillingMastery: {},
    professionProgress: newProfessionProgress(),
    inventory: [],
    ground: [],
    offlineHaul: [],
    equipment: {},
    flaskSlots: Array(FLASK_SLOTS).fill(null),
    skillBar: Array(SKILL_BAR_SLOTS).fill(null),
    rotationReady: true,
    loadouts: newLoadouts(),
    action: null,
    life: 60,
    mana: 30,
    es: 0,
    buriedGrudgeCharge: 0,
    debtQueue: [],
    combat: null,
    zoneKills: {},
    unlockedZones: ['mudflats'],
    passivePoints: 2,
    masteryPoints: 0,
    passivePointLevel: 1,
    passiveQuestPoints: 0,
    passives: [],
    masteries: {},
    characterTreeOverhaul: 3,
    ascendancy: newAscendancyState(),
    skillPassives: [],
    passiveProfiles: [{ id: 'profile_1', name: 'Profile 1', passives: [], masteries: {} }],
    activePassiveProfile: 'profile_1',
    atlasProfiles: [{ id: 'profile_1', name: 'Profile 1', passives: [], masteries: {} }],
    activeAtlasProfile: 'profile_1',
    skillingProfiles: [{ id: 'profile_1', name: 'Profile 1', passives: [], masteries: {} }],
    activeSkillingProfile: 'profile_1',
    campaign: { act: 1 },
    achievements: [],
    bossesDefeated: [],
    meal: null,
    keepEating: true,
    prep: freshPrepState(),
    bestiary: {},
    pinnedBestiary: [],
    smithCatalyst: { fossil: null, resin: null, until: false, salvageMisses: false, salvageFull: false, salvageAll: false },
    maps: newMapState(),
    heist: newHeistState(),
    expedition: newExpeditionState(),
    archaeology: newArchaeologyState(Math.imul(seed | 0, 2654435761) >>> 1),
    vendor: { stock: [], refreshAt: 0 },
    settings: {
      autoSalvage: { normal: false, magic: false, rare: false, unique: false },
      filterOffClassLoot: false,
      activeLootFilterId: null,
      customLootFilters: defaultLootFilters(),
      lootFilter: defaultLayeredLootFilter(),
      lootFilterProfiles: [{ id: 'my-filter', name: 'My filter', filter: defaultLayeredLootFilter() }, ...starterLootFilterProfiles()],
      activeLootFilterProfileId: 'my-filter',
      reducedMotion: false,
      movement: 'walk',
      autoFlee: true,
      autoBoss: false,
      targeting: { priority: 'none', order: 'closest' },
    },
    lifetime: {
      kills: 0, bossKills: 0, deaths: 0, itemsLooted: 0, orbsUsed: 0, salvaged: 0, flasksDrunk: 0,
      flasksBrewed: 0, mealsEaten: 0, mapsDrawn: 0, itemsSmithed: 0, gathered: 0, benchCrafts: 0, raresFound: 0, uniquesFound: 0,
      rareKills: 0, doomedBest: 0, uniqueMaps: [],
    },
    clock: 0,
    lastSaved: Date.now(),
  };
  ensurePersonalStashPages(s.storage, account);
  // A new character gets their own starting supplies.
  for (const [id, n] of Object.entries(STARTING_BANK)) addBank(s, id, n);
  const rng = seeded(seed);
  initGiant(s, seeded((seed ^ 0x5bd1e995) >>> 0));
  const exileWeapon = who.classId === 'exile' ? startClass('exile', who.startNode).exileWeapon : undefined;
  for (const [slot, baseId] of Object.entries({ ...classDef(who.classId).kit, ...(exileWeapon && { weapon: exileWeapon }) })) {
    s.equipment[slot as EquipSlot] = createItem(s, baseId, 1, 'normal', rng);
  }
  // a life and a mana flask: nobody regenerates in a fight, so these are all the recovery you start with
  ['life_small', 'mana_small'].forEach((id, slot) => {
    const f = newFlask(s, id);
    f.charges = flaskDef(id).maxCharges;
    s.flaskSlots[slot] = f;
  });
  giveStarterGems(s);
  refreshVendor(s, rng);
  return s;
}

/** Put the class's starting skills on the bar (an Exile gets those of the start it picked). */
export function giveStarterGems(s: GameState): void {
  let rotation = 0, reaction = 4;
  for (const id of startClass(s.character.classId, s.character.startNode).starterGems) {
    s.skillBar[reactionGem(id) ? reaction++ : rotation++] = createSkillGem(s, id);
  }
}

/** Advance the simulation by dtMs using fixed sub-steps. */
export function tick(s: GameState, ctx: Ctx, dtMs: number): void {
  if (s.fallen) return;
  autoSwitchGear(s, ctx);
  // any gear change (sets, linked profiles, swaps) settles The Second Heresy's allowance before stats are read
  settleForbiddenAllowance(s, ctx);
  let d = deriveStats(s);
  const hasLivingEquipment = Object.values(s.equipment).some((item) => item?.living && !item.corrupted && item.living.growth < 10);
  let remaining = dtMs;
  while (remaining > 0) {
    const step = Math.min(STEP_MS, remaining);
    remaining -= step;
    s.clock += step;
    if (s.action?.kind === 'skill') skillStep(s, ctx, step, d);
    if (s.action?.kind === 'project') advanceProject(s, ctx, step);
    if (s.action?.kind === 'craft') craftStep(s, ctx, step);
    if (s.action?.kind === 'heist') heistStep(s, ctx, step, d);
    heistAutoStep(s);
    if (s.combat) {
      if (hasLivingEquipment && s.combat.monsters.some((mon) => mon.life > 0) && woodGrowthStep(s, step)) d = deriveStats(s);
      if (prepStep(s, ctx, step)) d = deriveStats(s);
      if (combatStep(s, ctx, step, d)) d = deriveStats(s);
      autoNextZoneStep(s, ctx);
      if (s.fallen) return;
    } else {
      tickDebt(s, ctx, step, d);
      if (d.raw.borrowedTomorrow <= 0 && d.raw.stillHeartActive <= 0) {
        s.life = Math.min(d.maxLife, s.life + d.maxLife * TOWN_REGEN * (step / 1000));
      }
      s.mana = Math.min(d.maxMana, s.mana + d.maxMana * TOWN_REGEN * (step / 1000));
      if (d.raw.debtOfStone <= 0) {
        s.es = Math.min(d.maxEs, s.es + d.maxEs * TOWN_REGEN * (step / 1000));
      }
    }
    mapStep(s, ctx);
  }
  if (s.life > d.maxLife) s.life = d.maxLife;
  if (s.mana > d.maxMana) s.mana = d.maxMana;
  if (s.es > d.maxEs) s.es = d.maxEs;
  fillOrders(s, ctx);
  vendorTick(s, ctx.rng, dtMs, ctx.event?.vendorSpeed ?? 1);
  checkAchievements(s, ctx);
  checkCampaignDone(s, ctx);
}
