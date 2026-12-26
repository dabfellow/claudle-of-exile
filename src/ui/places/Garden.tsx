import { useState, type CSSProperties } from 'react';
import { collectibleFor } from '../../data/collectibles';
import {
  ALL_MUTATIONS, ALL_SPECIES, HERBARIUM_PERKS, hybridForParents, PLOT_UNLOCK_LEVELS, RARITY_LABEL, seedId, speciesDef, STABILISATION_PERKS, STRAIN_RARITY_ORDER,
  type StrainRarity,
} from '../../data/foraging';
import { materialDef } from '../../data/materials';
import { actionDef, actionsFor } from '../../data/skills';
import {
  discoveredHybridHints, greenhousePlotCount, harvestPlot, herbariumCount, inheritanceBonusPct, parseStrain, plantPlot, plotDurationMs, stableStrainCount, strainLabel, strainRarity,
} from '../../engine/foraging';
import { quickStart } from '../../engine/quickStart';
import { skillLevel } from '../../engine/skills';
import type { GameState } from '../../engine/types';
import { game, useGame } from '../../game';
import { fmt, fmtTime, MatIcon, Tooltip } from '../components/common';
import { Icon } from '../components/Icon';
import { BedPlantVisual, MutationTags, SpeciesIcon } from '../components/plants';
import { SkillMinigame } from '../components/SkillMinigame';
import type { Page } from '../Layout';
import { placeArt } from './art';
import { BenchCard, PictureTabs, RecipeShelf } from './Bench';
import { Stage, StageTitle, workFor } from './Stage';
import './garden.css';

type Room = 'wild' | 'glass' | 'book';
const chance = (n: number) => `${+(n * 100).toFixed(1)}%`;
const byRarity = (a: string, b: string) => STRAIN_RARITY_ORDER.indexOf(strainRarity(b)) - STRAIN_RARITY_ORDER.indexOf(strainRarity(a)) || strainLabel(a).localeCompare(strainLabel(b));

// ---------- out in the wild ----------

function Wild({ s, go, picked, onPick, bar }: { s: GameState; go?: (p: Page) => void; picked: string; onPick: (id: string) => void; bar: React.ReactNode }) {
  const patches = actionsFor('harvesting');
  const a = patches.find((x) => x.id === picked) ?? patches[0];
  const species = a.foraging?.plant ?? a.id.replace(/^forage_/, '');
  const name = speciesDef(species)?.name ?? a.name;
  const tries = s.professionProgress.counters[`foraging.seed.${species}`] ?? 0;
  const found = !!s.professionProgress.discoveries[seedId(species)];
  const find = collectibleFor('harvesting', species);
  const work = { ...workFor(s, a), name };
  return (
    <>
      <Stage skill="harvesting" go={go} work={work} />
      <div className="bench garden">
        {bar}
        <div className="bench-body">
          <SkillMinigame skill="harvesting" />
          <div className="bench-shelves">
            <RecipeShelf s={s} label="What grows wild" recipes={patches} picked={a.id} onPick={(x) => onPick(x.id)} name={(x) => speciesDef(x.foraging?.plant ?? '')?.name ?? x.name} counts />
          </div>
          <BenchCard s={s} a={a} title={name} work={work}>
            <ul className="odds" aria-label="What you can find">
              <li><SpeciesIcon speciesId={species} size={30} /><b>Every time</b><span>{name}</span></li>
              <li><Icon name="harvesting" size={26} color="#b8d89c" /><b className="num">1%</b><span>Plain seed</span></li>
              <li><Icon name="harvesting" size={26} color="#8f9dff" /><b className="num">2%</b><span>Seed with traits</span></li>
              {(a.bonus ?? []).map((b) => <li key={b.id}><MatIcon id={b.id} size={30} /><b className="num">{chance(b.chance)}</b><span>{materialDef(b.id).name}</span></li>)}
            </ul>
            {!found && <div className="first-seed" title="Your first seed from each plant is certain by the hundredth harvest"><span>First seed</span><i><i style={{ width: `${Math.min(100, tries)}%` }} /></i><b className="num">{Math.min(100, tries)}/100</b></div>}
            {find && s.collectibles.includes(find.id) && <p className="bench-note">Found here: {find.name}</p>}
          </BenchCard>
        </div>
      </div>
    </>
  );
}

