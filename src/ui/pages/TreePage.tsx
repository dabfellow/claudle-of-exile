import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type MouseEvent as ReactMouseEvent, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import {
  ASCENDANCY_NODE_BY_ID,
  ascendanciesOf,
  SWITCH_MATERIAL_COST,
  TRIALS,
  type AscendancyDef,
  type AscendancyId,
  type AscendancyNode,
} from '../../data/ascendancies';
import { classDef } from '../../data/classes';
import { CLASS_SECTORS, PASSIVE_BY_ID, PASSIVE_NODES, REGION_NAMES, type PassiveNode, type TreeRegion } from '../../data/passiveTree';
import { SKILL_TREE_BY_ID, SKILL_TREE_NODES, SKILL_TREE_START, type SkillTreeNode } from '../../data/skillTree';
import { SKILLS } from '../../data/skills';
import { describeStats } from '../../data/statText';
import {
  allocateAscNode,
  ascendancyPointsLeft,
  ascNodeReason,
  canAscend,
  chooseAscendancy,
  chooseReason,
  currentAscendancy,
  refundAscNode,
  refundAscReason,
  switchAscendancy,
  switchCost,
  switchReason,
} from '../../engine/ascendancy';
import { ruleLockReason } from '../../engine/automation';
import { isClassic } from '../../engine/challenge';
import { isProfileUnlocked, normalizeProfileId, savePassiveProfile, switchPassiveProfile } from '../../engine/treeProfiles';
import {
  allocate,
  allocateReason,
  changeMastery,
  isCosmicGateway,
  isDoomed,
  pairedGateway,
  passiveNodeCost,
  passiveRoute,
  pointsLeft,
  refund,
  refundReason,
  routeCost,
  settlePassivePoints,
  startNode,
  forbiddenTaken,
} from '../../engine/passives';
import { forbiddenAllowance } from '../../engine/pinnacles';
import { allocateSkillNode, refundSkillNode, refundSkillNodeReason, skillNodeReason, skillPointsLeft, skillTreePoints } from '../../engine/skillTree';
import { deriveStats, passiveStats, type Derived } from '../../engine/stats';
import type { GameState, NovaRelease, SkillId, TreeProfile, TargetOrder, TargetPriority } from '../../engine/types';
import { game, useGame } from '../../game';
import { GameIcon, MatIcon } from '../components/common';
import { placeArt } from '../places/art';
import { PictureTabs } from '../places/Bench';
import { heroArt } from '../places/heroes';
import { PocketShape } from '../components/tree/PocketShape';
import { RoadShape, isRoad } from '../components/tree/RoadShape';
import { searchStops, searchTree } from '../components/tree/search';
import { TreeSearch } from '../components/tree/TreeSearch';
import { boundedTreeView, type TreeBounds, type TreeView as View } from '../treeView';
import { ORDERS, PRIORITIES } from './CombatPage';
import './tree.css';

const REGION_COLOR: Record<TreeRegion, string> = {
  str: '#d0574a',
  dex: '#5fbf6a',
  int: '#5f8de0',
  duelist: '#d39a4a',
  shadow: '#5fb8b0',
  templar: '#c98fd6',
  center: '#c9b37a',
  forbidden: '#ff3d6e',
};

const BRANCH_COLOR: Record<string, string> = {
  core: '#d2a659',
  mining: '#c8743f',
  woodcutting: '#6fae4a',
  harvesting: '#d9b84a',
  thieving: '#c9a35a',
  archaeology: '#b0784a',
  gemcutting: '#4fc1a6',
  smelting: '#d07a3a',
  smithing: '#b8b8c8',
  woodcrafting: '#9c7a4c',
  alchemy: '#9b6dde',
  astrology: '#a9b8ff',
  cartography: '#8a7ad8',
  bridge: '#e2c078',
};

// ---------- a pannable, zoomable tree canvas shared by both trees ----------

interface CanvasNode {
  id: string;
  x: number;
  y: number;
  links: string[];
  /** curved links: linked id -> control points [x1, y1, x2, y2] leaving this node */
  curves?: Record<string, [number, number, number, number]>;
}

interface CanvasLabel {
  text: string;
  x: number;
  y: number;
  color: string;
  size?: number;
  /** drawn as a badge instead of a word, where words would be too small */
  icon?: string;
}

