import { useState } from 'react';
import { alchemyCategory, INFUSION_BREW_HERBS, infusionDef, INFUSIONS, MAX_INFUSION_RANK, type InfusionDef } from '../../data/alchemy';
import { isLateCraft } from '../../data/lateCrafts';
import { isCurrency, materialDef } from '../../data/materials';
import { actionDef, actionsFor, type SkillAction } from '../../data/skills';
import {
  alchemyAccessHint, alchemyPreview, brewsForNextRank, firstOpenInfusionSlot, flaskInfusionSlots, flawlessBarStack, GRAND_FLAWLESS_BARS, herbStockForSource, infusionFitBlocker, infusionRank,
  infusionStrength, infusionUnlocked, pourVial, prependInfusion, queueInfusion, removeQueuedInfusion, sourceFitsInfusion, strainPotency,
} from '../../engine/alchemy';
import { flaskName } from '../../engine/flasks';
import { parseStrain, strainLabel } from '../../engine/foraging';
import { quickStart } from '../../engine/quickStart';
import { actionBlocker, actionIntervalMs, skillLevel, startSkillAction } from '../../engine/skills';
import { deriveStats } from '../../engine/stats';
import type { GameState } from '../../engine/types';
import { game, useGame } from '../../game';
import { bottleArt, infusionColor, tubeArt } from '../alchemyArt';
import { fmt, fmtTime, MatIcon } from '../components/common';
import { FlaskIcon } from '../components/FlaskView';
import { Icon } from '../components/Icon';
import { SkillMinigame } from '../components/SkillMinigame';
import type { Page } from '../Layout';
import { BatchPick, BenchCard, LateShelf, PictureTabs, RecipeShelf } from './Bench';
import { Stage, workFor, type StageWork } from './Stage';
import './brew-bench.css';

type Room = 'flasks' | 'infusions' | 'reagents' | 'belt';
const outOf = (a: SkillAction) => Object.keys(a.outputs ?? a.protectedOutputs ?? {})[0] ?? '';
const pct = (n: number) => `${Math.round(n * 100)}%`;
const plain = () => actionsFor('alchemy').filter((a) => a.id !== 'brew_infusion' && !a.batchOf && !isLateCraft(a)).sort((a, b) => a.level - b.level);
const FLASK_SHELVES = [['life', 'Life'], ['mana', 'Mana'], ['defence', 'Defence'], ['utility', 'Utility'], ['grand', 'Grand flasks']] as const;
const roomOf = (a: SkillAction): Room => { const c = alchemyCategory(a); return isLateCraft(a) || c === 'reagents' || c === 'currency' ? 'reagents' : 'flasks'; };

function Bottle({ id, size }: { id: string; size: number }) {
  return <img className="brew-pixel" src={bottleArt(infusionColor(id))} width={size} height={size} alt="" draggable={false} />;
}

/** Herbs that can go in: the plain one, and any bred strain that fits. */
function sourcesFor(s: GameState, def: InfusionDef): string[] {
  const strains = Object.keys(s.foraging.strainHerbs).filter((k) => (s.foraging.strainHerbs[k] ?? 0) > 0 && sourceFitsInfusion(def.id, k));
  return [...(def.rareMutation ? [] : [def.herb]), ...strains];
}

