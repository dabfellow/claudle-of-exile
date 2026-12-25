import { useMemo, useState, type CSSProperties } from 'react';
import {
  DELVE_HAZARDS, DELVE_INSTALLATIONS, DELVE_MASTERY_MAX, DELVE_MASTERY_ORE_BONUS, DELVE_PICKS, DELVE_RUBBLE_MASTERY_LEVEL,
  DELVE_RUBBLE_PER_WORK, DELVE_TRAITS, WORLDROOT_DEPTH, delveBand, delveBonusRubble, type DelveHazard, type DelveMode, type DelveTrait,
} from '../../data/delve';
import { actionDef } from '../../data/skills';
import {
  braceDelve, buildDelveInstallation, delveDepthCap, delveGasPaused, delveHazardChance, delveInstallationBlocker, delveInstallationCost,
  delvePickBlocker, delvePickCost, delvePushBlocker, delvePushPayment, delveTraitsAt, installationCovers, installationReach, isDelveAction,
  startDelve, upgradeDelvePick,
} from '../../engine/delve';
import { focusMult, focusOf, type SwingResult } from '../../engine/minigame';
import { skillLevel } from '../../engine/skills';
import type { GameState } from '../../engine/types';
import { game, useGame } from '../../game';
import { fmt, fmtTime, MatIcon } from '../components/common';
import { HazardIcon, INSTALLATION_GLYPH, TraitIcon } from '../components/DelveView';
import { Icon } from '../components/Icon';
import { StationGlyph } from '../components/StationDock';
import type { Page } from '../Layout';
import { CostChips, PictureTabs } from './Bench';
import { Stage, type StageWork } from './Stage';
import './mine-shaft.css';

const BRACE_LABEL: Record<SwingResult, string> = { double: 'Perfect!', hit: 'Fixed', weak: 'A bit late', miss: 'Missed' };
const HAZARD_NAME: Record<DelveHazard, string> = { 'cave-in': 'The roof is creaking', flood: 'Water is coming in', gas: 'Gas is leaking' };
const MACHINE_DOES: Record<DelveHazard, string> = { flood: 'No more floods', gas: 'No more gas', 'cave-in': 'No more cave-ins' };
const PICK_COLOR = ['#c8743f', '#a9b0b8', '#7fb8e6', '#5fbf8a', '#ffe08a', '#9c6fe0', '#6fd0a0', '#ff7f92'];

function Pick({ tier, size = 76 }: { tier: number; size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true">
      <path d="M30 18 L36 18 L35 60 L31 60 Z" fill="#7c5330" stroke="#3d2614" strokeWidth="1.5" />
      <path d="M31 20 L33 20 L32.6 58 L31.6 58 Z" fill="#b5814d" />
      <path d="M3 27 Q14 8 33 8 Q52 8 61 27 Q48 17 33 17 Q18 17 3 27 Z" fill={PICK_COLOR[tier]} stroke="#15161a" strokeWidth="1.6" />
      <path d="M8 21 Q18 10 33 10 Q46 10 55 19 Q45 13 33 13 Q19 13 8 21 Z" fill="#fff" opacity="0.4" />
      <rect x="28" y="7" width="10" height="13" rx="2" fill="#54483c" stroke="#15161a" strokeWidth="1.5" />
    </svg>
  );
}