function TreeCanvas<N extends CanvasNode>({
  nodes,
  byId,
  size,
  version,
  focus,
  maxZoom = 2.6,
  minZoom = 0.4,
  isOn,
  canTake,
  matches,
  areaNames,
  overlay,
  goTo,
  linkClass,
  renderNode,
  tip,
  onClick,
  labels,
  names,
  tutId,
  backdrop,
  selectedId,
  selection,
  interactionHint,
  pending,
}: {
  nodes: N[];
  byId: Record<string, N>;
  size: number;
  /** changes whenever anything drawn changes; the node layer is only rebuilt then */
  version: string;
  /** where the view opens and what "Home" returns to */
  focus?: View;
  maxZoom?: number;
  minZoom?: number;
  isOn: (id: string) => boolean;
  canTake: (id: string) => boolean;
  /** highlighted nodes; the rest dim. Keep the same set between renders, as a new one rebuilds the node layer */
  matches: Set<string> | null;
  /** small names drawn in tree units, shown from mid zoom up */
  areaNames?: CanvasLabel[];
  /** drawn over the tree, outside the panning picture */
  overlay?: (fullscreen: boolean) => ReactNode;
  /** move the view to a node and ring it; a new `n` moves it again */
  goTo?: { id: string; n: number } | null;
  /** extra class for a link that isn't taken, for telling kinds of link apart */
  linkClass?: (a: N, b: N) => string;
  renderNode: (n: N, on: boolean, can: boolean) => ReactNode;
  tip: (n: N) => ReactNode;
  onClick: (n: N) => void;
  labels?: CanvasLabel[];
  /** labels that only show once zoomed in (node names) */
  names?: CanvasLabel[];
  /** tutorial highlight id for a node, if any */
  tutId?: (id: string) => string | undefined;
  /** a picture drawn behind the tree, in tree coordinates, so it pans and zooms with the map */
  backdrop?: { href: string; x: number; y: number; width: number; height: number };
  /** persistently highlighted node, used by touch-friendly inspection */
  selectedId?: string | null;
  /** persistent details/actions for the selected node */
  selection?: ReactNode;
  interactionHint?: string;
  /** nodes lined up to buy but not yet confirmed; include them in `version` */
  pending?: Set<string>;
}) {
  const contentBounds = useMemo<TreeBounds>(() => {
    if (!nodes.length) return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
    const edge = 100;
    return {
      minX: Math.min(...nodes.map((n) => n.x)) - edge,
      maxX: Math.max(...nodes.map((n) => n.x)) + edge,
      minY: Math.min(...nodes.map((n) => n.y)) - edge,
      maxY: Math.max(...nodes.map((n) => n.y)) + edge,
    };
  }, [nodes]);
  const boundView = (next: View) => boundedTreeView(next, size, contentBounds);
  const home = boundView(focus ?? { x: 0, y: 0, k: 1 });
  const [view, setView] = useState<View>(home);
  const viewRef = useRef<View>(home);
  viewRef.current = view;

  const [hover, setHover] = useState<{ id: string; x: number; y: number } | null>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const drag = useRef<{ startX: number; startY: number; vx: number; vy: number; k: number; moved: boolean; unit: number; pageOverflowY: number } | null>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const contentG = useRef<SVGGElement>(null);
  const rafId = useRef<number | null>(null);
  const wheelCommitTimer = useRef<number | null>(null);

  const touched = useRef(false);
  /** Nodes are small on a phone, so a tap that lands beside one counts as a tap on the nearest. */
  const tapNearest = (e: ReactMouseEvent) => {
    if (drag.current?.moved || (e.target as HTMLElement).closest('.tree-controls, .tree-selection-panel, .tree-overlay, .tree-badge, foreignObject')) return;
    const r = wrap.current?.getBoundingClientRect();
    if (!r) return;
    const u = size / Math.min(r.width, r.height);
    const v = viewRef.current;
    const x = ((e.clientX - r.left - r.width / 2) * u) / v.k - v.x;
    const y = ((e.clientY - r.top - r.height / 2) * u) / v.k - v.y;
    let best: N | null = null;
    let bestDist = ((touched.current ? 24 : 6) * u) / v.k;
    for (const n of nodes) {
      const d = Math.hypot(n.x - x, n.y - y);
      if (d < bestDist) {
        best = n;
        bestDist = d;
      }
    }
    if (best) clickRef.current(best);
  };

  const clickRef = useRef(onClick);
  clickRef.current = onClick;
  const clamp = (k: number) => Math.min(maxZoom, Math.max(minZoom, k));

  // Keyboard: the canvas takes focus, arrow keys move a cursor from node to node, Enter acts like a click
  const [kbId, setKbId] = useState<string | null>(null);
  const [kbActive, setKbActive] = useState(false);
  const kbNode = kbId ? byId[kbId] : undefined;
  const describeNode = (n: N): string => {
    const info = n as unknown as { name?: string; kind?: string };
    const state = isOn(n.id) ? 'taken' : canTake(n.id) ? 'available' : 'locked';
    return `${info.name ?? n.id}${info.kind ? `, ${info.kind}` : ''}, ${state}`;
  };
  /** the nearest node roughly in a direction, preferring one the cursor's node is joined to */
  const nodeToward = (from: N, dx: number, dy: number): N | null => {
    let best: N | null = null;
    let bestScore = Infinity;
    for (const n of nodes) {
      if (n.id === from.id) continue;
      const vx = n.x - from.x;
      const vy = n.y - from.y;
      const dist = Math.hypot(vx, vy);
      if (!dist) continue;
      const along = (vx * dx + vy * dy) / dist;
      if (along < 0.5) continue; // within about 60 degrees of the key's direction
      const score = dist * (2 - along) * (from.links.includes(n.id) ? 0.4 : 1);
      if (score < bestScore) {
        best = n;
        bestScore = score;
      }
    }
    return best;
  };
  const keepInView = (n: N) => {
    const v = viewRef.current;
    const limit = (size / 2) * 0.75;
    if (Math.abs(v.k * (n.x + v.x)) <= limit && Math.abs(v.k * (n.y + v.y)) <= limit) return;
    const next = boundView({ x: -n.x, y: -n.y, k: v.k });
    viewRef.current = next;
    setView(next);
  };
  const startingNode = (): N | null => {
    if (selectedId && byId[selectedId]) return byId[selectedId];
    const v = viewRef.current;
    let best: N | null = null;
    let bestDist = Infinity;
    for (const n of nodes) {
      const d = Math.hypot(n.x + v.x, n.y + v.y);
      if (d < bestDist) {
        best = n;
        bestDist = d;
      }
    }
    return best;
  };
  const onTreeKey = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    if (e.target !== e.currentTarget || e.altKey || e.ctrlKey || e.metaKey) return;
    const arrows: Record<string, [number, number]> = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
    const arrow = arrows[e.key];
    if (arrow) {
      e.preventDefault();
      const from = kbNode ?? startingNode();
      if (!from) return;
      const to = kbNode ? nodeToward(from, arrow[0], arrow[1]) ?? from : from;
      setKbId(to.id);
      keepInView(to);
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      const n = kbNode ?? startingNode();
      if (n) {
        setKbId(n.id);
        clickRef.current(n);
      }
    } else if (e.key === '+' || e.key === '=') {
      e.preventDefault();
      zoomAt(1.25);
    } else if (e.key === '-' || e.key === '_') {
      e.preventDefault();
      zoomAt(1 / 1.25);
    } else if (e.key === 'Home') {
      e.preventDefault();
      viewRef.current = home;
      setView(home);
    }
  };

  // Escape key exits fullscreen
  useEffect(() => {
    if (!isFullscreen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setIsFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isFullscreen]);

  /** zoom by `f`, keeping the point under the cursor (or the centre) still */
  const zoomAt = (f: number, clientX?: number, clientY?: number) => {
    const cur = viewRef.current;
    const k = clamp(cur.k * f);
    const r = wrap.current?.getBoundingClientRect();
    if (!r || clientX === undefined || clientY === undefined) {
      const next = boundView({ ...cur, k });
      viewRef.current = next;
      setView(next);
      return;
    }
    const unit = size / Math.min(r.width, r.height);
    const cx = (clientX - r.left - r.width / 2) * unit;
    const cy = (clientY - r.top - r.height / 2) * unit;
    const next = boundView({ x: cur.x + cx / k - cx / cur.k, y: cur.y + cy / k - cy / cur.k, k });
    viewRef.current = next;
    setView(next);
  };

  // Two-finger pinch on touch screens: zoom by the change in finger spread, around the point between them,
  // and pan with that point, drawn once per frame like the wheel and drag
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; cx: number; cy: number; view: View; unit: number; left: number; top: number; w: number; h: number } | null>(null);
  const pinchRaf = useRef<number | null>(null);
  const twoFingers = () => {
    const [a, b] = [...pointers.current.values()];
    return { dist: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  };
  const startPinch = (r: DOMRect) => {
    const f = twoFingers();
    const unit = size / Math.min(r.width, r.height);
    pinch.current = { dist: f.dist, cx: f.x, cy: f.y, view: { ...viewRef.current }, unit, left: r.left, top: r.top, w: r.width, h: r.height };
    // the first finger's drag is over, and must not turn into a click when it lifts
    if (drag.current) drag.current.moved = true;
    else drag.current = { startX: f.x, startY: f.y, vx: viewRef.current.x, vy: viewRef.current.y, k: viewRef.current.k, moved: true, unit, pageOverflowY: 0 };
    setHover(null);
    wrap.current?.classList.add('is-zooming');
  };
  const movePinch = () => {
    const p = pinch.current;
    if (!p || pointers.current.size < 2) return;
    const f = twoFingers();
    const k = clamp(p.view.k * (f.dist / p.dist));
    // the tree point that was under the fingers' midpoint stays under it
    const c0x = (p.cx - p.left - p.w / 2) * p.unit;
    const c0y = (p.cy - p.top - p.h / 2) * p.unit;
    const c1x = (f.x - p.left - p.w / 2) * p.unit;
    const c1y = (f.y - p.top - p.h / 2) * p.unit;
    viewRef.current = boundView({ x: p.view.x + c1x / k - c0x / p.view.k, y: p.view.y + c1y / k - c0y / p.view.k, k });
    if (pinchRaf.current == null) {
      pinchRaf.current = requestAnimationFrame(() => {
        pinchRaf.current = null;
        setView({ ...viewRef.current });
      });
    }
  };
  const endPinch = () => {
    if (pointers.current.size >= 2) return;
    pinch.current = null;
    if (pinchRaf.current != null) cancelAnimationFrame(pinchRaf.current);
    pinchRaf.current = null;
    wrap.current?.classList.remove('is-zooming');
    setView({ ...viewRef.current });
    // a finger still down carries on as a drag from where it is now, without a jump
    const rest = [...pointers.current.values()][0];
    if (rest && drag.current) Object.assign(drag.current, { startX: rest.x, startY: rest.y, vx: viewRef.current.x, vy: viewRef.current.y, k: viewRef.current.k, moved: true, pageOverflowY: 0 });
    else setTimeout(() => { drag.current = null; }, 0);
  };
  useEffect(() => () => { if (pinchRaf.current != null) cancelAnimationFrame(pinchRaf.current); }, []);

  // Native wheel listener on the canvas wrapper with rAF throttle
  useEffect(() => {
    const el = wrap.current;
    if (!el) return;

    let wheelRaf: number | null = null;
    let pendingK: number | null = null;
    let pendingX: number | null = null;
    let pendingY: number | null = null;

    /** zoom by `factor` around a screen point, batched into one render per frame */
    const zoomBy = (factor: number, clientX: number, clientY: number) => {
      const r = el.getBoundingClientRect();
      const unit = size / Math.min(r.width, r.height);

      const curK = pendingK ?? viewRef.current.k;
      const curX = pendingX ?? viewRef.current.x;
      const curY = pendingY ?? viewRef.current.y;

      const nextK = clamp(curK * factor);
      const cx = (clientX - r.left - r.width / 2) * unit;
      const cy = (clientY - r.top - r.height / 2) * unit;
      const next = boundView({ x: curX + cx / nextK - cx / curK, y: curY + cy / nextK - cy / curK, k: nextK });

      pendingK = next.k;
      pendingX = next.x;
      pendingY = next.y;
      viewRef.current = next;

      el.classList.add('is-zooming');

      if (wheelRaf === null) {
        wheelRaf = requestAnimationFrame(() => {
          wheelRaf = null;
          if (pendingK !== null && pendingX !== null && pendingY !== null) {
            const nv = { x: pendingX, y: pendingY, k: pendingK };
            pendingK = null;
            pendingX = null;
            pendingY = null;
            setView(nv);
          }
        });
      }

      if (wheelCommitTimer.current) clearTimeout(wheelCommitTimer.current);
      wheelCommitTimer.current = window.setTimeout(() => {
        el.classList.remove('is-zooming');
      }, 100);
    };

    const onWheel = (e: WheelEvent) => {
      // panels over the tree scroll themselves
      if ((e.target as HTMLElement).closest('.tree-overlay, .tree-selection-panel')) return;
      e.preventDefault();
      // a trackpad pinch arrives as many small wheel events with ctrlKey set, a mouse notch as one big one,
      // so the zoom follows the size of each step instead of a fixed jump per event
      const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
      const rate = e.ctrlKey ? 0.01 : 0.0015;
      const factor = Math.exp(Math.max(-0.5, Math.min(0.5, -px * rate)));
      if (factor !== 1) zoomBy(factor, e.clientX, e.clientY);
    };

    // Safari on a Mac sends pinches as gesture events rather than ctrl+wheel
    let gestureScale = 1;
    type Gesture = UIEvent & { scale: number; clientX: number; clientY: number };
    const onGestureStart = (e: Event) => {
      e.preventDefault();
      gestureScale = 1;
    };
    const onGestureChange = (e: Event) => {
      e.preventDefault();
      const g = e as Gesture;
      if (!g.scale) return;
      zoomBy(g.scale / gestureScale, g.clientX, g.clientY);
      gestureScale = g.scale;
    };

    el.addEventListener('wheel', onWheel, { passive: false });
    el.addEventListener('gesturestart', onGestureStart);
    el.addEventListener('gesturechange', onGestureChange);

    return () => {
      el.removeEventListener('wheel', onWheel);
      el.removeEventListener('gesturestart', onGestureStart);
      el.removeEventListener('gesturechange', onGestureChange);
      if (wheelRaf !== null) cancelAnimationFrame(wheelRaf);
      if (wheelCommitTimer.current) clearTimeout(wheelCommitTimer.current);
    };
  }, [size, maxZoom, minZoom]); // eslint-disable-line react-hooks/exhaustive-deps

  const layer = useMemo(() => {
    const links: [N, N][] = [];
    for (const n of nodes) for (const l of n.links) if (n.id < l && byId[l]) links.push([n, byId[l]]);

    const quiet = new Map<string, string>();
    const activeLines: ReactNode[] = [];

    for (const [a, b] of links) {
      const on = isOn(a.id) && isOn(b.id);
      const aPlan = !!pending?.has(a.id);
      const bPlan = !!pending?.has(b.id);
      const planned = !on && (aPlan || bPlan) && (aPlan || isOn(a.id)) && (bPlan || isOn(b.id));
      const can = !on && !planned && ((isOn(a.id) && canTake(b.id)) || (isOn(b.id) && canTake(a.id)));
      const c = a.curves?.[b.id];
      const d = c ? `M${a.x},${a.y}C${c[0]},${c[1]} ${c[2]},${c[3]} ${b.x},${b.y}` : `M${a.x},${a.y}L${b.x},${b.y}`;
      if (on || planned || can) {
        activeLines.push(<path key={`${a.id}-${b.id}`} className={`tree-link ${on ? 'on' : planned ? 'pending' : 'can'}`} d={d} />);
      } else {
        const cls = linkClass?.(a, b) ?? '';
        quiet.set(cls, (quiet.get(cls) ?? '') + d);
      }
    }

    return (
      <>
        {[...quiet].map(([cls, d]) => (
          <path key={cls} className={`tree-link ${cls}`} d={d} />
        ))}
        {activeLines}
        {nodes.map((n) => {
          const on = isOn(n.id);
          const can = canTake(n.id);
          const isMatched = matches?.has(n.id);
          return (
            <g
              key={n.id}
              data-tut={tutId?.(n.id)}
              className={`tree-node ${on ? 'on' : ''} ${can ? 'can' : ''} ${isMatched ? 'match' : ''} ${selectedId === n.id ? 'selected' : ''} ${pending?.has(n.id) ? 'pending' : ''}`}
              transform={`translate(${n.x} ${n.y})`}
              onMouseMove={(e) => {
                if (drag.current?.moved) return;
                setHover({ id: n.id, x: e.clientX, y: e.clientY });
              }}
              onMouseLeave={() => setHover((h) => (h?.id === n.id ? null : h))}
              onClick={(e) => {
                e.stopPropagation();
                if (!drag.current?.moved) clickRef.current(n);
              }}
            >
              {renderNode(n, on, can)}
            </g>
          );
        })}
      </>
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `version` stands in for everything drawn
  }, [version, nodes, byId, matches, selectedId, pending]);

  // drawn once in tree units and faded in by a class, so zooming never redoes them
  const areaLayer = useMemo(
    () =>
      areaNames && (
        <g className="tree-areas">
          {areaNames.map((l) => (
            <text key={`${l.text}@${l.x},${l.y}`} className="tree-area-name" x={l.x} y={l.y} textAnchor="middle" fill={l.color} fontSize={l.size ?? 22}>
              {l.text}
            </text>
          ))}
        </g>
      ),
    [areaNames],
  );

  useEffect(() => {
    const n = goTo && byId[goTo.id];
    if (!n) return;
    // close enough to read the pocket's name, unless the player is already closer
    const w = wrap.current;
    const k = clamp(Math.max(viewRef.current.k, (0.5 * size) / Math.min(w?.clientWidth || 800, w?.clientHeight || 760)));
    const next = boundView({ x: -n.x, y: -n.y, k });
    viewRef.current = next;
    setView(next);
  }, [goTo]); // eslint-disable-line react-hooks/exhaustive-deps
  const goNode = goTo ? byId[goTo.id] : undefined;
  const starts = useMemo(() => (tutId ? nodes.filter((n) => tutId(n.id) === 'tree-start') : []), [version]); // eslint-disable-line react-hooks/exhaustive-deps

  // Names show up once zoomed in to at least 1.8x, and dynamically scale to stay clear and readable
  const showNames = view.k >= 1.8;
  const unit = wrap.current ? size / Math.min(wrap.current.clientWidth || 800, wrap.current.clientHeight || 760) : size / 760;
  const nameLayer = useMemo(
    () =>
      showNames &&
      names?.map((l) => {
        // Target an on-screen readable size (13-16px) across any zoom factor
        const targetScreenPx = l.size ?? 14;
        const fontSvgSize = Math.max(12, Math.round((targetScreenPx * unit) / view.k));
        const strokeSvgWidth = Math.max(2, Math.round((3 * unit) / view.k));
        const offsetY = Math.round((28 * unit) / view.k);
        return (
          <text
            key={`${l.text}@${l.x},${l.y}`}
            className="tree-name"
            x={l.x}
            y={l.y + offsetY}
            textAnchor="middle"
            fill={l.color}
            fontSize={fontSvgSize}
            strokeWidth={strokeSvgWidth}
          >
            {l.text}
          </text>
        );
      }),
    [showNames, names, view.k, unit],
  );

  const hovered = hover && byId[hover.id];
  // screen pixels per tree unit decide which details are big enough to read
  const pxPerUnit = view.k / unit;
  const detail = `${pxPerUnit >= 0.42 ? 'zoom-mid' : ''} ${pxPerUnit < 0.2 ? 'zoom-far' : ''} ${matches ? 'is-filtered' : ''} ${matches && matches.size > 24 ? 'many' : ''}`;
  return (
    <div
      className={`tree-wrap ${isFullscreen ? 'is-fullscreen' : ''} ${backdrop ? 'has-backdrop' : ''}`}
      ref={wrap}
      tabIndex={0}
      role="application"
      aria-label="Skill tree. Arrow keys move between nodes, Enter selects, plus and minus zoom, Home recentres."
      onKeyDown={onTreeKey}
      onFocus={(e) => {
        if (e.target === e.currentTarget) setKbActive(true);
      }}
      onBlur={(e) => {
        if (e.target === e.currentTarget) setKbActive(false);
      }}
      onClick={tapNearest}
      onPointerDown={(e) => {
        touched.current = e.pointerType === 'touch';
        if ((e.target as HTMLElement).closest('.tree-controls, .tree-selection-panel, .tree-overlay')) return;
        const r = wrap.current?.getBoundingClientRect();
        if (!r) return;
        const unit = size / Math.min(r.width, r.height);
        pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pointers.current.size === 2) {
          // second finger down: pinch instead of drag, and never count it as a click
          startPinch(r);
          return;
        }
        if (pointers.current.size > 2) return;
        drag.current = {
          startX: e.clientX,
          startY: e.clientY,
          vx: viewRef.current.x,
          vy: viewRef.current.y,
          k: viewRef.current.k,
          moved: false,
          unit,
          pageOverflowY: 0,
        };
      }}
      onPointerMove={(e) => {
        if (pointers.current.has(e.pointerId)) pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
        if (pinch.current) {
          movePinch();
          return;
        }
        const dr = drag.current;
        if (!dr) return;
        const dx = e.clientX - dr.startX;
        const dy = e.clientY - dr.startY;
        if (!dr.moved && Math.abs(dx) + Math.abs(dy) > 3) {
          dr.moved = true;
          // the canvas takes hold of the pointer only once a drag starts, so the drag carries on outside it.
          // Taking hold on press would send the click to the canvas instead of the node under the cursor.
          e.currentTarget.setPointerCapture(e.pointerId);
          setHover(null);
          wrap.current?.classList.add('is-dragging');
        }
        if (!dr.moved) return;

        const raw = { x: dr.vx + (dx * dr.unit) / dr.k, y: dr.vy + (dy * dr.unit) / dr.k, k: dr.k };
        const next = boundView(raw);

        // A phone swipe that has reached the tree's top or bottom carries on through the page.
        // Track only the newly added overflow because raw is measured from the drag's original point.
        const overflowY = raw.y - next.y;
        if (!isFullscreen && window.matchMedia('(max-width: 860px)').matches && overflowY !== dr.pageOverflowY) {
          const page = wrap.current?.closest<HTMLElement>('.main');
          if (page) page.scrollTop -= ((overflowY - dr.pageOverflowY) * dr.k) / dr.unit;
        }
        dr.pageOverflowY = overflowY;

        viewRef.current = next;

        if (rafId.current == null) {
          rafId.current = requestAnimationFrame(() => {
            rafId.current = null;
            setView({ ...viewRef.current });
          });
        }
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        if (pinch.current) {
          endPinch();
          return;
        }
        if (rafId.current != null) {
          cancelAnimationFrame(rafId.current);
          rafId.current = null;
        }
        wrap.current?.classList.remove('is-dragging');
        if (drag.current?.moved) {
          setView({ ...viewRef.current });
        }
        setTimeout(() => {
          drag.current = null;
        }, 0);
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId);
        if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
        if (pinch.current) {
          endPinch();
          return;
        }
        if (rafId.current != null) {
          cancelAnimationFrame(rafId.current);
          rafId.current = null;
        }
        wrap.current?.classList.remove('is-dragging');
        drag.current = null;
        setHover(null);
      }}
      onPointerLeave={() => {
        if (!drag.current) setHover(null);
      }}
    >
      <svg viewBox={`${-size / 2} ${-size / 2} ${size} ${size}`} preserveAspectRatio="xMidYMid meet">
        <g ref={contentG} className={detail} transform={`scale(${view.k}) translate(${view.x} ${view.y})`}>
          {backdrop && (
            <>
              {/* the square picture's edges fade out, so no straight edge shows round the circle */}
              <defs>
                <radialGradient id="tree-backdrop-fade-g">
                  <stop offset="0.9" stopColor="#fff" />
                  <stop offset="1" stopColor="#000" />
                </radialGradient>
                <mask id="tree-backdrop-fade">
                  <rect x={backdrop.x} y={backdrop.y} width={backdrop.width} height={backdrop.height} fill="url(#tree-backdrop-fade-g)" />
                </mask>
              </defs>
              <image className="tree-backdrop" href={backdrop.href} x={backdrop.x} y={backdrop.y} width={backdrop.width} height={backdrop.height} preserveAspectRatio="none" mask="url(#tree-backdrop-fade)" />
            </>
          )}
          {labels?.map((l) => l.icon ? (
            <foreignObject key={l.text} x={l.x - 62} y={l.y - 62} width={124} height={124} style={{ overflow: 'visible' }}><div className={`tree-badge ${l.y < 0 ? 'up' : ''}`} style={{ color: l.color }} title={l.text}><GameIcon name={l.icon} size={72} /><b>{l.text}</b></div></foreignObject>
          ) : (
            <text key={l.text} x={l.x} y={l.y} textAnchor="middle" dominantBaseline="middle" fill={l.color} className="tree-class-name" fontFamily="Cinzel, serif" fontSize={l.size ?? 24} letterSpacing={5}>
              {l.text}
            </text>
          ))}
          {layer}
          {areaLayer}
          {nameLayer}
          {starts.map((n) => <circle key={n.id} className="tree-start-ring" cx={n.x} cy={n.y} r={30} />)}
          {goNode && <circle className="tree-go-ring" cx={goNode.x} cy={goNode.y} r={48} />}
          {kbActive && kbNode && <circle className="tree-kb-focus" cx={kbNode.x} cy={kbNode.y} r={46} />}
        </g>
      </svg>
      <div className="tree-sr-only" aria-live="polite">
        {kbActive && kbNode ? describeNode(kbNode) : ''}
      </div>
      {hovered &&
        createPortal(
          <div className="tooltip-layer" style={tipPosition(hover.x, hover.y)}>
            {tip(hovered)}
          </div>,
          document.body,
        )}
      {kbActive &&
        kbNode &&
        !hovered &&
        wrap.current &&
        (() => {
          // the node's tooltip, at the node, for someone moving by keyboard
          const r = wrap.current.getBoundingClientRect();
          const u = size / Math.min(r.width, r.height);
          const sx = r.left + r.width / 2 + (view.k * (kbNode.x + view.x)) / u;
          const sy = r.top + r.height / 2 + (view.k * (kbNode.y + view.y)) / u;
          return createPortal(
            <div className="tooltip-layer" style={tipPosition(sx, sy)}>
              {tip(kbNode)}
            </div>,
            document.body,
          );
        })()}
      {selection}
      {overlay?.(isFullscreen)}
      <div className="tree-controls">
        <button className="btn sm" onClick={() => zoomAt(1.25)} title="Zoom in">
          +
        </button>
        <button className="btn sm" onClick={() => zoomAt(1 / 1.25)} title="Zoom out">
          −
        </button>
        {focus && (
          <button className="btn sm" onClick={() => { viewRef.current = home; setView(home); }} title="Center on your starting location">
            Home
          </button>
        )}
        <button className="btn sm" onClick={() => { const whole = boundView({ x: 0, y: 0, k: 1 }); viewRef.current = whole; setView(whole); }} title="View whole tree">
          {focus ? 'Whole tree' : 'Reset'}
        </button>
        <button
          className={`btn sm ${isFullscreen ? 'primary' : 'ghost'}`}
          onClick={() => setIsFullscreen(!isFullscreen)}
          title={isFullscreen ? 'Exit Fullscreen (Esc)' : 'Expand to Fullscreen'}
        >
          {isFullscreen ? '⤓ Exit Fullscreen' : '⤢ Fullscreen'}
        </button>
      </div>
      <div className="tree-legend">{interactionHint ?? 'Drag to pan · scroll to zoom · click to allocate'} · Keyboard: Tab here, arrows move, Enter selects {isFullscreen && '· Esc to exit fullscreen'}</div>
    </div>
  );
}

