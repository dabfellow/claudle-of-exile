import { describe, expect, it } from 'vitest';
import { EXILE_START, FORBIDDEN, PASSIVE_BY_ID, PASSIVE_NODES, RIM_RADIUS, type PassiveNode } from '../src/data/passiveTree';
import { SKILL_TREE_NODES, SKILLING_RING } from '../src/data/skillTree';
import { POCKETS } from '../src/data/passiveTreeLayout';
import { POCKET_SHAPES, SHAPES, slotDepths } from '../src/data/passiveTreeShapes';
import { REGION_ORDER, SLOT_NOTABLES, SLOTS } from '../src/data/tree/schema';
import { zoneDef } from '../src/data/zones';
import { combatStep, makeMonster, mitigate, startCombat, useFlask } from '../src/engine/combat';
import { makeCtx } from '../src/engine/context';
import { grantSeed, harvestPlot, plantPlot, plotDurationMs } from '../src/engine/foraging';
import { createSkillGem } from '../src/engine/gems';
import { allocate, allocateReason, changeMastery, PASSIVE_POINTS_PER_LEVEL, passiveNodeCost, passiveRoute, refund, refundReason, settlePassivePoints, startNode } from '../src/engine/passives';
import { seeded } from '../src/engine/rng';
import { allocateSkillNode, MAX_SKILL_TREE_POINTS, skillTreePoints, skillTreeStats } from '../src/engine/skillTree';
import { startSkillAction } from '../src/engine/skills';
import { newGame, SAVE_VERSION, tick } from '../src/engine/state';
import { deriveStats } from '../src/engine/stats';
import { deserialize, serialize } from '../src/engine/save';
import type { GameState } from '../src/engine/types';
import { charXpForLevel, xpForLevel } from '../src/engine/xp';

const ctx = (seed = 1) => makeCtx(seeded(seed));

/** Allocate a path of node ids in order (gives the character plenty of points). */
function take(s: GameState, ids: string[], choice = 0) {
  s.skills.combat = charXpForLevel(80);
  for (const id of ids) {
    const err = allocate(s, ctx(), id, PASSIVE_BY_ID[id].kind === 'mastery' ? choice : undefined);
    if (err) throw new Error(`${id}: ${err}`);
  }
}

/** Shortest allocatable path from a class start to `target` (never through other starts or masteries). */
function route(start: string, target: string): string[] {
  const prev: Record<string, string> = { [start]: '' };
  const q = [start];
  while (q.length) {
    const cur = q.shift()!;
    if (cur === target) break;
    for (const l of PASSIVE_BY_ID[cur].links) {
      const k = PASSIVE_BY_ID[l].kind;
      if (l in prev || k === 'start' || (k === 'mastery' && l !== target)) continue;
      prev[l] = cur;
      q.push(l);
    }
  }
  const out: string[] = [];
  for (let id = target; id !== start; id = prev[id]) out.unshift(id);
  return out;
}

/** A link as drawn, in short straight pieces. */
function drawn(a: PassiveNode, b: PassiveNode): [number, number][] {
  const c = a.curves?.[b.id];
  if (!c) return [[a.x, a.y], [b.x, b.y]];
  return Array.from({ length: 9 }, (_, i): [number, number] => {
    const t = i / 8;
    const u = 1 - t;
    const w = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
    return [w[0] * a.x + w[1] * c[0] + w[2] * c[2] + w[3] * b.x, w[0] * a.y + w[1] * c[1] + w[2] * c[3] + w[3] * b.y];
  });
}

function toSegment(x: number, y: number, [x1, y1]: [number, number], [x2, y2]: [number, number]): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - x1 - t * dx, y - y1 - t * dy);
}

const STARTS: Record<string, string> = { str: 'class_str', duelist: 'class_strdex', dex: 'class_dex', shadow: 'class_dexint', int: 'class_int', templar: 'class_strint' };

/** Steps from a start to everywhere, through nothing a route wouldn't walk through. */
function stepsFrom(start: string): Map<string, number> {
  const d = new Map([[start, 0]]);
  for (const q = [start]; q.length;) {
    const cur = q.shift()!;
    for (const l of PASSIVE_BY_ID[cur].links) {
      const k = PASSIVE_BY_ID[l].kind;
      if (d.has(l) || k === 'start') continue;
      d.set(l, d.get(cur)! + 1);
      if (k !== 'keystone' && k !== 'mastery') q.push(l);
    }
  }
  return d;
}

