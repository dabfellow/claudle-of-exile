import type { Rng } from './rng';
import type { DamageType, EncounterTravelStage, Ground, GroundKind, Minion, MonsterInstance, Movement } from './types';

/**
 * The battlefield (docs/GAME.md): a half-ring of pointy-top hexes around the player, who stands on the
 * bottom edge. Axial coordinates with the player at (0, 0); the field is every hex 1–4 steps away on the player's
 * row or above it. A hex's ring is its distance from the player: ring 1 is melee range, ring 4 the edge where
 * monsters walk in. Cells are numbered ring by ring, left to right, so cell 0 is the hex to the player's left.
 */
export interface Cell {
  q: number;
  r: number;
  ring: number;
  /** centre in hex units (a hex is √3 wide and 2 tall), the player at (0, 0) and up negative */
  x: number;
  y: number;
}

export const RINGS = 4;

const hexDistance = (q1: number, r1: number, q2: number, r2: number): number =>
  (Math.abs(q1 - q2) + Math.abs(r1 - r2) + Math.abs(q1 + r1 - q2 - r2)) / 2;

function buildCells(): Cell[] {
  const out: Cell[] = [];
  for (let r = -RINGS; r <= 0; r++)
    for (let q = -RINGS; q <= RINGS; q++) {
      const ring = hexDistance(q, r, 0, 0);
      if (ring >= 1 && ring <= RINGS) out.push({ q, r, ring, x: Math.sqrt(3) * (q + r / 2), y: 1.5 * r });
    }
  // left to right: the angle from the player, from 180° (left) down to 0° (right)
  const angle = (c: Cell) => Math.atan2(0 - c.y, c.x); // 0 - y, not -y: -0 would put the left hex at -180°
  return out.sort((a, b) => a.ring - b.ring || angle(b) - angle(a));
}

export const CELLS: Cell[] = buildCells();
const INDEX = new Map(CELLS.map((c, i) => [`${c.q},${c.r}`, i]));
const cellAt = (q: number, r: number): number => INDEX.get(`${q},${r}`) ?? -1;

/** the edge: every hex here is a spawn gate */
export const EDGE_CELLS: number[] = CELLS.flatMap((c, i) => (c.ring === RINGS ? [i] : []));
/** where a monster stands when nothing placed it (tests, old saves): melee range, up and to the left */
export const FRONT_CELL = 1;
/** bosses walk in through the top-centre gate and hold the middle of ring 2 */
export const BOSS_ENTRY = cellAt(2, -4);
export const BOSS_CELL = cellAt(1, -2);
export const BOSS_RING = 2;
/** how many rings out a monster's spell reaches; casters stop walking once they're this close */
export const MONSTER_RANGE = 3;
/** how long a melee monster takes to walk one hex */
export const MONSTER_STEP_MS = 1100;

/** How the player moves through an area: how fast the gates send monsters, and how crowded the field may get before they stop. */
export const MOVEMENT: Record<Movement, { name: string; spawnRate: number; maxField: number; desc: string }> = {
  flee: { name: 'Fleeing', spawnRate: 0.5, maxField: 3, desc: 'Keep encounters sparse; up to 3 ordinary enemies on the field.' },
  walk: { name: 'Walking', spawnRate: 1, maxField: Math.floor(CELLS.length / 2), desc: 'Walk toward encounters. Up to half the field occupied.' },
  run: { name: 'Sprinting', spawnRate: 1.5, maxField: CELLS.length, desc: '50% faster approach. More enemies can enter from all sides.' },
};
/** A pre-existing distant encounter closes faster once the last active enemy
 * falls: the hero walks toward it instead of waiting in an empty field. Fresh
 * packs and midfight arrivals retain their authored pace. Once an older pack
 * is being pursued by the hero it keeps this closing speed through contact. Fleeing never gets a boost. */