function InfusionShelf({ s, picked, onPick }: { s: GameState; picked: string; onPick: (id: string) => void }) {
  const brewing = s.action?.kind === 'skill' && s.action.actionId === 'brew_infusion' ? s.alchemy.queue[0]?.infusion : null;
  const shelf = (label: string, list: readonly InfusionDef[]) => (
    <section className="shelf">
      <h3>{label}</h3>
      <div className="shelf-row">
        {list.map((def) => {
          const open = infusionUnlocked(s, def.id);
          const ready = open && sourcesFor(s, def).some((k) => herbStockForSource(s, k) >= INFUSION_BREW_HERBS);
          return (
            <button key={def.id} type="button" aria-pressed={picked === def.id} title={def.effect} className={`shelf-item ${!open ? 'locked' : ready ? 'ready' : 'short'} ${brewing === def.id ? 'running' : ''}`} onClick={() => onPick(def.id)}>
              <span className="shelf-art"><Bottle id={def.id} size={58} /></span>
              <b>{def.name}</b>
              {brewing === def.id ? <span className="shelf-state go">Brewing</span> : !open ? <span className="shelf-state"><Icon name="lock" size={11} /> {def.rareMutation ? 'Rare herb' : def.level}</span>
                : <span className="shelf-cost"><span className={`num ${ready ? '' : 'bad'}`}><MatIcon id={def.herb} size={15} />{INFUSION_BREW_HERBS}</span></span>}
              {open && <i className="shelf-held num" title="Rank">{infusionRank(s, def.id).rank}</i>}
            </button>
          );
        })}
      </div>
    </section>
  );
  return <>{shelf('For any flask', INFUSIONS.filter((d) => !d.grandOnly && !d.rareMutation))}{shelf('For Grand flasks', INFUSIONS.filter((d) => d.grandOnly && !d.rareMutation))}{shelf('Legendary, from rare herbs', INFUSIONS.filter((d) => d.rareMutation))}</>;
}

