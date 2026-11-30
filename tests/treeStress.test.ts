import { describe, expect, it } from 'vitest';
import type { ClassId } from '../src/data/classes';
import { ACTIVE_GEMS, SKILL_BAR_SLOTS, SUPPORT_GEMS } from '../src/data/gems';
import { PASSIVE_BY_ID } from '../src/data/passiveTree';
import { TREE_STAT_KEYS, type TreeStatKey } from '../src/data/tree/stats';
import { zoneDef } from '../src/data/zones';
import { combatStep, makeMonster, startCombat } from '../src/engine/combat';
import { makeCtx, type Ctx } from '../src/engine/context';
import { createSkillGem, createSupportGem, skillSummary } from '../src/engine/gems';
import { startNode } from '../src/engine/passives';
import { pick, seeded, type Rng } from '../src/engine/rng';
import { deserialize, serialize } from '../src/engine/save';
import { newGame } from '../src/engine/state';
import { deriveStats } from '../src/engine/stats';
import type { Buff, GameState } from '../src/engine/types';
import { armFor, veteran } from './helpers';

/** Random trees, skill bars and fights: nothing throws, nothing stops being a finite number, and a fight survives a save. */

const CLASSES: ClassId[] = ['warrior', 'ranger', 'mage', 'duelist', 'templar', 'shadow', 'exile'];
const POINTS = 200;
const STEP = 50;

const FLAGS: TreeStatKey[] = ['noArmour', 'noCrit', 'strNoLife', 'dexNoEvasion', 'intNoMana', 'exertTwice', 'poisonCrit', 'critBleed', 'warcryBoss', 'thornsCrit', 'thornsBlock'];
const VALUES: Partial<Record<TreeStatKey, number>> = {
  exertionFloor: 4, spellRepeatFree: 4, deathWard: 5, beheading: 10, warcryCount: 3, moveToSpeed: 4, strDamage: 2, intSpell: 2, resOverDamage: 1,
  lowestAttrPct: 2, highestAttrPct: 2, blockDamage: 1, lifeSlam: 5, esSpell: 5, manaAttack: 5, evasionAttack: 2, armourAttack: 2,
  coldShatter: 15, poisonBlast: 15, cooldownOnKill: 20, thornsFlat: 500, novaElem: 100,
};

/** Every tree stat, at about what a tree full of it would reach. */
function everyStat(without: TreeStatKey[] = []): Buff['stats'] {
  return Object.fromEntries(TREE_STAT_KEYS.filter((k) => !without.includes(k)).map((k) => [k, VALUES[k] ?? (FLAGS.includes(k) ? 1 : 25)]));
}

/** Spend points outward from the start, at random. */
function growTree(s: GameState, rng: Rng): void {
  const owned = new Set<string>();
  const edge = [startNode(s)];
  while (owned.size < POINTS && edge.length) {
    const id = edge.splice(Math.floor(rng.next() * edge.length), 1)[0];
    const node = PASSIVE_BY_ID[id];
    if (owned.has(id) || !node || node.region === 'forbidden') continue;
    owned.add(id);
    if (node.options) s.masteries[id] = Math.floor(rng.next() * node.options.length);
    edge.push(...node.links);
  }
  s.passives = [...owned];
}

function fillBar(s: GameState, rng: Rng, first?: string): void {
  for (let i = 0; i < SKILL_BAR_SLOTS; i++) {
    const fits = ACTIVE_GEMS.filter((g) => !s.skillBar.slice(0, i).some((x) => x?.gemId === g.id));
    const gem = createSkillGem(s, i === 0 && first ? first : pick(rng, fits).id, 10);
    gem.supports = [0, 1, 2].map(() => createSupportGem(s, pick(rng, SUPPORT_GEMS).id));
    gem.rules = [{ when: 'always' }];
    s.skillBar[i] = gem;
  }
  armFor(s, s.skillBar[0]!.gemId);
}

/** Four tough monsters and a boss, hitting for a share of your Life. */
function field(s: GameState): void {
  const c = s.combat!;
  const { maxLife } = deriveStats(s);
  const zone = zoneDef('mudflats');
  const defs = [zone.monsters[0], zone.monsters[0], zone.monsters[0], zone.monsters[0], zone.boss];
  c.monsters = defs.map((def, i) => {
    const m = makeMonster(def, i === 4, 9000 + i);
    m.level = 70;
    m.life = m.maxLife = i === 4 ? 3e4 : 3e3;
    m.damage = Math.max(1, maxLife * 0.04);
    m.cell = [2, 3, 4, 8, 12][i];
    return m;
  });
}

