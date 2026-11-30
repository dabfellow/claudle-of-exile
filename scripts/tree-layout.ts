// Lays out the character tree and bakes it into src/data/passiveTreeLayout.ts: npx vite-node scripts/tree-layout.ts
//
// Each region's roads are drawn by hand below as splines. Pockets, keystones and gateways are then hung off road nodes by
// a seeded search (simulated annealing) that keeps them clear of each other, near the depth their slot asks for, inside
// their own region, and roughly mirrored across the region's middle. Same seeds, same tree.
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { REGION_ORDER, SLOT_NOTABLES } from '../src/data/tree/schema';
import { placePocket, POCKET_SHAPES, shapeDepths, SHAPES as SHAPE_LIBRARY, slotDepths, type PocketShape } from '../src/data/passiveTreeShapes';

type Pt = [number, number];
const SHAPES: Record<string, { nodes: [number, number][]; big: object; doors: [number, number][]; upright?: boolean }> = SHAPE_LIBRARY;
type Region = (typeof REGION_ORDER)[number];
const TAU = Math.PI * 2;
const rad = (d: number) => (d * Math.PI) / 180;
const deg = (r: number) => (r * 180) / Math.PI;
const hyp = (a: Pt, b: Pt) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ANGLE: Record<Region, number> = { str: -90, duelist: -30, dex: 30, shadow: 90, int: 150, templar: 210 };
const START: Record<Region, string> = { str: 'class_str', duelist: 'class_strdex', dex: 'class_dex', shadow: 'class_dexint', int: 'class_int', templar: 'class_strint' };
const KS_IDS: Record<string, string> = { duelist_ks0: 'duelist_ks', shadow_ks0: 'shadow_ks', templar_ks0: 'templar_ks' };
const DOOM: Record<Region, string> = { str: 'doomed_blood_toll', duelist: 'doomed_brittle_bones', dex: 'doomed_glass_veil', shadow: 'doomed_withered_veins', int: 'doomed_shattered_mind', templar: 'doomed_broken_covenant' };
const GATEWAY: Record<Region, string> = { str: 'gateway_solar', duelist: 'gateway_astral', dex: 'gateway_primal', shadow: 'gateway_lunar', int: 'gateway_void', templar: 'gateway_divine' };
const FORBIDDEN_AXIS: Record<Region, string> = { str: 'forbidden_anarchists_gambit', duelist: 'forbidden_echoes_of_the_void', dex: 'forbidden_knifes_edge', shadow: 'forbidden_chaos_inoculation', int: 'forbidden_blood_gods_frenzy', templar: 'forbidden_glancing_blows' };
/** on the border after each region */
const FORBIDDEN_BORDER: Record<Region, string> = { str: 'forbidden_deaths_door', duelist: 'forbidden_overclock', dex: 'forbidden_eternal_hunger', shadow: 'forbidden_abyssal_pact', int: 'forbidden_iron_reflexes', templar: 'forbidden_soul_tether' };

const R_START = 616;
const R_CROSS = 260;
const R_FORBIDDEN = 3360;
/** Roads below are drawn on a plan, then spread or drawn in: plan radius to real, and back. */
const real = (r: number) => (r < 1000 ? r * 1.1 : 1100 + (r - 1000) * 0.87);
const plan = (r: number) => (r < 1100 ? r / 1.1 : 1000 + (r - 1100) / 0.87);
/** where the inner, middle and rim rings cross the border after each region */
const BORDER = {
  in: [1150, 1110, 1160, 1120, 1150, 1100],
  mid: [1960, 1890, 1980, 1900, 1950, 1890],
  rim: [3040, 3000, 3050, 3000, 3040, 3010],
};

// ---------- roads ----------

type Stop = string | Pt; // a junction's name, or a [degrees from the region's middle, radius] the road bends through
interface Template {
  joints: Record<string, Pt>;
  /** each road, with whether it's the region's main road */
  roads: { via: Stop[]; main?: boolean }[];
  /** bends the whole region: degrees of sway */
  sway: number;
  /** which side of the rim the Doomed Gate stands on */
  doomSide: 1 | -1;
  seed: number;
}

const mirrored = (via: Stop[]): Stop[] => via.map((s) => (typeof s === 'string' ? s.replace(/R$/, 'L') : [-s[0], s[1]]));
const both = (via: Stop[], main = false) => [{ via, main }, { via: mirrored(via), main }];
const pair = (name: string, phi: number, r: number): Record<string, Pt> => ({ [`${name}R`]: [phi, r], [`${name}L`]: [-phi, r] });

/** Two limbs from a fork near the start, a bridge between them, and a middle road out from the bridge. */
const forked = (o: { in: number; x: number; mid: number; rim: number; belly: number }): Pick<Template, 'joints' | 'roads'> => ({
  joints: { j1: [0, 790], ...pair('in', o.in, 1190), j0: [0, 1440], ...pair('x', o.x, 1530), ...pair('mid', o.mid, 1930), ...pair('rim', o.rim, 3000), rimC: [0, 2990] },
  roads: [
    { via: ['hub', 'j1'], main: true },
    ...both(['j1', [o.in * 0.8, 960], 'inR', 'xR', 'midR', [o.belly, 2480], 'rimR'], true),
    { via: ['xL', 'j0', 'xR'] },
    { via: ['j0', [2, 1960], [-2, 2480], 'rimC'], main: true },
    ...both(['inR', 'bInR']),
    ...both(['midR', 'bMidR']),
    ...both(['rimC', [9, 3050], 'rimR', [24, 3020], 'bRimR']),
  ],
});

/** A straight main road to the rim with two limbs leaving it, joined again by the middle ring. */
const spine = (o: { in: number; out: number; mid: number; rim: number; belly: number }): Pick<Template, 'joints' | 'roads'> => ({
  joints: { j1: [0, 860], ...pair('in', o.in, 1200), midC: [0, 1780], ...pair('mid', o.mid, 1960), ...pair('rim', o.rim, 2990), rimC: [0, 3010] },
  roads: [
    { via: ['hub', 'j1', [2.5, 1300], 'midC', [-2, 2400], 'rimC'], main: true },
    ...both(['j1', [10, 980], 'inR', [o.out, 1580], 'midR', [o.belly, 2500], 'rimR']),
    ...both(['inR', 'bInR']),
    ...both(['midC', [8, 1830], 'midR', 'bMidR']),
    ...both(['rimC', [9, 3050], 'rimR', [24, 3020], 'bRimR']),
  ],
});

