import { useCallback, useState, type CSSProperties, type ReactNode } from 'react';
import { mapIcon } from '../components/mapIcon';
import { infusionDef } from '../../data/alchemy';
import { baseDef } from '../../data/bases';
import { isMaterial, materialDef } from '../../data/materials';
import { actionDef, SKILLS, type SkillAction } from '../../data/skills';
import { forgeAction } from '../../engine/forging';
import { missingMaterials, quickStart, startQuick, type MissingMaterial } from '../../engine/quickStart';
import { actionBlocker, actionIntervalMs, skillLevel, startSkillAction, stopAction } from '../../engine/skills';
import { deriveStats } from '../../engine/stats';
import type { GameEvent, GameState, SkillId } from '../../engine/types';
import { giantName } from '../../engine/woodcutting';
import { maxLevelOf, progressOf, xpToReach } from '../../engine/xp';
import { game, useGame, useGameEvent } from '../../game';
import { FLASK_ART } from '../itemArt';
import type { Page } from '../Layout';
import { Art, fmt, fmtTime, GameIcon, MatIcon } from '../components/common';
import { AlchemyHeroDock, ArchaeologyHeroDock, ForgingHeroDock, TailoringHeroDock, WoodcuttingHeroDock } from '../components/SkillStationHeroes';
import { AstrologyHeroDock } from '../components/AstrologyHero';
import { CartographyStocks } from '../components/CartographyBoard';
import { ForagingHeroDock } from '../components/ForagingHero';
import { Icon } from '../components/Icon';
import { LapidaryMaterials } from '../components/LapidaryBench';
import { MiningHeroDock } from '../components/MiningHero';
import { resolveMaterialSource } from '../components/projectHelpers';
import { SawmillHeroDock } from '../components/SawmillHero';
import { SmeltingHeroDock } from '../components/SmeltingHero';
import { WoodcraftingHeroDock } from '../components/WoodcraftingHero';
import { placeArt, type Place } from './art';
import { ThievingStores } from './Underworld';
import './stage.css';

/** Where each skill happens, and what you call doing it. */
const SCENE: Partial<Record<SkillId, { place: Place; verb: string; doing: string }>> = {
  mining: { place: 'mining', verb: 'Mine', doing: 'Mining' },
  woodcutting: { place: 'woodcutting', verb: 'Chop', doing: 'Chopping' },
  harvesting: { place: 'harvesting', verb: 'Forage', doing: 'Foraging' },
  thieving: { place: 'thieving', verb: 'Pickpocket', doing: 'Pickpocketing' },
  archaeology: { place: 'archaeology', verb: 'Dig', doing: 'Digging' },
  astrology: { place: 'observatory', verb: 'Research', doing: 'Researching' },
  fishing: { place: 'fishing', verb: 'Fish', doing: 'Fishing' },
  smelting: { place: 'smelting', verb: 'Smelt', doing: 'Smelting' },
  smithing: { place: 'smithing', verb: 'Forge', doing: 'Forging' },
  sawmilling: { place: 'sawmilling', verb: 'Saw', doing: 'Sawing' },
  woodcrafting: { place: 'woodcrafting', verb: 'Carve', doing: 'Carving' },
  tailoring: { place: 'tailoring', verb: 'Sew', doing: 'Sewing' },
  alchemy: { place: 'alchemy', verb: 'Brew', doing: 'Brewing' },
  gemcutting: { place: 'gemcutting', verb: 'Cut', doing: 'Cutting' },
  cartography: { place: 'cartography', verb: 'Draft', doing: 'Drafting' },
};

/** Skills that left the game keep a scene, so their old rewards still have somewhere to live. */
const RETIRED: Partial<Record<SkillId, { place: Place }>> = {
  agility: { place: 'dig_cutting' },
  runecarving: { place: 'shrine' },
  cooking: { place: 'hideout' },
};

export const scenePlace = (skill: SkillId): Place | undefined => SCENE[skill]?.place;

