import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { classDef } from '../data/classes';
import { isMaterial, materialDef } from '../data/materials';
import { actionDef, SKILLS } from '../data/skills';
import { queueSkill, useFlask } from '../engine/combat';
import { ascendancyPointsLeft, canAscend, choiceWaiting } from '../engine/ascendancy';
import { pointsLeft } from '../engine/passives';
import type { GameState, SkillId } from '../engine/types';
import { characterLevel } from '../engine/character';
import { levelOf, maxLevelOf, progressOf, xpToReach } from '../engine/xp';
import type { GameEvent } from '../engine/types';
import { game, useGame, useGameEvent, type LootLine } from '../game';
import { activeGemDef, supportGemDef } from '../data/gems';
import { itemName } from '../engine/items';
import { GemIcon } from './components/GemView';
import { ItemIcon, ItemTip } from './components/ItemView';
import { SKILL_KEYS } from './pages/SkillGemsPage';
import { fmt, GameIcon, MatIcon, ProgressBar, Tooltip } from './components/common';
import { BestiaryTracker } from './components/BestiaryTracker';
import { RubbingsCard } from './components/ScholarsDesk';
import { DelveReplay, MineActivity } from './components/DelveView';
import { IngotRack } from './components/FurnaceView';
import { ForgeRack } from './components/AnvilView';
import { FinishedRack } from './places/GearBench';
import { GemTray } from './components/LapidaryBench';
import { SeedPackets } from './components/plants';
import { AwayVials } from './components/AwayVials';
import { AwayMaps } from './components/CartographyBoard';
import { clearArrivals } from '../engine/deciphering';
import { ChallengeTag, Crest } from './screens/Screens';
import { APP_VERSION } from '../platform/errors';
import { seasonAt, type Season, type TimedEvent } from '../data/events';
import { fmtUntil, SOON_MS } from './components/EventCalendar';
import { placeArt, type Place } from './places/art';
import { TorchMark, useMyTier } from './components/Torchbearers';
import { isClassic } from '../engine/challenge';
import { MARKET_OPEN } from '../platform/market';
import { marketInNav } from './marketWindDown';
import { pageLock } from './pageLock';
import { fishingOpen } from '../engine/fishing';
import { professionProgressLabel } from '../engine/professions';
import { ReportButton } from './components/ReportButton';

export type Page =
  | 'hideout'
  | 'combat'
  | 'campaign'
  | 'codex'
  | 'maps'
  | 'skills'
  | 'tree'
  | 'equipment'
  | 'guild-stash'
  | 'bench'
  | 'stash'
  | 'vendor'
  | 'market'
  | 'settings'
  | 'admin'
  | 'greenhouse'
  | 'mastery'
  | SkillId;

interface NavEntry {
  page: Page;
  label: string;
  icon: string;
  skill?: SkillId;
}

const NAV: { label: string; items: NavEntry[] }[] = [
  // Hideout on its own at the top, then one group per kind of thing you came to do
  {
    label: '',
    items: [{ page: 'hideout', label: 'Hideout', icon: 'home' }],
  },
  {
    label: 'Adventure',
    items: [
      { page: 'combat', label: 'Combat', icon: 'combat', skill: 'combat' },
      { page: 'campaign', label: 'World Map', icon: 'campaign' },
      { page: 'codex', label: 'Codex', icon: 'book' },
      { page: 'maps', label: 'Map Device', icon: 'map' },
      { page: 'vendor', label: 'Town', icon: 'vendor' },
      // closed for 1.0: listed only while you still have something on it (see marketWindDown)
      { page: 'market', label: MARKET_OPEN ? 'Player Market' : 'Market (closing)', icon: 'vendor' },
    ],
  },
  {
    label: 'Character',
    items: [
      { page: 'equipment', label: 'Inventory', icon: 'stash' },
      { page: 'guild-stash', label: 'Guild Stash', icon: 'stash' },
      { page: 'skills', label: 'Skills', icon: 'gems' },
      { page: 'tree', label: 'Passive Tree', icon: 'tree' },
    ],
  },
  {
    label: 'Gathering',
    items: [
      { page: 'mining', label: 'Mining', icon: 'mining', skill: 'mining' },
      { page: 'woodcutting', label: 'Woodcutting', icon: 'woodcutting', skill: 'woodcutting' },
      { page: 'harvesting', label: 'Foraging', icon: 'harvesting', skill: 'harvesting' },
      { page: 'thieving', label: 'Thieving', icon: 'thieving', skill: 'thieving' },
      { page: 'archaeology', label: 'Archaeology', icon: 'archaeology', skill: 'archaeology' },
      { page: 'astrology', label: 'Astrology', icon: 'astrology', skill: 'astrology' },
      { page: 'fishing', label: 'Fishing', icon: 'fishing', skill: 'fishing' },
    ],
  },
  {
    // Production: anything that needs setup or waiting. Gathering above is set-and-forget.
    label: 'Production',
    items: [
      { page: 'smelting', label: 'Smelting', icon: 'smelting', skill: 'smelting' },
      { page: 'smithing', label: 'Forging', icon: 'smithing', skill: 'smithing' },
      { page: 'sawmilling', label: 'Sawmilling', icon: 'sawmilling', skill: 'sawmilling' },
      { page: 'woodcrafting', label: 'Woodcrafting', icon: 'woodcrafting', skill: 'woodcrafting' },
      { page: 'tailoring', label: 'Tailoring', icon: 'tailoring', skill: 'tailoring' },
      { page: 'alchemy', label: 'Alchemy', icon: 'alchemy', skill: 'alchemy' },
      { page: 'gemcutting', label: 'Gemcutting', icon: 'gemcutting', skill: 'gemcutting' },
      { page: 'cartography', label: 'Cartography', icon: 'cartography', skill: 'cartography' },
    ],
  },
  {
    // Mastery: crafts that draw on many skills at once
    label: 'Mastery',
    items: [{ page: 'mastery', label: 'Masterworks', icon: 'forge' }],
  },
];