/** Limbs that swing wide, pinch together at a waist, and spread again; the main road meets them at the waist. */
const hourglass = (o: { wide: number; waist: number; rim: number }): Pick<Template, 'joints' | 'roads'> => ({
  joints: { j1: [0, 760], ...pair('in', o.wide, 1180), m1: [0, 1330], ...pair('y', o.wide - 0.5, 1570), ...pair('mid', o.waist, 2080), midC: [0, 2130], ...pair('rim', o.rim, 3000), rimC: [0, 3000] },
  roads: [
    { via: ['hub', 'j1', [-2, 1050], 'm1'], main: true },
    ...both(['j1', [12, 880], 'inR', 'yR', 'midR', [15.5, 2560], 'rimR'], true),
    ...both(['m1', [8, 1430], 'yR']),
    { via: ['midL', 'midC', 'midR'] },
    { via: ['midC', [1.5, 2560], 'rimC'], main: true },
    ...both(['inR', 'bInR']),
    ...both(['midR', 'bMidR']),
    ...both(['rimC', [9, 3050], 'rimR', [24, 3020], 'bRimR']),
  ],
});

const TEMPLATE: Record<Region, Template> = {
  str: { ...forked({ in: 15, x: 17.5, mid: 15.5, rim: 18, belly: 19.5 }), sway: 1.5, doomSide: 1, seed: 11 },
  duelist: { ...spine({ in: 17, out: 20, mid: 15.5, rim: 18, belly: 17 }), sway: -2.5, doomSide: -1, seed: 22 },
  dex: { ...hourglass({ wide: 18, waist: 11, rim: 18.5 }), sway: 2, doomSide: 1, seed: 33 },
  shadow: { ...forked({ in: 13, x: 15.5, mid: 18, rim: 18, belly: 14.5 }), sway: -3, doomSide: -1, seed: 44 },
  int: { ...spine({ in: 14.5, out: 16, mid: 19, rim: 17, belly: 20 }), sway: 2.5, doomSide: 1, seed: 55 },
  templar: { ...hourglass({ wide: 16.5, waist: 12.5, rim: 18 }), sway: -2, doomSide: -1, seed: 66 },
};

interface RoadNode { id: string; p: Pt; links: Set<string>; main: boolean; border: boolean }
interface RoadLink { a: string; b: string; c: [number, number, number, number] }
interface Roads { nodes: Map<string, RoadNode>; links: RoadLink[] }

const pitchAt = (r: number) => (r < 1050 ? 112 : r < 1600 ? 156 : r < 2300 ? 174 : 184);

function buildRoads(region: Region): Roads {
  const t = TEMPLATE[region];
  const k = REGION_ORDER.indexOf(region);
  const left = (k + 5) % 6;
  const polar = (phi: number, r: number): Pt => {
    const q = real(r);
    const s = t.sway * Math.cos(rad(phi * 3)) * Math.sin(Math.max(0, Math.min(1, (r - 700) / 2300)) * TAU);
    const a = rad(phi + s);
    return [q * Math.cos(a), q * Math.sin(a)];
  };
  const joints: Record<string, Pt> = { hub: [0, 655], ...t.joints };
  const at: Record<string, Pt> = {};
  for (const [name, [phi, r]] of Object.entries(joints)) at[name] = polar(phi, r);
  const borderIds: Record<string, string> = {};
  for (const [name, key] of [['bIn', 'in'], ['bMid', 'mid'], ['bRim', 'rim']] as const) {
    at[`${name}R`] = [real(BORDER[key][k]) * Math.cos(rad(30)), real(BORDER[key][k]) * Math.sin(rad(30))];
    at[`${name}L`] = [real(BORDER[key][left]) * Math.cos(rad(30)), -real(BORDER[key][left]) * Math.sin(rad(30))];
    borderIds[`${name}R`] = `border_${region}_${key}`;
    borderIds[`${name}L`] = `border_${REGION_ORDER[left]}_${key}`;
  }
  const nodes = new Map<string, RoadNode>();
  const links: RoadLink[] = [];
  const add = (id: string, p: Pt, main: boolean) => {
    const old = nodes.get(id);
    if (old) { old.main ||= main; return; }
    const border = id.startsWith('border_');
    nodes.set(id, { id, p, links: new Set(), main, border });
  };
  const idOf = (name: string) => borderIds[name] ?? `${region}_${name}`;
  let serial = 0;
  for (const { via, main = false } of t.roads) {
    const pts = via.map((s) => (typeof s === 'string' ? at[s] : polar(...s)));
    const len = pts.slice(1).map((p, i) => hyp(p, pts[i]));
    const unit = (v: Pt): Pt => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l]; };
    const tan: Pt[] = pts.map((p, i) => {
      if (i === 0 || i === pts.length - 1) return [0, 0];
      const d0 = unit([p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]]);
      const d1 = unit([pts[i + 1][0] - p[0], pts[i + 1][1] - p[1]]);
      const [w0, w1] = [len[i], len[i - 1]];
      return unit([d0[0] * w0 + d1[0] * w1, d0[1] * w0 + d1[1] * w1]);
    });
    const endTan = (i: number, j: number): Pt => {
      const name = via[i];
      if (typeof name === 'string' && name.startsWith('b')) { const s = name.endsWith('R') ? 1 : -1; return [-Math.sin(rad(30 * s)) * s, Math.cos(rad(30 * s)) * s]; }
      // the rim and the bridges cross the region's middle square on
      if (typeof name === 'string' && (name === 'rimC' || name === 'midC') && Math.abs(pts[j][1] - pts[i][1]) > Math.abs(pts[j][0] - pts[i][0])) return [0, (j > i ? 1 : -1) * Math.sign(pts[j][1] - pts[i][1])];
      const d = unit(j > i ? [pts[j][0] - pts[i][0], pts[j][1] - pts[i][1]] : [pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]]);
      if (pts.length === 2) return d;
      const dot = d[0] * tan[j][0] + d[1] * tan[j][1];
      return unit([2 * dot * d[0] - tan[j][0], 2 * dot * d[1] - tan[j][1]]);
    };
    tan[0] = endTan(0, 1);
    tan[pts.length - 1] = endTan(pts.length - 1, pts.length - 2);
    const herm = (i: number, u: number): { p: Pt; d: Pt } => {
      const L = len[i];
      const h = [2 * u ** 3 - 3 * u * u + 1, u ** 3 - 2 * u * u + u, -2 * u ** 3 + 3 * u * u, u ** 3 - u * u];
      const g = [6 * u * u - 6 * u, 3 * u * u - 4 * u + 1, -6 * u * u + 6 * u, 3 * u * u - 2 * u];
      const mix = (w: number[], q: 0 | 1) => w[0] * pts[i][q] + w[1] * L * tan[i][q] + w[2] * pts[i + 1][q] + w[3] * L * tan[i + 1][q];
      return { p: [mix(h, 0), mix(h, 1)], d: [mix(g, 0), mix(g, 1)] };
    };
    let from = 0;
    for (let i = 1; i < via.length; i++) {
      if (typeof via[i] !== 'string') continue;
      // even steps by length along pieces from..i
      const N = 60;
      const table: { s: number; seg: number; u: number; p: Pt }[] = [];
      let s = 0;
      for (let seg = from; seg < i; seg++) for (let q = seg === from ? 0 : 1; q <= N; q++) {
        const p = herm(seg, q / N).p;
        if (table.length) s += hyp(p, table[table.length - 1].p);
        table.push({ s, seg, u: q / N, p });
      }
      const mean = table.reduce((v, x) => v + Math.hypot(...x.p), 0) / table.length;
      const steps = Math.max(1, Math.round(s / pitchAt(mean)));
      const a = idOf(via[from] as string);
      const b = idOf(via[i] as string);
      add(a, table[0].p, main);
      let prev = a;
      let prevAt = table[0];
      for (let n = 1; n <= steps; n++) {
        const want = (s * n) / steps;
        const e = n === steps ? table[table.length - 1] : table.find((x) => x.s >= want)!;
        const id = n === steps ? b : `${region}_road${++serial}`;
        add(id, e.p, main);
        // the link's own cubic, from the spline's slope at both ends
        const l = e.s - prevAt.s;
        const da = unit(herm(prevAt.seg, prevAt.u).d);
        const db = unit(herm(e.seg, e.u).d);
        links.push({ a: prev, b: id, c: [prevAt.p[0] + (da[0] * l) / 3, prevAt.p[1] + (da[1] * l) / 3, e.p[0] - (db[0] * l) / 3, e.p[1] - (db[1] * l) / 3] });
        nodes.get(prev)!.links.add(id);
        nodes.get(id)!.links.add(prev);
        prev = id;
        prevAt = e;
      }
      from = i;
    }
  }
  return { nodes, links };
}

