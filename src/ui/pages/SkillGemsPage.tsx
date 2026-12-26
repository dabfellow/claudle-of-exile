import { createContext, type CSSProperties, useEffect, useRef, useContext, useState } from 'react';
import { facetLabel } from '../../data/gemFacets';
const VisitCut = createContext<(id: string) => void>(() => {});
import {
  activeGemDef,
  gemReqLevel,
  RULE_LABELS,
  SKILL_AIMS,
  SKILL_BAR_SLOTS,
  SUPPORT_GEMS,
  supportGemDef,
  TARGET_STATUSES,
  type GemAttr,
  type RuleCondition,
  type TacticRule,
} from '../../data/gems';
import { actOpen } from '../../data/zones';
import { GEM_ALT_QUALITY_BONUSES, type GemAltQuality } from '../../data/skillingCraft';
import { facetPreview, prismPreview } from '../../engine/craftPreview';
import { CraftButton, CraftTools, PreviewBox, useBench, type Look } from '../components/CraftBench';
import { skillLevel } from '../../engine/skills';
import { applyContainmentPrism, applyFacetDust } from '../../engine/skillingCraft';
import { gemArrived } from '../../engine/progress';
import { aimLockReason, GROUND_IN_PLAY, ruleLockReason, ruleSlots, suggestedRule } from '../../engine/automation';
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
  reactionGem, manaLabel, skillSummary, RESERVE_PCT, RESERVE_DAMAGE,
  setRule,
  socketSupport,
  supportFits,
  supportReason,
  supportSlots,
  syncSockets,
  unsocketSupport,
} from '../../engine/gems';
import type { GameState, SkillGemInstance } from '../../engine/types';
import { game, useGame } from '../../game';
import { EmptyState, ProgressBar, Tabs, Tooltip } from '../components/common';
import { GEM_KINDS, GemFilters, kindMatches, type GemKind } from '../components/GemFilters';
import '../round2-session3.css';
import { GemIcon, GemTip, rulesLabel, ruleText, SupportTip } from '../components/GemView';
import { Icon } from '../components/Icon';
import { SkillLoadoutTray, SkillSets } from '../components/Loadouts';
import type { Page } from '../Layout';
import { placeArt } from '../places/art';
import '../places/stage.css';
import '../components/war-table.css';
import '../places/gem-shrine.css';
import { restingStats } from '../restingStats';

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

