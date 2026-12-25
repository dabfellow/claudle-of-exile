import { useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { COLLECTIBLES } from '../../data/collectibles';
import { GEAR, HEIST_JOBS, PREP_CAP, PREP_DOUBLE_MARKS, prepBoard, prepDef, type HeistJob } from '../../data/heist';
import { materialDef } from '../../data/materials';
import { ROGUES, rogueLevelXp, SPECIALTIES, talentPoints, type Rogue } from '../../data/rogues';
import { actionDef, actionsFor, type SkillAction } from '../../data/skills';
import { alarmChance, alarmKeeps, canStartJob, cleanChance, crewSlots, heistGearTargetPool, jobBlocker, jobExit, prepChance, prepHeld, prepKindsHeld, roomMs, setJobExit, setJobGearTarget, setPlannedJob, startHeist, stopHeistRepeat, toggleCrew } from '../../engine/heist';
import { quickStart } from '../../engine/quickStart';
import { activeCrew, chooseTactic, learnTalent, matchesRoom, roomRevealed, roomSpecialty, scoutRoom, tacticReason, trainReason, trainRogue, vaultProfile } from '../../engine/rogues';
import { actionBlocker, actionIntervalMs, startSkillAction, stopAction } from '../../engine/skills';
import { skillTreeStats } from '../../engine/skillTree';
import { deriveStats } from '../../engine/stats';
import type { GameState } from '../../engine/types';
import { game, useGame } from '../../game';
import { Art, fmt, fmtTime, GameIcon, MatIcon, Tooltip } from '../components/common';
import { Icon } from '../components/Icon';
import { MasteryProgress } from '../components/MasteryProgress';
import { SkillMinigame } from '../components/SkillMinigame';
import { StationDock } from '../components/StationDock';
import type { Page } from '../Layout';
import { placeArt } from './art';
import { PictureTabs } from './Bench';
import { Stage, StageTitle, workFor } from './Stage';
import './underworld.css';

type Room = 'marks' | 'heists' | 'crew';
const MARKS = actionsFor('thieving');
const KEEPSAKES = COLLECTIBLES.filter((c) => c.skill === 'thieving');
const pct = (x: number) => `${Math.round(x * 100)}%`;
const fine = (x: number) => `${+(x * 100).toFixed(2)}%`;
const takeName = (id: string) => (id === GEAR ? 'Stolen rare gear' : materialDef(id).name);

const MARK_FACES: Record<string, string> = {
  mark_peddler: 'portraits/trader', mark_hauler: 'monsters/brute', mark_runner: 'monsters/stalker', mark_outrider: 'monsters/outrider', mark_factor: 'monsters/tollmaster',
  mark_quartermaster: 'monsters/gunner', mark_warden: 'monsters/priest', mark_collector: 'monsters/vosk', mark_acolyte: 'monsters/zealot', mark_steward: 'monsters/stormcaller',
  mark_assayer: 'monsters/assayer', mark_broker: 'monsters/hexmerchant', mark_mintmaster: 'monsters/mintmaster', mark_chamberlain: 'monsters/chamberlain', mark_archivist: 'monsters/vaultwarden',
};
const ROGUE_FACES: Record<string, string> = {
  infiltrator: 'monsters/vaultthief', locksmith: 'monsters/gunner', lookout: 'monsters/informant', saboteur: 'monsters/powdermonkey', grifter: 'monsters/hexmerchant', bruiser: 'monsters/brute',
  shadow: 'monsters/stalker', tracker: 'monsters/outrider', pickpocket: 'monsters/lamplighter', hacker: 'monsters/indexer', acrobat: 'monsters/edgeskater', vigilante: 'monsters/bailiff',
};
const PREP_ART: Record<string, string> = { key: 'lock', ledger: 'book', patrol: 'clock', uniform: 'body', plan: 'map' };

const Face = ({ src, size }: { src?: string; size: number }) => <Art src={src ?? 'portraits/trader'} alt="" size={size} fallback={<GameIcon name="thieving" size={size * 0.6} color="#5b4223" />} />;
const Prize = ({ id, size = 34 }: { id: string; size?: number }) => (id === GEAR ? <Icon name="equipment" size={size} color="#5b4223" /> : <MatIcon id={id} size={size} />);
const prizeOf = (job: HeistJob) => (job.vault.find((d) => d.id !== GEAR && d.id !== 'gold') ?? job.vault.find((d) => d.id !== GEAR))?.id ?? GEAR;

const BOARD_UP = 'clipboard-up';

/** A sheet of paper on a wooden clipboard. On a narrow screen it stays down until you pick something. */
function Clipboard({ label, stamp, children }: { label: string; stamp?: ReactNode; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const up = () => setOpen(true);
    window.addEventListener(BOARD_UP, up);
    return () => window.removeEventListener(BOARD_UP, up);
  }, []);
  return (
    <>
    <div className={`clipboard-shade ${open ? 'open' : ''}`} onClick={() => setOpen(false)} />
    <section className={`clipboard ${open ? 'open' : ''}`} aria-label={label}>
      <button type="button" className="clipboard-shut" aria-label="Put the paper down" onClick={() => setOpen(false)}><Icon name="close" size={18} /></button>
      <span className="clipboard-clip" aria-hidden="true" />
      <div className="clipboard-paper">{stamp && <span className="stamp">{stamp}</span>}{children}</div>
    </section>
    </>
  );
}