function activeSkill(s: GameState): SkillId | null {
  if (s.action?.kind === 'project') return s.professionProgress.activeProject?.project.skill ?? null;
  if (s.action?.kind === 'skill') return actionDef(s.action.actionId).skill;
  if (s.action?.kind === 'combat') return 'combat';
  if (s.action?.kind === 'heist') return 'thieving';
  return null;
}

function Ring({ value, color }: { value: number; color: string }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <svg className="nav-ring" viewBox="0 0 34 34">
      <circle cx="17" cy="17" r={r} fill="none" stroke={color} strokeWidth="2" strokeDasharray={`${c * value} ${c}`} transform="rotate(-90 17 17)" strokeLinecap="round" opacity="0.9" />
    </svg>
  );
}

const SEASON_ART: Record<Season, Place> = { christmas: 'season_christmas', halloween: 'season_halloween', valentines: 'season_valentine' };
const SEASON_ICON: Record<Season, string> = { christmas: '❄', halloween: '☾', valentines: '♥' };

/** Above the Hideout: a demo's way to keep its character, and the event that is on. */
function SideNotices({ live, upcoming, now, season }: { live: TimedEvent[]; upcoming: TimedEvent[]; now: number; season: Season | null }) {
  const [open, setOpen] = useState<string | null>(null);
  const demo = game.account?.provider === 'demo';
  const soon = upcoming.find((t) => t.start !== null && t.start - now <= SOON_MS);
  if (!demo && !live.length && !soon) return null;
  const event = (t: TimedEvent, coming: boolean) => {
    const until = coming ? `in ${fmtUntil(t.start! - now)}` : t.end !== null ? `${fmtUntil(t.end - now)} left` : 'on now';
    return (
      <button key={t.event.id} className={`side-event ${coming ? 'soon' : ''} ${open === t.event.id ? 'open' : ''}`} aria-expanded={open === t.event.id} onClick={() => setOpen(open === t.event.id ? null : t.event.id)}>
        <span className="side-mark" aria-hidden>{season && !coming ? SEASON_ICON[season] : '★'}</span>
        <span className="side-text">
          <b>{t.event.name}</b>
          <small>{until}</small>
        </span>
        <span className="side-more">{(!coming && t.event.banner) || t.event.blurb}</span>
      </button>
    );
  };
  return (
    <div className="side-notices">
      {demo && (
        <button className="side-demo" onClick={() => game.setAccountForm(true)}>
          <span className="side-mark" aria-hidden>!</span>
          <span className="side-text">
            <b>Demo</b>
            <small>Lost when you close this tab</small>
          </span>
          <span className="side-save">Create account</span>
        </button>
      )}
      {live.map((t) => event(t, false))}
      {soon && event(soon, true)}
    </div>
  );
}