/** keep the tooltip on screen: flip left of the cursor in the right half, up in the bottom half */
function tipPosition(x: number, y: number): CSSProperties {
  const right = x > window.innerWidth / 2;
  const bottom = y > window.innerHeight * 0.6;
  return {
    left: right ? undefined : x + 16,
    right: right ? window.innerWidth - x + 12 : undefined,
    top: bottom ? undefined : y + 16,
    bottom: bottom ? window.innerHeight - y + 12 : undefined,
  };
}

// ---------- shapes ----------

function hexPoints(r: number): string {
  return Array.from({ length: 6 }, (_, i) => {
    const a = (Math.PI / 3) * i + Math.PI / 6;
    return `${Math.round(r * Math.cos(a))},${Math.round(r * Math.sin(a))}`;
  }).join(' ');
}

function starPoints(numPoints: number, innerR: number, outerR: number): string {
  const points: string[] = [];
  const step = Math.PI / numPoints;
  for (let i = 0; i < 2 * numPoints; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const a = i * step - Math.PI / 2;
    points.push(`${Math.round(r * Math.cos(a))},${Math.round(r * Math.sin(a))}`);
  }
  return points.join(' ');
}

function GatewayShape({ on, can }: { on: boolean; can: boolean }) {
  return (
    <g className={`gateway-node ${on ? 'on' : ''} ${can ? 'can' : ''}`}>
      <circle className="gateway-pulse-outer" r={32} />
      <circle className="gateway-pulse-inner" r={24} />
      <circle className="gateway-bg body" r={20} />
      <circle className="gateway-ring" r={20} />
      <circle className="gateway-inner-ring" r={14} />
      <circle className="gateway-core" r={8} />
      <circle className="gateway-dot" r={3} />
    </g>
  );
}

function DoomedShape({ on, can }: { on: boolean; can: boolean }) {
  return (
    <g className={`doomed-node ${on ? 'on' : ''} ${can ? 'can' : ''}`}>
      <polygon className="doomed-aura" points="0,-32 32,0 0,32 -32,0" />
      <polygon className="doomed-diamond body" points="0,-24 24,0 0,24 -24,0" />
      <polygon className="doomed-inner-diamond" points="0,-16 16,0 0,16 -16,0" />
      <path
        className="doomed-skull"
        d="M -6,-7 C -6,-12 6,-12 6,-7 C 6,-4 5,-2 4,-1 L 4,3 L -4,3 L -4,-1 C -5,-2 -6,-4 -6,-7 Z M -4,-7 A 1.5 1.5 0 1 0 -1,-7 A 1.5 1.5 0 1 0 -4,-7 M 1,-7 A 1.5 1.5 0 1 0 4,-7 A 1.5 1.5 0 1 0 1,-7"
      />
      <g className="doomed-warning-badge" transform="translate(0, -36)">
        <rect x={-52} y={-10} width={104} height={18} rx={4} />
        <text x={0} y={2.5} textAnchor="middle">
          ⚠ PERMANENT DEBUFF
        </text>
      </g>
    </g>
  );
}

function CelestialStarShape({ on, can }: { on: boolean; can: boolean }) {
  return (
    <g className={`celestial-star-node ${on ? 'on' : ''} ${can ? 'can' : ''}`}>
      <circle className="celestial-halo" r={42} />
      <circle className="celestial-inner-halo" r={32} />
      <polygon className="celestial-star-outer body" points={starPoints(8, 18, 38)} />
      <polygon className="celestial-star-inner" points={starPoints(8, 10, 24)} />
      <circle className="celestial-core" r={8} />
      <circle className="celestial-spark" r={3} />
    </g>
  );
}

function MasterySocketShape({ on, can }: { on: boolean; can: boolean }) {
  return (
    <g className={`mastery-socket-node ${on ? 'on' : ''} ${can ? 'can' : ''}`}>
      <circle className="mastery-halo" r={22} />
      <polygon className="mastery-hex-outer body" points={hexPoints(17)} />
      <polygon className="mastery-hex-inner" points={hexPoints(11)} />
      <polygon className="mastery-gem" points={hexPoints(6)} />
    </g>
  );
}

function NodeShape(props: { kind: string; color: string; on: boolean; can: boolean; mine?: boolean }) {
  return <BaseShape {...props} />;
}

function PassiveNodeShape({ node, color, on, can, mine }: { node: PassiveNode; color: string; on: boolean; can: boolean; mine?: boolean }) {
  if (isRoad(node)) {
    return <RoadShape node={node} on={on} can={can} />;
  }
  if (node.kind === 'small' || node.kind === 'notable' || (node.kind === 'keystone' && node.region !== 'forbidden')) {
    return <PocketShape kind={node.kind} color={color} on={on} can={can} />;
  }
  if (isCosmicGateway(node)) {
    return <GatewayShape on={on} can={can} />;
  }
  if (isDoomed(node)) {
    return <DoomedShape on={on} can={can} />;
  }
  if (node.kind === 'keystone' && node.region === 'forbidden') {
    return <CelestialStarShape on={on} can={can} />;
  }
  if (node.kind === 'mastery') {
    return <MasterySocketShape on={on} can={can} />;
  }
  return <BaseShape kind={node.kind} color={color} on={on} can={can} mine={mine} />;
}

