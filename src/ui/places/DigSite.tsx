import { useState, type CSSProperties } from 'react';
import { baseDef } from '../../data/bases';
import { formChapter, scriptDef } from '../../data/deciphering';
import { ANCIENT_DATA, chamberActionId, CULTURES, cultureDef, EXPEDITION_GATE, MAX_STANDING, SEALED_RELIC, siteOf, siteOfAction, SITES, TRAIL, type CultureDef, type SiteDef, type WareDef } from '../../data/expedition';
import { relicFragment } from '../../data/archaeology';
import { materialDef } from '../../data/materials';
import { RELIC_FORMS, RELIC_ILVL, relicForm } from '../../data/relics';
import { actionDef, actionsFor } from '../../data/skills';
import { codexDigSpeed, relicFormUnlocked } from '../../engine/deciphering';
import {
  artifactsPerDig, buyWare, exchangeFragments, expeditionOpen, hasPassport, passportReason, setOrder, shelvesFor, siteStratum, standing, stratumProgress, unsealRelic, wareLeft, warePrice, wareReason,
} from '../../engine/expedition';
import { actionIntervalMs, skillLevel } from '../../engine/skills';
import { deriveStats } from '../../engine/stats';
import type { GameState } from '../../engine/types';
import { game, useGame } from '../../game';
import { Art, fmt, fmtTime, MatIcon } from '../components/common';
import { GlobalBuffLadder } from '../components/GlobalBuffLadder';
import { Icon } from '../components/Icon';
import { LateFinds } from '../components/LateFinds';
import { baseStatLines, RelicWorkbench, restorationLockReason, slotLabel } from '../components/RelicWorkbench';
import { CodexView, DeskView } from '../components/ScholarsDesk';
import { SkillMinigame } from '../components/SkillMinigame';
import type { Page } from '../Layout';
import { placeArt, type Place } from './art';
import { BenchAside, BenchCard, PictureTabs, RecipeShelf } from './Bench';
import { Stage, workFor, type StageWork } from './Stage';
import './dig-site.css';

type Room = 'trail' | 'desk' | 'codex' | 'relics' | 'merchants';
const sceneOf = (id: string): Place => (id === 'dig_cairn' ? 'archaeology' : id as Place);
const STALL: Record<string, Place> = { giant: 'archaeology', surveyor: 'dig_cutting', rime: 'dig_heart' };

/** The trail as postcards pinned along a route, and the notebook page for the site you're looking at. */
function Trail({ s, site, onPick, chamber, setChamber, dig }: { s: GameState; site: SiteDef; onPick: (id: string) => void; chamber: boolean; setChamber: (on: boolean) => void; dig: StageWork }) {
  const level = skillLevel(s, 'archaeology');
  const running = s.action?.kind === 'skill' ? siteOfAction(s.action.actionId)?.id : undefined;
  const finds = siteStratum(s, site);
  const { progress, digsLeft } = stratumProgress(s, site);
  const interval = actionIntervalMs(s, actionDef(site.id), deriveStats(s));
  const culture = cultureDef(site.culture);
  const speed = codexDigSpeed(s);
  return (
    <>
      <div className="postcards" role="group" aria-label="Dig sites">
        {TRAIL.map((id) => {
          const x = siteOf(id)!;
          const pass = hasPassport(s, id);
          const open = pass && level >= x.level;
          const n = siteStratum(s, x);
          return (
            <button key={id} type="button" className={`${open ? '' : 'shut'} ${running === id ? 'digging' : ''}`} aria-pressed={site.id === id} title={open ? x.desc : pass ? `Opens at Archaeology level ${x.level}` : passportReason(id)} onClick={() => onPick(id)}>
              <span style={{ backgroundImage: `url(${placeArt(sceneOf(id))})` }}>{!open && <em><Icon name="lock" size={13} /> {pass ? `Level ${x.level}` : 'Passport'}</em>}{running === id && <em className="go">Digging</em>}</span>
              <b>{x.name}</b>
              <i aria-label={`${n} of 3 finds`}>{[0, 1, 2].map((f) => <u key={f} className={f < n ? 'on' : ''} />)}</i>
            </button>
          );
        })}
      </div>
      <div className="dig-row"><SkillMinigame skill="archaeology" />
      <section className="notebook" aria-label={site.name}>
        <header>
          <h2>{site.name}</h2>
          <p>{site.desc}</p>
          <ul>
            {(site.relic ? CULTURES : [culture]).map((c) => <li key={c.id} title={c.artifactName}><MatIcon id={c.artifact} size={30} /></li>)}
            <li><b className="num">{fmt((3_600_000 / interval) * artifactsPerDig(s, site))}</b> Artifacts an hour</li>
            {site.relic && <li><MatIcon id={SEALED_RELIC} size={30} /> Sealed Relics</li>}
            {speed > 0 && <li><b className="num">+{speed}%</b> speed from glyphs</li>}
          </ul>
          {s.archaeology.chambers.includes(site.id) && <div className="dig-where" role="group" aria-label="Where to dig"><button type="button" aria-pressed={!chamber} onClick={() => setChamber(false)}>The site</button><button type="button" aria-pressed={chamber} onClick={() => setChamber(true)}>Hidden chamber</button></div>}
          {dig.blocker && <p className="dig-shut"><Icon name="lock" size={14} /> {dig.blocker}</p>}
        </header>
        <ol>
          {site.finds.map((f, i) => (
            <li key={f} className={i < finds ? 'found' : i === finds ? 'next' : ''}>
              <span>{i < finds ? <Icon name="trophy" size={26} /> : '?'}</span>
              <b>{i < finds ? f : i === finds ? `Next find in ${fmtTime(digsLeft * interval)}` : 'Buried deeper'}</b>
              {i === finds && <u><s style={{ width: `${progress * 100}%` }} /></u>}
            </li>
          ))}
          <p title={site.relic ? 'The Reliquary belongs to everyone, so finds here pay no standing' : undefined}>{site.relic ? 'Each find: +25% Artifacts here' : `Each find: +1 standing with ${culture.merchant}, +25% Artifacts here`}</p>
        </ol>
      </section></div>
    </>
  );
}

