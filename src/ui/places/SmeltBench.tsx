import { useState } from 'react';
import { materialDef } from '../../data/materials';
import { isLateCraft } from '../../data/lateCrafts';
import {
  barId, BAR_GRADE_NAMES, BAR_GRADES, FURNACE_FLUXES, FURNACE_FUELS, FURNACE_PART_EFFECTS, FURNACE_PART_LEVELS, FURNACE_PART_NAMES, FURNACE_PARTS, MASTER_ALLOYS, masterAlloyFor, smeltMetal,
  type BarGrade,
} from '../../data/smelting';
import { actionDef, type SkillAction } from '../../data/skills';
import { focusMult, focusOf, minigameSwing } from '../../engine/minigame';
import { skillLevel } from '../../engine/skills';
import { furnaceBatchSize, furnacePartUpgrade, improveFurnacePart, purityOdds, purityScore, smeltingCost } from '../../engine/smelting';
import type { GameState } from '../../engine/types';
import { game, useGame } from '../../game';
import { fmt, MatIcon, ProgressBar, Tooltip } from '../components/common';
import { BellowsGame, UseBarGrade } from '../components/FurnaceView';
import { Icon } from '../components/Icon';
import type { Page } from '../Layout';
import { BenchCard, CostChips, LateShelf, PictureTabs, RecipeShelf, recipesOf, useLaidOut } from './Bench';
import { Stage, workFor } from './Stage';
import './smelt-bench.css';

type Room = 'bars' | 'fuel' | 'furnace' | 'alloys';
const GRADE_TIPS: Record<BarGrade, string> = {
  crude: 'Works in any recipe. Slightly lowers the quality of what you forge.',
  refined: 'The usual bar.',
  pure: '+5% item quality, and a chance of better modifiers.',
  flawless: '+10% item quality, and the best chance of better modifiers. Master Alloys need these.',
};
const out = (a: SkillAction) => Object.keys(a.outputs ?? a.protectedOutputs ?? {})[0] ?? 'copper_bar';
const isFuel = (a: SkillAction) => (FURNACE_FUELS as readonly string[]).includes(out(a));
const roomOf = (a: SkillAction): Room => (a.id.startsWith('alloy_master_') ? 'alloys' : a.id.startsWith('furnace_') ? 'fuel' : 'bars');

