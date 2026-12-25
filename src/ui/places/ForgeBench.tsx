import { useState, type ReactNode } from 'react';
import { baseDef, WEAPON_FAMILIES } from '../../data/bases';
import { FORGE_CHAPTER_SIZE, FORGE_CHAPTERS, forgeChapter, forgeStages, masterFormLevel, WEAPON_ALLOY_SIGNATURES, weaponAlloySignatureText, type ForgeElement, type ForgeStageId } from '../../data/forging';
import { isLateCraft } from '../../data/lateCrafts';
import { materialDef } from '../../data/materials';
import { actionDef, type SkillAction } from '../../data/skills';
import { WEAPON_SIGNATURE_MASTERY, weaponMasteryId } from '../../data/skillingMastery';
import { MASTER_ALLOYS, masterAlloyFor } from '../../data/smelting';
import {
  defaultForgePlan, deleteForgePattern, forgeAction, forgeActionForPlan, forgeChaptersCompleted, forgeChoiceBlocker, forgePatternSlots, forgePlanBlocker, forgePreset, forgePresetsFor,
  forgePurpose, forgeRarityOdds, forgeRecipes, forgeSingingChance, forgeStartBlocker, forgeUnlockProgress, forgeUnlockText, forgingSpeed, saveForgePattern, startStagedForge, type ForgePlan,
} from '../../engine/forging';
import { stationLockReason } from '../../engine/hideout';
import { itemName } from '../../engine/items';
import { missingMaterials, quickStart } from '../../engine/quickStart';
import { masteryLevel } from '../../engine/skillingMastery';
import { skillLevel, stopAction } from '../../engine/skills';
import type { GameState, Item } from '../../engine/types';
import { game, useGame, useGameEvent } from '../../game';
import { AnvilHammer, ForgeRack } from '../components/AnvilView';
import { Art, fmt, MatIcon, Tooltip } from '../components/common';
import { UseBarGrade } from '../components/FurnaceView';
import { Icon } from '../components/Icon';
import { EquipmentBasePreview, ItemIcon, ItemTip } from '../components/ItemView';
import { HelpTip } from '../components/SkillHelp';
import type { Page } from '../Layout';
import { BenchCard, KindShelves, LateShelf, PictureTabs, RecipeShelf, recipesOf } from './Bench';
import { Stage, workFor, type StageWork } from './Stage';
import './forge-bench.css';

type GearRoom = 'weapons' | 'shields' | 'armour' | 'jewellery';
type Room = GearRoom | 'master' | 'supplies' | 'saved' | 'book';
const ELEMENTS: { id: ForgeElement; name: string }[] = [{ id: 'fire', name: 'Fire' }, { id: 'cold', name: 'Cold' }, { id: 'light', name: 'Lightning' }];
const SHELF: Record<string, string> = { helmet: 'Head', body: 'Body', gloves: 'Hands', boots: 'Feet', offhand: 'Shields', amulet: 'Amulets', belt: 'Belts', ring: 'Rings' };
const STAGES_TIP = 'Each step makes some bonuses more likely, or adds quality, speed or an extra modifier. More choices open as you level and practise.';

const roomOf = (baseId: string): GearRoom => {
  const slot = baseDef(baseId).slot;
  return slot === 'weapon' ? 'weapons' : slot === 'offhand' ? 'shields' : slot === 'ring' || slot === 'amulet' || slot === 'belt' ? 'jewellery' : 'armour';
};
const shelfOf = (a: SkillAction) => { const b = baseDef(a.baseId!); return b.family ? `${WEAPON_FAMILIES[b.family].name}s`.replace('Staffs', 'Staves') : SHELF[b.slot] ?? ''; };
const baseArt = (id: string, size = 42) => <Art src={`items/${id}`} alt="" size={size} fallback={<Icon name={baseDef(id).slot} size={size * 0.7} />} />;

