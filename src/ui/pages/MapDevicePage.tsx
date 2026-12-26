import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { uniqueDef } from '../../data/bases';
import { MAP_DEVICE_ATLAS_LEVEL } from '../../data/hideout';
import {
  ATLAS_NODES,
  ATLAS_DOOMED_CLEAR_POINTS,
  ATLAS_HARD_BOSS_CLEAR_POINTS,
  ATLAS_POINT_CAP,
  ATLAS_UBER_BOSS_CLEAR_POINTS,
  DOOMED_MODS,
  DOOMED_TIERS,
  doomedTier,
  HARD_BOSSES,
  isKeyedBossZone,
  MAP_DROPS,
  MAP_TIERS,
  mapTier,
  NORMAL_MAP_MODS,
  normalMapModDef,
  SEXTANTS,
  sextantDef,
  sextantMod,
  UBER_BOSSES,
  UNIQUE_MAPS,
  uniqueMapDef,
  type AtlasWing,
  type HardBossDef,
  type UberBossDef,
  type UniqueMapDef,
} from '../../data/maps';
import { MIST_ORBS, type MistOrbId } from '../../data/skillingCraft';
import { skillLevel } from '../../engine/skills';
import { applyMistOrb } from '../../engine/skillingCraft';
import { CraftButton, CraftTools, PreviewBox, useBench, type Look } from '../components/CraftBench';
import { actOpen, zoneDef } from '../../data/zones';
import { bossesOffline } from '../../engine/automation';
import { addBank } from '../../engine/bank';
import { retreat } from '../../engine/combat';
import { FINAL_ACT, stationLevel, stationLockReason } from '../../engine/hideout';
import {
  addDoomedMaps,
  addUniqueMaps,
  allocateAtlasNode,
  applySextant,
  sextantRolls,
  atlasBonuses,
  atlasPointsEarned,
  atlasPointsLeft,
  canAllocateAtlasNode,
  canStartHardBoss,
  canStartUberBoss,
  devKit,
  devToggleWindups,
  doomedHeld,
  ensureAtlas,
  ensureMapSettings,
  ensureSextants,
  grantBossKeys,
  grantMaps,
  hasAtlasNode,
  mapsHeld,
  MAPS_PREVIEW,
  refundAtlas,
  sextantSlots,
  startAutoRun,
  startDoomedAutoRun,
  startDoomedMap,
  startHardBoss,
  startMap,
  startUberBoss,
  startUniqueMap,
  stopAutoRun,
  toggleAutoRerollChaos,
  toggleBlockedMod,
  toggleRollNormalMaps,
  totalMapsHeld,
  uniqueMapHeld,
} from '../../engine/maps';
import type { GameState } from '../../engine/types';
import { game, useGame } from '../../game';
import { Badge, fmt, fmtTime, GameIcon, MatIcon } from '../components/common';
import { doomedArt, tierArt, tierColor, uniqueMapArt } from '../components/mapLook';
import { EnemyIcon } from '../components/EnemyIcon';
import { Icon } from '../components/Icon';
import type { Page } from '../Layout';
import { placeArt } from '../places/art';
import { PictureTabs, type PictureTab } from '../places/Bench';
import '../places/stage.css';
import '../round2-session2.css';
import '../places/portal-hall.css';

const HOUR = 60 * 60 * 1000;
/** the test kit sits this far above a tier: it has no passives spent, so it needs the margin */
const DEV_KIT_LEVELS = 14;
/** how long the device takes to open a portal before the fight page takes over */
const OPEN_MS = 900;

type DeviceTab = 'maps' | 'doomed' | 'bosses' | 'atlas';

const WING_TITLES: Record<AtlasWing, { title: string; subtitle: string }> = {
  sustain: { title: 'Sustain', subtitle: 'Map drop chance, tier-up odds, and bonus boss map drops' },
  bounty: { title: 'Bounty', subtitle: 'Currency drop rates, Item Rarity, and extra boss spoils' },
  surveying: { title: 'Surveying', subtitle: 'Sextant run charges, reward effect, and the 4th Sextant slot' },
  peril: { title: 'Peril', subtitle: 'Higher monster danger for greater yield, Unbroken Path, and Doomed Horizon' },
};

/** What sits in the device, ready to open. */
type Loaded =
  | { kind: 'tier'; tier: number }
  | { kind: 'unique'; id: UniqueMapDef['id'] }
  | { kind: 'doomed'; tier: number }
  | { kind: 'hard'; id: HardBossDef['id'] }
  | { kind: 'uber'; tier: UberBossDef['tier'] };

const sameLoaded = (a: Loaded, b: Loaded) => JSON.stringify(a) === JSON.stringify(b);


/** Whose head hangs on each boss's card. */
const HARD_FACE: Record<HardBossDef['id'], string> = { ossuar: 'boss_ossuar', mother_vael: 'boss_mother_vael', undertow: 'boss_undertow', twin_regents: 'boss_twin_regents', crownless: 'boss_crownless' };
const UBER_FACE: Record<UberBossDef['tier'], string> = { 1: 'boss_first_exile', 2: 'boss_architect_ruin', 3: 'boss_void_sovereign' };

const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V'];

/** The device's face for what's loaded: its art, colour, short mark and name. */
function face(l: Loaded): { art?: string; enemy?: string; color: string; mark: string; name: string; kicker: string } {
  switch (l.kind) {
    case 'tier':
      return { art: tierArt(l.tier), color: tierColor(l.tier), mark: String(l.tier), name: `Map Tier ${l.tier}`, kicker: mapTier(l.tier).modName };
    case 'unique': {
      const u = uniqueMapDef(l.id);
      return { art: uniqueMapArt(l.id), color: 'var(--unique)', mark: `T${u.tier}`, name: u.name, kicker: 'Unique map' };
    }
    case 'doomed': {
      const d = doomedTier(l.tier);
      return { art: doomedArt(d.tier), color: '#c0433b', mark: ROMAN[l.tier], name: d.name, kicker: 'Doomed map' };
    }
    case 'hard': {
      const hb = HARD_BOSSES.find((b) => b.id === l.id)!;
      return { enemy: HARD_FACE[hb.id], color: '#d0675b', mark: '☠', name: hb.arenaName, kicker: hb.name };
    }
    case 'uber': {
      const ub = UBER_BOSSES.find((b) => b.tier === l.tier)!;
      return { enemy: UBER_FACE[ub.tier], color: '#b06ad0', mark: ROMAN[l.tier], name: ub.arenaName, kicker: ub.name };
    }
  }
}

// ---------- the device itself ----------

