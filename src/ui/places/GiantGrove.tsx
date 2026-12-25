import { useState, type CSSProperties } from 'react';
import { collectibleFor } from '../../data/collectibles';
import { materialDef } from '../../data/materials';
import { actionDef } from '../../data/skills';
import { GIANT_PARTS, LODGE, PART_NAMES, SIZE_NAMES, TROPHY_WALL, WOODS, woodDef } from '../../data/woodcutting';
import { masteryLevel } from '../../engine/skillingMastery';
import { startSkillAction } from '../../engine/skills';
import type { Giant, GiantPart, GameState } from '../../engine/types';
import {
  chooseRegion, familiarityMult, felledIn, fellingTime, giantName, isGiantActionId, isLegend, lodgeBlocker, lodgeTierOf, moveOn,
  nextPart, partWorkable, quirkChanceMult, setGiantPart, targetRegion, totalHp, totalMaxHp, woodcuttingLevel, worldTreeReady,
} from '../../engine/woodcutting';
import { game, useGame } from '../../game';
import CORE_ART from '../../assets/items/pixel/a-275.png';
import { TREE_ART } from '../assets';
import { Badge, fmt, fmtTime, MatIcon } from '../components/common';
import { LodgeTab, QuirkChips, yieldWords } from '../components/GiantView';
import { Icon } from '../components/Icon';
import { SkillMinigame } from '../components/SkillMinigame';
import { SplitIdle } from '../components/SplitLog';
import type { Page } from '../Layout';
import { PictureTabs } from './Bench';
import { Stage, type StageWork } from './Stage';
import './giant-grove.css';

/** What each part drops. */
const PART_DROPS: Record<GiantPart, { mat: (wood: string) => string; gives: string }> = {
  crown: { mat: (w) => `${w}_resin`, gives: 'Resin' },
  limbs: { mat: (w) => `${w}_log`, gives: 'Logs' },
  trunk: { mat: (w) => `${w}_log`, gives: 'Fells the tree' },
  heart: { mat: () => 'heartwood_fragment', gives: 'Heartwood' },
};

/** The part being cut: null while the engine picks one, undefined when not felling at all. */
function runningPart(s: GameState): GiantPart | null | undefined {
  const a = s.action;
  return a?.kind === 'skill' && isGiantActionId(a.actionId) ? a.part ?? null : undefined;
}

/** Fell the current giant, working a part (or the next one in the order). */
function fell(part?: GiantPart) {
  game.act((st, ctx) => {
    const g = st.giant.current;
    if (!g) return 'No giant standing';
    if (runningPart(st) === undefined) {
      const err = startSkillAction(st, ctx, `giant_${g.region}`);
      if (err) return err;
    }
    const target = part ?? nextPart(st, g);
    return target ? setGiantPart(st, target) : null;
  });
}

/** A part of the tree, labelled where it grows. Click it to chop there. */
function PartTag({ g, p, active, locked }: { g: Giant; p: GiantPart; active: boolean; locked: boolean }) {
  const part = g.parts[p];
  const drop = PART_DROPS[p];
  const gone = part.max === 0;
  const shut = p === 'heart' && !g.fallen;
  const done = !gone && part.hp <= 0;
  const got = yieldWords(g.yields[p]);
  return (
    <button type="button" data-tut={p === 'trunk' ? 'giant-trunk' : undefined} className={`part-tag ${p} ${active ? 'active' : ''} ${done || gone ? 'done' : ''} ${shut ? 'shut' : ''}`} disabled={gone || locked || !partWorkable(g, p)} onClick={() => fell(p)}
      title={gone ? 'Lightning took this tree’s crown' : shut ? 'Opens once the tree is down' : p === 'trunk' && !g.fallen ? 'Cut through it and the tree falls. Whatever is left on the Crown and Limbs breaks into splinters.' : got ? `Got ${got}` : undefined}>
      <MatIcon id={drop.mat(g.region)} size={34} />
      <b>{PART_NAMES[p]}</b>
      <small className="num">{gone ? 'Struck off' : shut ? 'After it falls' : done ? 'Done' : active ? `${fmt(part.hp)} cuts left` : drop.gives}</small>
      <u><s style={{ width: `${part.max ? (part.hp / part.max) * 100 : 0}%` }} /></u>
    </button>
  );
}

/** The woods, each as its own tree. */
function Woods({ s }: { s: GameState }) {
  const level = woodcuttingLevel(s);
  const at = s.giant.current?.worldTree ? null : s.giant.current?.region ?? targetRegion(s);
  const next = targetRegion(s);
  return (
    <nav className="woods-row" aria-label="Choose which woods to cut in">
      {WOODS.map((w) => {
        const open = level >= w.level;
        const n = felledIn(s, w.id);
        const bonus = Math.round((familiarityMult(s, w.id) - 1) * 100);
        const waiting = s.giant.waiting?.[w.id];
        const find = collectibleFor('woodcutting', w.id);
        const found = !!find && s.collectibles.includes(find.id);
        return (
          <button key={w.id} type="button" className={open ? '' : 'shut'} style={{ '--wood-c': w.color } as CSSProperties} disabled={!open || (at === w.id && next === w.id)} aria-pressed={at === w.id}
            title={open ? `${fmt(n)} giants felled here${bonus > 0 ? `, so special giants are ${bonus}% more common` : ''}.${found ? ` Found here: ${find!.name}.` : ''}` : `Opens at Woodcutting level ${w.level}`}
            onClick={() => game.act((st, ctx) => chooseRegion(st, ctx, w.id))}>
            <img src={TREE_ART[w.id] ?? TREE_ART.ash} alt="" draggable={false} />
            <b>{w.region}</b>
            <small className="num">{!open ? <><Icon name="lock" size={12} /> Level {w.level}</> : at === w.id ? 'You are here' : next === w.id && at ? 'Next' : waiting ? 'Tree waiting' : `Mastery ${masteryLevel(s, `task.giant_${w.id}`)}`}</small>
          </button>
        );
      })}
    </nav>
  );
}