/** The steps of a forging, each a row of choices. */
function Steps({ s, plan, setPlan }: { s: GameState; plan: ForgePlan; setPlan: (p: ForgePlan) => void }) {
  const base = baseDef(plan.baseId);
  const level = skillLevel(s, 'smithing');
  const [more, setMore] = useState(false);
  const shut = forgeStages(base, !!plan.alloy).reduce((n, st) => n + st.choices.filter((c) => forgeChoiceBlocker(s, st.id, c)).length, 0);
  const choose = (id: ForgeStageId, value: string) => {
    const from = plan.legacyPurpose ? defaultForgePlan(s, plan.baseId, plan.alloy) : plan;
    const choices = { ...from.choices, [id]: value };
    setPlan({ ...from, choices, element: choices.temper === 'oil' && base.slot !== 'weapon' ? from.element ?? 'fire' : undefined });
  };
  return (
    <div className="forge-steps" aria-label="Forging steps">
      <b className="forge-steps-title">How to shape it <HelpTip tip={STAGES_TIP} /></b>
      {forgeStages(base, !!plan.alloy).filter((stage) => more || plan.choices[stage.id] || stage.choices.some((c) => !forgeChoiceBlocker(s, stage.id, c))).map((stage) => {
        const now = stage.choices.find((c) => c.id === plan.choices[stage.id]);
        return (
          <div key={stage.id} className="forge-step">
            <span>{stage.label}</span>
            <div>
              {stage.choices.filter((c) => more || !forgeChoiceBlocker(s, stage.id, c)).map((c) => {
                const locked = !!forgeChoiceBlocker(s, stage.id, c);
                const why = locked ? (level < c.level ? `Opens at level ${c.level}` : c.unlock ? `Forge ${c.unlock.count} pieces ${forgeUnlockText(c)} (${Math.min(c.unlock.count, forgeUnlockProgress(s, c))} so far)` : 'Locked') : '';
                return <button key={c.id} type="button" className={locked ? 'locked' : ''} aria-disabled={locked} aria-pressed={now?.id === c.id} title={why ? `${why}. ${c.effect}` : c.effect} onClick={() => !locked && choose(stage.id, c.id)}>{locked && <Icon name="lock" size={10} />} {c.name}</button>;
              })}
            </div>
            {now && <small>{now.effect}</small>}
            {more && stage.choices.filter((c) => c.id !== now?.id && forgeChoiceBlocker(s, stage.id, c)).map((c) => <small key={c.id}><b>{c.name}</b>: {level < c.level ? `level ${c.level}` : c.unlock ? `forge ${c.unlock.count} pieces ${forgeUnlockText(c)}, ${Math.min(c.unlock.count, forgeUnlockProgress(s, c))} so far` : 'locked'}. {c.effect}</small>)}
          </div>
        );
      })}
      {shut > 0 && <button type="button" className="forge-more" aria-expanded={more} onClick={() => setMore(!more)}><Icon name="lock" size={12} /> {more ? 'Hide locked steps' : `${shut} more to unlock`}</button>}
      {plan.choices.temper === 'oil' && base.slot !== 'weapon' && (
        <div className="forge-step"><span>Resist</span><div>{ELEMENTS.map((e) => <button key={e.id} type="button" aria-pressed={(plan.element ?? 'fire') === e.id} onClick={() => setPlan({ ...plan, legacyPurpose: undefined, element: e.id })}>{e.name}</button>)}</div></div>
      )}
    </div>
  );
}

/** Keep this design so it can be forged again and again, even while you're away. */
function SaveDesign({ s, plan, say }: { s: GameState; plan: ForgePlan; say: (text: string) => void }) {
  const [name, setName] = useState<string | null>(null);
  const full = s.forging.patterns.length >= forgePatternSlots(s);
  if (name === null) return <button type="button" className="btn" disabled={full || !!forgePlanBlocker(s, plan)} title={full ? 'No room for another design' : 'Forge it over and over, even while you are away'} onClick={() => setName('')}><Icon name="book" size={14} /> Save this design to repeat it</button>;
  return (
    <form className="lean-save" onSubmit={(e) => {
      e.preventDefault();
      const problem = game.act((st) => saveForgePattern(st, name, plan));
      say(problem ?? 'Saved. Start it from Saved designs.');
      if (!problem) setName(null);
    }}>
      <input className="input" autoFocus aria-label="Name" maxLength={60} placeholder={baseDef(plan.baseId).name} value={name} onChange={(e) => setName(e.target.value)} />
      <button type="submit" className="btn sm primary">Save</button>
      <button type="button" className="btn sm ghost" onClick={() => setName(null)}>Cancel</button>
    </form>
  );
}