// ---------- hanging pockets off the roads ----------

type Seg = [number, number, number, number];
interface Geo { nodes: [x: number, y: number, r: number][]; segs: Seg[]; box: Seg; cx: number; cy: number; id: string }
interface Item {
  id: string;
  kind: 'pocket' | 'ks' | 'gateway';
  notables: 1 | 2 | 3;
  shape?: PocketShape;
  doors: [node: number, heading: number][];
  depth: number;
  hosts: number[];
  mate?: number;
  outside?: boolean;
}
interface Config { host: number; angle: number; door: number; turn: number; flip: 1 | -1; scale: number; stem: number; tilt: number; x: number; y: number; geo: Geo; door2?: number; host2?: string }

const SMALL = 11, NOTABLE = 17, MASTERY = 20, KEYSTONE = 33, GATE = 44;
const bez = (a: Pt, c: [number, number, number, number], b: Pt, t: number): Pt => {
  const u = 1 - t;
  const w = [u ** 3, 3 * u * u * t, 3 * u * t * t, t ** 3];
  return [w[0] * a[0] + w[1] * c[0] + w[2] * c[2] + w[3] * b[0], w[0] * a[1] + w[1] * c[1] + w[2] * c[3] + w[3] * b[1]];
};
const segsOf = (a: Pt, c: [number, number, number, number] | undefined, b: Pt, n: number): Seg[] => {
  if (!c) return [[a[0], a[1], b[0], b[1]]];
  const out: Seg[] = [];
  let prev = a;
  for (let i = 1; i <= n; i++) { const q = bez(a, c, b, i / n); out.push([prev[0], prev[1], q[0], q[1]]); prev = q; }
  return out;
};
function geoOf(nodes: Geo['nodes'], segs: Seg[], id: string): Geo {
  const xs = [...nodes.flatMap((n) => [n[0] - n[2], n[0] + n[2]]), ...segs.flatMap((s) => [s[0], s[2]])];
  const ys = [...nodes.flatMap((n) => [n[1] - n[2], n[1] + n[2]]), ...segs.flatMap((s) => [s[1], s[3]])];
  const box: Seg = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const nx = nodes.length ? nodes.reduce((t, n) => t + n[0], 0) / nodes.length : (box[0] + box[2]) / 2;
  const ny = nodes.length ? nodes.reduce((t, n) => t + n[1], 0) / nodes.length : (box[1] + box[3]) / 2;
  return { nodes, segs, box, cx: nx, cy: ny, id };
}
function ptSeg(px: number, py: number, [x1, y1, x2, y2]: Seg) {
  const dx = x2 - x1, dy = y2 - y1;
  const t = Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - x1 - t * dx, py - y1 - t * dy);
}
const orient = (ax: number, ay: number, bx: number, by: number, cx: number, cy: number) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
function crosses(p: Seg, q: Seg) {
  return orient(p[0], p[1], p[2], p[3], q[0], q[1]) * orient(p[0], p[1], p[2], p[3], q[2], q[3]) < 0 && orient(q[0], q[1], q[2], q[3], p[0], p[1]) * orient(q[0], q[1], q[2], q[3], p[2], p[3]) < 0;
}
const apart = (a: Seg, b: Seg, pad: number) => a[0] - pad > b[2] || b[0] - pad > a[2] || a[1] - pad > b[3] || b[1] - pad > a[3];