describe('character tree shape', () => {
  it('spreads major damage themes across the tree instead of stacking them in one class wedge', () => {
    const families: Record<string, string[]> = {
      cold: ['coldPct', 'chilledDamagePct', 'chillOnHit', 'moreCold', 'glacialBulwark'],
      fire: ['firePct', 'ignitePct', 'physAsFire', 'moreFire'],
      lightning: ['lightPct', 'lightCrit', 'physAsLight', 'shockedDamagePct'],
      chaos: ['chaosPct', 'chaosDotPct', 'witherDot', 'moreChaos'],
      bleed: ['bleedPct', 'bleedOnHit', 'bleedVuln', 'rupture'],
      poison: ['poisonPct', 'poisonOnHit', 'poisonWeaken', 'morePoison', 'poisonSpread'],
      projectile: ['projectilePct', 'moreProjectile', 'extraChains'],
    };

    for (const [family, keys] of Object.entries(families)) {
      const clusters = new Map<string, string>();
      for (const node of PASSIVE_NODES) {
        if (node.cluster && keys.some((key) => Number((node.stats as Record<string, number | undefined>)[key] ?? 0) !== 0)) {
          clusters.set(node.cluster, node.region);
        }
      }
      const regionCounts = [...clusters.values()].reduce<Record<string, number>>((counts, region) => {
        counts[region] = (counts[region] ?? 0) + 1;
        return counts;
      }, {});
      // agreed with the owner: every theme is in at least four regions, and none holds over 60% of it
      expect(Object.keys(regionCounts).length, `${family} region spread`).toBeGreaterThanOrEqual(4);
      expect(Math.max(...Object.values(regionCounts)) / clusters.size, `${family} concentration`).toBeLessThanOrEqual(0.6);
    }
  });

  it('matches the agreed layout', () => {
    const count = (k: string) => PASSIVE_NODES.filter((n) => n.kind === k).length;
    expect(count('start')).toBe(7); // six classes and the Exile's centre
    expect(count('keystone')).toBe(42); // five a class, twelve Forbidden
    expect(count('notable')).toBe(582);
    expect(count('mastery')).toBe(72); // only three-notable pockets carry one
    expect(count('doomed')).toBe(6);
    expect(count('gateway')).toBe(6);
    expect(count('travel')).toBeGreaterThanOrEqual(350);
    expect(count('travel')).toBeLessThanOrEqual(450);
    expect(count('small')).toBeGreaterThan(1100);
    expect(PASSIVE_NODES.length).toBeLessThanOrEqual(2500);
    expect(count('highway') + count('large')).toBe(0);

    // every pocket holds what its slot promises
    for (const region of REGION_ORDER) for (const [slot, notables] of Object.entries(SLOT_NOTABLES)) {
      const pocket = PASSIVE_NODES.filter((n) => n.cluster === `${region}_${slot}`);
      const of = (k: string) => pocket.filter((n) => n.kind === k).length;
      expect(of('notable'), `${region}_${slot}`).toBe(notables);
      expect(of('mastery'), `${region}_${slot}`).toBe(notables === 3 ? 1 : 0);
      expect(of('small'), `${region}_${slot}`).toBeGreaterThanOrEqual(2);
      expect(new Set(pocket.map((n) => n.pocket)).size).toBe(1);
    }
    for (const n of PASSIVE_NODES.filter((x) => x.kind === 'mastery')) {
      expect(n.options).toHaveLength(3);
      expect(n.links).toHaveLength(1);
      expect(PASSIVE_BY_ID[n.links[0]].kind).toBe('notable');
    }
  });

  it('hangs every pocket off the roads: nobody has to walk through one to get past it', () => {
    for (const region of REGION_ORDER) for (const slot of SLOTS) {
      const id = `${region}_${slot}`;
      const pocket = PASSIVE_NODES.filter((n) => n.cluster === id);
      const doors = pocket.flatMap((n) => n.links.filter((l) => PASSIVE_BY_ID[l].cluster !== id).map((l) => [n.id, l]));
      expect(doors.length, id).toBeGreaterThanOrEqual(1);
      expect(doors.length, id).toBeLessThanOrEqual(2);
      for (const [, outside] of doors) expect(PASSIVE_BY_ID[outside].kind, id).toBe(slot[0] === 'D' ? 'doomed' : 'travel');
      // each node knows how far in it is
      const depth = new Map(doors.map(([n]) => [n, 1]));
      for (const q = [...depth.keys()]; q.length;) {
        const cur = q.shift()!;
        for (const l of PASSIVE_BY_ID[cur].links) if (PASSIVE_BY_ID[l].cluster === id && !depth.has(l)) { depth.set(l, depth.get(cur)! + 1); q.push(l); }
      }
      for (const n of pocket) if (n.kind !== 'mastery') expect(n.depth, n.id).toBe(depth.get(n.id));
    }
    // with every pocket and class start taken away, each region's roads still join up with all the others
    const seen = new Set(['str_hub']);
    for (const q = ['str_hub']; q.length;) for (const l of PASSIVE_BY_ID[q.pop()!].links) if (PASSIVE_BY_ID[l].kind === 'travel' && !seen.has(l)) { seen.add(l); q.push(l); }
    expect(PASSIVE_NODES.filter((n) => n.kind === 'travel' && n.region !== 'center' && !seen.has(n.id)).map((n) => n.id)).toEqual([]);
    // keystones, gateways and Forbidden keystones each hang off one road node
    for (const n of PASSIVE_NODES.filter((x) => x.kind === 'keystone' || x.kind === 'gateway')) {
      expect(n.links, n.id).toHaveLength(1);
      expect(PASSIVE_BY_ID[n.links[0]].kind, n.id).toBe('travel');
    }
  });

  it('keeps travel short', () => {
    for (const [region, start] of Object.entries(STARTS)) {
      const d = stepsFrom(start);
      const mine = PASSIVE_NODES.filter((n) => n.region === region && n.kind === 'notable');
      expect(Math.max(...mine.map((n) => d.get(n.id) ?? Infinity)), region).toBeLessThanOrEqual(40);
      // plenty to choose from straight away
      const near = new Set(PASSIVE_NODES.filter((n) => n.cluster && n.kind === 'small' && (d.get(n.id) ?? Infinity) <= 8).map((n) => n.cluster));
      expect(near.size, region).toBeGreaterThanOrEqual(8);
      const door = (from: Map<string, number>, id: string) => Math.min(...PASSIVE_NODES.filter((n) => n.cluster === id).map((n) => from.get(n.id) ?? Infinity));
      for (const slot of ['S1', 'S2', 'S3', 'S4']) expect(door(d, `${region}_${slot}`), `${region}_${slot}`).toBeLessThanOrEqual(7);
      // border pockets are about as near to the neighbour
      const next = REGION_ORDER[(REGION_ORDER.indexOf(region as never) + 1) % 6];
      const other = stepsFrom(STARTS[next]);
      for (const slot of ['R1', 'R2', 'R3', 'R4']) {
        expect(Math.abs(door(d, `${region}_${slot}`) - door(other, `${region}_${slot}`)), `${region}_${slot}`).toBeLessThanOrEqual(8);
      }
    }
    // a Doomed Gate is the only way to its wheels
    for (const region of REGION_ORDER) for (const slot of ['D1', 'D2']) {
      expect(route(STARTS[region], `${region}_${slot}_n1`).some((id) => PASSIVE_BY_ID[id].kind === 'doomed')).toBe(true);
    }
  });

  it('draws clear of itself: nothing overlaps, no link runs under a node, and no two links cross', () => {
    const size: Record<string, number> = { keystone: 31, notable: 17, mastery: 17, start: 24, gateway: 32, doomed: 32, travel: 8 };
    const radius = (n: PassiveNode) => (n.region === 'forbidden' ? 42 : (size[n.kind] ?? 11));
    const N = PASSIVE_NODES;
    const tight: string[] = [];
    for (let i = 0; i < N.length; i++) for (let j = i + 1; j < N.length; j++) {
      if (Math.abs(N[i].x - N[j].x) > 120) continue;
      const d = Math.hypot(N[i].x - N[j].x, N[i].y - N[j].y);
      if (d < Math.max(34, radius(N[i]) + radius(N[j]) + 8)) tight.push(`${N[i].id} ${N[j].id} ${Math.round(d)}`);
    }
    expect(tight).toEqual([]);

    const links = N.flatMap((a) => a.links.filter((l) => a.id < l).map((l) => {
      const pts = drawn(a, PASSIVE_BY_ID[l]);
      const xs = pts.map((p) => p[0]);
      const ys = pts.map((p) => p[1]);
      return { a: a.id, b: l, pts, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
    }));
    const under: string[] = [];
    for (const l of links) for (const n of N) {
      if (n.id === l.a || n.id === l.b || n.x < l.box[0] - 60 || n.x > l.box[2] + 60 || n.y < l.box[1] - 60 || n.y > l.box[3] + 60) continue;
      const near = Math.min(...l.pts.slice(1).map((p, i) => toSegment(n.x, n.y, l.pts[i], p)));
      if (near < Math.max(22, radius(n) + 4)) under.push(`${l.a}-${l.b} ${n.id} ${Math.round(near)}`);
    }
    expect(under).toEqual([]);

    const side = (p: [number, number], q: [number, number], r: [number, number]) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
    const crossing: string[] = [];
    for (let i = 0; i < links.length; i++) for (let j = i + 1; j < links.length; j++) {
      const [k, l] = [links[i], links[j]];
      if (k.a === l.a || k.a === l.b || k.b === l.a || k.b === l.b) continue;
      if (k.box[2] < l.box[0] || l.box[2] < k.box[0] || k.box[3] < l.box[1] || l.box[3] < k.box[1]) continue;
      const hit = k.pts.slice(1).some((p, x) => l.pts.slice(1).some((q, y) =>
        side(k.pts[x], p, l.pts[y]) * side(k.pts[x], p, q) < 0 && side(l.pts[y], q, k.pts[x]) * side(l.pts[y], q, p) < 0));
      if (hit) crossing.push(`${k.a}-${k.b} x ${l.a}-${l.b}`);
    }
    expect(crossing).toEqual([]);
  });

  it("lets any class walk to another region's rule-changers", () => {
    expect(PASSIVE_NODES.some((n) => 'mechanic' in n)).toBe(false);
    const unbroken = PASSIVE_NODES.find((n) => (n.stats.armourVsDot ?? 0) > 0)!;
    expect(unbroken.region).toBe('str');
    const ranger = newGame(1, { name: 'r', classId: 'ranger' });
    take(ranger, route('class_dex', unbroken.id));
    expect(ranger.passives).toContain(unbroken.id);
    expect(deriveStats(ranger, []).raw.armourVsDot).toBeGreaterThan(0);
  });

  it('plans a route to a far node that can be bought in order, extending from an earlier plan', () => {
    const s = newGame(1);
    s.skills.combat = charXpForLevel(80);
    const first = passiveRoute(s, 'str_H10_n1')!;
    expect(first.at(-1)).toBe('str_H10_n1');
    expect(first.length).toBe(route('class_str', 'str_H10_n1').length);
    // a second click extends from the planned nodes rather than starting over
    const target = PASSIVE_BY_ID.str_H10_n1.links.find((l) => !first.includes(l) && PASSIVE_BY_ID[l].kind === 'small');
    if (target) expect(passiveRoute(s, target, first)).toEqual([target]);
    // never walks through a keystone, mastery or Doomed Gate on the way
    for (const id of first.slice(0, -1)) expect(['keystone', 'mastery', 'doomed']).not.toContain(PASSIVE_BY_ID[id].kind);
    take(s, first);
    expect(s.passives).toContain('str_H10_n1');
    expect(passiveRoute(s, 'str_H10_n1')).toBeNull();
  });

  it('refunds the old graph when compact clusters remove or repurpose nodes', () => {
    const s = newGame(1);
    s.passives = ['iron_skin_s1', 'iron_skin_s2', 'iron_skin_s3', 'iron_skin_n', 'iron_skin_m'];
    s.masteries = { iron_skin_m: 1 };
    const raw = JSON.parse(serialize(s));
    raw.version = 35;
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded.passives).toEqual([]);
    expect(loaded.masteries).toEqual({});
  });

  it('refunds a tree and every loadout from before roads and pockets, once, points and all', () => {
    const s = newGame(1);
    s.skills.combat = charXpForLevel(60);
    const raw = JSON.parse(serialize(s));
    // as a 0.6.19 save had it: some of its ids still exist on this tree, some don't
    raw.characterTreeOverhaul = 2;
    raw.passives = ['str_hub', 'warpath_s1', 'warpath_n1', 'brute_force_m', 'str_ks1'];
    raw.masteries = { brute_force_m: 0 };
    raw.passivePoints = 116;
    raw.masteryPoints = 11;
    raw.passivePointLevel = 60;
    raw.passiveQuestPoints = 0;
    raw.passiveProfiles = [
      { id: 'profile_1', name: 'Boss', passives: raw.passives, masteries: raw.masteries },
      { id: 'profile_2', name: 'Maps', passives: ['str_hub'], masteries: {} },
    ];
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded.passives).toEqual([]);
    expect(loaded.masteries).toEqual({});
    expect(loaded.passiveProfiles.map((p) => [p.name, p.passives, p.masteries])).toEqual([['Boss', [], {}], ['Maps', [], {}]]);
    expect([loaded.passivePoints, loaded.masteryPoints]).toEqual([120, 12]);
    // and only once: what's taken afterwards stays through the next load
    take(loaded, ['str_hub']);
    expect(deserialize(serialize(loaded)).passives).toEqual(['str_hub']);
  });

  it('keeps an allocation that still connects and refunds one whose roads moved', () => {
    const s = newGame(1);
    take(s, route('class_str', 'str_S1_n1'));
    const kept = [...s.passives];
    const raw = JSON.parse(serialize(s));
    expect(deserialize(JSON.stringify(raw)).passives).toEqual(kept);
    // an old road id the layout no longer has: the whole allocation is refunded, points recounted from level
    raw.passives = ['t_old_road_1', ...kept];
    raw.passiveProfiles = [{ id: 'profile_1', name: 'P1', passives: raw.passives, masteries: {} }];
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded.passives).toEqual([]);
    expect(loaded.passiveProfiles[0].passives).toEqual([]);
    expect(loaded.passivePoints).toBe(160);
  });

  it('joins neighbouring classes by ring roads, well away from the centre', () => {
    for (const [from, to] of [['str', 'duelist_L1_n1'], ['dex', 'duelist_R2_n1'], ['int', 'shadow_R4_n1']]) {
      const path = route(STARTS[from], to);
      expect(path.some((id) => id.startsWith('crossing'))).toBe(false);
      expect(path.some((id) => id.startsWith('border_'))).toBe(true);
    }
    const w = newGame(1, { name: 'w', classId: 'warrior' });
    take(w, route('class_str', 'duelist_L1_n1'));
    const r = newGame(1, { name: 'r', classId: 'ranger' });
    take(r, route('class_dex', 'duelist_R1_n1'));
    expect(w.passives).toContain('duelist_L1_n1');
    expect(r.passives).toContain('duelist_R1_n1');
    expect(route('class_int', 'crossing_n0').length).toBeLessThanOrEqual(8);
  });

  it('gives every class its own broad starting buffs and puts Mana first for the Mage', () => {
    expect(new Set(REGION_ORDER.map((r) => PASSIVE_BY_ID[`${r}_S1_n1`].name)).size).toBe(6);
    const d = stepsFrom('class_int');
    const nearest = (stat: 'manaRegenPct' | 'lifeRegenPct') =>
      Math.min(...PASSIVE_NODES.filter((n) => (n.stats[stat] ?? 0) > 0).map((n) => d.get(n.id) ?? Infinity));
    expect(PASSIVE_BY_ID.int_S1_n1.stats.manaRegenPct).toBeGreaterThan(0);
    expect(nearest('manaRegenPct')).toBeLessThan(nearest('lifeRegenPct'));
  });

  it("lets an Exile start in the centre and walk through other classes' starts; everyone else stays blocked", () => {
    const ex = newGame(1, { name: 'ex', classId: 'exile', startNode: EXILE_START });
    expect(ex.character.startNode).toBe(EXILE_START);
    expect(PASSIVE_BY_ID[EXILE_START]).toMatchObject({ x: 0, y: 0, kind: 'start' });
    take(ex, ['crossing_str', 't_class_str_crossing_str_1', 'class_str', 'str_hub']);
    expect(ex.passives).toContain('str_hub');
    expect(allocateReason(ex, EXILE_START)).toBe('Invalid node');
    // an Exile on a class's spot can also walk through a neighbour's start
    const exr = newGame(1, { name: 'exr', classId: 'exile', startNode: 'class_dex' });
    take(exr, ['t_class_dex_crossing_dex_1', 'crossing_dex', EXILE_START, 'crossing_str', 't_class_str_crossing_str_1', 'class_str', 'str_hub']);
    // other classes can't take any start, the Exile's included
    const w = newGame(1, { name: 'w', classId: 'warrior' });
    take(w, ['t_class_str_crossing_str_1', 'crossing_str']);
    expect(allocateReason(w, EXILE_START)).toBe('Invalid node');
    take(w, ['crossing_n0', 'crossing_duelist', 't_class_strdex_crossing_duelist_1']);
    expect(allocateReason(w, 'class_strdex')).toBe('Invalid node');
  });
});