function Alloys({ s, plan, setPlan }: { s: GameState; plan: ForgePlan; setPlan: (p: ForgePlan) => void }) {
  const ids = MASTER_ALLOYS.flatMap((d) => [d.id as string, ...(s.storage.bank[`living_${d.id}`] > 0 || plan.alloy === `living_${d.id}` ? [`living_${d.id}`] : [])]);
  return (
    <div className="forge-alloys" role="group" aria-label="Master alloy">
      {ids.map((id) => {
        const living = id.startsWith('living_');
        const def = MASTER_ALLOYS.find((d) => id.endsWith(d.id))!;
        const have = s.storage.bank[id] ?? 0;
        return (
          <button key={id} type="button" className={have ? '' : 'none'} aria-pressed={plan.alloy === id} title={`${def.signature}${living ? ', and a second random signature' : ''}`}
            onClick={() => setPlan({ ...plan, legacyPurpose: undefined, alloy: id, choices: { ...plan.choices, signature: skillLevel(s, 'smithing') >= 80 ? plan.choices.signature ?? 'amplified' : undefined } })}>
            <MatIcon id={id} size={40} /><b>{materialDef(id).name}</b><small className="num">{fmt(have)}</small>
          </button>
        );
      })}
    </div>
  );
}

function Journal({ s }: { s: GameState }) {
  return (
    <section className="forge-journal">
      <p>Try {FORGE_CHAPTER_SIZE} different designs in a chapter to finish it and forge better.</p>
      <div>
        {FORGE_CHAPTERS.map(([id, label]) => {
          const n = s.forging.book[id]?.length ?? 0;
          const art = forgeRecipes(true).find((a) => forgeChapter(baseDef(a.baseId!)) === id);
          return <article key={id} className={n >= FORGE_CHAPTER_SIZE ? 'done' : ''}>{art && baseArt(art.baseId!, 52)}<b>{label}</b><span className="forge-pips" title={`${n} of ${FORGE_CHAPTER_SIZE}`}>{Array.from({ length: FORGE_CHAPTER_SIZE }, (_, i) => <i key={i} className={i < n ? 'on' : ''} />)}</span></article>;
        })}
      </div>
      <p><b>{forgeChaptersCompleted(s)}/{FORGE_CHAPTERS.length}</b> chapters · <b>+{forgingSpeed(s)}%</b> speed · about <b>1 in {Math.round(1 / forgeSingingChance(s))}</b> pieces sing <HelpTip tip="Singing gear lets you choose +1 tier on every modifier, one more modifier, or +30% quality." /></p>
    </section>
  );
}

function Saved({ s, start }: { s: GameState; start: (p: ForgePlan, id: string) => void }) {
  if (!s.forging.patterns.length) return <div className="forge-empty"><Icon name="book" size={60} color="#caa777" stroke={1.2} /><b>No saved designs yet</b><p>Pick something to forge, then save its design. It repeats by itself, even while you're away.</p></div>;
  return (
    <div className="forge-saved">
      {s.forging.patterns.map((p) => {
        const blocker = forgeStartBlocker(s, p);
        const active = s.forging.active === p.id && s.action?.kind === 'skill';
        return (
          <article key={p.id} className={active ? 'on' : ''}>
            {baseArt(p.baseId, 64)}
            <b>{p.name}</b><small>{baseDef(p.baseId).name}{p.alloy && `, ${materialDef(p.alloy).name}`}</small>
            {active ? <button type="button" className="btn sm" onClick={() => game.act(stopAction)}>Stop</button> : <button type="button" className="btn sm primary" disabled={!!blocker} title={blocker ?? undefined} onClick={() => start(p, p.id)}>{blocker ?? 'Forge on repeat'}</button>}
            <button type="button" className="forge-bin" aria-label={`Remove ${p.name}`} title="Remove" onClick={() => game.act((st) => deleteForgePattern(st, p.id))}><Icon name="close" size={14} /></button>
          </article>
        );
      })}
      <p className="muted small num">{s.forging.patterns.length} of {forgePatternSlots(s)} kept</p>
    </div>
  );
}