function SupportsForSkill({ s, gem, socket }: { s: GameState; gem: SkillGemInstance; socket: number | null }) {
  const act = activeGemDef(gem.gemId);
  const owned = s.storage.supportGems.filter((g) => !supportReason(gem, g.supportId));
  const goCut = useContext(VisitCut);
  const d = restingStats(s);
  const ownedKinds = owned.sort((a,b) => supportGemDef(a.supportId).name.localeCompare(supportGemDef(b.supportId).name));
  const missing = SUPPORT_GEMS.filter((d) => supportFits(d, act) && gemArrived(s, d.id) && !s.storage.supportGems.some((g) => g.supportId === d.id) && !gem.supports.some((x) => x?.supportId === d.id));
  const slots = supportSlots(gem);
  const firstEmpty = Array.from({ length: slots }, (_, i) => i).find((i) => !gem.supports[i]);
  const target = socket !== null && !gem.supports[socket] ? socket : firstEmpty;
  return (
    <div className="r2-fit-list">
      <div className="r2-fit-head">
        <b className="small">Your supports that fit {act.name}</b>
        <span className="dim small">{target === undefined ? 'All sockets are full: click a socketed support to take it out first.' : 'Click one to socket it.'}</span>
      </div>
      {ownedKinds.length === 0 && <div className="dim small">None of your loose support gems fit this skill.</div>}
      <div className="gem-bag r2-gem-grid">
        {ownedKinds.map((g) => {
          const def = supportGemDef(g.supportId);
          const lockedLevel = gemReqLevel(g.supportId) > d.combatLevel;
          const links = [...gem.supports];
          if (target !== undefined) links[target] = g;
          const after = skillSummary(d, { ...gem, supports: links });
          const before = skillSummary(d, gem);
          return (
            <Tooltip key={g.uid} content={<SupportTip supportId={g.supportId} />}>
              <button className="gem-card" disabled={target === undefined || lockedLevel} onClick={() => game.act((st) => socketSupport(st, gem.uid, g.uid, target!))}>
                <GemIcon def={def} size={38} support />
                <span className="r2-gem-text">
                  <b>{def.name}</b>
                  {lockedLevel && <small>Requires level {gemReqLevel(g.supportId)}</small>}
                  <small>{def.desc}</small>
                  {g.facets?.map((f, i) => <small key={i}>{facetLabel(f)?.name} · {facetLabel(f)?.effect}</small>)}
                  {manaLabel(after.nums) !== manaLabel(before.nums) && <small>{manaLabel(after.nums)}</small>}
                </span>
                {before.perUse > 0 && Math.round((after.perUse / before.perUse - 1) * 100) !== 0 && <em className={after.perUse > before.perUse ? 'up' : 'down'} title={`Damage per use ${before.perUse.toFixed(1)} → ${after.perUse.toFixed(1)}`}>{after.perUse > before.perUse ? '▲' : '▼'} {Math.abs(Math.round((after.perUse / before.perUse - 1) * 100))}%</em>}
              </button>
            </Tooltip>
          );
        })}
      </div>
      {missing.length > 0 && (
        <details className="r2-missing">
          <summary>Discover more supports ({missing.length})</summary>
          <div className="socket-picker-list">
            {missing.map((def) => (
              <Tooltip key={def.id} content={<SupportTip supportId={def.id} />}>
                <button className="gem-card" onClick={() => goCut(def.id)}>
                  <GemIcon def={def} size={22} support dim />
                  <span>{def.name}<small>{def.desc}</small><small>View in Gemcutting →</small></span>
                </button>
              </Tooltip>
            ))}
          </div>
        </details>
      )}
    </div>
  );
}

/**
 * Shows once a gem has the xp for its next level. Greyed out, with the reason, when that level would need more
 * character level or attribute than you have, since the skill would stop working.
 */