describe('roads', () => {
  const roads = PASSIVE_NODES.filter((n) => n.kind === 'travel');

  it('give the attribute of the land they run through, with nothing to pick', () => {
    const s = newGame(1);
    const before = deriveStats(s, []).attributes;
    take(s, ['str_hub']);
    expect(PASSIVE_BY_ID.str_hub).toMatchObject({ name: 'Strength', stats: { str: 8 } });
    expect(deriveStats(s, []).attributes).toMatchObject({ str: before.str + 8, dex: before.dex, int: before.int });
    expect(s.masteries).toEqual({});
    for (const n of roads) expect(n.options, n.id).toBeUndefined();
  });

  it('cover three lands, with small bands between them round the hybrid classes', () => {
    const kinds = (region: string) => [...new Set(roads.filter((n) => n.region === region).map((n) => n.name))].sort();
    expect(kinds('str')).toEqual(['Strength']);
    expect(kinds('dex')).toEqual(['Dexterity']);
    expect(kinds('int')).toEqual(['Intelligence']);
    expect(kinds('duelist')).toEqual(['Dexterity', 'Strength', 'Strength and Dexterity']);
    expect(kinds('shadow')).toEqual(['Dexterity', 'Dexterity and Intelligence', 'Intelligence']);
    expect(kinds('templar')).toEqual(['Intelligence', 'Intelligence and Strength', 'Strength']);
    // a hybrid's own start roads are its band, and bands are well under a third of all roads
    expect(PASSIVE_BY_ID.duelist_hub).toMatchObject({ name: 'Strength and Dexterity', stats: { str: 5, dex: 5 } });
    expect(PASSIVE_BY_ID.shadow_hub.stats).toEqual({ dex: 5, int: 5 });
    expect(PASSIVE_BY_ID.templar_hub.stats).toEqual({ int: 5, str: 5 });
    const band = roads.filter((n) => n.name.includes(' and ')).length;
    expect(band).toBeGreaterThan(20);
    expect(band / roads.length).toBeLessThan(0.25);
    expect(PASSIVE_BY_ID.crossing_str).toMatchObject({ name: 'All Attributes', stats: { allAttr: 5 } });
  });
});

