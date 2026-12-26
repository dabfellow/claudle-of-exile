import { useCallback, useState, type CSSProperties } from 'react';
import {
  BINARY_PARTNER, chartLayout, fallenKind, MAX_GILDED_RANK, MAX_RANK, rankXp, REGIONS, regionDef, regionOfStar, researchNeeded, skillLabel, STARDUST, starDef, STARS,
  type SkyRegion, type StarDef, type StarFamily,
} from '../../data/astrology';
import { actionDef } from '../../data/skills';
import {
  adjacentSlots, astrologyLevel, chartReport, chartSlots, clearSlot, isUnlocked, placeStar, planClear, planPlace, rankUpCost, researchPoints, starRank, starXp,
} from '../../engine/astrology';
import { quickStart } from '../../engine/quickStart';
import type { GameState } from '../../engine/types';
import { game, useGame } from '../../game';
import { fmt, Tooltip } from '../components/common';
import { Icon } from '../components/Icon';
import { SkillMinigame } from '../components/SkillMinigame';
import type { Page } from '../Layout';
import { placeArt } from './art';
import { PictureTabs } from './Bench';
import { Stage, workFor } from './Stage';
import './observatory.css';

const num = (v: number) => Number(v.toFixed(2));
const FAMILY: Record<StarFamily, string> = { skill: 'Profession', combat: 'Combat', wealth: 'Wealth', skilling: 'Skilling', conditional: 'Conditional' };

/** The old star-atlas drawing for each region on a 200×170 plate, and where its stars sit on it. */
const FIGURES: Record<string, { at: [number, number]; draw: string; stars: [number, number][]; lines: [number, number][] }> = {
  lantern: { at: [135, 150], draw: 'M72 42Q100 -4 128 42M62 42H138L126 58H74ZM76 58 66 128H134L124 58M58 128H142V142H58ZM100 72Q122 98 100 120Q78 98 100 72', stars: [[100, 18], [66, 130], [134, 130], [100, 92]], lines: [[0, 3], [1, 3], [3, 2], [1, 2]] },
  sower: { at: [400, 142], draw: 'M58 82Q34 152 100 160Q166 152 142 82Q120 66 100 67Q80 66 58 82ZM68 74Q100 50 132 74M78 62 64 28M122 62 138 28M64 28Q82 44 100 26Q118 44 138 28M88 108A13 13 0 1 0 113 108A13 13 0 1 0 88 108', stars: [[64, 28], [138, 28], [54, 134], [146, 134]], lines: [[0, 1], [0, 2], [2, 3], [1, 3]] },
  buried_king: { at: [665, 142], draw: 'M42 128 30 54 70 92 100 34 130 92 170 54 158 128ZM40 142H160M100 104A9 9 0 1 0 101 104', stars: [[30, 54], [100, 34], [170, 54], [100, 128]], lines: [[0, 1], [1, 2], [0, 3], [3, 2]] },
  anvil: { at: [930, 142], draw: 'M30 58H168Q162 86 126 90L121 118H146V140H54V118H79L74 90Q42 86 30 58ZM84 22 118 40M76 34 92 12M101 31 60 58', stars: [[30, 58], [168, 58], [146, 140], [54, 140]], lines: [[0, 1], [1, 2], [2, 3], [3, 0]] },
  alembic: { at: [1195, 142], draw: 'M84 28H116M90 28V74L48 144Q46 160 62 160H138Q154 160 152 144L110 74V28M66 116H134M84 132A6 6 0 1 0 85 132M112 142A8 8 0 1 0 113 142', stars: [[100, 28], [50, 148], [150, 148], [100, 114]], lines: [[0, 3], [3, 1], [3, 2], [1, 2]] },
  scribe: { at: [1460, 142], draw: 'M152 22Q88 48 68 110L52 156M152 22Q158 82 78 116M68 110Q100 66 136 44M40 158Q96 146 150 158', stars: [[152, 22], [122, 74], [70, 110], [52, 156]], lines: [[0, 1], [1, 2], [2, 3]] },
  wanderer: { at: [165, 392], draw: 'M22 90Q100 18 178 90Q100 162 22 90ZM100 62A28 28 0 1 0 101 62M100 80A10 10 0 1 0 101 80M100 34V16M58 44 48 28M142 44 152 28', stars: [[22, 90], [100, 55], [178, 90], [100, 125]], lines: [[0, 1], [1, 2], [2, 3], [3, 0]] },
  deep_nova: { at: [1140, 392], draw: 'M100 20V60M100 120V160M30 90H70M130 90H170M52 42 78 68M122 112 148 138M148 42 122 68M78 112 52 138', stars: [[100, 90]], lines: [] },
  deep_binary: { at: [1435, 392], draw: 'M78 52A38 38 0 1 0 79 52M122 52A38 38 0 1 0 123 52', stars: [[100, 90]], lines: [] },
  deep_black: { at: [455, 392], draw: 'M100 40A50 50 0 1 0 101 40M100 58A32 32 0 1 0 101 58M22 104Q100 128 178 76', stars: [[100, 90]], lines: [] },
};