/** The mine cut open: every depth is a band of its own rock, and the lamp hangs where you're working. */
function CutAway({ s, layer, select, activeLayer, dig }: { s: GameState; layer: number; select: (n: number | null) => void; activeLayer?: number; dig: () => void }) {
  const delve = s.delve;
  const [trait, setTrait] = useState<DelveTrait | null>(null);
  const [to, setTo] = useState('');
  const { layers, deepest } = delve;
  const found = useMemo(() => (trait ? Object.keys(layers).map(Number).filter((d) => d <= deepest && layers[d].traits.includes(trait)).sort((a, b) => b - a) : null), [layers, deepest, trait]);
  const first = Math.max(1, Math.min(layer - 2, deepest - 4));
  const depths = found ?? Array.from({ length: Math.min(5, deepest) }, (_, i) => first + i).filter((d) => d <= deepest);
  const next = deepest + 1;
  const pushing = s.action?.kind === 'skill' && s.action.actionId === 'delve_push';
  const blocker = delvePushBlocker(s);
  const pay = delvePushPayment(s, next);
  const risk = 100 * delveHazardChance(delve, next, 'push');
  const ahead = delve.pickTier >= 3 ? DELVE_TRAITS.filter((t) => delveTraitsAt(delve, next).includes(t.id)) : [];
  const cap = delveDepthCap(skillLevel(s, 'mining'));
  const move = (n: number) => { setTrait(null); select(Math.max(1, Math.min(n, deepest))); };
  return (
    <section className="cutaway" aria-label="The mine shaft">
      <div className="lift" role="group" aria-label="Lift">
        <button type="button" title="To the top" aria-label="Top" disabled={layer === 1} onClick={() => move(1)}>⤒</button>
        <button type="button" title="Up one" aria-label="Up one depth" disabled={layer === 1} onClick={() => move(layer - 1)}>↑</button>
        <form onSubmit={(e) => { e.preventDefault(); move(Number(to)); setTo(''); }}><input type="number" min={1} max={deepest} required aria-label="Go to depth" placeholder={String(layer)} value={to} onChange={(e) => setTo(e.target.value)} /></form>
        <button type="button" title="Down one" aria-label="Down one depth" disabled={layer === deepest} onClick={() => move(layer + 1)}>↓</button>
        <button type="button" title="To the bottom" aria-label="Deepest" disabled={layer === deepest && !trait} onClick={() => { setTrait(null); select(null); }}>⤓</button>
        <span className="lift-find">
          {DELVE_TRAITS.map((t) => <button key={t.id} type="button" aria-pressed={trait === t.id} aria-label={`Find ${t.name} depths`} title={`Find ${t.name}: ${t.hint}`} onClick={() => setTrait(trait === t.id ? null : t.id)}><TraitIcon trait={t} /></button>)}
        </span>
      </div>
      <div className={`strata ${found ? 'found' : ''}`}>
        {found?.length === 0 && <p>None found yet</p>}
        {depths.map((d) => {
          const band = delveBand(d);
          const here = DELVE_HAZARDS.filter((h) => delve.installations.some((x) => x.layer === d && x.type === DELVE_INSTALLATIONS[h].id));
          return (
            <button key={d} type="button" className={`stratum ${d === activeLayer ? 'lit' : ''}`} aria-pressed={d === layer} style={{ '--rock': band.color } as CSSProperties} onClick={() => select(d)}>
              <b className="num">{fmt(d)}</b>
              <span className="veins" aria-hidden="true">{[0, 1, 2].map((i) => <i key={i}><MatIcon id={band.ore} size={34 - i * 5} /></i>)}</span>
              <span className="stratum-name">{d === WORLDROOT_DEPTH ? 'Worldroot Chamber' : band.name}</span>
              <span className="stratum-marks">{DELVE_TRAITS.filter((t) => layers[d]?.traits.includes(t.id)).map((t) => <TraitIcon key={t.id} trait={t} />)}{here.map((h) => <StationGlyph key={h} name={INSTALLATION_GLYPH[h]} size={24} />)}</span>
              {d === activeLayer && <em aria-label="You are mining here" />}
            </button>
          );
        })}
      </div>
      <button type="button" className={`dig-down ${pushing ? 'going' : ''}`} data-tut="delve-push" disabled={!!blocker || pushing} onClick={dig}
        title={Number.isFinite(cap) ? `Your Mining level lets you reach depth ${fmt(cap)}` : undefined}>
        <Pick tier={delve.pickTier} size={54} />
        <span><b>{pushing ? `Digging to depth ${fmt(next)}` : `Dig down to depth ${fmt(next)}`}</b>
          {blocker ? <small className="bad">{blocker}</small> : <small>
            {!!pay.mine_support && <><Icon name="support" size={15} /> {fmt(pay.mine_support)} </>}
            {!!pay.rubble && <><MatIcon id="rubble" size={18} /> {fmt(pay.rubble)} </>}
            <i>{risk.toFixed(1)}% danger</i>
            {ahead.map((t) => <TraitIcon key={t.id} trait={t} />)}
          </small>}</span>
      </button>
      {!found && Array.from({ length: Math.max(0, 4 - depths.length) }, (_, i) => <div key={i} className="unexplored" aria-hidden="true"><b>?</b></div>)}
    </section>
  );
}

