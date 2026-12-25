import { useEffect, useMemo, useRef, useState } from 'react';
import { baseDef } from '../../data/bases';
import { forgeBeatMs } from '../../data/forging';
import type { SkillAction } from '../../data/skills';
import { chooseForgeSong, dismissForgeRack, FORGE_SONGS, forgeRackItems, type ForgeSong } from '../../engine/forging';
import { itemName, openKinds } from '../../engine/items';
import { focusMult, focusOf, maxFocusSpeed, minigameSwing, overflowOf, strikeResult, type SwingResult } from '../../engine/minigame';
import type { GameState } from '../../engine/types';
import { game, useGame } from '../../game';
import { ProgressBar } from './common';
import { HelpTip } from './SkillHelp';
import { ItemCell } from './ItemView';
import { music } from '../music';
import './anvil-view.css';

const resultText: Record<SwingResult, string> = { double: 'Dead on! Double Focus', hit: 'Hit', weak: 'Weak', miss: 'Miss' };
const SINGING_TIP = 'About 1 in 500 forged pieces (higher as you complete Pattern book chapters) emerges Singing. Singing gear lets you choose +1 tier on all mods, +1 extra modifier, or +30% quality.';

function playBeat(audio: AudioContext) {
  const level = music.prefs.volume * 0.15;
  if (music.prefs.muted || level <= 0) return;
  const time = audio.currentTime;
  const note = audio.createOscillator();
  const volume = audio.createGain();
  note.type = 'triangle';
  note.frequency.setValueAtTime(880, time);
  volume.gain.setValueAtTime(level, time);
  volume.gain.exponentialRampToValueAtTime(0.001, time + 0.055);
  note.connect(volume).connect(audio.destination);
  note.start();
  note.stop(time + 0.055);
}

type Point = readonly [number, number];

/** A ring of points around (cx, cy), for round parts of an outline. */
function arc(cx: number, cy: number, rx: number, ry: number, from = 0, to = 360, steps = 10): Point[] {
  return Array.from({ length: steps + 1 }, (_, i) => {
    const angle = ((from + ((to - from) * i) / steps) * Math.PI) / 180;
    return [cx + rx * Math.cos(angle), cy + ry * Math.sin(angle)] as const;
  });
}

/** A rough outline of the piece on the anvil, in a 100×100 box. Closed outlines loop; open ones walk back and forth. */
function strikeOutline(baseId: string | undefined): { points: Point[]; closed: boolean } {
  const base = baseId ? baseDef(baseId) : undefined;
  const open = (points: Point[]) => ({ points, closed: false });
  const closed = (points: Point[]) => ({ points, closed: true });
  switch (base?.slot === 'weapon' ? base.family : base?.slot) {
    case 'axe': return open([[50, 90], [50, 18], [68, 10], [74, 28], [68, 46], [50, 38]]);
    case 'mace':
    case 'sceptre': return open([[50, 90], [50, 42], ...arc(50, 27, 15, 15, 90, 450, 12)]);
    case 'offhand': return closed([[25, 14], [75, 14], [76, 52], [50, 88], [24, 52]]);
    case 'helmet': return open([[24, 76], ...arc(50, 54, 26, 40, 180, 360, 10), [76, 76]]);
    case 'body': return closed([[32, 14], [68, 14], [82, 32], [70, 40], [70, 86], [30, 86], [30, 40], [18, 32]]);
    case 'gloves': return closed([[34, 88], [34, 44], [30, 22], [42, 18], [46, 36], [54, 14], [62, 36], [70, 26], [72, 50], [66, 88]]);
    case 'boots': return closed([[34, 12], [56, 12], [56, 62], [80, 70], [80, 86], [30, 86]]);
    case 'ring': return closed(arc(50, 50, 30, 30, 0, 360, 16).slice(0, -1));
    case 'amulet': return open([[22, 12], [50, 50], ...arc(50, 66, 13, 13, -90, 270, 12), [50, 50], [78, 12]]);
    case 'belt': return open([[10, 50], [40, 50], [40, 40], [60, 40], [60, 60], [40, 60], [40, 50], [90, 50]]);
    default: return open([[50, 8], [50, 64], [32, 64], [68, 64], [50, 64], [50, 92]]);
  }
}