/** The rune rings, the portal in the middle and the four Sextant orbs round it. */
function DeviceRing({ loaded, state, slot, onSlot }: { loaded: Loaded | null; state: 'idle' | 'loaded' | 'opening' | 'open'; slot: number | null; onSlot: (i: number) => void }) {
  const s = useGame();
  const f = loaded ? face(loaded) : null;
  const slots = sextantSlots(s);
  const sextants = ensureSextants(s);
  return (
    <div className={`md-device ${state}`} style={{ ['--portal' as string]: f?.color ?? 'var(--accent)' }}>
      <svg className="md-runes outer" viewBox="0 0 200 200" aria-hidden>
        <circle cx="100" cy="100" r="96" />
        {Array.from({ length: 24 }, (_, i) => (
          <text key={i} x="100" y="12" transform={`rotate(${i * 15} 100 100)`}>
            {'ᚠᚢᚦᚨᚱᚲᚷᚹᚺᚾᛁᛃ'[i % 12]}
          </text>
        ))}
      </svg>
      <svg className="md-runes inner" viewBox="0 0 200 200" aria-hidden>
        <circle cx="100" cy="100" r="80" strokeDasharray="2 6" />
        <circle cx="100" cy="100" r="72" />
      </svg>
      <div className="md-portal" style={f?.art ? ({ ['--art' as string]: `url(${f.art})` } as CSSProperties) : undefined}>
        <span className="md-portal-swirl" />
        <span className="md-portal-mark">{state === 'open' ? <GameIcon name="combat" size={30} /> : f?.enemy ? <EnemyIcon id={f.enemy} /> : f ? f.mark : <GameIcon name="map" size={28} />}</span>
      </div>
      <span className="md-flash" />
      {[0, 1, 2, 3].map((i) => {
        const open = i < slots;
        const sx = sextants[i];
        const mod = sx ? sextantMod(sx.modId) : null;
        return (
          <button
            key={i}
            className={`md-orb o${i} ${open ? '' : 'locked'} ${mod ? 'active' : ''} ${slot === i ? 'selected' : ''} ${sx ? sx.tier : ''}`}
            onClick={() => onSlot(i)}
            title={!open ? `Sextant slot ${i + 1}: locked` : mod ? `${mod.name}: ${mod.desc} (${sx!.charges} runs left)` : `Sextant slot ${i + 1}: empty`}
            aria-label={`Sextant slot ${i + 1}`}
          >
            {!open ? <GameIcon name="lock" size={12} /> : mod ? <b className="num">{sx!.charges}</b> : <span className="md-orb-empty">+</span>}
          </button>
        );
      })}
    </div>
  );
}

/** One fact about a map, as a small labelled tile. */
function Fact({ label, children, tone }: { label: string; children: ReactNode; tone?: string }) {
  return (
    <span className={`md-fact ${tone ?? ''}`}>
      <small>{label}</small>
      <b>{children}</b>
    </span>
  );
}

/** The three Atlas marks a tier can earn. */
function AtlasMarks({ tier }: { tier: number }) {
  const s = useGame();
  const atlas = ensureAtlas(s);
  const marks: [string, boolean][] = [
    ['Cleared', atlas.cleared.includes(tier)],
    ['Sextants full', atlas.slotted.includes(tier)],
    ['Deathless', atlas.deathless.includes(tier)],
  ];
  return (
    <span className="md-marks">
      {marks.map(([label, on]) => (
        <span key={label} className={`md-mark ${on ? 'on' : ''}`} title={`${label}: ${on ? 'done' : 'not yet'} (+1 Atlas point)`}>
          {on ? '✓' : '○'} {label}
        </span>
      ))}
    </span>
  );
}

/** The running map: where it is, what it rolled and how far along it is. */
function RunInfo({ go }: { go: (p: Page) => void }) {
  const s = useGame();
  const { run, auto } = s.maps;
  if (!run) return null;
  const zone = zoneDef(run.zoneId);
  const uDef = run.uniqueMapId ? uniqueMapDef(run.uniqueMapId) : null;
  const tDef = run.doomedTier || uDef ? null : mapTier(run.tier);
  const dDef = run.doomedTier ? doomedTier(run.doomedTier) : null;
  const mods = [
    ...(run.sextantMods ?? []).map((id) => ({ ...sextantMod(id), group: 'Sextant' })),
    ...(run.doomedMods ?? []).map((id) => DOOMED_MODS.find((m) => m.id === id)).filter((m) => !!m).map((m) => ({ ...m!, group: 'Doomed' })),
    ...(run.normalMods ?? []).map((id) => normalMapModDef(id)).filter((m) => !!m).map((m) => ({ ...m!, group: 'Rolled' })),
  ];
  // the same rule the tier cards' Auto-run used: the running tier (or Doomed tier) can be switched to auto-run
  const canAuto = !uDef && (run.doomedTier ? !(auto?.tier === run.doomedTier && !!auto?.doomed) : auto?.tier !== run.tier);
  return (
    <div className="md-info">
      <span className="md-kicker">Portal open</span>
      <h2 className="md-title">{zone.name}</h2>
      <div className="row wrap" style={{ gap: 6 }}>
        <Badge tone={dDef || uDef ? 'warn' : 'neutral'}>{uDef ? `Unique Map · Tier ${uDef.tier}` : dDef ? dDef.name : `Tier ${run.tier} · ${tDef?.modName}`}</Badge>
        {auto && <Badge tone="success">Auto-run on</Badge>}
      </div>
      <div className="md-packs">
        <span className="md-packs-bar">
          <span style={{ width: `${(1 - run.packsLeft / Math.max(1, run.packsTotal)) * 100}%` }} />
        </span>
        <span className="dim small num">
          {run.packsLeft}/{run.packsTotal} packs left
        </span>
      </div>
      {uDef && <p className="dim small md-desc">{uDef.desc} · {uDef.rewardSummary}</p>}
      {tDef && tDef.mod !== 'none' && <p className="dim small md-desc">{tDef.modDesc}</p>}
      {mods.length > 0 && (
        <div className="md-mods">
          {mods.map((m, i) => (
            <span key={`${m.id}-${i}`} className={`md-mod ${m.group.toLowerCase()}`} title={`${m.group}: ${m.desc}`}>
              {m.name}
            </span>
          ))}
        </div>
      )}
      {mods.length > 0 && (
        <details className="md-more">
          <summary>What the modifiers do</summary>
          {mods.map((m, i) => (
            <div key={`${m.id}-${i}`} className="small">
              <b>{m.name}</b> <span className="dim">({m.group})</span>: {m.desc}
            </div>
          ))}
        </details>
      )}
      <div className="md-actions">
        <button className="btn primary" onClick={() => go('combat')}>
          Watch the fight
        </button>
        {auto && (
          <button className="btn" onClick={() => game.act((st) => stopAutoRun(st))}>
            Stop after this run
          </button>
        )}
        {canAuto && (
          <button
            className="btn"
            title="Keep running this tier until your maps of it run out"
            onClick={() => game.act((st, ctx) => (run.doomedTier ? startDoomedAutoRun(st, ctx, run.doomedTier) : startAutoRun(st, ctx, run.tier)))}
          >
            Auto-run
          </button>
        )}
        <button className="btn danger" onClick={() => game.act((st) => retreat(st))}>
          Give up this map
        </button>
      </div>
    </div>
  );
}

/** A keyed boss arena in progress. */
function ArenaInfo({ go }: { go: (p: Page) => void }) {
  const s = useGame();
  return (
    <div className="md-info">
      <span className="md-kicker">Keyed arena open</span>
      <h2 className="md-title">{zoneDef(s.combat!.zoneId).name}</h2>
      <div className="md-actions">
        <button className="btn primary" onClick={() => go('combat')}>
          Watch the fight
        </button>
        <button className="btn danger" onClick={() => game.act((st) => retreat(st))}>
          Give up (key is lost)
        </button>
      </div>
    </div>
  );
}