export function incomingApproachRate(pace:number,hasEnemies:boolean,totalDistance:number):number {
  return pace*(pace>=1&&!hasEnemies&&totalDistance>.34?3.5:1);
}
/** Logical approach and contact windows, independent of the rendered camera
 * or frame rate. Travel still consumes the existing encounter distance. */
export const ENCOUNTER_APPROACH_MS=3200;
export const ENCOUNTER_CONTACT_MS=450;
const ENCOUNTER_STAGES:readonly EncounterTravelStage[]=['travel','approach','contact'];
/** A stage advances monotonically over the lifetime of one reserved pack.
 * Changing pace or another pack becoming active may extend its ETA, but must
 * not make a visible approaching enemy retreat into an invisible stage. */
export function encounterTravelStage(
  incoming:{distance:number;totalDistance?:number;stage?:EncounterTravelStage},
  paceRate:number,hasEnemies:boolean,spawnEveryMs:number
):{stage:EncounterTravelStage;remainingMs:number}{
  const rate=incomingApproachRate(paceRate,hasEnemies,incoming.totalDistance??incoming.distance);
  const remainingMs=Math.max(0,incoming.distance)*Math.max(800,spawnEveryMs)/Math.max(Number.EPSILON,rate);
  const inferred=remainingMs<=ENCOUNTER_CONTACT_MS?2:remainingMs<=ENCOUNTER_APPROACH_MS?1:0;
  const saved=incoming.stage===undefined?-1:ENCOUNTER_STAGES.indexOf(incoming.stage);
  return {stage:ENCOUNTER_STAGES[Math.max(inferred,saved)],remainingMs};
}
/** Emergency flee loses the furthest monster this often. */
export const FLEE_SHAKE_MS = 1500;
/** auto-flee kicks in below this fraction of life and walks on again above the second */
export const AUTO_FLEE_AT = 0.35;
export const AUTO_FLEE_RESUME = 0.9;
/** fraction of max life and mana recovered per second once fleeing has shaken off every monster */
export const FLEE_BREATHER_REGEN = 0.1;
export const MOVEMENT_ORDER: Movement[] = ['walk', 'run', 'flee'];

export const cellRing = (i: number): number => CELLS[i]?.ring ?? 1;

const DIRECTIONS: [number, number][] = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];

/** The field cells sharing an edge with this one. */
export function neighbors(i: number): number[] {
  const c = CELLS[i];
  return DIRECTIONS.map(([dq, dr]) => cellAt(c.q + dq, c.r + dr)).filter((j) => j >= 0);
}

/** Steps between two cells (neighbours are 1 apart). */
export function cellDistance(a: number, b: number): number {
  const p = CELLS[a];
  const q = CELLS[b];
  return hexDistance(p.q, p.r, q.q, q.r);
}

/** Round a fractional axial position to the hex it falls in. */
function roundHex(q: number, r: number): [number, number] {
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  return [rq, rr];
}

/**
 * Where a hit lands, around the cell it's aimed at:
 * - target: just that cell
 * - splash: every cell within `radius` steps of it (slams, explosions)
 * - arc: the target's ring, the target and the cell either side (a sweep)
 * - beam: the straight line from the player through the target out to the edge (piercing)
 * - nova: every cell within `radius` rings of the player
 * - field: everything
 */
export type AreaShape = 'target' | 'splash' | 'arc' | 'beam' | 'nova' | 'field';

export function areaCells(shape: AreaShape, center: number, radius = shape === 'nova' ? 2 : 1): number[] {
  const all = CELLS.map((_, i) => i);
  const c = CELLS[center];
  switch (shape) {
    case 'target':
      return [center];
    case 'splash':
      return all.filter((i) => cellDistance(i, center) <= radius);
    case 'arc':
      return all.filter((i) => CELLS[i].ring === c.ring && cellDistance(i, center) <= 1);
    case 'beam': {
      // the target's direction, stretched to the edge, sampled once per ring (nudged so ties round the same way)
      const k = RINGS / c.ring;
      const out = new Set<number>();
      for (let step = 1; step <= RINGS; step++) {
        const t = step / RINGS;
        const [q, r] = roundHex(c.q * k * t + 1e-6, c.r * k * t + 2e-6);
        const j = cellAt(q, r);
        if (j >= 0) out.add(j);
      }
      return [...out];
    }
    case 'nova':
      return all.filter((i) => CELLS[i].ring <= radius);
    case 'field':
      return all;
  }
}