/** Evenly spaced stops along an outline, a short step apart. */
function strikeStops(baseId: string | undefined): { stops: Point[]; outline: Point[]; closed: boolean } {
  const { points, closed } = strikeOutline(baseId);
  const path = closed ? [...points, points[0]] : points;
  const lengths = path.slice(1).map(([x, y], i) => Math.hypot(x - path[i][0], y - path[i][1]));
  const total = lengths.reduce((a, b) => a + b, 0);
  const count = Math.max(8, Math.round(total / 9));
  const stops: Point[] = [];
  for (let n = 0; n < count + (closed ? 0 : 1); n++) {
    let along = (total * n) / count;
    let i = 0;
    while (i < lengths.length - 1 && along > lengths[i]) along -= lengths[i++];
    const t = lengths[i] ? Math.min(1, along / lengths[i]) : 0;
    stops.push([path[i][0] + (path[i + 1][0] - path[i][0]) * t, path[i][1] + (path[i + 1][1] - path[i][1]) * t]);
  }
  // open outlines walk back along themselves rather than jumping to the start
  return { stops: closed ? stops : [...stops, ...stops.slice(1, -1).reverse()], outline: points, closed };
}

/** The shared Smithing timing windows, with the ring paced by the active recipe's metal. */
export function AnvilHammer({ recipe, s }: { recipe: SkillAction; s: GameState }) {
  const ring = useRef<HTMLSpanElement>(null);
  const spot = useRef<HTMLButtonElement>(null);
  const audio = useRef<AudioContext | null>(null);
  const beat = useRef({ at: 0, struck: false, chimed: false, playing: false, stop: 0 });
  const [sound, setSound] = useState(false);
  const [last, setLast] = useState<SwingResult | null>(null);
  const interval = forgeBeatMs(recipe);
  const soundEnabled = useRef(false);
  const { stops, outline, closed } = useMemo(() => strikeStops(recipe.baseId), [recipe.baseId]);

  useEffect(() => {
    const b = beat.current;
    b.at = performance.now() + interval;
    b.struck = false;
    b.chimed = false;
    b.playing = false;
    b.stop = 0;
    const place = () => {
      const [x, y] = stops[b.stop % stops.length];
      if (spot.current) {
        spot.current.style.left = `${x}%`;
        spot.current.style.top = `${y}%`;
      }
    };
    place();
    let frame = 0;
    const draw = (now: number) => {
      if (now - b.at > 260) {
        if (b.playing && !b.struck && now - b.at < interval) {
          setLast('miss');
          game.act((st) => minigameSwing(st, 'miss'));
          b.playing = false;
        }
        b.at += (Math.floor((now - b.at - 260) / interval) + 1) * interval;
        b.struck = false;
        b.chimed = false;
        // each beat lands a little further along the piece
        b.stop++;
        place();
      }
      if (now >= b.at && !b.chimed) {
        if (audio.current?.state === 'running' && soundEnabled.current) playBeat(audio.current);
        b.chimed = true;
      }
      const left = Math.min(1, Math.max(0, (b.at - now) / interval));
      if (ring.current) {
        ring.current.style.transform = `scale(${1 + 1.45 * left})`;
        ring.current.classList.toggle('on-beat', Math.abs(b.at - now) <= 45);
      }
      frame = requestAnimationFrame(draw);
    };
    frame = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(frame);
  }, [interval, stops]);

  useEffect(() => () => { if (audio.current) void audio.current.close().catch(() => {}); }, []);

  const toggleAudio = async () => {
    if (soundEnabled.current) {
      soundEnabled.current = false;
      setSound(false);
      return;
    }
    if (typeof AudioContext === 'undefined') return;
    try {
      audio.current ??= new AudioContext();
      await audio.current.resume();
      soundEnabled.current = true;
      setSound(true);
    } catch {
      setSound(false);
    }
  };

  const strike = () => {
    const b = beat.current;
    if (b.struck) return;
    b.playing = true;
    b.struck = true;
    const result = strikeResult(performance.now() - b.at);
    setLast(result);
    game.act((st) => minigameSwing(st, result));
  };

  return (
    <aside className="anvil-hammer">
      <b>Hammer on the beat</b>
      <span className="dim small">Strike the mark when the ring closes on it</span>
      <div className="anvil-strike"><div className="anvil-strike-field">
        <svg className="anvil-outline" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          {closed
            ? <polygon points={outline.map((p) => p.join(',')).join(' ')} />
            : <polyline points={outline.map((p) => p.join(',')).join(' ')} />}
        </svg>
        <button className="anvil-spot" ref={spot} onClick={strike} aria-label="Strike the anvil">
          <span className="anvil-target" /><span aria-hidden="true" className="anvil-beat" ref={ring} />
        </button>
      </div></div>
      <span className={last === 'miss' ? 'bad' : 'good'} aria-live="polite">{last ? resultText[last] : '\u00a0'}</span>
      <div className="anvil-focus">
        <div className="minigame-bars grow">
          <ProgressBar value={focusOf(s)} label="Focus" />
          <ProgressBar value={overflowOf(s)} color="var(--accent)" className="minigame-overflow" />
        </div>
        <span className="num small" title={`Focus speeds up forging, up to +${Math.round(maxFocusSpeed(s, 'smithing') * 100)}%. Focus past full holds the bonus longer.`}>
          +{Math.round((focusMult(s, 'smithing') - 1) * 100)}% speed
        </span>
      </div>
      <button className="btn sm ghost" onClick={() => void toggleAudio()} aria-pressed={sound}>Beat sound {sound ? 'on' : 'off'}</button>
    </aside>
  );
}