/** Special verbs for the odd recipe that isn't the skill's usual work. */
export function wordsFor(a: SkillAction): { verb: string; doing: string } {
  if (a.id.startsWith('weave_')) return { verb: 'Weave', doing: 'Weaving' };
  if (a.id.startsWith('tan_')) return { verb: 'Tan', doing: 'Tanning' };
  if (a.id.startsWith('watch_')) return { verb: 'Watch', doing: 'Watching' };
  if (a.id.startsWith('sift_')) return { verb: 'Sift', doing: 'Sifting' };
  if (a.id.startsWith('restore_')) return { verb: 'Mend', doing: 'Mending' };
  if (a.id === 'delve_push') return { verb: 'Dig deeper', doing: 'Digging deeper' };
  return SCENE[a.skill] ?? { verb: 'Start', doing: 'Working' };
}

export function actionName(s: GameState, a: SkillAction): string {
  if (a.id === 'delve_push') return `Depth ${s.delve.deepest + 1}`;
  if (a.skill === 'mining') return `Depth ${s.action?.kind === 'skill' && s.action.actionId.startsWith('delve') ? s.action.delveLayer ?? s.delve.deepest : s.delve.deepest}`;
  if (a.id.startsWith('giant_') && s.giant.current) return giantName(s.giant.current);
  if (a.id === 'brew_infusion' && s.alchemy.queue[0]) return `${infusionDef(s.alchemy.queue[0].infusion)?.name} infusion`;
  if (a.baseId) return baseDef(a.baseId).name;
  return a.name.replace(/^(Smelt|Cut|Weave|Tan|Research|Watch|Saw|Refine|Make|Sift|Restore) (the )?/, '');
}

export function ActionArt({ a, size = 48 }: { a: SkillAction; size?: number }) {
  const out = Object.keys(a.protectedOutputs ?? a.outputs ?? {})[0];
  const flask = a.flaskId ? FLASK_ART[a.flaskId] : undefined;
  if (flask) return <img src={flask} width={size} height={size} alt="" draggable={false} style={{ imageRendering: 'pixelated', objectFit: 'contain' }} />;
  if (a.baseId) return <Art src={`items/${a.baseId}`} alt="" size={size} fallback={<Icon name={baseDef(a.baseId).slot} size={size * 0.7} />} />;
  if (out) return <MatIcon id={out} size={size} />;
  return <GameIcon name={a.skill} size={size * 0.75} color={SKILLS[a.skill].color} />;
}

/** What a click on the scene does, when the page's own bench has something else laid out. */
export interface StageWork {
  action: SkillAction;
  blocker: string | null;
  start: () => void;
  /** full cost, where the bench adds to the recipe */
  missing?: MissingMaterial[];
  name?: string;
  art?: ReactNode;
  /** the same recipe is running but for something else, like another infusion */
  other?: boolean;
  /** how to make a missing thing at this same bench */
  make?: (id: string) => (() => void) | undefined;
}

/** Work for any recipe that starts the plain way. */
export function workFor(s: GameState, action: SkillAction): StageWork {
  return { action, blocker: actionBlocker(s, action), missing: missingMaterials(s, action), start: () => { game.act((st, ctx) => startSkillAction(st, ctx, action.id)); } };
}

function Stores({ s, skill, work }: { s: GameState; skill: SkillId; work?: StageWork | null }) {
  switch (skill) {
    case 'mining': return <MiningHeroDock s={s} />;
    case 'woodcutting': return <WoodcuttingHeroDock s={s} />;
    case 'thieving': return <ThievingStores s={s} />;
    case 'harvesting': return <ForagingHeroDock s={s} />;
    case 'archaeology': return <ArchaeologyHeroDock s={s} />;
    case 'astrology': return <AstrologyHeroDock s={s} />;
    case 'smelting': return <SmeltingHeroDock s={s} />;
    case 'smithing': return <ForgingHeroDock s={s} needs={work?.action.inputs} />;
    case 'sawmilling': return <SawmillHeroDock s={s} />;
    case 'woodcrafting': return <WoodcraftingHeroDock s={s} />;
    case 'tailoring': return <TailoringHeroDock s={s} />;
    case 'alchemy': return <AlchemyHeroDock s={s} />;
    case 'gemcutting': return <LapidaryMaterials s={s} />;
    case 'cartography': return <CartographyStocks s={s} />;
    default: return null;
  }
}