/** Phones: the places you go most, always under your thumb, and a button for everywhere else. */
export function PhoneBar({ page, go, open, setOpen }: { page: Page; go: (p: Page) => void; open: boolean; setOpen: (open: boolean) => void }) {
  const s = useGame();
  const points = pointsLeft(s) + (choiceWaiting(s) ? 1 : 0);
  const loot = s.ground.length + s.offlineHaul.length;
  const seeds = s.foraging.plots.some((plot) => plot && plot.readyAt <= Date.now());
  const links: { page: Page; label: string; icon: string; badge?: string }[] = [
    { page: 'hideout', label: 'Hideout', icon: 'home' },
    { page: 'combat', label: 'Combat', icon: 'combat', badge: loot > 0 ? fmt(loot) : undefined },
    { page: 'campaign', label: 'Map', icon: 'campaign' },
    { page: 'equipment', label: 'Items', icon: 'stash' },
    { page: 'vendor', label: 'Town', icon: 'vendor' },
  ];
  const elsewhere = !open && !links.some((l) => l.page === page);
  return (
    <nav className="phone-bar" aria-label="Go to">
      {links.map((l) => (
        <button key={l.page} type="button" className={!open && page === l.page ? 'on' : ''} aria-current={page === l.page ? 'page' : undefined} onClick={() => go(l.page)}>
          <GameIcon name={l.icon} size={21} />
          <span>{l.label}</span>
          {l.badge && <i className="num">{l.badge}</i>}
        </button>
      ))}
      <button type="button" data-tut="nav-menu" className={open || elsewhere ? 'on' : ''} aria-expanded={open} onClick={() => setOpen(!open)}>
        {open ? <GameIcon name="close" size={21} /> : <svg viewBox="0 0 20 20" width="21" height="21" aria-hidden><path fill="currentColor" d="M2 2h7v7H2zM11 2h7v7h-7zM2 11h7v7H2zM11 11h7v7h-7z" /></svg>}
        <span>{open ? 'Close' : 'Menu'}</span>
        {!open && (points > 0 || seeds || game.account?.provider === 'demo') && <i className="dot" title={points > 0 ? `${points} points to spend` : 'Something is waiting'} />}
      </button>
    </nav>
  );
}

export function Sidebar({ page, go, openJournal }: { page: Page; go: (p: Page) => void;openJournal?:()=>void }) {
  const s = useGame();
  const active = activeSkill(s);
  const now = Date.now();
  const harvestReady = s.foraging.plots.some((plot) => plot && plot.readyAt <= now);
  const points = pointsLeft(s) + (choiceWaiting(s) ? 1 : canAscend(s) ? Math.max(0, ascendancyPointsLeft(s)) : 0);
  const masterworkRunning = s.action?.kind === 'project' && s.professionProgress.activeProject?.project.category === 'masterwork';
  const torch = useMyTier();
  const calendar = game.eventCalendar(now);
  const season = seasonAt(calendar.live, now);
  return (
    <nav className={`sidebar ${season ? `season season-${season}` : ''}`} style={season ? { ['--season' as string]: `url(${placeArt(SEASON_ART[season])})` } : undefined}>
      <div className="brand">
        <span className="brand-title">The Final Exile</span>
        <span className="brand-sub">an idle exile's tale</span>
        <span className="brand-version">v{APP_VERSION}</span>
      </div>
      <SideNotices live={calendar.live} upcoming={calendar.upcoming} now={now} season={season} />
      {NAV.filter((g) => !isClassic(s) || (g.label !== 'Gathering' && g.label !== 'Production' && g.label !== 'Mastery')).map((g) => (
        <div className={`nav-group ${g.label ? '' : 'unlabelled'}`} key={g.label || 'top'}>
          {g.label && <div className="nav-label">{g.label}</div>}
          {g.items.filter((it) => it.page !== 'market' || marketInNav(s)).map((it) => {
            const lvl = it.skill ? levelOf(it.skill, s.skills[it.skill]) : null;
            const lockReason = pageLock(s, it.page);
            const isActive = (it.skill && it.skill === active) || (it.page === 'mastery' && masterworkRunning);
            const color = it.skill ? SKILLS[it.skill].color : 'var(--muted)';
            return (
              <button key={it.page} data-tut={`nav-${it.page}`} className={`nav-item ${page === it.page || (it.page === 'harvesting' && page === 'greenhouse') ? 'active' : ''}`} onClick={() => go(it.page)}>
                <span className="nav-icon">
                  <GameIcon name={it.icon} size={16} color={isActive ? color : undefined} />
                  {isActive && it.skill && <Ring value={progressOf(it.skill, s.skills[it.skill])} color={color} />}
                </span>
                <span className="nav-name">{it.label}</span>
                {isActive && <span className="nav-active-dot" />}
                {it.skill === 'fishing' && fishingOpen(s) ? null : it.skill && SKILLS[it.skill].soon ? (
                  <span className="nav-badge">Soon</span>
                ) : lockReason ? (
                  <span className="nav-badge" title={lockReason} aria-label={lockReason}>
                    <GameIcon name="lock" size={10} />
                  </span>
                ) : (
                  lvl !== null && <span className="nav-badge">{lvl}</span>
                )}
                {it.page === 'tree' && points > 0 && <span className="nav-badge hot">+{points}</span>}
                {it.page === 'equipment' && <span className="nav-badge" title="Items in your inventory">{s.inventory.length}</span>}
                {it.page === 'combat' && s.ground.length + s.offlineHaul.length > 0 && <span className="nav-badge loot" title="Loot waiting to be picked up">{s.ground.length + s.offlineHaul.length}</span>}
                {it.page === 'harvesting' && harvestReady && (
                  <span className="nav-badge hot" role="img" title="Greenhouse plants ready to harvest" aria-label="Greenhouse plants ready to harvest">!</span>
                )}
              </button>
            );
          })}
        </div>
      ))}
      <div className="sidebar-foot">
        <div className="char-foot">
          {torch === 'gold' ? (
            <span className="torch-frame">
              <Crest classId={s.character.classId} size={34} />
            </span>
          ) : (
            <Crest classId={s.character.classId} size={34} />
          )}
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className={`char-foot-name ${torch === 'gold' ? 'torch-gold' : ''}`}>
              {s.character.name}
              <TorchMark tier={torch} />
            </div>
            <div className="dim small">
              Lv {characterLevel(s)} {classDef(s.character.classId).name}
            </div>
            <ChallengeTag challenge={s.character.challenge} />
          </div>
          <button className="btn ghost sm" title="Switch character" onClick={() => game.exit()}>
            Switch
          </button>
        </div>
        <button className="nav-item nav-switch-mobile" title="Switch character" onClick={() => game.exit()}>
          <span className="nav-icon">
            <Crest classId={s.character.classId} size={22} />
          </span>
          <span className="nav-name">Switch character</span>
        </button>
        {openJournal&&<button className="nav-item" onClick={openJournal} aria-haspopup="dialog"><span className="nav-icon"><GameIcon name="book" size={16}/></span><span className="nav-name">Journal</span></button>}
        <a className="nav-item" href="/thefinalexile/wiki/" target="_blank" rel="noopener" style={{ textDecoration: 'none' }}>
          <span className="nav-icon">
            <GameIcon name="book" size={16} />
          </span>
          <span className="nav-name">Wiki</span>
        </a>
        <button data-tut="nav-settings" className={`nav-item ${page === 'settings' ? 'active' : ''}`} onClick={() => go('settings')}>
          <span className="nav-icon">
            <GameIcon name="settings" size={16} />
          </span>
          <span className="nav-name">Settings</span>
        </button>
        <ReportButton page={page} />
        {game.isAdmin && (
          <button className={`nav-item ${page === 'admin' ? 'active' : ''}`} onClick={() => go('admin')}>
            <span className="nav-icon">
              <GameIcon name="lock" size={16} />
            </span>
            <span className="nav-name">Admin</span>
          </button>
        )}
        {/* phones hide the brand block, so the version (which tells you a refresh picked up the new build) goes here */}
        <span className="nav-version-mobile">v{APP_VERSION}</span>
      </div>
    </nav>
  );
}