/** A chain: each hop goes to the nearest enemy not yet hit. */
export function chainFrom(first: MonsterInstance, others: MonsterInstance[], hops: number): MonsterInstance[] {
  const hit = [first];
  let left = others.filter((m) => m !== first);
  for (let i = 0; i < hops && left.length; i++) {
    const from = hit[hit.length - 1].cell;
    const next = left.reduce((best, m) => (cellDistance(from, m.cell) < cellDistance(from, best.cell) ? m : best));
    hit.push(next);
    left = left.filter((m) => m !== next);
  }
  return hit;
}

/** Ground hazards sit on a cell, or under the player when the cell is PLAYER_SPOT. */
export const PLAYER_SPOT = -1;
export const GROUND: Record<GroundKind, { name: string; type: DamageType; desc: string }> = {
  burning: { name: 'Burning ground', type: 'fire', desc: 'Deals fire damage over time.' },
  chilled: { name: 'Chilled ground', type: 'cold', desc: 'Deals cold damage over time and slows actions.' },
  frozen: { name: 'Frozen ground', type: 'cold', desc: 'Deals cold damage over time, slows actions by 40%, and Frostbite builds twice as fast.' },
  shocked: { name: 'Shocked ground', type: 'light', desc: 'Deals lightning damage over time; hits taken there deal 20% more.' },
  caustic: { name: 'Caustic ground', type: 'phys', desc: 'Deals physical damage over time.' },
  stormwater: { name: 'Storm-tossed water', type: 'light', desc: 'Deals lightning damage over time; your cooldowns run 40% slower.' },
  unholy: { name: 'Unholy ground', type: 'fire', desc: 'Deals damage over time of whichever element you resist least, and halves your flask healing and Life regeneration.' },
};
/** `rime`: monsters of the high peaks (Act 4), whose cold ground is Frozen. */
export const groundFor = (type: DamageType, rime = false): GroundKind =>
  type === 'fire' ? 'burning' : type === 'cold' ? (rime ? 'frozen' : 'chilled') : type === 'light' ? 'shocked' : 'caustic';
/** What a monster leaves under the player: its own kind of ground if it has one, or what this element leaves behind. */
export const monsterGround = (m: { groundKind?: GroundKind; rime?: boolean }, type: DamageType): GroundKind => m.groundKind ?? groundFor(type, m.rime);
/** standing on shocked ground: hits there deal this much more */
export const SHOCKED_GROUND_TAKEN = 1.2;
/** standing in storm-tossed water: cooldowns run at this rate */
export const STORMWATER_COOLDOWN = 0.6;
/** standing on unholy ground: flask healing and Life regeneration work at this rate */
export const UNHOLY_RECOVERY = 0.5;
/** standing on chilled ground: actions take this much longer */
export const CHILLED_GROUND_SLOW = 0.75;
/** standing on frozen ground: the same, harder */
export const FROZEN_GROUND_SLOW = 0.6;
/** A hazard under the player burns out this much faster during emergency flee or certain skills. */
export const STEP_OUT_RATE = 2;

/** Lay ground on a cell: one patch per kind per cell, keeping the stronger burn and the longer timer. */
export function layGround(ground: Ground[], cell: number, kind: GroundKind, dps: number, durationMs: number, sourceUid?: number): void {
  const same = ground.find((g) => g.cell === cell && g.kind === kind);
  if (!same) ground.push({ cell, kind, dps, remainingMs: durationMs, durationMs, sourceUid });
  else {
    if (dps >= same.dps) {
      same.dps = dps;
      same.sourceUid = sourceUid;
    }
    if (durationMs > same.remainingMs) same.remainingMs = same.durationMs = durationMs;
  }
}

