import { isLateCraft } from '../../data/lateCrafts';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { baseDef, obtainable, WEAPON_FAMILIES } from '../../data/bases';
import { materialDef } from '../../data/materials';
import { actionDef, actionsFor, type SkillAction, type TunedSkill } from '../../data/skills';
import { TAILOR_TIERS } from '../../data/tailoring';
import { JIGS, JIG_TIERS, WOOD_FAMILIES, woodFamily, type Jig, type WoodFamily } from '../../data/woodcrafting';
import { recipeMaterialCount } from '../../engine/bank';
import { itemName } from '../../engine/items';
import { missingMaterials, quickStart } from '../../engine/quickStart';
import { actionBlocker, resinBonus, skillLevel, smithIlvl } from '../../engine/skills';
import { buyHides, hideBlocker } from '../../engine/tailoring';
import type { GameState, Item } from '../../engine/types';
import {
  activeWoodTuning, buildWoodJig, chooseWoodTuning, jigSkill, jigUpgrade, recipeDials, removeWoodTuning, retuneLivingWood,
  saveWoodTuning, startWoodcraft, woodDialIndices, woodDialRange, woodImplicits, woodRackItems, woodTuningSlots, type WoodPlan,
} from '../../engine/woodcrafting';
import { game, useGame } from '../../game';
import { Art, fmt, MatIcon, Tooltip } from '../components/common';
import { UseBarGrade } from '../components/FurnaceView';
import { EquipmentBasePreview, ItemIcon, ItemTip } from '../components/ItemView';
import { HelpTip } from '../components/SkillHelp';
import { SkillMinigame } from '../components/SkillMinigame';
import type { Page } from '../Layout';
import { BenchCard, KindShelves, LateShelf, PictureTabs, RecipeShelf, recipesOf, type PictureTab } from './Bench';
import { Stage, workFor, type StageWork } from './Stage';

const recipesFor = (skill: TunedSkill) => actionsFor(skill).filter((a) => !a.purpose && !a.batchOf && !a.id.startsWith('late_') && !a.woodcutting && (!a.baseId || obtainable(baseDef(a.baseId))));
const RECIPES: Record<TunedSkill, SkillAction[]> = { woodcrafting: recipesFor('woodcrafting'), tailoring: recipesFor('tailoring') };
const LIVING = ['legend_heartwood', 'world_tree_heart'] as const;

const DIALS_TIP = 'Lean a piece towards one stat and away from the other. Each notch adds 4% on one side and takes 4% from the other. About 1 piece in 400 comes out perfectly balanced, with nothing taken.';
const SAVED_TIP = 'A saved setting is used by itself every time you repeat a piece, and while you are away.';
const JIG_TIP = 'A permanent upgrade to your bench. Tier 1 lets the dials go further, tier 2 adds a saved setting and a wider second dial, tier 3 widens every dial again.';
const LIVING_TIP = 'Adds a third dial. Living gear grows 5% stronger for each hour you wear it, up to 50%.';

type Room = WoodFamily | 'frames' | 'prep';
const ROOM: Record<TunedSkill, Partial<Record<Room, { label: string; art: string; mat?: boolean }>>> = {
  woodcrafting: {
    bow: { label: 'Bows', art: 'short_bow' }, staff: { label: 'Staves', art: 'gnarled_staff' }, wand: { label: 'Wands', art: 'driftwood_wand' },
    cloth: { label: 'Spirit Shields', art: '' }, leather: { label: 'Bucklers', art: '' }, frames: { label: 'Frames', art: '', mat: true },
  },
  tailoring: { cloth: { label: 'Cloth', art: 'linen_cloth', mat: true }, leather: { label: 'Leather', art: 'rough_leather', mat: true }, prep: { label: 'Loom & vats', art: 'flax', mat: true } },
};
const SHELF: Record<string, string> = { helmet: 'Head', body: 'Body', gloves: 'Hands', boots: 'Feet' };

const roomOf = (a: SkillAction): Room => (a.baseId ? woodFamily(a.baseId) : a.skill === 'tailoring' ? 'prep' : 'frames');
const outputOf = (a: SkillAction) => Object.keys(a.protectedOutputs ?? a.outputs ?? {})[0];

function shelfOf(a: SkillAction): string {
  if (a.id.startsWith('weave_')) return 'The loom';
  if (a.id.startsWith('tan_')) return 'The tanning vats';
  if (!a.baseId) return 'Frames';
  const base = baseDef(a.baseId);
  if (base.family) return WEAPON_FAMILIES[base.family].name;
  return SHELF[base.slot] ?? '';
}