/** The always-on character XP bar, plus a slim bar for whatever skill is training. */
export function XpBar() {
  const s = useGame();
  const lvl = characterLevel(s);
  const xp = s.skills.combat;
  const floor = xpToReach('combat', lvl);
  const next = xpToReach('combat', lvl + 1);
  const pct = progressOf('combat', xp);
  const rate = game.xpPerHour('combat');
  const training = s.action?.kind === 'skill' ? actionDef(s.action.actionId).skill : s.action?.kind === 'heist' ? 'thieving' : s.action?.kind === 'project' ? s.professionProgress.activeProject?.project.skill ?? null : null;
  const [pops, setPops] = useState<{ id: number; text: string; x: number }[]>([]);
  const [pulse, setPulse] = useState(0);
  const [levelUp, setLevelUp] = useState(0);

  const onEvent = useCallback((e: GameEvent) => {
    if (e.t === 'xp' && e.skill === 'combat' && e.amount >= 1) {
      const id = Math.random();
      setPops((p) => [...p.slice(-4), { id, text: `+${Math.round(e.amount)} XP`, x: 20 + Math.random() * 60 }]);
      setPulse((n) => n + 1);
      setTimeout(() => setPops((p) => p.filter((x) => x.id !== id)), 1200);
    }
    if (e.t === 'levelup' && e.skill === 'combat') setLevelUp((n) => n + 1);
  }, []);
  useGameEvent(onEvent);

  return (
    <footer className="xpbar">
      {levelUp > 0 && <div key={levelUp} className="xp-levelup" />}
      <span className="xp-level">Level {lvl}</span>
      <div className={`xp-track ${pulse ? (pulse % 2 ? 'gain-a' : 'gain-b') : ''}`} title={`${fmt(xp - floor)} / ${fmt(next - floor)} XP to level ${lvl + 1}`}>
        <div className="xp-fill" style={{ width: `${pct * 100}%` }} />
        <div className="xp-ticks" />
        <div className="xp-label">
          {(pct * 100).toFixed(1)}% · {fmt(xp - floor)} / {fmt(next - floor)} XP
        </div>
      </div>
      {pops.map((p) => (
        <span key={p.id} className="xp-pop" style={{ left: `${p.x}%` }}>
          {p.text}
        </span>
      ))}
      <span className="xp-rate">{rate > 0 ? `${fmt(rate)} XP/h` : s.action?.kind === 'combat' ? 'Fighting' : s.action ? '' : 'Resting'}</span>
      {training && (
        <div className="xp-skill" title={`${SKILLS[training].name} ${(progressOf(training, s.skills[training]) * 100).toFixed(1)}%`}>
          <GameIcon name={training} size={14} color={SKILLS[training].color} />
          <span>
            {SKILLS[training].name} {levelOf(training, s.skills[training])}
          </span>
          <ProgressBar value={progressOf(training, s.skills[training])} color={SKILLS[training].color} />
          <span className="num">{fmt(game.xpPerHour(training))}/h</span>
        </div>
      )}
    </footer>
  );
}

