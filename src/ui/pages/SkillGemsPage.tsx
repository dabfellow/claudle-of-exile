import { useRef, useState, type ReactNode } from 'react';
import {
  activeGemDef,
  RULE_LABELS,
  SKILL_AIMS,
  SKILL_BAR_SLOTS,
  SKILL_PRIORITIES,
  SUPPORT_GEMS,
  supportGemDef,
  TARGET_STATUSES,
  type GemAttr,
  type RuleCondition,
  type TacticRule,
} from '../../data/gems';
import { actOpen } from '../../data/zones';
import { GEM_ALT_QUALITY_BONUSES } from '../../data/skillingCraft';
import { applyContainmentPrism, applyFacetDust } from '../../engine/skillingCraft';
import { gemArrived } from '../../engine/progress';
import { aimLockReason, castOrder, GROUND_IN_PLAY, ruleLockReason, ruleSlots, suggestedRule } from '../../engine/automation';
import { GROUND } from '../../engine/battlefield';
import type { GroundKind } from '../../engine/types';
import {
  expandSockets,
  gemUpgradeBlock,
  gemUpgradeReady,
  gemUpgradeShort,
  gemUseReason,
  gemProgress,
  upgradeGem,
  skillNumbers,
  placeOnBar,
  removeFromBar,
  removeRule,
  setAim,
  setPriority,
  setRule,
  socketSupport,
  supportFits,
  supportReason,
  supportSlots,
  syncSockets,
  unsocketSupport,
} from '../../engine/gems';
import { deriveStats } from '../../engine/stats';
import type { GameState, SkillGemInstance, SupportGemInstance } from '../../engine/types';
import { game, useGame } from '../../game';
import { EmptyState, ProgressBar, Tabs, Tooltip } from '../components/common';
import { GEM_KINDS, GemFilters, kindMatches, type GemKind } from '../components/GemFilters';
import '../round2-session3.css';
import { GemIcon, GemTip, rulesLabel, ruleText, SupportTip } from '../components/GemView';
import { Icon } from '../components/Icon';
import { SkillLoadoutTray, SkillSets } from '../components/Loadouts';
import { CollectionPanel } from '../components/CollectionPanel';
import type { Page } from '../Layout';
import '../components/station-hero.css';
import '../components/war-table.css';

export const SKILL_KEYS = ['Q', 'W', 'E', 'R', 'T', 'Y'];

/** The War Table's attribute tints: crimson Strength, emerald Dexterity, cobalt Intelligence. */
const WT_ATTR: Record<GemAttr, string> = { str: '#ef4444', dex: '#10b981', int: '#3b82f6' };
const attrStyle = (attr: GemAttr) => ({ ['--wt-attr' as string]: WT_ATTR[attr] });

const RULE_CATEGORIES: { id: string; label: string; icon: string; conditions: RuleCondition[] }[] = [
  {
    id: 'cadence',
    label: 'Cadence & Triggers',
    icon: '⚡',
    conditions: ['always', 'manual', 'meterFull', 'exertionFull', 'notActive'],
  },
  {
    id: 'vitals',
    label: 'Vitals & Pools',
    icon: '🛡️',
    conditions: ['lifeBelow', 'lifeAbove', 'manaBelow', 'manaAbove'],
  },
  {
    id: 'enemies',
    label: 'Enemies & Bosses',
    icon: '👹',
    conditions: ['bossOnly', 'enemyCasting', 'enemyChannels', 'enemiesAtLeast', 'dangerousPack', 'targetLifeAbove'],
  },
  {
    id: 'conditions',
    label: 'Status & Ground',
    icon: '🩸',
    conditions: ['targetHas', 'targetLacks', 'onGround', 'frostbite'],
  },
];

function conditionGlyph(c: RuleCondition): string {
  for (const cat of RULE_CATEGORIES) {
    if (cat.conditions.includes(c)) return cat.icon;
  }
  return '⚔️';
}