/** Lean a piece one way or the other. Click a side, or drag. */
function Lean({ s, recipe, dials, living, item, change }: { s: GameState; recipe: SkillAction; dials: number[]; living: boolean; item?: Item; change: (dials: number[]) => void }) {
  const family = woodFamily(recipe.baseId!);
  const values = recipeDials(s, recipe, dials, living);
  return (
    <div className="lean wood-dials">
      {woodDialIndices(recipe, living).map((index) => {
        const dial = WOOD_FAMILIES[family].dials[index];
        const max = woodDialRange(s, family, index);
        const set = (value: number) => change(values.map((v, i) => (i === index ? Math.max(-max, Math.min(max, value)) : v)));
        const own = woodImplicits({ baseId: recipe.baseId!, dials: values.map((v, i) => (i === index ? v : 0)), balanced: item?.balanced });
        const sides = dial.sides.map((side, i) => {
          const value = own.find((x) => x.stat === side.stat)?.value ?? 0;
          return (
            <button key={side.label} type="button" className={value > 0 ? 'up' : value < 0 ? 'down' : ''} title={`Lean towards ${side.label.toLowerCase()}`} onClick={() => set(values[index] + (i ? 1 : -1))}>
              <b className="num">{value > 0 ? '+' : value < 0 ? '−' : ''}{Math.abs(value)}%</b>{side.label}
            </button>
          );
        });
        return <div className="lean-dial" key={dial.name}>{sides}<input type="range" aria-label={dial.name} min={-max} max={max} value={values[index]} style={{ '--at': `${max ? 50 + (values[index] / max) * 50 : 50}%` } as CSSProperties} onChange={(e) => set(Number(e.target.value))} /></div>;
      })}
    </div>
  );
}

/** Saved settings for this kind of piece, as buttons. */
function SavedSettings({ s, family, manual, dials, clear, say }: { s: GameState; family: WoodFamily; manual: boolean; dials: number[]; clear: () => void; say: (text: string) => void }) {
  const [name, setName] = useState<string | null>(null);
  const list = s.woodcrafting.tunings.filter((t) => t.family === family);
  const active = activeWoodTuning(s, family);
  const slots = woodTuningSlots(s, family);
  const use = (id: string) => { clear(); game.act((st) => chooseWoodTuning(st, family, id)); };
  return (
    <>
      <div className="lean-foot">
        <span className={`lean-chip ${!active && !manual ? 'on' : ''}`}><button type="button" onClick={() => use('')}>Even</button></span>
        {list.map((t) => (
          <span key={t.id} className={`lean-chip ${active?.id === t.id && !manual ? 'on' : ''}`}>
            <button type="button" onClick={() => use(t.id)}>{t.name}</button>
            <button type="button" aria-label={`Remove ${t.name}`} title="Remove" onClick={() => game.act((st) => removeWoodTuning(st, t))}>×</button>
          </span>
        ))}
        {manual && name === null && <button type="button" className="btn sm" disabled={list.length >= slots} title={list.length >= slots ? 'No room to save another' : 'Use this every time'} onClick={() => setName('')}>Save this</button>}
        <HelpTip tip={<>{DIALS_TIP}<br /><br />{SAVED_TIP} You can keep {slots} for each kind of piece.</>} />
      </div>
      {name !== null && (
        <form className="lean-save" onSubmit={(e) => {
          e.preventDefault();
          const problem = game.act((st) => saveWoodTuning(st, family, name, dials));
          say(problem ?? 'Saved. It will be used every time.');
          if (!problem) { clear(); setName(null); }
        }}>
          <input className="input" autoFocus aria-label="Name" maxLength={50} placeholder="Name it" value={name} onChange={(e) => setName(e.target.value)} />
          <button type="submit" className="btn sm primary">Save</button>
          <button type="button" className="btn sm ghost" onClick={() => setName(null)}>Cancel</button>
        </form>
      )}
    </>
  );
}

function JigRow({ s, jig, say }: { s: GameState; jig: Jig; say: (text: string) => void }) {
  const tier = s.woodcrafting.jigs[jig];
  const next = jigUpgrade(s, jig);
  return (
    <div className="jig-row">
      <MatIcon id={next ? Object.keys(next.cost)[0] : 'spirit_plank'} size={34} />
      <div>
        <b>{JIGS[jig]}<span className="jig-pips" title={`Tier ${tier} of ${JIG_TIERS.length}`}>{JIG_TIERS.map((t, i) => <i key={t.level} className={i < tier ? 'on' : ''} />)}</span> <HelpTip tip={JIG_TIP} /></b>
        <small className="num">{next ? Object.entries(next.cost).map(([id, n]) => `${fmt(recipeMaterialCount(s.storage.bank, id))} / ${fmt(n)} ${materialDef(id).name}`).join(', ') : 'Finished'}</small>
      </div>
      {next && <button type="button" className={`btn sm ${next.blocker ? '' : 'primary'}`} disabled={!!next.blocker} title={next.blocker ?? undefined} onClick={() => say(game.act((st) => buildWoodJig(st, jig)) ?? 'Upgraded')}>{next.blocker?.startsWith('Requires') ? `Level ${next.level}` : 'Upgrade'}</button>}
    </div>
  );
}

