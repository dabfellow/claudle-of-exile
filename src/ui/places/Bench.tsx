import { useState, type CSSProperties, type ReactNode } from 'react';
import { isLateCraft } from '../../data/lateCrafts';
import { materialDef } from '../../data/materials';
import { actionsFor, type SkillAction } from '../../data/skills';
import { recipeMaterialCount } from '../../engine/bank';
import { missingMaterials, quickStart } from '../../engine/quickStart';
import { masteryLevel } from '../../engine/skillingMastery';
import { actionIntervalMs, skillLevel } from '../../engine/skills';
import { deriveStats } from '../../engine/stats';
import type { GameState, SkillId } from '../../engine/types';
import { fmt, fmtTime, MatIcon } from '../components/common';
import { Icon } from '../components/Icon';
import { MasteryProgress } from '../components/MasteryProgress';
import { ActionArt, wordsFor, type StageWork } from './Stage';
import './bench.css';

export interface PictureTab<T extends string> { id: T; label: string; art: ReactNode; note?: ReactNode; alert?: boolean; tut?: string }

/** Tabs you recognise by their picture. */
export function PictureTabs<T extends string>({ tabs, value, onChange, label }: { tabs: PictureTab<T>[]; value: T; onChange: (id: T) => void; label: string }) {
  return (
    <div className="pic-tabs" role="tablist" aria-label={label}>
      {tabs.map((t) => (
        <button key={t.id} type="button" role="tab" aria-selected={t.id === value} data-tut={t.tut} onClick={() => onChange(t.id)}>
          <span className="pic-tab-art">{t.art}</span>
          <b>{t.label}</b>
          {t.note !== undefined && <small className="num">{t.note}</small>}
          {t.alert && <i className="pic-tab-alert" title="Something is ready here" />}
        </button>
      ))}
    </div>
  );
}