describe('pocket shapes', () => {
  const pockets = REGION_ORDER.flatMap((region) => SLOTS.map((slot) => ({ region, slot, shape: POCKET_SHAPES[region][slot] })));

  it('are many and varied, and hardly ever a ring', () => {
    const used = new Map<string, number>();
    for (const { shape } of pockets) used.set(shape, (used.get(shape) ?? 0) + 1);
    expect(used.size).toBeGreaterThanOrEqual(40);
    expect(Math.max(...used.values())).toBeLessThanOrEqual(14);
    for (const region of REGION_ORDER) {
      const mine = new Map<string, number>();
      for (const p of pockets.filter((x) => x.region === region)) mine.set(p.shape, (mine.get(p.shape) ?? 0) + 1);
      expect(Math.max(...mine.values()), region).toBeLessThanOrEqual(3);
    }
    const rings = pockets.filter((p) => 'ring' in SHAPES[p.shape]).length;
    expect(rings / pockets.length).toBeLessThan(0.1);
    // what's drawn is what the table says
    for (const { region, slot, shape } of pockets) expect(POCKETS[region][slot][0], `${region} ${slot}`).toBe(shape);
    // nowhere do two of the same picture sit side by side
    const spot = pockets.map((p) => ({ ...p, x: POCKETS[p.region][p.slot][1], y: POCKETS[p.region][p.slot][2] }));
    const twins: string[] = [];
    spot.forEach((a, i) => spot.slice(i + 1).forEach((b) => { if (a.shape === b.shape && Math.hypot(a.x - b.x, a.y - b.y) < 330) twins.push(`${a.region} ${a.slot} ${b.region} ${b.slot} ${a.shape}`); }));
    expect(twins).toEqual([]);
  });

  it('cost what their place promises: cheap by the start, long and gated further out', () => {
    for (const { region, slot } of pockets) {
      const id = `${region}_${slot}`;
      const big = PASSIVE_NODES.filter((n) => n.cluster === id && n.kind === 'notable');
      const depths = big.map((n) => n.depth!);
      const [min, max, least] = slotDepths(slot);
      expect(Math.min(...depths), id).toBeGreaterThanOrEqual(min);
      expect(Math.max(...depths), id).toBeLessThanOrEqual(max);
      expect(Math.max(...depths), id).toBeGreaterThanOrEqual(least);
      // n1 is the nearest, the last the deepest
      expect(depths, id).toEqual([...depths].sort((a, b) => a - b));
      const smalls = PASSIVE_NODES.filter((n) => n.cluster === id && n.kind === 'small').length;
      const [few, many] = [[2, 5], [3, 7], [4, 12]][big.length - 1];
      expect(smalls, id).toBeGreaterThanOrEqual(few);
      expect(smalls, id).toBeLessThanOrEqual(many);
    }
    // some offer a second way in
    const open = pockets.filter(({ region, slot }) => POCKETS[region][slot].length > 8).length;
    expect(open).toBeGreaterThanOrEqual(12);
  });
});