/** How badly two things collide (0 when clear), and how far apart their nearest nodes are. */
let nearest = 999;
function clash(a: Geo, b: Geo): number {
  nearest = 999;
  if (apart(a.box, b.box, 110)) return 0;
  let e = 0;
  for (const [x, y, r] of a.nodes) for (const [x2, y2, r2] of b.nodes) {
    const d = Math.hypot(x - x2, y - y2);
    const gap = d - r - r2;
    if (gap < nearest) nearest = gap;
    if (gap < 34) e += 6 * ((34 - gap) / 60) + 3;
  }
  if (apart(a.box, b.box, 48)) return e;
  for (const [x, y, r] of a.nodes) for (const s of b.segs) { const d = ptSeg(x, y, s); if (d < r + 24) e += 4 * ((r + 24 - d) / (r + 24)) + 3; }
  for (const [x, y, r] of b.nodes) for (const s of a.segs) { const d = ptSeg(x, y, s); if (d < r + 24) e += 4 * ((r + 24 - d) / (r + 24)) + 3; }
  for (const s of a.segs) for (const q of b.segs) if (crosses(s, q)) e += 8;
  return e;
}
const wrap = (a: number) => { const v = ((a % TAU) + TAU) % TAU; return v > Math.PI ? v - TAU : v; };

interface Solved { items: Item[]; configs: Config[]; hosts: RoadNode[]; gate: { p: Pt; host: string }; energy: number; hard: string[] }