/** Pour your vials into the flasks you carry: pick up a vial, then click where it goes. */
function Belt({ s, say, brew }: { s: GameState; say: (text: string) => void; brew: () => void }) {
  const [heldId, hold] = useState<string | null>(null);
  const [ask, setAsk] = useState<string | null>(null);
  const vials = s.alchemy.vials;
  const at = vials.findIndex((v) => v.id === heldId);
  const held = at >= 0 ? vials[at] : null;
  const pour = (belt: number, slot: number) => {
    if (!held) return;
    const problem = game.act((st) => pourVial(st, belt, slot, at));
    setAsk(null);
    say(problem ?? `Poured ${infusionDef(held.infusion)?.name} into ${flaskName(s.flaskSlots[belt]!)}`);
    if (!problem) hold(null);
  };
  return (
    <div className={`brew-belt ${held ? 'holding' : ''}`}>
      <section className="shelf brew-vials">
        <h3>Your vials</h3>
        {vials.length ? <div className="shelf-row">
          {vials.map((v) => (
            <button key={v.id} type="button" className="shelf-item ready" aria-pressed={v.id === heldId} title={infusionDef(v.infusion)?.effect} onClick={() => { hold(v.id === heldId ? null : v.id); setAsk(null); }}>
              <span className="shelf-art"><Bottle id={v.infusion} size={54} /></span><b>{infusionDef(v.infusion)?.name ?? v.infusion}</b><span className="shelf-state">{pct(v.strength)}</span>
            </button>
          ))}
        </div> : <button type="button" className="brew-none" onClick={brew}><img className="brew-pixel" src={bottleArt('clear')} width={52} height={52} alt="" /><span><b>No vials yet</b>Brew an infusion ›</span></button>}
      </section>
      <p className="brew-tip">{held ? <><Bottle id={held.infusion} size={26} /> {infusionDef(held.infusion)?.effect}. Click a slot to pour it in.</> : vials.length ? 'Pick up a vial, then click a flask' : 'Infusions make a flask better for good'}</p>
      <div className="brew-flasks">
        {s.flaskSlots.map((f, belt) => {
          if (!f) return <article key={belt} className="none"><span className="brew-ghost" /><b>No flask</b></article>;
          const no = held ? infusionFitBlocker(held.infusion, f) : null;
          const open = firstOpenInfusionSlot(f);
          return (
            <article key={belt} className={held ? (no ? 'wont' : 'can') : ''}>
              <button type="button" className="brew-flask" disabled={!held || !!no} title={no ?? undefined} onClick={() => (open < 0 ? say('That flask is full. Click the one to replace.') : pour(belt, open))}><FlaskIcon f={f} size={84} /></button>
              <b>{flaskName(f)}</b>
              {no && <small className="bad">{no}</small>}
              <div>
                {Array.from({ length: flaskInfusionSlots(f) }, (_, slot) => {
                  const inf = f.infusions?.[slot];
                  const key = `${belt}.${slot}`;
                  return (
                    <button key={slot} type="button" className={inf ? 'full' : ''} disabled={!held || !!no} title={inf ? infusionDef(inf.id)?.effect : undefined}
                      onClick={() => { if (inf && ask !== key) setAsk(key); else pour(belt, inf ? slot : Math.min(slot, f.infusions?.length ?? 0)); }}>
                      {inf ? <><Bottle id={inf.id} size={30} /><span>{ask === key ? 'Replace it?' : infusionDef(inf.id)?.name}</span><small className="num">{pct(inf.strength)}</small></> : <><i /><span>{held && !no ? 'Pour here' : 'Empty'}</span></>}
                    </button>
                  );
                })}
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}

/** What the cauldron does next, as tubes in a rack. */
function LineUp({ s, say }: { s: GameState; say: (text: string) => void }) {
  const queue = s.alchemy.queue;
  const brewing = s.action?.kind === 'skill' && s.action.actionId === 'brew_infusion';
  const busy = s.action?.kind === 'skill' && actionDef(s.action.actionId).skill === 'alchemy';
  const next = brewing ? queue.slice(1) : queue;
  if (!next.length) return null;
  const no = actionBlocker(s, actionDef('brew_infusion'));
  return (
    <section className="brew-line" aria-label="Brewing next">
      <b>Next</b>
      {next.map((q, i) => {
        const short = herbStockForSource(s, q.source) < INFUSION_BREW_HERBS;
        return <span key={i} className={short ? 'short' : ''} title={`${infusionDef(q.infusion)?.name} from ${strainLabel(q.source)}${short ? ', not enough herbs yet' : ''}`}><i style={{ backgroundImage: `url(${tubeArt(infusionColor(q.infusion))})` }} />{infusionDef(q.infusion)?.name}<button type="button" aria-label="Take it out" onClick={() => game.act((st) => removeQueuedInfusion(st, i + (brewing ? 1 : 0)))}>×</button></span>;
      })}
      {!busy && <button type="button" className="btn sm primary" disabled={!!no} onClick={() => say(game.act((st, ctx) => startSkillAction(st, ctx, 'brew_infusion')) ?? '')}>{no ?? 'Brew these'}</button>}
    </section>
  );
}

/** Alchemy: flasks, infusions and reagents on their shelves, brewed by clicking the cauldron, and the belt you pour them into. */
export function BrewBench({ go }: { go?: (page: Page) => void }) {
  const s = useGame();
  const level = skillLevel(s, 'alchemy');
  const recipes = plain();
  const going = s.action?.kind === 'skill' ? actionDef(s.action.actionId) : null;
  const brewing = going?.id === 'brew_infusion' ? s.alchemy.queue[0] : null;
  const [a, setA] = useState<SkillAction>(() => {
    const best = quickStart(s, 'alchemy')?.action;
    return going?.skill === 'alchemy' && !brewing ? going : best && best.id !== 'brew_infusion' ? best : recipes[0];
  });
  const [inf, setInf] = useState(() => brewing?.infusion ?? INFUSIONS[0].id);
  const [source, setSource] = useState<string | null>(null);
  const [room, setRoom] = useState<Room>(() => (brewing || (!going && s.alchemy.queue.length) ? 'infusions' : roomOf(a)));
  const [note, say] = useState('');

  const enter = (r: Room) => {
    setRoom(r);
    say('');
    if (r === 'belt' || r === 'infusions' || roomOf(a) === r) return;
    const open = recipes.filter((x) => roomOf(x) === r && x.level <= level);
    setA([...open].reverse().find((x) => !actionBlocker(s, x)) ?? open.at(-1) ?? recipes.find((x) => roomOf(x) === r)!);
  };
  const pick = (x: SkillAction) => { setA(x); say(''); };

  const def = infusionDef(inf)!;
  const sources = sourcesFor(s, def);
  const herb = source && sources.includes(source) ? source : sources.find((k) => herbStockForSource(s, k) >= INFUSION_BREW_HERBS) ?? sources[0];
  const herbs = herb ? herbStockForSource(s, herb) : 0;
  const learned = infusionUnlocked(s, def.id);
  const infWork: StageWork = {
    action: actionDef('brew_infusion'),
    name: `${def.name} infusion`,
    art: <Bottle id={def.id} size={46} />,
    other: !!brewing && brewing.infusion !== def.id,
    blocker: !learned ? (def.rareMutation ? `Learned by brewing with a ${def.rareMutation} herb` : `Opens at level ${def.level}`) : !herb ? `Needs a ${def.rareMutation} herb` : herbs < INFUSION_BREW_HERBS ? 'Not enough herbs' : null,
    missing: learned && herb && herbs < INFUSION_BREW_HERBS ? [{ id: parseStrain(herb).species, have: herbs, need: INFUSION_BREW_HERBS }] : [],
    start: () => say(game.act((st, ctx) => {
      const no = prependInfusion(st, def.id, herb);
      if (no) return no;
      const stuck = startSkillAction(st, ctx, 'brew_infusion');
      if (stuck) st.alchemy.queue.shift();
      return stuck;
    }) ?? ''),
  };
  const hint = alchemyAccessHint(s, a);
  const work: StageWork = room === 'infusions' ? infWork : workFor(s, a);
  const rank = infusionRank(s, def.id);
  const need = brewsForNextRank(rank.rank);
  const flawless = flawlessBarStack(s, GRAND_FLAWLESS_BARS);
  const mark = a.batchOf ?? a.id;

  return (
    <>
      <Stage skill="alchemy" go={go} work={work} />
      <div className="bench brewery">
        <LineUp s={s} say={say} />
        <SkillMinigame skill="alchemy" />
        <PictureTabs label="Alchemy" value={room} onChange={enter} tabs={[
          { id: 'flasks', label: 'Flasks', art: <img className="brew-pixel" src={bottleArt('red')} width={42} height={42} alt="" />, note: 'To drink in a fight' },
          { id: 'infusions', label: 'Infusions', art: <img className="brew-pixel" src={bottleArt('purple')} width={42} height={42} alt="" />, note: 'To better a flask', tut: 'brew-infusions' },
          { id: 'reagents', label: 'Orbs and supplies', art: <MatIcon id="oil_amber" size={36} />, note: 'For crafting' },
          { id: 'belt', label: 'Your flasks', art: <Icon name="belt" size={32} color="#e9c98f" />, note: s.alchemy.vials.length ? `${s.alchemy.vials.length} to pour` : 'Pour vials in', alert: s.alchemy.vials.length > 0, tut: 'brew-belt' },
        ]} />
        {room === 'belt' ? <Belt s={s} say={say} brew={() => enter('infusions')} /> : (
          <div className="bench-body">
            <div className="bench-shelves">
              {room === 'infusions' && <InfusionShelf s={s} picked={inf} onPick={(id) => { setInf(id); setSource(null); say(''); }} />}
              {room === 'flasks' && FLASK_SHELVES.map(([id, label]) => <RecipeShelf key={id} s={s} label={label} recipes={recipes.filter((x) => alchemyCategory(x) === id)} picked={mark} onPick={pick} />)}
              {room === 'reagents' && <>
                <RecipeShelf s={s} label="Orbs" counts recipes={recipes.filter((x) => alchemyCategory(x) === 'currency' && isCurrency(outOf(x)))} picked={mark} onPick={pick} />
                <RecipeShelf s={s} label="Before a fight, and keys" counts recipes={recipes.filter((x) => alchemyCategory(x) === 'currency' && !isCurrency(outOf(x)))} picked={mark} onPick={pick} />
                <RecipeShelf s={s} label="Reagents" counts recipes={recipes.filter((x) => alchemyCategory(x) === 'reagents')} picked={mark} onPick={pick} />
                <LateShelf s={s} skill="alchemy" picked={a.id} onPick={pick} />
              </>}
            </div>
            {room === 'infusions' ? (
              <aside className="bench-card" aria-label={def.name}>
                <header><span className="bench-card-art"><Bottle id={def.id} size={78} /></span><div><h2>{def.name}</h2><p className="num"><span><Icon name="clock" size={13} /> {fmtTime(actionIntervalMs(s, actionDef('brew_infusion'), deriveStats(s)))}</span><span>{def.grandOnly ? 'Grand flasks' : def.flaskKinds ? 'Life and Mana flasks' : 'Any flask'}</span></p></div></header>
                <p className="bench-note">{def.effect}</p>
                {learned ? <>
                  <div className="brew-herbs"><b>Brew it with</b><div>
                    {sources.map((k) => <button key={k} type="button" aria-pressed={k === herb} className={herbStockForSource(s, k) < INFUSION_BREW_HERBS ? 'short' : ''} onClick={() => setSource(k)}><MatIcon id={parseStrain(k).species} size={34} /><b className="num">{fmt(herbStockForSource(s, k))}<i>/{INFUSION_BREW_HERBS}</i></b><span>{strainLabel(k)}</span>{strainPotency(k) > 0 && <em>+{pct(strainPotency(k))}</em>}</button>)}
                  </div></div>
                  <div className="brew-rank" title="Every rank makes new vials 10% stronger"><b>Rank {rank.rank}<small>/{MAX_INFUSION_RANK}</small></b><span><i style={{ width: `${need ? (rank.brews / need) * 100 : 100}%` }} /></span><b className="good num">{pct(infusionStrength(rank.rank, herb ?? def.herb))}</b></div>
                  <button type="button" className="btn primary bench-start" disabled={!!infWork.blocker} onClick={infWork.start}>{infWork.blocker ?? 'Brew'}</button>
                  {herb && <button type="button" className="btn" onClick={() => say(game.act((st) => queueInfusion(st, def.id, herb)) ?? 'Lined up next')}>Line it up for later</button>}
                </> : <p className="shelf-state"><Icon name="lock" size={12} /> {infWork.blocker}</p>}
                {note && <p className="bench-note" role="status">{note}</p>}
              </aside>
            ) : (
              <BenchCard s={s} a={a} work={work} title={a.name}>
                {a.grandFlask && <ul className="cost-chips"><li className={flawless ? '' : 'short'}><MatIcon id={flawless ?? 'copper_bar_flawless'} size={34} /><b className="num">{fmt(flawless ? s.storage.bank[flawless] ?? 0 : 0)}<i>/{GRAND_FLAWLESS_BARS}</i></b><span>Flawless bars</span></li></ul>}
                {alchemyPreview(s, a).filter((l) => !l.startsWith('Mastery')).map((l) => <p key={l} className="bench-note">{l}</p>)}
                {!alchemyPreview(s, a).length && materialDefText(a)}
                {hint && <p className="bad small">{hint}</p>}
                <BatchPick s={s} a={a} onPick={pick} />
                {note && <p className="bench-note" role="status">{note}</p>}
              </BenchCard>
            )}
          </div>
        )}
        {room === 'belt' && note && <p className="bench-note" role="status">{note}</p>}
      </div>
    </>
  );
}

function materialDefText(a: SkillAction) {
  const out = Object.keys(a.outputs ?? a.protectedOutputs ?? {})[0];
  const text = out && materialDef(out).desc;
  return text ? <p className="bench-note">{text}</p> : null;
}