describe('masteries', () => {
  it('need the notable and a choice, apply the chosen bonus, and cost regret to change', () => {
    const s = newGame(1);
    s.skills.combat = charXpForLevel(80);
    // a Warrior armour wheel (only three-notable pockets carry a mastery)
    const wheel = PASSIVE_BY_ID.str_H17_m;
    expect(wheel.options?.[0].stats).toEqual({ armourPct: 15 });
    const notable = wheel.links[0];
    expect(allocateReason(s, wheel.id)).toMatch(/connect/);
    take(s, route('class_str', notable));
    expect(allocate(s, ctx(), wheel.id)).toMatch(/Choose/);
    const { armourPct: before, slamReduction } = deriveStats(s, []).raw;
    expect(allocate(s, ctx(), wheel.id, 0)).toBeNull();
    expect(deriveStats(s, []).raw.armourPct).toBe(before + 15);
    expect(changeMastery(s, ctx(), wheel.id, 2)).toMatch(/Regret/);
    s.storage.bank.regret = 2;
    expect(changeMastery(s, ctx(), wheel.id, 2)).toBeNull();
    expect(deriveStats(s, []).raw.slamReduction).toBe(slamReduction + 10);
    // the notable can't be refunded while its mastery depends on it
    expect(refundReason(s, notable)).toMatch(/disconnect/);
    // smaller pockets have no mastery
    expect(PASSIVE_BY_ID.str_H3_m).toBeUndefined();
  });
});

