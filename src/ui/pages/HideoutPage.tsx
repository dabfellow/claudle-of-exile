import { useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { classDef } from '../../data/classes';
import { heistJob } from '../../data/heist';
import { professionTheme } from '../../data/professionProjects';
import { STATIONS, type StationDef, type StationId } from '../../data/hideout';
import { materialDef } from '../../data/materials';
import { actionDef, actionsFor, SKILLS, type SkillAction } from '../../data/skills';
import { zoneDef } from '../../data/zones';
import { canAfford, recipeMaterialCount } from '../../engine/bank';
import { hideoutCost, isClassic, isSolo } from '../../engine/challenge';
import { skillSummary } from '../../engine/gems';
import { nextUpgradeCost, professionStationRoute, stationLevel, stationLockReason, stationPerks, upgradeStation } from '../../engine/hideout';
import { pointsLeft } from '../../engine/passives';
import { actionIntervalMs } from '../../engine/skills';
import { deriveStats } from '../../engine/stats';
import { cartographyOpen } from '../../engine/cartography';
import { SKILL_IDS, type GameState, type SkillId } from '../../engine/types';
import { levelOf, maxLevelOf, progressOf, xpToReach } from '../../engine/xp';
import { game, useGame } from '../../game';
import { Cost, fmt, fmtTime, GameIcon, MatIcon, Tooltip } from '../components/common';
import { EventsCard } from '../components/EventCalendar';
import { Icon } from '../components/Icon';
import { openItemMenu } from '../components/ItemMenu';
import { materialSources } from '../components/materialSources';
import { PaperDoll } from '../components/PaperDoll';
import type { Page } from '../Layout';
import { placeArt, thumbArt, type Place } from '../places/art';
import { heroArt } from '../places/heroes';
import { scenePlace } from '../places/Stage';
import { skillLock } from '../skillLock';
import '../places/stage.css';
import '../places/fireside.css';
import '../round2-session2.css';

/** Each station's picture: the place it opens, or one that suits it. */
const STATION_ART: Record<StationId, Place> = {
  map_device: 'portal', stash: 'vault', forge: 'smithing', smelter: 'smelting', woodcrafting_bench: 'woodcrafting', alchemy_table: 'alchemy', bench: 'armoury',
  vendor: 'town_pawn', war_table: 'cartography', quartermaster: 'guildvault', watchtower: 'observatory', trophy_altar: 'mastery', rune_board: 'shrine',
};

/** Skills that were taken out of the game. What they earned still counts, so their pages stay reachable. */
const RETIRED = new Set<SkillId>(['agility', 'runecarving', 'cooking']);

export function Embers() {
  const embers = useMemo(
    () =>
      Array.from({ length: 18 }, (_, i) => ({
        left: `${(i * 53) % 100}%`,
        delay: `${(i * 0.7) % 6}s`,
        dur: `${5 + ((i * 1.3) % 5)}s`,
        drift: `${((i * 37) % 60) - 30}px`,
      })),
    [],
  );
  return (
    <div className="embers">
      {embers.map((e, i) => (
        <span key={i} className="ember" style={{ left: e.left, animationDelay: e.delay, animationDuration: e.dur, ['--drift' as string]: e.drift }} />
      ))}
    </div>
  );
}

/** The lowest-level action this skill hasn't reached yet. */
function nextUnlock(skill: SkillId, lvl: number): SkillAction | null {
  return (
    actionsFor(skill)
      .filter((a) => !a.soon && !a.batchOf && a.level > lvl
        && (skill !== 'mining' || a.id.startsWith('delve_'))
        && (skill !== 'smithing' || !a.purpose))
      .sort((a, b) => a.level - b.level)[0] ?? null
  );
}

/** What's being trained right now: a skill, the character (fighting), or nothing. */
function trainingNow(s: GameState): SkillId | null {
  if (s.action?.kind === 'project') return s.professionProgress.activeProject?.project.skill ?? null;
  if (s.action?.kind === 'skill') return actionDef(s.action.actionId).skill;
  if (s.action?.kind === 'heist') return 'thieving';
  return s.action?.kind === 'combat' ? 'combat' : null;
}

/** The life skills shown at home, in the game's own order. */
function lifeSkills(s: GameState, group: 'gathering' | 'production'): SkillId[] {
  return SKILL_IDS.filter((id) => id !== 'combat' && SKILLS[id].group === group && (id !== 'cartography' || cartographyOpen(s)));
}

/** Home: you by the fire, what you're doing, your skills as places to go, and the stations you can build up. */
export function HideoutPage({ go }: { go: (p: Page) => void }) {
  const s = useGame();
  return (
    <div className="page hideout">
      <Fireside go={go} />
      <div className="home-floor">
        <section className="home-worn" aria-label="What you're wearing"><h2>Worn</h2><PaperDoll s={s} onItem={(_, it) => openItemMenu(it.uid)} onEmpty={() => go('equipment')} onFlask={() => go('equipment')} /></section>
        {!isClassic(s) && <SkillDoors go={go} />}
      </div>
      <StationLedger go={go} />
      <EventsCard />
      <GoToBar go={go} />
    </div>
  );
}

/** You, by the fire, with your level, your life and what you're up to. */
function Fireside({ go }: { go: (p: Page) => void }) {
  const s = useGame();
  const c = classDef(s.character.classId);
  const d = deriveStats(s, []);
  const xp = s.skills.combat;
  const level = levelOf('combat', xp);
  const progress = progressOf('combat', xp);
  // your strongest skill on the bar, or the Default Attack
  const best = Math.max(d.dps, ...s.skillBar.map((g) => (g ? skillSummary(d, g).perSecond : 0)));
  const figures: [string, string, string, string?][] = [
    ['heart', 'Life', fmt(d.maxLife), 'life'], ...(d.maxEs > 0 ? [['offhand', 'Energy Shield', fmt(d.maxEs), 'es'] as [string, string, string, string]] : []), ['drop', 'Mana', fmt(d.maxMana), 'mana'],
    ['combat', 'Best damage a second', fmt(Math.round(best))], ['target', 'Critical chance', `${d.critChance.toFixed(1)}%`], ['body', 'Armour', fmt(d.armour)], ['wind', 'Evasion', fmt(d.evasion)],
  ];
  return (
    <section className="stage fireside" style={{ '--skill': c.color, backgroundImage: `url(${placeArt('hideout')})` } as CSSProperties} aria-label="Your hideout">
      <Embers />
      <div className="stage-title">
        <h1>{s.character.name}</h1>
        <div className="stage-level" title={`${fmt(Math.floor(xp - xpToReach('combat', level)))} of ${fmt(xpToReach('combat', level + 1) - xpToReach('combat', level))} XP`}>
          <b className="num">{level}</b><span className="stage-xp" role="progressbar" aria-label="Character experience" aria-valuenow={Math.round(progress * 100)}><i style={{ width: `${progress * 100}%` }} /></span><small className="num">{c.name}, {Math.floor(progress * 100)}% to {level + 1}</small>
        </div>
      </div>
      <button type="button" className="fireside-hero" title="Open your inventory" aria-label="Open your inventory" onClick={() => go('equipment')}><img src={heroArt(s.character.classId)} alt="" draggable={false} /></button>
      <NowRunning go={go} />
      <ul className="fireside-figures">
        {figures.map(([icon, label, value, tone]) => <li key={label} className={tone} title={label}><Icon name={icon} size={19} /><b className="num">{value}</b><small>{label}</small></li>)}
        <li className="res" title="Fire, Cold and Lightning resistance. 75% is the cap.">{(['fire', 'cold', 'light'] as const).map((r) => <b key={r} className={`num ${r} ${d.res[r] < 0 ? 'under' : ''}`}>{d.res[r]}%</b>)}<small>Resistances</small></li>
        <li className="res" title="Strength, Dexterity and Intelligence"><b className="num str">{d.attributes.str}</b><b className="num dex">{d.attributes.dex}</b><b className="num int">{d.attributes.int}</b><small>Attributes</small></li>
      </ul>
    </section>
  );
}

/** What's running right now, if it's a life skill: its name, the skill it trains and how far along it is. */
function NowRunning({ go }: { go: (p: Page) => void }) {
  const s = useGame();
  const d = deriveStats(s);
  let skill: SkillId | null = null;
  let title = '';
  let sub = '';
  let progress = 0;
  if (s.action?.kind === 'skill') {
    const a = actionDef(s.action.actionId);
    const interval = actionIntervalMs(s, a, d);
    skill = a.skill;
    title = `${SKILLS[a.skill].verb}: ${a.name}`;
    sub = `${fmtTime(Math.max(0, interval - s.action.progress))} left`;
    progress = s.action.progress / interval;
  } else if (s.action?.kind === 'project' && s.professionProgress.activeProject) {
    const run = s.professionProgress.activeProject;
    skill = run.project.skill;
    const theme = professionTheme(skill);
    const category = theme.singular.charAt(0).toUpperCase() + theme.singular.slice(1);
    title = `${category}: ${run.project.name}`;
    sub = run.stopReason ?? `${fmtTime(run.project.durationMs - run.elapsedMs)} base work left`;
    progress = run.elapsedMs / run.project.durationMs;
  } else if (s.action?.kind === 'heist') {
    skill = 'thieving';
    title = `Heist: ${heistJob(s.action.jobId).name}`;
    sub = `Room ${s.action.room} of ${s.action.lastRoom}`;
  }
  if (!skill) {
    const zone = s.action?.kind === 'combat' && s.combat ? zoneDef(s.combat.zoneId).name : null;
    const crafting = s.action?.kind === 'craft';
    return (
      <button type="button" className="stage-plate fireside-now" onClick={() => go(crafting ? 'bench' : zone ? 'combat' : 'campaign')}>
        <span className="stage-art"><GameIcon name="combat" size={30} color="#ffb48a" /></span>
        <span className="stage-words"><b>{zone ? 'Fighting' : crafting ? 'Crafting' : 'Resting'}</b><span>{zone ?? (crafting ? 'At the bench' : 'Go on an adventure')}</span></span>
        <small>{zone || crafting ? 'Watch' : 'Go'} ›</small>
      </button>
    );
  }
  return (
    <button type="button" className="stage-plate fireside-now going" onClick={() => go(skill!)}>
      <span className="stage-art"><GameIcon name={skill} size={30} color={SKILLS[skill].color} /></span>
      <span className="stage-words"><b>{SKILLS[skill].name}</b><span>{title}</span></span>
      <small className="num">{sub}</small>
      <i className="stage-progress" style={{ width: `${Math.min(1, progress) * 100}%` }} />
    </button>
  );
}

/** Every life skill as the place it happens. */
function SkillDoors({ go }: { go: (p: Page) => void }) {
  const s = useGame();
  const training = trainingNow(s);
  const retired = SKILL_IDS.filter((id) => RETIRED.has(id) && s.skills[id] > 0);
  return (
    <section className="skill-doors" aria-label="Life skills">
      {(['gathering', 'production'] as const).map((group) => (
        <div key={group}>
          <h2>{group === 'gathering' ? 'Gathering' : 'Production'}</h2>
          <div className="hl-skills">
            {lifeSkills(s, group).filter((id) => !RETIRED.has(id)).map((id) => {
              const xp = s.skills[id];
              const level = levelOf(id, xp);
              const maxed = level >= maxLevelOf(id);
              const next = nextUnlock(id, level);
              const lock = skillLock(s, id);
              const place = scenePlace(id);
              return (
                <button key={id} type="button" className={`skill-door ${training === id ? 'going' : ''} ${lock || SKILLS[id].soon ? 'shut' : ''}`} style={{ '--skill': SKILLS[id].color, backgroundImage: place && `url(${thumbArt(place)})` } as CSSProperties}
                  title={lock ? `Opens at ${lock}` : SKILLS[id].soon ? 'Coming soon' : `${maxed ? 'Max level' : `${fmt(xpToReach(id, level + 1) - xp)} XP to level ${level + 1}`}${next ? `. Next: ${next.name} at level ${next.level}` : ''}`} onClick={() => go(id)}>
                  <b>{SKILLS[id].name}</b>
                  {lock || SKILLS[id].soon ? <i>{SKILLS[id].soon ? 'Soon' : <Icon name="lock" size={14} />}</i> : <i className="num">{level}</i>}
                  <u><s style={{ width: `${(maxed ? 1 : progressOf(id, xp)) * 100}%` }} /></u>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      {retired.length > 0 && <p className="skill-retired">No longer trained: {retired.map((id) => <button key={id} type="button" onClick={() => go(id)}>{SKILLS[id].name} {levelOf(id, s.skills[id])}</button>)}</p>}
    </section>
  );
}

// ---------- where to go ----------

/** Shortcuts when the sidebar is a horizontal strip. */
function GoToBar({ go }: { go: (p: Page) => void }) {
  const s = useGame();
  const points = pointsLeft(s);
  const loot = s.ground.length + s.offlineHaul.length;
  const links: { page: Page; label: string; short?: string; icon: string; badge?: ReactNode }[] = [
    { page: 'combat', label: 'Combat', icon: 'combat', badge: loot > 0 ? <span className="nav-badge loot">{loot}</span> : undefined },
    { page: 'campaign', label: 'World Map', icon: 'campaign' },
    { page: 'equipment', label: 'Inventory', short: 'Items', icon: 'stash', badge: s.inventory.length > 0 ? <span className="nav-badge">{s.inventory.length}</span> : undefined },
    { page: 'skills', label: 'Skills', icon: 'gems' },
    { page: 'tree', label: 'Passive Tree', short: 'Tree', icon: 'tree', badge: points > 0 ? <span className="nav-badge hot">+{points}</span> : undefined },
    { page: 'vendor', label: 'Town', icon: 'vendor' },
  ];
  return (
    <nav className="home-goto" aria-label="Go to">
      {links.map((l) => (
        <button key={l.page} className="home-goto-btn" onClick={() => go(l.page)} aria-label={l.label}>
          <span className="home-goto-icon">
            <GameIcon name={l.icon} size={18} />
            {l.badge}
          </span>
          <span className="home-goto-label">{l.short ?? l.label}</span>
        </button>
      ))}
    </nav>
  );
}

// ---------- stations ----------

/** Each material as "have / need", red where you're short. Hover for where to get it; click to go to the first place. */
function HaveNeed({ cost, have, go }: { cost: Record<string, number>; have: Record<string, number>; go: (p: Page) => void }) {
  return (
    <span className="hx-haveneed">
      {Object.entries(cost).map(([id, n]) => {
        const got = recipeMaterialCount(have, id);
        const sources = materialSources(id);
        return (
          <Tooltip
            key={id}
            content={
              <div className="tip">
                <div className="tip-title">{materialDef(id).name}</div>
                <div className="num small">
                  {fmt(got)} / {fmt(n)} {got >= n ? '· ready' : `· ${fmt(n - got)} short`}
                </div>
                <div className="io-label" style={{ marginTop: 6 }}>
                  Where to get it
                </div>
                {sources.map((src) => (
                  <div key={src.label} className="small">
                    {src.label}
                    {src.detail && <span className="dim"> · {src.detail}</span>}
                  </div>
                ))}
                <div className="dim small" style={{ marginTop: 6 }}>
                  Click to go to {sources[0].label.split(':')[0]}
                </div>
              </div>
            }
          >
            <button className={`hx-mat ${got >= n ? 'ok' : 'short'}`} onClick={() => go(sources[0].page)}>
              <MatIcon id={id} size={30} />
              <span className="num">
                {fmt(got)}/{fmt(n)}
              </span>
            </button>
          </Tooltip>
        );
      })}
    </span>
  );
}

/** One station up close: what it does now, what comes next, and the whole ladder. */
function StationCard({ st, go }: { st: StationDef; go: (p: Page) => void }) {
  const s = useGame();
  const route = professionStationRoute(s, st.id);
  const level = stationLevel(s, st.id);
  const locked = stationLockReason(s, st.id);
  const cost = nextUpgradeCost(s, st.id);
  const affordable = !locked && !!cost && canAfford(s, cost);
  const next = st.levels[level];
  return (
    <aside className="station-card" aria-label={st.name} title={st.desc}>
      <header style={{ backgroundImage: `url(${thumbArt(STATION_ART[st.id])})` }}><h3>{st.name}</h3>{!locked && st.page !== 'hideout' && <button type="button" className="btn sm" onClick={() => go(st.page as Page)}>Go there ›</button>}</header>
      {locked ? <p className="station-lock"><Icon name="lock" size={16} /> {locked}</p> : <ul className="station-has">{stationPerks(s, st.id).map((p) => <li key={p}><Icon name="trophy" size={15} /> {p}</li>)}</ul>}
      {!locked && cost && next && (
        <div className="station-next">
          <b>{next.effect}</b>
          <HaveNeed cost={cost} have={s.storage.bank} go={go} />
          <button type="button" data-tut={`upgrade-${st.id}`} className={`btn ${affordable ? 'primary' : ''}`} disabled={!affordable} onClick={() => game.act((g, ctx) => upgradeStation(g, ctx, st.id))}>{affordable ? `Upgrade to level ${level + 1}` : 'Not enough yet'}</button>
        </div>
      )}
      {route && (
        <div className="station-next">
          <b>Or pay another way</b>
          <small>{route.reason ?? route.requirement}</small>
          <HaveNeed cost={route.cost} have={s.storage.bank} go={go} />
          <button type="button" className="btn" disabled={!!route.reason || !canAfford(s, route.cost)} onClick={() => game.act((g, ctx) => upgradeStation(g, ctx, st.id, 'profession'))}>Upgrade this way</button>
        </div>
      )}
      <details className="station-ladder">
        <summary>All {st.levels.length} levels</summary>
        <ol>{st.levels.map((tier, i) => {
          const price = hideoutCost(s, tier.cost);
          const later = i >= level && Object.keys(price).length > 0;
          return <li key={i} className={i < level ? 'done' : i === level ? 'next' : ''}>{later ? <Tooltip content={<div className="tip"><div className="tip-title">Level {i + 1}</div><Cost cost={price} have={s.storage.bank} /></div>}><span tabIndex={0}>{tier.effect}</span></Tooltip> : <span>{tier.effect}</span>}</li>;
        })}</ol>
      </details>
      {st.id === 'quartermaster' && (
        <button type="button" className="btn sm" onClick={() => {
          try { localStorage.setItem('poi-settings-tab', 'loot'); } catch { /* Settings just opens on its usual tab */ }
          go('settings');
        }}>Loot filters ›</button>
      )}
    </aside>
  );
}

/** The stations, each as its picture. An arrow means you can upgrade it now. */
function StationLedger({ go }: { go: (p: Page) => void }) {
  const s = useGame();
  const classic = isClassic(s);
  const stations = STATIONS.filter((st) => !classic || (st.id !== 'forge' && st.id !== 'alchemy_table' && st.id !== 'rune_board'));
  const ready = (st: StationDef) => { const cost = nextUpgradeCost(s, st.id); return !stationLockReason(s, st.id) && !!cost && canAfford(s, cost); };
  const [picked, pick] = useState<StationId>(() => (stations.find(ready) ?? stations[0]).id);
  const card = useRef<HTMLDivElement>(null);
  return (
    <section className="stations" aria-label="Upgrades">
      <h2>Build up your hideout <small>{isSolo(s) ? 'for this character' : 'shared by all your characters in this mode'}</small></h2>
      <div className="station-floor">
        <div className="station-row">
          {stations.map((st) => {
            const level = stationLevel(s, st.id);
            const locked = stationLockReason(s, st.id);
            const can = ready(st);
            return (
              <button key={st.id} type="button" className={`station ${locked ? 'shut' : ''} ${can ? 'can' : ''}`} style={{ '--station': st.color, backgroundImage: `url(${thumbArt(STATION_ART[st.id])})` } as CSSProperties} aria-pressed={picked === st.id} title={locked ?? st.desc}
                onClick={() => { pick(st.id); if (window.matchMedia('(max-width: 1080px)').matches) requestAnimationFrame(() => card.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })); }}>
                {can && <em aria-label="You can upgrade this">▲</em>}
                <b>{st.name}</b>
                <span className="num">{locked ? <Icon name="lock" size={13} /> : level >= st.levels.length ? 'Finished' : `${level} / ${st.levels.length}`}</span>
                <u><s style={{ width: `${(level / st.levels.length) * 100}%` }} /></u>
              </button>
            );
          })}
        </div>
        <div ref={card}><StationCard key={picked} st={stations.find((x) => x.id === picked) ?? stations[0]} go={go} /></div>
      </div>
    </section>
  );
}
