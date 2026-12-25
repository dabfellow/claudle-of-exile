import { useState } from 'react';
import { affixDef } from '../../data/affixes';
import { baseDef, type BaseDef } from '../../data/bases';
import { ANCIENT_DATA, cultureDef } from '../../data/expedition';
import { RELIC_ILVL, RELIC_SLOTS, type RelicForm } from '../../data/relics';
import type { SkillAction } from '../../data/skills';
import { relicChoices, relicCost, relicLinePrice, relicReason, relicTiers, restoreRelic, type RelicLine } from '../../engine/expedition';
import { professionAccessReason } from '../../engine/professions';
import { skillLevel, stationLevelFor } from '../../engine/skills';
import type { GameState, Item } from '../../engine/types';
import { game } from '../../game';
import { fmt, MatIcon } from './common';
import { ItemTip } from './ItemView';
import '../archaeology.css';

// ---------- the Relic Forge ----------

function affixLine(id: string, tier: number): string {
  const def = affixDef(id);
  return def.text.replace(/\{(\d+)\}/g, (_, i) => String(def.tiers[tier].ranges[Number(i)][1]));
}

function tierLabel(id: string, tier: number): string {
  const tiers = relicTiers(id);
  return `T${tiers.length - tiers.indexOf(tier)}`;
}

function draftItem(form: RelicForm, lines: RelicLine[]): Item {
  const item: Item = { uid: -1, baseId: form.baseId, ilvl: RELIC_ILVL, rarity: 'rare', name: form.name, prefixes: [], suffixes: [], itemTier: 1, relic: form.id };
  for (const l of lines) {
    const def = affixDef(l.affixId);
    (def.kind === 'prefix' ? item.prefixes : item.suffixes).push({ affixId: l.affixId, tier: l.tier, values: def.tiers[l.tier].ranges.map(([, hi]) => hi) });
  }
  return item;
}

function ForgeSlot({ formId, lines, index, kind, onChange }: { formId: string; lines: RelicLine[]; index: number; kind: 'prefix' | 'suffix'; onChange: (l: RelicLine | null) => void }) {
  const mine = lines.filter((l) => affixDef(l.affixId).kind === kind);
  const line = mine[index];
  const others = lines.filter((l) => l !== line);
  const choices = relicChoices(formId, others, kind);
  if (!line) {
    if (index > mine.length) return <div className="forge-slot empty dim">—</div>;
    return (
      <div className="forge-slot empty">
        <select
          aria-label={`Add a ${kind}`}
          value=""
          onChange={(e) => e.target.value && onChange({ affixId: e.target.value, tier: relicTiers(e.target.value).at(-1)! })}
        >
          <option value="">+ Program a {kind}…</option>
          {choices.map((a) => (
            <option key={a.id} value={a.id}>{affixLine(a.id, relicTiers(a.id).at(-1)!)}</option>
          ))}
        </select>
      </div>
    );
  }
  const tiers = relicTiers(line.affixId);
  const at = tiers.indexOf(line.tier);
  return (
    <div className="forge-slot">
      <div className="forge-line">{affixLine(line.affixId, line.tier)}</div>
      <div className="forge-controls">
        <button className="btn sm ghost" disabled={at <= 0} onClick={() => onChange({ ...line, tier: tiers[at - 1] })} aria-label="Lower tier">−</button>
        <span className="forge-tier num">{tierLabel(line.affixId, line.tier)}</span>
        <button className="btn sm ghost" disabled={at >= tiers.length - 1} onClick={() => onChange({ ...line, tier: tiers[at + 1] })} aria-label="Higher tier">+</button>
        <span className="forge-cost num" title="Ancient Data">⌬ {relicLinePrice(line)}</span>
        <button className="btn sm ghost" onClick={() => onChange(null)} aria-label="Remove">✕</button>
      </div>
    </div>
  );
}

export function RelicWorkbench({ s, form }: { s: GameState; form: RelicForm }) {
  const [lines, setLines] = useState<RelicLine[]>([]);
  const have = s.storage.bank[ANCIENT_DATA] ?? 0;
  const cost = relicCost(lines);
  const reason = relicReason(s, lines);
  const change = (kind: 'prefix' | 'suffix', index: number) => (l: RelicLine | null) => {
    const old = lines.filter((x) => affixDef(x.affixId).kind === kind)[index];
    setLines((prev) => (old ? (l ? prev.map((x) => (x === old ? l : x)) : prev.filter((x) => x !== old)) : l ? [...prev, l] : prev));
  };
  return (
    <div className="forge-bench" style={{ ['--site' as string]: form.culture === 'all' ? '#e0b25c' : cultureDef(form.culture).color }}>
      <div className="forge-program">
        <div className="dig-kicker">On the forge · {baseDef(form.baseId).name}</div>
        <h3 className="dig-title">{form.name}</h3>
        {(['prefix', 'suffix'] as const).map((kind) => (
          <div key={kind} className="forge-group">
            <div className="forge-group-head">{kind === 'prefix' ? 'Prefixes' : 'Suffixes'}</div>
            {Array.from({ length: RELIC_SLOTS }, (_, i) => (
              <ForgeSlot key={i} formId={form.id} lines={lines} index={i} kind={kind} onChange={change(kind, i)} />
            ))}
          </div>
        ))}
        <p className="dig-note">T1 is the best tier. Restoring is final.</p>
      </div>
      <div className="forge-preview">
        <ItemTip item={draftItem(form, lines)} state={s} />
        <div className="forge-total">
          <span>Ancient Data</span>
          <b className={`num ${cost > have ? 'bad' : ''}`}>
            <MatIcon id={ANCIENT_DATA} size={12} /> {fmt(cost)} / {fmt(have)}
          </b>
        </div>
        <button
          className="btn primary forge-go"
          disabled={!!reason}
          title={reason ?? ''}
          onClick={() => game.act((st, ctx) => { if (!restoreRelic(st, ctx, lines)) setLines([]); })}
        >
          Restore relic
        </button>
        {reason && lines.length > 0 && <p className="lock-note small">{reason}</p>}
      </div>
    </div>
  );
}

export function slotLabel(base: BaseDef): string {
  if (base.slot === 'offhand') return base.tags.includes('shield') ? 'Shield (Offhand)' : 'Offhand';
  if (base.slot === 'body') return 'Body Armour';
  return base.slot.charAt(0).toUpperCase() + base.slot.slice(1);
}

export function baseStatLines(base: BaseDef): string[] {
  const lines: string[] = [];
  if (base.armour) lines.push(`Armour: ${base.armour}`);
  if (base.evasion) lines.push(`Evasion: ${base.evasion}`);
  if (base.energyShield) lines.push(`Energy Shield: ${base.energyShield}`);
  for (const imp of base.implicits ?? []) {
    if (imp.text) lines.push(imp.text);
  }
  return lines;
}

export function restorationLockReason(s: GameState, a: SkillAction): string | null {
  if (skillLevel(s, 'archaeology') < a.level) return `Requires Archaeology level ${a.level}`;
  if (a.accomplishments && !s.professionProgress.legacyAccess[a.id]) {
    const reason = professionAccessReason(s, { skill: a.skill, level: a.level, accomplishments: a.accomplishments });
    if (reason) return reason;
  }
  const st = stationLevelFor(a);
  if (st && (s.account.hideout[st.station] ?? 1) < st.level) {
    return `Needs Forge level ${st.level}`;
  }
  return null;
}