describe('character tree point economy', () => {
  it('credits one passive pool, caps mastery awards, and prices each node tier', () => {
    const s = newGame(1);
    expect(PASSIVE_POINTS_PER_LEVEL).toBe(2);
    expect([s.passivePoints, s.masteryPoints]).toEqual([2, 0]);
    s.skills.combat = charXpForLevel(100);
    settlePassivePoints(s);
    expect([s.passivePoints, s.masteryPoints]).toEqual([200, 20]);
    // every ordinary node costs one Passive Point
    expect(passiveNodeCost(PASSIVE_BY_ID.str_hub)).toEqual({ pool: 'passivePoints', cost: 1 });
    expect(passiveNodeCost(PASSIVE_BY_ID.str_S1_s1)).toEqual({ pool: 'passivePoints', cost: 1 });
    expect(passiveNodeCost(PASSIVE_BY_ID.str_S1_n1)).toEqual({ pool: 'passivePoints', cost: 1 });
    for (const n of PASSIVE_NODES.filter((n) => ['travel', 'highway', 'small', 'large', 'notable'].includes(n.kind))) {
      expect(passiveNodeCost(n), n.id).toEqual({ pool: 'passivePoints', cost: 1 });
    }
    // the expensive ones keep their price
    expect(passiveNodeCost(PASSIVE_BY_ID.doomed_blood_toll)).toEqual({ pool: 'passivePoints', cost: 5 });
    expect(passiveNodeCost(PASSIVE_BY_ID.forbidden_overclock)).toEqual({ pool: 'passivePoints', cost: 15 });
    expect(passiveNodeCost(PASSIVE_BY_ID.str_H17_m)).toEqual({ pool: 'masteryPoints', cost: 1 });
  });

  it('spends and refunds the exact pool cost and credits Act quest bosses once', () => {
    const s = newGame(1);
    expect(allocate(s, ctx(), 'str_hub')).toBeNull();
    expect(s.passivePoints).toBe(1);
    s.storage.bank.regret = 1;
    expect(refund(s, ctx(), 'str_hub')).toBeNull();
    expect(s.passivePoints).toBe(2);
    s.bossesDefeated.push('sanctum');
    settlePassivePoints(s);
    expect(s.passivePoints).toBe(3);
    settlePassivePoints(s);
    expect(s.passivePoints).toBe(3);
  });

  it('merges old Travel Points into Passive Points without removing allocations', () => {
    const raw = JSON.parse(serialize(newGame(1)));
    raw.version = 39;
    raw.skills.combat = 13572; // level 10 on the character curve used by version 39
    raw.travelPoints = 30;
    raw.passivePoints = 20;
    raw.passivePointLevel = 10;
    raw.passives = ['str_hub'];
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.passives).toEqual(['str_hub']);
    expect((loaded as any).travelPoints).toBeUndefined();
    expect(loaded.passivePoints).toBe(19);
  });
});

describe('forbidden keystones', () => {
  it('sit out past the rim, each hanging straight off the rim road, and can be reached', () => {
    for (const f of FORBIDDEN) {
      const n = PASSIVE_BY_ID[f.id];
      const r = Math.hypot(n.x, n.y);
      expect(r).toBeGreaterThan(RIM_RADIUS + 250);
      expect(r).toBeLessThan(RIM_RADIUS + 600);
      // one link, straight onto the rim road
      expect(n.links).toHaveLength(1);
      expect(PASSIVE_BY_ID[n.links[0]].kind).toBe('travel');
    }
    const s = newGame(1, { name: 'r', classId: 'ranger' });
    take(s, route('class_dex', 'forbidden_overclock'));
    expect(s.passives).toContain('forbidden_overclock');
  });

  it('sit evenly round the rim, 30 degrees apart', () => {
    const angles = FORBIDDEN.map((f) => (Math.atan2(PASSIVE_BY_ID[f.id].y, PASSIVE_BY_ID[f.id].x) * 180) / Math.PI).sort((a, b) => a - b);
    angles.forEach((a, i) => expect(Math.abs(((angles[(i + 1) % 12] - a + 360) % 360) - 30)).toBeLessThan(1));
  });

  it('only one can be taken through the tree, and a save holding two keeps the first and refunds the second', () => {
    const s = newGame(1, { name: 'r', classId: 'ranger' });
    s.skills.combat = charXpForLevel(100);
    const walk = (ids: string[]) => { for (const id of ids) if (!s.passives.includes(id)) expect(allocate(s, ctx(), id)).toBeNull(); };
    walk(route('class_dex', 'forbidden_overclock'));
    // the nearest other Forbidden keystone
    const second = FORBIDDEN.map((f) => f.id).filter((id) => id !== 'forbidden_overclock').sort((a, b) => route('class_dex', a).length - route('class_dex', b).length)[0];
    walk(route('class_dex', second).slice(0, -1));
    expect(allocateReason(s, second)).toMatch(/Only one Forbidden/);
    // a save holding two without The Second Heresy: the later one is refunded on load, the rest of the tree stays
    const kept = [...s.passives];
    const raw = JSON.parse(serialize(s));
    raw.passives = [...raw.passives, second];
    raw.passivePoints -= 15;
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded.passives).toEqual(kept);
    expect(loaded.passivePoints).toBe(s.passivePoints);
  });
});

