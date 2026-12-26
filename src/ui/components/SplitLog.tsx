import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { columnProfile, logWindow, massShare, splitResult, type SwingResult } from '../../engine/minigame';
import { useGame } from '../../game';
import axeArt from '../../assets/ui/decorations/axe.png';
import type { GameState } from '../../engine/types';

/*
 * Woodcutting's chopping block (docs/WOODCUTTING_GIANTS.md). A log from the tree you're felling lies on the block: five
 * shapes in every wood, drawn by scripts/scenes.py, mirrored and trimmed so each one balances somewhere new. The axe is
 * the game's own axe icon. The split is judged on the picture itself: each pixel column of the log weighs what is solid
 * in it, so the branch and the bumps count toward their side.
 */

const LOGS = import.meta.glob<string>('../../assets/woodcutting/logs/*.webp', { eager: true, import: 'default', query: '?url&no-inline' });
const SHAPES = 5;
/** the fresh-cut face of each wood: its colour, its rings and its bark */
const FACE: Record<string, [string, string, string]> = {
  ash: ['#ecd9b2', '#c9a873', '#8f877a'], oak: ['#dfb277', '#a8713c', '#4a321f'], yew: ['#eda06a', '#bd6238', '#5e2c1e'], ironwood: ['#a9b2bf', '#6f7988', '#343a45'],
  ancient: ['#c4b486', '#8d7a4a', '#352c1c'], spirit: ['#bfeaff', '#6ab4e0', '#2c5474'], worldwood: ['#ffe28a', '#d9992c', '#5c3d12'],
};
const woodOf = (s: GameState) => { const id = s.giant.current?.region ?? 'oak'; return id in FACE ? id : 'oak'; };

const VB_W = 360;
const VB_H = 250;
const BLOCK_TOP = 200;
const IMG_W = 300;
const STRIKE_MS = 120;
const NEXT_MS = 750;

/** The axe icon is 32px; its blade edge's middle is here, and turning it by STRIKE_ANGLE points the edge straight down. */
const AXE_EDGE = { x: 24.5, y: 16.5 };
const AXE_SCALE = 3.6;
const STRIKE_ANGLE = 58;
const READY_ANGLE = 30;

/** `body` is the top edge without the branches, for drawing the cut faces */
interface LogShape { ratio: number; cols: number[]; top: number[]; bottom: number[]; body: number[] }
const shapes: Record<string, LogShape> = {};
const loading: Record<string, Promise<void>> = {};

/** Reads a log picture once: how solid each column is, and where its top and bottom edges are. */
function loadShape(src: string): Promise<void> {
  loading[src] ??= new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = img.width;
      c.height = img.height;
      const g = c.getContext('2d');
      if (!g) return reject(new Error('no canvas'));
      g.drawImage(img, 0, 0);
      const { data, width, height } = g.getImageData(0, 0, img.width, img.height);
      const top = new Array<number>(width).fill(1);
      const bottom = new Array<number>(width).fill(0);
      for (let x = 0; x < width; x++) {
        for (let y = 0; y < height; y++) {
          if (data[(y * width + x) * 4 + 3] > 120) {
            top[x] = Math.min(top[x], y / height);
            bottom[x] = Math.max(bottom[x], y / height);
          }
        }
      }
      const near = (a: number[], x: number, pick: (...n: number[]) => number) => pick(...a.slice(Math.max(0, x - 55), x + 56));
      const low = top.map((_, x) => near(top, x, Math.max));
      shapes[src] = { ratio: height / width, cols: columnProfile(data, width, height), top, bottom, body: low.map((_, x) => near(low, x, Math.min)) };
      resolve();
    };
    img.onerror = reject;
    img.src = src;
  });
  return loading[src];
}

interface Variant { wood: string; src: string; flip: boolean; trimL: number; trimR: number; squash: number }

function newVariant(wood: string, twisted: boolean, last?: string): Variant {
  const trim = twisted ? 0.34 : 0.22;
  const all = Array.from({ length: SHAPES }, (_, k) => LOGS[`../../assets/woodcutting/logs/${wood}_${k}.webp`]).filter((x) => x !== last);
  return { wood, src: all[Math.floor(Math.random() * all.length)], flip: Math.random() < 0.5, trimL: Math.random() * trim, trimR: Math.random() * trim, squash: 0.88 + Math.random() * 0.2 };
}

/** Loads the picture for a log and says when it is ready to draw. */
function useShape(src: string): LogShape | undefined {
  const [, ready] = useState('');
  useEffect(() => {
    let here = true;
    void loadShape(src).then(() => { if (here) ready(src); });
    return () => { here = false; };
  }, [src]);
  return shapes[src];
}

/** Where a variant sits on the block, in view units. */
function layout(v: Variant) {
  const imgH = IMG_W * (shapes[v.src]?.ratio ?? 0.4) * v.squash;
  const visW = IMG_W * (1 - v.trimL - v.trimR);
  const visX0 = (VB_W - visW) / 2;
  return { imgH, visW, visX0, imgX: visX0 - v.trimL * IMG_W, imgY: BLOCK_TOP + 3 - imgH };
}

