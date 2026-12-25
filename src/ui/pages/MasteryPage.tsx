import { useState, type CSSProperties } from 'react';
import { baseDef, WEAPON_FAMILIES } from '../../data/bases';
import { materialDef } from '../../data/materials';
import { MASTERWORK_RANKS, MASTERWORKS, MASTERY_UNLOCK, type MasterworkPerk, type MasterworkRank, type ProfessionProject } from '../../data/professionProjects';
import { SKILLS } from '../../data/skills';
import { recipeMaterialCount } from '../../engine/bank';
import { cancelProject, isRetiredRun, MASTERY_SKILLS, masterySkillsReady, masteryUnlocked, professionAccessReason, projectPreview, resumeProject, startProject } from '../../engine/professions';
import { skillLevel } from '../../engine/skills';
import type { GameState, SkillId } from '../../engine/types';
import { game, useGame } from '../../game';
import { fmt, fmtTime, GameIcon, MatIcon } from '../components/common';
import { Icon } from '../components/Icon';
import { UseBarGrade } from '../components/FurnaceView';
import { resolveMaterialSource } from '../components/projectHelpers';
import { ITEM_ART } from '../itemArt';
import type { Page } from '../Layout';
import { placeArt } from '../places/art';
import './mastery.css';

const RANKS: MasterworkRank[] = ['adept', 'master', 'grandmaster'];

const PERK_TEXT: Record<MasterworkPerk, { name: string; text: string; icon: string }> = {
  voidSlot: { name: 'Void Slot', text: 'A seventh modifier, also Tier 1', icon: 'plus' },
  doomImplicit: { name: 'Doom Implicit', text: 'Carries one Doom Implicit', icon: 'skull' },
  doomTier: { name: 'Doom Tier', text: 'One modifier 30% stronger than Tier 1', icon: 'bolt' },
};


function slotName(baseId: string): string {
  const b = baseDef(baseId);
  if (b.family) return `${b.twoHanded ? 'Two-handed ' : ''}${WEAPON_FAMILIES[b.family].name}`;
  return { offhand: 'Shield', body: 'Body Armour', helmet: 'Helmet', gloves: 'Gloves', boots: 'Boots', ring: 'Ring', amulet: 'Amulet', belt: 'Belt', weapon: 'Weapon' }[b.slot] ?? b.slot;
}

function baseOf(p: ProfessionProject) {
  return baseDef(p.reward.category === 'equipment' ? p.reward.baseId : '');
}

function perksOf(p: ProfessionProject): MasterworkPerk[] {
  return p.reward.category === 'equipment' ? p.reward.perks ?? [] : [];
}

/** How much of the recipe's materials you hold, 0–1, each input counted up to what it needs. */
function stockShare(s: GameState, p: ProfessionProject): number {
  const parts = Object.entries(p.inputs).map(([id, n]) => Math.min(1, recipeMaterialCount(s.storage.bank, id) / n));
  return parts.reduce((a, b) => a + b, 0) / parts.length;
}

function skillsMet(s: GameState, p: ProfessionProject): boolean {
  return Object.entries(p.skillLevels ?? {}).every(([id, lvl]) => skillLevel(s, id as SkillId) >= (lvl ?? 0));
}

function ItemArt({ baseId, size }: { baseId: string; size: number }) {
  const url = ITEM_ART[baseId];
  if (url) return <img className="mw-art" src={url} alt="" width={size} height={size} draggable={false} />;
  return <GameIcon name={baseDef(baseId).slot} size={size * 0.6} />;
}

const RANK_COLOR: Record<MasterworkRank, string> = { adept: '#e0a050', master: '#a9c4e8', grandmaster: '#c08cf0' };

/** The sealed hall: five lamps around the wheel, lit by life skills at level 25. */
function SealedHall({ s }: { s: GameState }) {
  const ready = masterySkillsReady(s);
  const rest = MASTERY_SKILLS.filter((x) => !ready.includes(x)).sort((a, b) => skillLevel(s, b) - skillLevel(s, a));
  const lamps = [...ready, ...rest].slice(0, MASTERY_UNLOCK.skills);
  return (
    <div className="mw-lamps">
      <h2><Icon name="lock" size={22} /> Raise {MASTERY_UNLOCK.skills} life skills to level {MASTERY_UNLOCK.level}</h2>
      <ul>{lamps.map((id) => { const level = skillLevel(s, id); const lit = level >= MASTERY_UNLOCK.level; return <li key={id} className={lit ? 'lit' : ''} style={{ '--p': `${Math.min(1, level / MASTERY_UNLOCK.level) * 100}%` } as CSSProperties}><span><GameIcon name={id} size={30} color={lit ? '#2a1a08' : SKILLS[id].color} /></span><b>{SKILLS[id].name}</b><small className="num">{level} / {MASTERY_UNLOCK.level}</small></li>; })}</ul>
    </div>
  );
}