/** Something pinned to the wall. */
function Pinned({ art, name, note, head, picked, locked, live, tag, tut, onClick }: { art: ReactNode; name: string; note?: ReactNode; head?: string; picked: boolean; locked?: string | null; live?: boolean; tag?: ReactNode; tut?: string; onClick: () => void }) {
  return (
    <button type="button" data-tut={tut} className={`pinned ${locked ? 'locked' : ''} ${live ? 'live' : ''}`} aria-pressed={picked} title={locked ?? name} onClick={onClick}>
      {head && <em>{head}</em>}
      <span className="pinned-art">{art}</span>
      <b>{name}</b>
      <small className="num">{note}</small>
      {tag && <i className="pinned-tag">{tag}</i>}
    </button>
  );
}

/** After a poster is picked on a narrow screen, bring its clipboard up. */
const showBoard = () => { if (window.matchMedia('(max-width: 1080px)').matches) window.dispatchEvent(new Event(BOARD_UP)); };

function Loot({ list }: { list: { id: string; top: string; name?: string }[] }) {
  return <ul className="paper-loot">{list.map((d, i) => <li key={`${d.id}${i}`}><Prize id={d.id} /><b className="num">{d.top}</b><span>{d.name ?? takeName(d.id)}</span></li>)}</ul>;
}

/** Pencil bar on paper. */
const Pencil = ({ label, value, note }: { label: string; value: number; note: string }) => <div className="pencil"><span>{label}</span><i><i style={{ width: `${Math.min(1, value) * 100}%` }} /></i><b className="num">{note}</b></div>;

const nextRecruit = (s: GameState) => {
  const have = s.heist.unlockedRogues?.length ?? 0;
  return { have, lifts: s.professionProgress.counters['thieving.markers'] ?? 0, at: have === 0 ? 3 : have === 1 ? 7 : 12 };
};

/** How to get someone for an empty seat, on the picture itself where nobody can miss it. */
function MeetRogue({ s, toMarks }: { s: GameState; toMarks: () => void }) {
  const next = nextRecruit(s);
  if (next.have >= 3) return null;
  return <button type="button" className="meet-rogue" onClick={toMarks}><GameIcon name="thieving" size={26} color="#ffe2a3" /><span><b>Pick pockets</b> to meet a rogue</span><i className="num">{Math.min(next.lifts, next.at)}/{next.at}</i></button>;
}

// ---------- street marks ----------