/** Forging: gear hanging on the wall by kind; pick one, shape it, and click the anvil. */
export function ForgeBench({ go, catalysts }: { go?: (page: Page) => void; catalysts: ReactNode }) {
  const s = useGame();
  const level = skillLevel(s, 'smithing');
  const going = s.action?.kind === 'skill' ? s.action.actionId : undefined;
  const running = going ? forgeAction(s, going) : undefined;
  const supplies = recipesOf(s, 'smithing').filter((a) => !a.baseId && (a.id.startsWith('prep_craft_') || isLateCraft(a) || (a.id.includes('key') && !stationLockReason(s, 'map_device'))));
  const [supply, setSupply] = useState(() => supplies.find((a) => a.id === going) ?? supplies.find((a) => !workFor(s, a).blocker) ?? supplies[0]);
  const [plan, setPlan] = useState<ForgePlan>(() => (s.forging.running && !s.forging.running.alloy ? s.forging.running : quickStart(s, 'smithing')!.forge!.plan));
  const [masterPlan, setMasterPlan] = useState<ForgePlan>(() => (s.forging.running?.alloy ? s.forging.running : defaultForgePlan(s, forgeRecipes()[0].baseId!)));
  const [room, setRoom] = useState<Room>(() => (running && s.forging.running?.alloy ? 'master' : supplies.some((a) => a.id === going) ? 'supplies' : roomOf(plan.baseId)));
  const [note, say] = useState('');
  const [last, setLast] = useState<Item | null>(null);
  useGameEvent((e) => { if (e.t === 'loot' && running && e.item?.baseId === running.baseId && !e.hidden && !e.salvaged) setLast(e.item!); });

  const master = room === 'master';
  const mine = master ? masterPlan : plan;
  const change = master ? setMasterPlan : setPlan;
  const gate = (a: SkillAction) => (master ? Math.max(a.level, masterFormLevel(baseDef(a.baseId!))) : a.level);
  const list = (r: Room) => forgeRecipes(r === 'master').filter((a) => r === 'master' || roomOf(a.baseId!) === r).map((a) => ({ ...a, level: r === 'master' ? Math.max(a.level, masterFormLevel(baseDef(a.baseId!))) : a.level })).sort((a, b) => a.level - b.level);
  const lay = (baseId: string) => { change(defaultForgePlan(s, baseId, mine.alloy)); say(''); };
  const enter = (r: Room) => {
    setRoom(r);
    say('');
    if (r === 'master' || r === 'supplies' || r === 'saved' || r === 'book' || roomOf(plan.baseId) === r) return;
    const open = list(r).filter((a) => a.level <= level);
    const best = [...open].reverse().find((a) => !missingMaterials(s, a).length) ?? open.at(-1) ?? list(r)[0];
    setPlan(defaultForgePlan(s, best.baseId!));
  };
  const start = (p: ForgePlan, id?: string) => { setLast(null); say(game.act((st, ctx) => startStagedForge(st, ctx, p, id)) ?? ''); };

  const base = baseDef(mine.baseId);
  const action = forgeActionForPlan(mine) ?? forgeRecipes(true)[0];
  const gear = room !== 'supplies';
  const work: StageWork = gear
    ? { action, name: mine.alloy ? `${materialDef(mine.alloy).name} ${base.name}` : base.name, blocker: master && !mine.alloy ? 'Choose a master alloy' : forgePlanBlocker(s, mine) ?? forgeStartBlocker(s, mine), missing: missingMaterials(s, action), start: () => start(mine) }
    : workFor(s, supply);
  const odds = forgeRarityOdds(s, mine);
  const promise = forgePurpose(mine);
  const presets = master ? [] : forgePresetsFor(mine.baseId);
  const mastery = weaponMasteryId(action) ? action.mastery : undefined;
  const alloy = mine.alloy ? masterAlloyFor(mine.alloy) : undefined;
  const shelves = new Map<string, SkillAction[]>();
  if (gear && room !== 'saved' && room !== 'book') for (const a of list(room)) shelves.set(shelfOf(a), [...(shelves.get(shelfOf(a)) ?? []), a]);
  const runningKey = running ?? (going && supplies.some((a) => a.id === going) ? actionDef(going) : undefined);

  return (
    <>
      <Stage skill="smithing" go={go} work={room === 'saved' || room === 'book' ? null : work}>
        {last && <Tooltip content={<ItemTip item={last} state={s} />}><span className="forge-made" role="status" tabIndex={0}><ItemIcon item={last} size={44} /><span>Finished<b>{itemName(last)}</b></span></span></Tooltip>}
      </Stage>
      <div className="bench smithy">
        <PictureTabs label="What to forge" value={room} onChange={enter} tabs={[
          { id: 'weapons', label: 'Weapons', art: baseArt('rusted_sword'), tut: 'forge-weapons' },
          { id: 'shields', label: 'Shields', art: baseArt(list('shields')[0].baseId!) },
          { id: 'armour', label: 'Armour', art: baseArt(list('armour').find((a) => baseDef(a.baseId!).slot === 'body')!.baseId!) },
          { id: 'jewellery', label: 'Jewellery', art: baseArt(list('jewellery').find((a) => baseDef(a.baseId!).slot === 'ring')!.baseId!) },
          { id: 'supplies', label: 'Supplies', art: <MatIcon id="prep_copper_whetstone" size={38} /> },
          { id: 'master', label: 'Master forms', art: <MatIcon id="dragonsteel" size={38} />, note: level < 80 ? 'Level 80' : undefined },
          { id: 'saved', label: 'Saved designs', art: <Icon name="book" size={30} color="#e9c98f" />, note: `${s.forging.patterns.length}/${forgePatternSlots(s)}` },
          { id: 'book', label: 'Journal', art: <Icon name="trophy" size={30} color="#e9c98f" />, note: `${forgeChaptersCompleted(s)}/${FORGE_CHAPTERS.length}` },
        ]} />
        <ForgeRack includeSongs />
        {runningKey && (room === 'saved' || room === 'book') && <AnvilHammer recipe={runningKey} s={s} key={runningKey.id} />}
        {room === 'saved' ? <Saved s={s} start={start} /> : room === 'book' ? <Journal s={s} /> : (
          <div className="bench-body">
            {runningKey && <AnvilHammer recipe={runningKey} s={s} key={runningKey.id} />}
            <div className="bench-shelves">
              {master && <><h3 className="forge-pick-title">Pick an alloy</h3><Alloys s={s} plan={mine} setPlan={change} /></>}
              {gear ? <KindShelves shelves={shelves} picked={action.id}>{(label, recipes) => <RecipeShelf key={label} s={s} label={label} recipes={recipes} picked={action.id} onPick={(a) => lay(a.baseId!)} name={(a) => baseDef(a.baseId!).name} />}</KindShelves> : <>
                <RecipeShelf s={s} label={<>Before a fight <small className="shelf-hint">use them from the Inventory</small></>} counts recipes={supplies.filter((a) => a.id.startsWith('prep_craft_'))} picked={supply.id} onPick={setSupply} />
                <RecipeShelf s={s} label="Boss keys" counts recipes={supplies.filter((a) => !a.id.startsWith('prep_craft_') && !isLateCraft(a))} picked={supply.id} onPick={setSupply} />
                <LateShelf s={s} skill="smithing" picked={supply.id} onPick={setSupply} />
              </>}
            </div>
            {gear ? (
              <BenchCard s={s} a={{ ...action, level: gate(action) }} work={work} title={base.name}>
                <div className="forge-odds" title="How it comes out">{(['normal', 'magic', 'rare'] as const).filter((r) => odds[r] > 0).map((r) => <span key={r} className={`rarity-${r}`}><b className="num">{Math.round(odds[r] * 100)}%</b> {r}</span>)}</div>
                <EquipmentBasePreview base={base} />
                {alloy && <p className="bench-note">{MASTER_ALLOYS.find((d) => d.id === alloy.id)?.signature}{alloy.living && ', and a second random signature'}</p>}
                {presets.length > 0 && (
                  <div className="forge-step"><span>Promise</span><div>
                    <button type="button" aria-pressed={!mine.legacyPurpose} onClick={() => change(defaultForgePlan(s, mine.baseId))}>None</button>
                    {presets.map((p) => <button key={p.id} type="button" aria-pressed={mine.legacyPurpose === p.id} title={`Always has ${p.name.split(' · ')[0].toLowerCase()} bonuses`} onClick={() => change(forgePreset(p))}>{p.name.split(' · ')[0]}</button>)}
                  </div>{promise && <small>Always has {promise.guarantees.map((id) => id.replaceAll('_', ' ')).join(' and ')}</small>}</div>
                )}
                {!mine.legacyPurpose && <Steps s={s} plan={mine} setPlan={change} />}
                {master && mastery && (masteryLevel(s, mastery.id) < WEAPON_SIGNATURE_MASTERY
                  ? <p className="muted small">One more signature at {mastery.name} {WEAPON_SIGNATURE_MASTERY}</p>
                  : alloy && <div className="bench-note"><b>And one of these</b>{WEAPON_ALLOY_SIGNATURES[alloy.id].map((x) => <div key={x.name}>{weaponAlloySignatureText(x)}</div>)}</div>)}
                <SaveDesign key={mine.baseId} s={s} plan={mine} say={say} />
                {note && <p className="bench-note" role="status">{note}</p>}
              </BenchCard>
            ) : <BenchCard s={s} a={supply} work={work} title={supply.name}>{materialDef(Object.keys(supply.outputs ?? supply.protectedOutputs ?? {})[0])?.desc && <p className="bench-note">{materialDef(Object.keys(supply.outputs ?? supply.protectedOutputs ?? {})[0]).desc}</p>}</BenchCard>}
          </div>
        )}
        <div className="forge-foot"><UseBarGrade label="Bars to spend first" /></div>
        {catalysts}
      </div>
    </>
  );
}