function LivingPiece({ s, item, say }: { s: GameState; item: Item; say: (text: string) => void }) {
  const [dials, setDials] = useState(item.dials ?? []);
  return (
    <details>
      <summary>{itemName(item)} · grown {item.living?.growth}/10</summary>
      {item.corrupted ? <p className="bad small">Corrupted, so it can't change any more.</p> : <>
        <Lean s={s} recipe={actionDef(`smith_${item.baseId}`)} dials={dials} living item={item} change={setDials} />
        <button type="button" className="btn sm" onClick={() => say(game.act((st) => retuneLivingWood(st, item.uid, dials)) ?? 'Retuned')}>Retune, and halve its growth</button>
      </>}
    </details>
  );
}

/** What came off the bench while you were away. */
export function FinishedRack({ s }: { s: GameState }) {
  const items = woodRackItems(s);
  if (!items.length) return null;
  return (
    <section className="finished" aria-label="Finished pieces">
      <b>Finished</b>
      {items.map((item) => <Tooltip key={item.uid} content={<ItemTip item={item} state={s} />}><span tabIndex={0} aria-label={itemName(item)}><ItemIcon item={item} size={40} /></span></Tooltip>)}
      <button type="button" className="btn sm" onClick={() => game.act((st) => { st.woodcrafting.rack = []; })}>Clear</button>
    </section>
  );
}