/** Gear enough to use any gem and to kill things. */
const GEAR: Buff['stats'] = { allAttr: 250, physMin: 60, physMax: 120, fireMin: 20, fireMax: 60, spellLightMin: 40, spellLightMax: 160, accuracy: 1500, armour: 800, evasion: 800, energyShield: 200, blockChance: 25, critChancePct: 150, poisonOnHit: 20, chillChance: 30, shockChance: 30, burnChance: 30 };

function fight(s: GameState, ctx: Ctx, stats?: Buff['stats']): void {
  startCombat(s, ctx, 'mudflats');
  const c = s.combat!;
  for (const [id, st] of [['gear', GEAR], ['everything', stats]] as const) if (st) c.buffs.push({ id, source: 'skill', remainingMs: 1e12, durationMs: 1e12, stats: st });
  const { maxLife, maxMana, maxEs } = deriveStats(s);
  s.life = maxLife;
  s.mana = maxMana;
  s.es = maxEs;
}

/** Any number in here that isn't finite, by path. */
function broken(x: unknown, path = '', seen = new Set<unknown>()): string[] {
  if (typeof x === 'number') return Number.isFinite(x) ? [] : [path];
  if (!x || typeof x !== 'object' || seen.has(x)) return [];
  seen.add(x);
  return Object.entries(x).flatMap(([k, v]) => broken(v, `${path}.${k}`, seen));
}

function check(s: GameState, what: string): void {
  const d = deriveStats(s);
  expect(broken({ life: s.life, mana: s.mana, es: s.es, debt: s.debtQueue, combat: s.combat, d }), what).toEqual([]);
  if (!s.combat) return;
  expect(s.life, what).toBeGreaterThan(0);
  expect(Math.max(...s.combat.dealt), what).toBeLessThan(1e11);
  expect(s.combat.revenge?.length ?? 0, what).toBeLessThan(50);
  for (const gem of s.skillBar) expect(Number.isFinite(skillSummary(d, gem).perSecond), what).toBe(true);
}

function run(classId: ClassId, seed: number, ms: number, stats?: Buff['stats'], first?: string): void {
  const what = `${classId} seed ${seed}`;
  const rng = seeded(seed);
  let s = veteran(newGame(seed, { name: 't', classId }), 90);
  growTree(s, rng);
  fillBar(s, rng, first);
  s.settings.autoFlee = false;
  const ctx = makeCtx(rng);
  fight(s, ctx, stats);
  let d = deriveStats(s);
  let saved = false;
  let dealt = 0;
  for (let t = STEP; t <= ms; t += STEP) {
    if (!s.combat) {
      fight(s, ctx, stats);
      d = deriveStats(s);
    }
    if (!s.combat!.monsters.length) field(s);
    s.mana = Math.max(s.mana, d.maxMana * 0.5);
    if (combatStep(s, ctx, STEP, d)) d = deriveStats(s);
    dealt = Math.max(dealt, ...(s.combat?.dealt ?? []));
    if (t % 3000 === 0) check(s, `${what} at ${t}`);
    if (!saved && t >= ms / 2 && s.combat) {
      saved = true;
      const loaded = deserialize(serialize(s));
      loaded.account = s.account;
      check(loaded, `${what} loaded`);
      // a fight goes the same way on both sides of a save
      const [a, b] = [structuredClone(s), structuredClone(loaded)];
      for (const x of [a, b]) {
        const same = makeCtx(seeded(99));
        for (let i = 0; i < 20 && x.combat; i++) combatStep(x, same, STEP, deriveStats(x));
      }
      if (a.passives.length === b.passives.length) {
        expect([b.life, b.es, b.combat?.monsters.map((m) => m.life)], `${what} after loading`).toEqual([a.life, a.es, a.combat?.monsters.map((m) => m.life)]);
      }
      s = loaded;
      d = deriveStats(s);
    }
  }
  expect(dealt, what).toBeGreaterThan(0);
}

describe('random trees in a fight', () => {
  for (const classId of CLASSES) {
    it(`${classId}: random points, skills and supports`, () => {
      for (const seed of [11, 22, 33]) run(classId, seed + CLASSES.indexOf(classId), 60_000);
    }, 30_000);
  }

  it('every tree stat at once', () => {
    for (const [i, classId] of CLASSES.entries()) run(classId, 500 + i, 30_000, everyStat());
  }, 30_000);

  it('every tree stat that leaves critical strikes in, with the skills the rules read', () => {
    const skills = ['flame_totem', 'war_totem', 'worldbreaker', 'bulwark', 'ground_slam', 'titans_blow', 'battle_cry'];
    for (const [i, id] of skills.entries()) run(CLASSES[i], 900 + i, 30_000, everyStat(['noCrit', 'noArmour', 'oneSkill']), id);
  }, 30_000);
});
