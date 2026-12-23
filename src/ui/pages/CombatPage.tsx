import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { OrbSurface } from '../components/OrbSurface';
import { Landscape, Hero, Creature, position, FieldEffects } from '../components/FieldScene';
import { contactMs } from '../components/Strike';
import { useFieldTravel } from '../components/useFieldTravel';
import { EnemyIcon } from '../components/EnemyIcon';
import { autoChallengeUnlocked, autoFleeUnlocked, autoNextZoneUnlocked } from '../../engine/hideout';
import { mealDef } from '../../data/cooking';
import { PREP_SLOTS, prepDef } from '../../data/prep';
import { activeGemDef, DEFAULT_ATTACK } from '../../data/gems';
import { monsterMod } from '../../data/monsterMods';
import { MONSTER_PROFILES } from '../../data/monsterProfiles';
import { BOSS_FROSTBITE_MAX, BOSS_FROSTBITE_SLOW_PCT, MECHANIC_INFO, nextZones, zoneDef } from '../../data/zones';
import { CELLS, GROUND, inReach, minionInWay, MOVEMENT, MOVEMENT_ORDER, PLAYER_SPOT } from '../../engine/battlefield';
import {
  aliveMonsters,
  army,
  bossCalled,
  bossIsNext,
  canBossFarm,
  challengeBoss,
  toggleBossFarm,
  focusTarget,
  liveDps,
  lockTarget,
  monsterDps,
  nextArrival,
  canSpendLife,
  staggerMax,
  queueSkill,
  releaseNovas,
  retreat,
  setMovement,
  startCombat,
  useFlask,
  ailmentThreshold,
  shockPct,
  skillBlockedReason,
} from '../../engine/combat';
import { areaXpLabel, characterLevel } from '../../engine/character';
import { mealEffectText } from '../../engine/cooking';
import { flaskStats } from '../../engine/flasks';
import { MIN_COOLDOWN_MS, manaLabel, skillNumbers } from '../../engine/gems';
import { ASCENDANCY_BY_ID } from '../../data/ascendancies';
import { ascendancyOf } from '../../engine/ascendancy';
import { flaskCapacity, MANA_POWER_FULL_SPEND, meterLabel, meterMax, mechanicOf, overflowMax, streakCap } from '../../engine/mechanics';
import { classDef } from '../../data/classes';
import { mealTimeLeft } from '../components/PantryBoard';
import { DOOMED_MODS, doomedTier, mapTier, normalMapModDef, sextantMod } from '../../data/maps';
import { stopAutoRun } from '../../engine/maps';
import { deriveStats, zoneDebuffEffect, type Derived } from '../../engine/stats';
import { hazardText } from '../hazardText';
import type { CombatRuntime, DamageType, GameEvent, GameState, GroundKind, Minion, MonsterInstance, TargetOrder, TargetPriority } from '../../engine/types';
import { game, useGame, useGameEvent } from '../../game';
import { Art, Badge, EmptyState, fmt, GameIcon, PageHeader, ProgressBar, Tooltip } from '../components/common';
import { FlaskIcon, FlaskTip, pinFlask } from '../components/FlaskView';
import { GemIcon, GemTip, rulesLabel } from '../components/GemView';
import { LootPile } from '../components/GroundLoot';
import { buffChip } from '../buffName';
import type { Page } from '../Layout';
import { SKILL_KEYS } from './SkillGemsPage';

const DMG_COLOR: Record<DamageType, string> = {
  phys: 'var(--phys)',
  fire: 'var(--fire)',
  cold: 'var(--cold)',
  light: 'var(--light)',
  chaos: 'var(--chaos)',
};
const DMG_NAME: Record<DamageType, string> = { phys: 'Physical', fire: 'Fire', cold: 'Cold', light: 'Lightning', chaos: 'Chaos' };
const GROUND_STATUS: Record<GroundKind, string> = { burning: 'fire', chilled: 'cold', frozen: 'cold', shocked: 'bad', caustic: 'poison', stormwater: 'cold', unholy: 'bad' };

interface Floater {
  delay?: number;
  id: number;
  owner: number | 'player';
  text: string;
  cls: string;
  x: number;
  color: string;
}

let floaterId = 1;

/** Floating numbers and hit-shake counters for every card, driven by combat events. */
function useCombatFx() {
  const [floaters, setFloaters] = useState<Floater[]>([]);
  const [shakes, setShakes] = useState<Record<string, number>>({});
  const [crits, setCrits] = useState<Record<string, number>>({});
  const [usedSlot, setUsedSlot] = useState<{ slot: number; n: number } | null>(null);
  const [area, setArea] = useState<{ cells: number[]; n: number } | null>(null);
  const [lunge, setLunge] = useState(0);

  const add = useCallback((f: Omit<Floater, 'id' | 'x'>) => {
    const id = floaterId++;
    setFloaters((l) => [...l.slice(-24), { ...f, id, x: 25 + Math.random() * 50 }]);
    setTimeout(() => setFloaters((l) => l.filter((y) => y.id !== id)), 950 + (f.delay ?? 0));
  }, []);

  const onEvent = useCallback(
    (e: GameEvent) => {
      const bump = (set: typeof setShakes, key: string) => set((m) => ({ ...m, [key]: (m[key] ?? 0) + 1 }));
      if (e.t === 'skill') setUsedSlot((u) => ({ slot: e.slot, n: (u?.n ?? 0) + 1 }));
      if (e.t === 'area') setArea((a) => ({ cells: e.cells, n: (a?.n ?? 0) + 1 }));
      if (e.t === 'closeIn') setLunge((n) => n + 1);
      if (e.t !== 'hit') return;
      if (e.target === 'minion') {
        add({ owner: e.monsterUid ?? 0, text: `-${fmt(e.amount)}`, cls: '', color: e.dmgType === 'phys' ? 'var(--life-2)' : DMG_COLOR[e.dmgType] });
        bump(setShakes, String(e.monsterUid ?? 0));
      } else if (e.target === 'monster') {
        const owner = e.monsterUid ?? 0;
        if (e.evaded) add({ owner, text: 'miss', cls: 'miss', color: '' });
        else if (e.blocked) add({ owner, text: 'chained', cls: 'block', color: '' });
        else {
          add({
            owner,
            delay: e.strike && !e.dot && !matchMedia('(prefers-reduced-motion: reduce)').matches
              ? contactMs(e.strike, e.element ?? e.dmgType, !!(e.heavyHit || e.crit || e.mega)) : 0,
            text: e.mega ? `MEGA ${fmt(e.amount)}` : e.riposte ? `Riposte ${fmt(e.amount)}` : fmt(e.amount),
            cls: e.mega ? 'crit mega' : e.crit ? 'crit' : e.dot ? 'dot' : e.riposte ? 'riposte' : '',
            color: e.crit ? '' : e.dot ? 'var(--life-2)' : e.riposte ? '' : DMG_COLOR[e.dmgType],
          });
          if (!e.dot) bump(setShakes, String(owner));
          if (e.crit) bump(setCrits, String(owner));
        }
      } else if (e.evaded) add({ owner: 'player', text: 'evade', cls: 'miss', color: '' });
      else if (e.blocked) add({ owner: 'player', text: 'block', cls: 'block', color: '' });
      else {
        add({
          owner: 'player',
          text: `${e.amount || !e.es ? `-${fmt(e.amount)}${e.es ? ` (${fmt(e.es)} ES)` : ''}` : `-${fmt(e.es)} ES`}${e.absorbed ? ` (${fmt(e.absorbed)} absorbed)` : ''}`,
          cls: '',
          color: e.dmgType === 'phys' ? 'var(--life-2)' : DMG_COLOR[e.dmgType],
        });
        bump(setShakes, 'player');
      }
    },
    [add],
  );
  useGameEvent(onEvent);
  return { floaters, shakes, crits, usedSlot, area, lunge };
}

