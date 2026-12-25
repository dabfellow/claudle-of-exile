import { useEffect, useState } from 'react';
import { CUT_FACET_IDS, CUT_FACETS, facetGem, NAMED_CUT_IDS, NAMED_CUTS, type CutFacet, type NamedCut } from '../../data/gemFacets';
import { gemcuttingCategory, type GemFamily } from '../../data/gemcutting';
import { isLateCraft } from '../../data/lateCrafts';
import { actionDef, actionsFor, type SkillAction } from '../../data/skills';
import { recipeMaterialCount } from '../../engine/bank';
import { activeCutPlan, cutSlots, quickFacetsFor, roughForCut, setQuickFacets, type CutSetup } from '../../engine/gemFacets';
import { getUnequippedGems } from '../../engine/gemcutting';
import { quickStart } from '../../engine/quickStart';
import { ROUGH_TYPES, STAR_ROUGH, type RoughGem } from '../../engine/roughGems';
import { actionBlocker, skillLevel, startSkillAction } from '../../engine/skills';
import { game, useGame } from '../../game';
import credits from '../../../public/assets/gemcutting/CREDITS.md?url&no-inline';
import { fmt, GameIcon, MatIcon } from '../components/common';
import { Icon } from '../components/Icon';
import { Catalogue, GemTray, possibleFamilies, RecipeArt, Recycling, StationIcon } from '../components/LapidaryBench';
import { SkillMinigame } from '../components/SkillMinigame';
import type { Page } from '../Layout';
import { BatchPick, BenchCard, LateShelf, PictureTabs, RecipeShelf } from './Bench';
import { Stage, type StageWork } from './Stage';
import './gem-bench.css';

type Room = 'lucky' | 'exact_skill' | 'exact_support' | 'crystals' | 'catalogue' | 'crusher';
const roomOf = (a: SkillAction): Room => {
  if (isLateCraft(a)) return 'crystals';
  if (!a.gem) return 'crystals';
  const c = gemcuttingCategory(a);
  return c === 'general' || c === 'family' ? 'lucky' : c;
};

const FACET_ICON: Record<CutFacet, string> = {
  clarity: 'gemcutting', polish: 'trophy', economy: 'drop', edge: 'combat', swift: 'bolt', pierce: 'target', brilliance: 'spell', conduit: 'support', wide: 'plus', kinship: 'heart', fury: 'skull', pace: 'wind',
  bulwark: 'offhand', lasting: 'clock', quickcast: 'bolt', keen: 'weapon', steady: 'drop', twin: 'ring',
};