function ago(at: number, now: number): string {
  const s = Math.round((now - at) / 1000);
  if (s < 5) return 'just now';
  if (s < 60) return `${s}s ago`;
  const m = Math.round(s / 60);
  return m < 60 ? `${m}m ago` : `${Math.round(m / 60)}h ago`;
}

type FeedTab = 'activity' | 'combat' | 'loot';

function LootRow({ l }: { l: LootLine }) {
  const s = game.state;
  if (l.item) {
    return (
      <Tooltip content={<ItemTip item={l.item} state={s} />}>
        <li className={`feed-item loot rar-${l.item.rarity} ${l.item.rarity}`} style={{ opacity: l.salvaged ? 0.5 : 1 }}>
          <ItemIcon item={l.item} size={14} />
          <span style={{ color: 'var(--rar)' }}>{itemName(l.item)}</span>
          {l.salvaged && <span className="dim"> · salvaged</span>}
        </li>
      </Tooltip>
    );
  }
  if (l.gemId) {
    const def = activeGemDef(l.gemId);
    return (
      <li className="feed-item loot magic">
        <GemIcon def={def} size={16} /> {def.name} <span className="dim">· skill gem</span>
      </li>
    );
  }
  if (l.supportId) {
    const def = supportGemDef(l.supportId);
    return (
      <li className="feed-item loot magic">
        <GemIcon def={def} size={14} support /> {def.name} <span className="dim">· support</span>
      </li>
    );
  }
  // a drop this build has no name for must not take the whole game down with it
  if (!isMaterial(l.currencyId!)) return <li className="feed-item loot">{l.currencyId}</li>;
  return (
    <li className="feed-item loot">
      <MatIcon id={l.currencyId!} size={13} /> <span style={{ color: 'var(--currency)' }}>{materialDef(l.currencyId!).name}</span>
    </li>
  );
}

export function Feed() {
  const s = useGame();
  const [tab, setTab] = useState<FeedTab>(() => {
    try {
      return (localStorage.getItem('coe-feed-tab') as FeedTab) || 'activity';
    } catch {
      return 'activity';
    }
  });
  const pick = (t: FeedTab) => {
    setTab(t);
    try {
      localStorage.setItem('coe-feed-tab', t);
    } catch {
      /* ignore */
    }
  };
  const now = Date.now();
  return (
    <aside className="feed">
      <BestiaryTracker />
      <div className="feed-tabs">
        {(['activity', 'combat', 'loot'] as FeedTab[]).map((t) => (
          <button key={t} className={`feed-tab ${tab === t ? 'active' : ''}`} onClick={() => pick(t)}>
            {t === 'activity' ? 'Activity' : t === 'combat' ? 'Combat log' : 'Loot'}
          </button>
        ))}
      </div>
      <ul className="feed-list">
        {tab === 'activity' && (
          <>
            <MineActivity delve={s.delve} />
            {game.feed.length === 0 && s.delve.log.length === 0 && s.delve.replay.length === 0 && (
              <li className="dim feed-empty">Level-ups, notable drops and events appear here.</li>
            )}
            {game.feed.map((f, i) => (
              <li key={f.id} className={`feed-item ${f.tone}`} style={{ opacity: Math.max(0.35, 1 - i * 0.04) }}>
                {f.text}
                <time>{ago(f.at, now)}</time>
              </li>
            ))}
          </>
        )}
        {tab === 'combat' && (
          <>
            {game.combatLog.length === 0 && <li className="dim feed-empty">Kills, boss wind-ups, interrupts and flasks appear here.</li>}
            {game.combatLog.map((l, i) => (
              <li key={l.id} className={`feed-item compact ${l.tone}`} style={{ opacity: Math.max(0.4, 1 - i * 0.02) }}>
                {l.text}
              </li>
            ))}
          </>
        )}
        {tab === 'loot' && (
          <>
            {game.lootLog.length === 0 && <li className="dim feed-empty">Everything you pick up appears here.</li>}
            {game.lootLog.map((l) => (
              <LootRow key={l.id} l={l} />
            ))}
          </>
        )}
      </ul>
    </aside>
  );
}