describe('doomed gates', () => {
  it('imposes the harsher permanent penalties', () => {
    const blood = newGame(1);
    const fullLife = deriveStats(blood).maxLife;
    blood.passives.push('doomed_blood_toll');
    expect(deriveStats(blood).maxLife).toBe(Math.round(fullLife * 0.6));

    const brittle = newGame(1);
    const normalPhysicalHit = mitigate(deriveStats(brittle), 100, 'phys');
    brittle.passives.push('doomed_brittle_bones');
    expect(mitigate(deriveStats(brittle), 100, 'phys') / normalPhysicalHit).toBeCloseTo(1.35, 1);

    const glass = newGame(1);
    const defenceBuff = [{ id: 'test', source: 'skill' as const, remainingMs: 1000, durationMs: 1000, stats: { armour: 100, energyShield: 100 } }];
    expect(deriveStats(glass, defenceBuff).armour).toBeGreaterThan(0);
    expect(deriveStats(glass, defenceBuff).maxEs).toBeGreaterThan(0);
    glass.passives.push('doomed_glass_veil');
    expect(deriveStats(glass, defenceBuff)).toMatchObject({ armour: 0, maxEs: 0 });

    const withered = newGame(1);
    const c = ctx();
    startCombat(withered, c, 'mudflats');
    withered.passives.push('doomed_withered_veins');
    expect(useFlask(withered, c, 0)).toMatch(/disabled/);

    const shattered = newGame(1);
    const normalReduction = deriveStats(shattered).raw.manaCostReduction;
    shattered.passives.push('doomed_shattered_mind');
    expect(deriveStats(shattered).raw.manaCostReduction).toBe(normalReduction - 150);

    const covenant = newGame(1);
    const normal = deriveStats(covenant).raw;
    covenant.passives.push('doomed_broken_covenant');
    const doomed = deriveStats(covenant).raw;
    expect(doomed.allRes).toBe(normal.allRes - 50);
    expect(doomed.chaosRes).toBe(normal.chaosRes - 50);
  });

  it('makes all twelve reward wheels substantially stronger', () => {
    const rewardNotables = PASSIVE_NODES.filter((n) => n.kind === 'notable' && /_D[12]$/.test(n.cluster ?? ''));
    const moreNotables = rewardNotables.filter((n) => Object.keys(n.stats).some((key) => /^more[A-Z]/.test(key) || /More$/.test(key)));
    expect(rewardNotables).toHaveLength(36);
    expect(moreNotables).toHaveLength(12);
    expect(Math.min(...moreNotables.flatMap((n) => Object.entries(n.stats).filter(([key]) => /^more[A-Z]/.test(key) || /More$/.test(key)).map(([, value]) => value!)))).toBeGreaterThanOrEqual(35);
    expect(PASSIVE_NODES.find((n) => n.name === 'Bloodsworn')?.stats).toMatchObject({ life: 100, lifePct: 25 });
    expect(PASSIVE_NODES.find((n) => n.name === 'Killing Mark')?.stats.moreMark).toBe(55);
    expect(PASSIVE_NODES.find((n) => n.name === 'Perfect Faith')?.stats.maxElemRes).toBe(5);
  });
});

describe('keystones', () => {
  const arena = (s: GameState) => {
    s.skillBar = s.skillBar.map(() => null);
    s.skillBar[0] = createSkillGem(s, 'heavy_strike');
    s.skillBar[0].rules = [{ when: 'always' }];
    const c = ctx();
    startCombat(s, c, 'mudflats');
    const dummy = makeMonster(zoneDef('mudflats').monsters[0], false, 1);
    dummy.life = dummy.maxLife = 1e6;
    dummy.attackMs = 1e9;
    s.combat!.monsters = [dummy];
    s.life = deriveStats(s).maxLife;
    return c;
  };

  it('Blood Pact removes mana and pays skills with life', () => {
    const s = newGame(1);
    take(s, route('class_str', 'str_ks1'));
    expect(deriveStats(s, []).maxMana).toBe(0);
    const c = arena(s);
    let paidWithLife = false;
    for (let t = 0; t < 4000 && !paidWithLife; t += 50) {
      const life = s.life;
      const seen = c.events.length;
      combatStep(s, c, 50, deriveStats(s));
      if (c.events.slice(seen).some((e) => e.t === 'skill')) paidWithLife = s.life < life;
    }
    expect(paidWithLife).toBe(true);
  });

  it('Bastion converts evasion to armour', () => {
    const s = newGame(1, { name: 't', classId: 'ranger' });
    const before = deriveStats(s, []);
    expect(before.evasion).toBeGreaterThan(0);
    s.passives.push('templar_ks'); // stat check only, not a reachable path
    const after = deriveStats(s, []);
    expect(after.evasion).toBe(0);
    expect(after.armour).toBe(before.armour + before.evasion);
  });

  it('Steady Hand: never misses, never crits', () => {
    const s = newGame(1);
    s.passives.push('duelist_ks');
    expect(deriveStats(s, []).critChance).toBe(0);
    const c = arena(s);
    for (let t = 0; t < 10_000; t += 50) combatStep(s, c, 50, deriveStats(s));
    const hits = c.events.filter((e) => e.t === 'hit' && e.target === 'monster');
    expect(hits.length).toBeGreaterThan(3);
    expect(hits.some((e) => e.t === 'hit' && (e.evaded || e.crit))).toBe(false);
  });

  it('Mind over Flesh takes damage from mana first', () => {
    const s = newGame(1, { name: 'm', classId: 'mage' });
    s.passives.push('int_ks1');
    const c = arena(s);
    s.skillBar = s.skillBar.map(() => null); // no spending, so mana only drops from damage
    const mon = s.combat!.monsters[0];
    mon.attackMs = 100;
    mon.damage = 20;
    s.mana = deriveStats(s).maxMana;
    const mana = s.mana;
    for (let t = 0; t < 200; t += 50) combatStep(s, c, 50, deriveStats(s));
    expect(s.mana).toBeLessThan(mana);
  });
});