/** What one go costs, as pictures: how many you have over how many it takes. */
export function CostChips({ s, inputs }: { s: GameState; inputs: Record<string, number> }) {
  return (
    <ul className="cost-chips" aria-label="Uses">
      {Object.entries(inputs).map(([id, need]) => {
        const have = recipeMaterialCount(s.storage.bank, id);
        return (
          <li key={id} className={have < need ? 'short' : ''} title={`${materialDef(id).name}: you have ${fmt(have)}, it takes ${fmt(need)}`}>
            <MatIcon id={id} size={34} />
            <b className="num">{fmt(have)}<i>/{fmt(need)}</i></b>
            <span>{materialDef(id).name}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** On a narrow screen the card sits below the shelves, so bring it into view once it has changed. */
function showCard() {
  if (window.matchMedia('(max-width: 1080px)').matches) requestAnimationFrame(() => document.querySelector('.bench-card')?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
}

/** Recipes standing on a shelf. Click one and it goes on the bench above. */
export function RecipeShelf({ s, label, recipes, picked, onPick, name = (a) => a.name, counts, art }: {
  s: GameState; label?: ReactNode; recipes: SkillAction[]; picked: string; onPick: (a: SkillAction) => void; name?: (a: SkillAction) => string;
  /** show how many you already have, for recipes that make stock */
  counts?: boolean;
  art?: (a: SkillAction) => ReactNode;
}) {
  if (!recipes.length) return null;
  const level = skillLevel(s, recipes[0].skill);
  const runningId = s.action?.kind === 'skill' ? s.action.actionId : null;
  return (
    <section className="shelf">
      {label && <h3>{label}</h3>}
      <div className="shelf-row">
        {recipes.map((a) => {
          const locked = a.level > level;
          const missing = locked ? [] : missingMaterials(s, a);
          const out = Object.keys(a.protectedOutputs ?? a.outputs ?? {})[0];
          const held = counts && out ? recipeMaterialCount(s.storage.bank, out) : 0;
          const running = runningId === a.id;
          const note = locked ? `Opens at level ${a.level}` : missing.length ? `Needs ${missing.map((m) => `${fmt(m.need)} ${materialDef(m.id).name}`).join(', ')}` : 'Ready to make';
          return (
            <button key={a.id} type="button" data-tut={`action-${a.id}`} aria-pressed={a.id === picked} title={`${name(a)} · ${note}`}
              className={`shelf-item ${locked ? 'locked' : missing.length ? 'short' : 'ready'} ${running ? 'running' : ''}`} onClick={() => { onPick(a); showCard(); }}>
              <span className="shelf-art">{art ? art(a) : <ActionArt a={a} size={58} />}</span>
              <b>{name(a)}</b>
              {running ? <span className="shelf-state go">In hand</span>
                : locked ? <span className="shelf-state"><Icon name="lock" size={11} /> {a.level}</span>
                : (
                  <span className="shelf-cost">
                    {Object.entries(a.inputs ?? {}).slice(0, 3).map(([id, n]) => (
                      <span key={id} className={`num ${missing.some((m) => m.id === id) ? 'bad' : ''}`}><MatIcon id={id} size={15} />{fmt(n)}</span>
                    ))}
                  </span>
                )}
              {held > 0 && <i className="shelf-held num" title={`You have ${fmt(held)}`}>{fmt(held)}</i>}
            </button>
          );
        })}
      </div>
    </section>
  );
}

/** Which recipe is laid out: whatever is running here, else the best thing to make now. */
export function useLaidOut(s: GameState, skill: SkillId, recipes: SkillAction[]): [SkillAction, (a: SkillAction) => void] {
  const [id, setId] = useState(() => {
    const going = s.action?.kind === 'skill' ? s.action.actionId : undefined;
    return (recipes.find((a) => a.id === going) ?? recipes.find((a) => a.id === quickStart(s, skill)?.action.id) ?? recipes[0]).id;
  });
  return [recipes.find((a) => a.id === id) ?? recipes[0], (a) => setId(a.id)];
}

/** A skill's everyday recipes, with bigger batches once you've mastered the single one. */
export const recipesOf = (s: GameState, skill: SkillId) => actionsFor(skill).filter((a) => !a.batchMastery || (!!a.mastery && masteryLevel(s, a.mastery.id) >= a.batchMastery));

/** Materials for the Inventory's own crafting panel, which each production skill makes from level 50. */
export function LateShelf({ s, skill, picked, onPick }: { s: GameState; skill: SkillId; picked: string; onPick: (a: SkillAction) => void }) {
  return <RecipeShelf s={s} counts label={<>For crafting on your gear <small className="shelf-hint">used in the Inventory</small></>} recipes={recipesOf(s, skill).filter(isLateCraft)} picked={picked} onPick={onPick} />;
}

/** Make one, or a bigger batch once the recipe is mastered. */
export function BatchPick({ s, a, onPick }: { s: GameState; a: SkillAction; onPick: (a: SkillAction) => void }) {
  const one = a.batchOf ?? a.id;
  const batches = actionsFor(a.skill).filter((b) => b.batchOf === one);
  if (!batches.length) return null;
  const single = actionsFor(a.skill).find((b) => b.id === one)!;
  return (
    <div className="batch-pick" role="group" aria-label="How many">
      {[single, ...batches].map((b) => {
        const locked = !!b.batchMastery && (!b.mastery || masteryLevel(s, b.mastery.id) < b.batchMastery);
        return <button key={b.id} type="button" aria-pressed={b.id === a.id} disabled={locked} title={locked ? `Opens at Mastery ${b.batchMastery}` : undefined} onClick={() => onPick(b)}><b className="num">×{b.batch ?? 1}</b>{locked && <small><Icon name="lock" size={10} /> Mastery {b.batchMastery}</small>}</button>;
      })}
    </div>
  );
}

/** The side of the bench: a closer look at the recipe that's laid out. */
export function BenchCard({ s, a, title, children, inputs = a.inputs ?? {}, style, work, art }: { art?: ReactNode; s: GameState; a: SkillAction; title: string; /** also offered here on narrow screens, where the scene is out of sight */ work?: StageWork; children?: ReactNode; inputs?: Record<string, number>; style?: CSSProperties }) {
  const d = deriveStats(s);
  return (
    <aside className="bench-card" style={style} aria-label={title}>
      <header>
        <span className="bench-card-art">{art ?? <ActionArt a={a} size={72} />}</span>
        <div>
          <h2>{title}</h2>
          <p className="num"><span title="Time for each one"><Icon name="clock" size={13} /> {fmtTime(actionIntervalMs(s, a, d))}</span><span title="Experience for each one"><Icon name="bolt" size={13} /> {fmt(a.xp)} XP</span></p>
        </div>
      </header>
      <CostChips s={s} inputs={inputs} />
      {children}
      {work && <button type="button" className="btn primary bench-start" disabled={!!work.blocker} onClick={work.start}>{work.blocker ?? wordsFor(a).verb}</button>}
      {a.level <= skillLevel(s, a.skill) && <MasteryProgress s={s} mastery={a.mastery} compact />}
    </aside>
  );
}