/** A masterwork on its plinth, under its rank's banner. */
function Plinth({ p, s, selected, sealed, onPick }: { p: ProfessionProject; s: GameState; selected: boolean; sealed: boolean; onPick: () => void }) {
  const share = stockShare(s, p);
  const able = skillsMet(s, p) && !professionAccessReason(s, p);
  const ready = !projectPreview(s, p.id).reason;
  const made = s.professionProgress.projects[p.id]?.completed ?? 0;
  const running = s.professionProgress.activeProject?.project.id === p.id;
  return (
    <button type="button" className={`mw-plinth ${ready ? 'ready' : ''} ${sealed ? 'sealed' : ''}`} disabled={sealed} onClick={onPick} aria-pressed={selected}>
      <span className="mw-plinth-glass"><ItemArt baseId={baseOf(p).id} size={84} />{made > 0 && <i title={`Made ${made} times`}>★ {made}</i>}</span>
      <b>{p.name}</b>
      {!sealed && <small className="num">{running ? 'Being made' : ready ? 'Ready to make' : !able ? <><Icon name="lock" size={12} /> Skills needed</> : `${Math.round(share * 100)}% gathered`}</small>}
      {!sealed && <u><s style={{ width: `${share * 100}%` }} /></u>}
    </button>
  );
}

/** What the chosen one is, and everything that goes into it. */
function MasterworkCard({ p, s, go }: { p: ProfessionProject; s: GameState; go: (page: Page) => void }) {
  const base = baseOf(p);
  const perks = perksOf(p);
  const defence = [base.armour && `${base.armour} Armour`, base.evasion && `${base.evasion} Evasion`, base.energyShield && `${base.energyShield} Energy Shield`].filter(Boolean).join(', ');
  return (
    <section className="mw-bench" aria-label={p.name}>
      <div className="mw-what">
        <h2>{p.name}</h2>
        <p>{MASTERWORK_RANKS[p.rank ?? 'adept'].name} {slotName(base.id).toLowerCase()}, level {base.reqLevel}</p>
        <ul>
          <li>{base.phys ? `${base.phys[0]}–${base.phys[1]} Physical Damage, ${base.crit}% crit` : defence || 'Item level 86'}</li>
          {(base.implicits ?? []).filter((i) => i.text).map((i) => <li key={i.text}>{i.text}</li>)}
        </ul>
        <div className="mw-t1" title="Orbs keep it that way: every new modifier is Tier 1 too, and a Chaos Orb gives six. Item level 86."><b>T1</b> Six modifiers, all top tier</div>
        {perks.map((x) => <div key={x} className="mw-perk"><Icon name={PERK_TEXT[x].icon} size={22} /><span><b>{PERK_TEXT[x].name}</b>{PERK_TEXT[x].text}</span></div>)}
      </div>
      <div className="mw-need">
        <ul className="mw-reqs">{Object.entries(p.skillLevels ?? {}).map(([id, need]) => {
          const skill = id as SkillId; const have = skillLevel(s, skill);
          return <li key={id}><button type="button" className={have >= (need ?? 0) ? 'ok' : ''} title={`${SKILLS[skill].name}: you are level ${have}`} onClick={() => go(skill)}><GameIcon name={skill} size={24} color={SKILLS[skill].color} /><b>{SKILLS[skill].name}</b><span className="num">{Math.min(have, need ?? 0)} / {need}</span></button></li>;
        })}</ul>
        <ul className="mw-mats">{Object.entries(p.inputs).map(([id, need]) => {
          const have = recipeMaterialCount(s.storage.bank, id);
          const source = resolveMaterialSource(id, p.sources);
          const jump = source && source.skill !== 'combat' ? source.skill : null;
          const inside = <><MatIcon id={id} size={52} /><b>{materialDef(id).name}</b><span className="num">{fmt(Math.min(have, need))} / {fmt(need)}</span><u><s style={{ width: `${Math.min(1, have / need) * 100}%` }} /></u>{source && <small>{jump ? `${SKILLS[jump].name} ›` : 'From bosses'}</small>}</>;
          return <li key={id} className={have >= need ? 'done' : ''}>{jump ? <button type="button" className="mw-mat-source" title={source!.label} onClick={() => go(jump)}>{inside}</button> : <div title={source?.label}>{inside}</div>}</li>;
        })}</ul>
        {Object.keys(p.inputs).some((id) => id.endsWith('_bar')) && <UseBarGrade label="Spend these bars first" />}
      </div>
    </section>
  );
}