/** Gemcutting: raw stones on their shelves, facets to grind into them, and the wheel to click. */
export function GemBench({ go }: { go?: (page: Page) => void }) {
  const s = useGame();
  const level = skillLevel(s, 'gemcutting');
  const recipes = actionsFor('gemcutting').filter((x) => x.id !== 'recycle_gem' && !x.batchOf).sort((x, y) => x.level - y.level);
  const [id, setId] = useState(() => {
    const going = s.action?.kind === 'skill' ? actionDef(s.action.actionId) : undefined;
    return game.requestedCut ?? (going?.skill === 'gemcutting' && going.id !== 'recycle_gem' ? going : quickStart(s, 'gemcutting')?.action)?.id ?? 'cut_skill';
  });
  useEffect(() => { game.requestedCut = undefined; }, []);
  const a = actionDef(id === 'recycle_gem' ? 'cut_skill' : id);
  const [room, setRoom] = useState<Room>(() => (s.action?.kind === 'skill' && s.action.actionId === 'recycle_gem' ? 'crusher' : roomOf(a)));
  const [rough, setRough] = useState<RoughGem>();
  const [named, setNamed] = useState<NamedCut>();
  const [note, say] = useState('');
  const [find, setFind] = useState('');

  const quick = quickFacetsFor(s, a);
  const saved = quick.length ? quick : activeCutPlan(s, a)?.facets ?? [];
  const setup: CutSetup = { rough, named: level >= 80 ? named : undefined, draft: saved };
  const chosen = rough ?? roughForCut(s, a, setup) ?? 'rough_gem';
  const slots = cutSlots(s, chosen);
  const room4 = slots.normal + slots.wild;
  const facets = saved.slice(0, room4);
  const families = possibleFamilies(a);
  const isWild = (key: CutFacet) => CUT_FACETS[key].family !== 'shared' && !families.includes(CUT_FACETS[key].family as GemFamily);
  const wildUsed = facets.filter(isWild).length;
  const setFacets = (next: CutFacet[]) => game.act((st) => {
    setQuickFacets(st, a, next);
    if (st.action?.kind === 'skill' && st.action.actionId === a.id && st.action.cut) st.action.cut.draft = next.slice(0, 5);
  });

  const pick = (x: SkillAction) => { setId(x.id); setNamed(undefined); setRough(undefined); say(''); };
  const enter = (r: Room) => {
    setRoom(r);
    setFind('');
    say('');
    if (r === 'catalogue' || r === 'crusher' || roomOf(a) === r) return;
    const open = recipes.filter((x) => roomOf(x) === r && x.level <= level);
    pick(open.find((x) => !actionBlocker(s, x)) ?? open[0] ?? recipes.find((x) => roomOf(x) === r)!);
  };

  const inputs: Record<string, number> = {};
  for (const [key, n] of Object.entries(a.inputs ?? {})) {
    if (key === 'rough_gem') inputs[chosen] = setup.named ? 12 : n;
    else inputs[key] = s.gemcutting.catalogue.length >= 50 && key === 'arcane_dust' ? Math.ceil(n * 0.9) : n;
  }
  const work: StageWork = {
    action: a,
    art: <RecipeArt recipe={a} size={46} />,
    blocker: actionBlocker(s, a, setup),
    missing: Object.entries(inputs).map(([id, need]) => ({ id, need, have: recipeMaterialCount(s.storage.bank, id) })).filter((m) => m.have < m.need),
    start: () => say(game.act((st, ctx) => startSkillAction(st, ctx, a.id, setup)) ?? ''),
  };
  const shelf = (label: string, list: SkillAction[], counts = false) => <RecipeShelf s={s} label={label} counts={counts} recipes={list} picked={a.batchOf ?? a.id} onPick={pick} art={(x) => <RecipeArt recipe={x} size={62} />} name={(x) => x.name.replace(/^Cut /, '')} />;
  const here = recipes.filter((x) => roomOf(x) === room && !isLateCraft(x) && x.name.toLowerCase().includes(find.trim().toLowerCase()));

  return (
    <>
      <Stage skill="gemcutting" go={go} work={room === 'crusher' || room === 'catalogue' ? null : work} />
      <div className="bench gemworks">
        <GemTray />
        <PictureTabs label="Gemcutting" value={room} onChange={enter} tabs={[
          { id: 'lucky', label: 'Surprise cuts', art: <StationIcon name="amethyst" size={40} />, note: 'Cheap and random' },
          { id: 'exact_skill', label: 'Skill gems', art: <StationIcon name="ruby" size={40} />, note: 'Pick the one' },
          { id: 'exact_support', label: 'Support gems', art: <StationIcon name="emerald-support" size={40} />, note: 'Pick the one' },
          { id: 'crystals', label: 'Crystals', art: <MatIcon id="crystal_shard" size={36} />, note: 'And keys' },
          { id: 'crusher', label: 'Crusher', art: <StationIcon name="crusher" size={40} />, note: `${getUnequippedGems(s).length} spare gems` },
          { id: 'catalogue', label: 'Catalogue', art: <Icon name="book" size={30} color="#e9c98f" />, note: `${s.gemcutting.catalogue.length} cut` },
        ]} />
        {(room === 'catalogue' || room === 'crusher') && <SkillMinigame skill="gemcutting" />}
        {room === 'catalogue' ? <Catalogue s={s} /> : room === 'crusher' ? <Recycling s={s} notify={say} onGoLoupe={() => enter('lucky')} /> : (
          <div className="bench-body">
            <SkillMinigame skill="gemcutting" />
            <div className="bench-shelves">
              {(room === 'exact_skill' || room === 'exact_support') && <input className="input gem-find" type="search" placeholder="Find a gem" aria-label="Find a gem" value={find} onChange={(e) => setFind(e.target.value)} />}
              {room === 'lucky' ? <>{shelf('Any gem', here.filter((x) => gemcuttingCategory(x) === 'general'))}{shelf('Any gem of a kind', here.filter((x) => gemcuttingCategory(x) === 'family'))}</>
                : room === 'crystals' ? <>{shelf('Crystals and keys', here, true)}<LateShelf s={s} skill="gemcutting" picked={a.id} onPick={pick} /></>
                : room === 'exact_support' ? <>{shelf('Support gems', here.filter((x) => !facetSignature(x)))}{shelf('Signature gems, for one skill', here.filter(facetSignature))}</>
                : shelf('Skill gems', here)}
            </div>
            <BenchCard s={s} a={a} work={work} inputs={inputs} title={a.name.replace(/^Cut /, '')} art={<RecipeArt recipe={a} size={76} />}>
              {!!a.inputs?.rough_gem && (
                <div className="gem-rough">
                  <b>Which stone</b>
                  <div>
                    {ROUGH_TYPES.map((r) => {
                      const have = recipeMaterialCount(s.storage.bank, r.id) && (s.storage.bank[r.id] ?? 0);
                      return <button key={r.id} type="button" className={have ? '' : 'none'} aria-pressed={chosen === r.id} title={`${r.name}: ${r.id === STAR_ROUGH ? '3 facets, and 1 from any family' : `${r.carats} facet${r.carats > 1 ? 's' : ''}`}`} onClick={() => setRough(rough === r.id ? undefined : r.id)}>
                        <StationIcon name={r.id === STAR_ROUGH ? 'amber' : 'rough-gem'} size={r.id === STAR_ROUGH ? 34 : 18 + r.carats * 4} /><small className="num">{fmt(have)}</small>
                      </button>;
                    })}
                  </div>
                </div>
              )}
              {a.gem && (
                <div className="gem-facets">
                  <b>Facets</b>
                  <div className="gem-slots">{Array.from({ length: room4 }, (_, i) => facets[i]
                    ? <button key={i} type="button" className="on" title={`${CUT_FACETS[facets[i]].effect}. Click to take it out.`} onClick={() => setFacets(facets.filter((_, n) => n !== i))}>{CUT_FACETS[facets[i]].name}</button>
                    : <span key={i}>{i >= slots.normal ? 'Any' : 'Empty'}</span>)}</div>
                  <ul>
                    {CUT_FACET_IDS.filter((key) => !isWild(key) || slots.wild > 0).map((key) => {
                      const f = CUT_FACETS[key];
                      const n = facets.filter((x) => x === key).length;
                      const full = facets.length >= room4 || n >= f.max || (isWild(key) && wildUsed >= slots.wild);
                      return <li key={key}><button type="button" aria-pressed={n > 0} disabled={full && !n} title={f.effect} onClick={() => setFacets(full ? facets.filter((x) => x !== key) : [...facets, key])}><GameIcon name={FACET_ICON[key]} size={24} /><b>{f.name}{n > 1 && ` ×${n}`}</b><span>{f.effect.replace('4 percentage points of elemental resistance penetration', '4% resistance penetration').replace('increased effect of damage modifiers on the support', 'stronger support damage')}</span></button></li>;
                    })}
                  </ul>
                </div>
              )}
              {a.gem && (
                <div className="gem-named">
                  {NAMED_CUT_IDS.map((key) => {
                    const cut = NAMED_CUTS[key];
                    const locked = level < cut.level;
                    return <button key={key} type="button" disabled={locked} aria-pressed={named === key} title={cut.effect} onClick={() => setNamed(named === key ? undefined : key)}>{locked && <Icon name="lock" size={11} />} {cut.name}{locked && <small>{cut.level}</small>}</button>;
                  })}
                </div>
              )}
              {named && <p className="bench-note">{NAMED_CUTS[named].effect}</p>}
              <BatchPick s={s} a={a} onPick={pick} />
              {note && <p className="bench-note" role="status">{note}</p>}
            </BenchCard>
          </div>
        )}
        {(room === 'crusher' || room === 'catalogue') && note && <p className="bench-note" role="status">{note}</p>}
        <a className="lapidary-credits" href={credits} target="_blank" rel="noreferrer">Artwork credits</a>
      </div>
    </>
  );
}

function facetSignature(a: SkillAction): boolean {
  const def = a.gem?.exactId ? facetGem(a.gem.exactId) : undefined;
  return !!def && 'signatureFor' in def && !!def.signatureFor;
}