/** Warnings and the three fixes. The right one lights up. */
function Hazards({ s }: { s: GameState }) {
  const a = s.action;
  const running = a?.kind === 'skill' && isDelveAction(a.actionId);
  const warning = running && a.actionId === s.delve.warning?.action ? s.delve.warning : undefined;
  const last = running && (s.delve.lastBrace?.at ?? -Infinity) + 5000 >= s.clock ? s.delve.lastBrace : undefined;
  const left = warning ? Math.max(0, warning.timerMs - (s.clock - warning.startsAt)) : 0;
  const hold = running ? Math.max(0, (s.delve.focusHoldUntil ?? 0) - s.clock) : 0;
  const focus = running ? focusOf(s) : 0;
  return (
    <section className={`hazards ${warning ? 'alarm' : ''}`} data-tone={warning?.hazard} data-tut="delve-hazards" aria-label="Hazards">
      <header>
        <b role="status">{warning ? <><HazardIcon hazard={warning.hazard} /> {HAZARD_NAME[warning.hazard]}</> : last ? BRACE_LABEL[last.result] : !running ? 'Hit the right fix when a warning lights up' : s.delve.bracedPush !== undefined ? 'Safe on the way down' : 'All quiet'}</b>
        {warning && <span className="num">{(left / 1000).toFixed(1)}s</span>}
      </header>
      <u className="fuse" aria-hidden="true"><s style={{ width: warning ? `${(left / warning.timerMs) * 100}%` : 0 }} /></u>
      <div>
        {DELVE_HAZARDS.map((h) => (
          <button key={h} type="button" data-tone={h} data-match={warning?.hazard === h} disabled={!warning} onClick={() => game.act((st, ctx) => { braceDelve(st, ctx, h); })}>
            <StationGlyph name={INSTALLATION_GLYPH[h]} size={42} />
            <b>{DELVE_INSTALLATIONS[h].fix}</b>
          </button>
        ))}
      </div>
      <footer title="Right fixes build Focus, and Focus makes you mine faster">
        <Icon name="bolt" size={16} /><u><s style={{ width: `${Math.min(1, focus) * 100}%` }} /></u>
        <b className="num">+{running ? Math.round((focusMult(s, 'mining') - 1) * 100) : 0}% speed</b>
        {hold > 0 && focus > 0 && <small className="num">{fmtTime(hold)}</small>}
      </footer>
    </section>
  );
}