// ---------- the greenhouse ----------

function Bed({ s, i, open, onOpen, say }: { s: GameState; i: number; open: boolean; onOpen: () => void; say: (msg: string) => void }) {
  const plot = s.foraging.plots[i];
  if (!plot) {
    return (
      <button type="button" className="gh-bed bed is-empty" aria-pressed={open} onClick={onOpen}>
        <BedPlantVisual mode="empty" pct={0} ready={false} />
        <span className="bed-pot"><b>{open ? 'Pick a seed' : 'Sow'}</b><small>Bed {i + 1}</small></span>
      </button>
    );
  }
  const left = Math.max(0, plot.readyAt - Date.now());
  const pct = Math.min(1, Math.max(0, 1 - left / Math.max(1, plot.readyAt - plot.plantedAt)));
  const ready = left <= 0;
  const a = parseStrain(plot.parents[0]);
  const b = plot.parents.length === 2 ? parseStrain(plot.parents[1]) : null;
  const hybrid = b && skillLevel(s, 'harvesting') >= 80 ? hybridForParents(a.species, b.species) : undefined;
  const label = b ? hybrid?.name ?? `${strainLabel(plot.parents[0])} × ${strainLabel(plot.parents[1]!)}` : strainLabel(plot.parents[0]);
  const harvest = () => {
    const res = game.act((st, ctx) => harvestPlot(st, ctx, i, Date.now()));
    if (typeof res === 'string') say(res);
    else if (res) say(res.mode === 'grow'
      ? `Harvested ${res.herbs?.qty ?? 0} ${strainLabel(res.herbs?.strain ?? '')}${res.replanted ? '. It planted itself again.' : ''}`
      : `New seeds: ${res.seeds.map(strainLabel).join(', ')}${res.stabilised ? `. ${strainLabel(res.stabilised)} is now stable, so it's free to plant.` : ''}`);
  };
  return (
    <button type="button" className={`gh-bed bed ${ready ? 'ready' : ''}`} disabled={!ready} onClick={harvest} title={ready ? 'Harvest' : `${fmtTime(left)} left`} style={{ '--bed-color': speciesDef(a.species)?.color ?? '#8ee88a' } as CSSProperties}>
      <BedPlantVisual mode={b ? 'cross' : 'grow'} species1={a.species} species2={b?.species} pct={pct} ready={ready} rarity={strainRarity(plot.parents[0])} isHybrid={!!hybrid} />
      <span className="bed-pot"><b>{ready ? 'Harvest' : fmtTime(left)}</b><small>{label}</small>{!ready && <i style={{ width: `${pct * 100}%` }} />}</span>
    </button>
  );
}

/** Two pots and what comes out of them. */
function Potting({ s, bed, seeds, first, onClose, say }: { s: GameState; bed: number; seeds: string[]; first?: string; onClose: () => void; say: (msg: string) => void }) {
  const [cross, setCross] = useState(false);
  const [pots, setPots] = useState<[string, string]>([first ?? seeds[0] ?? '', '']);
  const [slot, setSlot] = useState<0 | 1>(0);
  const [only, setOnly] = useState<StrainRarity | 'stable' | null>(null);
  const [p1, p2] = pots.map((k) => (seeds.includes(k) ? k : ''));
  const stable = (k: string) => !!s.foraging.strains[k]?.stable;
  const enough = (k: string) => stable(k) || (s.foraging.seeds[k] ?? 0) >= 2;
  const A = parseStrain(p1);
  const B = parseStrain(p2);
  const twin = cross && !!p1 && p1 === p2;
  const canSow = cross ? !!p1 && !!p2 && (!twin || enough(p1)) : !!p1;
  const hybrid = cross && p1 && p2 && skillLevel(s, 'harvesting') >= 80 ? hybridForParents(A.species, B.species) : undefined;
  const kin = stableStrainCount(s);
  const pick = (k: string) => {
    const next: [string, string] = [p1, p2];
    next[cross ? slot : 0] = k;
    setPots(next);
    if (cross && !next[1 - slot]) setSlot(slot === 0 ? 1 : 0);
  };
  const sow = () => {
    const err = game.act((st) => plantPlot(st, bed, cross ? [p1, p2] : [p1], Date.now()));
    if (err) { say(err); return; }
    say(cross ? `Crossed in bed ${bed + 1}.` : `${strainLabel(p1)} is growing in bed ${bed + 1}.`);
    onClose();
  };
  const shown = seeds.filter((k) => !only || (only === 'stable' ? stable(k) : strainRarity(k) === only));
  const pot = (i: 0 | 1, k: string, species: string) => (
    <button type="button" className={`pot ${cross && slot === i ? 'aimed' : ''}`} onClick={() => setSlot(i)} aria-label={k ? strainLabel(k) : 'Empty pot'}>
      <span>{k ? <SpeciesIcon speciesId={species} size={54} /> : <Icon name="plus" size={28} />}</span>
      <b>{k ? strainLabel(k) : 'Pick a seed'}</b>
    </button>
  );
  return (
    <section className="potting" aria-label={`Bed ${bed + 1}`}>
      <div className="potting-mode" role="group" aria-label="What to do">
        <button type="button" aria-pressed={!cross} onClick={() => { setCross(false); setSlot(0); }}>Grow herbs</button>
        <button type="button" aria-pressed={cross} onClick={() => { setCross(true); setSlot(p1 && !p2 ? 1 : 0); }}>Breed two</button>
      </div>
      <button type="button" className="btn sm ghost potting-close" onClick={onClose}>Close</button>
      <div className="potting-row">
        {pot(0, p1, A.species)}
        {cross && <><i>×</i>{pot(1, p2, B.species)}</>}
        <i>→</i>
        <ul className="odds">
          {!cross && p1 && <>
            <li><SpeciesIcon speciesId={A.species} size={30} /><b className="num">{10 + (A.mutations.includes('bountiful') ? 1 : 0) + (A.mutations.includes('overflowing') ? 3 : 0)}</b><span>herbs</span></li>
            <li><Icon name="harvesting" size={26} color="#b8d89c" /><b className="num">{1 + (A.mutations.includes('twin_headed') ? 1 : 0)}</b><span>seed back</span></li>
            {A.mutations.includes('everbloom') && <li><Icon name="harvesting" size={26} /><b>Free</b><span>plants itself again</span></li>}
          </>}
          {cross && p1 && p2 && <>
            <li><SpeciesIcon speciesId={hybrid?.id ?? A.species} size={30} /><b>{hybrid ? hybrid.name : A.species === B.species ? speciesDef(A.species)?.name : 'Either plant'}</b><span className="num">{3 + (kin >= 6 ? 1 : 0)} seeds</span></li>
            <li><Icon name="trophy" size={24} /><b className="num">{twin && stable(p1) ? '100%' : `${Math.min(95, 50 + inheritanceBonusPct(s, [p1, p2]))}%`}</b><span>to keep each trait</span></li>
            <li><Icon name="bolt" size={24} /><b className="num">{10 + (kin >= 1 ? 5 : 0)}%</b><span>for a new trait</span></li>
          </>}
          {(cross ? p1 && p2 : p1) && <li><Icon name="clock" size={24} /><b className="num">{fmtTime(plotDurationMs(s, cross ? [p1, p2] : [p1]))}</b><span>to grow</span></li>}
        </ul>
        <button type="button" className="btn primary" disabled={!canSow} onClick={sow}>{twin && !enough(p1) ? 'Needs 2 seeds' : cross ? 'Cross them' : 'Sow'}</button>
      </div>
      <div className="seed-filter" role="group" aria-label="Show">
        <button type="button" aria-pressed={!only} onClick={() => setOnly(null)}>All</button>
        {STRAIN_RARITY_ORDER.filter((r) => seeds.some((k) => strainRarity(k) === r)).map((r) => <button key={r} type="button" className={`rar-${r}`} aria-pressed={only === r} onClick={() => setOnly(only === r ? null : r)}>{RARITY_LABEL[r]}</button>)}
        {seeds.some(stable) && <button type="button" aria-pressed={only === 'stable'} onClick={() => setOnly(only === 'stable' ? null : 'stable')}>★ Stable</button>}
      </div>
      <SeedTray s={s} seeds={shown} chosen={cross ? [p1, p2] : [p1]} onPick={pick} />
    </section>
  );
}

function SeedTray({ s, seeds, chosen = [], onPick }: { s: GameState; seeds: string[]; chosen?: string[]; onPick: (k: string) => void }) {
  return (
    <div className="seed-tray">
      {seeds.map((k) => {
        const { species, mutations } = parseStrain(k);
        const stable = s.foraging.strains[k]?.stable;
        const herbs = s.foraging.strainHerbs[k] ?? 0;
        return (
          <button key={k} type="button" className={`seed rar-${strainRarity(k)}`} aria-pressed={chosen.includes(k)} onClick={() => onPick(k)}>
            <span className="seed-packet"><SpeciesIcon speciesId={species} size={44} /></span>
            <b>{strainLabel(k)}</b>
            {mutations.length > 0 && <MutationTags mutations={mutations} />}
            <i className="num" title={stable ? 'Stable: plant it as often as you like' : 'Seeds you have'}>{stable ? '★' : fmt(s.foraging.seeds[k] ?? 0)}</i>
            {herbs > 0 && <small className="num">{fmt(herbs)} herbs grown</small>}
          </button>
        );
      })}
    </div>
  );
}

function Glass({ s, say, toWild, bar }: { s: GameState; say: (msg: string) => void; toWild: () => void; bar: React.ReactNode }) {
  const plots = greenhousePlotCount(s);
  const level = skillLevel(s, 'harvesting');
  const [bed, setBed] = useState<number | null>(null);
  const [first, setFirst] = useState<string>();
  const seeds = Object.keys(s.foraging.strains).filter((k) => (s.foraging.seeds[k] ?? 0) > 0 || s.foraging.strains[k]?.stable).sort(byRarity);
  const beds = Array.from({ length: plots }, (_, i) => i);
  const empty = beds.find((i) => !s.foraging.plots[i]);
  const ready = beds.filter((i) => s.foraging.plots[i] && s.foraging.plots[i]!.readyAt <= Date.now());
  const open = bed !== null && bed < plots && !s.foraging.plots[bed] ? bed : null;
  const pressed = herbariumCount(s);
  const nextLevel = PLOT_UNLOCK_LEVELS.find((l) => l > level);
  const more = [nextLevel && `at level ${nextLevel}`, pressed < 100 && `with ${pressed < 10 ? 10 : 100} pressed plants`].filter(Boolean).join(' or ');
  return (
    <>
      <section className="glasshouse" style={{ backgroundImage: `url(${placeArt('greenhouse')})`, '--skill': '#7cc47a' } as CSSProperties} aria-label="Greenhouse">
        <StageTitle skill="harvesting" title="Greenhouse" />
        {ready.length > 1 && <button type="button" className="btn primary harvest-all" onClick={() => { for (const i of ready) game.act((st, ctx) => harvestPlot(st, ctx, i, Date.now())); say(`Harvested ${ready.length} beds.`); }}>Harvest all {ready.length}</button>}
        {plots === 0
          ? <p className="glass-shut"><Icon name="lock" size={22} /> Opens at Foraging level 5</p>
          : <div className="gh-beds">{beds.map((i) => <Bed key={i} s={s} i={i} open={open === i} onOpen={() => { setFirst(undefined); if (seeds.length) setBed(i); else toWild(); }} say={say} />)}</div>}
        {plots > 0 && more && <small className="next-bed">Next bed {more}</small>}
      </section>
      <div className="bench garden">
        {bar}
        {plots > 0 && open !== null && <Potting key={open} s={s} bed={open} seeds={seeds} first={first} onClose={() => setBed(null)} say={say} />}
        {seeds.length === 0
          ? <div className="garden-none"><Icon name="harvesting" size={40} color="#9ccf86" /><b>No seeds yet</b><span>You find them while you forage.</span><button type="button" className="btn primary" onClick={toWild}>Go foraging</button></div>
          : open === null && <section><h3 className="garden-h">Your seeds</h3><SeedTray s={s} seeds={seeds} onPick={(k) => { if (empty === undefined) say(plots ? 'Every bed is full.' : 'The greenhouse opens at Foraging level 5.'); else { setFirst(k); setBed(empty); } }} /></section>}
      </div>
    </>
  );
}

// ---------- the herbarium ----------

function Perks({ title, have, list }: { title: string; have: number; list: { at: number; label: string }[] }) {
  const last = list[list.length - 1].at;
  return (
    <div className="perk-stem">
      <b>{title} <span className="num">{have}</span></b>
      <ol>
        {list.map((p) => <li key={p.at} className={have >= p.at ? 'on' : ''}><i className="num">{p.at}</i><span>{p.label}</span></li>)}
      </ol>
      <i className="perk-bar"><i style={{ width: `${Math.min(100, (have / last) * 100)}%` }} /></i>
    </div>
  );
}

function Book({ s, bar }: { s: GameState; bar: React.ReactNode }) {
  const all = Object.keys(s.foraging.strains);
  const pages = ALL_SPECIES.filter((sp) => !sp.hybrid || all.some((k) => parseStrain(k).species === sp.id));
  const [open, setOpen] = useState(() => pages.find((sp) => all.some((k) => parseStrain(k).species === sp.id))?.id ?? pages[0].id);
  const page = pages.find((p) => p.id === open) ?? pages[0];
  const list = all.filter((k) => parseStrain(k).species === page.id).sort(byRarity);
  const hints = discoveredHybridHints(s);
  const traits = ALL_MUTATIONS.filter((m) => !m.hybridOnly || m.hybridOnly === page.id);
  const grown = new Set(list.flatMap((k) => parseStrain(k).mutations));
  return (
    <div className="bench garden">
      <p className="atlas-title">Foraging</p>
      {bar}
      <section className="herb-book" aria-label="Herbarium">
        <nav aria-label="Plants">
          {pages.map((sp) => {
            const n = all.filter((k) => parseStrain(k).species === sp.id).length;
            return <button key={sp.id} type="button" aria-pressed={sp.id === page.id} className={n ? '' : 'none'} onClick={() => setOpen(sp.id)} title={sp.name}><SpeciesIcon speciesId={sp.id} size={34} /><b className="num">{n}</b></button>;
          })}
        </nav>
        <div className="herb-page left">
          <span className={`pressed-plant ${list.length ? '' : 'none'}`}><SpeciesIcon speciesId={page.id} size={150} /></span>
          <h1>{page.name}</h1>
          <p>{page.hybrid ? 'A hybrid, bred from level 80' : `Grows wild from level ${page.level}`}</p>
        </div>
        <div className="herb-page right">
          {list.length === 0 && <p className="book-empty">Nothing pressed yet. Find a {page.name} seed and it's kept here.</p>}
          <ul>
            {list.map((k) => {
              const { mutations } = parseStrain(k);
              const rec = s.foraging.strains[k];
              return (
                <li key={k} className={`rar-${strainRarity(k)}`}>
                  <b>{mutations.length ? strainLabel(k) : `Pressed: plain ${page.name}`}</b>
                  {(s.foraging.strainHerbs[k] ?? 0) > 0 && <small className="num">{fmt(s.foraging.strainHerbs[k])} herbs to brew with</small>}
                  {rec.stable ? <small>★ Stable</small> : rec.generation > 0 ? <small className="num" title="Cross it with itself to make it stable">{rec.generation}/{mutations.includes('deep_rooted') ? 3 : 5} to stable</small> : null}
                  {mutations.length > 0 && <MutationTags mutations={mutations} />}
                </li>
              );
            })}
          </ul>
          <h2>Traits to find <small className="num">{grown.size}/{traits.length}</small></h2>
          <div className="trait-slots">
            {traits.map((m) => <span key={m.id} className={`${m.tier} ${grown.has(m.id) ? 'on' : ''}`} title={`${m.name}: ${m.effect}`} tabIndex={0}><SpeciesIcon speciesId={page.id} size={34} /><b>{m.name}</b></span>)}
          </div>
        </div>
      </section>
      <div className="perk-stems">
        <Perks title="Plants pressed" have={herbariumCount(s)} list={HERBARIUM_PERKS.map((p) => ({ at: p.entries, label: p.label }))} />
        <Perks title="Made stable" have={stableStrainCount(s)} list={STABILISATION_PERKS.map((p) => ({ at: p.points, label: p.label }))} />
      </div>
      <section>
        <h3 className="garden-h">Hybrid notes <Tooltip content={<div className="tip">Every 25 plants pressed reveals two parents that make a hybrid. Breed them from Foraging level 80.</div>}><span className="garden-q" tabIndex={0}>?</span></Tooltip></h3>
        <div className="hybrid-notes">
          {hints.map((h) => <div key={h.hybridId} className={h.discovered ? 'on' : ''}><SpeciesIcon speciesId={h.parents[0]} size={34} /><i>×</i><SpeciesIcon speciesId={h.parents[1]} size={34} /><i>=</i><b>{h.hybridName}</b></div>)}
          {hints.length === 0 && <div><b className="num">{herbariumCount(s) % 25}/25</b> pressed to the first note</div>}
        </div>
      </section>
      <details className="trait-guide">
        <summary>What each trait does</summary>
        <ul>{ALL_MUTATIONS.map((m) => <li key={m.id}><span className={`foraging-mut-tag ${m.tier}`}>{m.name}</span>{m.effect}</li>)}</ul>
      </details>
    </div>
  );
}

/** Foraging: the wild outside, the greenhouse you plant in, and the book your finds are pressed into. */
export function Garden({ go, start = 'wild' }: { go?: (p: Page) => void; start?: Room }) {
  const s = useGame();
  const [room, setRoom] = useState<Room>(start);
  const [note, setNote] = useState('');
  const [patch, setPatch] = useState(() => (s.action?.kind === 'skill' && actionDef(s.action.actionId).skill === 'harvesting' ? s.action.actionId : quickStart(s, 'harvesting')?.action.id ?? 'forage_sunpetal'));
  const plots = greenhousePlotCount(s);
  const beds = s.foraging.plots.slice(0, plots);
  const ready = beds.filter((p) => p && p.readyAt <= Date.now()).length;
  const enter = (r: Room) => {
    setRoom(r);
    setNote('');
    // the greenhouse keeps its own address, so links and its tutorial still find it
    if (r === 'glass' && plots > 0) go?.('greenhouse');
    if (r === 'wild') go?.('harvesting');
  };
  const bar = (
    <>
      <PictureTabs label="Foraging" value={room} onChange={enter} tabs={[
        { id: 'wild', label: 'Wild', art: <Icon name="harvesting" size={30} color="#9ccf86" />, note: 'Herbs and seeds' },
        { id: 'glass', label: 'Greenhouse', art: <Icon name="home" size={30} color="#9fdcc0" />, note: plots ? ready ? `${ready} ready` : `${beds.filter(Boolean).length}/${plots} beds` : 'Level 5', alert: ready > 0, tut: 'garden-glass' },
        { id: 'book', label: 'Herbarium', art: <Icon name="book" size={30} color="#e3c27d" />, note: `${herbariumCount(s)} pressed`, tut: 'garden-book' },
      ]} />
      {note && <p role="status" className="bench-note">{note}</p>}
    </>
  );
  if (room === 'glass') return <Glass s={s} say={setNote} toWild={() => enter('wild')} bar={bar} />;
  if (room === 'book') return <Book s={s} bar={bar} />;
  return <Wild s={s} go={go} picked={patch} onPick={setPatch} bar={bar} />;
}