/** The kinds of hazard under the player right now. */
export function groundUnderPlayer(ground: Ground[]): Set<GroundKind> {
  return new Set(ground.filter((g) => g.cell === PLAYER_SPOT).map((g) => g.kind));
}

/** Leave whatever is under the player behind. The player's own ground, out on the cells, stays. */
export function stepOutOfGround(ground: Ground[]): Ground[] {
  return ground.filter((g) => g.cell !== PLAYER_SPOT);
}

/** Anything that takes up a hex: monsters and the player's minions. */
type Body = { cell: number; life: number; dead?: boolean };

function occupied(bodies: Body[]): Set<number> {
  return new Set(bodies.filter((m) => m.life > 0 && !m.dead).map((m) => m.cell));
}

/** How far a cell sits from the straight line out from the player (pixel distance from the player), for "head straight in". */
const fromPlayer = (i: number): number => Math.hypot(CELLS[i].x, CELLS[i].y);

/** Free cells one ring closer to the player than this one, straightest first. */
function freeInward(i: number, taken: Set<number>): number[] {
  return neighbors(i)
    .filter((j) => cellRing(j) === cellRing(i) - 1 && !taken.has(j))
    .sort((a, b) => fromPlayer(a) - fromPlayer(b));
}

/** War Cry's shove: melee-range monsters are pushed one ring outward and have to walk in again. */
export function knockBack(monsters: MonsterInstance[], minions: Minion[] = []): number {
  let moved = 0;
  for (const m of monsters) {
    if (m.life <= 0 || m.isBoss || cellRing(m.cell) !== 1) continue;
    const taken = occupied([...monsters, ...minions]);
    const c = CELLS[m.cell];
    // straight away from the player: nearest to the point twice as far out
    const back = neighbors(m.cell)
      .filter((j) => cellRing(j) === 2 && !taken.has(j))
      .sort((a, b) => Math.hypot(CELLS[a].x - 2 * c.x, CELLS[a].y - 2 * c.y) - Math.hypot(CELLS[b].x - 2 * c.x, CELLS[b].y - 2 * c.y));
    if (!back.length) continue;
    m.cell = back[0];
    m.stepMs = m.moveMs;
    moved++;
  }
  return moved;
}

/** Melee monsters have to reach ring 1 to swing; casters reach a few rings; bosses reach from anywhere. */
export function inReach(m: MonsterInstance): boolean {
  if (m.isBoss) return true;
  return cellRing(m.cell) <= (m.attackKind === 'spell' ? MONSTER_RANGE : 1);
}

/** Still on its way: melee to ring 1, casters to their range, bosses to the middle of the field. */
function walking(m: MonsterInstance): boolean {
  if (m.martyr || m.weakPoint || m.choir) return false;
  return m.isBoss ? cellRing(m.cell) > BOSS_RING : !inReach(m);
}

/** Next to a minion: anything but a boss stops walking and fights it, so minions hold a line out on the field. */
function engaged(m: MonsterInstance, minions: Minion[]): boolean {
  return !m.isBoss && minions.some((x) => x.life > 0 && cellDistance(x.cell, m.cell) === 1);
}

/** Free edge cells (gates), and free cells nearest a spot, for monsters arriving or being called in. */
export function freeEdge(bodies: Body[]): number[] {
  const taken = occupied(bodies);
  return EDGE_CELLS.filter((i) => !taken.has(i));
}

export function freeNear(bodies: Body[], cell: number, rng?: Rng): number[] {
  const taken = occupied(bodies);
  const jitter = CELLS.map(() => rng?.next() ?? 0);
  return CELLS.map((_, i) => i)
    .filter((i) => !taken.has(i))
    .sort((a, b) => cellDistance(a, cell) - cellDistance(b, cell) || jitter[a] - jitter[b]);
}