function RockFace({ s, layer }: { s: GameState; layer: number }) {
  const at = s.delve.layers[layer];
  const mastery = at?.mastery ?? 1;
  const band = delveBand(layer);
  const bonus = delveBonusRubble(mastery);
  const wet = (at?.floodedUntil ?? 0) > s.clock && !installationCovers(s.delve, 'flood', layer);
  const gas = isMining(s) && delveGasPaused(s);
  const traits = DELVE_TRAITS.filter((t) => at?.traits.includes(t.id));
  const rewards = [
    { level: DELVE_RUBBLE_MASTERY_LEVEL, art: <MatIcon id="rubble" size={26} />, name: '+1 Rubble' },
    ...DELVE_HAZARDS.map((h) => ({ level: DELVE_INSTALLATIONS[h].mastery, art: <StationGlyph name={INSTALLATION_GLYPH[h]} size={26} />, name: DELVE_INSTALLATIONS[h].name })).sort((a, b) => a.level - b.level),
  ];
  return (
    <section className="rock-face" style={{ '--rock': band.color } as CSSProperties} aria-label={`Depth ${layer}`}>
      <header>
        <span><MatIcon id={band.ore} size={74} /></span>
        <div><h2>{layer === WORLDROOT_DEPTH ? 'Worldroot Chamber' : `${band.name} at depth ${fmt(layer)}`}</h2>
          <p><MatIcon id="rubble" size={24} /> <b className="num">{DELVE_RUBBLE_PER_WORK.min + bonus}–{DELVE_RUBBLE_PER_WORK.max + bonus}</b> Rubble a swing</p></div>
      </header>
      {(traits.length > 0 || wet || gas) && <ul>
        {traits.map((t) => <li key={t.id}><TraitIcon trait={t} /><b>{t.name}</b> {t.hint}</li>)}
        {wet && <li className="bad"><HazardIcon hazard="flood" /><b>Flooded</b> Slow for {fmtTime(at!.floodedUntil! - s.clock)}</li>}
        {gas && <li className="bad"><HazardIcon hazard="gas" /><b>Gas</b> Mining higher up for {fmtTime(s.delve.gasUntil! - s.clock)}</li>}
      </ul>}
      <div className="face-mastery" title={`Every swing here raises it by 1. At ${DELVE_MASTERY_MAX}: +${DELVE_MASTERY_ORE_BONUS * 100}% ore on average and no new hazards.`}>
        <p><b>Know this depth</b><span className="num">{mastery} / {DELVE_MASTERY_MAX}</span></p>
        <u><s style={{ width: `${((mastery - 1) / (DELVE_MASTERY_MAX - 1)) * 100}%` }} /></u>
        <ol>{rewards.map((r) => <li key={r.name} className={mastery >= r.level ? 'got' : ''}>{r.art}<b className="num">{r.level}</b><span>{r.name}</span></li>)}</ol>
      </div>
    </section>
  );
}

const isMining = (s: GameState) => s.action?.kind === 'skill' && isDelveAction(s.action.actionId);

/** Picks on a rack, and the machines you can stand at this depth. */
function ToolShed({ s, layer, back }: { s: GameState; layer: number; back: () => void }) {
  const d = s.delve;
  const next = DELVE_PICKS[d.pickTier + 1];
  const no = delvePickBlocker(s);
  return (
    <div className="tool-shed">
      <section className="pick-rack" aria-label="Picks">
        <ol>{DELVE_PICKS.map((p, i) => <li key={p.name} className={i < d.pickTier ? 'had' : i === d.pickTier ? 'now' : i === d.pickTier + 1 ? 'next' : 'later'} title={p.perk}><Pick tier={i} /><b>{p.name}</b><small>{i === d.pickTier ? 'In your hand' : p.perk}</small></li>)}</ol>
        {next && <div className="pick-forge"><Pick tier={d.pickTier + 1} size={92} /><div><h2>{next.name}</h2><p>{next.perk}</p></div>
          <CostChips s={s} inputs={delvePickCost(d.pickTier)} />
          <button type="button" className="btn primary" disabled={!!no} onClick={() => game.act(upgradeDelvePick)}>{d.deepest < next.layer ? `Reach depth ${fmt(next.layer)}` : no ?? 'Forge it'}</button></div>}
      </section>
      <h3>Machines at depth {fmt(layer)} <button type="button" className="btn sm" onClick={back}>Another depth</button></h3>
      <div className="machines">
        {DELVE_HAZARDS.map((h) => {
          const def = DELVE_INSTALLATIONS[h];
          const here = d.installations.find((x) => x.type === def.id && x.layer === layer);
          const blocker = delveInstallationBlocker(s, h, layer);
          const mastery = d.layers[layer]?.mastery ?? 0;
          const locked = !here && mastery < def.mastery;
          return (
            <section key={h} className={`machine ${here ? 'built' : ''}`} data-tone={h}>
              <span className="machine-art"><StationGlyph name={INSTALLATION_GLYPH[h]} size={84} />{here && <i>{[1, 2, 3, 4].map((t) => <u key={t} className={t <= here.tier ? 'on' : ''} />)}</i>}</span>
              <h2>{def.name}</h2>
              <p>{MACHINE_DOES[h]} {here ? `from depth ${fmt(layer)} to ${fmt(layer + installationReach(here.tier))}` : 'for 50 depths below'}</p>
              {here?.tier !== 4 && <><CostChips s={s} inputs={delveInstallationCost(d, h, layer)} />
                <button type="button" className="btn" disabled={!!blocker} title={blocker ?? undefined} onClick={() => game.act((st) => buildDelveInstallation(st, h, layer))}>{locked ? `Know this depth: ${mastery}/${def.mastery}` : here ? 'Make it bigger' : 'Build it'}</button></>}
            </section>
          );
        })}
      </div>
    </div>
  );
}