describe('skilling tree', () => {
  it('earns a capped point per 10 total skill levels and gates deep nodes by level', () => {
    const s = newGame(1);
    expect(skillTreePoints(s)).toBe(1);
    s.skills.mining = xpForLevel(50);
    // 50 mining + 1 in each of the other 11 ring skills = 61 -> 6 points
    expect(skillTreePoints(s)).toBe(6);
    for (const id of ['core_overtime', 'mining_t0', 'mining_t1', 'mining_f0_s0', 'mining_f0_s1', 'mining_f0_s2']) {
      expect(allocateSkillNode(s, ctx(), id)).toBeNull();
    }
    expect(allocateSkillNode(s, ctx(), 'mining_f0_n0')).toMatch(/No points left/);
    for (const skill of SKILLING_RING) {
      s.skills[skill] = xpForLevel(99);
    }
    expect(skillTreePoints(s)).toBe(MAX_SKILL_TREE_POINTS);
    expect(allocateSkillNode(s, ctx(), 'mining_f0_n0')).toBeNull();
    expect(allocateSkillNode(s, ctx(), 'mining_f0_n1')).toBeNull();
    expect(allocateSkillNode(s, ctx(), 'mining_f0_ks')).toBeNull();
    expect(SKILL_TREE_NODES.length).toBeGreaterThanOrEqual(180);
  });

  it('has one branch for every implemented life skill and none for Fishing', () => {
    const branches = new Set(SKILL_TREE_NODES.filter((n) => n.branch !== 'core' && n.branch !== 'bridge').map((n) => n.branch));
    for (const skill of SKILLING_RING) {
      expect(branches.has(skill as never), skill).toBe(true);
      expect(SKILL_TREE_NODES.filter((n) => n.branch === skill)).toHaveLength(14);
    }
    expect(branches.has('fishing' as never)).toBe(false);
  });

  it('refunds the old skilling tree when the specialisation cap arrives', () => {
    const raw = JSON.parse(serialize(newGame(1)));
    raw.version = 36;
    raw.skillPassives = ['core_0', 'fishing_s0', 'mining_s0'];
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.skillPassives).toEqual([]);
  });

  it('resets old character passives and all 3 loadouts on legacy save', () => {
    const raw = JSON.parse(serialize(newGame(1, { name: 'Magey', classId: 'mage' })));
    raw.version = 38;
    delete raw.characterTreeOverhaul;
    raw.passives = ['c_old_impossible_1', 'c_old_impossible_2'];
    raw.masteries = { c_old_mastery: 1 };
    raw.passiveProfiles = [
      { id: 'profile_1', name: 'P1', passives: ['c_old_impossible_1'], masteries: {} },
      { id: 'profile_2', name: 'P2', passives: ['c_old_impossible_2'], masteries: {} },
      { id: 'profile_3', name: 'P3', passives: ['c_old_impossible_1'], masteries: {} },
    ];
    const loaded = deserialize(JSON.stringify(raw));
    expect(loaded.version).toBe(SAVE_VERSION);
    expect(loaded.passives).toEqual([]);
    expect(loaded.masteries).toEqual({});
    expect(loaded.passiveProfiles[0].passives).toEqual([]);
    expect(loaded.passiveProfiles[1].passives).toEqual([]);
    expect(loaded.passiveProfiles[2].passives).toEqual([]);
    expect(loaded.passivePoints).toBeGreaterThan(0);

    // Can allocate adjacent node from mage start
    const mageStart = PASSIVE_BY_ID[startNode(loaded)];
    expect(mageStart).toBeDefined();
    const adjacent = mageStart.links[0];
    expect(adjacent).toBeDefined();
    const err = allocate(loaded, ctx(), adjacent);
    expect(err).toBeNull();
    expect(loaded.passives).toContain(adjacent);
  });

  it('aggregates core and branch keystones in the 12-skill ring', () => {
    const s = newGame(1);
    s.skillPassives = ['core_overtime', 'core_studious', 'mining_f1_ks', 'harvesting_f1_ks'];
    const st = skillTreeStats(s);
    expect(st.offlineSpeed).toBe(10);
    expect(st.skillXp).toBe(3);
    expect(st['mining.motherlodeHunter']).toBe(1);
    expect(st['harvesting.unstableGenes']).toBe(1);
  });

  it('Greenhouse keeps planted seeds growing in the background while doing other skills', () => {
    const s = newGame(1);
    s.skills.harvesting = xpForLevel(10);
    grantSeed(s, 'sunpetal', 1, 0, false);
    expect(plantPlot(s, 0, ['sunpetal'], 0)).toBeNull();
    const dur = plotDurationMs(s, ['sunpetal']);
    const c = ctx();
    startSkillAction(s, c, 'mine_copper');
    tick(s, c, 60_000);
    expect(s.storage.bank.copper_ore ?? 0).toBeGreaterThan(0);
    const res = harvestPlot(s, c, 0, dur);
    expect(typeof res).toBe('object');
    expect(s.storage.bank.sunpetal ?? 0).toBeGreaterThanOrEqual(10);
  });
});