function BaseShape({ kind, color, on, can, mine = true }: { kind: string; color: string; on: boolean; can: boolean; mine?: boolean }) {
  const stroke = on ? 'var(--accent-2)' : can ? '#b89a62' : '#4a5060';
  const fill = on ? `color-mix(in srgb, ${color} 55%, #2a2010)` : '#1c1f28';
  const style = { fill, stroke, strokeWidth: 3, ['--region' as string]: color };
  switch (kind) {
    case 'keystone':
      return (
        <>
          {on && <circle className="halo" r={32} style={{ ['--region' as string]: color }} />}
          <rect className="body" x={-22} y={-22} width={44} height={44} rx={7} transform="rotate(45)" style={style} />
          <circle r={9} fill={on ? color : '#2a2e38'} />
        </>
      );
    case 'notable':
      return (
        <>
          {on && <circle className="halo" r={24} style={{ ['--region' as string]: color }} />}
          <circle className="body" r={17} style={style} />
          <circle r={8} fill={on ? color : '#2a2e38'} />
        </>
      );
    case 'mastery':
      return (
        <>
          {on && <circle className="halo" r={20} style={{ ['--region' as string]: 'var(--accent)' }} />}
          <polygon className="body" points={hexPoints(15)} style={{ ...style, fill: on ? 'color-mix(in srgb, var(--accent) 45%, #2a2010)' : '#1c1f28' }} />
          <polygon points={hexPoints(6)} fill={on ? 'var(--accent-2)' : '#3a3f4c'} />
        </>
      );
    case 'start':
    case 'core':
      return <circle className="body" r={24} style={{ ...style, fill: mine ? `color-mix(in srgb, ${color} 40%, #1c1f28)` : on ? fill : '#15171c', opacity: mine || on || can ? 1 : 0.35 }} />;
    case 'travel':
    case 'highway':
      return <circle className="body" r={8} style={style} />;
    default:
      return <circle className="body" r={11} style={style} />;
  }
}

// ---------- character tree ----------

const DOOMED_DEBUFFS: Record<string, string> = {
  doomed_blood_toll: '40% less Maximum Life',
  doomed_brittle_bones: 'Take 35% more Physical Damage',
  doomed_glass_veil: 'Armour and Energy Shield are set to 0',
  doomed_withered_veins: 'Flasks cannot be used',
  doomed_shattered_mind: 'Skills cost 150% more Mana',
  doomed_broken_covenant: '-50% to all Elemental and Chaos Resistances',
};

function doomedDebuffText(n: PassiveNode): string {
  if ((n as { debuff?: string }).debuff) return (n as { debuff?: string }).debuff!;
  if (DOOMED_DEBUFFS[n.id]) return DOOMED_DEBUFFS[n.id];
  for (const [key, val] of Object.entries(n.stats)) {
    if (key.startsWith('doomed')) {
      const name = key.replace('doomed', '').replace(/([A-Z])/g, ' $1').trim();
      return `Permanent penalty: ${name} (${val})`;
    }
  }
  return 'Permanent penalty to build defense/offense';
}

function CharacterNodeTip({ s, n, plan = [] }: { s: GameState; n: PassiveNode; plan?: string[] }) {
  const allocated = s.passives.includes(n.id);
  // an Exile can walk through other classes' starts, so those get the normal node tip
  if (n.kind === 'start' && (n.id === startNode(s) || s.character.classId !== 'exile')) {
    return <div className="tip">{n.id === startNode(s) ? `${n.name} start — your starting point` : `${n.name} start (another class)`}</div>;
  }
  let reason = allocated ? refundReason(s, n.id) : allocateReason(s, n.id);
  if (!allocated && n.kind !== 'mastery') {
    if (plan.includes(n.id)) reason = 'Planned · click to cut the route back to before this node';
    else if (reason?.startsWith('Must connect')) {
      const route = passiveRoute(s, n.id, plan);
      if (route) reason = `Click to plan a route here · ${route.length} node${route.length === 1 ? '' : 's'}`;
    }
  }
  const before = deriveStats(s, []);
  const next = allocated ? s.passives.filter((x) => x !== n.id) : [...s.passives, n.id];
  const after = n.kind === 'mastery' ? before : deriveStats({ ...s, passives: next }, []);
  const chosen = n.kind === 'mastery' ? s.masteries[n.id] : undefined;

  // 1. Cosmic Gateway
  if (isCosmicGateway(n)) {
    const pairId = pairedGateway(n.id) ?? (n as { pairId?: string }).pairId;
    const pairNode = pairId ? PASSIVE_BY_ID[pairId] : undefined;
    const destName = pairNode?.name ?? (pairId ? pairId.replace('gateway_', 'Gateway ').toUpperCase() : 'Paired Gateway');
    return (
      <div className="tip gateway-tip" style={{ minWidth: 260, maxWidth: 340 }}>
        <div className="tip-title" style={{ color: '#00f0ff' }}>
          🌌 {n.name}
          <span className="dim" style={{ fontWeight: 400, marginLeft: 6, fontSize: 'var(--fs-xs)' }}>
            Cosmic Gateway
          </span>
        </div>
        <div className="gateway-conduit-box">
          <div className="gateway-dest-label">Destination:</div>
          <div className="gateway-dest-name">⇄ {destName}</div>
        </div>
        <div className="mod">
          Bypasses physical tree distance. Both sides connect when activated.
        </div>
        <div className={allocated ? 'good' : 'conduit-prompt'} style={{ marginTop: 8, fontSize: 'var(--fs-xs)', fontWeight: 600 }}>
          {allocated ? `Conduit active · linked to ${destName}` : (reason ?? 'Ready to activate · 4 Passive Points')}
        </div>
      </div>
    );
  }

  // 2. Doomed Gate
  if (isDoomed(n)) {
    const debuff = doomedDebuffText(n);
    return (
      <div className="tip doomed-tip" style={{ minWidth: 260, maxWidth: 340 }}>
        <div className="tip-title" style={{ color: '#ff3b56' }}>
          ☠ {n.name}
          <span className="dim" style={{ fontWeight: 400, marginLeft: 6, fontSize: 'var(--fs-xs)' }}>
            Doomed Gate
          </span>
        </div>
        <div className="doomed-warning-box">
          <div className="doomed-warning-title">⚠ PERMANENT DEBUFF</div>
          <div className="doomed-warning-text">{debuff}</div>
        </div>
        {n.desc && <div className="mod">{n.desc.startsWith(debuff) ? n.desc.slice(debuff.length).replace(/^[.\s]+/, '') : n.desc}</div>}
        <StatDeltas before={before} after={after} />
        <div className={reason ? 'warn' : allocated ? 'warn' : 'good'} style={{ marginTop: 6, fontSize: 'var(--fs-xs)' }}>
          {reason ?? (allocated ? 'Allocated · refundable for 1 Orb of Regret' : 'Ready to breach · 5 Passive Points')}
        </div>
      </div>
    );
  }

  // 3. Celestial Forbidden Keystone
  if (n.kind === 'keystone' && n.region === 'forbidden') {
    return (
      <div className="tip celestial-tip" style={{ minWidth: 260, maxWidth: 340 }}>
        <div className="tip-title" style={{ color: '#ff66b2' }}>
          ✧ {n.name}
          <span className="dim" style={{ fontWeight: 400, marginLeft: 6, fontSize: 'var(--fs-xs)' }}>
            Celestial Forbidden Keystone
          </span>
        </div>
        {n.desc && <div className="mod celestial-desc">{n.desc}</div>}
        <div className="dim" style={{ marginTop: 4, fontSize: 'var(--fs-xs)' }}>Only one Forbidden keystone can be taken.</div>
        <StatDeltas before={before} after={after} />
        <div className={reason ? 'warn' : 'good'} style={{ marginTop: 6, fontSize: 'var(--fs-xs)' }}>
          {reason ?? (allocated ? 'Allocated · refundable for 1 Orb of Regret' : 'Ready to allocate · 15 Passive Points')}
        </div>
      </div>
    );
  }

  // 4. Mastery
  if (n.kind === 'mastery') {
    return (
      <div className="tip mastery-tip" style={{ minWidth: 260, maxWidth: 340 }}>
        <div className="tip-title" style={{ color: '#c084fc' }}>
          ⬡ {n.name}
          <span className="dim" style={{ fontWeight: 400, marginLeft: 6, fontSize: 'var(--fs-xs)' }}>
            Mastery Socket
          </span>
        </div>
        <div className="mastery-tip">
          {n.options!.map((o, i) => (
            <div key={i} className={`mod ${chosen === i ? 'chosen' : ''}`}>
              {chosen === i ? '◆ ' : '◇ '}
              {o.label}
            </div>
          ))}
          <div className="dim" style={{ fontSize: 'var(--fs-xs)', marginTop: 4 }}>
            {allocated ? 'Change this pick for 1 Orb of Regret, or refund it.' : 'Choose one bonus for 1 Mastery Point.'}
          </div>
        </div>
        <div className={reason ? 'warn' : 'good'} style={{ marginTop: 6, fontSize: 'var(--fs-xs)' }}>
          {n.kind === 'mastery' && !allocated && !reason
            ? 'Ready to choose a bonus'
            : (reason ?? (allocated ? 'Allocated · refundable for 1 Orb of Regret' : 'Ready to allocate'))}
        </div>
      </div>
    );
  }

  return (
    <div className="tip" style={{ minWidth: 240, maxWidth: 320 }}>
      <div className="tip-title" style={{ color: n.kind === 'keystone' ? 'var(--unique)' : n.kind === 'notable' ? 'var(--accent-2)' : 'var(--text)' }}>
        {n.name}
        <span className="dim" style={{ fontWeight: 400, marginLeft: 6, fontSize: 'var(--fs-xs)' }}>
          {isRoad(n) ? 'road' : n.kind} · {REGION_NAMES[n.region]}
        </span>
      </div>
      {n.pocket && n.pocket !== n.name && n.kind !== 'keystone' && <div className="dim" style={{ fontSize: 'var(--fs-xs)' }}>{n.pocket}</div>}
      {(n.desc ? [n.desc] : describeStats(n.stats)).map((l) => (
        <div key={l} className="mod">
          {l}
        </div>
      ))}
      <StatDeltas before={before} after={after} />
      <div className={reason ? 'warn' : 'good'} style={{ marginTop: 6, fontSize: 'var(--fs-xs)' }}>
        {reason ?? (allocated ? 'Allocated · refundable for 1 Orb of Regret' : `Ready to allocate · ${pointPriceLabel(n)}`)}
      </div>
    </div>
  );
}

function pointPriceLabel(n: PassiveNode): string {
  const price = passiveNodeCost(n);
  const pool = price.pool === 'masteryPoints' ? 'Mastery' : 'Passive';
  return `${price.cost} ${pool} Point${price.cost === 1 ? '' : 's'}`;
}

function CharacterNodeSelection({
  s,
  n,
  refundMode,
  onClose,
  onMastery,
}: {
  s: GameState;
  n: PassiveNode;
  refundMode: boolean;
  onClose: () => void;
  onMastery: () => void;
}) {
  const allocated = s.passives.includes(n.id);
  const fixedStart = n.kind === 'start' && (n.id === startNode(s) || s.character.classId !== 'exile');
  const reason = fixedStart ? 'Starting points cannot be changed' : allocated ? refundReason(s, n.id) : allocateReason(s, n.id);
  const actionLabel = allocated
    ? 'Refund node · 1 Orb of Regret'
    : n.kind === 'mastery'
      ? 'Choose mastery bonus'
      : `${isDoomed(n) ? 'Breach gate' : isCosmicGateway(n) ? 'Activate conduit' : 'Allocate node'} · ${pointPriceLabel(n)}`;

  const confirm = () => {
    if (n.kind === 'mastery' && !allocated) {
      onMastery();
      return;
    }
    game.act((st, ctx) => {
      const err = allocated ? refund(st, ctx, n.id) : allocate(st, ctx, n.id);
      if (err) ctx.emit({ t: 'info', text: err });
    });
  };

  return (
    <section className="tree-selection-panel" role="dialog" aria-label={`${n.name} node preview`}>
      <div className="tree-selection-head">
        <span>Node preview</span>
        <button className="btn sm ghost" onClick={onClose} aria-label="Close node preview">×</button>
      </div>
      <CharacterNodeTip s={s} n={n} />
      {!fixedStart && (
        <div className="tree-selection-actions">
          {n.kind === 'mastery' && allocated && (
            <button className="btn sm ghost" onClick={onMastery}>Change mastery</button>
          )}
          <button
            className={`btn sm ${allocated ? 'danger' : ''}`}
            disabled={!!reason || (refundMode && !allocated)}
            title={refundMode && !allocated ? 'Refund mode only acts on allocated nodes' : (reason ?? '')}
            onClick={confirm}
          >
            {actionLabel}
          </button>
        </div>
      )}
      {refundMode && !allocated && !fixedStart && <div className="warn tree-selection-mode-note">Refund mode is active. Select an allocated node to refund it.</div>}
    </section>
  );
}