/** One of the log's edges, in view units, `at` (0 to 1) across what you see. */
function edgeAt(v: Variant, at: number, edge: 'top' | 'bottom' | 'body'): number {
  const { imgH, imgY } = layout(v);
  const line = shapes[v.src]?.[edge];
  if (!line) return imgY + imgH * 0.35;
  const shown = v.trimL + Math.min(1, Math.max(0, at)) * (1 - v.trimL - v.trimR);
  return imgY + line[Math.min(line.length - 1, Math.max(0, Math.round((v.flip ? 1 - shown : shown) * (line.length - 1))))] * imgH;
}

/** A piece of the log: rounded where it was sawn on the left, and showing its rings on the right. */
function LogPicture({ v, from, to, id }: { v: Variant; from: number; to: number; id: string }) {
  if (!shapes[v.src]) return null;
  const { imgH, visW, visX0, imgX, imgY } = layout(v);
  const x0 = visX0 + from * visW, x1 = visX0 + to * visW;
  const end = (at: number) => { const a = edgeAt(v, at, 'body'), b = edgeAt(v, at, 'bottom'); return { a, b, y: (a + b) / 2, ry: Math.max(1, (b - a) / 2) }; };
  const l = end(from), r = end(to), lx = Math.min(l.ry * 0.3, (x1 - x0) / 2), rx = r.ry * 0.3;
  const [wood, ring, bark] = FACE[v.wood];
  return (
    <>
      <clipPath id={id}><path d={`M${x0 + lx} 0 H${x1} V${VB_H} H${x0 + lx} V${l.b} A${lx} ${l.ry} 0 0 1 ${x0 + lx} ${l.a} Z`} /></clipPath>
      <g clipPath={`url(#${id})`}>
        <image href={v.src} width={IMG_W} height={imgH} preserveAspectRatio="none" transform={`translate(${imgX + (v.flip ? IMG_W : 0)} ${imgY}) scale(${v.flip ? -1 : 1} 1)`} />
      </g>
      <g transform={`translate(${x1} ${r.y})`} fill="none" strokeWidth="1.6">
        <ellipse rx={rx} ry={r.ry} fill={wood} stroke={bark} strokeWidth="3.5" />
        {[0.72, 0.48, 0.24].map((k) => <ellipse key={k} rx={rx * k} ry={r.ry * k} stroke={ring} />)}
        <path d={`M0 0 L${rx * 0.5} ${-r.ry * 0.62}`} stroke={ring} />
      </g>
    </>
  );
}

/** An old stump, cut flat, with the marks of every log before this one. */
function Block() {
  const y = BLOCK_TOP + 4;
  return (
    <g aria-hidden="true">
      <path className="split-stump" d={`M14 ${y} Q22 ${y + 26} 8 ${VB_H} H352 Q338 ${y + 26} 346 ${y} Z`} />
      <path className="split-stump-bark" d={`M44 ${y + 16} Q50 ${y + 32} 42 ${VB_H} M96 ${y + 20} Q92 ${y + 34} 98 ${VB_H} M150 ${y + 22} V${VB_H} M212 ${y + 22} Q216 ${y + 36} 210 ${VB_H} M268 ${y + 20} Q264 ${y + 34} 270 ${VB_H} M318 ${y + 15} Q312 ${y + 32} 320 ${VB_H}`} />
      <ellipse className="split-stump-top" cx={VB_W / 2} cy={y} rx="166" ry="15" />
      <ellipse className="split-stump-ring" cx={VB_W / 2} cy={y} rx="122" ry="10.5" />
      <ellipse className="split-stump-ring" cx={VB_W / 2} cy={y} rx="74" ry="6" />
      <ellipse className="split-shadow" cx={VB_W / 2} cy={y} rx="146" ry="7" />
    </g>
  );
}

function Axe({ x, y, angle, moving }: { x: number; y: number; angle: number; moving?: boolean }) {
  return (
    <g className="split-axe" style={{ transform: `translate(${x}px, ${y}px) rotate(${angle}deg)`, transitionDuration: moving ? `${STRIKE_MS}ms` : undefined }}>
      <g transform={`scale(${AXE_SCALE}) translate(${-AXE_EDGE.x} ${-AXE_EDGE.y})`}>
        <image href={axeArt} width="32" height="32" className="split-axe-art" />
      </g>
    </g>
  );
}