function Ware({ s, culture, w }: { s: GameState; culture: CultureDef; w: WareDef }) {
  const no = wareReason(s, w.id);
  const ordered = s.expedition.orders[w.culture] === w.id;
  const left = wareLeft(s, w);
  const name = materialDef(w.item).name;
  return (
    <div className={`stall-ware ${no ? 'cant' : ''}`}>
      <button type="button" className="stall-buy" disabled={!!no} title={no ?? `Buy ${name}`} onClick={() => game.act((st, ctx) => buyWare(st, ctx, w.id))}>
        <MatIcon id={w.item} size={48} />
        {w.qty > 1 && <i className="num">×{w.qty}</i>}
        <b>{name}</b>
        <span className="num"><MatIcon id={culture.artifact} size={18} /> {fmt(warePrice(s, w))}</span>
        <u title={`${left} of ${w.shelf} left. The emptier the shelf, the dearer it gets, and it fills back up over time.`}><s style={{ width: `${(left / w.shelf) * 100}%` }} /></u>
        <small className="num">{left} left</small>
      </button>
      <button type="button" className="stall-order" aria-pressed={ordered} title="Buys this by itself whenever it can, even while you're away. One per merchant." onClick={() => game.act((st) => setOrder(st, w.id))}>{ordered ? 'Buying for you' : 'Keep buying'}</button>
    </div>
  );
}

/** Three merchants with their own stall, each taking one people's Artifacts. */
function Merchants({ s }: { s: GameState }) {
  return (
    <div className="dig-stalls">
      {CULTURES.map((c) => {
        const have = standing(s, c.id);
        const { open, next } = shelvesFor(s, c.id);
        const frag = relicFragment(c.id);
        const frags = s.storage.bank[frag] ?? 0;
        return (
          <section key={c.id} className="dig-stall" style={{ '--site': c.color } as CSSProperties}>
            <header style={{ backgroundImage: `url(${placeArt(STALL[c.id])})` }}>
              <div><h2>{c.merchant}</h2><p title={`Finds at ${SITES.filter((x) => x.culture === c.id && !x.relic).map((x) => x.name).join(' and ')} raise it`}>Standing <span>{Array.from({ length: MAX_STANDING }, (_, i) => <i key={i} className={i < have ? 'on' : ''} />)}</span></p></div>
              <b className="num" title={c.artifactName}><MatIcon id={c.artifact} size={36} /> {fmt(s.storage.bank[c.artifact] ?? 0)}</b>
            </header>
            <div className="stall-shelf">
              {open.map((w) => <Ware key={w.id} s={s} culture={c} w={w} />)}
              {next && <div className="stall-next"><MatIcon id={next.item} size={48} /><b>{materialDef(next.item).name}</b><span><Icon name="lock" size={11} /> Standing {next.standing}</span></div>}
            </div>
            <button type="button" className="stall-swap" disabled={frags < 5} title={`One fragment every 60 digs. Next in ${60 - ((s.professionProgress.counters[`archaeology.fragments.${c.id}`] ?? 0) % 60)}.`} onClick={() => game.act((st, ctx) => exchangeFragments(st, ctx, c.id))}>
              <MatIcon id={frag} size={26} /><b className="num">{fmt(frags)}/5</b> Relic Fragments <span>⟶</span> <MatIcon id={c.artifact} size={26} /><b className="num">25</b>
            </button>
          </section>
        );
      })}
    </div>
  );
}