const POOL_LABEL = { passivePoints: 'Passive', masteryPoints: 'Mastery' } as const;

/** The route lined up to buy: its cost, what it changes, and Confirm / Cancel. */
function PlannedRoutePanel({ s, plan, onConfirm, onCancel }: { s: GameState; plan: string[]; onConfirm: () => void; onCancel: () => void }) {
  const cost = routeCost(plan);
  const pools = (Object.keys(cost) as (keyof typeof cost)[]).filter((p) => cost[p] > 0);
  const short = pools.filter((p) => cost[p] > s[p]);
  const before = deriveStats(s, []);
  const after = deriveStats({ ...s, passives: [...s.passives, ...plan] }, []);
  const roadStats: PassiveNode['stats'] = {};
  for (const id of plan) {
    const n = PASSIVE_BY_ID[id];
    if (n && isRoad(n)) for (const [k, v] of Object.entries(n.stats) as [keyof typeof n.stats, number][]) roadStats[k] = (roadStats[k] ?? 0) + v;
  }
  const roads = describeStats(roadStats);
  const highlights = plan.map((id) => PASSIVE_BY_ID[id]).filter((n, i) => n && !isRoad(n) && (n.kind !== 'small' || i === plan.length - 1));
  const target = PASSIVE_BY_ID[plan[plan.length - 1]];
  const tooManyForbidden = forbiddenTaken([...s.passives, ...plan]) > forbiddenAllowance(s);
  const shortText = tooManyForbidden ? `Only ${forbiddenAllowance(s) > 1 ? 'two Forbidden keystones' : 'one Forbidden keystone'} can be taken` : short.length ? `Not enough ${short.map((p) => POOL_LABEL[p]).join(' or ')} Points` : null;
  return (
    <section className="tree-selection-panel tree-plan-panel" role="dialog" aria-label="Planned route">
      <div className="tree-selection-head">
        <span>Planned route · {plan.length} node{plan.length === 1 ? '' : 's'}</span>
      </div>
      <div className="tree-plan-costs">
        {pools.map((p) => (
          <span key={p} className={short.includes(p) ? 'bad' : ''}>
            {cost[p]} {POOL_LABEL[p]} <span className="dim">(have {s[p]})</span>
          </span>
        ))}
      </div>
      {highlights.length > 0 && (
        <div className="tree-plan-highlights">
          {highlights.map((n) => (
            <div key={n.id} className="mod">
              {n.name} <span className="dim">· {isDoomed(n) ? 'Doomed Gate' : isCosmicGateway(n) ? 'Cosmic Gateway' : n.kind}</span>
            </div>
          ))}
        </div>
      )}
      {target && !isRoad(target) && (
        <div className="tree-plan-target">
          {isDoomed(target) && <div className="bad small">Permanent: {doomedDebuffText(target)}</div>}
          {isCosmicGateway(target) ? (
            <div className="small">Opens a way to {PASSIVE_BY_ID[pairedGateway(target.id) ?? '']?.name ?? 'its pair'}</div>
          ) : (
            !isDoomed(target) && (target.desc ? [target.desc] : describeStats(target.stats)).map((l) => <div key={l} className="small">{l}</div>)
          )}
        </div>
      )}
      {roads.length > 0 && <div className="small muted" style={{ marginTop: 6 }}>Roads: {roads.join(', ')}</div>}
      <StatDeltas before={before} after={after} />
      {shortText &&<div className="warn tree-selection-mode-note">{shortText}. Cancel, or click a planned node to cut the route back.</div>}
      <div className="tree-selection-actions">
        <button className="btn sm ghost" onClick={onCancel}>Cancel</button>
        <button className="btn sm primary" disabled={!!shortText} title={shortText ?? ''} onClick={onConfirm}>
          Confirm
        </button>
      </div>
      <div className="dim tree-selection-mode-note">Click more nodes to extend the route, or a planned node to cut it back.</div>
    </section>
  );
}

const SUMMARY: [string, (d: Derived) => number, (n: number) => string][] = [
  ['Life', (d) => d.maxLife, (n) => n.toFixed(0)],
  ['Mana', (d) => d.maxMana, (n) => n.toFixed(0)],
  ['Energy Shield', (d) => d.maxEs, (n) => n.toFixed(0)],
  ['DPS', (d) => d.dps, (n) => n.toFixed(1)],
  ['Armour', (d) => d.armour, (n) => n.toFixed(0)],
  ['Evasion', (d) => d.evasion, (n) => n.toFixed(0)],
];

function StatDeltas({ before, after }: { before: Derived; after: Derived }) {
  const rows = SUMMARY.map(([label, f, fm]) => ({ label, delta: f(after) - f(before), fm })).filter((r) => Math.abs(r.delta) >= 0.05);
  if (!rows.length) return null;
  return (
    <div className="delta-list" style={{ marginTop: 6 }}>
      {rows.map((r) => (
        <span key={r.label} style={{ display: 'contents' }}>
          <span className="muted">{r.label}</span>
          <span className={r.delta > 0 ? 'good' : 'bad'}>
            {r.delta > 0 ? '+' : '−'}
            {r.fm(Math.abs(r.delta))}
          </span>
        </span>
      ))}
    </div>
  );
}