/** What's loaded: its facts, and the buttons that open it. */
function LoadedInfo({ loaded, onOpen }: { loaded: Loaded; onOpen: (open: () => boolean | void, toCombat: boolean) => void }) {
  const s = useGame();
  const { run, auto } = s.maps;
  const atlas = ensureAtlas(s);
  const f = face(loaded);
  let facts: ReactNode = null;
  let body: ReactNode = null;
  let actions: ReactNode = null;
  if (loaded.kind === 'tier') {
    const tier = mapTier(loaded.tier);
    const held = mapsHeld(s, loaded.tier);
    const isAuto = auto?.tier === loaded.tier;
    facts = (
      <>
        <Fact label="Monster level">{tier.level}</Fact>
        <Fact label="Packs">{tier.packs}</Fact>
        <Fact label="Held" tone={held > 0 ? '' : 'bad'}>
          {fmt(held)}
        </Fact>
      </>
    );
    body = (
      <>
        <p className="small md-desc">
          {tier.mod !== 'none' && <><GameIcon name="skull" size={15} color="#ff9d8b" /> {tier.modDesc}</>}
        </p>
        <p className="small md-desc"><GameIcon name="coin" size={15} color="#ffd98a" /> More {tier.rewardDesc}</p>
        <AtlasMarks tier={loaded.tier} />
      </>
    );
    actions = (
      <>
        <button className="btn primary md-open" disabled={!!run || held <= 0} onClick={() => onOpen(() => game.act((st, ctx) => startMap(st, ctx, loaded.tier)) === null, false)}>
          Open map
        </button>
        <button className="btn" disabled={isAuto || (run ? run.tier !== loaded.tier || !!run.doomedTier : held <= 0)} onClick={() => game.act((st, ctx) => startAutoRun(st, ctx, loaded.tier))}>
          Auto-run
        </button>
      </>
    );
  } else if (loaded.kind === 'unique') {
    const u = uniqueMapDef(loaded.id);
    const held = uniqueMapHeld(s, u.id);
    facts = (
      <>
        <Fact label="Tier">{u.tier}</Fact>
        <Fact label="Monster level">{u.level}</Fact>
        <Fact label="Held" tone={held > 0 ? '' : 'bad'}>
          {fmt(held)}
        </Fact>
      </>
    );
    body = (
      <>
        <p className="small md-desc">{u.desc}</p>
        <p className="small md-desc">
          <b>Spoils:</b> {u.rewardSummary}
        </p>
        <p className="dim small md-desc md-flavour">"{u.flavour}"</p>
      </>
    );
    actions = (
      <button
        className="btn primary md-open"
        disabled={!!run || held <= 0}
        onClick={() => {
          let ok = false;
          game.act((st, ctx) => {
            ok = !startUniqueMap(st, ctx, u.id);
          });
          onOpen(() => ok, true);
        }}
      >
        Open {u.name}
      </button>
    );
  } else if (loaded.kind === 'doomed') {
    const d = doomedTier(loaded.tier);
    const held = doomedHeld(s, d.tier);
    const isAuto = auto?.tier === d.tier && !!auto?.doomed;
    const modsText = d.modCount[0] === d.modCount[1] ? `${d.modCount[0]}` : `${d.modCount[0]}–${d.modCount[1]}`;
    facts = (
      <>
        <Fact label="Monster level">{d.level}</Fact>
        <Fact label="Packs">{d.packs}</Fact>
        <Fact label="Modifiers">{modsText}</Fact>
        <Fact label="Uber Key">{Math.round(d.keyChance * 100)}%</Fact>
        <Fact label="Held" tone={held > 0 ? '' : 'bad'}>
          {fmt(held)}
        </Fact>
      </>
    );
    body = <p className="dim small md-desc">{atlas.doomedCleared?.includes(d.tier) ? 'Atlas reward claimed.' : `+${ATLAS_DOOMED_CLEAR_POINTS} Atlas points on first clear.`}</p>;
    actions = (
      <>
        <button className="btn primary md-open" disabled={!!run || held <= 0} onClick={() => onOpen(() => game.act((st, ctx) => startDoomedMap(st, ctx, d.tier)) === null, false)}>
          Open {d.name}
        </button>
        <button className="btn" disabled={isAuto || (run ? run.doomedTier !== d.tier : held <= 0)} onClick={() => game.act((st, ctx) => startDoomedAutoRun(st, ctx, d.tier))}>
          Auto-run
        </button>
      </>
    );
  } else if (loaded.kind === 'hard') {
    const hb = HARD_BOSSES.find((b) => b.id === loaded.id)!;
    const uniq = uniqueDef(hb.uniqueId);
    const held = s.storage.bank[hb.keyId] ?? 0;
    const defeated = s.bossesDefeated.includes(hb.zoneId);
    const blocker = canStartHardBoss(s, hb.id);
    facts = (
      <>
        <Fact label="Boss level">{hb.level}</Fact>
        <Fact label={hb.keyName} tone={held > 0 ? '' : 'bad'}>
          <MatIcon id={hb.keyId} size={13} /> {fmt(held)}
        </Fact>
        <Fact label="Status" tone={defeated ? 'good' : ''}>
          {defeated ? 'Defeated' : 'Undefeated'}
        </Fact>
      </>
    );
    body = (
      <>
        <p className="small md-desc">{hb.mechanicSummary}</p>
        <details className="md-more">
          <summary>How to fight it, and the spoils</summary>
          <p className="dim small">
            <b>Rule & Aim Hint:</b> {hb.ruleHint}
          </p>
          <p className="dim small">
            <b>Spoils:</b> <MatIcon id={hb.trophyId} size={12} /> {hb.trophyName} (100%) · <b>{uniq.name}</b> ({defeated ? '35%' : '100% first kill'}) ·{' '}
            {atlas.hardBossesCleared?.includes(hb.id) ? 'Atlas reward claimed' : `+${ATLAS_HARD_BOSS_CLEAR_POINTS} Atlas points`}
          </p>
        </details>
      </>
    );
    actions = (
      <button
        className="btn primary md-open"
        disabled={!!blocker}
        title={blocker ?? `Consume 1 ${hb.keyName} to open ${hb.arenaName}`}
        onClick={() => {
          let ok = false;
          game.act((st, ctx) => {
            ok = !startHardBoss(st, ctx, hb.id);
          });
          onOpen(() => ok, true);
        }}
      >
        {blocker ?? 'Enter'}
      </button>
    );
  } else {
    const ub = UBER_BOSSES.find((b) => b.tier === loaded.tier)!;
    const uniqs = ub.uniques.map((id) => uniqueDef(id));
    const held = s.storage.bank[ub.keyId] ?? 0;
    const defeated = s.bossesDefeated.includes(ub.zoneId);
    const blocker = canStartUberBoss(s, ub.tier);
    facts = (
      <>
        <Fact label="Boss level">{ub.level}</Fact>
        <Fact label={ub.keyName} tone={held > 0 ? '' : 'bad'}>
          <MatIcon id={ub.keyId} size={13} /> {fmt(held)}
        </Fact>
        <Fact label="Status" tone={defeated ? 'good' : ''}>
          {defeated ? 'Defeated' : 'Undefeated'}
        </Fact>
      </>
    );
    body = (
      <>
        <p className="small md-desc">{ub.mechanicSummary}</p>
        <details className="md-more">
          <summary>Spoils</summary>
          <p className="dim small">
            <MatIcon id={ub.sigilId} size={12} /> {ub.sigilName} (100%) · {uniqs.map((u) => u.name).join(' / ')} ({defeated ? '35%' : '100% first kill'}) ·{' '}
            {atlas.uberBossesCleared?.includes(ub.zoneId) ? 'Atlas reward claimed' : `+${ATLAS_UBER_BOSS_CLEAR_POINTS} Atlas points`}
          </p>
        </details>
      </>
    );
    actions = (
      <button
        className="btn primary md-open"
        disabled={!!blocker}
        title={blocker ?? `Consume 1 ${ub.keyName} to open ${ub.arenaName}`}
        onClick={() => {
          let ok = false;
          game.act((st, ctx) => {
            ok = !startUberBoss(st, ctx, ub.tier);
          });
          onOpen(() => ok, true);
        }}
      >
        {blocker ?? 'Enter'}
      </button>
    );
  }
  return (
    <div className="md-info" style={{ ['--portal' as string]: f.color }}>
      <span className="md-kicker">{f.kicker}</span>
      <h2 className="md-title">{f.name}</h2>
      <div className="md-facts">{facts}</div>
      {body}
      <div className="md-actions">{actions}</div>
    </div>
  );
}