/** Archaeology: a trail of dig sites, a desk for what they say, and what you make or buy with the finds. */
export function DigSite({ go }: { go?: (page: Page) => void }) {
  const s = useGame();
  const level = skillLevel(s, 'archaeology');
  const going = s.action?.kind === 'skill' ? actionDef(s.action.actionId) : null;
  const goingSite = going ? siteOfAction(going.id)?.id : undefined;
  const furthest = [...TRAIL].reverse().find((id) => hasPassport(s, id) && level >= siteOf(id)!.level) ?? TRAIL[0];
  const [siteId, setSite] = useState(goingSite ?? furthest);
  const [chamber, setChamber] = useState(() => !!goingSite && going!.id === chamberActionId(goingSite));
  const bench = actionsFor('archaeology').filter((a) => a.id.startsWith('sift_') || a.id.startsWith('restore_')).sort((a, b) => a.level - b.level);
  const atBench = going?.skill === 'archaeology' && !goingSite;
  const [room, setRoom] = useState<Room>(atBench ? 'relics' : 'trail');
  const [picked, pick] = useState(() => (atBench ? going!.id : bench[0].id));

  if (!expeditionOpen(s)) return <Stage skill="archaeology" go={go}><div className="stage-shut"><Icon name="lock" size={22} /><b>The dig sites open in {EXPEDITION_GATE.label}</b></div></Stage>;

  const site = siteOf(siteId)!;
  const digId = chamber && s.archaeology.chambers.includes(siteId) ? chamberActionId(siteId) : siteId;
  const dig: StageWork = { ...workFor(s, actionDef(digId)), name: digId === siteId ? site.name : `${site.name}: hidden chamber` };
  const form = RELIC_FORMS.find((f) => f.id === picked);
  const a = form ? null : actionDef(picked);
  const benchWork: StageWork | undefined = a ? { ...workFor(s, a), blocker: restorationLockReason(s, a) ?? workFor(s, a).blocker } : undefined;
  const sealed = s.storage.bank[SEALED_RELIC] ?? 0;
  const job = s.expedition.forge ? relicForm(s.expedition.forge.formId) : undefined;
  const from = form && formChapter(form.id);
  const formOpen = !!form && relicFormUnlocked(s, form.id);
  const toRead = s.archaeology.inscriptions.length;

  return (
    <>
      <Stage skill="archaeology" go={go} place={sceneOf(siteId)} work={room === 'relics' && benchWork ? benchWork : dig} />
      <div className="bench digsite">
        <PictureTabs label="Archaeology" value={room} onChange={setRoom} tabs={[
          { id: 'trail', label: 'Dig sites', art: <MatIcon id="giant_tally" size={36} />, note: `${TRAIL.filter((id) => hasPassport(s, id)).length} of ${TRAIL.length} open` },
          { id: 'desk', label: 'Inscriptions', art: <MatIcon id="rosetta_stone" size={36} />, note: toRead ? `${toRead} to read` : 'Match the glyphs', alert: toRead > 0, tut: 'skill-tab-desk' },
          { id: 'codex', label: 'Lost stories', art: <Icon name="book" size={30} color="#e9c98f" />, note: 'What they say' },
          { id: 'relics', label: 'Relics', art: <MatIcon id={SEALED_RELIC} size={36} />, note: job ? 'One open' : sealed ? `${sealed} sealed` : 'Mend and restore', alert: !!job, tut: 'skill-tab-relics' },
          { id: 'merchants', label: 'Merchants', art: <Icon name="coin" size={30} color="#ffd36b" />, note: 'Trade Artifacts', tut: 'skill-tab-merchants' },
        ]} />
        {room !== 'trail' && <SkillMinigame skill="archaeology" />}
        {room === 'trail' && <Trail s={s} site={site} onPick={(id) => { setSite(id); setChamber(false); }} chamber={chamber} setChamber={setChamber} dig={dig} />}
        {room === 'desk' && <DeskView />}
        {room === 'codex' && <CodexView />}
        {room === 'merchants' && <Merchants s={s} />}
        {room === 'relics' && (job ? <RelicWorkbench key={job.id} s={s} form={job} /> : (
          <div className="bench-body">
            <div className="bench-shelves">
              <RecipeShelf s={s} label="Sift for Artifacts" recipes={bench.filter((x) => x.id.startsWith('sift_'))} picked={picked} onPick={(x) => pick(x.id)} name={(x) => x.name.replace('Sift ', '')} />
              <RecipeShelf s={s} label="Mend what you found" recipes={bench.filter((x) => x.id.startsWith('restore_'))} picked={picked} onPick={(x) => pick(x.id)} name={(x) => x.name.replace(/^Restore (the )?/, '')} />
              <section className="shelf">
                <h3><MatIcon id={SEALED_RELIC} size={24} /> Break open a Sealed Relic <small className="shelf-hint">{sealed} held</small>{!RELIC_FORMS.some((f) => relicFormUnlocked(s, f.id)) && <button type="button" className="btn sm primary" onClick={() => setRoom('desk')}>Read inscriptions to open these</button>}</h3>
                <div className="shelf-row">
                  {RELIC_FORMS.map((f) => {
                    const open = relicFormUnlocked(s, f.id);
                    const ch = formChapter(f.id);
                    return (
                      <button key={f.id} type="button" aria-pressed={picked === f.id} className={`shelf-item ${!open ? 'locked' : sealed ? 'ready' : 'short'} ${ch && s.archaeology.secret[ch.script] ? 'glow' : ''}`} title={f.lore} onClick={() => pick(f.id)}>
                        <span className="shelf-art"><Art src={`items/${f.baseId}`} alt="" size={58} fallback={<Icon name={baseDef(f.baseId).slot} size={40} />} /></span>
                        <b>{f.name}</b>
                        <span className="shelf-state">{open ? slotLabel(baseDef(f.baseId)) : <><Icon name="lock" size={11} /> {ch ? `${scriptDef(ch.script).name} ${ch.n}` : 'Story'}</>}</span>
                      </button>
                    );
                  })}
                </div>
              </section>
            </div>
            {form ? (
              <BenchAside title={form.name} art={<Art src={`items/${form.baseId}`} alt="" size={72} fallback={<Icon name={baseDef(form.baseId).slot} size={50} />} />} line={<><span>{baseDef(form.baseId).name}</span><span>Item level {RELIC_ILVL}</span></>}>
                <ul className="map-perks">{baseStatLines(baseDef(form.baseId)).map((l) => <li key={l}>{l}</li>)}</ul>
                <p className="bench-note">{form.lore}</p>
                <ul className="cost-chips"><li className={sealed ? '' : 'short'}><MatIcon id={SEALED_RELIC} size={34} /><b className="num">{fmt(sealed)}<i>/1</i></b><span>Sealed Relic</span></li><li title="You choose each modifier next, and pay for it in Ancient Data"><MatIcon id={ANCIENT_DATA} size={34} /><b className="num">{fmt(s.storage.bank[ANCIENT_DATA] ?? 0)}</b><span>Ancient Data for modifiers</span></li></ul>
                <button type="button" className="btn primary bench-start" disabled={!formOpen || !sealed} onClick={() => game.act((st, ctx) => unsealRelic(st, ctx, form.id))}>
                  {!formOpen ? (from ? `Read ${scriptDef(from.script).name} chapter ${from.n}` : 'Read more of the story') : sealed ? 'Break the seal' : `Sealed Relics lie in ${siteOf('dig_reliquary')!.name}`}
                </button>
              </BenchAside>
            ) : a && <BenchCard s={s} a={a} work={benchWork} title={a.name}>{a.baseId && <p className="bench-note">{baseDef(a.baseId).name}, item level {Math.min(45, level)}</p>}</BenchCard>}
          </div>
        ))}
        <LateFinds s={s} skill="archaeology" />
        <GlobalBuffLadder s={s} skill="archaeology" />
      </div>
    </>
  );
}