function solve(region: Region, roads: Roads): Solved {
  const t = TEMPLATE[region];
  const all = [...roads.nodes.values()];
  const start: Pt = [R_START, 0];
  // the Doomed Gate stands outside the rim, and its wheels hang off it
  const rimHosts = all.filter((n) => plan(Math.hypot(...n.p)) > 2850 && !n.border);
  const want = t.doomSide * 9;
  const gateHost = rimHosts.filter((n) => n.links.size === 2).sort((a, b) => Math.abs(deg(Math.atan2(a.p[1], a.p[0])) - want) - Math.abs(deg(Math.atan2(b.p[1], b.p[0])) - want))[0];
  const ga = Math.atan2(gateHost.p[1], gateHost.p[0]);
  const gr = Math.hypot(...gateHost.p) + 120;
  const gate: Pt = [gr * Math.cos(ga), gr * Math.sin(ga)];
  const hosts = [...all.filter((n) => !n.border), { id: DOOM[region], p: gate, links: new Set([gateHost.id]), main: false, border: false } as RoadNode];
  const gateIdx = hosts.length - 1;
  const index = new Map(hosts.map((h, i) => [h.id, i]));
  // steps from the class start
  const depth = new Map<string, number>([[`${region}_hub`, 1]]);
  for (const q = [`${region}_hub`]; q.length;) {
    const cur = q.shift()!;
    for (const l of roads.nodes.get(cur)!.links) if (!depth.has(l)) { depth.set(l, depth.get(cur)! + 1); q.push(l); }
  }
  depth.set(DOOM[region], depth.get(gateHost.id)! + 1);

  // everything that never moves
  const statics: Geo[] = [];
  for (const n of all) statics.push(geoOf([[n.p[0], n.p[1], 8]], [], n.id));
  statics.push(geoOf([[start[0], start[1], 30]], [], 'start'));
  statics.push(geoOf([[(R_START + R_CROSS) / 2, 0, 8]], [], 'cross'));
  statics.push(geoOf([[gate[0], gate[1], GATE]], [], DOOM[region]));
  statics.push(geoOf([[R_FORBIDDEN, 0, 44]], [[roads.nodes.get(`${region}_rimC`)!.p[0], 0, R_FORBIDDEN, 0]], 'forbidden'));
  const roadSegs: { a: string; b: string; geo: Geo }[] = roads.links.map((l) => ({ a: l.a, b: l.b, geo: geoOf([], segsOf(roads.nodes.get(l.a)!.p, l.c, roads.nodes.get(l.b)!.p, 3), `${l.a}-${l.b}`) }));
  roadSegs.push({ a: `${region}_hub`, b: 'start', geo: geoOf([], [[start[0], start[1], ...hosts[index.get(`${region}_hub`)!].p]], 'trunk') });
  roadSegs.push({ a: gateHost.id, b: DOOM[region], geo: geoOf([], [[...gateHost.p, ...gate]], 'gate') });

  // what hangs where
  const items: Item[] = [];
  const D = (id: string) => depth.get(id)!;
  const phi = (h: RoadNode) => deg(Math.atan2(h.p[1], h.p[0]));
  const R = (h: RoadNode) => plan(Math.hypot(...h.p));
  const pick = (f: (h: RoadNode, i: number) => boolean) => hosts.map((_, i) => i).filter((i) => i !== gateIdx && hosts[i] !== gateHost && f(hosts[i], i));
  const put = (id: string, kind: Item['kind'], notables: 1 | 2 | 3, wantDepth: number, allow: number[], outside = false) => {
    if (!allow.length) throw new Error(`${region} ${id}: nowhere to hang it`);
    let doors: Item['doors'] = [];
    let shape: PocketShape | undefined;
    if (kind === 'pocket') {
      shape = POCKET_SHAPES[region][id];
      const [lo, hi, least] = slotDepths(id);
      doors = SHAPES[shape].doors.filter(([d]) => {
        const at = shapeDepths(shape!, [d]);
        const big = ((SHAPES[shape!].big as Partial<Record<number, number[]>>)[notables] ?? []).map((n) => at[n]);
        return big.length === notables && Math.min(...big) >= lo && Math.max(...big) <= hi && Math.max(...big) >= least;
      }) as Item['doors'];
      if (!doors.length) throw new Error(`${region} ${id}: no way into a ${shape} suits it`);
    }
    items.push({ id, kind, notables, shape, doors, depth: wantDepth, hosts: allow, outside });
  };
  const inner = (h: RoadNode) => R(h) < 2900;
  const deepest = Math.max(...[...depth].filter(([id]) => id.startsWith(region)).map(([, d]) => d));
  const homeDepth = (n: number) => (n <= 14 ? 4 + ((n - 1) / 13) * (deepest * 0.78 - 4) : n <= 20 ? deepest * (0.55 + ((n - 15) / 5) * 0.33) : deepest * (0.35 + (n - 21) * 0.14));
  for (const [slot, n] of Object.entries(SLOT_NOTABLES)) {
    const f = slot[0];
    const k = Number(slot.slice(1));
    if (f === 'S') put(slot, 'pocket', n, k <= 2 ? 1.5 : k <= 4 ? 3 : 4.5, pick((h) => D(h.id) <= 6));
    else if (f === 'H') put(slot, 'pocket', n, homeDepth(k), pick((h) => D(h.id) >= 3));
    else if (f === 'G') put(slot, 'pocket', n, [3, 7, 11, 15][k - 1], pick((h) => h.main && (k === 1 || D(h.id) > 4)));
    else if (f === 'L' || f === 'R') {
      const side = f === 'R' ? 1 : -1;
      const on = k === 1 ? [950, 1300] : k < 4 ? [1650, 2150] : [2850, 3200];
      put(slot, 'pocket', n, [6, 11, 11, 18][k - 1], pick((h) => phi(h) * side > (k === 1 ? 15.5 : 18.5) && R(h) > on[0] && R(h) < on[1]));
    } else if (f === 'O') put(slot, 'pocket', n, deepest, pick((h) => !inner(h)), true);
    else put(slot, 'pocket', n, depth.get(DOOM[region])!, [gateIdx], true);
  }
  put('ks0', 'ks', 1, deepest * 0.5, pick((h) => R(h) > 1450 && R(h) < 2000));
  for (const id of ['ks1', 'ksm']) put(id, 'ks', 1, deepest * 0.75, pick((h) => R(h) > 2150 && R(h) < 2850));
  for (const id of ['ks3', 'ks4']) put(id, 'ks', 1, deepest * 0.95, pick((h) => R(h) > 2700));
  put('gateway', 'gateway', 1, deepest * 0.55, pick((h) => R(h) > 1700 && R(h) < 2300 && Math.abs(phi(h)) < 20));
  const mates: [string, string][] = [['S1', 'S2'], ['S3', 'S4'], ['S5', 'S6'], ['H1', 'H2'], ['H3', 'H4'], ['H5', 'H6'], ['H7', 'H8'], ['H9', 'H10'], ['H11', 'H12'], ['H13', 'H14'], ['H15', 'H16'], ['H17', 'H18'], ['H19', 'H20'], ['H21', 'H22'], ['H23', 'H24'], ['L1', 'R1'], ['L2', 'R2'], ['L3', 'R3'], ['L4', 'R4'], ['ks1', 'ksm'], ['D1', 'D2']];
  for (const [a, b] of mates) {
    const i = items.findIndex((x) => x.id === a), j = items.findIndex((x) => x.id === b);
    items[i].mate = j;
    items[j].mate = i;
  }

  const rnd = rng(t.seed * 7919 + 17);
  const of = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  const regionTurn = rad(ANGLE[region]);

  function make(it: Item, near?: Config): Config {
    const host = near && rnd() < 0.6 ? near.host : of(it.hosts);
    const h = hosts[host];
    const local = near && near.host === host && rnd() < 0.7;
    const angle = local ? near.angle + (rnd() - 0.5) * 0.6 : rnd() * TAU;
    const stem = it.kind === 'gateway' ? 115 + rnd() * 40 : it.kind === 'ks' ? 92 + rnd() * 40 : host === gateIdx ? 94 + rnd() * 60 : 64 + rnd() * 66;
    const dx = h.p[0] + Math.cos(angle) * stem, dy = h.p[1] + Math.sin(angle) * stem;
    if (it.kind !== 'pocket') {
      const r = it.kind === 'ks' ? KEYSTONE : GATE;
      return { host, angle, door: 0, turn: 0, flip: 1, scale: 1, stem, tilt: 0, x: dx, y: dy, geo: geoOf([[dx, dy, r]], [[h.p[0], h.p[1], dx, dy]], it.kind) };
    }
    const [door, heading] = local && rnd() < 0.8 ? (it.doors.find(([d]) => d === near.door) ?? of(it.doors)) : of(it.doors);
    const flip: 1 | -1 = local && rnd() < 0.8 ? near.flip : rnd() < 0.5 ? 1 : -1;
    const scale = near && rnd() < 0.7 ? near.scale : 0.94 + rnd() * 0.16;
    const tilt = (rnd() - 0.5) * (SHAPES[it.shape!].upright ? 2.2 : 1.3);
    const turnBy = angle + tilt - (flip === 1 ? rad(heading) : Math.PI - rad(heading));
    // the door lands at the stem's end
    const [u, v] = SHAPES[it.shape!].nodes[door];
    const c = Math.cos(turnBy) * scale, s = Math.sin(turnBy) * scale;
    const x = dx - (u * flip * c - v * s), y = dy - (u * flip * s + v * c);
    const placed = placePocket(it.shape!, it.notables, x, y, deg(turnBy), flip, scale, [door]);
    const nodes: Geo['nodes'] = placed.nodes.map((n) => [n.x, n.y, n.kind === 's' ? SMALL : n.kind === 'n' ? NOTABLE : MASTERY]);
    const segs: Seg[] = [];
    for (const [i, j, cv] of placed.links) segs.push(...segsOf([nodes[i][0], nodes[i][1]], cv, [nodes[j][0], nodes[j][1]], 3));
    segs.push([h.p[0], h.p[1], dx, dy]);
    return { host, angle, door, turn: turnBy, flip, scale, stem, tilt, x, y, geo: geoOf(nodes, segs, it.id) };
  }

  /** What one placement costs against the roads and its own wishes. */
  function solo(it: Item, c: Config): number {
    const h = hosts[c.host];
    let e = 0;
    for (const s of statics) {
      if (s.id === h.id) {
        for (const [x, y, r] of c.geo.nodes) { const d = Math.hypot(x - s.nodes[0][0], y - s.nodes[0][1]); if (d < r + s.nodes[0][2] + 26) e += 5; }
        for (const q of c.geo.segs.slice(0, -1)) if (ptSeg(h.p[0], h.p[1], q) < s.nodes[0][2] + 24) e += 4;
        continue;
      }
      e += clash(c.geo, s);
    }
    for (const r of roadSegs) {
      if (r.a !== h.id && r.b !== h.id) { e += clash(c.geo, r.geo); continue; }
      for (const [x, y, rr] of c.geo.nodes) for (const s of r.geo.segs) { const d = ptSeg(x, y, s); if (d < rr + 28) e += 3 + 4 * ((rr + 28 - d) / (rr + 28)); }
      for (const s of c.geo.segs.slice(0, -1)) for (const q of r.geo.segs) if (crosses(s, q)) e += 8;
    }
    // leave the road at a decent angle
    for (const l of h.links) {
      const p = roads.nodes.get(l)?.p;
      if (!p) continue;
      const d = Math.abs(wrap(Math.atan2(p[1] - h.p[1], p[0] - h.p[0]) - c.angle));
      if (d < 0.9) e += 2 + (0.9 - d) * 6;
      else if (d < 1.25) e += (1.25 - d) * 2.5;
    }
    // the pocket shouldn't fold back over its own stem
    const stemSeg = c.geo.segs[c.geo.segs.length - 1];
    if (it.kind === 'pocket') for (const [x, y, r] of c.geo.nodes) if (Math.hypot(x - stemSeg[2], y - stemSeg[3]) > 3 && ptSeg(x, y, stemSeg) < r + 22) e += 5;
    // stay inside the region, off the crossing, and inside the Forbidden ring
    for (const [x, y, r] of c.geo.nodes) {
      const edge = x * 0.5 - Math.abs(y) * 0.8660254;
      if (edge < r + 18) e += 4 + (r + 18 - edge) / 20;
      const far = Math.hypot(x, y);
      if (far > R_FORBIDDEN - 30) e += 2 + (far - R_FORBIDDEN + 30) / 30;
      if (far < R_START + 30) e += 2 + (R_START + 30 - far) / 30;
    }
    const out = plan(Math.hypot(c.geo.cx, c.geo.cy)) > 3040;
    if (it.outside && !out) e += 5;
    if (!it.outside && it.kind === 'pocket' && it.id[0] === 'H' && out) e += 3;
    const dd = (depth.get(h.id)! - it.depth) / 2.4;
    e += dd * dd * (it.kind === 'ks' || it.outside ? 0.2 : it.id[0] === 'S' ? 3.5 : 1.2);
    if (h.links.size > 2 && c.host !== gateIdx) e += 0.8;
    if (it.kind === 'pocket') {
      const up = SHAPES[it.shape!].upright;
      e += c.tilt * c.tilt * (up ? 0.7 : 1.6);
      // things that have a top like it somewhere near the top of the screen
      if (up) { const lean = wrap(c.turn + regionTurn); e += Math.max(0, Math.abs(lean) - 0.35) ** 2 * 0.7; }
    }
    return e;
  }
  function duo(i: number, a: Config, j: number, b: Config): number {
    let e = clash(a.geo, b.geo);
    if (nearest < 76) e += ((76 - nearest) / 76) ** 2 * 1.6;
    const far = Math.hypot(a.geo.cx - b.geo.cx, a.geo.cy - b.geo.cy);
    const [x, y] = [items[i], items[j]];
    if (far < 900 && x.shape && x.shape === y.shape) e += far < 450 ? 6 : 2.5;
    if (far < 700 && x.kind !== 'pocket' && y.kind !== 'pocket') e += 1.5 * (1 - far / 700) + 0.5;
    if (a.host === b.host && a.host !== gateIdx) e += Math.abs(wrap(a.angle - b.angle)) < 1.9 ? 4 : 0.9;
    if (x.mate === j && !x.outside) {
      const off = Math.hypot(a.geo.cx - b.geo.cx, a.geo.cy + b.geo.cy) / 260;
      e += Math.min(3, off * off * 1.2);
    }
    // the lower numbers of a run sit nearer the start
    if (x.id[0] === y.id[0] && x.kind === 'pocket' && 'SGH'.includes(x.id[0])) {
      const [m, n] = [Number(x.id.slice(1)), Number(y.id.slice(1))];
      const band = (k: number) => (x.id[0] === 'S' ? (k <= 4 ? 0 : 1) : x.id[0] === 'H' ? (k <= 14 ? 0 : k <= 20 ? 1 : 2) : 0);
      if (band(m) === band(n)) { const back = (depth.get(hosts[a.host].id)! - depth.get(hosts[b.host].id)!) * (m < n ? 1 : -1); if (back > 1) e += (back - 1) * 0.12; }
    }
    return e;
  }

  let best: { configs: Config[]; energy: number; hard: string[] } | null = null;
  for (let attempt = 0; attempt < Number(process.env.TRIES ?? 2); attempt++) {
    const cfg: Config[] = items.map((it) => make(it));
    const soloE = items.map((it, i) => solo(it, cfg[i]));
    const around = (i: number, c: Config) => { let e = 0; for (let j = 0; j < items.length; j++) if (j !== i) e += duo(i, c, j, cfg[j]); return e; };
    const STEPS = Number(process.env.STEPS ?? 90_000);
    for (let s = 0; s < STEPS; s++) {
      const T = 6 * Math.pow(0.03 / 6, s / STEPS);
      const i = Math.floor(rnd() * items.length);
      const it = items[i];
      let next = make(it, rnd() < 0.65 ? cfg[i] : undefined);
      // now and then try the spot opposite its partner
      if (it.mate !== undefined && rnd() < 0.15) {
        const m = cfg[it.mate];
        const spot: Pt = [hosts[m.host].p[0], -hosts[m.host].p[1]];
        next = make({ ...it, hosts: [it.hosts.reduce((x, y) => (hyp(hosts[x].p, spot) < hyp(hosts[y].p, spot) ? x : y))] });
      }
      const es = solo(it, next);
      const spare = soloE[i] + around(i, cfg[i]);
      if (es - spare > T * 12) continue;
      const after = es + around(i, next);
      if (after < spare || rnd() < Math.exp((spare - after) / T)) { cfg[i] = next; soloE[i] = es; }
    }
    let energy = 0;
    const hard: string[] = [];
    for (let i = 0; i < items.length; i++) {
      energy += soloE[i];
      for (let j = i + 1; j < items.length; j++) { energy += duo(i, cfg[i], j, cfg[j]); if (clash(cfg[i].geo, cfg[j].geo) > 0) hard.push(`${items[i].id}/${items[j].id}`); }
      const mine = hosts[cfg[i].host].id;
      for (const s of statics) if (s.id !== mine && clash(cfg[i].geo, s) > 0) hard.push(`${items[i].id}/${s.id}`);
      for (const r of roadSegs) if (r.a !== mine && r.b !== mine && clash(cfg[i].geo, r.geo) > 0) hard.push(`${items[i].id}/${r.a}-${r.b}`);
    }
    if (!best || hard.length < best.hard.length || (hard.length === best.hard.length && energy < best.energy)) best = { configs: cfg, energy, hard };
  }

  // where a second door faces a road node, some pockets open onto it too: a walk-through, or a choice of two ways in
  const found = best!.configs;
  let opened = 0;
  const order = items.map((_, i) => i).sort((x, y) => Math.abs(Math.sin(x * 12.9898 + t.seed)) - Math.abs(Math.sin(y * 12.9898 + t.seed)));
  order.forEach((i) => {
    const it = items[i];
    if (it.kind !== 'pocket' || opened >= 7 || it.id[0] === 'D') return;
    const c = found[i];
    const [lo, hi, least] = slotDepths(it.id);
    const options: { door: number; host: string; len: number }[] = [];
    for (const [door] of SHAPES[it.shape!].doors) {
      if (door === c.door) continue;
      const at = shapeDepths(it.shape!, [c.door, door]);
      const big = (SHAPES[it.shape!].big as Partial<Record<number, number[]>>)[it.notables]!.map((n) => at[n]);
      if (Math.min(...big) < lo || Math.max(...big) > hi || Math.max(...big) < least) continue;
      const [u, v] = SHAPES[it.shape!].nodes[door];
      const cs = Math.cos(c.turn) * c.scale, sn = Math.sin(c.turn) * c.scale;
      const p: Pt = [c.x + u * c.flip * cs - v * sn, c.y + u * c.flip * sn + v * cs];
      for (const h of hosts) {
        const len = hyp(h.p, p);
        if (h.id === hosts[c.host].id || h.id === DOOM[region] || len < 58 || len > 185) continue;
        const seg: Seg = [h.p[0], h.p[1], p[0], p[1]];
        const g = geoOf([], [seg], 'second');
        let ok = !statics.some((s) => s.id !== h.id && clash(g, s) > 0) && !found.some((o, j) => j !== i && clash(g, o.geo) > 0) && !roadSegs.some((r) => r.a !== h.id && r.b !== h.id && clash(g, r.geo) > 0);
        for (const [x, y, r] of c.geo.nodes) if (Math.hypot(x - p[0], y - p[1]) > 3 && ptSeg(x, y, seg) < r + 20) ok = false;
        for (const s of c.geo.segs) if (Math.hypot(s[0] - p[0], s[1] - p[1]) > 3 && Math.hypot(s[2] - p[0], s[3] - p[1]) > 3 && crosses(s, seg)) ok = false;
        for (const l of h.links) { const q = roads.nodes.get(l)?.p; if (q && Math.abs(wrap(Math.atan2(q[1] - h.p[1], q[0] - h.p[0]) - Math.atan2(p[1] - h.p[1], p[0] - h.p[0]))) < 0.7) ok = false; }
        if (ok) options.push({ door, host: h.id, len });
      }
    }
    if (!options.length) return;
    options.sort((a, b) => a.len - b.len);
    c.door2 = options[0].door;
    c.host2 = options[0].host;
    const [u, v] = SHAPES[it.shape!].nodes[c.door2];
    const cs = Math.cos(c.turn) * c.scale, sn = Math.sin(c.turn) * c.scale;
    const h = roads.nodes.get(c.host2)!.p;
    c.geo = geoOf(c.geo.nodes, [...c.geo.segs, [h[0], h[1], c.x + u * c.flip * cs - v * sn, c.y + u * c.flip * sn + v * cs]], c.geo.id);
    opened++;
  });
  return { items, configs: found, hosts, gate: { p: gate, host: gateHost.id }, energy: best!.energy, hard: best!.hard };
}