/** The skill's name and level, painted straight on the scene. */
export function StageTitle({ skill, title }: { skill: SkillId; title?: string }) {
  const s = useGame();
  const level = skillLevel(s, skill);
  const xp = s.skills[skill];
  const maxed = level >= maxLevelOf(skill);
  const rate = game.xpPerHour(skill);
  return (
    <div className="stage-title">
      <h1>{title ?? SKILLS[skill].name}</h1>
      <div className="stage-level" title={`${fmt(xp)} XP in all${maxed ? '' : `, ${fmt(xpToReach(skill, level + 1) - xp)} XP to level ${level + 1}`}`}>
        <b className="num">{level}</b>
        <span className="stage-xp" role="progressbar" aria-label={`${SKILLS[skill].name} experience`} aria-valuenow={Math.round((maxed ? 1 : progressOf(skill, xp)) * 100)}><i style={{ width: `${(maxed ? 1 : progressOf(skill, xp)) * 100}%` }} /></span>
        <small className="num">{maxed ? 'Max level' : `${fmt(xpToReach(skill, level + 1) - xp)} XP to ${level + 1}`}{rate > 0 && ` · ${fmt(rate)}/h`}</small>
      </div>
    </div>
  );
}

/** What's short, as pictures. Click one to go where it comes from. */
function Missing({ list, skill, go, make }: { list: MissingMaterial[]; skill: SkillId; go?: (page: Page) => void; make?: StageWork['make'] }) {
  return (
    <span className="stage-missing">
      {list.map((m) => {
        const map = m.id.startsWith('map_t') && !isMaterial(m.id);
        const name = map ? `Tier ${m.id.slice(5)} maps` : materialDef(m.id).name;
        const source = map ? undefined : resolveMaterialSource(m.id);
        const here = make?.(m.id);
        const away = source && go && source.skill !== skill && source.skill !== 'combat';
        const act = here ?? (away ? () => go(source.skill) : undefined);
        const body = <>{map ? <img src={mapIcon(m.id)} alt="" width={26} height={26} /> : <MatIcon id={m.id} size={26} />}<span>{name}<b className="num">{fmt(m.have)} / {fmt(m.need)}</b></span>{here ? <em>Make it ›</em> : away && <em>Go to {SKILLS[source.skill].name} ›</em>}</>;
        return act
          ? <button type="button" key={m.id} onClick={act}>{body}</button>
          : <span key={m.id}>{body}</span>;
      })}
    </span>
  );
}

/**
 * The top of a skill's page: the place it happens. The thing in the middle of the picture is what you click to start;
 * it carries a label with what you'll make, and shows its progress and a Stop button once it's going.
 */