export function ForgeRack({ includeSongs = false }: { includeSongs?: boolean } = {}) {
  const s = useGame();
  const [choosing, setChoosing] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const offline = new Set(s.forging.rack);
  const items = forgeRackItems(s).filter((item) => includeSongs || offline.has(item.uid));
  if (!items.length) return null;
  return (
    <section className="anvil-rack" aria-label="Weapon rack">
      <div className="anvil-heading">
        <div className="row">
          <h3>Weapon rack</h3>
          <HelpTip label="Singing gear" tip={SINGING_TIP} />
        </div>
        {offline.size > 0 && <button className="btn sm ghost" onClick={() => game.act(dismissForgeRack)}>Clear return rack</button>}
      </div>
      <div className="anvil-rack-grid">
        {items.map((item) => (
          <div key={item.uid} className={`anvil-rack-item ${item.forgeSinging && !item.corrupted ? 'singing' : ''}`}>
            <div className="row">
              <ItemCell item={item} />
              <div><b>{itemName(item)}</b><br /><span className="dim small">{baseDef(item.baseId).name}{item.corrupted ? ' · Corrupted' : item.forgeSinging ? ' · Singing' : ''}</span></div>
            </div>
            {item.forgeSinging && !item.corrupted && (
              choosing === item.uid
                ? <div className="anvil-song-choices">
                  {(Object.keys(FORGE_SONGS) as ForgeSong[]).map((song) => (
                    <button key={song} className="btn sm" disabled={song === 'mod' && !openKinds(item).length} onClick={() => {
                      const issue = game.act((st, ctx) => chooseForgeSong(st, ctx, item.uid, song));
                      setNotice(issue ?? '');
                      if (!issue) setChoosing(null);
                    }}>{FORGE_SONGS[song]}</button>
                  ))}
                </div>
                : <button className="btn sm" onClick={() => { setNotice(''); setChoosing(item.uid); }}>Choose its song</button>
            )}
          </div>
        ))}
      </div>
      {notice && <p className="bad small" role="status">{notice}</p>}
    </section>
  );
}