function HideStall({ s, say }: { s: GameState; say: (text: string) => void }) {
  return (
    <section className="shelf">
      <h3>Buy hides</h3>
      <div className="stall-row">
        {TAILOR_TIERS.map((t) => {
          const locked = skillLevel(s, 'tailoring') < t.level;
          return (
            <div className={`stall-good ${locked ? 'locked' : ''}`} key={t.hide}>
              <MatIcon id={t.hide} size={54} />
              <b>{materialDef(t.hide).name}</b>
              <small className="num">{locked ? `Opens at level ${t.level}` : <><MatIcon id="gold" size={13} /> {fmt(t.hidePrice)} each · you have {fmt(s.storage.bank[t.hide] ?? 0)}</>}</small>
              {!locked && <div>{[1, 10, 50].map((n) => {
                const no = hideBlocker(s, t.hide, n);
                return <button key={n} type="button" className="btn sm" disabled={!!no} title={no ?? `${fmt(n * t.hidePrice)} gold`} onClick={() => { const problem = game.act((st, ctx) => buyHides(st, ctx, t.hide, n)); if (problem) say(problem); }}>+{n}</button>;
              })}</div>}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/** Tailoring and Woodcrafting: pick a piece off the shelf, lean it how you like, and click the scene to make it. */
export function GearBench({ skill, go, catalysts }: { skill: TunedSkill; go?: (page: Page) => void; catalysts: ReactNode }) {
  const s = useGame();
  const late = recipesOf(s, skill).filter(isLateCraft);
  const all = [...RECIPES[skill], ...late];
  const level = skillLevel(s, skill);
  const [id, setId] = useState(() => {
    const going = s.action?.kind === 'skill' ? s.action.actionId : undefined;
    return (all.find((a) => a.id === going) ?? all.find((a) => a.id === quickStart(s, skill)?.action.id) ?? all[0]).id;
  });
  const [manual, setManual] = useState<number[] | null>(null);
  const [living, setLiving] = useState<WoodPlan['living']>();
  const [note, say] = useState('');
  const a = actionDef(id);
  const room = roomOf(a);
  const base = a.baseId ? baseDef(a.baseId) : undefined;
  const family = base && woodFamily(base.id);
  const dials = manual ?? (family ? activeWoodTuning(s, family)?.dials : undefined) ?? [];
  const pick = (next: SkillAction) => {
    if (roomOf(next) !== room) setManual(null);
    if (!next.baseId) setLiving(undefined);
    setId(next.id);
    say('');
  };
  const inRoom = (r: Room) => all.filter((x) => roomOf(x) === r).sort((x, y) => x.level - y.level);
  const enter = (r: Room) => {
    const open = inRoom(r).filter((x) => x.level <= level);
    pick(open.filter((x) => !actionBlocker(s, x)).at(-1) ?? open.at(-1) ?? inRoom(r)[0]);
  };

  const embed = living && base ? living : undefined;
  const inputs = { ...a.inputs, ...(embed ? { [embed]: 1 } : {}) };
  const noLiving = embed && !(s.storage.bank[embed] > 0);
  const work: StageWork = base ? {
    action: a,
    name: base.name,
    blocker: actionBlocker(s, a) ?? (noLiving ? 'Missing living wood' : null),
    missing: [...missingMaterials(s, a), ...(noLiving ? [{ id: embed, have: 0, need: 1 }] : [])],
    start: () => { say(game.act((st, ctx) => startWoodcraft(st, ctx, a, { dials: manual ?? undefined, living: embed })) ?? ''); },
  } : workFor(s, a);
  work.make = (mat) => {
    const maker = all.find((x) => !x.baseId && outputOf(x) === mat && x.id !== a.id);
    return maker && (() => pick(maker));
  };

  const shelves = new Map<string, SkillAction[]>();
  for (const x of inRoom(room)) if (!isLateCraft(x)) shelves.set(shelfOf(x), [...(shelves.get(shelfOf(x)) ?? []), x]);
  const rooms = (Object.keys(ROOM[skill]) as Room[]).filter((r) => inRoom(r).length);
  const tabs: PictureTab<Room>[] = rooms.map((r) => {
    const def = ROOM[skill][r]!;
    const first = inRoom(r)[0];
    const art = def.mat ? <MatIcon id={def.art || outputOf(first)} size={42} /> : <Art src={`items/${def.art || first.baseId}`} alt="" size={42} fallback={<Art src={`items/${first.baseId}`} alt="" size={42} fallback={null} />} />;
    return { id: r, label: def.label, art, tut: r === 'prep' ? 'bench-prep' : r === 'cloth' ? 'bench-cloth' : undefined };
  });
  const jig = family && WOOD_FAMILIES[family].jig;
  const grown = skill === 'woodcrafting' ? [...s.inventory, ...Object.values(s.equipment)].filter((item): item is Item => !!item?.living) : [];

  return (
    <>
      <Stage skill={skill} go={go} work={work} />
      <div className="bench">
        <FinishedRack s={s} />
        <PictureTabs label="What to make" tabs={tabs} value={room} onChange={enter} />
        <div className="bench-body">
          <SkillMinigame skill={skill} />
          <div className="bench-shelves">
            <KindShelves shelves={shelves} picked={id}>{(label, list) => <RecipeShelf key={label} s={s} label={shelves.size > 1 ? label : undefined} recipes={list} picked={id} onPick={pick} name={(x) => (x.baseId ? baseDef(x.baseId).name : outputOf(x) ? materialDef(outputOf(x)).name : x.name)} counts={!a.baseId} />}</KindShelves>
            {late.length > 0 && roomOf(late[0]) === room && <LateShelf s={s} skill={skill} picked={id} onPick={pick} />}
            {room === 'prep' && <HideStall s={s} say={say} />}
          </div>
          <BenchCard s={s} a={a} work={work} inputs={inputs} title={base?.name ?? materialDef(outputOf(a)).name}>
            {base && family && <>
              <EquipmentBasePreview base={base} />
              <p className="bench-ilvl num"><b>Item level {smithIlvl(s, resinBonus(s))}</b></p>
              <Lean s={s} recipe={a} dials={dials} living={!!embed} change={setManual} />
              <SavedSettings key={family} s={s} family={family} manual={!!manual} dials={dials} clear={() => setManual(null)} say={say} />
              {skill === 'woodcrafting' && level >= 80 && (
                <label className="bench-pick"><span>Living wood <HelpTip tip={LIVING_TIP} /></span>
                  <select className="input" value={living ?? ''} onChange={(e) => setLiving(LIVING.find((m) => m === e.target.value))}>
                    <option value="">None</option>
                    {LIVING.map((m) => <option key={m} value={m} disabled={!(s.storage.bank[m] > 0)}>{materialDef(m).name} ({fmt(s.storage.bank[m] ?? 0)})</option>)}
                  </select>
                </label>
              )}
              {Object.keys(a.inputs ?? {}).some((m) => m.endsWith('_bar')) && <UseBarGrade />}
              {jig && jigSkill(jig) === skill && <JigRow s={s} jig={jig} say={say} />}
            </>}
            {note && <p className="bench-note" role="status">{note}</p>}
          </BenchCard>
        </div>
        {grown.length > 0 && <section className="shelf"><h3>Living pieces</h3>{grown.map((item) => <LivingPiece key={item.uid} s={s} item={item} say={say} />)}</section>}
        {catalysts}
      </div>
    </>
  );
}