function Marks({ s, go, bar, picked, onPick, toHeists }: { s: GameState; go?: (p: Page) => void; bar: ReactNode; picked: string; onPick: (id: string) => void; toHeists: () => void }) {
  const a = MARKS.find((m) => m.id === picked) ?? MARKS[0];
  const d = deriveStats(s);
  const running = s.action?.kind === 'skill' ? s.action.actionId : null;
  const xp = +(a.xp * (1 + (d.skillXp + (skillTreeStats(s).skillXp ?? 0)) / 100)).toFixed(1);
  const planned = HEIST_JOBS.find((j) => j.id === s.heist.planned && !jobBlocker(s, j));
  const helps = (m: SkillAction) => planned ? prepBoard(planned.id).items.filter((e) => e.mark === m.id).map((e) => prepDef(e.kind).name) : [];
  const intel = HEIST_JOBS.filter((j) => !jobBlocker(s, j)).flatMap((j) => prepBoard(j.id).items.filter((e) => e.mark === a.id).map((e) => ({ job: j, kind: e.kind })));
  const recruit = nextRecruit(s);
  const work = workFor(s, a);
  const found = KEEPSAKES.filter((c) => s.collectibles.includes(c.id)).length;
  return (
    <>
      <Stage skill="thieving" go={go} work={work}>
        <figure className={`mark-about ${running === a.id ? 'live' : ''}`} aria-hidden="true"><Face src={MARK_FACES[a.id]} size={150} /></figure>
      </Stage>
      <div className="bench underworld">
        {bar}
        {(s.action?.kind === 'heist' || (s.heist.auto && s.action?.kind === 'skill')) && (
          <p className="bench-note">{s.action.kind === 'heist' ? `Your crew is in ${HEIST_JOBS.find((j) => s.action?.kind === 'heist' && j.id === s.action.jobId)?.name}. Picking a pocket calls it off.` : `Finding prep for ${HEIST_JOBS.find((j) => j.id === s.heist.auto)?.name}. The heist starts by itself.`} <button type="button" className="btn sm" onClick={toHeists}>See the heist</button></p>
        )}
        <div className="under-body">
          <div className="thief-alley-stage"><SkillMinigame skill="thieving" portrait={MARK_FACES[running ?? ''] ?? MARK_FACES[a.id]} targetName={running && MARK_FACES[running] ? actionDef(running).name : a.name} /></div>
          <div className="pin-wall" aria-label="Marks">
            {MARKS.map((m) => {
              const locked = actionBlocker(s, m);
              const prep = helps(m);
              return (
                <Pinned key={m.id} tut={`action-${m.id}`} art={<Face src={MARK_FACES[m.id]} size={84} />} name={m.name} picked={m.id === a.id} locked={locked} live={running === m.id}
                  note={locked ? <><Icon name="lock" size={12} /> Level {m.level}</> : <><MatIcon id="gold" size={15} /> {m.outputs?.gold ?? 0}</>}
                  tag={running === m.id ? 'Working' : prep.length ? prep.join(', ') : undefined} onClick={() => { onPick(m.id); showBoard(); }} />
              );
            })}
          </div>
          <Clipboard label={a.name} stamp={running === a.id ? 'On it' : undefined}>
            <header className="paper-head">
              <span className="photo"><Face src={MARK_FACES[a.id]} size={104} /></span>
              <div><h2>{a.name}</h2><p className="num">Level {a.level}<br />{(actionIntervalMs(s, a, d) / 1000).toFixed(1)}s a try<br />{xp} XP</p></div>
            </header>
            <h3>In their pockets</h3>
            <Loot list={[
              ...Object.entries(a.outputs ?? {}).map(([id, n]) => ({ id, top: `${n}`, name: `${materialDef(id).name}${a.outputChance !== undefined ? `, ${pct(a.outputChance)} of the time` : ''}` })),
              ...(a.bonus ?? []).map((b) => ({ id: b.id, top: fine(Math.min(1, b.chance)), name: `${b.qty > 1 ? `${b.qty} ` : ''}${materialDef(b.id).name}` })),
            ]} />
            <button type="button" className="btn thief-pickpocket" disabled={!!work.blocker} onClick={() => (running === a.id ? game.act(stopAction) : work.start())}>{work.blocker ?? (running === a.id ? 'Stop' : 'Pickpocket')}</button>
            {intel.length > 0 && <>
              <h3>Prep for heists <span className="num">{fine(prepChance(s, a.id))}{PREP_DOUBLE_MARKS.includes(a.id) && ', twice as much'}</span></h3>
              <ul className="paper-list">{intel.map(({ job, kind }) => <li key={job.id + kind}><Icon name={PREP_ART[kind] ?? 'map'} size={20} /><span>{prepDef(kind).name} for {job.name}</span><Pips n={prepHeld(s, job.id)[kind] ?? 0} of={PREP_CAP} /></li>)}</ul>
            </>}
            {recruit.have < 3 && <Pencil label="Until a rogue finds you" value={recruit.lifts / recruit.at} note={`${Math.min(recruit.lifts, recruit.at)}/${recruit.at}`} />}
            {!work.blocker && <MasteryProgress s={s} mastery={a.mastery} compact />}
          </Clipboard>
        </div>
        <section>
          <h3 className="under-h">Keepsakes <span className="num">{found}/{KEEPSAKES.length}</span></h3>
          <div className="keepsakes">
            {KEEPSAKES.map((c) => { const have = s.collectibles.includes(c.id); return <Tooltip key={c.id} content={<div className="tip"><b>{have ? c.name : 'Not found yet'}</b><br />{have ? c.flavour : c.zoneName}</div>}><span tabIndex={0} className={have ? 'on' : ''}><Icon name="ring" size={26} /><b>{have ? c.name : c.zoneName}</b></span></Tooltip>; })}
          </div>
        </section>
      </div>
    </>
  );
}