function StarGlyph({ className }: { className?: string }) {
  return (
    <g className={className} aria-hidden="true">
      <circle r="3.6" className="star-glow" />
      <path fill="currentColor" d="M0 -4.6 Q.65 -.65 3.55 0 Q.65 .65 0 4.6 Q-.65 .65 -3.55 0 Q-.65 -.65 0 -4.6Z" />
      <path fill="#fff3dc" d="M-1.8 -1.8 0 -.6 1.8 -1.8 .6 0 1.8 1.8 0 .6 -1.8 1.8 -.6 0Z" />
      <circle r=".65" fill="#fff8e9" />
    </g>
  );
}

const Medal = ({ color, dark }: { color: string; dark?: boolean }) => (
  <svg className={`star-medal ${dark ? 'dark' : ''}`} viewBox="-6 -6 12 12" style={{ color }} aria-hidden="true"><circle r="5.6" /><StarGlyph /></svg>
);

/** One line of the buff, e.g. `+1.5% Mining yield`. `key` is an effect key from the chart report. */
export function effectText(key: string, v: number): string {
  const [kind, skill] = key.split(':');
  const n = num(v);
  if (kind === 'yield') return `+${n}% ${skillLabel(skill as never)} yield`;
  if (kind === 'speed') return `+${n}% ${skillLabel(skill as never)} speed`;
  const text: Record<string, string> = {
    life: 'maximum life', allRes: 'all resistances', wardRes: 'all resistances', damage: 'damage', attackCast: 'attack and cast speed', defences: 'armour and evasion',
    moveSpeed: 'movement speed', gold: 'gold found', rarity: 'item rarity', currency: 'currency drops', maps: 'map drops', xp: 'skill XP',
    offline: 'offline skilling speed', collectible: 'collectible chance', purity: 'Smelting purity odds', mutation: 'Foraging mutation chance',
    yieldAll: "to every gathering skill's yield", speedAll: "to every production skill's speed",
  };
  return `+${n}% ${text[key] ?? key}`;
}

/** What a star does at its current rank. */
function starEffectNow(star: StarDef, rank: number): string {
  if (star.wonder === 'binary') return `+${rank}% skill XP; fills two adjacent slots`;
  if (star.wonder) return star.desc;
  return `${star.desc.replace(/^\+[\d.]+/, `+${num(star.value * rank)}`)}`;
}

function costText(cost: Record<string, number>): string {
  return Object.entries(cost).map(([id, n]) => `${fmt(n)} ${id === STARDUST ? 'Stardust' : 'Gilded Stardust'}`).join(' + ');
}

// ---------- the sky ----------

/** A constellation's name in one or two short lines, so it stays clear of its neighbours. */
function nameLines(name: string): string[] {
  const [a, b] = name.replace(/^The /, '').split(/ and the /);
  return b ? [`${a} and`, `the ${b}`] : [a];
}