// ---------- baking ----------

const round = Math.round;
const turn = (p: Pt, a: number): Pt => [p[0] * Math.cos(a) - p[1] * Math.sin(a), p[0] * Math.sin(a) + p[1] * Math.cos(a)];
const landmarks: Record<string, Pt> = { class_exile: [0, 0] };
const roadNodes: string[] = [];
const roadLinks: string[] = [];
const pockets: Record<string, string[]> = {};
const spurs: string[] = [];
const done = new Set<string>();
const link = (a: string, b: string, c?: number[]) => roadLinks.push(`  [${[a, b].map((x) => `'${x}'`).join(', ')}${c ? `, ${c.map(round).join(', ')}` : ''}],`);

/**
 * Which land a road node is in. The Warrior's, Ranger's and Mage's regions are Strength, Dexterity and Intelligence all
 * through. A hybrid region's middle gives both its attributes, and its flanks belong to the land next door.
 */
function land(region: Region, p: Pt): string {
  const k = REGION_ORDER.indexOf(region);
  if (k % 2 === 0) return region;
  const [before, after] = [REGION_ORDER[k - 1], REGION_ORDER[(k + 1) % 6]];
  const a = deg(Math.atan2(p[1], p[0]));
  const half = Math.hypot(...p) < real(1100) ? 16 : 13;
  if (Math.abs(a) <= half) return region;
  return a < 0 ? before : after;
}