/** The Sextant on one slot, and the buttons that roll a new one onto it. */
function SextantSlotPanel({ idx, onClose }: { idx: number; onClose: () => void }) {
  const s = useGame();
  const slots = sextantSlots(s);
  const slot = ensureSextants(s)[idx];
  const mod = slot ? sextantMod(slot.modId) : null;
  const sDef = slot ? sextantDef(slot.tier) : null;
  const open = idx < slots;
  const reason = (id: string) => ((s.storage.bank[id] ?? 0) > 0 ? null : 'You have none');
  const bench = useBench<string, Look>({
    stamp: JSON.stringify([slot, s.storage.bank]),
    reason,
    look: (id) => {
      const { mods, charges } = sextantRolls(s, id);
      return { reason: reason(id), headline: `${mod ? `Replaces ${mod.name} with` : 'Adds'} one of these at random, for ${charges} maps`, notes: mods.map((m) => `${m.name}: ${m.desc}`) };
    },
    run: (id) => !game.act((st, ctx) => applySextant(st, ctx, idx, id)),
    modIds: () => [],
  });
  return (
    <div className="md-slot-panel">
      <div className="row" style={{ alignItems: 'center', gap: 8 }}>
        <b>Sextant slot {idx + 1}</b>
        {!open ? (
          <Badge tone="locked">{idx === 3 ? 'Atlas: Fourth Astrolabe' : idx === 2 ? 'Map Device Lv 4' : 'Map Device Lv 2'}</Badge>
        ) : mod && slot ? (
          <Badge tone="success">{slot.charges} runs left</Badge>
        ) : (
          <Badge tone="neutral">Empty</Badge>
        )}
        <span className="grow" />
        <button className="btn sm ghost" onClick={onClose} aria-label="Close">
          ✕
        </button>
      </div>
      {open && (
        <>
          {mod && sDef ? (
            <div className="small">
              <b>{mod.name}</b> <span className="dim">({sDef.name} · Tier {mod.minMapTier}+)</span>
              <div className="dim">{mod.desc}</div>
            </div>
          ) : (
            <p className="dim small" style={{ margin: 0 }}>
              No Sextant modifier active in this slot.
            </p>
          )}
          <CraftTools bench={bench}>
            <div className="row wrap" style={{ gap: 6 }}>
              {SEXTANTS.map((sex) => (
                <CraftButton key={sex.id} bench={bench} op={sex.id} name={sex.name} mat={sex.id}>Roll {sex.tier[0].toUpperCase() + sex.tier.slice(1)} ×{s.storage.bank[sex.id] ?? 0}</CraftButton>
              ))}
              {(s.storage.bank.awakened_sextant ?? 0) > 0 && (
                <CraftButton bench={bench} op="awakened_sextant" name="Awakened Sextant" mat="awakened_sextant">Roll Awakened ×{s.storage.bank.awakened_sextant}</CraftButton>
              )}
            </div>
          </CraftTools>
          <PreviewBox bench={bench} />
        </>
      )}
    </div>
  );
}

/** Creep-Mist Orbs queued for the next map, and the ones you can still add. */
function MistLayers() {
  const s = useGame();
  const layers = s.maps.mistLayers ?? [];
  const reason = (id: MistOrbId) => (layers.length >= 3 ? 'The next map already has three layers' : skillLevel(s, 'cartography') < 70 ? 'Requires Cartography 70' : (s.storage.bank[id] ?? 0) < 1 ? 'You have none' : null);
  const bench = useBench<MistOrbId, Look>({
    stamp: JSON.stringify([layers, s.storage.bank, s.skills.cartography]),
    reason,
    look: (id) => ({ reason: reason(id), headline: `Layer ${Math.min(3, layers.length + 1)} of 3 on the next map: ${MIST_ORBS[id].desc.replace(/^A/, 'a')}`, notes: [] }),
    run: (id) => !game.act((st, ctx) => applyMistOrb(st, ctx, id)),
    modIds: () => [],
  });
  const owned = Object.values(MIST_ORBS).filter((m) => (s.storage.bank[m.id] ?? 0) > 0);
  if (!layers.length && !owned.length) return null;
  return (
    <div className="md-astro">
      <span className="md-astro-title">
        Mist on the next map <span className="dim num">{layers.length} of 3</span>
      </span>
      {layers.map((id, i) => <Badge key={`${id}${i}`} tone="success">{MIST_ORBS[id as MistOrbId]?.rewardLabel}</Badge>)}
      {owned.map((m) => (
        <CraftButton key={m.id} bench={bench} op={m.id} name={m.name} mat={m.id}><span className="sr-only">{m.name}</span> {s.storage.bank[m.id]}</CraftButton>
      ))}
      {owned.length > 0 && <div className="md-mist-preview"><PreviewBox bench={bench} /></div>}
    </div>
  );
}

/** The Sextants you hold and how many slots are working, under the device. */
function AstrolabeSummary() {
  const s = useGame();
  const slots = sextantSlots(s);
  const active = ensureSextants(s).slice(0, slots).filter((x) => !!x).length;
  return (
    <div className="md-astro" title={`Click a round slot beside the portal to roll a Sextant onto it: an extra for your next ${6 + atlasBonuses(s).sextantCharges} maps.`}>
      <span className="md-astro-title">
        Sextants <span className="dim num">{active} of {slots} in use</span>
      </span>
      {SEXTANTS.map((sex) => (
        <span key={sex.id} className="md-astro-stock" title={`${sex.name}: ${sex.desc}`}>
          <MatIcon id={sex.id} size={32} />
          <b className="num">{fmt(s.storage.bank[sex.id] ?? 0)}</b>
          <span className="dim">Tier {sex.minMapTier}+</span>
        </span>
      ))}
    </div>
  );
}