export function MineShaft({ go }: { go?: (page: Page) => void }) {
  const s = useGame();
  const d = s.delve;
  const [room, setRoom] = useState<'shaft' | 'tools'>('shaft');
  const [selected, select] = useState<number | null>(null);
  const layer = Math.max(1, Math.min(selected ?? d.deepest, d.deepest));
  const current = s.action?.kind === 'skill' && isDelveAction(s.action.actionId) ? s.action : null;
  const pushing = current?.actionId === 'delve_push';
  const active = !current ? undefined : delveGasPaused(s) ? d.gasLayer ?? Math.max(1, d.deepest - 2) : pushing ? d.deepest : current.delveLayer ?? d.deepest;
  const begin = (mode: DelveMode) => {
    const no = game.act((st, ctx) => startDelve(st, ctx, mode, layer));
    if (mode === 'push' && no === null) select(null);
  };
  const band = delveBand(layer);
  // The descent shows as itself on the scene, so it can be watched and stopped there.
  const work: StageWork = pushing && selected === null
    ? { action: actionDef('delve_push'), blocker: null, start: () => begin('push') }
    : { action: actionDef('delve_work'), blocker: null, start: () => begin('work'), name: `${band.name}, depth ${fmt(layer)}`, art: <MatIcon id={band.ore} size={44} />, other: !!current && !pushing && current.delveLayer !== layer };
  const next = DELVE_PICKS[d.pickTier + 1];
  return (
    <>
      <Stage skill="mining" go={go} work={work} />
      <div className="bench mine">
        <PictureTabs label="Mining" value={room} onChange={setRoom} tabs={[
          { id: 'shaft', label: 'The shaft', art: <MatIcon id={band.ore} size={38} />, note: `Depth ${fmt(d.deepest)}` },
          { id: 'tools', label: 'Pick and machines', art: <Pick tier={d.pickTier} size={42} />, note: DELVE_PICKS[d.pickTier].name, alert: !!next && !delvePickBlocker(s), tut: 'mine-tools' },
        ]} />
        {room === 'shaft' ? (
          <div className="mine-floor">
            <CutAway s={s} layer={layer} select={select} activeLayer={active} dig={() => begin('push')} />
            <div className="mine-side"><Hazards s={s} /><RockFace s={s} layer={layer} /></div>
          </div>
        ) : <ToolShed s={s} layer={layer} back={() => setRoom('shaft')} />}
      </div>
      {d.landmarkPending && (
        <div className="modal-backdrop">
          <div className="card modal delve-landmark" role="dialog" aria-modal="true" aria-labelledby="delve-landmark-name">
            <p className="small">Depth {WORLDROOT_DEPTH}</p>
            <h2 id="delve-landmark-name">Worldroot Chamber</h2>
            <p>The shaft opens around an ancient root of glittering stone. The mine continues beneath it.</p>
            <button className="btn primary" onClick={() => game.act((st) => { st.delve.landmarkPending = false; select(WORLDROOT_DEPTH); })}>Enter the chamber</button>
          </div>
        </div>
      )}
    </>
  );
}