/**
 * Monsters walk toward the player one hex at a time, taking the straightest free hex a ring closer and stepping
 * around hazards when they can. With nothing free ahead, a melee monster slides sideways to a hex that has a way in
 * (around casters and the crowd), or waits: the swarm queues in ring 2.
 */
export function advanceMonsters(monsters: MonsterInstance[], dt: number, hazards: Set<number> = new Set(), minions: Minion[] = []): void {
  const walkers = monsters.filter((m) => m.life > 0 && !m.dead && walking(m)).sort((a, b) => cellRing(a.cell) - cellRing(b.cell));
  for (const m of walkers) {
    if (m.stunMs > 0 || m.frozenMs > 0 || engaged(m, minions)) continue;
    m.stepMs -= (m.chillMs > 0 ? dt / 2 : dt) * (1 - (m.curse?.slow ?? 0) / 100);
    if (m.stepMs > 0) continue;
    m.stepMs = m.moveMs;
    const taken = occupied([...monsters, ...minions]);
    const ahead = freeInward(m.cell, taken).sort((a, b) => Number(hazards.has(a)) - Number(hazards.has(b)));
    if (ahead.length) {
      m.cell = ahead[0];
      continue;
    }
    if (m.isBoss) continue;
    taken.delete(m.cell);
    const around = neighbors(m.cell).filter((j) => cellRing(j) === cellRing(m.cell) && !taken.has(j) && !hazards.has(j) && freeInward(j, taken).length);
    if (around.length) m.cell = around.sort((a, b) => fromPlayer(a) - fromPlayer(b))[0];
  }
}

/** A clear way in: from the monster, free hexes one ring closer each step, down to `range`. */
export function reachable(monsters: MonsterInstance[], m: MonsterInstance, range: number): boolean {
  const taken = occupied(monsters);
  taken.delete(m.cell);
  let at = m.cell;
  while (cellRing(at) > range) {
    const next = freeInward(at, taken)[0];
    if (next === undefined) return false;
    at = next;
  }
  return true;
}

/**
 * Closing in: the player runs at a monster, so it ends up one ring closer. Returns false when the way is blocked.
 * Your own minions never block you: one in the way trades places with the monster, which is why `reachable` ignores them.
 */
export function pullCloser(monsters: MonsterInstance[], m: MonsterInstance, minions: Minion[] = []): boolean {
  const taken = occupied(monsters);
  const next = freeInward(m.cell, taken)[0];
  if (next === undefined) return false;
  const ally = minions.find((x) => x.life > 0 && x.cell === next);
  if (ally) ally.cell = m.cell;
  m.cell = next;
  return true;
}

// ---------- minions (docs/GAME.md) ----------

/** The most minions on the field at once, from every gem together. */
export const MINION_CAP = 6;
/** Minions walk no further out than this, so they don't stand on a gate. */
export const MINION_LEASH = 3;
/** Where minions go back to between packs. */
export const MINION_HOME_RING = 2;
export const MINION_STEP_MS = 700;

/** Free cells to call a minion onto: fighters out in front near the target, the rest close to the player. */
export function minionCells(bodies: Body[], near: number, ranged: boolean, rng?: Rng): number[] {
  const rings = ranged ? [1, 2] : [2, 1];
  return freeNear(bodies, near, rng)
    .filter((i) => rings.includes(cellRing(i)))
    .sort((a, b) => rings.indexOf(cellRing(a)) - rings.indexOf(cellRing(b)));
}

