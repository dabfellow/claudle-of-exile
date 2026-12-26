// Moves the character tree's nodes about without changing the tree: npx vite-node scripts/tree-layout.ts [seconds] [seed]
//
// It reads src/data/passiveTreeLayout.ts, keeps every node, every link, every pocket's picture and the road node each thing
// hangs off, and writes new places for them. So nobody's points are ever touched by it.
//
// Roads are straight and mirrored: every region has a middle road and two limbs PHI either side of it, joined by straight
// sided rings. Pockets, keystones and gateways are then settled round the road nodes they hang off by a seeded search
// (simulated annealing) that keeps them clear of the roads and spreads them evenly. Same seed and time, near enough the same tree.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { LANDMARKS, POCKETS, ROAD_LINKS, ROAD_NODES, SPURS } from '../src/data/passiveTreeLayout';
import { PASSIVE_NODES } from '../src/data/passiveTree';
import { placePocket, SHAPES } from '../src/data/passiveTreeShapes';
import { REGION_ORDER, SLOT_NOTABLES } from '../src/data/tree/schema';

type Pt = [number, number];
type Region = (typeof REGION_ORDER)[number];
const args = process.argv.filter((a) => /^\d+$/.test(a)).map(Number);
const SECONDS = args[0] ?? 50;
let state = (args[1] ?? 7) >>> 0;
const rnd = () => {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const RAD = Math.PI / 180;
const ANGLE: Record<Region, number> = { str: -90, duelist: -30, dex: 30, shadow: 90, int: 150, templar: 210 };
const KIND: Record<Region, 'forked' | 'spine' | 'hourglass'> = { str: 'forked', duelist: 'spine', dex: 'hourglass', shadow: 'forked', int: 'spine', templar: 'hourglass' };

// ---------- roads ----------

const PHI = 16.5;
const R = { in: 1300, mid: 2140, rim: 3130, forbidden: 3640 };
const flat = Math.cos(PHI * RAD);
const edge = Math.cos((30 - PHI) * RAD);
/** Each junction's place in its region, as [degrees from the middle, radius]. */
const JOINTS: Record<(typeof KIND)[Region], Record<string, Pt>> = {
  forked: { hub: [0, 738], j1: [0, 860], x: [PHI, 1720], j0: [0, 1720 * flat] },
  spine: { hub: [0, 738], j1: [0, 980], midC: [0, R.mid * flat] },
  hourglass: { hub: [0, 738], j1: [0, 850], m1: [0, 1490], y: [PHI, 1640], midC: [0, R.mid * flat] },
};
const at = new Map<string, Pt>();
const polar = (deg: number, r: number): Pt => [r * Math.cos(deg * RAD), r * Math.sin(deg * RAD)];
for (const r of REGION_ORDER) {
  const joints: Record<string, Pt> = { ...JOINTS[KIND[r]], in: [PHI, R.in], mid: [PHI, R.mid], rim: [PHI, R.rim], rimC: [0, R.rim * flat] };
  for (const [name, [phi, rad]] of Object.entries(joints)) {
    if (!phi) at.set(`${r}_${name}`, polar(ANGLE[r], rad));
    else { at.set(`${r}_${name}R`, polar(ANGLE[r] + phi, rad)); at.set(`${r}_${name}L`, polar(ANGLE[r] - phi, rad)); }
  }
  for (const ring of ['in', 'mid', 'rim'] as const) at.set(`border_${r}_${ring}`, polar(ANGLE[r] + 30, R[ring] * edge));
}
for (const [id, p] of Object.entries(LANDMARKS)) if (/^(class|crossing)_/.test(id)) at.set(id, p);
for (const [id, x, y] of ROAD_NODES) if (/^(t_|crossing_)/.test(id)) at.set(id, [x, y]);
const adj = new Map<string, string[]>();
for (const [a, b] of ROAD_LINKS) { adj.set(a, [...(adj.get(a) ?? []), b]); adj.set(b, [...(adj.get(b) ?? []), a]); }
// the nodes between two junctions stand evenly along the straight line between them
for (const a of [...at.keys()]) for (const first of adj.get(a) ?? []) {
  const chain: string[] = [];
  let [prev, cur] = [a, first];
  while (/_road\d+$/.test(cur)) { chain.push(cur); [prev, cur] = [cur, adj.get(cur)!.find((x) => x !== prev)!]; }
  const [p, q] = [at.get(a)!, at.get(cur)!];
  chain.forEach((id, i) => { const f = (i + 1) / (chain.length + 1); at.set(id, [p[0] + (q[0] - p[0]) * f, p[1] + (q[1] - p[1]) * f]); });
}
for (const [id] of ROAD_NODES) if (!at.has(id)) throw new Error(`${id} has no place`);
const kindOf = new Map(PASSIVE_NODES.map((n) => [n.id, n.region === 'forbidden' ? 'forbidden' : n.kind]));
for (const [id, host] of SPURS) {
  const h = at.get(host)!;
  const d = Math.hypot(...h);
  if (kindOf.get(id) === 'forbidden') at.set(id, [(h[0] / d) * R.forbidden, (h[1] / d) * R.forbidden]);
  // a Doomed Gate stands square on to the rim, outside it, and its wheels hang off it
  if (kindOf.get(id) === 'doomed') at.set(id, [h[0] * (1 + 135 / d), h[1] * (1 + 135 / d)]);
}

// ---------- settling everything else ----------

/** nodes as x, y, r and segments as x1, y1, x2, y2, flat, for speed */
interface Geo { n: number[]; s: number[]; stems: number; x0: number; y0: number; x1: number; y1: number }
interface Item { id: string; region: Region; slot?: string; hosts: string[]; doors: number[]; r: number }
interface Place { x: number; y: number; turn: number; flip: 1 | -1; scale: number }
const SIZE: Record<string, number> = { keystone: 31, gateway: 32, doomed: 34, forbidden: 42 };

const items: Item[] = [];
const places: Place[] = [];
const old = new Map<string, Pt>([...ROAD_NODES.map(([id, x, y]) => [id, [x, y]] as [string, Pt]), ...Object.entries(LANDMARKS)]);
const moved = (host: string, x: number, y: number): Pt => { const [a, b] = [old.get(host)!, at.get(host)!]; return [b[0] + x - a[0], b[1] + y - a[1]]; };
for (const r of REGION_ORDER) for (const [slot, p] of Object.entries(POCKETS[r])) {
  const [, x, y, turn, flip, scale, door, host, door2, host2] = p;
  items.push({ id: `${r}_${slot}`, region: r, slot, hosts: host2 ? [host, host2] : [host], doors: host2 ? [door, door2!] : [door], r: 0 });
  const [q, w] = [moved(host, x, y), host2 ? moved(host2, x, y) : null];
  places.push({ x: w ? (q[0] + w[0]) / 2 : q[0], y: w ? (q[1] + w[1]) / 2 : q[1], turn, flip, scale });
}
for (const [id, host] of SPURS) {
  if (at.has(id)) continue;
  const [x, y] = moved(host, ...LANDMARKS[id]);
  items.push({ id, region: ROAD_NODES.find((n) => n[0] === host)![3] as Region, hosts: [host], doors: [], r: SIZE[kindOf.get(id)!] });
  places.push({ x, y, turn: 0, flip: 1, scale: 1 });
}

const boxed = (n: number[], s: number[], stems: number): Geo => {
  let [x0, y0, x1, y1] = [Infinity, Infinity, -Infinity, -Infinity];
  for (let i = 0; i < n.length; i += 3) { x0 = Math.min(x0, n[i] - n[i + 2]); x1 = Math.max(x1, n[i] + n[i + 2]); y0 = Math.min(y0, n[i + 1] - n[i + 2]); y1 = Math.max(y1, n[i + 1] + n[i + 2]); }
  for (let i = 0; i < s.length; i += 2) { x0 = Math.min(x0, s[i]); x1 = Math.max(x1, s[i]); y0 = Math.min(y0, s[i + 1]); y1 = Math.max(y1, s[i + 1]); }
  return { n, s, stems, x0, y0, x1, y1 };
};
function geo(it: Item, p: Place): Geo {
  const n: number[] = [];
  const s: number[] = [];
  if (!it.slot) {
    const h = at.get(it.hosts[0])!;
    return boxed([p.x, p.y, it.r], [h[0], h[1], p.x, p.y], 0);
  }
  const placed = placePocket(POCKETS[it.region][it.slot][0], SLOT_NOTABLES[it.slot as keyof typeof SLOT_NOTABLES] as 1 | 2 | 3, p.x, p.y, p.turn, p.flip, p.scale, it.doors);
  for (const q of placed.nodes) n.push(q.x, q.y, q.kind === 's' ? 11 : 17);
  for (const [a, b, c] of placed.links) {
    const [u, v] = [placed.nodes[a], placed.nodes[b]];
    if (!c) { s.push(u.x, u.y, v.x, v.y); continue; }
    let [px, py] = [u.x, u.y];
    for (let i = 1; i <= 4; i++) {
      const t = i / 4, w = 1 - t;
      const x = w ** 3 * u.x + 3 * w * w * t * c[0] + 3 * w * t * t * c[2] + t ** 3 * v.x;
      const y = w ** 3 * u.y + 3 * w * w * t * c[1] + 3 * w * t * t * c[3] + t ** 3 * v.y;
      s.push(px, py, x, y);
      [px, py] = [x, y];
    }
  }
  const stems = s.length;
  it.hosts.forEach((h, i) => { const q = placed.nodes[placed.doors[i]]; s.push(...at.get(h)!, q.x, q.y); });
  return boxed(n, s, stems);
}

const toSeg = (x: number, y: number, s: number[], i: number) => {
  const dx = s[i + 2] - s[i], dy = s[i + 3] - s[i + 1];
  const t = Math.max(0, Math.min(1, ((x - s[i]) * dx + (y - s[i + 1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - s[i] - t * dx, y - s[i + 1] - t * dy);
};
const side = (ax: number, ay: number, bx: number, by: number, x: number, y: number) => (bx - ax) * (y - ay) - (by - ay) * (x - ax);
const cross = (a: number[], i: number, b: number[], j: number) =>
  side(a[i], a[i + 1], a[i + 2], a[i + 3], b[j], b[j + 1]) * side(a[i], a[i + 1], a[i + 2], a[i + 3], b[j + 2], b[j + 3]) < 0
  && side(b[j], b[j + 1], b[j + 2], b[j + 3], a[i], a[i + 1]) * side(b[j], b[j + 1], b[j + 2], b[j + 3], a[i + 2], a[i + 3]) < 0;

const ROOM = 124; // how much empty space each thing would like round it
const TIGHT = 30; // and how little it must have
let hard = 0;
/** What it costs for a node's edge to be `gap` from something: a lot when it's tight, a little until it has room. */
function crowd(gap: number): number {
  if (gap >= ROOM) return 0;
  const soft = ((ROOM - gap) / ROOM) ** 2 * 0.42;
  if (gap >= TIGHT) return soft;
  hard++;
  return soft + 5 + ((TIGHT - gap) / TIGHT) * 9;
}
const touching = (a: number[], i: number, b: number[], j: number) => a[i] === b[j] && a[i + 1] === b[j + 1];
function clash(a: Geo, b: Geo): number {
  if (a.x0 - ROOM > b.x1 || b.x0 - ROOM > a.x1 || a.y0 - ROOM > b.y1 || b.y0 - ROOM > a.y1) return 0;
  let e = 0;
  for (let i = 0; i < a.n.length; i += 3) for (let j = 0; j < b.n.length; j += 3) e += crowd(Math.hypot(a.n[i] - b.n[j], a.n[i + 1] - b.n[j + 1]) - a.n[i + 2] - b.n[j + 2]);
  // a stem runs to a road node, so it may start on one
  for (let i = 0; i < a.n.length; i += 3) for (let j = 0; j < b.s.length; j += 4) if (!touching(a.n, i, b.s, j)) e += crowd(toSeg(a.n[i], a.n[i + 1], b.s, j) - a.n[i + 2]) * 0.6;
  for (let i = 0; i < b.n.length; i += 3) for (let j = 0; j < a.s.length; j += 4) if (!touching(b.n, i, a.s, j)) e += crowd(toSeg(b.n[i], b.n[i + 1], a.s, j) - b.n[i + 2]) * 0.6;
  for (let i = 0; i < a.s.length; i += 4) for (let j = 0; j < b.s.length; j += 4) if (cross(a.s, i, b.s, j)) { e += 16; hard++; }
  return e;
}

// what never moves
const fixed: Geo[] = [];
for (const [id, p] of at) fixed.push(boxed([Math.round(p[0]), Math.round(p[1]), SIZE[kindOf.get(id)!] ?? (id.startsWith('class_') ? 26 : 8)], [], 0));
for (const [id, p] of at) at.set(id, [Math.round(p[0]), Math.round(p[1])]);
for (const [a, b] of ROAD_LINKS) fixed.push(boxed([], [...at.get(a)!, ...at.get(b)!], 0));
for (const [id, host] of SPURS) if (at.has(id)) fixed.push(boxed([], [...at.get(host)!, ...at.get(id)!], 0));

/** What a thing's own place costs it: how its stem sits, which way up it is and whose land it's on. */
function self(it: Item, p: Place, g: Geo): number {
  let e = 0;
  it.hosts.forEach((_, i) => {
    const j = g.stems + i * 4;
    const [dx, dy] = [g.s[j + 2] - g.s[j], g.s[j + 3] - g.s[j + 1]];
    const len = Math.hypot(dx, dy);
    const [short, long] = it.slot ? [62, it.hosts.length > 1 ? 185 : 150] : [82, 118];
    if (len < short) e += ((short - len) / 12) ** 2;
    if (len > long) e += ((len - long) / 22) ** 2;
    if (!it.slot) return;
    // you walk in the way the picture's door faces
    const def = SHAPES[POCKETS[it.region][it.slot!][0]] as { doors: readonly (readonly [number, number])[] };
    const faces = def.doors.filter(([n]) => n === it.doors[i]).map(([, d]) => (p.flip === 1 ? d : 180 - d) + p.turn);
    const walk = Math.atan2(dy, dx) / RAD;
    if (faces.length) e += Math.min(...faces.map((f) => 1 - Math.cos((f - walk) * RAD))) * (it.hosts.length > 1 ? 1 : 2.4);
    for (let k = 0; k < g.stems; k += 4) if (!(g.s[k] === g.s[j + 2] && g.s[k + 1] === g.s[j + 3]) && !(g.s[k + 2] === g.s[j + 2] && g.s[k + 3] === g.s[j + 3]) && cross(g.s, j, g.s, k)) { e += 16; hard++; }
    for (let k = 0; k < g.n.length; k += 3) if (g.n[k] !== g.s[j + 2] || g.n[k + 1] !== g.s[j + 3]) { const d = toSeg(g.n[k], g.n[k + 1], g.s, j) - g.n[k + 2]; if (d < 24) { e += 4 + (24 - d) / 6; hard++; } }
  });
  e += ((1.15 - p.scale) / 0.12) ** 2 * 0.5;
  if (it.slot && 'upright' in SHAPES[POCKETS[it.region][it.slot][0]]) e += (1 - Math.cos(p.turn * RAD)) * 1.6;
  for (let i = 0; i < g.n.length; i += 3) {
    const a = Math.abs(((Math.atan2(g.n[i + 1], g.n[i]) / RAD - ANGLE[it.region] + 540) % 360) - 180);
    const over = Math.hypot(g.n[i], g.n[i + 1]) * Math.sin((a - 30) * RAD) + 30;
    if (a > 25 && over > 0) e += over / 25;
  }
  return e;
}

const geos = items.map((it, i) => geo(it, places[i]));
const shapeOf = (it: Item) => (it.slot ? POCKETS[it.region][it.slot][0] : null);
function cost(i: number, p: Place, g: Geo): number {
  let e = self(items[i], p, g);
  for (const f of fixed) e += clash(g, f);
  for (let j = 0; j < items.length; j++) {
    if (j === i) continue;
    e += clash(g, geos[j]);
    if (shapeOf(items[i]) && shapeOf(items[i]) === shapeOf(items[j])) { const d = Math.hypot(p.x - places[j].x, p.y - places[j].y); if (d < 350) { e += 6 + (350 - d) / 20; hard++; } }
  }
  return e;
}
const gauss = () => (rnd() + rnd() + rnd() - 1.5) * 1.4;
const began = Date.now();
let steps = 0;
for (let done = 0; done < 1; done = (Date.now() - began) / (SECONDS * 1000)) {
  const heat = 7 * (1 - done) ** 2 + 0.02;
  const reach = 0.12 + (1 - done);
  for (let n = 0; n < 400; n++, steps++) {
    const i = Math.floor(rnd() * items.length);
    const [it, p] = [items[i], places[i]];
    let q: Place = { ...p, x: p.x + gauss() * 60 * reach, y: p.y + gauss() * 60 * reach };
    const pick = rnd();
    const h = at.get(it.hosts[Math.floor(rnd() * it.hosts.length)])!;
    if (it.slot && pick < 0.25) q = { ...p, turn: p.turn + gauss() * 50 * reach };
    else if (it.slot && pick < 0.32) q = { ...p, scale: Math.max(0.94, Math.min(1.22, p.scale + gauss() * 0.08)) };
    else if (pick < 0.45) {
      // swing round the road node, turning as it goes
      const a = gauss() * 120 * reach;
      const [c, s] = [Math.cos(a * RAD), Math.sin(a * RAD)];
      q = { ...p, x: h[0] + (p.x - h[0]) * c - (p.y - h[1]) * s, y: h[1] + (p.x - h[0]) * s + (p.y - h[1]) * c, turn: p.turn + a };
    } else if (it.slot && pick < 0.52) {
      // over to the other side: mirrored in the line from the road node to its middle, or in place
      const a = Math.atan2(p.y - h[1], p.x - h[0]) / RAD;
      q = { ...p, flip: p.flip === 1 ? -1 : 1, turn: 2 * a - p.turn - 180 };
    } else if (it.slot && pick < 0.56) q = { ...p, turn: rnd() * 360 };
    q.x = Math.round(q.x); q.y = Math.round(q.y); q.turn = ((Math.round(q.turn) % 360) + 360) % 360; q.scale = Math.round(q.scale * 100) / 100;
    const g = geo(it, q);
    const d = cost(i, q, g) - cost(i, p, geos[i]);
    if (d < 0 || rnd() < Math.exp(-d / heat)) { places[i] = q; geos[i] = g; }
  }
}
hard = 0;
let total = 0;
const bad: string[] = [];
items.forEach((it, i) => { hard = 0; total += cost(i, places[i], geos[i]); if (hard) bad.push(`${it.id}:${hard}`); });
console.log(`${steps} steps, cost ${total.toFixed(0)}, ${bad.length} tight: ${bad.join(' ')}`);

// ---------- writing it down ----------

items.forEach((it, i) => { if (!it.slot) at.set(it.id, [places[i].x, places[i].y]); });
const spot = (id: string) => at.get(id)!.map((v) => Math.round(v) || 0).join(', ');
const q = (s: string) => `'${s}'`;
const file = resolve(process.cwd(), 'src/data/passiveTreeLayout.ts');
const head = readFileSync(file, 'utf8').replace(/\r\n/g, '\n').split('export const LANDMARKS')[0];
writeFileSync(resolve(process.cwd(), process.env.OUT ?? file), `${head}export const LANDMARKS: Record<string, [x: number, y: number]> = {
${Object.keys(LANDMARKS).map((id) => `  ${id}: [${spot(id)}],`).join('\n')}
};

export const ROAD_NODES: [id: string, x: number, y: number, region: TreeRegion, land: ClassRegion | 'center'][] = [
${ROAD_NODES.map(([id, , , region, land]) => `  [${q(id)}, ${spot(id)}, ${q(region)}, ${q(land)}],`).join('\n')}
];

export const ROAD_LINKS: [from: string, to: string, x1?: number, y1?: number, x2?: number, y2?: number][] = [
${ROAD_LINKS.map(([a, b, ...c]) => `  [${q(a)}, ${q(b)}${a.startsWith('crossing_') && b.startsWith('crossing_') ? `, ${c.join(', ')}` : ''}],`).join('\n')}
];

export const POCKETS: Record<ClassRegion, Record<string, PocketPlace>> = {
${REGION_ORDER.map((r) => `  ${r}: {\n${Object.entries(POCKETS[r]).map(([slot, was]) => { const p = places[items.findIndex((x) => x.id === `${r}_${slot}`)]; return `    ${slot}: [${q(was[0])}, ${p.x}, ${p.y}, ${p.turn}, ${p.flip}, ${p.scale}, ${was.slice(6).map((v) => (typeof v === 'string' ? q(v) : v)).join(', ')}],`; }).join('\n')}\n  },`).join('\n')}
};

export const SPURS: [id: string, host: string][] = [
${SPURS.map(([a, b]) => `  [${q(a)}, ${q(b)}],`).join('\n')}
];
`);