function UpgradeButton({ s, gem }: { s: GameState; gem: SkillGemInstance }) {
  if (!gemUpgradeReady(gem)) return null;
  const d = restingStats(s);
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

type GemOp = { uid: number; support: boolean } & ({ k: 'facet'; alt: GemAltQuality } | { k: 'prism' });

/** Facet Dust and Containment Prisms, for a skill gem and the supports in it. Shown once you own either. */
function GemFacetCraft({ s, gem }: { s: GameState; gem: SkillGemInstance }) {
  const dust = s.storage.bank.facet_dust ?? 0;
  const prisms = s.storage.bank.containment_prism ?? 0;
  const rows = [
    { uid: gem.uid, support: false, name: activeGemDef(gem.gemId).name, g: gem },
    ...gem.supports.flatMap((x) => (x ? [{ uid: x.uid, support: true, name: supportGemDef(x.supportId).name, g: x }] : [])),
  ];
  const reason = (op: GemOp) =>
    rows.find((r) => r.uid === op.uid)?.g.corrupted ? 'This gem is Corrupted' : op.k === 'facet'
      ? skillLevel(s, 'gemcutting') < 70 ? 'Requires Gemcutting 70' : dust < 2 ? 'Needs 2 Facet Dust' : null
      : skillLevel(s, 'gemcutting') < 90 ? 'Requires Gemcutting 90' : prisms < 1 ? 'Needs 1 Containment Prism' : null;
  const bench = useBench<GemOp, Look>({
    stamp: JSON.stringify([gem, dust, prisms, s.skills.gemcutting]),
    reason,
    look: (op) => {
      const g = rows.find((r) => r.uid === op.uid)?.g ?? gem;
      return { reason: reason(op), headline: op.k === 'facet' ? facetPreview(g, op.alt) : prismPreview(g), notes: [], danger: op.k === 'prism' };
    },
    run: (op) => {
      if (op.k === 'facet') return !game.act((st, ctx) => applyFacetDust(st, ctx, op.uid, op.support, op.alt));
      const res = game.act((st, ctx) => applyContainmentPrism(st, ctx, op.uid, op.support));
      setNote(res.outcome ?? null);
      return !res.error;
    },
    modIds: () => [],
  });
  const [note, setNote] = useState<string | null>(null);
  if (!dust && !prisms) return null;
  return (
    <details>
      <summary className="small">Facet Dust ×{dust} · Containment Prism ×{prisms}</summary>
      <PreviewBox bench={bench} />
      <CraftTools bench={bench}>
      {rows.map((r) => (
        <div key={r.uid} className="row wrap" style={{ gap: 6, marginTop: 4 }}>
          <span className="small">
            {r.name}{r.g.quality ? <span className="dim"> +{r.g.quality}% {r.g.altQuality ?? ''}</span> : null}{r.g.corrupted && <span className="bad"> Corrupted</span>}
          </span>
          {(['divergent', 'phantasmal'] as const).map((q) => (
            <CraftButton key={q} bench={bench} op={{ k: 'facet', uid: r.uid, support: r.support, alt: q }} name="Facet Dust">{GEM_ALT_QUALITY_BONUSES[q].label} (2)</CraftButton>
          ))}
          <CraftButton bench={bench} op={{ k: 'prism', uid: r.uid, support: r.support }} name="Containment Prism">Prism (1)</CraftButton>
        </div>
      ))}
      </CraftTools>
      {note && <div className="small">{note}</div>}
    </details>
  );
}

/** One slot of the bar, drawn like the combat skill bar: click to set it up, or to drop a picked gem in. */
type SlotProps = { s: GameState; slot: number; pickedGem: number | null; rank: number; onOpen: () => void; onPlaced: () => void; };

function SlotTile(props: SlotProps) {
  const gem = props.s.skillBar[props.slot];
  return (
    <div className="order-wrap" draggable={!!gem}
      onDragStart={e => gem && e.dataTransfer.setData('application/x-skill', String(gem.uid))}
      onDragOver={e => e.preventDefault()}
      onDrop={e => {
        e.preventDefault();
        const uid = Number(e.dataTransfer.getData('application/x-skill'));
        if (uid && !game.act(st => placeOnBar(st, uid, props.slot))) props.onOpen();
      }}>
      <SlotButton {...props} />
      {gem && <UpgradeButton s={props.s} gem={gem} />}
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

function SlotButton({ s, slot, pickedGem, rank, onOpen, onPlaced }: SlotProps) {
  const gem = s.skillBar[slot];
  const click = () => {
    if (pickedGem === null) return onOpen();
    if (!game.act((st) => placeOnBar(st, pickedGem, slot))) onPlaced();
  };
  if (!gem) {
    return (
      <button className="order-button vacant" onClick={click}>
        <kbd>{SKILL_KEYS[slot]}</kbd><span className="add-gem">+</span>
        <span className="order-copy"><b>{pickedGem !== null ? 'Place here' : 'Empty'}</b><small>{rank>=0 ? 'Add a skill' : 'Add a reaction'}</small></span>
      </button>
    );
  }
  syncSockets(gem);
  const def = activeGemDef(gem.gemId);
  const stats = restingStats(s);
  const nums = skillNumbers(stats, gem);
  const locked = gemUseReason(stats.combatLevel, stats.attributes, gem);
  return (
      <button className="order-button filled" style={attrStyle(def.attr)} onClick={click}>
        <kbd>{SKILL_KEYS[slot]}</kbd>
        <GemIcon def={def} size={76} />
        <span className="order-copy">
          <b>{def.name}</b>
          <small>{locked ?? (rank<0 ? rulesLabel(s,gem.rules) : 'Level '+gem.level+' · '+(nums.manaMode==='empower' ? 'Mana boost' : manaLabel(nums)))}</small>
        </span>
        <LinkedSockets gem={gem} />
      </button>
  );
}


/** The support sockets of one skill: click a filled one to take it out, an empty one to see what fits. */
function Sockets({ s, gem, pickedSupport, onPlaced }: { s: GameState; gem: SkillGemInstance; pickedSupport: number | null; onPlaced: () => void }) {
  const [openSocket, setOpenSocket] = useState<number | null>(null);
  const sockets = supportSlots(gem);
  const pickedDef = pickedSupport !== null ? s.storage.supportGems.find((x) => x.uid === pickedSupport) : null;
  const fitReason = pickedDef ? supportReason(gem, pickedDef.supportId) : null;
  const canDrop = !!pickedDef && !fitReason;
  const drop = (i: number) => {
    game.act((st) => socketSupport(st, gem.uid, pickedSupport!, i));
    onPlaced();
  };
  return (
    <>
      <div className="sockets">
        {Array.from({ length: sockets }, (_, i) => {
          const sup = gem.supports[i];
          return sup ? (
            <Tooltip key={i} content={<SupportTip supportId={sup.supportId} />}>
              <button
                className={`socket filled ${canDrop ? 'target' : ''}`}
                onClick={() => (canDrop ? drop(i) : game.act((st) => unsocketSupport(st, gem.uid, i)))}
                title={canDrop ? 'Swap in the picked support' : 'Click to remove'}
              >
                <GemIcon def={supportGemDef(sup.supportId)} size={40} support />
                <span>{supportGemDef(sup.supportId).name}</span>
              </button>
            </Tooltip>
          ) : (
            <button
              key={i}
              className={`socket ${canDrop ? 'target' : ''} ${openSocket === i ? 'open' : ''}`}
              disabled={!!pickedDef && !canDrop}
              title={pickedDef ? (fitReason ?? 'Socket here') : 'The next support you pick goes here'}
              onClick={() => (canDrop ? drop(i) : setOpenSocket(i))}
            >
              <span className="socket-hole" />
              <span className="dim">{pickedDef ? (fitReason ?? 'Socket here') : 'Empty socket'}</span>
            </button>
          );
        })}
        {(s.storage.bank.expansion ?? 0) > 0 && gem.extraSlots < 1 && (
          <button className="btn sm" onClick={() => game.act((st, ctx) => expandSockets(st, ctx, gem.uid))}>
            + Socket (Orb of Expansion)
          </button>
        )}
      </div>
      {openSocket !== null && !gem.supports[openSocket] && <SupportsForSkill s={s} gem={gem} socket={openSocket} />}
    </>
  );
}

function SkillCard({
  s,
  slot,
  setSlot,
  pickedSupport,
  chosen,
  onPlaced,
  onClose,
}: {
  s: GameState;
  slot: number;
  setSlot: (n: number) => void;
  pickedSupport: number | null;
  /** true once you've clicked a slot; the card scrolls into view only then, not when the page opens */
  chosen: { current: boolean };
  onPlaced: () => void;
  onClose: () => void;
}) {
  const gem = s.skillBar[slot];
  const d = restingStats(s);
  const panel = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (chosen.current && panel.current && panel.current.getBoundingClientRect().top > window.innerHeight * .7) panel.current.scrollIntoView({block:'start'});
  }, [slot, gem?.uid]);
  const summary = gem && skillSummary(d, gem);
  const [choosing, setChoosing] = useState(!gem);
  const usable = s.storage.gems.filter(g => reactionGem(g.gemId) === (slot >= 4)).sort((a, b) => b.level - a.level || activeGemDef(a.gemId).name.localeCompare(activeGemDef(b.gemId).name));
  return (
    <div className="wt-inspector" ref={panel}>
      <div className="card skill-detail">
        <div className="card-title">
          <span className="slot-key">{SKILL_KEYS[slot]}</span>
          {gem ? (
            <>
              <Tooltip content={<GemTip gem={gem} state={s} />}>
                <span>
                  <GemIcon def={activeGemDef(gem.gemId)} size={64} />
                </span>
              </Tooltip>
              <span>
                {activeGemDef(gem.gemId).name} <span className="nav-badge">Lv {gem.level}</span>
              </span>
            </>
          ) : (
            <span>Empty slot</span>
          )}
          <span className="grow" />
          <button className="btn sm ghost" title="Close" onClick={onClose}>
            <Icon name="close" size={12} />
          </button>
        </div>
        {gem && <ProgressBar value={gemProgress(gem)} color="var(--gem)" className="thin" />}
        {gem && <UpgradeButton s={s} gem={gem} />}

        {gem && !choosing && (
          <>
            <p>{activeGemDef(gem.gemId).desc}</p>
            {summary && <p className="card-hint">
              {manaLabel(summary.nums)} · {rulesLabel(s, gem.rules)} · {summary.perUse > 0 && <>~{summary.perUse.toFixed(1)} damage per use · </>}{(summary.nums.actionMs / 1000).toFixed(2)}s per use
            </p>}
            <div className="section-label">Supports</div>
            <Sockets key={gem.uid} s={s} gem={gem} pickedSupport={pickedSupport} onPlaced={onPlaced} />
            <details className="skill-advanced">
              <summary>Order, rules and crafting</summary>
              {activeGemDef(gem.gemId).tags.includes('hit') && !d.raw.bloodPact && (
                <label><input type="checkbox" checked={!!gem.reserveMana} onChange={() => game.act(() => { gem.reserveMana = !gem.reserveMana; })} />
                Reserve {RESERVE_PCT}% Mana for +{RESERVE_DAMAGE}% damage on this skill</label>
              )}
              <GemFacetCraft key={gem.uid} s={s} gem={gem} />
            <div className="section-label">Move to slot</div>
            <div className="prio-pick">
              {Array.from({ length: SKILL_BAR_SLOTS }, (_, i) => (i >= 4) === (slot >= 4) && (
                <button
                  key={i}
                  className={`gem-chip ${i === slot ? 'active' : ''}`}
                  title={i === slot ? 'Current slot' : s.skillBar[i] ? `Swap with ${activeGemDef(s.skillBar[i]!.gemId).name}` : 'Move here'}
                  onClick={() => {
                    if (i === slot) return;
                    game.act((st) => placeOnBar(st, gem.uid, i));
                    setSlot(i);
                  }}
                >
                  #{i + 1} · {SKILL_KEYS[i]}
                </button>
              ))}
            </div>

            <div className="section-label">Rules</div>
            <RuleEditor s={s} slot={slot} gem={gem} />

            </details>

            <div className="row" style={{ justifyContent: 'flex-end', gap: 6, marginTop: 4 }}>
              <button className="btn sm" onClick={() => setChoosing(true)}>
                Swap skill
              </button>
              <button
                className="btn sm danger"
                onClick={() => {
                  game.act((st) => removeFromBar(st, slot));
                  onClose();
                }}
              >
                Remove from bar
              </button>
            </div>
          </>
        )}

        {choosing && (
          <>
            <div className="section-label">{gem ? 'Swap for' : 'Put a skill gem here'}</div>
            {usable.length === 0 && <EmptyState small>No spare skill gems. The Town's Gem shop sells them.</EmptyState>}
            <div className="gem-bag">
              {usable.map((g) => {
                const reason = gemUseReason(d.combatLevel, d.attributes, g);
                return (
                  <Tooltip key={g.uid} content={<GemTip gem={g} state={s} />}>
                    <button
                      className={`gem-card ${reason ? 'nofit' : ''}`}
                      disabled={!!reason}
                      onClick={() => {
                        if (!game.act((st) => placeOnBar(st, g.uid, slot))) setChoosing(false);
                      }}
                    >
                      <GemIcon def={activeGemDef(g.gemId)} size={30} />
                      <span>
                        <b>{activeGemDef(g.gemId).name}</b>
                        <span className="dim"> Lv {g.level}</span>
                      </span>
                    </button>
                  </Tooltip>
                );
              })}
            </div>
            {gem && (
              <div className="row" style={{ justifyContent: 'flex-end' }}>
                <button className="btn sm ghost" onClick={() => setChoosing(false)}>
                  Back
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** The Skills banner: Kivshenko's council of war, the crest, the title and whatever docks on the right. */
/** A barbell for Strength, a feather for Dexterity, an open book for Intelligence. */
const ATTR_SIGN: Record<GemAttr, string> = {
  str: 'M4 7h3v10H4zM8 5h3v14H8zM13 5h3v14h-3zM17 7h3v10h-3zM1 11h3v2H1zM11 11h2v2h-2zM20 11h3v2h-3z',
  dex: 'M21 2C11 3 5 8 5 15l-3 6 2 1 3-5c8 0 13-5 14-15zM8 14c2-4 5-6 9-8-3 3-6 5-8 9z',
  int: 'M11 6C8 4 5 4 2 4.500v13.500c3-.5 6-.5 9 1.500zM13 6c3-2 6-2 9-1.500v13.500c-3-.5-6-.5-9 1.500z',
};

/** What a locked gem is waiting for, as a sign and a number: the full sentence is on hover and in the gem's card. */
function GemLock({ reason, attr }: { reason: string; attr: GemAttr }) {
  const need = reason.match(/\d+/)?.[0];
  if (!need) return <span className="dim small">{reason}</span>;
  const byLevel = /level/.test(reason);
  return (
    <span className={`gem-lock ${byLevel ? 'level' : attr}`} aria-label={reason}>
      <Icon name="lock" size={11} />
      {byLevel ? <i>Lv</i> : <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d={ATTR_SIGN[attr]} /></svg>}
      <b className="num">{need}</b>
    </span>
  );
}

export function SkillGemsPage({ go }: { go: (p: Page) => void }) {
  const s = useGame();
  const [pickedGem, setPickedGem] = useState<number | null>(null);
  const [pickedSupport, setPickedSupport] = useState<number | null>(null);
  const [gemSearch, setGemSearch] = useState('');
  const [gemAttr, setGemAttr] = useState<GemAttr | null>(null);
  const [gemKind, setGemKind] = useState<GemKind>('all');
  const [gemSort, setGemSort] = useState<'level' | 'name'>('level');
  const [supSearch, setSupSearch] = useState('');
  const [supAttr, setSupAttr] = useState<GemAttr | null>(null);
  /** '' for any skill, or the bar slot a support has to fit */
  const [supFit, setSupFit] = useState('');
  const [bagTab, setBagTab] = useState<'skills' | 'supports'>('skills');
  const [openSlot, setOpenSlot] = useState<number | null>(() => Math.max(0,s.skillBar.findIndex(Boolean)));
  const chosen = useRef(false);
  const [managing, setManaging] = useState(false);
  const clear = () => {
    setPickedGem(null);
    setPickedSupport(null);
  };
  const d = restingStats(s);
  const has = (name: string, search: string) => name.toLowerCase().includes(search.trim().toLowerCase());
  const byName = (a: string, b: string) => activeGemDef(a).name.localeCompare(activeGemDef(b).name);
  const gems = s.storage.gems
    .filter((g) => {
      const def = activeGemDef(g.gemId);
      return kindMatches(def, gemKind) && (!gemAttr || def.attr === gemAttr) && has(def.name, gemSearch);
    })
    .sort((a, b) => Number(!!gemUseReason(d.combatLevel, d.attributes, a)) - Number(!!gemUseReason(d.combatLevel, d.attributes, b)) || (gemSort === 'level' ? b.level - a.level || byName(a.gemId, b.gemId) : byName(a.gemId, b.gemId) || b.level - a.level));
  /** the bar slots a loose support would fit */
  const fitKeys = (supportId: string) => s.skillBar.flatMap((b, i) => (b && !supportReason(b, supportId) ? [i] : []));
  const fitSlot = supFit === '' || !s.skillBar[Number(supFit)] ? null : Number(supFit);
  const supports = s.storage.supportGems
    .filter((g) => {
      const def = supportGemDef(g.supportId);
      return (!supAttr || def.attr === supAttr) && (fitSlot === null || fitKeys(g.supportId).includes(fitSlot)) && has(def.name, supSearch);
    })
    .sort((a, b) => supportGemDef(a.supportId).name.localeCompare(supportGemDef(b.supportId).name));

  const pickedBagGem = s.storage.gems.find((g) => g.uid === pickedGem);
  const pickedLocked = pickedBagGem ? gemUseReason(d.combatLevel, d.attributes, pickedBagGem) : null;

  return (
    <div className="page war-table-page">
      <section className="stage gem-shrine" style={{ '--skill': '#7fb8ff', backgroundImage: `url(${placeArt('shrine')})` } as CSSProperties}>
        <div className="stage-title"><h1>Skills</h1></div>
        <div className="gem-sets">{managing || s.loadouts.skills.length > 0 ?
          <SkillLoadoutTray s={s} managing={managing} onManage={() => setManaging(!managing)} /> :
          <button className="btn sm" onClick={() => setManaging(true)}>Loadouts</button>}</div>
        {(pickedGem !== null || pickedSupport !== null) && <div className="gem-picking">
          <b>{pickedSupport !== null ? 'Pick the skill this support goes in' : pickedLocked ?? 'Pick a slot for this skill'}</b>
          <button className="btn sm" onClick={clear}>Cancel</button>
        </div>}
        <div className="gem-altars">
          {[false, true].map((reactions) => (
            <div key={String(reactions)} className={`gem-altar ${reactions ? 'reactions' : ''}`}>
              <h2 title={reactions ? 'These cut in when they’re needed, then your main skills carry on.' : 'Used in this order, over and over. Skills that aren’t ready are skipped.'}>{reactions ? 'Reactions' : 'Used in order'}</h2>
              <div className="order-rows">
                {Array.from({ length: SKILL_BAR_SLOTS }, (_, i) => (i >= 4) === reactions && (
                  <div className={openSlot === i ? 'order-line selected' : 'order-line'} key={i}>
                    <SlotTile s={s} slot={i} pickedGem={pickedGem} rank={i < 4 ? i : -1} onOpen={() => { chosen.current = true; setOpenSlot(i); }} onPlaced={() => { clear(); setOpenSlot(i); }} />
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
      {managing && <SkillSets s={s} />}
      <div className="gem-floor">
      <VisitCut.Provider value={id => { game.requestedCut = 'cut_exact_' + id; go('gemcutting'); }}>
      {openSlot !== null && (
        <SkillCard
          key={openSlot + '-' + (s.skillBar[openSlot]?.uid ?? 'empty')}
          s={s}
          slot={openSlot}
          setSlot={setOpenSlot}
          pickedSupport={pickedSupport}
          chosen={chosen}
          onPlaced={clear}
          onClose={() => setOpenSlot(null)}
        />
      )}
      </VisitCut.Provider>
      <section className="skill-storage" aria-label="Gem bag">
      <div className="r2-gem-bag wt-bag">
        <h2>Gem bag</h2>
        <Tabs
          tabs={[
            { id: 'skills', label: 'Skill gems', count: s.storage.gems.length },
            { id: 'supports', label: 'Support gems', count: s.storage.supportGems.length },
          ]}
          value={bagTab}
          onChange={setBagTab}
        />
        {bagTab === 'skills' && (
          <>
            {s.storage.gems.length > 0 && (
              <GemFilters search={gemSearch} setSearch={setGemSearch} attr={gemAttr} setAttr={setGemAttr}>
                <select className="input r2-gem-select" aria-label="Skill type" value={gemKind} onChange={(e) => setGemKind(e.target.value as GemKind)}>
                  {GEM_KINDS.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.id === 'all' ? 'Every type' : k.label}
                    </option>
                  ))}
                </select>
                <select className="input r2-gem-select" aria-label="Sort" value={gemSort} onChange={(e) => setGemSort(e.target.value as 'level' | 'name')}>
                  <option value="level">Highest level first</option>
                  <option value="name">A–Z</option>
                </select>
              </GemFilters>
            )}
            {s.storage.gems.length === 0 && (
              <EmptyState small>
                No spare skill gems. Buy them at the Town's Gem shop.
                <span style={{ marginTop: 8 }}>
                  <button type="button" className="btn sm primary" onClick={() => go('vendor')}>
                    Go to the Town
                  </button>
                </span>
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
                          <button
                            className={`gem-card wt-tile ${pickedGem === g.uid ? 'selected' : ''} ${reason ? 'nofit' : ''}`}
                            style={attrStyle(def.attr)}
                            onClick={() => {
                              const slot = s.skillBar.findIndex((x,i) => !x && (i >= 4) === reactionGem(g.gemId));
                              if (slot >= 0 && !game.act(st => placeOnBar(st, g.uid, slot))) {
                                clear(); setOpenSlot(slot);
                              } else { setPickedSupport(null); setPickedGem(pickedGem === g.uid ? null : g.uid); }
                            }}
                          >
                            <span className="wt-tile-socket">
                              <GemIcon def={def} size={46} />
                            </span>
                            <span className="r2-gem-text">
                              <b>{def.name}</b>
                              {reason ? <GemLock reason={reason} attr={def.attr} /> : <span className="dim small">{pickedGem === g.uid ? 'Now pick a slot' : null}</span>}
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
            {s.storage.supportGems.length > 0 && (
              <GemFilters search={supSearch} setSearch={setSupSearch} attr={supAttr} setAttr={setSupAttr}>
                <select className="input r2-gem-select" aria-label="Fits" value={supFit} onChange={(e) => setSupFit(e.target.value)}>
                  <option value="">Any skill</option>
                  {s.skillBar.map((b, i) =>
                    b ? (
                      <option key={i} value={String(i)}>
                        Fits {SKILL_KEYS[i]} · {activeGemDef(b.gemId).name}
                      </option>
                    ) : null,
                  )}
                </select>
              </GemFilters>
            )}
            {s.storage.supportGems.length === 0 && <EmptyState small>No loose support gems yet. Gemcutting and the Town's Gem shop make them.</EmptyState>}
            {s.storage.supportGems.length > 0 && supports.length === 0 && <div className="dim small">No supports match these filters.</div>}
            {[
              { id: 'fit', label: 'Fit a skill on your bar', list: supports.filter((g) => fitKeys(g.supportId).length > 0) },
              { id: 'nofit', label: "Don't fit anything on your bar", list: supports.filter((g) => fitKeys(g.supportId).length === 0) },
            ].map((group) =>
              group.list.length ? (
                <section key={group.id} className="r2-gem-section">
                  <div className="r2-gem-section-head">
                    {group.label} <span className="dim num">{group.list.length}</span>
                  </div>
                  <div className="gem-bag r2-gem-grid wt-tile-grid">
                    {group.list.map((g) => {
                      const def = supportGemDef(g.supportId);
                      const keys = fitKeys(g.supportId);
                      return (
                        <Tooltip key={g.uid} content={<SupportTip supportId={g.supportId} />}>
                          <button
                            className={`gem-card wt-tile ${pickedSupport === g.uid ? 'selected' : ''} ${keys.length ? '' : 'nofit'}`}
                            style={attrStyle(def.attr)}
                            onClick={() => (setPickedGem(null), setPickedSupport(pickedSupport === g.uid ? null : g.uid))}
                          >
                            <span className="wt-tile-socket">
                              <GemIcon def={def} size={42} support />
                            </span>
                            <span className="r2-gem-text">
                              <b>{def.name}</b>
                              {def.signatureFor ? <span className="dim small">Signature · {activeGemDef(def.signatureFor).name}</span> : null}
                            </span>
                            {keys.length > 0 && (
                              <span className="r2-fit-keys" title={`Fits ${keys.map((k) => activeGemDef(s.skillBar[k]!.gemId).name).join(', ')}`}>
                                {keys.map((k) => (
                                  <span key={k} className="r2-key">
                                    {SKILL_KEYS[k]}
                                  </span>
                                ))}
                              </span>
                            )}
                          </button>
                        </Tooltip>
                      );
                    })}
                  </div>
                </section>
              ) : null,
            )}
          </>
        )}
      </div>
      </section>
      </div>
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