type Fx = ReturnType<typeof useCombatFx>;

function Floaters({ list }: { list: Floater[] }) {
  return (
    <div className="floaters">
      {list.map((f) => (
        <span key={f.id} className={`floater ${f.cls}`} style={{ left: `${f.x}%`, color: f.color, animationDelay: `${f.delay ?? 0}ms`, animationFillMode: 'both' }}>
          {f.text}
        </span>
      ))}
    </div>
  );
}

const shakeClass = (n?: number) => (n ? (n % 2 ? 'shake-a' : 'shake-b') : '');
const critClass = (n?: number) => (n ? (n % 2 ? 'crit-a' : 'crit-b') : '');

/** The class mechanic's meter (Rage, Momentum, Malice, Fervor) or its current effect (Mana is Power, Riposte). */
function MechanicMeter({ s, d, c }: { s: GameState; d: Derived; c: CombatRuntime }) {
  const cls = classDef(s.character.classId);
  const asc = ascendancyOf(s);
  const mech = mechanicOf(s);
  let max = 0;
  let val = 0;
  if (asc === 'wellspring') {
    max = overflowMax(d);
    val = max > 0 ? (c.mech ?? 0) / max : 0;
  } else if (mech === 'manaPower') {
    const manaTarget = (d.maxMana * MANA_POWER_FULL_SPEND) / (1 + Math.max(0, d.raw.manaPowerFull) / 100);
    const spent = c.manaSpent?.reduce((sum, p) => sum + p.amount, 0) ?? 0;
    max = manaTarget;
    val = manaTarget > 0 ? spent / manaTarget : 0;
  } else if (mech === 'riposte' && asc === 'matador') {
    max = streakCap(s);
    val = max > 0 ? (c.asc.streak ?? 0) / max : 0;
  } else {
    max = meterMax(mech, d.raw);
    val = max > 0 ? (c.mech ?? 0) / max : 0;
  }
  const label = meterLabel(s, d);
  return (
    <>
      <Tooltip
        content={
          <div className="tip">
            {cls.mechanicText}
            {asc && <div style={{ marginTop: 4 }}>{ASCENDANCY_BY_ID[asc].name}: {ASCENDANCY_BY_ID[asc].gate.desc}</div>}
          </div>
        }
      >
        {max > 0 ? (
          <ProgressBar value={val} size="md" color={cls.color} label={label} />
        ) : (
          <div className="mechanic-line" style={{ color: cls.color }}>
            {label}
          </div>
        )}
      </Tooltip>
      {asc === 'lightkeeper' && c.asc.novas > 0 && (
        <button className="btn sm" onClick={() => game.act((st, ctx) => releaseNovas(st, ctx))}>
          Release {c.asc.novas === 1 ? 'nova' : `${c.asc.novas} novas`}
        </button>
      )}
    </>
  );
}