const Pips = ({ n, of }: { n: number; of: number }) => <span className="pips" aria-label={`${n} of ${of}`} title={`${n} of ${of}`}>{Array.from({ length: of }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span>;

// ---------- heists ----------

function Heists({ s, bar, toMarks, toCrew }: { s: GameState; bar: ReactNode; toMarks: (mark?: string) => void; toCrew: () => void }) {
  const live = s.action?.kind === 'heist' ? s.action.jobId : s.heist.auto || null;
  const [picked, setPicked] = useState(() => live ?? HEIST_JOBS.filter((j) => !jobBlocker(s, j)).at(-1)?.id ?? HEIST_JOBS[0].id);
  const job = HEIST_JOBS.find((j) => j.id === picked) ?? HEIST_JOBS[0];
  const crew = activeCrew(s);
  return (
    <>
      <section className="hideaway" style={{ backgroundImage: `url(${placeArt('thieving')})`, '--skill': '#c9a35a' } as CSSProperties} aria-label="Heists">
        <StageTitle skill="thieving" title="Heists" />
        <p className="tally num">{s.heist.tally.jobs} done<br />{s.heist.tally.alarms} alarms</p>
        <button type="button" className="crew-strip" onClick={toCrew} title="Choose your crew">
          {[0, 1, 2].map((i) => { const r = ROGUES.find((x) => x.id === crew[i]); return <span key={i} className={r ? 'on' : ''}>{r ? <Face src={ROGUE_FACES[r.id]} size={62} /> : <Icon name="plus" size={26} />}<b>{r?.name ?? 'Empty'}</b></span>; })}
          <em>{crew.length >= 3 ? 'Your crew' : `Needs ${3 - crew.length} more rogue${crew.length === 2 ? '' : 's'}`}</em>
        </button>
        <MeetRogue s={s} toMarks={() => toMarks()} />
      </section>
      <div className="bench underworld">
        {bar}
        <div className="under-body">
          <div className="pin-wall" aria-label="Jobs">
            {HEIST_JOBS.map((j) => {
              const locked = jobBlocker(s, j);
              const need = prepBoard(j.id).min;
              return <Pinned key={j.id} art={<Prize id={prizeOf(j)} size={76} />} name={j.name} picked={j.id === job.id} locked={locked} live={live === j.id} note={locked ? <><Icon name="lock" size={12} /> Level {j.level}</> : <>Prep <Pips n={Math.min(need, prepKindsHeld(s, j.id))} of={need} /></>} tag={live === j.id ? s.action?.kind === 'heist' ? `Room ${s.action.room}` : 'Finding prep' : s.heist.planned === j.id ? 'Planned' : undefined} onClick={() => { setPicked(j.id); showBoard(); }} />;
            })}
          </div>
          <JobSheet s={s} job={job} toMarks={toMarks} />
        </div>
      </div>
    </>
  );
}

function JobSheet({ s, job, toMarks }: { s: GameState; job: HeistJob; toMarks: (mark?: string) => void }) {
  const blocker = jobBlocker(s, job);
  const exit = jobExit(s, job);
  const run = s.action?.kind === 'heist' && s.action.jobId === job.id ? s.action : null;
  const casing = s.heist.auto === job.id && s.action?.kind === 'skill';
  const reason = canStartJob(s, job.id);
  const board = prepBoard(job.id);
  const held = prepHeld(s, job.id);
  const planned = s.heist.planned === job.id;
  const profile = vaultProfile(job);
  const has = (k: string) => (run ? (run.prep ?? []).includes(k as never) : ((held as Record<string, number>)[k] ?? 0) > 0);
  const gear = job.drops.some((d) => d.id === GEAR) || job.vault.some((d) => d.id === GEAR) ? heistGearTargetPool(s, job) : null;
  const rooms: { n: number; kind: 'room' | 'hidden' | 'vault' }[] = Array.from({ length: job.rooms - 1 }, (_, i) => ({ n: i + 1, kind: 'room' }));
  if (has('ledger')) rooms.push({ n: job.rooms, kind: 'hidden' });
  rooms.push({ n: job.rooms + (has('ledger') ? 1 : 0), kind: 'vault' });
  const pay = (
    <>
      <h3>In the vault</h3>
      <Loot list={job.vault.map((d) => ({ id: d.id, top: d.chance < 1 ? pct(d.chance) : `${fmt(d.qty)}`, name: d.chance < 1 && d.qty > 1 ? `${fmt(d.qty)} ${takeName(d.id)}` : undefined }))} />
      <h3>In each room <span>more in deeper rooms</span></h3>
      <Loot list={[{ id: 'gold', top: `${job.gold}` }, ...job.drops.map((d) => ({ id: d.id, top: `${+(d.chance * 100).toFixed(1)}%`, name: d.qty > 1 ? `${d.qty} ${takeName(d.id)}` : undefined }))]} />
      {job.id === 'occult_treasury' && <p className="paper-note">Each room gives a Treasury Fragment, and a clean vault gives 4 more, plus an Oath Fragment and a 0.5% chance of Borrowed Tomorrow. Every 12 rooms gives an Oath Fragment too ({(s.professionProgress.counters['thieving.treasury_rooms'] ?? 0) % 12}/12).</p>}
      {gear && !blocker && !run && <>
        <h3>Gear to look for <span className="num">{gear.bases.length} kinds, item level {gear.ilvl}</span></h3>
        <div className="paper-choices">{(['all', 'weapon', 'armour', 'jewellery'] as const).map((c) => <button key={c} type="button" aria-pressed={gear.category === c} onClick={() => game.act((st) => setJobGearTarget(st, job.id, c))}>{{ all: 'Anything', weapon: 'Weapons', armour: 'Armour', jewellery: 'Jewellery' }[c]}</button>)}</div>
      </>}
      {!blocker && <MasteryProgress s={s} mastery={job.mastery} compact />}
    </>
  );
  return (
    <>
    <Clipboard label={job.name} stamp={run ? 'Inside' : s.professionProgress.discoveries[`heist_clean_${job.id}`] ? 'Done clean' : undefined}>
      <header className="paper-head">
        <span className="photo"><Prize id={prizeOf(job)} size={88} /></span>
        <div><h2>{job.name}</h2><p className="num">Level {job.level} · {profile.layout}<br />{job.rooms} rooms, {fmtTime(job.roomMs)} each<br />Threat {profile.threat}</p></div>
      </header>
      <p className="paper-says">{job.desc}</p>

      <ol className="blueprint" aria-label="Rooms. Click one to leave after it.">
        {rooms.map((r) => {
          const out = exit >= job.rooms ? r.kind === 'vault' : r.n === exit;
          const past = exit < job.rooms && r.n > exit;
          return (
            <li key={r.kind + r.n}>
              <button type="button" disabled={!!run || !!blocker || r.kind === 'hidden'} title={r.kind === 'vault' ? 'Go all the way to the vault' : r.kind === 'hidden' ? 'The Ledger opens this hidden room' : `Leave after room ${r.n}`} onClick={() => game.act((st) => setJobExit(st, job.id, r.kind === 'vault' ? job.rooms : r.n))}
                className={`${r.kind} ${run && r.n < run.room ? 'cleared' : ''} ${run && r.n === run.room ? 'here' : ''} ${past ? 'past' : ''}`}>
                {r.kind === 'vault' ? <Icon name={has('key') ? 'trophy' : 'lock'} size={22} /> : r.kind === 'hidden' ? '?' : r.n}
                {out && <small>Way out</small>}
              </button>
            </li>
          );
        })}
      </ol>

      {run ? <Inside s={s} job={job} run={run} /> : blocker ? <p className="paper-locked"><Icon name="lock" size={18} /> {blocker}</p> : (
        <>
          <p className="paper-odds"><b className="num">{pct(cleanChance(s, job, exit))}</b> to get out clean{exit < job.rooms && ', without the vault'}. An alarm costs you {pct(1 - alarmKeeps(s))} of the take.</p>
          <button type="button" className="btn thief-pickpocket" disabled={!casing && !!reason} title={reason ?? undefined} onClick={() => game.act((st, ctx) => { if (casing) stopAction(st); else startHeist(st, ctx, job.id); })}>{casing ? 'Stop' : reason?.replace(/ of these$/, ' kinds of prep') ?? 'Start the heist'}</button>
          {casing && <p className="paper-note">Finding prep on the street. The heist starts by itself.</p>}
        </>
      )}
      {(run || casing) && <SkillMinigame skill="thieving" />}

      {!blocker && board.items.length > 0 && <>
        <h3>Prep <span className="num">{prepKindsHeld(s, job.id)} of {board.min} needed</span></h3>
        <div className="prep-cards">
          {board.items.map((e) => {
            const def = prepDef(e.kind);
            const mark = MARKS.find((m) => m.id === e.mark);
            const working = s.action?.kind === 'skill' && s.action.actionId === e.mark;
            return (
              <div key={e.kind} className={(held[e.kind] ?? 0) > 0 ? 'have' : ''}>
                <Icon name={PREP_ART[e.kind] ?? 'map'} size={34} />
                <b>{def.name}</b>
                <Pips n={held[e.kind] ?? 0} of={PREP_CAP} />
                <small>{def.effect}</small>
                <button type="button" className="btn sm" disabled={!mark || working || s.action?.kind === 'heist'} title={s.action?.kind === 'heist' ? 'Your crew is inside. Stop the heist first.' : `${fine(prepChance(s, e.mark))} each time`} onClick={() => { game.act((st, ctx) => { startSkillAction(st, ctx, e.mark); }); toMarks(e.mark); }}>{working ? 'Working' : `Rob ${mark?.name ?? 'the mark'}`}</button>
              </div>
            );
          })}
        </div>
        <button type="button" className={`btn sm plan-toggle ${planned ? 'selected' : ''}`} aria-pressed={planned} title="Shows which marks carry prep for this job" onClick={() => game.act((st) => { setPlannedJob(st, planned ? null : job.id); })}>{planned ? '✓ Shown on the posters' : 'Show who carries it'}</button>
      </>}
      <div className="paper-pay">{pay}</div>
      </Clipboard>
      <section className="loot-sheet clipboard-paper clipboard" aria-label="What it pays">{pay}</section>
    </>
  );
}

/** The heist under way: this room, what your crew can do, and the bag so far. */
function Inside({ s, job, run }: { s: GameState; job: HeistJob; run: Extract<GameState['action'], { kind: 'heist' }> }) {
  const time = roomMs(s, job, deriveStats(s));
  const specialty = roomSpecialty(job, run.room);
  const seen = roomRevealed(s);
  const able = activeCrew(s).filter((id) => matchesRoom(s, id, specialty));
  return (
    <div className="inside">
      <Pencil label={`Room ${run.room} of ${run.lastRoom}`} value={run.progress / time} note={`${pct(alarmChance(s, job, run.room))} alarm`} />
      {run.tactic ? <p><b>{run.tactic === 'bypass' ? 'Slipping past. No loot from this room.' : 'Grabbing everything. Riskier, richer.'}</b></p>
        : !seen ? <button type="button" className="btn sm" title="Takes up to 3 seconds more" onClick={() => game.act(scoutRoom)}>Look ahead</button>
        : <>
          <p>This room calls for <b>{specialty}</b>.{!able.length && ' Nobody here can do it.'}</p>
          {able.map((id) => (
            <div key={id} className="tactic">
              <Face src={ROGUE_FACES[id]} size={42} /><b>{ROGUES.find((r) => r.id === id)?.name}</b>
              {(['bypass', 'greed'] as const).map((t) => { const no = tacticReason(s, id, t, job); return <button key={t} type="button" className="btn sm" disabled={!!no} title={no ?? (t === 'bypass' ? 'Skip the room safely, leaving its loot' : '50% more gold and drops, 15 points more alarm risk')} onClick={() => game.act((st) => chooseTactic(st, id, t, job))}>{t === 'bypass' ? 'Slip past' : 'Take it all'}</button>; })}
            </div>
          ))}
        </>}
      <h3>In the bag</h3>
      {Object.keys(run.take).length ? <Loot list={Object.entries(run.take).map(([id, n]) => ({ id, top: fmt(n) }))} /> : <p>Nothing yet.</p>}
      <div className="paper-choices">
        {s.heist.auto && <button type="button" onClick={() => game.act((st) => stopHeistRepeat(st))}>Stop after this one</button>}
        <button type="button" className="run-away" title="You lose the prep and the bag" onClick={() => game.act((st) => stopAction(st))}>Drop it and run</button>
      </div>
    </div>
  );
}

// ---------- the crew ----------

function Crew({ s, bar, toMarks }: { s: GameState; bar: ReactNode; toMarks: () => void }) {
  const met = s.heist.unlockedRogues ?? [];
  const [picked, setPicked] = useState(() => s.heist.crew[0] ?? met[0] ?? '');
  const rogue = ROGUES.find((r) => r.id === picked && met.includes(r.id)) ?? ROGUES.find((r) => met.includes(r.id));
  const recruit = nextRecruit(s);
  return (
    <>
      <section className="hideaway crew" style={{ backgroundImage: `url(${placeArt('thieving')})`, '--skill': '#c9a35a' } as CSSProperties} aria-label="Crew">
        <StageTitle skill="thieving" title="Your crew" />
        <div className="seats">
          {Array.from({ length: crewSlots(s) }, (_, i) => {
            const r = ROGUES.find((x) => x.id === s.heist.crew[i]);
            return <button key={i} type="button" className={r ? 'on' : ''} disabled={!r} onClick={() => { if (r) { setPicked(r.id); showBoard(); } }}><span>{r ? <Face src={ROGUE_FACES[r.id]} size={118} /> : <Icon name="plus" size={40} />}</span><b>{r?.name ?? 'Empty'}</b><small>{r ? `${r.class}, level ${s.heist.roster?.[r.id]?.level ?? 1}` : met.length ? 'Pick someone below' : 'Nobody yet'}</small></button>;
          })}
        </div>
        <MeetRogue s={s} toMarks={toMarks} />
      </section>
      <div className="bench underworld">
        {bar}
        <div className="under-body">
          <div className="pin-wall" aria-label="Rogues">
            {ROGUES.map((r) => {
              const p = s.heist.roster?.[r.id];
              const known = met.includes(r.id);
              return <Pinned key={r.id} art={<Face src={ROGUE_FACES[r.id]} size={84} />} name={known ? r.name : '???'} picked={rogue?.id === r.id} locked={known ? null : 'You meet rogues while picking pockets'} note={known ? r.class : 'Not met'} tag={!known ? undefined : p?.training ? 'Training' : p && talentPoints(p) > 0 ? 'New talent' : s.heist.crew.includes(r.id) ? 'On the crew' : undefined} onClick={() => { if (known) { setPicked(r.id); showBoard(); } }} />;
            })}
          </div>
          {rogue ? <RogueSheet key={rogue.id} s={s} rogue={rogue} /> : (
            <Clipboard label="No crew yet">
              <h2>Nobody yet</h2>
              <p className="paper-says">Rogues notice good hands. Pick a few pockets and one will come to you.</p>
              <Pencil label="Until the first" value={recruit.lifts / recruit.at} note={`${Math.min(recruit.lifts, recruit.at)}/${recruit.at}`} />
              <button type="button" className="btn thief-pickpocket" onClick={toMarks}>Pick some pockets</button>
            </Clipboard>
          )}
        </div>
      </div>
    </>
  );
}

function RogueSheet({ s, rogue }: { s: GameState; rogue: Rogue }) {
  const r = s.heist.roster?.[rogue.id];
  const open = SPECIALTIES.filter((x) => x !== rogue.primary && !(r?.mastered ?? []).includes(x));
  const [want, setWant] = useState(open[0] ?? '');
  if (!r) return null;
  const teach = open.includes(want) ? want : open[0] ?? '';
  const on = s.heist.crew.includes(rogue.id);
  const busy = s.action?.kind === 'heist';
  const no = teach ? trainReason(s, rogue.id, teach) : 'Knows everything';
  const points = talentPoints(r);
  return (
    <Clipboard label={rogue.name} stamp={on ? 'On the crew' : undefined}>
      <header className="paper-head">
        <span className="photo"><Face src={ROGUE_FACES[rogue.id]} size={104} /></span>
        <div><h2>{rogue.name}</h2><p className="num">{rogue.class}<br />Level {r.level}</p></div>
      </header>
      <Pencil label="Experience" value={r.level === 100 ? 1 : r.xp / rogueLevelXp(r.level)} note={r.level === 100 ? 'Max' : `${fmt(r.xp)}/${fmt(rogueLevelXp(r.level))}`} />
      <button type="button" className="btn thief-pickpocket" disabled={busy || !!r.training} title={busy ? 'The crew is fixed during a heist' : undefined} onClick={() => game.act((st) => toggleCrew(st, rogue.id))}>{r.training ? `Training, back in ${r.training.remaining} heists` : on ? 'Leave behind' : 'Bring along'}</button>
      <h3>Good at <span className="num">+{Math.min(10, r.level) * 2}% in matching rooms</span></h3>
      <div className="skills-of"><b>{rogue.primary}</b>{rogue.secondary.map((x) => <span key={x}>{x}</span>)}{r.mastered.map((x) => <b key={x}>{x}</b>)}</div>
      <h3>Talents <span>{points > 0 ? `${points} to spend` : r.level < 15 ? 'first at level 15' : 'one every 5 levels'}</span></h3>
      <ol className="talents">
        {rogue.talentTree.map((t) => {
          const got = r.talents.includes(t.id);
          const can = !busy && t.id === r.talents.length + 1 && points >= 1;
          return <li key={t.id}><Tooltip content={<div className="tip"><b>{t.name}</b><br />{t.effect}</div>}><button type="button" className={`${got ? 'on' : can ? 'can' : ''} ${t.tier === 3 ? 'big' : ''}`} aria-disabled={!can} aria-label={`${t.name}: ${t.effect}`} onClick={() => can && game.act((st) => learnTalent(st, rogue.id, t.id))}>{got ? '✓' : t.id}</button></Tooltip></li>;
        })}
      </ol>
      {(() => { const next = rogue.talentTree[r.talents.length]; return next && <p className="paper-note">Next: <b>{next.name}</b>. {next.effect}</p>; })()}
      {open.length > 0 && !r.training && <>
        <h3>Teach a new trick <span className="num"><MatIcon id="gold" size={15} /> 5,000, away for 2 heists</span></h3>
        <div className="paper-choices">
          <select aria-label="What to teach" value={teach} onChange={(e) => setWant(e.target.value)}>{open.map((x) => <option key={x}>{x}</option>)}</select>
          <button type="button" disabled={!!no} title={no ?? undefined} onClick={() => game.act((st) => trainRogue(st, rogue.id, teach))}>Teach</button>
        </div>
        {no && <p className="paper-note">{no}</p>}
      </>}
    </Clipboard>
  );
}

// ---------- the page ----------

export function ThievingStores({ s }: { s: GameState }) {
  const planned = HEIST_JOBS.find((j) => j.id === s.heist.planned);
  const met = s.heist.unlockedRogues?.length ?? 0;
  const found = KEEPSAKES.filter((c) => s.collectibles.includes(c.id)).length;
  return (
    <StationDock label="Your take" items={[
      { key: 'gold', icon: <MatIcon id="gold" size={26} />, label: 'Gold', value: s.storage.bank.gold ?? 0 },
      { key: 'crew', icon: <Icon name="skull" size={22} />, label: met >= 3 ? 'Crew' : 'Rogues met', value: met >= 3 ? `${activeCrew(s).length}/${crewSlots(s)}` : `${met}/3` },
      ...(planned ? [{ key: 'job', icon: <Icon name="target" size={22} />, label: planned.name, value: `${prepKindsHeld(s, planned.id)}/${prepBoard(planned.id).min}`, title: `Prep for ${planned.name}` }] : []),
      ...['treasury_fragment', 'oath_fragment'].filter((id) => (s.storage.bank[id] ?? 0) > 0).map((id) => ({ key: id, icon: <MatIcon id={id} size={26} />, label: materialDef(id).name, value: s.storage.bank[id] })),
      { key: 'keepsakes', icon: <Icon name="ring" size={22} />, label: 'Keepsakes', value: `${found}/${KEEPSAKES.length}`, dim: found === 0 },
    ]} />
  );
}

/** Thieving: marks pinned to the wall, heists to plan, and the rogues who come along. */
export function Underworld({ go }: { go?: (p: Page) => void }) {
  const s = useGame();
  const [room, setRoom] = useState<Room>('marks');
  const [mark, setMark] = useState(() => (s.action?.kind === 'skill' && actionDef(s.action.actionId).skill === 'thieving' ? s.action.actionId : quickStart(s, 'thieving')?.action.id ?? MARKS[0].id));
  const notice = s.heist.notice;
  useEffect(() => {
    if (!notice) return;
    // read and clear in one step, so a second run of this effect can't show it again
    let text: string | undefined;
    game.act((st) => { text = st.heist.notice; delete st.heist.notice; });
    if (text) game.pushToast(text, 'good');
  }, [notice]);
  const met = s.heist.unlockedRogues ?? [];
  const spend = met.some((id) => { const p = s.heist.roster?.[id]; return p && talentPoints(p) > 0; });
  const bar = (
    <PictureTabs label="Thieving" value={room} onChange={setRoom} tabs={[
      { id: 'marks', label: 'Pockets', art: <Icon name="coin" size={30} color="#f0c95a" />, note: `${MARKS.filter((m) => !actionBlocker(s, m)).length}/${MARKS.length} marks`, tut: 'skill-tab-marks' },
      { id: 'heists', label: 'Heists', art: <Icon name="lock" size={30} color="#e0a868" />, note: s.action?.kind === 'heist' ? `Room ${s.action.room}` : `${HEIST_JOBS.filter((j) => !jobBlocker(s, j)).length}/${HEIST_JOBS.length} jobs`, tut: 'skill-tab-heists', alert: s.action?.kind === 'heist' },
      { id: 'crew', label: 'Crew', art: <Icon name="skull" size={30} color="#d9d1c2" />, note: `${s.heist.crew.length}/${crewSlots(s)} seats`, tut: 'skill-tab-crew', alert: spend || (met.length > s.heist.crew.length && s.heist.crew.length < crewSlots(s)) },
    ]} />
  );
  if (room === 'heists') return <Heists s={s} bar={bar} toMarks={(id) => { if (id) setMark(id); setRoom('marks'); }} toCrew={() => setRoom('crew')} />;
  if (room === 'crew') return <Crew s={s} bar={bar} toMarks={() => setRoom('marks')} />;
  return <Marks s={s} go={go} bar={bar} picked={mark} onPick={setMark} toHeists={() => setRoom('heists')} />;
}