/** Masterworks: a hall with the piece you've chosen in the light, and the rest on plinths by rank. Sealed until five life skills reach level 25. */
export function MasteryPage({ go }: { go: (page: Page) => void }) {
  const s = useGame();
  const unlocked = masteryUnlocked(s);
  const run = s.professionProgress.activeProject;
  const [picked, setPicked] = useState<string>(() => MASTERWORKS.find((p) => p.id === run?.project.id)?.id ?? MASTERWORKS[0].id);
  const chosen = MASTERWORKS.find((p) => p.id === picked) ?? MASTERWORKS[0];
  const made = MASTERWORKS.filter((p) => (s.professionProgress.projects[p.id]?.completed ?? 0) > 0).length;
  const reason = projectPreview(s, chosen.id).reason;
  const retired = !!run && isRetiredRun(run);
  const working = s.action?.kind === 'project';
  const shown = run && !retired ? MASTERWORKS.find((p) => p.id === run.project.id) ?? chosen : chosen;
  const status = !run ? '' : retired ? 'This recipe is gone. Take everything back.' : run.status === 'return' ? 'No room for it' : run.stopReason ?? (working ? 'Being made' : 'Paused');

  return (
    <div className="page mastery-page" style={{ '--skill': '#f0c46c' } as CSSProperties}>
      <section className={`stage at-mastery ${run && working ? 'running' : ''}`} style={{ backgroundImage: `url(${placeArt('mastery')})` }} aria-label="Masterworks">
        <div className="stage-title"><h1>Masterworks</h1><p>{unlocked ? `${made} of ${MASTERWORKS.length} made` : 'The finest gear there is'}</p></div>
        {!unlocked && !run ? <SealedHall s={s} /> : <>
          <div className="mw-light" key={shown.id} aria-hidden="true"><ItemArt baseId={baseOf(shown).id} size={150} /></div>
          <div className="stage-work">
            {run ? (
              <div className="mw-active"><span className="stage-plate"><span className="stage-words"><b>{run.project.name}</b><span>{status}</span></span>{!retired && <small className="num">{fmtTime(Math.max(0, run.project.durationMs - run.elapsedMs))} left</small>}{!retired && <i className="stage-progress" style={{ width: `${(run.elapsedMs / run.project.durationMs) * 100}%` }} />}</span>
                <span>{!retired && !working && run.status !== 'return' && <button type="button" className="btn primary" onClick={() => game.act((st) => resumeProject(st))}>Carry on</button>}
                  <button type="button" className="btn" onClick={() => game.act((st) => cancelProject(st))}>{run.status === 'return' ? 'Collect original base' : 'Cancel and take materials back'}</button></span></div>
            ) : (
              <button type="button" className="stage-thing" data-tut="mastery-begin" disabled={!!reason} onClick={() => game.act((st, ctx) => startProject(st, ctx, chosen.id, 1))}>
                <span className="stage-glow" aria-hidden="true" />
                <span className="stage-plate"><span className="stage-art"><GameIcon name="smithing" size={46} color="#ffd98f" /></span><span className="stage-words"><b>Make it</b><span>{chosen.name}</span></span><small className="num" title={`+${fmt(chosen.xp)} ${SKILLS[chosen.skill].name} XP`}>{fmtTime(chosen.durationMs)}</small></span>
              </button>
            )}
            {!run && reason && <span className="stage-why">{reason}</span>}
          </div>
        </>}
      </section>
      <div className="mw-hall">
        {RANKS.map((rank) => (
          <section key={rank} className="mw-rank" style={{ '--rank': RANK_COLOR[rank] } as CSSProperties}>
            <h3 title={MASTERWORK_RANKS[rank].blurb}>{MASTERWORK_RANKS[rank].name}</h3>
            <div>{MASTERWORKS.filter((p) => p.rank === rank).map((p) => <Plinth key={p.id} p={p} s={s} sealed={!unlocked} selected={unlocked && p.id === chosen.id} onPick={() => setPicked(p.id)} />)}</div>
          </section>
        ))}
      </div>
      {unlocked && <MasterworkCard p={chosen} s={s} go={go} />}
    </div>
  );
}