/** Activity history is optional; it must not reserve a permanent column. */
export function JournalDialog({onClose}:{onClose:()=>void}){
  const dialog=useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const el=dialog.current;
    el?.showModal();
    return ()=>{if(el?.open)el.close();};
  },[]);
  return <dialog ref={dialog} className="journal-dialog" aria-labelledby="journal-title" onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===dialog.current)onClose();}}>
    <div className="journal-inner">
      <header className="journal-heading"><h2 id="journal-title">Journal</h2><button className="btn sm" onClick={onClose} autoFocus>Close</button></header>
      <Feed/>
    </div>
  </dialog>;
}

/** Level-ups, unlocks and warnings, tucked in a corner (the top of a phone screen). Click one to clear it. */
export function Toasts() {
  useGame();
  return (
    <div className="toasts" aria-live="polite">
      {game.toasts.map((t) => (
        <button key={t.id} type="button" className={`toast ${t.tone}`} title="Dismiss" onClick={() => game.dismissToast(t.id)}>
          <span className="toast-text">{t.text}</span>
          <span className="toast-x" aria-hidden>
            ×
          </span>
        </button>
      ))}
    </div>
  );
}

/** "12 hours", "1 hour 20 minutes", "5 minutes" */
function awayLabel(ms: number): string {
  const m = Math.floor(ms / 60_000);
  const h = Math.floor(m / 60);
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (h === 0) return plural(m, 'minute');
  return m % 60 ? `${plural(h, 'hour')} ${plural(m % 60, 'minute')}` : plural(h, 'hour');
}

/** While a long absence is simulated in slices: how far it's got. Nothing can be changed until it's done. */
function CatchUp({ progress }: { progress: number }) {
  return (
    <div className="modal-backdrop catch-up">
      <div className="card modal away" role="status" aria-live="polite">
        <div className="away-head">
          <div className="away-kicker">The Exile Returns</div>
          <h2>Catching up on your time away</h2>
          <div className="muted">Playing out everything that happened while you were gone…</div>
        </div>
        <ProgressBar value={progress} size="md" color="var(--accent)" label={`${Math.floor(progress * 100)}%`} />
      </div>
    </div>
  );
}