function RuleConditionModal({
  s,
  current,
  extra,
  onSelect,
  onClose,
}: {
  s: GameState;
  current: RuleCondition;
  extra: boolean;
  onSelect: (c: RuleCondition) => void;
  onClose: () => void;
}) {
  const [category, setCategory] = useState<string>('all');
  const allConditions = (Object.keys(RULE_LABELS) as RuleCondition[]).filter(
    (k) => (!extra || (k !== 'always' && k !== 'manual')) && (!RULE_LABELS[k].act || actOpen(RULE_LABELS[k].act))
  );

  const filtered = category === 'all'
    ? allConditions
    : allConditions.filter((k) => RULE_CATEGORIES.find((c) => c.id === category)?.conditions.includes(k));

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="card modal rule-modal" onClick={(e) => e.stopPropagation()}>
        <div className="card-title">
          <span>Choose Combat Rule Trigger</span>
          <span className="grow" />
          <button className="btn sm ghost" title="Close" onClick={onClose}>
            <Icon name="close" size={12} />
          </button>
        </div>
        <div className="rule-modal-categories">
          <button
            type="button"
            className={`chip sm ${category === 'all' ? 'active' : ''}`}
            onClick={() => setCategory('all')}
          >
            All Conditions
          </button>
          {RULE_CATEGORIES.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className={`chip sm ${category === cat.id ? 'active' : ''}`}
              onClick={() => setCategory(cat.id)}
            >
              {cat.icon} {cat.label}
            </button>
          ))}
        </div>
        <div className="rule-modal-grid">
          {filtered.map((k) => {
            const reason = ruleLockReason(s, k);
            const isSelected = current === k;
            return (
              <button
                key={k}
                type="button"
                className={`rule-opt-card ${isSelected ? 'active' : ''}`}
                disabled={!!reason}
                onClick={() => {
                  onSelect(k);
                  onClose();
                }}
              >
                <div className="rule-opt-title">
                  <span>{conditionGlyph(k)}</span>
                  <b>{RULE_LABELS[k].label}</b>
                </div>
                {reason ? (
                  <span className="chip bad xs" style={{ marginTop: 2 }}>{reason}</span>
                ) : (
                  <span className="dim xs">Available trigger</span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** One rule slot. Categorized button opens the condition picker; values and status options use interactive chips. */
function RuleSlot({ s, slot, index, rule, extra }: { s: GameState; slot: number; index: number; rule: TacticRule; extra: boolean }) {
  const [picking, setPicking] = useState(false);
  const meta = RULE_LABELS[rule.when];
  const locked = ruleLockReason(s, rule.when);
  const set = (next: TacticRule) => game.act((st) => setRule(st, slot, index, { ...next, aim: rule.aim }));

  const stepVal = (delta: number) => {
    const cur = rule.value ?? meta.defaultValue ?? 0;
    const max = meta.max ?? (meta.unit === '%' ? 100 : 5);
    const next = Math.max(0, Math.min(max, cur + delta));
    set({ when: rule.when, value: next });
  };

  return (
    <div className="rule-card">
      <div className="rule-head">
        {extra && <span className="chip dim xs" style={{ fontWeight: 700 }}>AND</span>}
        <button
          type="button"
          className={`rule-condition-btn ${locked ? 'is-locked' : ''}`}
          onClick={() => setPicking(true)}
          title="Click to choose a rule trigger condition"
        >
          <span className="glyph">{conditionGlyph(rule.when)}</span>
          <b>{RULE_LABELS[rule.when].label}</b>
          <span className="arrow">▾</span>
        </button>
        {locked && <span className="chip bad xs">{locked}</span>}
        <span className="grow" />
        {extra && (
          <button className="btn sm ghost" title="Remove this rule" onClick={() => game.act((st) => removeRule(st, slot, index))}>
            <Icon name="close" size={12} />
          </button>
        )}
      </div>

      {(meta.status || meta.ground || meta.unit !== undefined) && (
        <div className="rule-params">
          {meta.status && (
            <div className="rule-chip-group">
              <span className="dim small">Target status:</span>
              <div className="row wrap" style={{ gap: 4 }}>
                {TARGET_STATUSES.map((x) => (
                  <button
                    key={x.id}
                    type="button"
                    className={`chip sm status-chip status-${x.id} ${rule.status === x.id ? 'active' : ''}`}
                    onClick={() => set({ when: rule.when, status: x.id })}
                  >
                    {x.label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {meta.ground && (
            <div className="rule-chip-group">
              <span className="dim small">Standing on:</span>
              <div className="row wrap" style={{ gap: 4 }}>
                {(Object.keys(GROUND) as GroundKind[]).map((k) => (
                  <button
                    key={k}
                    type="button"
                    disabled={!GROUND_IN_PLAY.has(k)}
                    className={`chip sm ground-chip ground-${k} ${rule.ground === k ? 'active' : ''}`}
                    onClick={() => set({ when: rule.when, ground: k })}
                    title={GROUND_IN_PLAY.has(k) ? '' : 'Nothing lays this yet'}
                  >
                    {GROUND[k].name}
                  </button>
                ))}
              </div>
            </div>
          )}

          {meta.unit !== undefined && (
            <div className="rule-stepper-row">
              <span className="dim small">Threshold:</span>
              <div className="row" style={{ gap: 4, alignItems: 'center' }}>
                <button
                  type="button"
                  className="btn sm ghost"
                  disabled={(rule.value ?? meta.defaultValue ?? 0) <= 0}
                  onClick={() => stepVal(meta.unit === '%' ? -10 : -1)}
                >
                  -
                </button>
                <input
                  className="input sm rule-num-input"
                  type="number"
                  min={0}
                  max={meta.max ?? (meta.unit === '%' ? 100 : 5)}
                  value={rule.value ?? meta.defaultValue}
                  onChange={(e) => set({ when: rule.when, value: Number(e.target.value) })}
                />
                <button
                  type="button"
                  className="btn sm ghost"
                  disabled={(rule.value ?? meta.defaultValue ?? 0) >= (meta.max ?? (meta.unit === '%' ? 100 : 5))}
                  onClick={() => stepVal(meta.unit === '%' ? 10 : 1)}
                >
                  +
                </button>
                <span className="dim small">{meta.unit}</span>
                {meta.unit === '%' && (
                  <div className="row" style={{ gap: 3, marginLeft: 6 }}>
                    {[25, 50, 75].map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        className={`chip xs ${rule.value === pct ? 'active' : ''}`}
                        onClick={() => set({ when: rule.when, value: pct })}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {picking && (
        <RuleConditionModal
          s={s}
          current={rule.when}
          extra={extra}
          onSelect={(when) => {
            set({
              when,
              value: RULE_LABELS[when].defaultValue,
              status: RULE_LABELS[when].status ? 'bleeding' : undefined,
              ground: RULE_LABELS[when].ground ? 'burning' : undefined,
            });
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}

/** Where the skill's rules send it. Rendered as tactile aim chips instead of a dropdown. */
function RuleAim({ s, slot, gem }: { s: GameState; slot: number; gem: SkillGemInstance }) {
  const { weaponPct, base } = activeGemDef(gem.gemId).effect;
  if (!weaponPct && !base) return null;
  const locked = aimLockReason(s);
  const currentAim = gem.rules.find((r) => r.aim)?.aim;

  return (
    <div className="rule-aim-panel">
      <span className="dim small" style={{ fontWeight: 600 }}>Aim at:</span>
      <div className="row wrap" style={{ gap: 4 }}>
        <button
          type="button"
          className={`chip sm aim-chip ${!currentAim ? 'active' : ''}`}
          disabled={!!locked}
          onClick={() => game.act((st) => setAim(st, slot, undefined))}
        >
          Usual target
        </button>
        {SKILL_AIMS.map((x) => {
          const active = currentAim === x.id;
          return (
            <button
              key={x.id}
              type="button"
              className={`chip sm aim-chip ${active ? 'active' : ''}`}
              disabled={!!locked}
              onClick={() => game.act((st) => setAim(st, slot, x.id))}
            >
              {x.label}
            </button>
          );
        })}
      </div>
      {locked && <span className="chip bad xs">{locked}</span>}
    </div>
  );
}

function RuleEditor({ s, slot, gem }: { s: GameState; slot: number; gem: SkillGemInstance }) {
  const suggested = suggestedRule(s, activeGemDef(gem.gemId));
  const manual = gem.rules[0].when === 'manual';
  const canAdd = !manual && gem.rules.length < ruleSlots(s);
  return (
    <div className="rule-editor-wrapper">
      <div className="rule-cards-list">
        {gem.rules.map((rule, i) => (
          <RuleSlot key={i} s={s} slot={slot} index={i} rule={rule} extra={i > 0} />
        ))}
      </div>
      <RuleAim s={s} slot={slot} gem={gem} />
      <div className="rule-editor" style={{ marginTop: 8 }}>
        {canAdd && (
          <button className="btn sm primary" title="Fire only when this rule passes too" onClick={() => game.act((st) => setRule(st, slot, gem.rules.length, { when: 'bossOnly' }))}>
            + Add a rule
          </button>
        )}
        {manual && suggested.when !== 'manual' && (
          <button className="btn sm ghost" data-tut="suggested-rule" title="Automate this skill with its suggested rule" onClick={() => game.act((st) => setRule(st, slot, 0, suggested))}>
            Suggested: {ruleText(suggested)}
          </button>
        )}
        {s.combat?.queued === slot && <span className="chip">queued</span>}
        <span className="dim small">
          {gem.rules.length} of {ruleSlots(s)} rule slots
        </span>
      </div>
    </div>
  );
}

/**
 * Shows once a gem has the xp for its next level. Greyed out, with the reason, when that level would need more
 * character level or attribute than you have, since the skill would stop working.
 */
function UpgradeButton({ s, gem }: { s: GameState; gem: SkillGemInstance }) {
  if (!gemUpgradeReady(gem)) return null;
  const d = deriveStats(s, []);
  const block = gemUpgradeBlock(d.combatLevel, d.attributes, gem) ?? gemUpgradeShort(s, gem);
  return (
    <button
      className="btn sm primary gem-upgrade"
      disabled={!!block}
      title={block ?? `Take ${activeGemDef(gem.gemId).name} to level ${gem.level + 1}`}
      onClick={() => game.act((st, ctx) => upgradeGem(st, ctx, gem.uid))}
    >
      Upgrade to Lv {gem.level + 1}
      {block && <span className="gem-upgrade-why">{block}</span>}
    </button>
  );
}

/** Facet Dust and Containment Prisms, for a skill gem and the supports in it. Shown once you own either. */
function GemFacetCraft({ s, gem }: { s: GameState; gem: SkillGemInstance }) {
  const [note, setNote] = useState<string | null>(null);
  const dust = s.storage.bank.facet_dust ?? 0;
  const prisms = s.storage.bank.containment_prism ?? 0;
  if (!dust && !prisms) return null;
  const rows = [
    { uid: gem.uid, support: false, name: activeGemDef(gem.gemId).name, g: gem },
    ...gem.supports.flatMap((x) => (x ? [{ uid: x.uid, support: true, name: supportGemDef(x.supportId).name, g: x }] : [])),
  ];
  return (
    <details>
      <summary className="small">Facet Dust ×{dust} · Containment Prism ×{prisms}</summary>
      {rows.map((r) => (
        <div key={r.uid} className="row wrap" style={{ gap: 6, marginTop: 4 }}>
          <span className="small">
            {r.name}{r.g.quality ? <span className="dim"> +{r.g.quality}% {r.g.altQuality ?? ''}</span> : null}{r.g.corrupted && <span className="bad"> Corrupted</span>}
          </span>
          {(['divergent', 'phantasmal'] as const).map((q) => (
            <button key={q} className="btn sm" disabled={dust < 2 || !!r.g.corrupted} title={GEM_ALT_QUALITY_BONUSES[q].desc}
              onClick={() => setNote(game.act((st, ctx) => applyFacetDust(st, ctx, r.uid, r.support, q)) ?? `${r.name}: ${GEM_ALT_QUALITY_BONUSES[q].label}`)}>
              {GEM_ALT_QUALITY_BONUSES[q].label} (2)
            </button>
          ))}
          <button className="btn sm danger" disabled={prisms < 1 || !!r.g.corrupted} title="Corrupts the gem for good: better, unchanged, or a level lower"
            onClick={() => { const res = game.act((st, ctx) => applyContainmentPrism(st, ctx, r.uid, r.support)); setNote(res.error ?? res.outcome ?? null); }}>
            Prism (1)
          </button>
        </div>
      ))}
      {note && <div className="small">{note}</div>}
    </details>
  );
}

/** One slot of the bar, drawn like the combat skill bar: click to set it up below. */
type SlotProps = { s: GameState; slot: number; selected: boolean; rank: number; onSelect: () => void };

function SlotTile(props: SlotProps) {
  const gem = props.s.skillBar[props.slot];
  return (
    <div className="slot-wrap wt-pedestal-wrap">
      <SlotButton {...props} />
      {gem && gemUpgradeReady(gem) && !props.selected && <span className="wt-ready" title="Ready to upgrade">▲</span>}
    </div>
  );
}

/** A skill's support sockets as linked PoE-style sockets: filled ones show the support, empty ones a dark well. */
function LinkedSockets({ gem }: { gem: SkillGemInstance }) {
  const n = supportSlots(gem);
  if (!n) return <span className="wt-links none dim">No support sockets</span>;
  return (
    <span className="wt-links" aria-label={`${gem.supports.filter(Boolean).length} of ${n} supports socketed`}>
      {Array.from({ length: n }, (_, i) => {
        const sup = gem.supports[i];
        const def = sup ? supportGemDef(sup.supportId) : null;
        return (
          <span key={i} className="wt-link-cell">
            {i > 0 && <span className={`wt-link-bar ${sup && gem.supports[i - 1] ? 'lit' : ''}`} aria-hidden="true" />}
            <span className={`wt-socket ${def ? 'wt-socket-filled' : 'wt-socket-open'}`} style={def ? attrStyle(def.attr) : undefined}>
              {def && <GemIcon def={def} size={17} support />}
            </span>
          </span>
        );
      })}
    </span>
  );
}

function SlotButton({ s, slot, selected, rank, onSelect }: SlotProps) {
  const gem = s.skillBar[slot];
  if (!gem) {
    return (
      <button className={`skill-btn empty setup wt-pedestal ${selected ? 'target' : ''}`} aria-pressed={selected} onClick={onSelect}>
        <span className="slot-key">{SKILL_KEYS[slot]}</span>
        <span className="dim small">Empty</span>
      </button>
    );
  }
  syncSockets(gem);
  const def = activeGemDef(gem.gemId);
  const stats = deriveStats(s, []);
  const nums = skillNumbers(stats, gem);
  const locked = gemUseReason(stats.combatLevel, stats.attributes, gem);
  return (
    <Tooltip content={<GemTip gem={gem} state={s} />}>
      <button className={`skill-btn setup wt-pedestal filled ${selected ? 'target' : ''}`} style={attrStyle(def.attr)} aria-pressed={selected} onClick={onSelect}>
        <span className="slot-key">{SKILL_KEYS[slot]}</span>
        {rank >= 0 && (
          <span className="wt-crest num" title={`${ordinal(rank + 1)} in cast order`}>
            #{rank + 1}
          </span>
        )}
        <span className="skill-gem wt-gem-well">
          <GemIcon def={def} size={30} />
        </span>
        <span className="skill-name">{def.name}</span>
        <span className="skill-meta">
          Lv {gem.level} ·{' '}
          {nums.lifeCost > 0 && <span style={{ color: 'var(--life-2)' }}>{nums.lifeCost} life </span>}
          {nums.manaCost > 0 && <span style={{ color: 'var(--mana-2)' }}>{nums.manaCost} mana</span>}
          {!nums.lifeCost && !nums.manaCost && <span className="dim">free</span>}
        </span>
        <LinkedSockets gem={gem} />
        <span className={`skill-rule wt-rule-pill ${locked ? 'locked' : ''}`}>{locked ?? rulesLabel(s, gem.rules)}</span>
      </button>
    </Tooltip>
  );
}

const ordinal = (n: number) => `${n}${n === 1 ? 'st' : n === 2 ? 'nd' : n === 3 ? 'rd' : 'th'}`;

/** The banner over both Skills tabs: Kivshenko's council of war, the crest, the title and whatever docks on the right. */
function WarTableBanner({ subtitle, children }: { subtitle: ReactNode; children?: ReactNode }) {
  return (
    <header className="card wt-hero station-hero">
      <div className="wt-crest-emblem" aria-hidden="true">
        <span className="wt-crest-gem str" />
        <span className="wt-crest-gem dex" />
        <span className="wt-crest-gem int" />
      </div>
      <div className="wt-hero-text">
        <h1>
          Skills <small>The War Table</small>
        </h1>
        <p>{subtitle}</p>
      </div>
      {children && <div className="wt-hero-dock">{children}</div>}
    </header>
  );
}

/** The support sockets of one skill. The chosen one is where the next support you click in the bag goes. */
function Sockets({ s, gem, target, onPick }: { s: GameState; gem: SkillGemInstance; target: number | undefined; onPick: (socket: number) => void }) {
  return (
    <div className="wt-sockets">
      {Array.from({ length: supportSlots(gem) }, (_, i) => {
        const sup = gem.supports[i];
        const def = sup ? supportGemDef(sup.supportId) : null;
        return (
          <div key={i} className={`wt-socket-row ${target === i ? 'open' : ''} ${def ? 'filled' : ''}`} style={def ? attrStyle(def.attr) : undefined}>
            <button type="button" className="wt-socket-pick" aria-pressed={target === i} onClick={() => onPick(i)}>
              <span className={`wt-socket ${def ? 'wt-socket-filled' : 'wt-socket-open'}`}>{def && <GemIcon def={def} size={20} support />}</span>
              <span className="wt-socket-text">
                <b>{def ? def.name : 'Empty socket'}</b>
                <span className="dim small">{def ? def.desc : target === i ? 'Pick a support from the bag' : 'Click, then pick a support'}</span>
              </span>
            </button>
            {def && (
              <button type="button" className="btn sm ghost" title={`Take out ${def.name}`} aria-label={`Take out ${def.name}`} onClick={() => game.act((st) => unsocketSupport(st, gem.uid, i))}>
                <Icon name="close" size={11} />
              </button>
            )}
          </div>
        );
      })}
      {supportSlots(gem) === 0 && <div className="dim small">This skill has no support sockets yet.</div>}
      {(s.storage.bank.expansion ?? 0) > 0 && gem.extraSlots < 1 && (
        <button className="btn sm" onClick={() => game.act((st, ctx) => expandSockets(st, ctx, gem.uid))}>
          + Socket (Orb of Expansion)
        </button>
      )}
    </div>
  );
}

/** Everything about the selected skill: its supports, rules, priority and place on the bar. */
function SkillSetup({ s, slot, target, onPickSocket, onMove }: { s: GameState; slot: number; target: number | undefined; onPickSocket: (socket: number) => void; onMove: (slot: number) => void }) {
  const gem = s.skillBar[slot];
  if (!gem) {
    return (
      <section className="card wt-setup wt-panel" aria-label="Skill setup">
        <div className="card-title">
          <span className="slot-key">{SKILL_KEYS[slot]}</span> Empty slot
        </div>
        <EmptyState small>Click a skill gem in the bag to put it here.</EmptyState>
      </section>
    );
  }
  const def = activeGemDef(gem.gemId);
  return (
    <section className="card wt-setup wt-panel" aria-label="Skill setup" style={attrStyle(def.attr)}>
      <div className="wt-setup-head">
        <span className="slot-key">{SKILL_KEYS[slot]}</span>
        <Tooltip content={<GemTip gem={gem} state={s} />}>
          <span>
            <GemIcon def={def} size={36} />
          </span>
        </Tooltip>
        <div className="wt-setup-name">
          <b>{def.name}</b> <span className="nav-badge">Lv {gem.level}</span>
          <div className="dim small">{def.desc}</div>
        </div>
        <button className="btn sm ghost" onClick={() => game.act((st) => removeFromBar(st, slot))}>
          Remove
        </button>
      </div>
      <ProgressBar value={gemProgress(gem)} color="var(--gem)" className="thin" />
      <UpgradeButton s={s} gem={gem} />

      <div className="section-label">Supports</div>
      <Sockets s={s} gem={gem} target={target} onPick={onPickSocket} />

      <div className="section-label">Rules</div>
      <RuleEditor s={s} slot={slot} gem={gem} />

      <div className="wt-setup-split">
        <div>
          <div className="section-label" title="High skills are tried before Normal, Normal before Low. Within one, cooldown and area skills go first, then by bar slot.">
            Priority
          </div>
          <div className="prio-pick">
            {SKILL_PRIORITIES.map((p) => (
              <button key={p.id} className={`gem-chip ${gem.priority === p.id ? 'active' : ''}`} onClick={() => game.act((st) => setPriority(st, slot, p.id))}>
                {p.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="section-label">Bar slot</div>
          <div className="prio-pick">
            {SKILL_KEYS.map((k, i) => (
              <button
                key={k}
                className={`gem-chip ${i === slot ? 'active' : ''}`}
                title={i === slot ? 'Current slot' : s.skillBar[i] ? `Swap with ${activeGemDef(s.skillBar[i]!.gemId).name}` : 'Move here'}
                onClick={() => {
                  if (i === slot) return;
                  game.act((st) => placeOnBar(st, gem.uid, i));
                  onMove(i);
                }}
              >
                {k}
              </button>
            ))}
          </div>
        </div>
      </div>
      <p className="dim small" style={{ margin: 0 }}>
        High skills are tried first. The first whose rules all pass and that you can pay for fires, keeping 40% of your Life back; otherwise a free Default Attack.
      </p>
      <GemFacetCraft key={gem.uid} s={s} gem={gem} />
      <details>
        <summary className="small">Numbers and requirements</summary>
        <GemTip gem={gem} state={s} />
      </details>
    </section>
  );
}

type BagTab = 'skills' | 'supports';

function SkillGemsBody({ tabs, go }: { tabs: ReactNode; go: (p: Page) => void }) {
  const s = useGame();
  const [slot, setSlot] = useState(() => Math.max(0, s.skillBar.findIndex(Boolean)));
  const [socket, setSocket] = useState<number | null>(null);
  const [bagTab, setBagTab] = useState<BagTab>(() => (s.skillBar.some(Boolean) ? 'supports' : 'skills'));
  const [search, setSearch] = useState('');
  const [attr, setAttr] = useState<GemAttr | null>(null);
  const [gemKind, setGemKind] = useState<GemKind>('all');
  const [gemSort, setGemSort] = useState<'level' | 'name'>('level');
  const [note, setNote] = useState<string | null>(null);
  const [managing, setManaging] = useState(false);
  const bagRef = useRef<HTMLElement>(null);
  const order = castOrder(s);
  const d = deriveStats(s, []);
  const gem = s.skillBar[slot];
  if (gem) syncSockets(gem);

  // the socket a clicked support goes into: the chosen one, or the first empty
  const sockets = gem ? supportSlots(gem) : 0;
  const firstEmpty = Array.from({ length: sockets }, (_, i) => i).find((i) => !gem!.supports[i]);
  const target = socket !== null && socket < sockets ? socket : firstEmpty;

  const select = (i: number) => {
    setSlot(i);
    setSocket(null);
    setNote(null);
    if (!s.skillBar[i]) setBagTab('skills');
  };
  const pickSocket = (i: number) => {
    setSocket(i);
    setBagTab('supports');
    setNote(null);
    // stacked on a narrow screen, the bag is below what was just clicked
    if (window.innerWidth < 900) bagRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const equip = (uid: number) => {
    const err = game.act((st) => placeOnBar(st, uid, slot));
    setNote(err);
    if (!err) setSocket(null);
  };
  const link = (uid: number) => {
    if (!gem || target === undefined) return;
    const err = game.act((st) => socketSupport(st, gem.uid, uid, target));
    setNote(err);
    if (!err) setSocket(null);
  };

  const shown = (def: { name: string; attr: GemAttr }) => (!attr || def.attr === attr) && def.name.toLowerCase().includes(search.trim().toLowerCase());
  const byName = (a: string, b: string) => activeGemDef(a).name.localeCompare(activeGemDef(b).name);
  const gems = s.storage.gems
    .filter((g) => shown(activeGemDef(g.gemId)) && kindMatches(activeGemDef(g.gemId), gemKind))
    .sort((a, b) => (gemSort === 'level' ? b.level - a.level || byName(a.gemId, b.gemId) : byName(a.gemId, b.gemId) || b.level - a.level));

  // one tile per kind of support, unless a copy is special
  const kinds = new Map<string, { g: SupportGemInstance; n: number }>();
  for (const g of s.storage.supportGems) {
    if (!shown(supportGemDef(g.supportId))) continue;
    const key = g.quality || g.corrupted || g.facets?.length || g.rough ? `#${g.uid}` : g.supportId;
    const entry = kinds.get(key);
    if (entry) entry.n += 1;
    else kinds.set(key, { g, n: 1 });
  }
  const supports = [...kinds.values()].sort((a, b) => supportGemDef(a.g.supportId).name.localeCompare(supportGemDef(b.g.supportId).name));
  const fits = (id: string) => !!gem && !supportReason(gem, id);
  const elsewhere = (id: string) => s.skillBar.flatMap((b, i) => (b && i !== slot && !supportReason(b, id) ? [i] : []));
  const supportGroups = [
    { id: 'here', label: gem ? `Fit ${activeGemDef(gem.gemId).name}` : '', list: supports.filter((x) => fits(x.g.supportId)) },
    { id: 'other', label: 'Fit another skill on your bar', list: supports.filter((x) => !fits(x.g.supportId) && elsewhere(x.g.supportId).length > 0) },
    { id: 'none', label: "Don't fit anything on your bar", list: supports.filter((x) => !fits(x.g.supportId) && !elsewhere(x.g.supportId).length) },
  ];
  const act = gem ? activeGemDef(gem.gemId) : null;
  const missing = act
    ? SUPPORT_GEMS.filter((x) => supportFits(x, act) && gemArrived(s, x.id) && shown(x) && !s.storage.supportGems.some((g) => g.supportId === x.id) && !gem!.supports.some((y) => y?.supportId === x.id))
    : [];
  const hint =
    bagTab === 'skills'
      ? `Click one to ${gem ? 'swap it into' : 'put it on'} ${SKILL_KEYS[slot]}`
      : !gem
        ? 'Select a skill first'
        : target === undefined
          ? 'Sockets full: click one to swap'
          : gem.supports[target]
            ? `Click one to replace ${supportGemDef(gem.supports[target]!.supportId).name}`
            : 'Click one to socket it';

  return (
    <div className="page war-table-page wt-fit">
      <WarTableBanner subtitle={<>Pick a skill, then set it up below. Press <b>Q–Y</b> to cast by hand.</>}>
        <SkillLoadoutTray s={s} managing={managing} onManage={() => setManaging(!managing)} />
      </WarTableBanner>
      {tabs}
      {managing && <SkillSets s={s} />}

      <div className="card wt-bar-card">
        <div className="skill-bar wt-bar">
          {Array.from({ length: SKILL_BAR_SLOTS }, (_, i) => (
            <SlotTile key={i} s={s} slot={i} selected={i === slot} rank={order.indexOf(i)} onSelect={() => select(i)} />
          ))}
        </div>
      </div>

      <div className="wt-workbench">
        <SkillSetup key={slot} s={s} slot={slot} target={target} onPickSocket={pickSocket} onMove={select} />
        <section ref={bagRef} className="card r2-gem-bag wt-bag wt-panel" aria-label="Gem bag">
          <div className="wt-bag-head">
            <Tabs
              tabs={[
                { id: 'supports', label: 'Support gems', count: s.storage.supportGems.length },
                { id: 'skills', label: 'Skill gems', count: s.storage.gems.length },
              ]}
              value={bagTab}
              onChange={(t: BagTab) => setBagTab(t)}
            />
            <GemFilters search={search} setSearch={setSearch} attr={attr} setAttr={setAttr}>
              {bagTab === 'skills' && (
                <>
                  <select className="input r2-gem-select" aria-label="Skill type" value={gemKind} onChange={(e) => setGemKind(e.target.value as GemKind)}>
                    {GEM_KINDS.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.id === 'all' ? 'Every type' : k.label}
                      </option>
                    ))}
                  </select>
                  <select className="input r2-gem-select" aria-label="Sort" value={gemSort} onChange={(e) => setGemSort(e.target.value as 'level' | 'name')}>
                    <option value="level">Highest level</option>
                    <option value="name">A–Z</option>
                  </select>
                </>
              )}
            </GemFilters>
            <div className={`small ${note ? 'bad' : 'wt-bag-hint'}`} role="status">
              {note ?? hint}
            </div>
          </div>

          {bagTab === 'skills' && (
            <>
              {s.storage.gems.length === 0 && (
                <EmptyState small>
                  No spare skill gems. Buy them at the Town's Gem shop.
                  <div style={{ marginTop: 8 }}>
                    <button type="button" className="btn sm primary" onClick={() => go('vendor')}>
                      Go to the Town
                    </button>
                  </div>
                </EmptyState>
              )}
              {s.storage.gems.length > 0 && gems.length === 0 && <div className="dim small">No gems match these filters.</div>}
              {GEM_GROUPS.map((group) => {
                const list = gems.filter((g) => gemGroup(activeGemDef(g.gemId)) === group.id);
                if (!list.length) return null;
                return (
                  <section key={group.id} className="r2-gem-section">
                    <div className="r2-gem-section-head">
                      {group.label} <span className="dim num">{list.length}</span>
                    </div>
                    <div className="gem-bag r2-gem-grid wt-tile-grid">
                      {list.map((g) => {
                        const reason = gemUseReason(d.combatLevel, d.attributes, g);
                        const def = activeGemDef(g.gemId);
                        return (
                          <Tooltip key={g.uid} content={<GemTip gem={g} state={s} />}>
                            <button className={`gem-card wt-tile ${reason ? 'nofit' : ''}`} style={attrStyle(def.attr)} aria-disabled={!!reason} onClick={() => equip(g.uid)}>
                              <span className="wt-tile-socket">
                                <GemIcon def={def} size={28} />
                              </span>
                              <span className="r2-gem-text">
                                <b>{def.name}</b>
                                <span className="dim small">{reason ?? def.desc}</span>
                              </span>
                              <span className="wt-lv num">Lv {g.level}</span>
                            </button>
                          </Tooltip>
                        );
                      })}
                    </div>
                  </section>
                );
              })}
            </>
          )}

          {bagTab === 'supports' && (
            <>
              {s.storage.supportGems.length === 0 && <EmptyState small>No loose support gems yet. Gemcutting and the Town's Gem shop make them.</EmptyState>}
              {s.storage.supportGems.length > 0 && supports.length === 0 && <div className="dim small">No supports match these filters.</div>}
              {supportGroups.map((group) =>
                group.list.length ? (
                  <section key={group.id} className="r2-gem-section">
                    <div className="r2-gem-section-head">
                      {group.label} <span className="dim num">{group.list.length}</span>
                    </div>
                    <div className="gem-bag r2-gem-grid wt-tile-grid">
                      {group.list.map(({ g, n }) => {
                        const def = supportGemDef(g.supportId);
                        const keys = elsewhere(g.supportId);
                        const here = group.id === 'here';
                        return (
                          <Tooltip key={g.uid} content={<SupportTip supportId={g.supportId} />}>
                            <button
                              className={`gem-card wt-tile ${here ? '' : 'nofit'}`}
                              style={attrStyle(def.attr)}
                              disabled={group.id === 'none' || (here && target === undefined)}
                              onClick={() => (here ? link(g.uid) : select(keys[0]))}
                            >
                              <span className="wt-tile-socket">
                                <GemIcon def={def} size={26} support />
                              </span>
                              <span className="r2-gem-text">
                                <b>
                                  {def.name}
                                  {n > 1 && <span className="dim"> ×{n}</span>}
                                </b>
                                <span className="dim small">{group.id === 'other' ? `Click to go to ${SKILL_KEYS[keys[0]]}` : def.desc}</span>
                              </span>
                            </button>
                          </Tooltip>
                        );
                      })}
                    </div>
                  </section>
                ) : null,
              )}
              {missing.length > 0 && (
                <details className="r2-missing">
                  <summary className="dim small">Also fits, not found yet ({missing.length})</summary>
                  <div className="socket-picker-list">
                    {missing.map((x) => (
                      <Tooltip key={x.id} content={<SupportTip supportId={x.id} />}>
                        <span className="gem-card missing">
                          <GemIcon def={x} size={22} support dim />
                          <span className="dim">{x.name}</span>
                        </span>
                      </Tooltip>
                    ))}
                  </div>
                </details>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}


/** The Skills screen: your gems and skill bar, and the Collection of hidden skilling finds. */
export function SkillGemsPage({ go }: { go: (p: Page) => void }) {
  const [tab, setTab] = useState<'gems' | 'collection'>('gems');
  const tabs = (
    <Tabs
      tabs={[{ id: 'gems', label: 'Skill gems' }, { id: 'collection', label: 'Collection' }]}
      value={tab}
      onChange={setTab}
    />
  );
  if (tab === 'gems') return <SkillGemsBody tabs={tabs} go={go} />;
  return (
    <div className="page war-table-page">
      <WarTableBanner subtitle="Hidden finds from every skilling zone, racked like trophies." />
      {tabs}
      <CollectionPanel />
    </div>
  );
}

const GEM_GROUPS = [
  { id: 'attack', label: 'Attacks' },
  { id: 'spell', label: 'Spells' },
  { id: 'utility', label: 'Guards, buffs and curses' },
] as const;

function gemGroup(def: ReturnType<typeof activeGemDef>): (typeof GEM_GROUPS)[number]['id'] {
  if (kindMatches(def, 'utility')) return 'utility';
  return def.tags.includes('spell') ? 'spell' : 'attack';
}