/** Who a minion goes for: the player's clicked target if it can hit it, else martyrs first, else the nearest. Weak points are only for aimed blows, and chains stop everything. */
export function minionTarget(x: Minion, monsters: MonsterInstance[], lockedUid?: number): MonsterInstance | undefined {
  const locked = monsters.find((m) => m.uid === lockedUid && m.life > 0 && !m.dead && !m.chained);
  if (locked && cellDistance(x.cell, locked.cell) <= x.reach) return locked;
  const open = monsters.filter((m) => m.life > 0 && !m.dead && !m.weakPoint && !m.chained);
  return open.sort((a, b) => Number(!a.martyr) - Number(!b.martyr) || cellDistance(x.cell, a.cell) - cellDistance(x.cell, b.cell) || a.uid - b.uid)[0];
}

/** A step toward a cell over free hexes, staying on the leash. */
function stepToward(x: Minion, to: number, taken: Set<number>): number | undefined {
  const here = cellDistance(x.cell, to);
  return neighbors(x.cell)
    .filter((j) => !taken.has(j) && cellRing(j) <= MINION_LEASH && cellDistance(j, to) < here)
    .sort((a, b) => cellDistance(a, to) - cellDistance(b, to) || fromPlayer(a) - fromPlayer(b))[0];
}

/** Minions walk into reach of their target, or home to ring 2 once the field is clear. */
export function advanceMinions(minions: Minion[], monsters: MonsterInstance[], dt: number, lockedUid?: number): void {
  for (const x of minions) {
    x.stepMs -= dt;
    if (x.stepMs > 0 || x.life <= 0) continue;
    x.stepMs = MINION_STEP_MS;
    const target = minionTarget(x, monsters, lockedUid);
    if (target ? cellDistance(x.cell, target.cell) <= x.reach : cellRing(x.cell) === MINION_HOME_RING) continue;
    const taken = occupied([...monsters, ...minions]);
    const to = target?.cell ?? CELLS.map((_, i) => i).filter((i) => cellRing(i) === MINION_HOME_RING && !taken.has(i)).sort((a, b) => cellDistance(a, x.cell) - cellDistance(b, x.cell))[0];
    if (to === undefined) continue;
    x.cell = stepToward(x, to, taken) ?? x.cell;
  }
}

/** The minion a monster swings at instead of the player: a taunter it can reach, else one beside it. A melee monster already on you stays on you. */
export function minionInWay(m: MonsterInstance, minions: Minion[]): Minion | undefined {
  const up = minions.filter((x) => x.life > 0);
  const reach = m.isBoss || m.attackKind === 'spell' ? MONSTER_RANGE : 1;
  const taunter = up.find((x) => x.taunts && cellDistance(x.cell, m.cell) <= reach);
  if (taunter) return taunter;
  if (!m.isBoss && m.attackKind !== 'spell' && cellRing(m.cell) === 1) return undefined;
  return up.find((x) => cellDistance(x.cell, m.cell) === 1);
}

/** A drifting storm moves a step toward whatever's nearest its centre. */
export function driftCell(center: number, monsters: MonsterInstance[]): number {
  const open = monsters.filter((m) => m.life > 0 && !m.dead && !m.chained && !m.martyr && !m.weakPoint);
  const near = open.sort((a, b) => cellDistance(center, a.cell) - cellDistance(center, b.cell) || a.uid - b.uid)[0];
  if (!near || near.cell === center) return center;
  return neighbors(center).sort((a, b) => cellDistance(a, near.cell) - cellDistance(b, near.cell))[0];
}

/** A whirlpool draws what's in it a step toward its centre, onto a free hex. */
export function drawIn(monsters: MonsterInstance[], minions: Minion[], cells: number[], center: number): void {
  const inside = new Set(cells);
  for (const m of monsters) {
    if (m.life <= 0 || m.dead || m.isBoss || m.martyr || m.weakPoint || m.choir || !inside.has(m.cell) || m.cell === center) continue;
    const taken = occupied([...monsters, ...minions]);
    const next = neighbors(m.cell).find((j) => inside.has(j) && !taken.has(j) && cellDistance(j, center) < cellDistance(m.cell, center));
    if (next !== undefined) m.cell = next;
  }
}