export function OfflineModal({ onOpenDesk }: { onOpenDesk?: () => void }) {
  const state = useGame();
  const catchUp = useSyncExternalStore(game.subscribeCatchUp, () => game.catchUpProgress());
  if (catchUp !== null) return <CatchUp progress={catchUp} />;
  const sum = game.offline;
  if (!sum) return null;
  const xp = Object.entries(sum.xp).filter(([, n]) => (n ?? 0) > 0) as [SkillId, number][];
  // gold first, then everything else gained; materials spent crafting aren't spoils
  const mats = Object.entries(sum.materials)
    .filter(([, n]) => n > 0)
    .sort(([a], [b]) => (a === 'gold' ? -1 : b === 'gold' ? 1 : 0));
  const fought = sum.kills > 0 || sum.died;
  const spoils = mats.length > 0 || sum.items > 0 || sum.gems > 0 || (sum.hiddenItems ?? 0) > 0;
  return (
    <div className="modal-backdrop" onClick={() => game.dismissOffline()}>
      <div className="card modal away" onClick={(e) => e.stopPropagation()}>
        <div className="away-head">
          <div className="away-kicker">The Exile Returns</div>
          <h2>While You Were Away</h2>
          <div className="muted">{awayLabel(sum.ms)} of adventure</div>
        </div>

        <DelveReplay />
        <IngotRack outputs={sum.smeltingOutputs ?? {}} />
        <ForgeRack />
        <FinishedRack s={game.state} />
        <GemTray />
        <SeedPackets />
        <AwayVials />
        <AwayMaps />

        {xp.map(([sk, gained]) => {
          const total = game.state.skills[sk] ?? 0;
          const lvl = levelOf(sk, total);
          const pct = progressOf(sk, total);
          const maxed = lvl >= maxLevelOf(sk);
          return (
            <div key={sk} className="away-xp">
              <div className="row">
                <b>{sk === 'combat' ? 'Experience Gained' : `${SKILLS[sk].name} Experience`}</b>
                <span className="spacer" />
                <b className="good num">+{fmt(gained)} XP</b>
              </div>
              <div className="away-track">
                <div className="away-fill" style={{ width: `${pct * 100}%`, background: sk === 'combat' ? undefined : SKILLS[sk].color }} />
              </div>
              <div className="row away-sub">
                <span>
                  Level {lvl}
                  {sum.levels[sk] && <span className="good"> — level up!</span>}
                </span>
                <span className="spacer" />
                <span>{maxed ? 'Max level' : `${Math.floor(pct * 100)}% to Level ${lvl + 1}`}</span>
              </div>
            </div>
          );
        })}

        {fought && (
          <div className="away-stats">
            <div className="away-stat">
              <GameIcon name="combat" size={18} color="var(--accent)" />
              <b className="num">{fmt(sum.kills)}</b>
              <span>Monsters Slain</span>
            </div>
            <div className="away-stat">
              <GameIcon name="skull" size={18} color="var(--bad)" />
              <b className="num">{sum.died ? 1 : 0}</b>
              <span>Deaths</span>
            </div>
          </div>
        )}

        {spoils && (
          <>
            <div className="away-divider" />
            <div className="away-section">{fought ? 'Spoils of Battle' : 'Net storage gains'}</div>
            <div className="away-spoils">
              {mats.map(([id, n]) => (
                <div key={id} className="away-spoil">
                  <MatIcon id={id} size={18} />
                  <b className="num">+{fmt(n)}</b>
                  <span>{materialDef(id).name}</span>
                </div>
              ))}
              {sum.items > 0 && (
                <div className="away-spoil">
                  <GameIcon name="stash" size={20} color="var(--accent)" />
                  <b className="num">{sum.items}</b>
                  <span>Items Found</span>
                  <span className="dim small">in your bag or waiting on the Combat page</span>
                </div>
              )}
              {(sum.hiddenItems ?? 0) > 0 && (
                <div className="away-spoil">
                  <GameIcon name="stash" size={20} color="var(--dim)" />
                  <b className="num">{sum.hiddenItems}</b>
                  <span>Hidden</span>
                  <span className="dim small">by your loot filter, not kept</span>
                </div>
              )}
              {sum.gems > 0 && (
                <div className="away-spoil">
                  <GameIcon name="gemcutting" size={20} color="var(--magic)" />
                  <b className="num">{sum.gems}</b>
                  <span>Gems Found</span>
                </div>
              )}
            </div>
          </>
        )}

        {(sum.observations?.length ?? 0) > 0 && <div className="away-alert">
          <b>Observation log</b>
          {sum.observations!.map((o, i) => <p key={i}>{o.bold ? <b>{o.text}</b> : o.text}</p>)}
        </div>}
        {Object.keys(sum.masteryProcs ?? {}).length > 0 && <div className="away-alert">
          <b>Thematic Mastery Triggers</b>
          {Object.entries(sum.masteryProcs ?? {}).map(([name, count]) => <p key={name}>✦ {name}: {count} trigger{count === 1 ? '' : 's'}</p>)}
        </div>}
        {Object.keys(sum.ordinaryOutput ?? {}).length > 0 && <div className="away-alert">
          <b>Ordinary production · before spending</b>
          {Object.entries(sum.ordinaryOutput ?? {}).map(([id, n]) => <p key={id}>{id.replaceAll('_', ' ')}: +{fmt(n)}</p>)}
        </div>}
        {Object.keys(sum.protectedProgress ?? {}).length > 0 && <div className="away-alert">
          <b>Protected progress</b>
          {Object.entries(sum.protectedProgress ?? {}).map(([id, n]) => <p key={id}>{materialDef(id).name}: +{fmt(n)}</p>)}
        </div>}
        {(sum.discoveries?.length ?? 0) > 0 && <div className="away-alert"><b>Discoveries</b><p>{sum.discoveries!.map(professionProgressLabel).join(', ')}</p></div>}
        {Object.keys(sum.projects ?? {}).length > 0 && <div className="away-alert"><b>Completed projects</b>{Object.entries(sum.projects ?? {}).map(([id, n]) => <p key={id}>{professionProgressLabel(id)} ×{n}</p>)}</div>}
        {Object.keys(sum.projectWork ?? {}).length > 0 && <div className="away-alert"><b>Project work</b>{Object.entries(sum.projectWork ?? {}).map(([id, n]) => <p key={id}>{professionProgressLabel(id)}: {Math.round(n / 1000)}s base work</p>)}</div>}
        {Object.values(sum.materials).some((n) => n < 0) && <div className="away-alert"><b>Net materials spent</b>{Object.entries(sum.materials).filter(([, n]) => n < 0).map(([id, n]) => <p key={id}>{materialDef(id).name}: {fmt(n)}</p>)}</div>}
        {sum.died && (
          <div className="away-alert bad">
            <div className="row">
              <GameIcon name="skull" size={16} />
              <b>Slain in Combat</b>
            </div>
            <p>
              You fell {(sum.diedAfterMs ?? 0) < 60_000 ? 'moments' : awayLabel(sum.diedAfterMs ?? 0)} after leaving and returned to the hideout. Combat stopped there until you came back.
            </p>
          </div>
        )}
        {sum.stoppedReason && (
          <div className="away-alert warn">
            <div className="row">
              <GameIcon name="clock" size={16} />
              <b>Work Halted</b>
            </div>
            <p>{sum.stoppedReason}</p>
          </div>
        )}
        {sum.bossWaiting && (
          <div className="away-alert warn">
            <div className="row">
              <GameIcon name="forge" size={16} />
              <b>An Unfinished Battle</b>
            </div>
            <p>{sum.bossWaiting} awaits. Challenge it on the Combat page. Bosses can only be fought while you're away with Auto-challenge on and wind-up rules from the War Table.</p>
          </div>
        )}
        {sum.mapRuns > 0 && (
          <div className="away-alert">
            <div className="row">
              <GameIcon name="map" size={16} />
              <b>Maps Cleared</b>
            </div>
            <p>{sum.mapRuns} map run{sum.mapRuns === 1 ? '' : 's'} finished, {sum.mapsFound} new map{sum.mapsFound === 1 ? '' : 's'} found.</p>
          </div>
        )}
        {sum.mapsDrawn > 0 && (
          <div className="away-alert">
            <div className="row">
              <GameIcon name="cartography" size={16} />
              <b>Maps Drawn</b>
            </div>
            <p>{sum.mapsDrawn} map{sum.mapsDrawn === 1 ? '' : 's'} drawn and put in the case.</p>
          </div>
        )}
        {sum.heists > 0 && (
          <div className="away-alert">
            <div className="row">
              <GameIcon name="thieving" size={16} />
              <b>Heists Run</b>
            </div>
            <p>{sum.heists} job{sum.heists === 1 ? '' : 's'} done{sum.heistAlarms ? `, ${sum.heistAlarms} of them cut short by an alarm` : ', every one clean'}.</p>
          </div>
        )}
        {Object.keys(sum.mastery).length > 0 && (
          <div className="away-alert">
            <div className="row">
              <GameIcon name="tree" size={16} />
              <b>Mastery Practice</b>
            </div>
            <p>{Math.round(Object.values(sum.mastery).reduce((total, seconds) => total + seconds, 0) / 60)} minutes of nominal work across {Object.keys(sum.mastery).length} master{Object.keys(sum.mastery).length === 1 ? 'y' : 'ies'}.</p>
          </div>
        )}
        {(sum.finds > 0 || sum.traded > 0) && (
          <div className="away-alert">
            <div className="row">
              <GameIcon name="archaeology" size={16} />
              <b>Expedition</b>
            </div>
            <p>
              {sum.finds > 0 && `${sum.finds} new find${sum.finds === 1 ? '' : 's'} in the Logbook. `}
              {sum.traded > 0 && `${sum.traded} purchase${sum.traded === 1 ? '' : 's'} on standing orders.`}
            </p>
          </div>
        )}
        <RubbingsCard s={state} openLabel="Open the desk" onOpen={() => { game.act((st) => clearArrivals(st)); game.dismissOffline(); onOpenDesk?.(); }} />
        {sum.crafted && (
          <div className="away-alert">
            <div className="row">
              <GameIcon name="bench" size={16} />
              <b>Craft Complete</b>
            </div>
            <p>{sum.crafted}</p>
          </div>
        )}

        <button className="btn primary away-continue" onClick={() => game.dismissOffline()}>
          Continue Adventure →
        </button>
      </div>
    </div>
  );
}

/** Number keys 1-5 drink flasks while in combat. */
/** Keys 1–4 drink flasks (1 Life, 1 Mana, 2 Utility) and Q–Y cast skill-bar slots while in combat. */
export function useFlaskHotkeys() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target;
      if (t instanceof HTMLInputElement || t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return;
      if (e.ctrlKey || e.metaKey || e.altKey || !game.state.combat) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 4) {
        if (!game.state.flaskSlots[n - 1]) return;
        const err = game.act((s, ctx) => useFlask(s, ctx, n - 1));
        if (!err) e.preventDefault();
        return;
      }
      const slot = SKILL_KEYS.indexOf(e.key.toUpperCase());
      if (slot >= 0 && game.state.skillBar[slot]) {
        game.act((s) => queueSkill(s, slot));
        e.preventDefault();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** The Hideout is home: every time a character loads, you start there. */
export function usePage(): [Page, (p: Page) => void] {
  const [page, setPage] = useState<Page>(() => game.state.combat ? 'combat' : 'hideout');
  return [page, setPage];
}