/** The device and what's loaded in it (or the portal you've opened), with the Sextant astrolabe round it. */
function DeviceStage({ loaded, picked, onOpened, go }: { loaded: Loaded | null; picked: boolean; onOpened: () => void; go: (p: Page) => void }) {
  const s = useGame();
  const [opening, setOpening] = useState(false);
  const [slot, setSlot] = useState<number | null>(null);
  const timer = useRef<number>();
  useEffect(() => () => window.clearTimeout(timer.current), []);
  const inArena = !s.maps.run && !!s.combat && isKeyedBossZone(s.combat.zoneId);
  const running = !!s.maps.run || inArena;
  const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  /** open the portal: the device flares while the run starts, then the fight page takes over if this one goes there */
  const onOpen = (open: () => boolean | void, toCombat: boolean) => {
    const ok = open();
    if (!ok) return;
    onOpened();
    setOpening(true);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(
      () => {
        setOpening(false);
        if (toCombat) go('combat');
      },
      reduced ? 0 : OPEN_MS,
    );
  };
  const runLoaded: Loaded | null = s.maps.run
    ? s.maps.run.uniqueMapId
      ? { kind: 'unique', id: s.maps.run.uniqueMapId as UniqueMapDef['id'] }
      : s.maps.run.doomedTier
        ? { kind: 'doomed', tier: s.maps.run.doomedTier }
        : { kind: 'tier', tier: s.maps.run.tier }
    : null;
  const shown = runLoaded ?? loaded;
  const state = opening ? 'opening' : running ? 'open' : shown ? 'loaded' : 'idle';
  return (
    <section className="stage md-stage portal-hall" style={{ ['--portal' as string]: shown ? face(shown).color : 'var(--accent)', backgroundImage: `url(${placeArt('portal')})` }} aria-label="Map Device">
      <div className="stage-title"><h1>Map Device</h1></div>
      <div className="md-stage-device">
        <DeviceRing loaded={shown} state={state} slot={slot} onSlot={(i) => setSlot(slot === i ? null : i)} />
        {slot !== null && <SextantSlotPanel idx={slot} onClose={() => setSlot(null)} />}
      </div>
      <div className="md-stage-info">
        {s.maps.run ? <RunInfo go={go} /> : inArena ? <ArenaInfo go={go} /> : loaded ? <LoadedInfo loaded={loaded} onOpen={onOpen} /> : <div className="md-info"><h2 className="md-title">Pick a map below</h2></div>}
        {running && picked && loaded && !(runLoaded && sameLoaded(loaded, runLoaded)) && (
          <div className="md-next">
            <span className="md-next-label">Loaded next</span>
            <LoadedInfo loaded={loaded} onOpen={onOpen} />
          </div>
        )}
      </div>
      <div className="md-stage-stock"><AstrolabeSummary /><MistLayers /></div>
    </section>
  );
}

// ---------- the maps you can load ----------

/** A map as a portal card: its painted face, tier and how many you hold. Click to load it into the device. */
function PortalCard({ art, enemy, color, mark, title, sub, held, badge, selected, running, onClick, extra }: { art?: string; enemy?: string; color: string; mark: string; title: ReactNode; sub?: ReactNode; held: number; badge?: ReactNode; selected: boolean; running?: boolean; onClick: () => void; extra?: ReactNode }) {
  return (
    <button className={`md-card ${selected ? 'selected' : ''} ${held > 0 ? '' : 'empty'} ${running ? 'running' : ''}`} style={{ ['--portal' as string]: color, ...(art ? { ['--art' as string]: `url(${art})` } : {}) }} onClick={onClick}>
      <span className="md-card-art">{enemy && <EnemyIcon id={enemy} />}</span>
      <span className="md-card-mark">{mark}</span>
      <span className="md-card-held num" title="Held">
        ×{fmt(held)}
      </span>
      <span className="md-card-body">
        <b className="md-card-title">{title}</b>
        {sub && <span className="md-card-sub">{sub}</span>}
        {badge}
        {extra}
      </span>
      {running && <span className="md-card-running">Open now</span>}
    </button>
  );
}

function TierCards({ loaded, onLoad }: { loaded: Loaded | null; onLoad: (l: Loaded) => void }) {
  const s = useGame();
  const { run } = s.maps;
  const atlas = ensureAtlas(s);
  return (
    <div className="md-cards">
      {MAP_TIERS.map((t) => {
        const l: Loaded = { kind: 'tier', tier: t.tier };
        const marks = [atlas.cleared.includes(t.tier), atlas.slotted.includes(t.tier), atlas.deathless.includes(t.tier)];
        return (
          <PortalCard
            key={t.tier}
            art={tierArt(t.tier)}
            color={tierColor(t.tier)}
            mark={String(t.tier)}
            title={`Tier ${t.tier}`}
            sub={`Lv ${t.level} · ${t.packs} packs`}
            held={mapsHeld(s, t.tier)}
            badge={<span className={`md-card-mod ${t.mod === 'none' ? '' : 'warn'}`}>{t.modName}</span>}
            extra={
              <span className="md-card-pips" title="Atlas: cleared · Sextant-slotted · deathless">
                {marks.map((on, i) => (
                  <i key={i} className={on ? 'on' : ''} />
                ))}
              </span>
            }
            selected={!!loaded && sameLoaded(loaded, l)}
            running={!!run && !run.doomedTier && !run.uniqueMapId && run.tier === t.tier}
            onClick={() => onLoad(l)}
          />
        );
      })}
    </div>
  );
}

function UniqueCards({ loaded, onLoad }: { loaded: Loaded | null; onLoad: (l: Loaded) => void }) {
  const s = useGame();
  return (
    <div className="md-cards">
      {UNIQUE_MAPS.map((u) => {
        const l: Loaded = { kind: 'unique', id: u.id };
        return (
          <PortalCard
            key={u.id}
            art={uniqueMapArt(u.id)}
            color="var(--unique)"
            mark={`T${u.tier}`}
            title={<span className="rar-unique">{u.name}</span>}
            sub={`Lv ${u.level} · ${u.packs} packs`}
            held={uniqueMapHeld(s, u.id)}
            selected={!!loaded && sameLoaded(loaded, l)}
            running={s.maps.run?.uniqueMapId === u.id}
            onClick={() => onLoad(l)}
          />
        );
      })}
    </div>
  );
}