function Forest({ s, g }: { s: GameState; g: Giant }) {
  const running = runningPart(s) !== undefined;
  const total: Record<string, number> = {};
  for (const p of GIANT_PARTS) for (const [id, n] of Object.entries(g.yields[p])) total[id] = (total[id] ?? 0) + n;
  if (g.splinters) total.splinters = g.splinters;
  const got = Object.entries(total).filter(([, n]) => n > 0);
  const w = woodDef(g.region);
  const spec = actionDef(`giant_${g.region}`).mastery;
  const level = spec ? masteryLevel(s, spec.id) : 0;
  const special = Math.round((quirkChanceMult(s, g.region) - 1) * 100);
  return (
    <>
      <Woods s={s} />
      <div className="grove-floor">
        <section className="chop-block" data-tut="chopping-block" aria-label="Chopping block">
          {running ? <SkillMinigame skill="woodcutting" /> : <><SplitIdle /><p><b>Split logs evenly</b> to chop faster. They land here while you work.</p></>}
        </section>
        <section className="cart" aria-label="From this tree">
          <h3>From this tree</h3>
          {got.length ? <ul>{got.map(([id, n]) => <li key={id}><MatIcon id={id} size={46} /><b className="num">{fmt(n)}</b><span>{materialDef(id).name}</span></li>)}</ul> : <p>Nothing on the cart yet</p>}
        </section>
      </div>
      {spec && <section className="rings" style={{ '--wood-c': w.color } as CSSProperties} aria-label={`${w.region} mastery`}>
        <div className="tree-ring"><b className="num">{level}</b><small>of 100</small></div>
        <div><h3>{w.region} mastery {special > 0 && <small>Special trees {special}% more common</small>}</h3>
          <ol>{spec.milestones.map((m) => <li key={m.id} className={level >= m.level ? 'got' : ''} title={m.desc}><b className="num">{m.level}</b><span><strong>{m.name}</strong>{m.desc}</span></li>)}</ol></div>
      </section>}
    </>
  );
}

/** Woodcutting: the tree you're felling stands in the middle of the page, and you click the part you want. */
export function GiantGrove({ go }: { go?: (page: Page) => void }) {
  const s = useGame();
  const [room, setRoom] = useState<'forest' | 'lodge'>('forest');
  const g = s.giant.current;
  const active = runningPart(s);
  const w = g && woodDef(g.region);
  const locked = !!w && woodcuttingLevel(s) < w.level;
  const max = g ? totalMaxHp(g) : 0;
  const work: StageWork | undefined = g && w ? {
    action: actionDef(`giant_${g.region}`), blocker: locked ? `Requires Woodcutting level ${w.level}` : null, start: () => fell(), name: giantName(g), art: <MatIcon id={`${g.region}_log`} size={44} />,
  } : undefined;
  const upgrades = [...LODGE, TROPHY_WALL];
  const canBuild = upgrades.some((d) => !lodgeBlocker(s, d.id)) || worldTreeReady(s, Date.now());
  return (
    <>
      <Stage skill="woodcutting" go={go} place="grove" work={work}>
        {g && w && (
          <div className={`big-tree ${g.fallen ? 'fallen' : ''} ${isLegend(g) ? 'legend' : ''}`} style={{ '--giant': w.color } as CSSProperties} role="group" aria-label={`${giantName(g)}, ${g.fallen ? 'down' : 'standing'}`}>
            <img src={TREE_ART[g.region] ?? TREE_ART.ash} alt="" className="giant-tree" draggable={false} />
            {g.fallen && <div className={`giant-core ${g.parts.heart.hp <= 0 ? 'spent' : ''}`} style={{ '--core-art': `url("${CORE_ART}")` } as CSSProperties} aria-hidden="true"><span className="giant-core-glow" /><img src={CORE_ART} alt="" draggable={false} /><span className="giant-core-tint" /><span className="giant-core-eye" /></div>}
            {GIANT_PARTS.map((p) => <PartTag key={p} g={g} p={p} active={active === p} locked={locked} />)}
            <div className="giant-about">
              <span><Badge>{SIZE_NAMES[g.size]}</Badge>{isLegend(g) && <Badge tone="gold">Legend</Badge>}<QuirkChips g={g} /></span>
              <b className="num">{max ? Math.round((1 - totalHp(g) / max) * 100) : 100}% felled</b>
              <small className="num">{fmtTime(fellingTime(g))} to go</small>
              {g.fallen && <button type="button" className="btn primary" title="Leave whatever is left and start on a new tree" onClick={() => game.act((st, ctx) => moveOn(st, ctx))}>Next tree</button>}
            </div>
          </div>
        )}
      </Stage>
      <div className="bench grove">
        <PictureTabs label="Woodcutting" value={room} onChange={setRoom} tabs={[
          { id: 'forest', label: 'The woods', art: <img src={TREE_ART[g?.region ?? 'ash'] ?? TREE_ART.ash} alt="" />, note: g ? giantName(g) : undefined },
          { id: 'lodge', label: 'Lodge', art: <Icon name="home" size={30} color="#e9c98f" />, note: `${upgrades.reduce((n, d) => n + lodgeTierOf(s, d.id), 0)} of ${upgrades.reduce((n, d) => n + d.tiers.length, 0)} built`, alert: canBuild, tut: 'skill-tab-lodge' },
        ]} />
        {room === 'lodge' ? <LodgeTab s={s} /> : g ? <Forest s={s} g={g} /> : <Woods s={s} />}
      </div>
    </>
  );
}