/** What to throw in with the ore: click one to load it, click again to leave it out. */
function Stoke({ s, slot, toFuel }: { s: GameState; slot: 'fuel' | 'flux'; toFuel?: () => void }) {
  const list = slot === 'fuel' ? FURNACE_FUELS : FURNACE_FLUXES;
  const on = s.smelting[slot];
  const left = on ? s.smelting.charges[on] ?? 0 : 0;
  return (
    <div className="stoke">
      <b>{slot === 'fuel' ? 'Fuel' : 'Flux'}{left > 0 && <small className="num"> {left} bars left</small>}</b>
      <div>
        {list.map((id, i) => {
          const have = s.storage.bank[id] ?? 0;
          const usable = have > 0 || (s.smelting.charges[id] ?? 0) > 0 || on === id;
          return (
            <button key={id} type="button" aria-pressed={on === id} className={usable ? '' : 'none'} title={`${materialDef(id).name}: +${i + 1} purity. One lasts 5 bars.${usable ? '' : ' You have none.'}`}
              onClick={() => { if (!usable) { toFuel?.(); return; } game.act((st) => { if (slot === 'fuel') st.smelting.fuel = on === id ? null : (id as typeof FURNACE_FUELS[number]); else st.smelting.flux = on === id ? null : (id as typeof FURNACE_FLUXES[number]); st.smelting.showSupplyHint = false; }); }}>
              <MatIcon id={id} size={32} /><i className="num">{fmt(have)}</i>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function Purity({ s, a }: { s: GameState; a: SkillAction }) {
  const metal = smeltMetal(a.batchOf ?? a.id);
  const score = purityScore(s);
  const odds = purityOdds(score);
  if (!metal) return null;
  return (
    <div className="grades">
      <b>What comes out <Tooltip content={<div className="tip">Purity {score} of 14. It comes from Fuel, Flux, the Flue, and +1 for every 20 Smelting levels.{score >= 8 && ' Each batch also has a 1 in 2,000 chance of Living Metal.'}</div>}><span className="num" tabIndex={0}>Purity {score}/14</span></Tooltip></b>
      <ul>
        {BAR_GRADES.map((g) => <li key={g} data-grade={g} title={GRADE_TIPS[g]}><MatIcon id={barId(metal.id, g)} size={36} /><b className="num">{Number(odds[g].toFixed(odds[g] < 1 ? 2 : 0))}%</b><span>{BAR_GRADE_NAMES[g]}</span></li>)}
      </ul>
    </div>
  );
}

const PART_ART: Record<string, string> = { firebrick: 'rock', bellows: 'wind', crucible: 'smelting', flue: 'home' };

function Parts({ s }: { s: GameState }) {
  const level = skillLevel(s, 'smelting');
  return (
    <>
      <div className="parts">
        {FURNACE_PARTS.map((part) => {
          const tier = s.smelting.parts[part];
          const up = furnacePartUpgrade(s, part);
          const at = FURNACE_PART_LEVELS[tier];
          return (
            <article key={part}>
              <Icon name={PART_ART[part] ?? 'forge'} size={54} color="#ffb464" stroke={1.4} />
              <h3>{FURNACE_PART_NAMES[part]}</h3>
              <span className="part-pips" title={`Tier ${tier} of 4`}>{[1, 2, 3, 4].map((n) => <i key={n} className={n <= tier ? 'on' : ''} />)}</span>
              <p>{FURNACE_PART_EFFECTS[part]}</p>
              {up ? at > level ? <span className="shelf-state"><Icon name="lock" size={12} /> Level {at}</span> : <>
                <CostChips s={s} inputs={up.cost} />
                <button type="button" className="btn primary" disabled={!!up.blocker} title={up.blocker ?? undefined} onClick={() => game.act((st, ctx) => { const err = improveFurnacePart(st, part); if (err) ctx.emit({ t: 'info', text: err, tone: 'warn' }); })}>{up.blocker ?? 'Upgrade'}</button>
              </> : <span className="shelf-state go">Finished</span>}
            </article>
          );
        })}
      </div>
      <UseBarGrade label="Bars to spend first" />
    </>
  );
}

/** Smelting: bars on their shelves, fuel to stoke with, and the furnace itself to build up. */
export function SmeltBench({ go }: { go?: (page: Page) => void }) {
  const s = useGame();
  const recipes = recipesOf(s, 'smelting');
  const [a, setA] = useLaidOut(s, 'smelting', recipes);
  const [room, setRoom] = useState<Room>(() => roomOf(a));
  const level = skillLevel(s, 'smelting');
  const running = s.action?.kind === 'skill' ? actionDef(s.action.actionId) : null;
  const hot = running?.skill === 'smelting' ? smeltMetal(running.batchOf ?? running.id) : undefined;
  const bars = recipes.filter((r) => roomOf(r) === 'bars' && !isLateCraft(r));
  const fuels = recipes.filter((r) => roomOf(r) === 'fuel');
  const alloys = recipes.filter((r) => roomOf(r) === 'alloys');
  const enter = (r: Room) => {
    setRoom(r);
    if (r === 'furnace' || roomOf(a) === r) return;
    const list = (r === 'bars' ? bars : r === 'fuel' ? fuels : alloys).filter((x) => x.level <= level);
    const next = [...list].reverse().find((x) => !workFor(s, x).blocker) ?? list[0] ?? (r === 'alloys' ? alloys[0] : undefined);
    if (next) setA(next);
  };
  const name = (r: SkillAction) => (r.batchOf ? r.name.replace(/^Smelt /, '') : materialDef(out(r)).name.replace(/^Refined /, ''));
  const work = { ...workFor(s, a), name: name(a) };
  const cost = smeltingCost(s, a, a.inputs ?? {});
  const alloy = masterAlloyFor(out(a));
  const makes = smeltMetal(a.batchOf ?? a.id) ? furnaceBatchSize(s, a) : Object.values(a.outputs ?? a.protectedOutputs ?? {})[0] ?? 1;
  return (
    <>
      <Stage skill="smelting" go={go} work={room === 'furnace' ? null : work} />
      <div className="bench smelt">
        <PictureTabs label="Smelting" value={room} onChange={enter} tabs={[
          { id: 'bars', label: 'Bars', art: <MatIcon id="iron_bar" size={38} />, note: 'From ore' },
          { id: 'fuel', label: 'Fuel and flux', art: <MatIcon id="charcoal" size={38} />, note: 'For purer bars', tut: 'smelt-fuel' },
          { id: 'furnace', label: 'Your furnace', art: <Icon name="forge" size={32} color="#ff9b45" />, note: `${FURNACE_PARTS.reduce((n, p) => n + s.smelting.parts[p], 0)}/16 upgrades`, alert: FURNACE_PARTS.some((p) => { const up = furnacePartUpgrade(s, p); return !!up && !up.blocker; }) },
          { id: 'alloys', label: 'Master alloys', art: <MatIcon id="kingsbronze" size={38} />, note: level < 80 ? 'Level 80' : undefined },
        ]} />
        {room === 'furnace' ? <Parts s={s} /> : (
          <div className="bench-body">
            {hot && running && (
              <section className="furnace-bellows-card">
                <BellowsGame key={`${running.id}-${s.smelting.parts.bellows}`} metal={hot.id} tier={s.smelting.parts.bellows} onSwing={(r) => game.act((st) => { if (st.action?.kind === 'skill' && st.action.actionId === running.id) minigameSwing(st, r); })} />
                <div className="row furnace-focus"><span>Focus</span><ProgressBar value={focusOf(s)} className="grow" /><span className="num">+{Math.round((focusMult(s, 'smelting') - 1) * 100)}% speed</span></div>
              </section>
            )}
            <div className="bench-shelves">
              {room === 'bars' && <>
                <RecipeShelf s={s} label="Bars" counts recipes={bars.filter((r) => !r.batchOf)} picked={a.id} onPick={setA} name={name} />
                <RecipeShelf s={s} label="Big batches" recipes={bars.filter((r) => r.batchOf)} picked={a.id} onPick={setA} name={name} />
                <LateShelf s={s} skill="smelting" picked={a.id} onPick={setA} />
              </>}
              {room === 'fuel' && <>
                <RecipeShelf s={s} label="Fuel burns hotter" counts recipes={fuels.filter(isFuel)} picked={a.id} onPick={setA} name={(r) => (r.id === 'furnace_charcoal_logs' ? 'Charcoal from logs' : materialDef(out(r)).name)} />
                <RecipeShelf s={s} label="Flux draws out the dirt" counts recipes={fuels.filter((r) => !isFuel(r))} picked={a.id} onPick={setA} name={(r) => materialDef(out(r)).name} />
              </>}
              {room === 'alloys' && <RecipeShelf s={s} label="Master alloys, for the High Crucible" counts recipes={alloys} picked={a.id} onPick={setA} name={(r) => materialDef(out(r)).name} />}
            </div>
            <BenchCard s={s} a={a} title={name(a)} work={work} inputs={cost}>
              <Purity s={s} a={a} />
              {room === 'bars' && smeltMetal(a.batchOf ?? a.id) && <div className="stokes"><Stoke s={s} slot="fuel" toFuel={() => enter('fuel')} /><Stoke s={s} slot="flux" toFuel={() => enter('fuel')} /></div>}
              {makes > 1 && <p className="bench-note">Makes {fmt(makes)} at a time</p>}
              {alloy && <p className="bench-note">{MASTER_ALLOYS.find((x) => x.id === alloy.id)?.signature}{alloy.living && ', and a second secret one'}</p>}
              {a.id === 'furnace_charcoal_logs' && <p className="bench-note">Any mix of 5 logs</p>}
              {a.id === 'furnace_bone_ash' && <p className="bench-note">Uses one fossil of any kind</p>}
              {alloy && <p className="muted small">Needs two furnace parts at tier 4</p>}
            </BenchCard>
          </div>
        )}
      </div>
    </>
  );
}