function MapSafetyPanel({ isDoomed }: { isDoomed: boolean }) {
  const s = useGame();
  const cfg = ensureMapSettings(s);
  const chaos = s.storage.bank.chaos ?? 0;
  const mods = isDoomed ? DOOMED_MODS : NORMAL_MAP_MODS;
  const avoided = mods.filter((m) => cfg.blockedMods.includes(m.id)).length;

  return (
    <details className="card md-safety">
      <summary>
        <b>Dangers to avoid</b>
        <span className="md-safety-sum dim small">
          {avoided} avoided{cfg.autoRerollChaos && <> · rerolls with <MatIcon id="chaos" size={16} /> {fmt(chaos)}</>}
        </span>
      </summary>

      {!isDoomed && (
        <div style={{ marginBottom: 10 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={!!cfg.rollNormalMaps} onChange={() => game.act((st) => toggleRollNormalMaps(st))} />
            <span>
              <b>Add random dangers to normal maps</b> <span className="dim small">2 or 3 each, for more monsters, currency and rarity</span>
            </span>
          </label>
        </div>
      )}

      <div style={{ marginBottom: 10 }}>
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
          <input type="checkbox" checked={cfg.autoRerollChaos} onChange={() => game.act((st) => toggleAutoRerollChaos(st))} />
          <span>
            <b>Reroll dangers I avoid</b> <span className="dim small">1 Chaos Orb a try, up to 5 tries a map</span>
          </span>
        </label>
      </div>

      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
        {mods.map((m) => {
          const blocked = cfg.blockedMods.includes(m.id);
          return (
            <button key={m.id} className={`gem-chip sm md-avoid ${blocked ? 'active blocked' : ''}`} aria-pressed={blocked} title={`${m.desc}. ${blocked ? 'Avoided: click to allow it' : 'Allowed: click to avoid it'}`} onClick={() => game.act((st) => toggleBlockedMod(st, m.id))}>
              {blocked ? '✕ ' : ''}{m.name}
            </button>
          );
        })}
      </div>
    </details>
  );
}

function DoomedPanel({ loaded, onLoad }: { loaded: Loaded | null; onLoad: (l: Loaded) => void }) {
  const s = useGame();
  const unlocked = hasAtlasNode(s, 'atlas_doomed');
  return (
    <>
      <div className="md-section-head"><h2 title="Two to four dangers at once, up to 100 packs, and the best orbs in the game. Their bosses can drop Uber Keys and Fractured Orbs.">Doomed Maps</h2>{!unlocked && <span className="md-locked"><Icon name="lock" size={15} /> Take Doomed Horizon on the Atlas and Tier 8 bosses start dropping these</span>}</div>
      <div className="md-cards">
        {DOOMED_TIERS.map((d) => {
          const l: Loaded = { kind: 'doomed', tier: d.tier };
          return (
            <PortalCard
              key={d.tier}
              art={doomedArt(d.tier)}
              color="#c0433b"
              mark={ROMAN[d.tier]}
              title={d.name}
              sub={`Lv ${d.level} · ${d.packs} packs`}
              held={doomedHeld(s, d.tier)}
              selected={!!loaded && sameLoaded(loaded, l)}
              running={!!s.maps.run?.doomedTier && s.maps.run.doomedTier === d.tier}
              onClick={() => onLoad(l)}
            />
          );
        })}
      </div>
      <MapSafetyPanel isDoomed={true} />
    </>
  );
}

function BossesPanel({ loaded, onLoad }: { loaded: Loaded | null; onLoad: (l: Loaded) => void }) {
  const s = useGame();
  return (
    <>
      <div className="md-section-head"><h2 title="Keys drop from map bosses or are made with life skills. The first kill always drops the boss's own unique, later ones 35% of the time.">Hard bosses</h2></div>
      <div className="md-cards">
        {HARD_BOSSES.map((hb) => {
          const l: Loaded = { kind: 'hard', id: hb.id };
          return (
            <PortalCard
              key={hb.id}
              color="#d0675b"
              enemy={HARD_FACE[hb.id]}
              mark=""
              title={hb.name}
              sub={`Level ${hb.level}`}
              held={s.storage.bank[hb.keyId] ?? 0}
              badge={s.bossesDefeated.includes(hb.zoneId) ? <span className="md-card-mod good">✓ Defeated</span> : <span className="md-card-mod">Sure unique</span>}
              selected={!!loaded && sameLoaded(loaded, l)}
              running={s.combat?.zoneId === hb.zoneId}
              onClick={() => onLoad(l)}
            />
          );
        })}
      </div>
      <div className="md-section-head"><h2 title="Keys drop from the bosses of Doomed Maps. Every kill drops a Doom Sigil. The first drops the boss's own unique, later ones 35% of the time.">Uber bosses</h2></div>
      <div className="md-cards">
        {UBER_BOSSES.map((ub) => {
          const l: Loaded = { kind: 'uber', tier: ub.tier };
          return (
            <PortalCard
              key={ub.zoneId}
              color="#b06ad0"
              enemy={UBER_FACE[ub.tier]}
              mark={ROMAN[ub.tier]}
              title={ub.name}
              sub={`Level ${ub.level}`}
              held={s.storage.bank[ub.keyId] ?? 0}
              badge={s.bossesDefeated.includes(ub.zoneId) ? <span className="md-card-mod good">✓ Defeated</span> : <span className="md-card-mod">Sure unique</span>}
              selected={!!loaded && sameLoaded(loaded, l)}
              running={s.combat?.zoneId === ub.zoneId}
              onClick={() => onLoad(l)}
            />
          );
        })}
      </div>
    </>
  );
}

const WING_ICON: Record<AtlasWing, string> = { sustain: 'map', bounty: 'stash', surveying: 'book', peril: 'skull' };

function AtlasPanel() {
  const s = useGame();
  const atlasUnlocked = stationLevel(s, 'map_device') >= MAP_DEVICE_ATLAS_LEVEL;
  const atlas = ensureAtlas(s);
  const earned = atlasPointsEarned(s);
  const left = atlasPointsLeft(s);
  const treeViewport = useRef<HTMLDivElement>(null);
  const phone = window.innerWidth <= 900;
  const [fit, setFit] = useState(phone ? 0.56 : 0.6);
  const [selectedId, setSelectedId] = useState('sustain_1');
  const selected = ATLAS_NODES.find((node) => node.id === selectedId) ?? ATLAS_NODES[0];
  const selectedAllocated = atlas.nodes.includes(selected.id);
  const selectedBlocker = canAllocateAtlasNode(s, selected.id);
  const refundDependent = ATLAS_NODES.find((node) => {
    if (!atlas.nodes.includes(node.id) || !node.requires?.includes(selected.id)) return false;
    return !node.requires.some((required) => required !== selected.id && atlas.nodes.includes(required));
  });

  useEffect(() => {
    const viewport = treeViewport.current;
    if (!viewport) return;
    if (phone) {
      const at = { sustain: [300, 640], bounty: [980, 640], surveying: [640, 300], peril: [640, 980] }[selected.wing];
      viewport.scrollLeft = at[0] * 0.56 - viewport.clientWidth / 2;
      viewport.scrollTop = at[1] * 0.56 - viewport.clientHeight / 2;
      return;
    }
    const measure = () => setFit(Math.max(0.42, Math.min(1, (Math.min(viewport.clientWidth, viewport.clientHeight) - 4) / 1280)));
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, [phone]); // eslint-disable-line react-hooks/exhaustive-deps -- only where it opens
  const lookAt = (wing: AtlasWing) => {
    const at = { sustain: [300, 640], bounty: [980, 640], surveying: [640, 300], peril: [640, 980] }[wing];
    const v = treeViewport.current;
    v?.scrollTo({ left: at[0] * fit - v.clientWidth / 2, top: at[1] * fit - v.clientHeight / 2, behavior: 'smooth' });
    setSelectedId(ATLAS_NODES.find((n) => n.wing === wing && !n.requires?.length)!.id);
  };

  if (!atlasUnlocked) {
    return (
      <div className="md-none"><Icon name="lock" size={24} /><b>The Atlas is asleep</b><span>Upgrade the Map Device to level 2 in your Hideout.</span></div>
    );
  }

  return (
    <div className="atlas-sky">
      <div className="card atlas-summary">
        <div className="row" style={{ alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <b className="num md-points">{left}</b> point{left === 1 ? '' : 's'} to spend <span className="dim num">{earned} of {ATLAS_POINT_CAP} earned</span>
          </div>
          {atlas.nodes.length > 0 && (
            <button className="btn sm" onClick={() => game.act((st) => refundAtlas(st))}>
              Take every point back (free)
            </button>
          )}
        </div>
        <details className="md-more">
          <summary>How to earn more</summary>
          <ul className="md-earn">
            <li><b>+1</b> each map tier cleared <span className="num">{atlas.cleared.length}/10</span></li>
            <li><b>+1</b> each tier with every Sextant slot full <span className="num">{atlas.slotted.length}/10</span></li>
            <li><b>+1</b> each tier without dying <span className="num">{atlas.deathless.length}/10</span></li>
            <li><b>+{ATLAS_DOOMED_CLEAR_POINTS}</b> each Doomed tier <span className="num">{atlas.doomedCleared?.length ?? 0}/5</span></li>
            <li><b>+{ATLAS_HARD_BOSS_CLEAR_POINTS}</b> each hard boss <span className="num">{atlas.hardBossesCleared?.length ?? 0}/5</span></li>
            <li><b>+{ATLAS_UBER_BOSS_CLEAR_POINTS}</b> each Uber boss <span className="num">{atlas.uberBossesCleared?.length ?? 0}/3</span></li>
          </ul>
        </details>
      </div>
      <div className="atlas-layout">
        {phone && <div className="atlas-wings">{(Object.keys(WING_TITLES) as AtlasWing[]).map((w) => <button key={w} type="button" className={w} aria-pressed={selected.wing === w} onClick={() => lookAt(w)}><GameIcon name={WING_ICON[w]} size={24} />{WING_TITLES[w].title}</button>)}</div>}
        <div ref={treeViewport} className="atlas-tree-viewport" style={{ '--sky': `url(${placeArt('observatory')})` } as CSSProperties} aria-label="Atlas skill tree">
          <div className="atlas-tree-canvas" style={{ zoom: fit }}>
            <svg className="atlas-connections" viewBox="0 0 1280 1280" aria-hidden="true">
              {ATLAS_NODES.filter((node) => !node.requires?.length).map((node) => (
                <line key={`root-${node.id}`} x1="640" y1="640" x2={node.x} y2={node.y} className={atlas.nodes.includes(node.id) ? 'allocated' : 'open'} />
              ))}
              {ATLAS_NODES.flatMap((node) =>
                (node.requires ?? []).map((requiredId) => {
                  const required = ATLAS_NODES.find((candidate) => candidate.id === requiredId);
                  if (!required) return null;
                  const allocated = atlas.nodes.includes(node.id) && atlas.nodes.includes(requiredId);
                  const open = atlas.nodes.includes(requiredId) && !atlas.nodes.includes(node.id);
                  return <line key={`${requiredId}-${node.id}`} x1={required.x} y1={required.y} x2={node.x} y2={node.y} className={allocated ? 'allocated' : open ? 'open' : ''} />;
                }),
              )}
            </svg>
            <div className="atlas-core" aria-hidden="true">
              <span>ATLAS</span>
            </div>
            {(Object.keys(WING_TITLES) as AtlasWing[]).map((wing) => (
              <div key={wing} className={`atlas-wing-label ${wing}`}>
                <b>{WING_TITLES[wing].title}</b>
                <span>{WING_TITLES[wing].subtitle}</span>
              </div>
            ))}
            {ATLAS_NODES.map((node) => {
              const allocated = atlas.nodes.includes(node.id);
              const blocker = canAllocateAtlasNode(s, node.id);
              const available = !allocated && !blocker;
              return (
                <button
                  key={node.id}
                  className={`atlas-node ${node.wing} ${node.notable ? 'notable' : ''} ${node.keystone ? 'keystone' : ''} ${allocated ? 'allocated' : ''} ${available ? 'available' : ''} ${selected.id === node.id ? 'selected' : ''}`}
                  style={{ left: node.x, top: node.y }}
                  title={`${node.name}: ${node.desc}`}
                  aria-label={`${node.name}. ${node.desc}${allocated ? ' Allocated.' : blocker ? ` ${blocker}.` : ' Available.'}`}
                  onClick={() => setSelectedId(node.id)}
                >
                  <span><GameIcon name={WING_ICON[node.wing]} size={node.keystone ? 30 : node.notable ? 25 : 18} /></span>
                </button>
              );
            })}
          </div>
        </div>
        <aside className={`card atlas-inspector ${selected.wing}`}>
          <div className="row" style={{ alignItems: 'center', gap: 8 }}>
            <b>{selected.name}</b>
            <span className="grow" />
            {selected.keystone ? <Badge tone="warn">Keystone</Badge> : selected.notable ? <Badge tone="neutral">Notable</Badge> : null}
          </div>
          <div className="atlas-wing-name">{WING_TITLES[selected.wing].title}</div>
          <p>{selected.desc}</p>
          {selectedAllocated ? (
            <button className="btn sm" disabled={!!refundDependent} title={refundDependent ? `Required by ${refundDependent.name}` : 'Refund this Atlas point'} onClick={() => game.act((st) => refundAtlas(st, selected.id))}>
              {refundDependent ? `Required by ${refundDependent.name}` : 'Refund Point'}
            </button>
          ) : (
            <button className="btn sm primary" disabled={!!selectedBlocker} title={selectedBlocker ?? 'Spend 1 Atlas point'} onClick={() => game.act((st) => allocateAtlasNode(st, selected.id))}>
              {selectedBlocker ?? 'Allocate Point'}
            </button>
          )}
        </aside>
      </div>
    </div>
  );
}

/** The first thing to show in the device on a tab: the highest map you hold of its kind, else the first. */
function defaultLoaded(s: GameState, tab: DeviceTab): Loaded | null {
  if (tab === 'maps') {
    const held = [...MAP_TIERS].reverse().find((t) => mapsHeld(s, t.tier) > 0);
    return { kind: 'tier', tier: held?.tier ?? 1 };
  }
  if (tab === 'doomed') {
    const held = [...DOOMED_TIERS].reverse().find((d) => doomedHeld(s, d.tier) > 0);
    return { kind: 'doomed', tier: held?.tier ?? 1 };
  }
  if (tab === 'bosses') {
    const hb = HARD_BOSSES.find((b) => (s.storage.bank[b.keyId] ?? 0) > 0) ?? HARD_BOSSES[0];
    return { kind: 'hard', id: hb.id };
  }
  return null;
}

const TAB_KINDS: Record<DeviceTab, Loaded['kind'][]> = { maps: ['tier', 'unique'], doomed: ['doomed'], bosses: ['hard', 'uber'], atlas: [] };

function MapDeviceContent({ go, openGuildMaps }: { go: (p: Page) => void; openGuildMaps: () => void }) {
  const s = useGame();
  const [tab, setTab] = useState<DeviceTab>('maps');
  const [loaded, setLoaded] = useState<Loaded | null>(() => defaultLoaded(s, 'maps'));
  // a map picked by hand while a portal is open is shown under it, ready for when the run ends
  const [picked, setPicked] = useState(false);
  const load = (l: Loaded) => {
    setLoaded(l);
    setPicked(true);
  };
  const { run, tally } = s.maps;
  const earned = atlasPointsEarned(s);
  const left = atlasPointsLeft(s);
  const totalHeld = totalMapsHeld(s);
  const guildMaps = Object.values(s.account.maps ?? {}).reduce((sum, count) => sum + count, 0);
  const totalDoomed = DOOMED_TIERS.reduce((sum, d) => sum + doomedHeld(s, d.tier), 0);
  const totalKeys = HARD_BOSSES.reduce((sum, hb) => sum + (s.storage.bank[hb.keyId] ?? 0), 0) + UBER_BOSSES.reduce((sum, ub) => sum + (s.storage.bank[ub.keyId] ?? 0), 0);
  const pickTab = (t: DeviceTab) => {
    setTab(t);
    if (!loaded || !TAB_KINDS[t].includes(loaded.kind)) {
      const d = defaultLoaded(s, t);
      if (d) setLoaded(d);
    }
  };
  const atlasUnlocked = stationLevel(s, 'map_device') >= MAP_DEVICE_ATLAS_LEVEL;
  const tabs: PictureTab<DeviceTab>[] = [
    { id: 'maps', label: 'Maps', art: <GameIcon name="map" size={34} color="#cfc9ff" />, note: `${fmt(totalHeld)} held` },
    { id: 'doomed', label: 'Doomed Maps', art: <GameIcon name="map" size={34} color="#ff7468" />, note: `${fmt(totalDoomed)} held` },
    { id: 'bosses', label: 'Bosses', art: <EnemyIcon id="boss_crownless" />, note: `${fmt(totalKeys)} key${totalKeys === 1 ? '' : 's'}` },
    { id: 'atlas', label: 'Atlas', art: <Icon name="astrology" size={32} />, note: atlasUnlocked ? (left > 0 ? `${left} to spend` : `${earned} of ${ATLAS_POINT_CAP}`) : 'Map Device 2', alert: atlasUnlocked && left > 0 },
  ];
  return (
    <div className="page md-page">
      {tab === 'atlas' ? <h1 className="atlas-title">Map Device</h1> : <DeviceStage loaded={loaded} picked={picked} onOpened={() => setPicked(false)} go={go} />}

      <div className="md-shelf">
        <PictureTabs label="Map Device" tabs={tabs} value={tab} onChange={pickTab} />
        {guildMaps > 0 && <button type="button" className="btn" title="Take maps out of the Guild Stash to run them here" onClick={openGuildMaps}>{fmt(guildMaps)} more in the Guild Stash ›</button>}
      </div>

      {tab === 'maps' && (
        <>
          {totalHeld <= 0 && !run && (
            <div className="md-none">
              <b>No maps yet</b>
              <span>They drop in zones of level {MAP_DROPS.campaignMinLevel} and up.</span>
              <button type="button" className="btn" onClick={() => go('campaign')}>Go hunting</button>
              <button type="button" className="btn" onClick={() => go('cartography')}>Draw one</button>
            </div>
          )}
          <TierCards loaded={loaded} onLoad={load} />
          <div className="md-section-head">
            <h2 title="Dropped by the bosses of Tier 5 maps and up">Unique Maps</h2>
          </div>
          <UniqueCards loaded={loaded} onLoad={load} />
          <MapSafetyPanel isDoomed={false} />
        </>
      )}

      {tab === 'doomed' && <DoomedPanel loaded={loaded} onLoad={load} />}
      {tab === 'bosses' && <BossesPanel loaded={loaded} onLoad={load} />}
      {tab === 'atlas' && <AtlasPanel />}

      <div className="md-totals">
        <span>
          <b className="num">{tally.runs}</b> runs
        </span>
        {tally.runs > 0 && (
          <span>
            <b className="num">{fmtTime(tally.clearMs / tally.runs)}</b> average
          </span>
        )}
        <span>
          <b className="num">{tally.mapsFound}</b> maps found
        </span>
        <span>
          <b className="num">{tally.favoured}</b> special drops
        </span>
        <span className="md-totals-note" title={bossesOffline(s) ? 'Your skill rules answer wind-ups, so map bosses you have rules for are fought while you’re away.' : 'Set a skill rule that answers wind-ups and your character fights map bosses while you’re away.'}>
          <GameIcon name={bossesOffline(s) ? 'combat' : 'lock'} size={15} /> {bossesOffline(s) ? 'Fights bosses while you’re away' : 'Waits at bosses while you’re away'}
        </span>
      </div>

      {MAPS_PREVIEW.enabled && (
        <details className="card">
          <summary>Dev tools</summary>
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button className="btn sm" onClick={() => game.act((st) => grantMaps(st, 5))}>
              Grant 5 of each tier
            </button>
            <button
              className="btn sm"
              onClick={() =>
                game.act((st) => {
                  for (const sex of SEXTANTS) addBank(st, sex.id, 5);
                  for (const d of DOOMED_TIERS) addDoomedMaps(st, d.tier, 2);
                  for (const u of UNIQUE_MAPS) addUniqueMaps(st, u.id, 1);
                })
              }
            >
              Grant Sextants & Doomed Maps
            </button>
            <button className="btn sm" onClick={() => game.act((st) => grantBossKeys(st, 2))}>
              Grant Boss & Uber Keys
            </button>
            <button className="btn sm" onClick={() => game.act((st, ctx) => devKit(st, ctx, MAP_TIERS[0].level + DEV_KIT_LEVELS))}>
              Level {MAP_TIERS[0].level + DEV_KIT_LEVELS} + rare gear
            </button>
            <button className="btn sm" onClick={() => game.act((st) => devToggleWindups(st))}>
              Toggle wind-up rules
            </button>
            <button className="btn sm" onClick={() => game.simulateAway(HOUR)}>
              Simulate 1 h away
            </button>
            <button className="btn sm" onClick={() => game.simulateAway(8 * HOUR)}>
              Simulate 8 h away
            </button>
          </div>
        </details>
      )}
    </div>
  );
}

/** Maps: endgame areas opened at the Map Device once the campaign is complete. */
export function MapDevicePage({ go, openGuildMaps }: { go: (p: Page) => void; openGuildMaps: () => void }) {
  const s = useGame();
  if (!stationLockReason(s, 'map_device')) return <MapDeviceContent go={go} openGuildMaps={openGuildMaps} />;
  return (
    <div className="page">
      <section className="stage shut portal-hall" style={{ backgroundImage: `url(${placeArt('portal')})` }} aria-label="Map Device">
        <div className="stage-title"><h1>Map Device</h1></div>
        <div className="stage-closed"><Icon name="lock" size={28} /><b>The portal is asleep</b><span>{actOpen(FINAL_ACT) ? `Beat Act ${FINAL_ACT} to wake it.` : `Act ${FINAL_ACT} isn't out yet.`}</span><button className="btn primary" onClick={() => go('campaign')}>Show me the way</button></div>
      </section>
    </div>
  );
}