/** Split the log: aim the axe along it and tap. No timer. */
export function SplitGame({ onSwing }: { onSwing: (r: SwingResult) => void }) {
  const s = useGame();
  const twisted = !!s.giant.current?.quirks.includes('twisted');
  const wood = woodOf(s);
  const [v, setV] = useState(() => newVariant(wood, twisted));
  const shape = useShape(v.src);
  const [phase, setPhase] = useState<'ready' | 'strike' | 'split'>('ready');
  const [cut, setCut] = useState<{ at: number; left: number; n: number } | null>(null);
  const [aim, setAim] = useState(0.5);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const profile = shape ? logWindow(shape.cols, v.flip, v.trimL, v.trimR) : [1];
  const { visW, visX0 } = layout(v);
  const xAt = (at: number) => visX0 + at * visW;

  const chop = (at: number) => {
    if (phase !== 'ready' || !shape) return;
    const left = massShare(profile, at);
    setCut({ at, left, n: Math.random() });
    setPhase('strike');
    timers.current.push(setTimeout(() => {
      setPhase('split');
      onSwing(splitResult(left));
    }, STRIKE_MS));
    timers.current.push(setTimeout(() => {
      setCut(null);
      setPhase('ready');
      setV(newVariant(wood, twisted, v.src));
    }, STRIKE_MS + NEXT_MS));
  };
  const across = (e: ReactPointerEvent<SVGSVGElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    return Math.min(1, Math.max(0, ((e.clientX - box.left) / box.width * VB_W - visX0) / visW));
  };

  const at = cut?.at ?? aim;
  let peak = BLOCK_TOP;
  for (let i = 0; i <= 20; i++) peak = Math.min(peak, edgeAt(v, i / 20, 'top'));
  const landY = edgeAt(v, at, 'top');
  const off = cut ? Math.abs(cut.left - 50) : 0;
  const grade = cut ? splitResult(cut.left) : '';
  const axeY = phase === 'ready' ? Math.max(30, peak - 26) : phase === 'strike' ? landY : landY + 6;

  return (
    <div className="mini-split">
      <svg
        className={`mini-split-log ${phase}`}
        viewBox={`0 0 ${VB_W} ${VB_H}`}
        role="button"
        tabIndex={0}
        aria-label="Split the log: move the axe along the log and tap to swing, or use the arrow keys and Enter"
        onPointerMove={(e) => { if (phase === 'ready') setAim(across(e)); }}
        onPointerDown={(e) => { if (phase !== 'ready') return; const a = across(e); setAim(a); chop(a); }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') { e.preventDefault(); setAim((a) => Math.max(0, a - 0.01)); }
          else if (e.key === 'ArrowRight') { e.preventDefault(); setAim((a) => Math.min(1, a + 0.01)); }
          else if ((e.key === 'Enter' || e.key === ' ') && !e.repeat) { e.preventDefault(); chop(aim); }
        }}
      >
        <Block />
        {phase === 'split' && cut ? (
          <>
            <g className="split-half left" style={{ transformOrigin: `${visX0}px ${BLOCK_TOP}px` }}>
              <LogPicture v={v} from={0} to={cut.at} id={`split-l-${cut.n}`} />
            </g>
            <g className="split-half right" style={{ transformOrigin: `${visX0 + visW}px ${BLOCK_TOP}px` }}>
              <LogPicture v={v} from={cut.at} to={1} id={`split-r-${cut.n}`} />
            </g>
            {[...Array(7)].map((_, i) => (
              <rect
                key={`${cut.n}-${i}`}
                className="split-chip"
                x={xAt(cut.at) - 2}
                y={landY}
                width="5"
                height="3"
                style={{ ['--dx' as string]: `${(i % 2 ? 1 : -1) * (12 + i * 8)}px`, ['--dy' as string]: `${-16 - (i * 9) % 26}px` }}
              />
            ))}
            <text className={`mini-split-pct ${grade}`} x={Math.max(26, visX0 - 6)} y={BLOCK_TOP + 40} textAnchor="middle">{Math.round(cut.left)}%</text>
            <text className={`mini-split-pct ${grade}`} x={Math.min(VB_W - 26, visX0 + visW + 6)} y={BLOCK_TOP + 40} textAnchor="middle">{Math.round(100 - cut.left)}%</text>
          </>
        ) : (
          <>
            <LogPicture v={v} from={0} to={1} id="split-whole" />
            {phase === 'ready' && <line className="mini-split-aim" x1={xAt(aim)} x2={xAt(aim)} y1={axeY + 6} y2={BLOCK_TOP + 2} />}
          </>
        )}
        <Axe x={xAt(at)} y={axeY} angle={phase === 'ready' ? READY_ANGLE : STRIKE_ANGLE} moving={phase === 'strike'} />
      </svg>
      {phase === 'split' && cut ? (
        <div className={`mini-split-foot mini-split-verdict ${grade}`}>
          {off <= 3 ? 'Perfect split!' : off <= 7 ? 'Clean split' : off <= 15 ? 'Lopsided' : 'Glanced off'}
        </div>
      ) : (
        <div className="mini-split-foot dim small">Line the axe up so both halves weigh the same. The branch counts toward its side.</div>
      )}
    </div>
  );
}

/** The chopping block while you are not felling: a log waiting, and the axe resting on the block. */
export function SplitIdle() {
  const wood = woodOf(useGame());
  const v: Variant = { wood, src: LOGS[`../../assets/woodcutting/logs/${wood}_0.webp`], flip: false, trimL: 0.05, trimR: 0.05, squash: 1 };
  useShape(v.src);
  return (
    <svg className="mini-split-log idle" viewBox={`0 0 ${VB_W} ${VB_H}`} aria-hidden="true">
      <Block />
      <LogPicture v={v} from={0} to={1} id="split-idle" />
      <Axe x={VB_W - 46} y={BLOCK_TOP + 4} angle={100} />
    </svg>
  );
}