REGION_ORDER.forEach((region, k) => {
  const a = rad(ANGLE[region]);
  const spin = (p: Pt): Pt => { const q = turn(p, a); return [round(q[0]), round(q[1])]; };
  landmarks[`crossing_${region}`] = spin([R_CROSS, 0]);
  landmarks[`crossing_n${k}`] = spin(turn([R_CROSS, 0], rad(30)));
  landmarks[START[region]] = spin([R_START, 0]);
  const roads = buildRoads(region);
  const s = solve(region, roads);
  console.log(`${region}: ${roads.nodes.size} road nodes, energy ${s.energy.toFixed(1)}, ${s.hard.length} clashes ${s.hard.join(' ')}, ${s.configs.filter((c) => c.host2).length} second ways in`);
  // crossing_* and the stretch between the crossing and the start are road nodes too
  roadNodes.push(`  ['crossing_${region}', ${landmarks[`crossing_${region}`].join(', ')}, 'center', 'center'],`);
  const between = `t_${START[region]}_crossing_${region}_1`;
  roadNodes.push(`  ['${between}', ${spin([(R_CROSS + R_START) / 2, 0]).join(', ')}, 'center', 'center'],`);
  link('class_exile', `crossing_${region}`);
  link(`crossing_${region}`, between);
  link(between, START[region]);
  link(START[region], `${region}_hub`);
  const ringArc = (from: number): number[] => {
    const h = R_CROSS * (4 / 3) * Math.tan(rad(7.5));
    return [...turn([R_CROSS, h], a + rad(from)), ...turn([R_CROSS, -h], a + rad(from + 30))];
  };
  link(`crossing_${region}`, `crossing_n${k}`, ringArc(0));
  link(`crossing_n${k}`, `crossing_${REGION_ORDER[(k + 1) % 6]}`, ringArc(30));
  for (const n of roads.nodes.values()) {
    if (done.has(n.id)) continue;
    done.add(n.id);
    const owner = n.border ? REGION_ORDER.find((r) => n.id.startsWith(`border_${r}_`))! : region;
    // a border belongs to the plain land beside it
    const at = n.border ? REGION_ORDER[REGION_ORDER.indexOf(owner) % 2 === 0 ? REGION_ORDER.indexOf(owner) : (REGION_ORDER.indexOf(owner) + 1) % 6] : land(region, n.p);
    roadNodes.push(`  ['${n.id}', ${spin(n.p).join(', ')}, '${owner}', '${at}'],`);
  }
  for (const l of roads.links) link(l.a, l.b, [...turn([l.c[0], l.c[1]], a), ...turn([l.c[2], l.c[3]], a)]);
  landmarks[DOOM[region]] = spin(s.gate.p);
  spurs.push(`  ['${DOOM[region]}', '${s.gate.host}'],`);
  landmarks[FORBIDDEN_AXIS[region]] = spin([R_FORBIDDEN, 0]);
  spurs.push(`  ['${FORBIDDEN_AXIS[region]}', '${region}_rimC'],`);
  landmarks[FORBIDDEN_BORDER[region]] = spin(turn([R_FORBIDDEN, 0], rad(30)));
  spurs.push(`  ['${FORBIDDEN_BORDER[region]}', 'border_${region}_rim'],`);
  pockets[region] = [];
  s.items.forEach((it, i) => {
    const c = s.configs[i];
    const p = spin([c.x, c.y]);
    const host = s.hosts[c.host].id;
    if (it.kind !== 'pocket') {
      const id = it.kind === 'gateway' ? GATEWAY[region] : (KS_IDS[`${region}_${it.id}`] ?? `${region}_${it.id}`);
      landmarks[id] = p;
      spurs.push(`  ['${id}', '${host}'],`);
      return;
    }
    const face = round((((deg(c.turn) + ANGLE[region]) % 360) + 360) % 360);
    pockets[region].push(`    ${it.id}: ['${it.shape}', ${p.join(', ')}, ${face}, ${c.flip}, ${Number(c.scale.toFixed(2))}, ${c.door}, '${host}'${c.host2 ? `, ${c.door2}, '${c.host2}'` : ''}],`);
  });
});