function PlayerCard({ s, d, fx }: { s: GameState; d: Derived; fx: Fx }) {
  const c = s.combat!;
  const using = c.using ? (c.using === DEFAULT_ATTACK.id ? DEFAULT_ATTACK : activeGemDef(c.using)) : null;
  const closing = c.closingUid !== undefined ? c.monsters.find((m) => m.uid === c.closingUid) : undefined;
  const progress = aliveMonsters(c).length ? 1 - Math.max(0, c.actionMs) / c.actionTotal : 0;
  return (
    <div className={`fighter player ${shakeClass(fx.shakes.player)}`}>
      <Floaters list={fx.floaters.filter((f) => f.owner === 'player')} />
      <div className="fighter-head">
        <div className="portrait">
          <Art src={`portraits/class_${s.character.classId}`} alt={s.character.name} cover fallback={<GameIcon name="combat" size={28} color="var(--accent-2)" />} />
        </div>
        <div>
          <div className="fighter-name">{s.character.name}</div>
          <div className="muted" style={{ fontSize: 12 }}>
            Level {d.combatLevel} · {fmt(liveDps(c))} DPS
          </div>
        </div>
      </div>
      {d.maxEs > 0 && (
        <ProgressBar value={s.es / d.maxEs} size="md" color="linear-gradient(90deg, var(--es), var(--es-2))" label={`${fmt(s.es)} / ${fmt(d.maxEs)} ES`} />
      )}
      <div className="life-stack">
        <ProgressBar value={s.life / d.maxLife} size="lg" color="linear-gradient(90deg, var(--life), var(--life-2))" label={`${fmt(s.life)} / ${fmt(d.maxLife)}`} ghost />
        {c.shield > 0 && (
          <div
            className={`shield-bar ${c.shield > d.maxLife ? 'overfill' : ''}`}
            style={{ width: `${Math.min(1, c.shield / d.maxLife) * 100}%` }}
            title={`Shield ${fmt(c.shield)}`}
          >
            {c.shield > d.maxLife && <span className="shield-overfill">×{(c.shield / d.maxLife).toFixed(1)}</span>}
          </div>
        )}
      </div>
      <ProgressBar value={d.maxMana ? s.mana / d.maxMana : 0} size="md" color="linear-gradient(90deg, var(--mana), var(--mana-2))" label={`${fmt(s.mana)} / ${fmt(d.maxMana)}`} />
      {mechanicOf(s) && <MechanicMeter s={s} d={d} c={c} />}
      <div className="action-line">
        <span className="dim">{using ? (c.windup ? `Winding up ${using.name}` : using.name) : closing ? `Closing in on ${closing.name}` : 'Waiting'}</span>
        <span className="dim">{using ? `${(c.actionTotal / 1000).toFixed(1)}s ${c.windup ? 'wind-up' : using.tags.includes('attack') ? 'attack' : 'cast'}` : ''}</span>
        <ProgressBar value={progress} color={using || closing ? 'var(--accent)' : 'var(--line-2)'} />
      </div>
      <div className="status-row">
        {c.blocks > 0 && <span className="status good">Block ×{c.blocks}</span>}
        {(c.playerChillMs ?? 0) > 0 && <span className="status cold">Chilled</span>}
        {(c.playerShockMs ?? 0) > 0 && <span className="status bad">Shocked</span>}
        {[...new Set((c.playerDots ?? []).map((dot) => dot.kind))].map((kind) => <span key={kind} className="status bad">{kind[0].toUpperCase() + kind.slice(1)}</span>)}
        {c.evadeMs > 0 && <span className="status good">Evading {(c.evadeMs / 1000).toFixed(1)}s</span>}
        {c.shield > 0 && <span className="status cold">Shield {fmt(c.shield)}</span>}
        {c.ambush && <span className="status good">Mega Crit ready</span>}
        {c.ground
          .filter((g) => g.cell === PLAYER_SPOT)
          .map((g) => (
            <span key={g.kind} className={`status ${GROUND_STATUS[g.kind]}`} title={`${GROUND[g.kind].desc} A guard steps you out of it at once; Run or Flee, twice as fast.`}>
              {GROUND[g.kind].name} {(g.remainingMs / 1000).toFixed(1)}s
            </span>
          ))}
        {(c.frostbite ?? 0) > 0 && (
          <span className="status cold" title={MECHANIC_INFO.frostbite.tip}>
            Frostbite {c.frostbite}/{BOSS_FROSTBITE_MAX} · {(c.frostbite ?? 0) * BOSS_FROSTBITE_SLOW_PCT}% slower
          </span>
        )}
        {(c.frozenMs ?? 0) > 0 && <span className="status bad">Frozen solid {((c.frozenMs ?? 0) / 1000).toFixed(1)}s</span>}
        {c.overheatMs > 0 && <span className="status bad">Overheated {(c.overheatMs / 1000).toFixed(1)}s</span>}
        {d.raw.eternalHunger > 0 && aliveMonsters(c).length > 0 && (
          <span className={`status ${c.hungerMs < 2000 ? 'bad' : 'good'}`}>Hunger {(Math.max(0, c.hungerMs) / 1000).toFixed(1)}s</span>
        )}
        {c.flurryStacks > 0 && <span className="status">Flurry ×{c.flurryStacks}</span>}
        {s.meal && (
          <span className="buff" style={{ ['--flask' as string]: mealDef(s.meal.id).color }} title={mealEffectText(s, s.meal.id)}>
            {mealDef(s.meal.id).name} {mealTimeLeft(s.meal.remainingMs)}
          </span>
        )}
        {c.buffs.map((b) => {
          const { name, color } = buffChip(b);
          return (
            <span key={`${b.source}-${b.id}`} className="buff" style={{ ['--flask' as string]: color }}>
              {name} {b.stacks && b.stacks > 1 ? `×${b.stacks} ` : ''}{(b.remainingMs / 1000).toFixed(1)}s
            </span>
          );
        })}
        {PREP_SLOTS.map((slot) => {
          const active = s.prep?.active[slot];
          if (!active || active.remainingMs <= 0) return null;
          const def = prepDef(active.id);
          if (!def) return null;
          return (
            <span key={`prep-${slot}`} className="buff" style={{ ['--flask' as string]: def.color }} title={def.desc}>
              {def.name} {Math.ceil(active.remainingMs / 60_000)}m
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** A monster's rarity as shown to the player: bosses are unique. */
function rarityOf(m: MonsterInstance): 'normal' | 'magic' | 'rare' | 'unique' {
  return m.isBoss ? 'unique' : m.rarity ?? 'normal';
}

const RARITY_LABEL = { normal: 'Normal', magic: 'Magic', rare: 'Rare', unique: 'Unique' } as const;

/** A magic, rare or unique monster's modifiers, each with what it does, in its rarity's colour. */
function MonsterMods({ m }: { m: MonsterInstance }) {
  const lines: { name: string; desc: string }[] = [];
  if (m.mods?.length) {
    for (const id of m.mods) {
      const mod = monsterMod(id);
      if (mod) lines.push({ name: mod.name, desc: mod.desc });
    }
  }
  if (m.hulking) {
    lines.push({ name: 'Hulking', desc: 'Takes 60% less area, chain and piercing damage' });
  }
  if (m.isBoss && m.mechanics?.length) {
    for (const mech of m.mechanics) {
      const info = MECHANIC_INFO[mech];
      if (info) lines.push({ name: info.name, desc: info.tip });
    }
  }
  if (!lines.length) return null;
  return (
    <div className="monster-mod-list">
      {lines.map((l, i) => (
        <div key={i} className={`monster-mod-line rarity-${rarityOf(m)}`}>
          <b>{l.name}</b> <span className="muted">{l.desc}</span>
        </div>
      ))}
    </div>
  );
}

function MonsterCard({ m, target, fx }: { m: MonsterInstance; target: boolean; fx: Fx }) {
  const key = String(m.uid);
  const poison = m.dots.filter((x) => x.kind === 'poison').length;
  return (
    <div className={`fighter monster monster-rarity-${m.rarity ?? 'normal'} ${m.isBoss ? 'boss' : ''} ${target ? 'targeted' : ''} ${shakeClass(fx.shakes[key])} ${critClass(fx.crits[key])}`}>
      <Floaters list={fx.floaters.filter((f) => f.owner === m.uid)} />
      <div className="fighter-head">
        <div className="portrait small" style={{ borderColor: m.isBoss ? 'var(--life)' : undefined }}>
          <EnemyIcon id={m.defId} alt={m.name} />
        </div>
        <div style={{ minWidth: 0 }}>
          <div className={`fighter-name small rarity-${rarityOf(m)}`}>{m.name}</div>
          <div className="muted small" title={m.hulking ? 'Hulking: area, chain and piercing hits do 60% less to it' : undefined}>
            <span className={`rarity-${rarityOf(m)}`}>{m.isBoss ? 'Boss' : RARITY_LABEL[rarityOf(m)]}</span>
            {' · '}
            {m.hulking ? 'Hulking · ' : ''}Lv {m.level} · {DMG_NAME[m.dmgType]}
          </div>
        </div>
        {target && <span className="target-pip" title="Current target" />}
      </div>
      <ProgressBar value={Math.max(0, m.life) / m.maxLife} size="md" color="linear-gradient(90deg, var(--life), var(--life-2))" label={`${fmt(Math.max(0, m.life))} / ${fmt(m.maxLife)}`} ghost />
      {(m.maxEs ?? 0) > 0 && <ProgressBar value={(m.es ?? 0) / m.maxEs!} size="md" color="var(--es)" label={`ES ${fmt(m.es ?? 0)} / ${fmt(m.maxEs!)}`} />}
      {m.archetype && <div className="muted small">{MONSTER_PROFILES[m.archetype].name} · {(m.attackMs / 1000).toFixed(2)}s {m.attackKind}</div>}
      <div className="muted small">
        Armour {fmt(m.armour ?? 0)} · Evasion {fmt(m.evasion ?? 0)} · Block {m.blockChance ?? 0}% / Spell block {m.spellBlockChance ?? 0}%
        {m.attackAilment ? ` · ${m.attackAilment}` : ''}
      </div>
      {m.wardMax > 0 && <ProgressBar size="md" color="var(--ward)" value={m.ward / m.wardMax} label={`Ward ${fmt(m.ward)} · ${Math.ceil(m.wardMs / 1000)}s`} />}
      {(m.stagger ?? 0) > 0 && <ProgressBar color="var(--accent)" value={m.stagger! / staggerMax(m)} label="Stagger" />}
      {m.casting >= 0 ? (
        <>
          <ProgressBar className="cast-bar" value={1 - m.casting / m.castTotal} />
          <div className="cast-warning">
            {m.castKind === 'channel'
              ? `⚠ ${m.casts.channel.name}: growing — stun or interrupt it before it lands!`
              : m.castKind === 'nova'
              ? `⚠ ${m.casts.nova.name}: ${DMG_NAME[m.novaType].toLowerCase()} nova incoming — blocks won't stop it!`
              : `⚠ ${m.casts.slam.name}: heavy blow incoming — guard, interrupt or drink!`}
          </div>
        </>
      ) : (
        <div className="action-line">
          <span className="dim">{m.attackName}</span>
          <span className="dim">
            {(m.attackMs / 1000).toFixed(1)}s {m.attackKind === 'spell' ? 'cast' : 'attack'}
          </span>
          <ProgressBar value={m.attackTimer / m.attackMs} color="var(--dim)" className="thin" />
        </div>
      )}
      <MonsterMods m={m} />
      {m.gearCheckWarning && <div className="cast-warning">{m.gearCheckWarning}</div>}
      <div className="status-row">
        {m.chained && <span className="status bad">Chained: can't be hurt</span>}
        {m.martyr && <span className="status">Area and chain skills strike it. Click it to aim anything else</span>}
        {m.weakPoint && <span className="status warn">Weak point: strike to shatter plating!</span>}
        {m.choir && <span className="status">Choir ({m.choir}): silence to scatter singers</span>}
        {m.plated && <span className="status">Plated carapace: reduced physical damage</span>}
        {m.enraged && <span className="status bad">Enraged</span>}
        {m.stunMs > 0 && <span className="status">Stunned</span>}
        {m.frozenMs > 0 && <span className="status cold">Frozen</span>}
        {m.vulnMs > 0 && <span className="status">Armour broken</span>}
        {m.curse && <span className="status">{activeGemDef(m.curse.gemId).name}</span>}
        {m.dots.some((x) => x.kind === 'bleed') && <span className="status bad">Bleeding</span>}
        {poison > 0 && <span className="status poison">Poison ×{poison}</span>}
        {m.dots.some((x) => x.kind === 'ignite') && <span className="status fire">Ignited</span>}
      </div>
    </div>
  );
}

/** A monster as it stands on the battlefield: just enough to read the fight at a glance. Hover for the full card. */
function MonsterToken({ m, c, target, locked, fx }: { m: MonsterInstance; c: CombatRuntime; target: boolean; locked: boolean; fx: Fx }) {
  const pips: [string, string][] = [];
  if (m.stunMs > 0) pips.push(['Stunned', 'var(--text)']);
  if (m.frozenMs > 0 || m.chillMs > 0) pips.push([m.frozenMs > 0 ? 'Frozen' : 'Chilled', 'var(--cold)']);
  if (m.dots.some((x) => x.kind === 'bleed')) pips.push(['Bleeding', 'var(--life-2)']);
  if (m.dots.some((x) => x.kind === 'poison')) pips.push(['Poisoned', 'var(--poison)']);
  if (m.dots.some((x) => x.kind === 'ignite')) pips.push(['Ignited', 'var(--fire)']);
  else if (m.dots.some((x) => x.kind === 'burn')) pips.push(['Burning', 'var(--fire)']);
  if ((m.shockMs ?? 0) > 0) pips.push([`Shocked: takes ${Math.round(shockPct(m))}% more damage`, 'var(--light)']);
  const built = (n: number) => Math.round((n / ailmentThreshold(m)) * 100);
  if (m.build && built(m.build.burn) > 0) pips.push([`Burn ${built(m.build.burn)}% to Ignite`, 'var(--fire)']);
  if (m.build && built(m.build.chill) > 0) pips.push([`Chill ${built(m.build.chill)}% to Freeze`, 'var(--cold)']);
  if (m.curse) pips.push([activeGemDef(m.curse.gemId).name, 'var(--accent-2)']);
  if (m.enraged) pips.push(['Enraged', 'var(--danger)']);
  if (m.chained) pips.push(["Chained: can't be hurt", 'var(--ward)']);
  return (
    <Tooltip content={<MonsterCard m={m} target={target} fx={fx} />}>
      <div className={`bf-token monster-rarity-${rarityOf(m)} ${m.isBoss ? 'boss' : ''} ${m.martyr ? 'martyr' : ''} ${m.chained ? 'chained' : ''} ${target ? 'targeted' : ''} ${locked ? 'locked' : ''} ${m.casting >= 0 ? 'casting' : ''}`}>
        <Floaters list={fx.floaters.filter((f) => f.owner === m.uid)} />
        <Creature m={m} />
        <div className="bf-token-head">
          <span className={`bf-token-name rarity-${rarityOf(m)}`}>{m.name}</span>
          {m.rarity && m.rarity !== 'normal' && !m.isBoss && (
            <span className={`bf-rarity-badge rarity-${rarityOf(m)}`}>[{m.rarity[0].toUpperCase()}]</span>
          )}
          {m.attackKind === 'spell' && !m.isBoss && <span className="bf-ranged" title="Ranged: stops a few rings out and casts from there" />}
          {target && <span className="target-pip" title={locked ? 'Your chosen target (click to release)' : 'Current target'} />}
        </div>
        <ProgressBar value={Math.max(0, m.life) / m.maxLife} color="linear-gradient(90deg, var(--life), var(--life-2))" />
        {(m.maxEs ?? 0) > 0 && <ProgressBar value={(m.es ?? 0) / m.maxEs!} color="var(--es)" className="thin" />}
        {m.wardMax > 0 && <ProgressBar color="var(--ward)" value={m.ward / m.wardMax} className="thin" />}
        {(m.stagger ?? 0) > 0 && <ProgressBar color="var(--accent)" value={m.stagger! / staggerMax(m)} className="thin" />}
        {m.casting >= 0 ? (
          <ProgressBar className="cast-bar thin" value={1 - m.casting / m.castTotal} />
        ) : m.martyr ? (
          <span className="bf-approach">chained</span>
        ) : inReach(m) || minionInWay(m, army(c)) ? (
          <ProgressBar value={m.attackTimer / m.attackMs} color="var(--dim)" className="thin" />
        ) : (
          <span className="bf-approach">walking in…</span>
        )}
        {pips.length > 0 && (
          <div className="bf-pips">
            {pips.map(([name, color]) => (
              <span key={name} className="bf-pip" style={{ background: color }} title={name} />
            ))}
          </div>
        )}
      </div>
    </Tooltip>
  );
}

/** One of your minions on the battlefield, drawn like a monster but on your side. */
function MinionToken({ x, fx }: { x: Minion; fx: Fx }) {
  const key = String(x.uid);
  return (
    <Tooltip
      content={
        <div className="tip">
          <div className="tip-title">{x.name}</div>
          <div className="dim small">Your minion{x.taunts ? ': monsters in reach swing at it first' : ''}</div>
          <div className="small">Life {fmt(Math.max(0, x.life))} / {fmt(x.maxLife)}</div>
          {x.remainingMs !== undefined && <div className="small">Stays {(x.remainingMs / 1000).toFixed(1)}s</div>}
        </div>
      }
    >
      <div className={`bf-token minion ${x.taunts ? 'taunts' : ''} ${shakeClass(fx.shakes[key])}`}>
        <Floaters list={fx.floaters.filter((f) => f.owner === x.uid)} />
        <Creature />
        <div className="bf-token-head">
          <span className="bf-token-name">{x.name}</span>
        </div>
        <ProgressBar value={Math.max(0, x.life) / x.maxLife} color="linear-gradient(90deg, var(--es), var(--es-2))" />
        {x.remainingMs !== undefined && x.durationMs ? <ProgressBar value={x.remainingMs / x.durationMs} color="var(--dim)" className="thin" /> : null}
      </div>
    </Tooltip>
  );
}

function ArrivalTimer({ ms }: { ms: number }) {
  return <span className="bf-arrival-timer" aria-label={`Arrival in ${(ms / 1000).toFixed(1)} seconds`}>{(ms / 1000).toFixed(1)}s</span>;
}

function Battlefield({ s, c, fx, arrival, d }: { s: GameState; c: CombatRuntime; fx: Fx; d: Derived; arrival: ReturnType<typeof nextArrival> }) {
  const alive = aliveMonsters(c);
  const field=useRef<HTMLDivElement>(null);
  useFieldTravel(field,c.zoneId);
  const formation=alive.map(m=>m.uid+'-'+m.cell).join(',');
  useLayoutEffect(()=>{
    const arena=field.current!;
    // Place names at their destination so they travel with the unit, without
    // reflowing the whole field for every animation frame or target change.
    const place=()=>{
      const w=arena.clientWidth,h=arena.clientHeight;
      const units=Array.from(arena.querySelectorAll<HTMLElement>('.bf-unit,.field-player'));
      const boxes=units.map(unit=>{
        const x=parseFloat(unit.style.left)*w/100,y=parseFloat(unit.style.top)*h/100;
        return {x,y,rx:unit.offsetWidth/2,ry:unit.offsetHeight/2};
      });
      units.forEach((unit,i)=>{
        const label=unit.querySelector<HTMLElement>('.bf-token-head');
        if(!label)return;
        const body=boxes[i],rx=label.offsetWidth/2,ry=label.offsetHeight/2;
        let best=Infinity,dx=0,dy=0;
        for(const side of [-1,1]){
          for(const shift of [0,-rx*.55,rx*.55,-rx,rx]){
            const x=Math.max(rx+2,Math.min(w-rx-2,body.x+shift));
            const y=body.y+side*(body.ry+ry+2);
            let cost=Math.abs(x-body.x)+(side>0?12:0);
            if(y<ry||y>h-ry-32)cost+=5000;
            for(const b of boxes){
              const overlapX=Math.max(0,b.rx+rx+2-Math.abs(b.x-x));
              const overlapY=Math.max(0,b.ry+ry+1-Math.abs(b.y-y));
              cost+=overlapX*overlapY;
            }
            if(cost<best){best=cost; dx=x-body.x;dy=y-body.y;}
          }
        }
        label.style.translate=`calc(-50% + ${dx}px) calc(-50% + ${dy}px)`;
        boxes.push({x:body.x+dx,y:body.y+dy,rx,ry});
      });
    };
    const observer=new ResizeObserver(place);
    observer.observe(arena);
    place();
    return ()=>observer.disconnect();
  },[formation]);
  const byCell = new Map(alive.map((m) => [m.cell, m]));
  const focus = focusTarget(s);
  const stormOn = (i: number) => c.storms?.find((st) => st.cells.includes(i));
  return (
    <div ref={field} className="battlefield field-scene">
      <Landscape id={c.zoneId} terrain={zoneDef(c.zoneId).terrain} />
      <FieldEffects key={c.zoneId} />
      {CELLS.map((cell, i) => {
        const m = byCell.get(i);
        const ground = c.ground.find((g) => g.cell === i);
        const flash = fx.area?.cells.includes(i) ? (fx.area.n % 2 ? 'flash-a' : 'flash-b') : '';
        const storm = stormOn(i);
        const stormDef = storm && activeGemDef(storm.gemId);
        const arriving = arrival?.cell === i;
        return (
          <div
            key={i}
            className={`bf-cell ring-${cell.ring} ${m ? 'occupied' : ''} ${m && m === focus ? 'target' : ''} ${m?.isBoss ? 'boss' : ''} ${ground ? `ground-${ground.kind}` : ''} ${storm ? `storm storm-${stormDef!.effect.type ?? 'phys'}` : ''} ${flash} ${arriving ? 'incoming' : ''}`}
            style={position(i)}
            title={storm ? `${stormDef!.name} (${(storm.remainingMs / 1000).toFixed(1)}s)` : ground ? `${GROUND[ground.kind].name} (${(ground.remainingMs / 1000).toFixed(1)}s): ${GROUND[ground.kind].desc}` : undefined}
          >
            {arriving && <ArrivalTimer ms={arrival.ms} />}
          </div>
        );
      })}
      <div className="field-player" style={{...position(),left:'var(--hero-x,50%)'}}>
        <Hero s={s} />
        <Floaters list={fx.floaters.filter(f => f.owner === 'player')} />
        <ProgressBar value={s.life/d.maxLife} color="var(--life-2)" />
        <ProgressBar value={d.maxMana ? s.mana/d.maxMana : 0} color="var(--mana-2)" />
      </div>
      {alive.map((m) => {
        const p = position(m.cell);
        return (
          <div
            key={m.uid}
            data-fighter={m.uid}
            className={`bf-unit ${parseFloat(p.left)<23?'west':parseFloat(p.left)>77?'east':''} ${m.isBoss ? 'boss' : ''}`}
            style={{
              ...p,
              zIndex: Math.round(parseFloat(p.top)),
              transitionDuration: `${m.uid === c.closingUid ? 535 : Math.max(380, Math.min(980, m.moveMs * .92))}ms`,
              ['--dx' as string]: (parseFloat(p.left) - 50) * .21 + 'px',
              ['--dy' as string]: (parseFloat(p.top) - 49) * .18 + 'px',
              ['--entry-x' as string]: (parseFloat(p.left) - 50) * 4 + 'px',
              ['--entry-y' as string]: (parseFloat(p.top) - 49) * 2.6 + 'px',
            }}
            onClick={() => game.act((st) => lockTarget(st, m.uid))}
          >
            <MonsterToken m={m} c={c} target={m === focus} locked={m.uid === c.lockedUid} fx={fx} />
          </div>
        );
      })}
      {army(c).map((x) => {
        return (
          <div key={x.uid} className="bf-unit ally" style={{ ...position(x.cell), transitionDuration: '450ms' }}>
            <MinionToken x={x} fx={fx} />
          </div>
        );
      })}
    </div>
  );
}

export const PRIORITIES: { id: TargetPriority; label: string }[] = [
  { id: 'none', label: 'Anything' },
  { id: 'boss', label: 'Bosses first' },
  { id: 'ranged', label: 'Ranged first' },
  { id: 'ailing', label: 'Ailing first' },
];
export const ORDERS: { id: TargetOrder; label: string }[] = [
  { id: 'closest', label: 'Closest' },
  { id: 'farthest', label: 'Farthest' },
  { id: 'lowest', label: 'Lowest life' },
  { id: 'highest', label: 'Highest life' },
];

/** While a boss is chained, why your hits do nothing. Laid over the field, so it never moves the hexes, and clicks pass through to the martyrs. */
function ChainedNotice({ c }: { c: CombatRuntime }) {
  const boss = c.monsters.find((m) => m.chained);
  if (!boss) return null;
  return (
    <div className="chained-anchor">
      <div className="callout bad chained-notice">
        <b>{boss.name} is chained and can't be hurt</b> until its martyrs die. Your skills and minions go for them by themselves.
      </div>
    </div>
  );
}

function TargetingSelector({ targeting }: { targeting: { priority: TargetPriority; order: TargetOrder } }) {
  const [open, setOpen] = useState(false);
  const prio = PRIORITIES.find((p) => p.id === targeting.priority) ?? PRIORITIES[0];
  const ord = ORDERS.find((o) => o.id === targeting.order) ?? ORDERS[0];
  const update = (choice: Partial<typeof targeting>) => game.act((st) => {
    st.settings.targeting = { ...st.settings.targeting, ...choice };
    if (st.combat) st.combat.targetUid = undefined;
  });

  return (
    <div className="bf-target-container">
      <button
        type="button"
        className={`bf-target-toggle ${open ? 'active' : ''}`}
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        title={`${prio.label} · ${ord.label}`}
      >
        <span aria-hidden="true">◎</span>
        Targeting
      </button>
      {open && (
        <div className="bf-target-popover" onClick={(e) => e.stopPropagation()}>
          <div className="bf-target-section">
            <span className="dim small" style={{ fontWeight: 600 }}>Priority:</span>
            <div className="row wrap" style={{ gap: 4, marginTop: 4 }}>
              {PRIORITIES.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  className={`chip sm ${targeting.priority === p.id ? 'active' : ''}`}
                  aria-pressed={targeting.priority === p.id}
                  onClick={() => update({ priority: p.id })}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
          <div className="bf-target-section" style={{ marginTop: 8 }}>
            <span className="dim small" style={{ fontWeight: 600 }}>Order:</span>
            <div className="row wrap" style={{ gap: 4, marginTop: 4 }}>
              {ORDERS.map((o) => (
                <button
                  key={o.id}
                  type="button"
                  className={`chip sm ${targeting.order === o.id ? 'active' : ''}`}
                  aria-pressed={targeting.order === o.id}
                  onClick={() => update({ order: o.id })}
                >
                  {o.label}
                </button>
              ))}
            </div>
          </div>
          <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
            <button type="button" className="btn sm ghost" onClick={() => setOpen(false)}>Done</button>
          </div>
        </div>
      )}
    </div>
  );
}

function MovementBar({ s }: { s: GameState }) {
  return (
    <div className="travel-mode" role="group" aria-label="Movement">
      {MOVEMENT_ORDER.map(id => <button key={id} type="button"
        aria-pressed={s.settings.movement===id} title={MOVEMENT[id].desc}
        onClick={() => game.act(st => setMovement(st,id))}>
        <svg aria-hidden width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2">
          <path d={id==='flee' ? 'M8 3 3 8 8 13M14 3 9 8 14 13' : id==='run' ? 'M2 3 7 8 2 13M8 3 13 8 8 13' : 'M5 3 10 8 5 13'}/>
        </svg>{MOVEMENT[id].name}
      </button>)}
      {s.combat?.fleeing && <span className="status bad">Emergency flee</span>}
    </div>
  );
}

function CombatAutomation({ s }: { s: GameState }) {
  const options = [
    { key: 'autoFlee', label: 'Emergency flee', unlocked: autoFleeUnlocked(s), hint: 'Below 35% Life, flee until you recover to 90%.' },
    { key: 'autoBoss', label: 'Auto-challenge', unlocked: autoChallengeUnlocked(s), hint: 'Challenge a ready boss automatically.' },
    { key: 'autoNextZone', label: 'Auto next zone', unlocked: autoNextZoneUnlocked(s), hint: 'Travel onward once the zone boss is defeated and the way is open.' },
  ] as const;
  if (!options.some(option => option.unlocked)) return null;
  return (
    <div className="combat-automation" role="group" aria-label="Combat automation">
      {options.map(({ key, label, unlocked, hint }) => {
        const enabled = unlocked && !!s.settings[key];
        return (
          <button
            key={key}
            type="button"
            className={`combat-auto-toggle ${enabled ? 'active' : ''}`}
            aria-pressed={enabled}
            disabled={!unlocked}
            title={unlocked ? hint : 'Unlocked by a War Table upgrade'}
            onClick={() => game.act((st) => void (st.settings[key] = !st.settings[key]))}
          >
            <span className="combat-auto-light" aria-hidden="true" />
            {label}
          </button>
        );
      })}
    </div>
  );
}

function SkillBar({ s, d, fx, reactions, edit }: { reactions:boolean; edit:()=>void; s: GameState; d: Derived; fx?: Fx }) {
  const c = s.combat;
  return (
    <div className="cast-keys">
      {s.skillBar.map((gem, i) => {
        if ((i >= 4) !== reactions) return null;
        if (!gem)
          return (
            <button key={i} className="cast-key unused" title="Equip a skill" onClick={edit}><kbd>{SKILL_KEYS[i]}</kbd>+</button>
          );
        const def = activeGemDef(gem.gemId);
        const nums = skillNumbers(d, gem);
        // every skill has at least the 0.1 s minimum cooldown; only show real ones
        const cd = nums.cooldownMs > MIN_COOLDOWN_MS ? (c?.cooldowns[i] ?? 0) : 0;
        const cdPct = nums.cooldownMs ? cd / nums.cooldownMs : 0;
        const noMana = (nums.manaMode !== 'empower' && s.mana < nums.manaCost && !d.raw.bloodPact) || !canSpendLife(s, d, nums.lifeCost, false);
        const unusable = skillBlockedReason(d, gem);
        const flashed = fx?.usedSlot?.slot === i ? fx.usedSlot.n : 0;
        return (
          <Tooltip key={i} content={<GemTip gem={gem} state={s} />}>
            <button
              data-tut={`skill-${i}`}
              aria-label={def.name} className={`cast-key ${c?.using === gem.gemId ? 'casting-now' : ''} ${noMana ? 'nomana' : ''} ${unusable ? 'unusable' : ''} ${c?.queued === i ? 'queued' : ''} ${flashed ? (flashed % 2 ? 'used-a' : 'used-b') : ''}`}
              style={{ ['--cd' as string]: `${cdPct * 360}deg` }}
              disabled={!c}
              onClick={() => game.act((st) => queueSkill(st, i))}
            >
              <kbd>{SKILL_KEYS[i]}</kbd>
              <span className="skill-gem">
                <GemIcon def={def} size={38} dim={cd > 0 || noMana || !!unusable} />
                {cd > 0 && <span className="cd-sweep" />}
                {cd > 0 && <span className="cd-text">{(cd / 1000).toFixed(1)}</span>}
              </span>
              <span hidden>{unusable ?? rulesLabel(s, gem.rules)} · {manaLabel(nums)}</span>
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}

function FlaskBelt({ s }: { s: GameState }) {
  const inCombat = !!s.combat;
  return (
    <div className="potion-keys">
      {s.flaskSlots.map((f, i) => {
        if (!f)
          return (
            <div key={i} className="potion-key unused">
              <kbd>{i + 1}</kbd>
            </div>
          );
        const st = flaskStats(f);
        const buff = s.combat?.buffs.find((b) => b.source === 'flask' && b.id === f.flaskId);
        const ready = f.charges >= st.chargesPerUse;
        return (
          <Tooltip key={i} content={<FlaskTip f={f} />}>
            <button
              data-tut={`flask-${i}`}
              aria-label={st.def.name} className={`potion-key ${ready && inCombat ? 'ready' : ''} ${buff ? 'active' : ''} ${f.rarity === 'magic' ? 'magic' : ''}`}
              style={{ ['--flask' as string]: st.def.color }}
              disabled={!inCombat || !ready}
              onClick={() => game.act((st2, ctx) => useFlask(st2, ctx, i))}
              onContextMenu={(e) => (e.preventDefault(), pinFlask(f))}
            >
              <FlaskIcon f={f} size={36} />
              {buff && <div className="flask-timer" style={{ width: `${(buff.remainingMs / buff.durationMs) * 100}%` }} />}
              <kbd>{i + 1}</kbd>
              {f.instill && <span className="flask-auto">AUTO</span>}
              <span className="bottle-count">
                {Math.floor(f.charges)}/{flaskCapacity(s, f)}
              </span>
            </button>
          </Tooltip>
        );
      })}
    </div>
  );
}

function Matchup({ s, d, target }: { s: GameState; d: Derived; target?: MonsterInstance }) {
  const rarity = target && rarityOf(target);
  const mods = target?.mods?.map((id) => monsterMod(id)?.name).filter(Boolean) ?? [];
  if (target?.hulking) mods.push('Hulking');
  if (target?.elite) mods.push('Elite');
  if (target?.enraged) mods.push('Enraged');
  if (target?.revenant) mods.push('Revenant');

  return (
    <section className="matchup-card" aria-label="Combat matchup">
      <div className="matchup-fighter">
        <div className="portrait tiny">
          <Art src={`portraits/class_${s.character.classId}`} alt="" cover fallback={<GameIcon name="combat" size={18} />} />
        </div>
        <h3>You</h3>
        <ProgressBar value={s.life / d.maxLife} color="linear-gradient(90deg, var(--life), var(--life-2))" label={`${fmt(s.life)} / ${fmt(d.maxLife)} Life`} />
        <span className="matchup-dps">{fmt(s.combat ? liveDps(s.combat) : 0)} DPS</span>
      </div>
      <span className="matchup-versus" aria-hidden="true">vs</span>
      <div className="matchup-fighter">
        {target && rarity ? (
          <>
            <div className="portrait tiny">
              <EnemyIcon id={target.defId} />
            </div>
            <h3 className={`rarity-${rarity}`}>{target.name}</h3>
            <ProgressBar value={Math.max(0, target.life) / target.maxLife} color="linear-gradient(90deg, var(--life), var(--life-2))" label={`${fmt(Math.max(0, target.life))} / ${fmt(target.maxLife)} Life`} />
            <span className="matchup-dps">{fmt(monsterDps(target))} DPS</span>
            <span className={`matchup-traits rarity-${rarity}`}>{[RARITY_LABEL[rarity], ...mods].join(' · ')}</span>
          </>
        ) : (
          <span className="dim matchup-no-target">No enemy</span>
        )}
      </div>
    </section>
  );
}

type GlobeProps = {
  label: 'Life' | 'Mana';
  value: number;
  max: number;
  energy?: { value: number; max: number };
  barrier?: number;
  manaShare?: number;
};

function Globe({label,value,max,energy,barrier=0,manaShare=0}: GlobeProps) {
  const ratio = (v:number,cap:number) => cap ? Math.max(0,Math.min(1,v/cap)) : 0;
  const shield = energy && energy.max > 0 ? energy : null;
  const description = [
    label+' '+fmt(value)+' / '+fmt(max),
    shield && 'Energy Shield '+fmt(shield.value)+' / '+fmt(shield.max),
    barrier>0 && 'Temporary barrier '+fmt(barrier),
    manaShare>0 && 'Mind over Flesh · '+manaShare+'% of damage taken from Mana before Life',
  ].filter(Boolean).join(' · ');
  return <div className="vital" title={description} aria-label={description} role="img">
    <div className={'vital-globe '+label}>
      <div className="orb-glass">
        <div className="orb-liquid" style={{height:ratio(value,max)*100+'%'}}>
          <OrbSurface life={label==='Life'}/>
        </div>
      </div>
      {shield && <i className="energy-veil" style={{['--charge' as string]:ratio(shield.value,shield.max)*174+'deg'}}/>}
    </div>
    <div className="orb-reading">
      <div className="orb-plate">
        <span>{label}</span>
        <strong>{fmt(value)}<small> / {fmt(max)}</small></strong>
      </div>
      {shield && <div className="orb-extra energy-label">Energy Shield <b>{fmt(shield.value)} / {fmt(shield.max)}</b></div>}
      {barrier>0 && <div className="orb-extra">Barrier <b>{fmt(barrier)}</b></div>}
      {manaShare>0 && <div className="orb-extra">Mind over Flesh <b>{manaShare}%</b></div>}
    </div>
  </div>;
}

function CombatDock({s,d,fx,edit,travel,actions}: {travel:ReactNode;actions:ReactNode;s:GameState;d:Derived;fx:Fx;edit:()=>void}) {
  const c = s.combat!;
  const casting = c.using && aliveMonsters(c).length ? (c.using===DEFAULT_ATTACK.id ? DEFAULT_ATTACK : activeGemDef(c.using)) : null;
  return <section className="battle-console" aria-label="Fight controls">
    <div className="vital-rail">
      <Globe label="Life" value={s.life} max={d.maxLife} energy={{value:s.es,max:d.maxEs}} barrier={c.shield}/>
      <div className="cast-meter" title="Current action and time until it completes">
        <div>{casting && <GemIcon def={casting} size={26}/>}
          <strong>{c.fleeing ? 'Fleeing' : casting===DEFAULT_ATTACK ? (d.weaponFamily ? d.weaponFamily[0].toUpperCase()+d.weaponFamily.slice(1)+' attack' : 'Unarmed strike') : casting?.name ?? (aliveMonsters(c).length?'Watching enemies':'Exploring for the next group')}</strong>
        </div>
        <ProgressBar value={casting && c.actionTotal ? 1-Math.max(0,c.actionMs)/c.actionTotal : 0} color="linear-gradient(90deg,#a66d32,#ffe19e)" />
      </div>
      <Globe label="Mana" value={s.mana} max={d.maxMana} manaShare={d.raw.mindOverFlesh}/>
    </div>
    <div className="battle-keys">
      {travel}
      <section><h3>Rotation</h3><SkillBar s={s} d={d} fx={fx} reactions={false} edit={edit}/></section>
      <section><h3>Reactions</h3><SkillBar s={s} d={d} fx={fx} reactions edit={edit}/></section>
      <section><h3>Flasks</h3><FlaskBelt s={s}/></section>
      {actions}
    </div>
    <div className="battle-options">
      <MovementBar s={s}/><TargetingSelector targeting={s.settings.targeting}/>
      <button className="btn" onClick={edit}>Edit skills</button>
      <CombatAutomation s={s}/>
    </div>
  </section>;
}

function MapCombatBanner() {
  const s = useGame();
  const run = s.maps.run;
  if (!run) return null;
  const auto = s.maps.auto;
  const tDef = run.doomedTier ? null : mapTier(run.tier);
  const dDef = run.doomedTier ? doomedTier(run.doomedTier) : null;
  const activeSextants = (run.sextantMods ?? []).map((id) => sextantMod(id));
  const activeDoomed = (run.doomedMods ?? []).map((id) => DOOMED_MODS.find((m) => m.id === id)).filter(Boolean);
  const activeNormal = (run.normalMods ?? []).map((id) => normalMapModDef(id)).filter(Boolean);

  const hasAnyMods = (tDef && tDef.mod !== 'none') || activeDoomed.length > 0 || activeNormal.length > 0 || activeSextants.length > 0;

  return (
    <div className="card" style={{ margin: '0 0 12px 0', padding: '10px 14px' }}>
      <div className="row" style={{ alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
        <div className="row" style={{ alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
          <Badge tone={dDef ? 'warn' : 'neutral'}>
            {dDef ? dDef.name : `Map Tier ${run.tier} · ${tDef?.modName}`}
          </Badge>
          <span className="dim small num">
            {run.packsLeft}/{run.packsTotal} packs left{auto ? ' · Auto-run active' : ''}
          </span>
        </div>
        {auto && (
          <button className="btn sm ghost" onClick={() => game.act((st) => stopAutoRun(st))}>
            Stop auto-run after this map
          </button>
        )}
      </div>

      {hasAnyMods && (
        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 4 }}>
          {tDef && tDef.mod !== 'none' && (
            <div className="small row" style={{ gap: 6 }}>
              <Badge tone="warn">Tier Hazard</Badge>
              <span>{tDef.modDesc}</span>
            </div>
          )}
          {activeDoomed.length > 0 && (
            <div className="small row" style={{ gap: 6 }}>
              <Badge tone="warn">Doomed</Badge>
              <span>{activeDoomed.map((m) => `${m!.name} (${m!.desc})`).join(' · ')}</span>
            </div>
          )}
          {activeNormal.length > 0 && (
            <div className="small row" style={{ gap: 6 }}>
              <Badge tone="neutral">Affixes</Badge>
              <span>{activeNormal.map((m) => `${m!.name} (${m!.desc})`).join(' · ')}</span>
            </div>
          )}
          {activeSextants.length > 0 && (
            <div className="small row" style={{ gap: 6 }}>
              <Badge tone="success">Sextant</Badge>
              <span>{activeSextants.map((m) => `${m.name} (${m.desc})`).join(' · ')}</span>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

function LootOverlay({s,close}: {s:GameState;close:()=>void}) {
  const panel=useRef<HTMLDivElement>(null);
  useEffect(()=>{
    const previous=document.activeElement as HTMLElement|null;
    const dialog=panel.current!;
    dialog.querySelector('button')?.focus();
    const keys=(e:KeyboardEvent)=>{
      if(document.querySelector('.item-menu-backdrop'))return;
      if(e.key==='Escape'){e.stopPropagation();close();}
      if(e.key!=='Tab')return;
      const buttons=Array.from(dialog.querySelectorAll<HTMLElement>('button:enabled, a[href], [tabindex="0"]'));
      const first=buttons[0], last=buttons[buttons.length-1];
      if(e.shiftKey&&document.activeElement===first){last.focus();e.preventDefault();}
      if(!e.shiftKey&&document.activeElement===last){first.focus();e.preventDefault();}
    };
    document.addEventListener('keydown',keys,true);
    return ()=>{document.removeEventListener('keydown',keys,true);previous?.focus();};
  },[close]);
  return createPortal(<div className="modal-backdrop field-loot-screen" onClick={e=>{if(e.target===e.currentTarget)close();}}>
    <div ref={panel} role="dialog" aria-modal="true" aria-label="Battlefield loot" className="field-haul">
      <header><strong>Battlefield loot</strong><button className="btn" onClick={close}>Close ×</button></header>
      <LootPile s={s} pile="ground" />
      {s.offlineHaul.length>0 && <LootPile s={s} pile="offlineHaul" />}
    </div>
  </div>,document.body);
}

export function CombatPage({ go }: { go: (p: Page) => void }) {
  const s = useGame();
  const d = deriveStats(s);
  const c = s.combat;
  const fx = useCombatFx();
  const page=useRef<HTMLDivElement>(null);
  const zoneId=c?.zoneId;
  useLayoutEffect(()=>{
    const root=page.current, main=root?.closest<HTMLElement>('.main');
    if(!root||!main)return;
    const field=root.querySelector<HTMLElement>('.field-scene')!;
    const frame=root.querySelector<HTMLElement>('.stage-frame')!;
    const dock=root.querySelector<HTMLElement>('.battle-console')!;
    const summary=root.querySelector<HTMLElement>('.battle-details summary')!;
    const fit=()=>{
      const top=frame.getBoundingClientRect().top-main.getBoundingClientRect().top+main.scrollTop;
      const available=main.clientHeight-top-dock.offsetHeight-summary.offsetHeight-8;
      field.style.height=Math.max(main.clientWidth<760?242:278,Math.floor(available))+'px';
    };
    const resize=new ResizeObserver(fit);
    for(const el of [main,dock,summary,...root.children,...main.children])if(el!==root&&!el.classList.contains('warfront'))resize.observe(el);
    fit();
    return ()=>resize.disconnect();
  },[zoneId]);
  const [loot,setLoot]=useState(false);
  const close=useCallback(()=>setLoot(false),[]);
  useEffect(()=>{if(!c)close();},[c,close]);

  if (!c) {
    return (
      <div className="page">
        <PageHeader title="Combat">You're not fighting right now.</PageHeader>
        <div className="card">
          <EmptyState
            icon={<GameIcon name="map" size={36} color="var(--accent)" />}
            title="Pick a zone on the World Map"
            action={
              <button className="btn primary" data-tut="open-campaign" onClick={() => go('campaign')}>
                Open World Map
              </button>
            }
          >
            Max Life {fmt(d.maxLife)}{d.maxEs ? ` + ${fmt(d.maxEs)} ES` : ''} · {fmt(d.armour)} Armour · {fmt(d.evasion)} Evasion
          </EmptyState>
        </div>
        {s.offlineHaul.length > 0 && <LootPile s={s} pile="offlineHaul" />}
        {s.ground.length > 0 && <LootPile s={s} pile="ground" />}
      </div>
    );
  }

  const zone = zoneDef(c.zoneId);

  // Once this zone's boss is down, offer the zones it opened.
  const nexts = s.bossesDefeated.includes(zone.id) ? nextZones(zone.id).filter((z) => s.unlockedZones.includes(z.id)) : [];
  const kills = s.zoneKills[zone.id] ?? 0;
  const bossReady = bossIsNext(s, zone.id);
  const bossComing = bossCalled(s, zone.id);
  const areaXp = areaXpLabel(characterLevel(s), zone.levelRange);
  const bossHere = c.monsters.some((m) => m.isBoss);
  const focus = focusTarget(s);
  const arrival = nextArrival(s);
  return (
    <div ref={page} className="page combat-page">
      <header className="battle-heading">
        <div>
          <h1>{zone.name}</h1>
          <div>Zone level {zone.levelRange[0]}–{zone.levelRange[1]} · {areaXp && `${areaXp} · `}{s.maps.run ? `${s.maps.run.packsLeft}/${s.maps.run.packsTotal} packs left before ${zone.boss.name}` : c.bossFarm ? `Boss farm: ${zone.boss.name}` : bossHere ? `Fighting ${zone.boss.name}` : bossComing ? `Clear the field for ${zone.boss.name}` : bossReady ? `${zone.boss.name} is ready to fight` : `${kills}/${zone.bossEvery} until ${zone.boss.name}`}</div>
        </div>

      </header>
      {zone.debuff && !s.maps.run && <div className="callout small">{hazardText(zone.debuff, zoneDebuffEffect(s))}</div>}

      <MapCombatBanner />

      <div className="combat-stage warfront">
        <div className="bf-wrap">
          <ChainedNotice c={c} />
          <div className="stage-frame">
            <Battlefield s={s} c={c} d={d} fx={fx} arrival={arrival} />
          {c.monsters.filter(m => m.casting >= 0 && m.castKind).map(m =>
            <div key={m.uid} className="cast-warning field-warning">{m.name} · {m.casts[m.castKind!].name} in {(m.casting / 1000).toFixed(1)}s</div>)}
          </div>
          <CombatDock s={s} d={d} fx={fx} edit={() => go('skills')}
            travel={<nav className="zone-nav" aria-label="Zone controls">
            {canBossFarm(s, zone.id) && (
              <button className="btn" title={`Fight only ${zone.boss.name}, who comes back 5 seconds after each kill`} onClick={() => game.act((st) => toggleBossFarm(st))}>
                {c.bossFarm ? 'Stop boss farm' : 'Boss farm'}
              </button>
            )}
            <button className="btn" onClick={() => go('campaign')}>
              Change zone
            </button>
            <button className="btn danger" onClick={() => game.act((st) => retreat(st))}>
              Retreat to Hideout
            </button>
        </nav>}
            actions={<nav className="zone-nav progression" aria-label="Progression">
              {!s.maps.run && !c.bossFarm && !bossHere && !bossComing && <>
                {bossReady && <button className="btn boss-duel" title={zone.boss.name} data-tut="challenge-boss" onClick={() => game.act(st => challengeBoss(st))}>Challenge Boss</button>}
                {nexts.map(z => <button key={z.id} className="btn next-zone" title={z.name} onClick={() => game.act((st, ctx) => startCombat(st, ctx, z.id))}>Continue to Next Zone →{nexts.length>1 && <small>{z.name}</small>}</button>)}
              </>}
              <button className="btn tray-toggle" aria-haspopup="dialog" onClick={()=>setLoot(true)}>Loot tray <b>{s.ground.length+s.offlineHaul.length}</b></button>
            </nav>}
          />
          <details className="battle-details">
            <summary>Character and target details</summary>
            <div className="arena-side"><PlayerCard s={s} d={d} fx={fx} /><Matchup s={s} d={d} target={focus} /></div>
          </details>
        </div>
      </div>

      {loot && <LootOverlay s={s} close={close} />}
    </div>
  );
}