/** The whole sky at once: every constellation drawn where it hangs, lit as you find its stars. */
function Sky({ s, target, onTarget }: { s: GameState; target: string; onTarget: (actionId: string) => void }) {
  const level = astrologyLevel(s);
  const looking = s.action?.kind === 'skill' ? s.action.actionId : '';
  // where the sky is wider than the screen, open it on what the telescope is pointing at
  const centre = useCallback((el: HTMLDivElement | null) => {
    if (!el || el.scrollWidth <= el.clientWidth) return;
    const id = target.startsWith('watch_') ? regionOfStar(target.slice(6))!.id : target.slice(9);
    el.scrollLeft = (FIGURES[id].at[0] / 1600) * el.scrollWidth - el.clientWidth / 2;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <>
    <div className="sky-scroll" ref={centre}>
      <svg className="sky" viewBox="0 0 1600 600" role="group" aria-label="The night sky">
        {REGIONS.map((r) => {
          const f = FIGURES[r.id];
          const locked = level < r.level;
          const found = r.stars.map((x) => isUnlocked(s, x));
          const picked = target === `research_${r.id}` || r.stars.some((x) => target === `watch_${x}`);
          const live = looking === `research_${r.id}` || r.stars.some((x) => looking === `watch_${x}`);
          return (
            <g key={r.id} transform={`translate(${f.at[0] - 100} ${f.at[1] - 90})`} style={{ color: r.color }} className={`sky-figure ${locked ? 'locked' : ''} ${picked ? 'picked' : ''} ${live ? 'live' : ''}`}>
              <g role="button" tabIndex={0} aria-label={locked ? `${r.name}, opens at level ${r.level}` : `${r.name}, ${found.filter(Boolean).length} of ${r.stars.length} stars found`} onClick={() => onTarget(`research_${r.id}`)}
                onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onTarget(`research_${r.id}`); } }}>
                <ellipse className="sky-hit" cx="100" cy="92" rx="112" ry="98" />
                <path className="sky-drawing" d={f.draw} />
                {f.lines.map(([a, b]) => <line key={`${a}${b}`} className={found[a] && found[b] ? 'lit' : ''} x1={f.stars[a][0]} y1={f.stars[a][1]} x2={f.stars[b][0]} y2={f.stars[b][1]} />)}
                {nameLines(r.name).map((line, i) => <text key={line} x="100" y={184 + i * 21}>{line}</text>)}
                {locked && (
                  <g className="sky-lock" transform={`translate(100 ${184 + nameLines(r.name).length * 21})`}>
                    <rect x="-44" y="-13" width="88" height="24" rx="12" />
                    <path d="M-33 -3v-2.5a4.5 4.5 0 0 1 9 0V-3h1.5v8h-12v-8zm2 0h5v-2.5a2.5 2.5 0 0 0-5 0z" />
                    <text x="11" y="5">Level {r.level}</text>
                  </g>
                )}
              </g>
              {r.stars.map((x, i) => (
                <g key={x} transform={`translate(${f.stars[i][0]} ${f.stars[i][1]})`} className={`sky-star ${found[i] ? 'found' : ''} ${target === `watch_${x}` ? 'aimed' : ''}`}
                  role={found[i] ? 'button' : undefined} onClick={() => onTarget(found[i] ? `watch_${x}` : `research_${r.id}`)}>
                  <title>{found[i] ? `${starDef(x)!.name}: click to watch` : 'Not found yet'}</title>
                  <circle r="22" className="sky-hit" />
                  {found[i] ? <g transform="scale(4.2)"><StarGlyph /></g> : <circle r="4.5" className="sky-dormant" />}
                </g>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
    <span className="sky-hint" aria-hidden="true">‹ Drag the sky ›</span>
    </>
  );
}

/** What the telescope is on: this region's stars, found ones ready to watch, the rest still to find. */
function Eyepiece({ s, r, target, onTarget }: { s: GameState; r: SkyRegion; target: string; onTarget: (actionId: string) => void }) {
  const points = researchPoints(s, r.id);
  const next = r.stars.findIndex((x) => !isUnlocked(s, x));
  const looking = s.action?.kind === 'skill' ? s.action.actionId : '';
  return (
    <section className="eyepiece" style={{ '--cst': r.color } as CSSProperties} aria-label={r.name}>
      <header><h2>{r.name}</h2><p>{r.lore}</p></header>
      <ul>
        {r.stars.map((id, i) => {
          const star = starDef(id)!;
          const found = isUnlocked(s, id);
          const rank = starRank(s, id);
          const top = rank >= MAX_GILDED_RANK;
          const need = found ? rankXp(rank + 1) : researchNeeded(r, i);
          const have = found ? starXp(s, id) : points;
          const ready = found && !top && have >= need;
          return (
            <li key={id}>
              <button type="button" className={`${found ? 'found' : i === next ? 'next' : 'hidden'} ${looking === `watch_${id}` ? 'live' : ''}`} aria-pressed={target === `watch_${id}`} onClick={() => onTarget(found ? `watch_${id}` : `research_${r.id}`)}
                title={found ? 'Watch this star to rank it up' : 'Research this constellation to find it'}>
                <span className="star-ring" style={{ '--p': `${(top ? 1 : Math.min(1, have / need)) * 360}deg` } as CSSProperties}><Medal color={r.color} dark={!found} /></span>
                <b>{star.name}</b>
                <span>{found ? starEffectNow(star, rank) : star.desc}</span>
                <small className="num">{top ? `Rank ${rank}, the highest` : ready ? `Next rank costs ${costText(rankUpCost(rank))}` : found ? `Rank ${rank}${rank > MAX_RANK ? ' gilded' : ''} · ${fmt(have)}/${fmt(need)}` : `${fmt(Math.min(have, need))}/${fmt(need)} research`}</small>
              </button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

// ---------- your constellation ----------

type Pending = { kind: 'place'; slot: number; id: string; partner?: number; cost: number } | { kind: 'clear'; slot: number; cost: number };

function Constellation({ s, toSky }: { s: GameState; toSky: () => void }) {
  const slots = chartSlots(s);
  const layout = chartLayout(slots.length);
  const report = chartReport(s);
  const [picked, setPicked] = useState<string | null>(null);
  const [pairFirst, setPairFirst] = useState<number | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stardust = s.storage.bank[STARDUST] ?? 0;

  const nameOf = (id: string | null): string => {
    if (!id) return 'Empty';
    if (id === BINARY_PARTNER) return starDef('binary')!.name;
    const f = s.astrology.fallen.find((x) => x.uid === id);
    return f ? fallenKind(f.effect)?.name ?? 'Fallen star' : starDef(id)?.name ?? id;
  };
  const colorOf = (id: string | null): string => {
    const star = id ? starDef(id === BINARY_PARTNER ? 'binary' : id) : undefined;
    return (star && regionDef(star.region)?.color) || '#f2d27a';
  };
  const reset = () => { setPicked(null); setPairFirst(null); setPending(null); setError(null); };
  const apply = (p: Pending) => {
    const msg = game.act((st, ctx) => (p.kind === 'place' ? placeStar(st, ctx, p.slot, p.id, p.partner) : clearSlot(st, ctx, p.slot)));
    reset();
    if (msg) setError(msg);
  };
  const propose = (p: { kind: 'place'; slot: number; id: string; partner?: number } | { kind: 'clear'; slot: number }) => {
    const plan = p.kind === 'place' ? planPlace(s, p.slot, p.id, p.partner) : planClear(s, p.slot);
    if (typeof plan === 'string') { setError(plan); setPairFirst(null); return; }
    const full: Pending = { ...p, cost: plan.cost };
    if (plan.cost === 0) apply(full);
    else { setPending(full); setError(null); }
  };
  const onSlot = (i: number) => {
    setError(null);
    if (picked === 'binary') {
      if (pairFirst === null) setPairFirst(i);
      else if (i === pairFirst) setPairFirst(null);
      else propose({ kind: 'place', slot: pairFirst, id: 'binary', partner: i });
    } else if (picked) propose({ kind: 'place', slot: i, id: picked });
    else if (slots[i]) propose({ kind: 'clear', slot: i });
  };

  const tray = [
    ...STARS.filter((x) => isUnlocked(s, x.id)).map((x) => ({ id: x.id, name: x.name, sub: starEffectNow(x, starRank(s, x.id)), family: x.family ? FAMILY[x.family] : 'Wonder', placed: slots.includes(x.id) })),
    ...s.astrology.fallen.map((f) => ({ id: f.uid, name: fallenKind(f.effect)?.name ?? 'Fallen star', sub: fallenKind(f.effect)?.desc(f.value) ?? '', family: 'Fallen, links with anything', placed: slots.includes(f.uid) })),
  ];
  const near = pairFirst !== null ? adjacentSlots(slots.length, pairFirst) : [];
  const totals = Object.entries(report.totals).filter(([, v]) => v > 0);
  const say = error ?? (pending?.kind === 'place' ? `Put ${nameOf(pending.id)} here for ${costText({ [STARDUST]: pending.cost })}?`
    : pending ? `Take ${nameOf(slots[pending.slot])} out for ${costText({ [STARDUST]: pending.cost })}?`
    : pairFirst !== null ? 'Now the slot next to it, for its twin' : picked ? `Click a slot for ${nameOf(picked)}` : tray.length ? 'Pick a star, then a slot' : null);

  return (
    <>
      <section className={`my-sky ${picked ? 'placing' : ''}`} style={{ backgroundImage: `url(${placeArt('observatory')})` }}>
        <h1>Your constellation</h1>
        <svg className={slots.length > 8 ? 'dense' : ''} viewBox={`0 -3 100 ${Math.max(...layout.points.map(([, y]) => y)) + 15}`} role="group" aria-label="Your constellation">
          {report.lines.map(({ a, b, active, matching }) => <line key={`${a}-${b}`} x1={layout.points[a][0]} y1={layout.points[a][1]} x2={layout.points[b][0]} y2={layout.points[b][1]} className={active ? (matching ? 'matching' : 'active') : ''} />)}
          {layout.points.map(([x, y], i) => {
            const id = slots[i];
            return (
              <g key={i} transform={`translate(${x} ${y})`} style={{ color: colorOf(id) }} className={`my-slot ${id ? 'filled' : ''} ${near.includes(i) ? 'near' : ''} ${pairFirst === i ? 'live' : ''}`} role="button" tabIndex={0}
                aria-label={id ? `Slot ${i + 1}: ${nameOf(id)}` : `Slot ${i + 1}: empty`} onClick={() => onSlot(i)} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSlot(i); } }}>
                <circle r="6" className="sky-hit" />
                <circle r="3.1" className="my-socket" />
                {id ? <g transform="scale(0.72)"><StarGlyph /></g> : <path className="my-plus" d="M-1 0H1M0 -1V1" />}
                {id && <text y="5.9" textAnchor={x < 16 ? 'start' : x > 84 ? 'end' : 'middle'}>{nameOf(id)}</text>}
              </g>
            );
          })}
        </svg>
        <div className="my-say" role="status">
          {tray.length === 0 && <><span>You haven't found a star yet</span><button type="button" className="btn primary" onClick={toSky}>Search the sky</button></>}
          {say && <span className={error ? 'bad' : ''}>{say}</span>}
          {pending && <button type="button" className="btn primary" disabled={stardust < pending.cost} title={stardust < pending.cost ? 'Not enough Stardust' : undefined} onClick={() => apply(pending)}>{stardust < pending.cost ? 'Not enough Stardust' : 'Yes'}</button>}
          {(picked || pending || error) && <button type="button" className="btn" onClick={reset}>Cancel</button>}
        </div>
        <Tooltip content={<div className="tip">Stars joined by a line make each other stronger when they're the same kind: +{num(report.lineBonus * 100)}% for each gold line. The first star in a slot is free. Moving stars costs Stardust.</div>}><span className="my-help" tabIndex={0} aria-label="How it works">?</span></Tooltip>
      </section>
      {s.astrology.chartNotice && (
        <p className="bench-note">Your old constellations became regions of the sky. Their stars are found and ranked for you, so put them back in any slot, free the first time. <button type="button" className="btn sm" onClick={() => game.act((st) => { st.astrology.chartNotice = false; })}>Got it</button></p>
      )}
      {totals.length > 0 && <ul className="sky-buffs" aria-label="What it gives you">{totals.map(([k, v]) => <li key={k}>{effectText(k, v)}</li>)}</ul>}
      {report.entries.some((e) => e && !e.working) && <p className="bad small">Not working, because nothing it needs is linked: {report.entries.flatMap((e) => (e && !e.working ? [e.name] : [])).join(', ')}</p>}
      {tray.length > 0 && (
        <div className="star-shelf" aria-label="Your stars">
          {tray.map((t) => (
            <button key={t.id} type="button" className={t.placed ? 'placed' : ''} aria-pressed={picked === t.id} title={t.family} onClick={() => { setPicked(picked === t.id ? null : t.id); setPairFirst(null); setPending(null); setError(null); }}>
              <Medal color={colorOf(t.id)} />
              <b>{t.name}</b>
              <span>{t.sub}</span>
              {t.placed && <i>In place</i>}
            </button>
          ))}
        </div>
      )}
      <FallenStars s={s} />
    </>
  );
}

/** Meteorites: what they are, the ones you've caught, and what the log saw. */
function FallenStars({ s }: { s: GameState }) {
  const slots = chartSlots(s);
  return (
    <section className="star-falls">
      <span className="astro-fallen-glyph" aria-hidden="true" />
      <div>
        <h2>Fallen stars <b className="num">{s.astrology.fallen.length}</b></h2>
        {s.astrology.fallen.length === 0
          ? <p>Now and then one falls while you watch a star. It links with anything.</p>
          : <ul>{s.astrology.fallen.map((f) => <li key={f.uid}><b>{fallenKind(f.effect)?.name ?? 'Fallen star'}</b> {fallenKind(f.effect)?.desc(f.value)}{slots.includes(f.uid) && ' · in place'}</li>)}</ul>}
      </div>
      {s.astrology.log.length > 0 && <details><summary>What you've seen</summary><ul>{[...s.astrology.log].reverse().slice(0, 30).map((l, i) => <li key={i}>{l}</li>)}</ul></details>}
    </section>
  );
}

// ---------- the page ----------

export function Observatory({ go }: { go?: (page: Page) => void }) {
  const s = useGame();
  const [tab, setTab] = useState<'sky' | 'chart'>('sky');
  const [target, setTarget] = useState(() => (s.action?.kind === 'skill' && actionDef(s.action.actionId).skill === 'astrology' ? s.action.actionId : quickStart(s, 'astrology')?.action.id ?? 'research_lantern'));
  const a = actionDef(target);
  const region = target.startsWith('watch_') ? regionOfStar(target.slice(6))! : regionDef(target.slice(9))!;
  const found = Object.keys(s.astrology.stars).length;
  const filled = chartSlots(s).filter(Boolean).length;
  return (
    <>
      {tab === 'sky' && (
        <Stage skill="astrology" go={go} work={{ ...workFor(s, a), name: target.startsWith('watch_') ? starDef(target.slice(6))!.name : region.name }}>
          <Sky s={s} target={target} onTarget={setTarget} />
        </Stage>
      )}
      <div className="bench">
        <PictureTabs label="Astrology" value={tab} onChange={setTab} tabs={[
          { id: 'sky', label: 'The sky', art: <Icon name="target" size={30} color="#a9b8ff" />, note: `${found}/${STARS.length} stars`, tut: 'skill-tab-sky' },
          { id: 'chart', label: 'Your constellation', art: <Icon name="astrology" size={30} color="#f2d27a" />, note: `${filled}/${chartSlots(s).length} slots`, tut: 'skill-tab-chart', alert: filled < chartSlots(s).length && found + s.astrology.fallen.length > filled },
        ]} />
        {tab === 'sky' ? <><Eyepiece s={s} r={region} target={target} onTarget={setTarget} /><SkillMinigame skill="astrology" /></> : <Constellation s={s} toSky={() => setTab('sky')} />}
      </div>
    </>
  );
}