const text = `import type { ClassRegion, TreeRegion } from './passiveTree';
import type { PocketShape } from './passiveTreeShapes';

/**
 * The character tree's layout, in absolute canvas coordinates (the Exile's start is 0,0). Baked by
 * scripts/tree-layout.ts; change that and run it again rather than editing this. Moving a road or renaming a road node
 * refunds saves whose allocation no longer joins up (settleTreeLayout).
 *
 * - LANDMARKS: starts, the crossing, keystones, Doomed Gates, Cosmic Gateways and Forbidden keystones.
 * - ROAD_NODES: [id, x, y, region, the land whose attributes it gives].
 * - ROAD_LINKS: [from, to, then the link's curve as two control points x1, y1, x2, y2].
 * - POCKETS: per region and slot, [shape, middle x, y, turned by degrees, mirrored, scale, the shape's node the road joins,
 *   the road node it joins], then the same two again where there's a second way in.
 * - SPURS: single nodes and the road node they hang off.
 */
export type PocketPlace = [shape: PocketShape, x: number, y: number, turn: number, flip: 1 | -1, scale: number, door: number, host: string, door2?: number, host2?: string];

export const LANDMARKS: Record<string, [x: number, y: number]> = {
${Object.entries(landmarks).map(([id, p]) => `  ${id}: [${p.join(', ')}],`).join('\n')}
};

export const ROAD_NODES: [id: string, x: number, y: number, region: TreeRegion, land: ClassRegion | 'center'][] = [
${roadNodes.join('\n')}
];

export const ROAD_LINKS: [from: string, to: string, x1?: number, y1?: number, x2?: number, y2?: number][] = [
${roadLinks.join('\n')}
];

export const POCKETS: Record<ClassRegion, Record<string, PocketPlace>> = {
${REGION_ORDER.map((r) => `  ${r}: {\n${pockets[r].join('\n')}\n  },`).join('\n')}
};

export const SPURS: [id: string, host: string][] = [
${spurs.join('\n')}
];
`;
writeFileSync(resolve(process.cwd(), process.env.OUT ?? 'src/data/passiveTreeLayout.ts'), text.replace(/-0\b(?!\.)/g, '0'));