export function Stage({ skill, go, work, children, title, place }: { /** another scene than the skill's own */ place?: Place; skill: SkillId; go?: (page: Page) => void; /** null when the page is showing something there is nothing to make in */ work?: StageWork | null; children?: ReactNode; title?: string }) {
  const s = useGame();
  const scene = SCENE[skill];
  const active = s.action?.kind === 'skill' ? s.action : null;
  const activeDef = active ? forgeAction(s, active.actionId) ?? actionDef(active.actionId) : null;
  const running = active && activeDef?.skill === skill ? activeDef : null;
  const [pops, setPops] = useState<{ key: number; id: string; n: number }[]>([]);
  useGameEvent(useCallback((e: GameEvent) => {
    if (e.t !== 'produce' || e.skill !== skill) return;
    const key = Math.random();
    const [id, n] = Object.entries(e.outputs)[0] ?? [];
    if (!id || !isMaterial(id)) return;
    setPops((p) => [...p.slice(-4), { key, id, n }]);
    setTimeout(() => setPops((p) => p.filter((x) => x.key !== key)), 1300);
  }, [skill]));

  const quick = work !== undefined || SKILLS[skill].soon ? null : quickStart(s, skill);
  const offer: StageWork | null = work ?? (quick && { action: quick.action, blocker: quick.blocker, missing: quick.missing, start: () => { game.act((st, ctx) => startQuick(st, ctx, skill)); } });
  const d = deriveStats(s);
  /** something else is laid out while this runs: a click swaps to it */
  const swap = !!running && !!work && (work.action.id !== running.id || !!work.other);
  const showing = running && !swap ? running : offer?.action;
  const interval = running ? actionIntervalMs(s, running, d) : 0;
  const progress = running && active ? Math.min(1, active.progress / interval) : 0;
  const words = showing && wordsFor(showing);
  const blocked = !running || swap ? offer?.blocker : null;
  const name = showing && (running && !swap ? actionName(s, showing) : offer?.name ?? actionName(s, showing));

  return (
    <section className={`stage at-${skill} ${swap ? 'swap' : running ? 'running' : ''} ${blocked ? 'blocked' : ''}`} style={{ '--skill': SKILLS[skill].color, backgroundImage: scene && `url(${placeArt(place ?? scene.place)})` } as CSSProperties} aria-label={SKILLS[skill].name}>
      <StageTitle skill={skill} title={title} />
      <div className="stage-stores"><Stores s={s} skill={skill} work={work} /></div>
      {showing && words && (
        <div className="stage-work">
          <button type="button" className="stage-thing" data-tut={`start-${skill}`} disabled={!!blocked}
            aria-label={running && !swap ? `Stop ${words.doing.toLowerCase()} ${name}` : `${words.verb} ${name}`}
            onClick={() => (running && !swap ? game.act(stopAction) : offer?.start())}>
            <span className="stage-glow" aria-hidden="true" />
            <span className="stage-plate" style={{ '--p': `${progress * 360}deg` } as CSSProperties}>
              <span className="stage-art">{offer?.art && (!running || swap || work) ? offer.art : <ActionArt a={showing} size={44} />}</span>
              <span className="stage-words">
                <b>{running && !swap ? words.doing : words.verb}</b>
                <span>{name}</span>
              </span>
              <small className="num">{running && !swap ? 'Stop' : fmtTime(actionIntervalMs(s, showing, d))}</small>
            </span>
          </button>
          {blocked && !!offer?.missing?.length && /^(Requires|Choose|Select|Opens|.* unlocks)/.test(blocked) && <span className="stage-why">{blocked}</span>}
          {blocked && (offer?.missing?.length ? <Missing list={offer.missing} skill={skill} go={go} make={offer.make} /> : <span className="stage-why">{blocked}</span>)}
          {swap && running && <span className="stage-also">{wordsFor(running).doing} {actionName(s, running)}<i><i style={{ width: `${progress * 100}%` }} /></i><button type="button" onClick={() => game.act(stopAction)}>Stop</button></span>}
          {pops.map((p) => <span key={p.key} className="stage-pop" aria-hidden="true"><MatIcon id={p.id} size={30} /><b className="num">+{fmt(p.n)}</b></span>)}
        </div>
      )}
      {children}
    </section>
  );
}

/** The same scene with nothing to do in it yet: a skill that hasn't opened. */
export function ShutStage({ skill, children }: { skill: SkillId; children: ReactNode }) {
  const scene = SCENE[skill] ?? RETIRED[skill];
  return (
    <section className={`stage shut at-${skill}`} style={{ '--skill': SKILLS[skill].color, backgroundImage: scene && `url(${placeArt(scene.place)})` } as CSSProperties} aria-label={SKILLS[skill].name}>
      <div className="stage-title"><h1>{SKILLS[skill].name}</h1></div>
      <div className="stage-closed">{children}</div>
    </section>
  );
}