function MasteryPicker({ s, n, onClose }: { s: GameState; n: PassiveNode; onClose: () => void }) {
  const allocated = s.passives.includes(n.id);
  const chosen = s.masteries[n.id];
  const regret = s.storage.bank.regret ?? 0;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card modal mastery-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 460 }}>
        <div className="card-title">
          <span style={{ color: '#c084fc', marginRight: 6 }}>⬡</span>
          {n.name}
          <span className="grow" />
          <button className="btn sm ghost" onClick={onClose}>
            ×
          </button>
        </div>
        <p className="muted" style={{ marginTop: 0, fontSize: 'var(--fs-sm)' }}>
          {allocated ? `Changing your pick costs 1 Orb of Regret (you have ${regret}).` : 'Pick one mastery bonus for 1 Mastery Point. You can change it later for an Orb of Regret.'}
        </p>
        <div className="grid" style={{ gap: 8 }}>
          {n.options!.map((o, i) => (
            <button
              key={i}
              className={`mastery-option ${chosen === i ? 'chosen' : ''}`}
              disabled={chosen === i || (allocated && regret < 1)}
              onClick={() => {
                const err = game.act((st, ctx) => (allocated ? changeMastery(st, ctx, n.id, i) : allocate(st, ctx, n.id, i)));
                if (!err) onClose();
              }}
            >
              <span className="mastery-mark">{chosen === i ? '◆' : '◇'}</span>
              <span>{o.label}</span>
            </button>
          ))}
        </div>
        {allocated && (
          <div className="row" style={{ marginTop: 14, justifyContent: 'flex-end' }}>
            <button
              className="btn sm danger"
              disabled={!!refundReason(s, n.id)}
              title={refundReason(s, n.id) ?? ''}
              onClick={() => {
                game.act((st, ctx) => refund(st, ctx, n.id));
                onClose();
              }}
            >
              Refund mastery (1 Orb of Regret)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ProfileSettingsModal({
  s,
  profile,
  onSave,
  onClose,
}: {
  s: GameState;
  profile: TreeProfile;
  onSave: (name: string, links: Pick<TreeProfile, 'linkedEquipment' | 'linkedSkillBar' | 'linkedAtlas'>) => void;
  onClose: () => void;
}) {
  const [name, setName] = useState(profile.name);
  const [crossLinkGear, setCrossLinkGear] = useState(profile.linkedEquipment !== undefined);
  const [linkedGearId, setLinkedGearId] = useState<number | null>(profile.linkedEquipment ?? null);
  const [crossLinkSkills, setCrossLinkSkills] = useState(profile.linkedSkillBar !== undefined);
  const [linkedSkillId, setLinkedSkillId] = useState<number | null>(profile.linkedSkillBar ?? null);
  const [crossLinkAtlas, setCrossLinkAtlas] = useState(profile.linkedAtlas !== undefined);
  const [linkedAtlas, setLinkedAtlas] = useState<string | null>(profile.linkedAtlas ?? 'profile_1');

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card modal profile-settings-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 440 }}>
        <div className="card-title">
          Profile Settings: {profile.name}
          <span className="grow" />
          <button className="btn sm ghost" onClick={onClose}>
            ×
          </button>
        </div>
        <div className="grid" style={{ gap: 14, marginTop: 10 }}>
          <div>
            <label className="small muted" style={{ display: 'block', marginBottom: 4 }}>
              Profile Name
            </label>
            <input
              className="input wide"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Profile 1, Bossing Crit, Map Clear"
            />
          </div>

          <div className="profile-crosslink-section">
            <div className="small" style={{ fontWeight: 600, color: 'var(--accent)', marginBottom: 8 }}>
              Cross-linked Loadouts
            </div>

            <div className="crosslink-row" style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
              <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={crossLinkGear}
                  onChange={(e) => setCrossLinkGear(e.target.checked)}
                />
                <span>Link Gear Set</span>
              </label>
              {crossLinkGear && (
                <select
                  className="input sm"
                  value={linkedGearId ?? ''}
                  onChange={(e) => setLinkedGearId(e.target.value ? Number(e.target.value) : null)}
                >
                  <option value="">(Select Gear Set)</option>
                  {s.loadouts.gear.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.name}
                    </option>
                  ))}
                  {s.loadouts.gear.length === 0 && <option value="" disabled>No gear sets saved yet</option>}
                </select>
              )}
            </div>

            <div className="crosslink-row" style={{ display: 'grid', gap: 6, marginBottom: 12 }}>
              <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={crossLinkSkills}
                  onChange={(e) => setCrossLinkSkills(e.target.checked)}
                />
                <span>Link Skill Bar</span>
              </label>
              {crossLinkSkills && (
                <select
                  className="input sm"
                  value={linkedSkillId ?? ''}
                  onChange={(e) => setLinkedSkillId(e.target.value ? Number(e.target.value) : null)}
                >
                  <option value="">(Select Skill Loadout)</option>
                  {s.loadouts.skills.map((sk) => (
                    <option key={sk.id} value={sk.id}>
                      {sk.name}
                    </option>
                  ))}
                  {s.loadouts.skills.length === 0 && <option value="" disabled>No skill loadouts saved yet</option>}
                </select>
              )}
            </div>

            <div className="crosslink-row" style={{ display: 'grid', gap: 6 }}>
              <label className="row" style={{ gap: 8, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={crossLinkAtlas}
                  onChange={(e) => setCrossLinkAtlas(e.target.checked)}
                />
                <span>Link Atlas Strategy</span>
              </label>
              {crossLinkAtlas && (
                <select
                  className="input sm"
                  value={linkedAtlas ?? ''}
                  onChange={(e) => setLinkedAtlas(e.target.value || null)}
                >
                  {s.atlasProfiles.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
          </div>
        </div>

        <div className="row" style={{ marginTop: 20, justifyContent: 'flex-end', gap: 8 }}>
          <button className="btn sm ghost" onClick={onClose}>
            Cancel
          </button>
          <button
            className="btn sm"
            onClick={() => {
              onSave(name.trim() || profile.name, {
                linkedEquipment: crossLinkGear && linkedGearId != null ? linkedGearId : undefined,
                linkedSkillBar: crossLinkSkills && linkedSkillId != null ? linkedSkillId : undefined,
                linkedAtlas: crossLinkAtlas && linkedAtlas ? linkedAtlas : undefined,
              });
              onClose();
            }}
          >
            Save Profile
          </button>
        </div>
      </div>
    </div>
  );
}

/** How much of the tree the canvas shows at zoom 1, worked out from where its nodes are. */
const CHAR_TREE_SIZE = Math.ceil((2 * Math.max(...PASSIVE_NODES.map((n) => Math.max(Math.abs(n.x), Math.abs(n.y)))) + 220) / 20) * 20;
/** Tree units across the canvas at the closest zoom, and where the page opens. */
const CLOSEST_VIEW = 500;
const HOME_VIEW = 1950;
const PHONE_VIEW = 1050;
const CHAR_TREE_ZOOM = CHAR_TREE_SIZE / CLOSEST_VIEW;

/** How far out the Forbidden keystones stand: the tree's rim. */
const FORBIDDEN_RING = (() => {
  const forbidden = PASSIVE_NODES.filter((n) => n.region === 'forbidden');
  return forbidden.reduce((t, n) => t + Math.hypot(n.x, n.y), 0) / forbidden.length;
})();

/** Everything drawn, as points with a radius: nodes, and steps along each link's curve. For finding clear space for names. */
let drawnCache: { x: number; y: number; r: number }[] | null = null;
function drawn(): { x: number; y: number; r: number }[] {
  if (drawnCache) return drawnCache;
  const out: { x: number; y: number; r: number }[] = [];
  for (const n of PASSIVE_NODES) {
    out.push({ x: n.x, y: n.y, r: n.kind === 'small' || isRoad(n) ? 12 : n.kind === 'keystone' ? 30 : 20 });
    for (const id of n.links) {
      const to = PASSIVE_BY_ID[id];
      if (!to || n.id > id) continue;
      const c = n.curves?.[id] ?? [n.x + (to.x - n.x) / 3, n.y + (to.y - n.y) / 3, n.x + ((to.x - n.x) * 2) / 3, n.y + ((to.y - n.y) * 2) / 3];
      const steps = Math.max(3, Math.ceil(Math.hypot(to.x - n.x, to.y - n.y) / 25));
      for (let i = 1; i < steps; i++) {
        const f = i / steps;
        const g = 1 - f;
        const at = (a: number, b: number, d: number, e: number) => g * g * g * a + 3 * g * g * f * b + 3 * g * f * f * d + f * f * f * e;
        out.push({ x: at(n.x, c[0], c[2], to.x), y: at(n.y, c[1], c[3], to.y), r: 2 });
      }
    }
  }
  return (drawnCache = out);
}

const AREA_NAME_SIZE = 22;
let pocketNameCache: CanvasLabel[] | null = null;

/** Each pocket's name, in the clearest spot round it: under or over its middle, its lowest or highest node, or beside it. */
function pocketNames(): CanvasLabel[] {
  if (pocketNameCache) return pocketNameCache;
  const pockets = new Map<string, PassiveNode[]>();
  for (const n of PASSIVE_NODES) if (n.pocket && n.cluster) pockets.set(n.cluster, [...(pockets.get(n.cluster) ?? []), n]);
  const names: { x: number; y: number; half: number }[] = [];
  pocketNameCache = [...pockets.values()].map((nodes) => {
    const text = nodes[0].pocket!;
    const half = text.length * AREA_NAME_SIZE * 0.33;
    const xs = nodes.map((n) => n.x);
    const ys = nodes.map((n) => n.y);
    const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const midX = (left + right) / 2;
    const lowest = nodes[ys.indexOf(bottom)].x;
    const highest = nodes[ys.indexOf(top)].x;
    // the middle of the text, which sits about a third of its size above the baseline
    const spots: [number, number][] = [];
    for (const gap of [34, 46]) {
      for (const x of [midX, lowest, (midX + lowest) / 2]) spots.push([x, bottom + gap]);
      for (const x of [midX, highest, (midX + highest) / 2]) spots.push([x, top - gap]);
    }
    for (const y of [(top + bottom) / 2, bottom, top]) spots.push([left - half - 26, y], [right + half + 26, y]);
    const near = drawn().filter((d) => Math.abs(d.x - midX) < 500 && Math.abs(d.y - (top + bottom) / 2) < 400);
    let best = spots[0];
    let bestScore = Infinity;
    spots.forEach(([x, y], i) => {
      // earlier spots are the more natural ones
      let score = i * 0.15;
      for (const d of near) if (Math.abs(d.x - x) < half + d.r && Math.abs(d.y - y) < 10 + d.r) score += d.r > 5 ? 4 : 1;
      for (const o of names) if (Math.abs(o.x - x) < half + o.half + 8 && Math.abs(o.y - y) < 26) score += 8;
      if (score < bestScore) {
        bestScore = score;
        best = [x, y];
      }
    });
    names.push({ x: best[0], y: best[1], half });
    return { text, x: Math.round(best[0]), y: Math.round(best[1] + 7), color: `color-mix(in srgb, ${REGION_COLOR[nodes[0].region]} 70%, #cfc8ba)`, size: AREA_NAME_SIZE };
  });
  return pocketNameCache;
}

/**
 * The picture behind the character tree. Its circle's centre sits at (626, 606) in the 1254px image and its
 * twelve rim stars 590px out; it's scaled so that centre is the Exile's start and the stars sit on the
 * Forbidden keystones.
 */
const CHAR_BACKDROP = (() => {
  const IMAGE = 1254, CX = 626.2, CY = 606.0, STARS = 590.3;
  const k = FORBIDDEN_RING / STARS;
  return { href: new URL('../../assets/scenes/tree-backdrop.webp', import.meta.url).href, x: -CX * k, y: -CY * k, width: IMAGE * k, height: IMAGE * k };
})();

const roadLink = (a: PassiveNode, b: PassiveNode) => (isRoad(a) && isRoad(b) ? 'road' : `pocket in-${(isRoad(a) ? b : a).region}`);

let classLabelCache: CanvasLabel[] | null = null;

/** Each class's name, on the clearest patch of its own region, found from where the nodes and links are. */
function classLabels(): CanvasLabel[] {
  if (classLabelCache) return classLabelCache;
  const size = Math.round(FORBIDDEN_RING / 26);
  classLabelCache = CLASS_SECTORS.map((c) => {
    const start = PASSIVE_BY_ID[c.start];
    const angle = Math.atan2(start.y, start.x);
    const half = c.name.length * size * 0.48;
    let best = { x: 0, y: 0, score: Infinity };
    for (let turn = -11; turn <= 11; turn += 2) {
      for (let out = 0.5; out <= 0.8; out += 0.025) {
        const a = angle + (turn * Math.PI) / 180;
        const x = Math.round(Math.cos(a) * out * FORBIDDEN_RING);
        const y = Math.round(Math.sin(a) * out * FORBIDDEN_RING);
        let score = Math.abs(turn) * 0.06;
        for (const d of drawn()) if (Math.abs(d.x - x) < half + d.r && Math.abs(d.y - y) < size * 0.5 + d.r) score += d.r > 5 ? 1 : 0.35;
        if (score < best.score) best = { x, y, score };
      }
    }
    return { text: c.name.toUpperCase(), x: best.x, y: best.y, color: REGION_COLOR[c.key], size };
  });
  // just above the Exile's centre start, inside the ring
  classLabelCache.push({ text: 'CROSSING', x: 0, y: -110, color: REGION_COLOR.center, size: 60 });
  return classLabelCache;
}

function CharacterTree({ s }: { s: GameState }) {
  const [query, setQuery] = useState('');
  const [picker, setPicker] = useState<PassiveNode | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [refundMode, setRefundMode] = useState(false);
  /** nodes lined up to buy, in order; nothing is spent until Confirm */
  const [planState, setPlan] = useState<string[]>([]);

  // The engine owns the profiles (GameState.passiveProfiles); this page only shows them and asks the engine to switch.
  const profiles = s.passiveProfiles;
  const activeProfileId = normalizeProfileId(s.activePassiveProfile);
  const profileNumbers = [1, 2, 3];
  const activeProfile: TreeProfile =
    profiles.find((p) => p.id === activeProfileId) ?? { id: activeProfileId, name: 'Profile 1', passives: [], masteries: {} };

  const switchProfile = (num: number) => {
    const targetId = `profile_${num}`;
    if (targetId === activeProfileId) return;
    if (!isProfileUnlocked(s, targetId)) {
      const lockMsg = num === 2 ? 'Profile 2 unlocks in Act 6!' : 'Profile 3 unlocks at Tier 5 Maps!';
      game.act((_, ctx) => ctx.emit({ t: 'info', text: lockMsg }));
      return;
    }
    setSelectedId(null);
    setPlan([]);
    game.act((st, ctx) => {
      const why = switchPassiveProfile(st, ctx, targetId);
      if (why) ctx.emit({ t: 'info', text: why, tone: 'warn' });
    });
  };

  const handleSaveProfile = (name: string, links: Pick<TreeProfile, 'linkedEquipment' | 'linkedSkillBar' | 'linkedAtlas'>) => {
    game.act((st) => {
      savePassiveProfile(st, activeProfileId, name, links);
    });
  };

  const linkedBadges = useMemo(() => {
    const parts: string[] = [];
    if (activeProfile.linkedEquipment !== undefined) {
      parts.push(s.loadouts.gear.find((g) => g.id === activeProfile.linkedEquipment)?.name ?? 'Gear set');
    }
    if (activeProfile.linkedSkillBar !== undefined) {
      parts.push(s.loadouts.skills.find((sk) => sk.id === activeProfile.linkedSkillBar)?.name ?? 'Skill bar');
    }
    if (activeProfile.linkedAtlas) {
      parts.push(s.atlasProfiles.find((a) => a.id === activeProfile.linkedAtlas)?.name ?? 'Atlas');
    }
    return parts;
  }, [activeProfile, s.loadouts.gear, s.loadouts.skills, s.atlasProfiles]);

  // Point calculations
  settlePassivePoints(s);
  const spent = useMemo(() => {
    const sp = { passive: 0, mastery: 0 };
    for (const id of s.passives) {
      const node = PASSIVE_BY_ID[id];
      if (!node) continue;
      const price = passiveNodeCost(node);
      if (price.pool === 'masteryPoints') sp.mastery += price.cost;
      else sp.passive += price.cost;
    }
    return sp;
    // buying a node adds to the same list, so its length is what changes
  }, [s.passives, s.passives.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const totalPassive = s.passivePoints + spent.passive;
  const totalMastery = s.masteryPoints + spent.mastery;

  const myStart = startNode(s);
  const allocated = new Set(s.passives);
  const isOn = (id: string) => id === myStart || allocated.has(id);
  const canTake = (id: string) => !isOn(id) && allocateReason(s, id) === null;
  // open close enough to read the class's first pockets: closer on a phone, where the canvas is narrow
  const focus = useMemo(() => {
    const across = window.innerWidth <= 700 ? PHONE_VIEW : HOME_VIEW;
    return { x: -PASSIVE_BY_ID[myStart].x, y: -PASSIVE_BY_ID[myStart].y, k: CHAR_TREE_SIZE / across };
  }, [myStart]);

  const matches = useMemo(() => searchTree(query), [query]);
  const found = useMemo(() => matches && searchStops(matches, PASSIVE_BY_ID[myStart]), [matches, myStart]);
  const [goTo, setGoTo] = useState<{ id: string; n: number } | null>(null);
  const at = goTo && found ? found.stops.indexOf(goTo.id) : -1;
  const search = (
    <TreeSearch
      query={query}
      onQuery={(q) => {
        setQuery(q);
        setGoTo(null);
      }}
      result={found}
      matched={matches?.size ?? 0}
      at={at}
      onStep={(by) => {
        const stops = found?.stops ?? [];
        if (!stops.length) return;
        const to = at < 0 ? (by > 0 ? 0 : stops.length - 1) : (at + by + stops.length) % stops.length;
        setGoTo({ id: stops[to], n: (goTo?.n ?? 0) + 1 });
      }}
    />
  );
  const totals = describeStats(Object.fromEntries(Object.entries(passiveStats(s.passives, s.masteries)).filter(([, v]) => v)));
  const selected = selectedId ? PASSIVE_BY_ID[selectedId] : undefined;

  // anything bought elsewhere since it was planned drops out of the plan
  const plan = planState.filter((id) => !allocated.has(id));
  const pending = useMemo(() => new Set(plan), [plan.join(',')]); // eslint-disable-line react-hooks/exhaustive-deps

  const click = (n: PassiveNode) => {
    const at = plan.indexOf(n.id);
    if (at >= 0) {
      // clicking a planned node cuts the route back to just before it
      setPlan(plan.slice(0, at));
      setSelectedId(null);
      return;
    }
    // refunds, masteries and owned nodes keep the single-node preview
    if (refundMode || allocated.has(n.id) || n.id === myStart || n.kind === 'mastery') {
      setSelectedId(n.id);
      return;
    }
    const route = passiveRoute(s, n.id, plan);
    if (!route) {
      setSelectedId(n.id); // shows why it can't be reached
      return;
    }
    setPlan([...plan, ...route]);
    setSelectedId(null);
  };

  const confirmPlan = () => {
    game.act((st, ctx) => {
      for (const id of plan) {
        const err = allocate(st, ctx, id);
        if (err) {
          ctx.emit({ t: 'info', text: `${PASSIVE_BY_ID[id]?.name ?? id}: ${err}`, tone: 'warn' });
          break;
        }
      }
    });
    setPlan([]);
  };

  return (
    <>
      <div className="tree-top-bar">
        {/* Row 1: Profile Manager & Active Linked Loadout Badges */}
        <div className="tree-profile-row">
          <div className="tree-profile-tabs">
            {profileNumbers.map((num) => {
              const prof = profiles.find((p) => p.id === `profile_${num}`) ?? { name: `Profile ${num}` };
              const unlocked = isProfileUnlocked(s, `profile_${num}`);
              const isActive = `profile_${num}` === activeProfileId;
              return (
                <button
                  key={num}
                  className={`tree-profile-tab ${isActive ? 'active' : ''} ${!unlocked ? 'locked' : ''}`}
                  onClick={() => switchProfile(num)}
                  title={!unlocked ? (num === 2 ? 'Unlocks at Act 6' : 'Unlocks at Tier 5 Maps') : `Switch to ${prof.name}`}
                >
                  {prof.name}
                  {!unlocked && <span className="tree-lock-icon">🔒</span>}
                </button>
              );
            })}
          </div>

          <button
            className="btn sm ghost tree-settings-btn"
            onClick={() => setSettingsOpen(true)}
            title="Profile settings and cross-linking"
          >
            ⚙ Settings
          </button>

          <span className="spacer" />

          {linkedBadges.length > 0 ? (
            <span
              className="chip linked-badge"
              onClick={() => setSettingsOpen(true)}
              title="Click to edit profile loadout links"
              style={{ cursor: 'pointer' }}
            >
              Linked: {linkedBadges.join(', ')}
            </span>
          ) : (
            <span
              className="chip dim linked-badge-empty"
              onClick={() => setSettingsOpen(true)}
              title="Click to configure loadout linking"
              style={{ cursor: 'pointer' }}
            >
              + Link Loadouts
            </span>
          )}
        </div>

        <div className="tree-purse">
          <Points kind="passive" left={s.passivePoints} total={totalPassive} label="Passive points" tip="Used for every node except masteries. Most nodes cost 1." />
          <Points kind="mastery" left={s.masteryPoints} total={totalMastery} label="Mastery points" tip="Used for cluster mastery sockets" />
          <button
            className={`tree-regret ${refundMode ? 'active' : ''}`}
            aria-pressed={refundMode}
            onClick={() => setRefundMode(!refundMode)}
            title={refundMode ? 'Click to exit refund mode' : 'Click to enter refund mode, then select an allocated node'}
          >
            <MatIcon id="regret" size={34} />
            <span><b>{refundMode ? 'Refunding' : 'Refund'}</b><small className="num">{s.storage.bank.regret ?? 0} Orbs of Regret</small></span>
          </button>
        </div>

        {/* Row 3: search */}
        {search}
      </div>

      <TreeCanvas
        nodes={PASSIVE_NODES}
        byId={PASSIVE_BY_ID}
        size={CHAR_TREE_SIZE}
        maxZoom={CHAR_TREE_ZOOM}
        version={`${myStart}|${s.passives.join(',')}|${s.passivePoints}|${s.masteryPoints}|${plan.join(',')}`}
        pending={pending}
        focus={focus}
        areaNames={pocketNames()}
        goTo={goTo}
        linkClass={roadLink}
        overlay={(fullscreen) => <>
          {fullscreen && <div className="tree-overlay tree-search-float">{search}</div>}
          {s.passives.length === 0 && plan.length === 0 && !selected && <p className="tree-begin">Pick a glowing node next to your class</p>}
        </>}
        isOn={isOn}
        canTake={canTake}
        matches={matches}
        labels={classLabels()}
        renderNode={(n, on, can) => <PassiveNodeShape node={n} color={REGION_COLOR[n.region]} on={on} can={can} mine={n.id === myStart} />}
        tip={(n) => <CharacterNodeTip s={s} n={n} plan={plan} />}
        onClick={click}
        selectedId={selectedId}
        selection={selected ? (
          <CharacterNodeSelection
            s={s}
            n={selected}
            refundMode={refundMode}
            onClose={() => setSelectedId(null)}
            onMastery={() => setPicker(selected)}
          />
        ) : plan.length > 0 ? (
          <PlannedRoutePanel s={s} plan={plan} onConfirm={confirmPlan} onCancel={() => setPlan([])} />
        ) : null}
        interactionHint="Drag to pan · scroll to zoom · click a node to plan a route there"
        tutId={(id) => (s.passives.length === 0 && canTake(id) ? 'tree-start' : undefined)}
        backdrop={CHAR_BACKDROP}
      />

      <div className="tree-key">
        <span>
          <svg width="18" height="18" viewBox="-12 -12 24 24">
            <circle r="9" fill="#1c1f28" stroke="#4a5060" strokeWidth="3" />
          </svg>
          Small
        </span>
        <span>
          <svg width="22" height="22" viewBox="-14 -14 28 28">
            <circle r="12" fill="#1c1f28" stroke="#4a5060" strokeWidth="3" />
          </svg>
          Notable
        </span>
        <span>
          <svg width="22" height="22" viewBox="-14 -14 28 28">
            <polygon points={hexPoints(11)} fill="#1c1f28" stroke="#a855f7" strokeWidth="2.5" />
          </svg>
          Mastery Socket
        </span>
        <span>
          <svg width="24" height="24" viewBox="-16 -16 32 32">
            <rect x="-10" y="-10" width="20" height="20" rx="4" transform="rotate(45)" fill="#1c1f28" stroke="#4a5060" strokeWidth="3" />
          </svg>
          Keystone
        </span>
        <span>
          <svg width="24" height="24" viewBox="-16 -16 32 32">
            <circle r="12" fill="#031525" stroke="#00f0ff" strokeWidth="2" strokeDasharray="3 3" />
            <circle r="5" fill="#00f0ff" />
          </svg>
          Cosmic Gateway
        </span>
        <span>
          <svg width="24" height="24" viewBox="-16 -16 32 32">
            <polygon points="0,-12 12,0 0,12 -12,0" fill="#1c0508" stroke="#ff2a4b" strokeWidth="2" />
          </svg>
          Doomed Gate
        </span>
        <span>
          <svg width="24" height="24" viewBox="-16 -16 32 32">
            <polygon points={starPoints(8, 6, 13)} fill="#1f0815" stroke="#ff3d9a" strokeWidth="2" />
          </svg>
          Celestial Keystone
        </span>
        <span>
          <svg width="22" height="22" viewBox="-14 -14 28 28">
            <circle r="12" fill="none" stroke="var(--accent-2)" strokeWidth="2" strokeDasharray="4 3" />
            <circle r="7" fill="#1c1f28" stroke="#4a5060" strokeWidth="2.5" />
          </svg>
          Class mechanic
        </span>
      </div>

      <div className="tree-sum">
        <h2>From your tree</h2>
        {totals.length === 0 ? (
          <div className="dim">Nothing yet. Start next to your class.</div>
        ) : (
          <div className="tree-totals">
            {totals.map((l) => (
              <span key={l} className="mod">
                {l}
              </span>
            ))}
          </div>
        )}
      </div>
      {picker && <MasteryPicker s={s} n={picker} onClose={() => setPicker(null)} />}
      {settingsOpen && <ProfileSettingsModal s={s} profile={activeProfile} onSave={handleSaveProfile} onClose={() => setSettingsOpen(false)} />}
    </>
  );
}

// ---------- skilling tree ----------

function SkillNodeTip({ s, n }: { s: GameState; n: SkillTreeNode }) {
  if (n.id === SKILL_TREE_START) return <div className="tip">{n.desc}</div>;
  const allocated = s.skillPassives.includes(n.id);
  const reason = allocated ? refundSkillNodeReason(s, n.id) : skillNodeReason(s, n.id);
  return (
    <div className="tip" style={{ minWidth: 220 }}>
      <div className="tip-title" style={{ color: n.kind === 'keystone' ? 'var(--unique)' : n.kind === 'notable' ? 'var(--accent-2)' : 'var(--text)' }}>
        {n.name}
        <span className="dim" style={{ fontWeight: 400, marginLeft: 6, fontSize: 'var(--fs-xs)' }}>
          {n.kind} · {n.branch === 'core' ? 'Core' : n.branch === 'bridge' ? 'Bridge' : SKILLS[n.branch].name}
        </span>
      </div>
      <div className="mod">{n.desc}</div>
      {n.req && (
        <div className="dim small">
          Requires {SKILLS[n.req.skill].name} level {n.req.level}
        </div>
      )}
      {n.bridgeReq && (
        <div className="dim small">
          Bridge: {SKILLS[n.bridgeReq[0]].name} ↔ {SKILLS[n.bridgeReq[1]].name}
        </div>
      )}
      <div className={reason ? 'warn' : 'good'} style={{ marginTop: 6, fontSize: 'var(--fs-xs)' }}>
        {reason ?? (allocated ? 'Click to refund (1 Orb of Regret)' : 'Click to learn')}
      </div>
    </div>
  );
}

const SKILL_BACKDROP = { href: placeArt('grove'), x: -2500, y: -1230, width: 5000, height: 2277 };

/** Branch names placed just outside each branch's two forks. */
const SKILL_LABELS = Array.from(
  new Map(
    SKILL_TREE_NODES.filter((n) => n.id.endsWith('_t1') && n.branch !== 'core' && n.branch !== 'bridge').map((n) => [
      n.branch,
      {
        text: SKILLS[n.branch as SkillId].name,
        x: Math.round(n.x * 2.8 + Math.sign(Math.round(n.x)) * (window.innerWidth <= 700 ? 10 : 45)),
        y: Math.round(n.y * 2.8),
        icon: n.branch,
        color: BRANCH_COLOR[n.branch] ?? '#d2a659',
        size: 30,
      },
    ]),
  ).values(),
);

function SkillingTree({ s }: { s: GameState }) {
  const allocated = new Set(s.skillPassives);
  const isOn = (id: string) => id === SKILL_TREE_START || allocated.has(id);
  const canTake = (id: string) => !isOn(id) && skillNodeReason(s, id) === null;
  return (
    <>
      <div className="tree-purse">
        <Points kind="skilling" left={skillPointsLeft(s)} total={skillTreePoints(s)} label="Skilling points" tip="1 point per 10 total levels across all your life skills. The whole tree can't be filled, so specialise." />
        <span className="tree-regret" title="Refunding a node costs one"><MatIcon id="regret" size={34} /><span><b className="num">{s.storage.bank.regret ?? 0}</b><small>Orbs of Regret</small></span></span>
        <small className="tree-earn">+1 point for every 10 skill levels</small>
      </div>
      <div className="skill-tree">
      {allocated.size === 0 && skillPointsLeft(s) > 0 && <p className="tree-begin">Pick a glowing node</p>}
      <TreeCanvas
        nodes={SKILL_TREE_NODES}
        byId={SKILL_TREE_BY_ID}
        size={window.innerWidth <= 700 ? 1560 : 1420}
        version={`${s.skillPassives.join(',')}|${skillPointsLeft(s)}|${JSON.stringify(s.skills)}`}
        isOn={isOn}
        canTake={canTake}
        matches={null}
        labels={SKILL_LABELS}
        backdrop={SKILL_BACKDROP}
        tutId={(id) => (s.skillPassives.length === 0 && canTake(id) ? 'tree-start' : undefined)}
        renderNode={(n, on, can) => <g className="skill-node" style={{ '--branch': BRANCH_COLOR[n.branch] } as CSSProperties}><NodeShape kind={n.kind} color={BRANCH_COLOR[n.branch]} on={on} can={can} /></g>}
        tip={(n) => <SkillNodeTip s={s} n={n} />}
        onClick={(n) => {
          if (n.id === SKILL_TREE_START) return;
          if (allocated.has(n.id)) game.act((st, ctx) => refundSkillNode(st, ctx, n.id));
          else game.act((st, ctx) => allocateSkillNode(st, ctx, n.id));
        }}
      />
      </div>
    </>
  );
}

// ---------- ascendancy ----------

/** One ascendancy written out in full, for reading before you commit to it. */
function AscendancyCard({ a, action }: { a: AscendancyDef; action: ReactNode }) {
  const color = classDef(a.classId).color;
  return (
    <section className="asc-card" style={{ '--asc': color } as CSSProperties} aria-label={a.name}>
      <div className="asc-face"><img src={heroArt(a.classId)} alt="" draggable={false} /></div>
      <h2>{a.name}</h2>
      <p className="asc-quote">“{a.quote}”</p>
      <p>{a.plays}</p>
      <p className="asc-rule"><GameIcon name="bolt" size={18} /> <span>{a.gate.desc}</span></p>
      {[
        { title: `${a.name} paths`, nodes: a.signatureNotables },
        { title: 'Class mechanic paths', nodes: a.mechanicNotables },
        { title: 'Capstones', nodes: a.capstones },
      ].map((group) => (
        <details key={group.title}>
          <summary>{group.title}: {group.nodes.map((n) => n.name).join(', ')}</summary>
          {group.nodes.map((n) => <p key={n.id}><b>{n.name}:</b> {n.desc}</p>)}
        </details>
      ))}
      {action}
    </section>
  );
}

function AscendancyChoice({ s }: { s: GameState }) {
  const [picked, setPicked] = useState<AscendancyDef | null>(null);
  return (
    <>
      <p className="asc-ask"><b>Choose your ascendancy.</b> Its first power is free. Switching later costs a Divine Orb, and an Orb of Regret per node.</p>
      <div className="asc-choice">
        {ascendanciesOf(s.character.classId).map((a) => (
          <AscendancyCard
            key={a.id}
            a={a}
            action={
              <button className="btn primary" disabled={!!chooseReason(s, a.id)} onClick={() => setPicked(a)}>
                Choose {a.name}
              </button>
            }
          />
        ))}
      </div>
      {picked && (
        <div className="modal-backdrop" onClick={() => setPicked(null)}>
          <div className="card modal" onClick={(e) => e.stopPropagation()}>
            <div className="card-title">Choose {picked.name}?</div>
            <p className="muted" style={{ marginTop: 0, fontSize: 'var(--fs-sm)' }}>
              {picked.gate.desc}
            </p>
            <div className="row" style={{ justifyContent: 'flex-end' }}>
              <button className="btn sm ghost" onClick={() => setPicked(null)}>
                Not yet
              </button>
              <button className="btn sm" onClick={() => game.act((st, ctx) => chooseAscendancy(st, ctx, picked.id))}>
                Ascend
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function AscNodeTip({ s, n }: { s: GameState; n: AscendancyNode }) {
  const allocated = s.ascendancy.nodes.includes(n.id);
  const reason = n.kind === 'gate' ? null : allocated ? refundAscReason(s, n.id) : ascNodeReason(s, n.id);
  return (
    <div className="tip" style={{ minWidth: 240, maxWidth: 320 }}>
      <div className="tip-title" style={{ color: n.kind === 'capstone' ? 'var(--unique)' : n.kind === 'small' ? 'var(--text)' : 'var(--accent-2)' }}>
        {n.name}
        <span className="dim" style={{ fontWeight: 400, marginLeft: 6, fontSize: 'var(--fs-xs)' }}>
          {n.kind}
        </span>
      </div>
      {(n.desc ? [n.desc] : describeStats(n.stats)).map((l) => (
        <div key={l} className="mod">
          {l}
        </div>
      ))}
      <div className={reason ? 'warn' : 'good'} style={{ marginTop: 6, fontSize: 'var(--fs-xs)' }}>
        {n.kind === 'gate' ? 'Free with your ascendancy' : (reason ?? (allocated ? 'Click to refund (1 Orb of Regret)' : 'Click to allocate'))}
      </div>
    </div>
  );
}

const ASC_SHAPE: Record<AscendancyNode['kind'], string> = { gate: 'start', small: 'small', notable: 'notable', capstone: 'keystone' };

const RELEASES: { id: NovaRelease; label: string; rule?: 'enemyCasting' | 'lifeBelow' }[] = [
  { id: 'full', label: 'When all 3 are stored' },
  { id: 'windup', label: 'On a boss wind-up, else at 3', rule: 'enemyCasting' },
  { id: 'lifeLow', label: 'When life is below half', rule: 'lifeBelow' },
  { id: 'manual', label: 'Only when I click' },
];

function AscendancySettings({ s, a }: { s: GameState; a: AscendancyDef }) {
  if (a.id === 'falconer') {
    const hawk = s.ascendancy.hawk;
    return (
      <div className="row wrap">
        <span className="muted">Your hawk goes for</span>
        <select className="input sm" value={hawk.priority} onChange={(e) => game.act((st) => void (st.ascendancy.hawk = { ...st.ascendancy.hawk, priority: e.target.value as TargetPriority }))}>
          {PRIORITIES.map((p) => (
            <option key={p.id} value={p.id}>
              {p.label}
            </option>
          ))}
        </select>
        <select className="input sm" value={hawk.order} onChange={(e) => game.act((st) => void (st.ascendancy.hawk = { ...st.ascendancy.hawk, order: e.target.value as TargetOrder }))}>
          {ORDERS.map((o) => (
            <option key={o.id} value={o.id}>
              {o.label}
            </option>
          ))}
        </select>
      </div>
    );
  }
  if (a.id === 'lightkeeper') {
    return (
      <div className="row wrap">
        <span className="muted">Release stored novas</span>
        <select className="input sm" value={s.ascendancy.release} onChange={(e) => game.act((st) => void (st.ascendancy.release = e.target.value as NovaRelease))}>
          {RELEASES.map((r) => (
            <option key={r.id} value={r.id} disabled={!!(r.rule && ruleLockReason(s, r.rule))}>
              {r.label}
              {r.rule && ruleLockReason(s, r.rule) ? ` (${ruleLockReason(s, r.rule)})` : ''}
            </option>
          ))}
        </select>
      </div>
    );
  }
  return null;
}

function AscendancyTree({ s, a }: { s: GameState; a: AscendancyDef }) {
  const allocated = new Set(s.ascendancy.nodes);
  const color = classDef(a.classId).color;
  const isOn = (id: string) => id === a.gate.id || allocated.has(id);
  const canTake = (id: string) => !isOn(id) && ascNodeReason(s, id) === null;
  const other = ascendanciesOf(a.classId).find((x) => x.id !== a.id)!;
  const cost = switchCost(s);
  const names = useMemo(
    () => a.nodes.filter((n) => n.kind !== 'small').map((n) => ({ text: n.name, x: n.x, y: n.y + (n.kind === 'capstone' ? 56 : 44), color: n.kind === 'capstone' ? 'var(--unique)' : 'var(--accent-2)', size: 17 })),
    [a],
  );
  return (
    <>
      <div className="tree-purse">
        <Points kind="ascendancy" left={ascendancyPointsLeft(s)} total={s.ascendancy.points} label="Ascendancy points" tip="Trials are the only way to earn these" />
        <span className="tree-regret"><MatIcon id="regret" size={34} /><span><b className="num">{s.storage.bank.regret ?? 0}</b><small>Orbs of Regret</small></span></span>
        <span className="tree-regret"><MatIcon id="divine" size={34} /><span><b className="num">{s.storage.bank.divine ?? 0}</b><small>Divine Orbs</small></span></span>
        <span className="spacer" />
        <AscendancySettings s={s} a={a} />
      </div>
      <TreeCanvas
        nodes={a.nodes}
        byId={ASCENDANCY_NODE_BY_ID}
        size={900}
        maxZoom={1.6}
        version={`${a.id}|${s.ascendancy.nodes.join(',')}|${ascendancyPointsLeft(s)}|${s.ascendancy.trials}`}
        names={names}
        isOn={isOn}
        canTake={canTake}
        matches={null}
        renderNode={(n, on, can) => (
          <NodeShape kind={ASC_SHAPE[n.kind]} color={color} on={on} can={can} />
        )}
        tip={(n) => <AscNodeTip s={s} n={n} />}
        onClick={(n) => {
          if (n.kind === 'gate') return;
          if (allocated.has(n.id)) game.act((st, ctx) => refundAscNode(st, ctx, n.id));
          else game.act((st, ctx) => allocateAscNode(st, ctx, n.id));
        }}
      />
      <AscendancyCard
        a={other}
        action={
          <button className="btn sm" disabled={!!switchReason(s, other.id)} title={switchReason(s, other.id) ?? ''} onClick={() => game.act((st, ctx) => switchAscendancy(st, ctx, other.id as AscendancyId))}>
            Switch to {other.name} ({SWITCH_MATERIAL_COST} Divine Orb{cost.regret ? ` + ${cost.regret} Orb${cost.regret === 1 ? '' : 's'} of Regret` : ''})
          </button>
        }
      />
    </>
  );
}

/** Where every point comes from. No trial locks individual nodes. */
function TrialList({ s }: { s: GameState }) {
  return (
    <ol className="trial-road" aria-label="Trials">
      {TRIALS.map((t) => (
        <li key={t.n} className={s.ascendancy.trials >= t.n ? 'done' : s.ascendancy.trials + 1 === t.n ? 'next' : ''} title={t.result}>
          <i>{s.ascendancy.trials >= t.n ? '✓' : t.n}</i>
          <b>{t.name}</b>
          <small>{t.place}, +{t.points} points{s.ascendancy.trials >= t.n ? ', passed' : ''}</small>
        </li>
      ))}
    </ol>
  );
}

function AscendancyPane({ s }: { s: GameState }) {
  const a = currentAscendancy(s);
  return (
    <>
      <TrialList s={s} />
      {a ? <AscendancyTree s={s} a={a} /> : <AscendancyChoice s={s} />}
    </>
  );
}

/** Points left to spend, as one big coin. It glows while there are some. */
const POINT_ART = {
  passive: new URL('../../assets/items/points/passive.png', import.meta.url).href,
  mastery: new URL('../../assets/items/points/mastery.png', import.meta.url).href,
  skilling: new URL('../../assets/items/points/skilling.png', import.meta.url).href,
  ascendancy: new URL('../../assets/items/points/ascendancy.png', import.meta.url).href,
};

/** A kind of point: its picture, how many you have left, and how many you've earned. */
function Points({ kind, left, total, label, tip }: { kind: keyof typeof POINT_ART; left: number; total: number; label: string; tip: string }) {
  return (
    <span className={`tree-points ${kind} ${left > 0 ? 'lit' : ''}`} title={tip}>
      <img src={POINT_ART[kind]} alt="" width={36} height={36} draggable={false} />
      <b className="num">{left}</b>
      <span>{label}<small className="num">{left > 0 ? `of ${total} to spend` : `all ${total} spent`}</small></span>
    </span>
  );
}

type TreeTab = 'character' | 'skilling' | 'ascendancy';

export function TreePage() {
  const s = useGame();
  const [picked, setTab] = useState<TreeTab>('character');
  const ascends = canAscend(s);
  const classic = isClassic(s);
  const tab = (picked === 'ascendancy' && !ascends) || (picked === 'skilling' && classic) ? 'character' : picked;
  const ascBadge = !s.ascendancy.id ? 1 : ascendancyPointsLeft(s);
  return (
    <div className={`page wide tree-page at-${tab}`}>
      <header className="tree-head">
        <h1>Passive Tree</h1>
        <PictureTabs<TreeTab>
          label="Trees"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'character', label: 'Character', art: <img src={heroArt(s.character.classId)} alt="" />, note: 'Combat', alert: pointsLeft(s) > 0 },
            ...(classic ? [] : [{ id: 'skilling' as const, label: 'Skilling', art: <GameIcon name="mining" size={30} />, note: 'Gathering and crafting', alert: skillPointsLeft(s) > 0 }]),
            ...(ascends ? [{ id: 'ascendancy' as const, label: 'Ascendancy', art: <GameIcon name="trophy" size={30} />, note: currentAscendancy(s)?.name ?? 'Choose one', alert: ascBadge > 0 }] : []),
          ]}
        />
      </header>
      {tab === 'character' ? <CharacterTree s={s} /> : tab === 'skilling' ? <SkillingTree s={s} /> : <AscendancyPane s={s} />}
    </div>
  );
}
