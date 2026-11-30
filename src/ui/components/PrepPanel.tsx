import { useState } from 'react';
import {
  PREP_MANUAL_UNLOCK_USES,
  PREP_RULE_LABELS,
  PREP_SLOT_LABELS,
  PREP_SLOTS,
  prepDef,
  prepItemsForSlot,
  type PrepRuleCondition,
} from '../../data/prep';
import { activatePrep, prepAutoUnlocked, prepHoursStocked, setPrepAutoRule, setPrepOffline, slotPrepItem } from '../../engine/prep';
import type { GameState } from '../../engine/types';
import { game } from '../../game';
import { MatIcon } from './common';

function fmtMinutes(ms: number): string {
  const mins = Math.ceil(ms / 60_000);
  if (mins >= 60) {
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return m ? `${h}h ${m}m` : `${h}h`;
  }
  return `${mins}m`;
}

export function PrepPanel({ s }: { s: GameState }) {
  const [notice, setNotice] = useState<string | null>(null);
  const unlocked = prepAutoUnlocked(s);
  const manualUses = s.prep?.manualUses ?? 0;

  return (
    <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <b style={{ fontSize: '0.92rem' }}>Combat Prep</b>
        <label className="row" style={{ gap: '6px', fontSize: '0.78rem', cursor: 'pointer' }} title="Allow unlocked auto-consume rules to spend stocked Prep during offline combat.">
          <input
            type="checkbox"
            checked={!!s.prep?.useOffline}
            onChange={(e) => game.act((st) => setPrepOffline(st, e.target.checked))}
          />
          <span className="muted">Use offline</span>
        </label>
      </div>

      {!unlocked && (
        <div className="muted" style={{ fontSize: '0.76rem' }}>
          Auto-consume rule locked: activate Prep manually {manualUses}/{PREP_MANUAL_UNLOCK_USES} times.
        </div>
      )}

      {PREP_SLOTS.map((slot) => {
        const slottedId = s.prep?.slots[slot] ?? null;
        const active = s.prep?.active[slot] ?? null;
        const activeDef = active ? prepDef(active.id) : undefined;
        const slottedDef = slottedId ? prepDef(slottedId) : undefined;
        const stock = slottedId ? (s.storage.bank[slottedId] ?? 0) : 0;
        const rule = s.prep?.auto[slot] ?? { enabled: false, when: 'always' as PrepRuleCondition };
        const options = prepItemsForSlot(slot);
        const hours = prepHoursStocked(s, slot);

        return (
          <div key={slot} style={{ borderTop: '1px solid var(--border)', paddingTop: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
              <span className="muted" style={{ fontSize: '0.76rem', fontWeight: 600 }}>{PREP_SLOT_LABELS[slot]}</span>
              {activeDef && active ? (
                <span className="pill good" style={{ fontSize: '0.72rem' }}>
                  {activeDef.name} · {fmtMinutes(active.remainingMs)}
                </span>
              ) : (
                <span className="muted" style={{ fontSize: '0.72rem' }}>Inactive</span>
              )}
            </div>

            <div className="row" style={{ gap: '6px', alignItems: 'center' }}>
              {slottedId && <MatIcon id={slottedId} size={18} />}
              <select
                className="input"
                style={{ flex: 1, minWidth: 0, fontSize: '0.8rem', padding: '3px 6px' }}
                value={slottedId ?? ''}
                onChange={(e) => game.act((st) => slotPrepItem(st, slot, e.target.value || null))}
              >
                <option value="">— None —</option>
                {options.map((opt) => {
                  const n = s.storage.bank[opt.id] ?? 0;
                  return (
                    <option key={opt.id} value={opt.id}>
                      {opt.name} ({n})
                    </option>
                  );
                })}
              </select>
              <button
                className="btn sm"
                disabled={!slottedId || stock < 1}
                onClick={() => {
                  let err: string | null = null;
                  game.act((st, ctx) => { err = activatePrep(st, slot, true, ctx); });
                  setNotice(err);
                }}
              >
                Use ({stock})
              </button>
            </div>

            {slottedDef && (
              <div className="muted" style={{ fontSize: '0.74rem' }}>
                {slottedDef.desc}{hours > 0 ? ` · ~${hours.toFixed(1)}h stocked` : ''}
              </div>
            )}

            {unlocked && (
              <div className="row" style={{ gap: '6px', alignItems: 'center', fontSize: '0.75rem' }}>
                <label className="row" style={{ gap: '4px', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={rule.enabled}
                    onChange={(e) => game.act((st) => setPrepAutoRule(st, slot, e.target.checked))}
                  />
                  <span>Auto</span>
                </label>
                <select
                  className="input"
                  style={{ flex: 1, fontSize: '0.75rem', padding: '2px 5px' }}
                  value={rule.when}
                  disabled={!rule.enabled}
                  onChange={(e) => game.act((st) => setPrepAutoRule(st, slot, rule.enabled, e.target.value as PrepRuleCondition))}
                >
                  {(Object.keys(PREP_RULE_LABELS) as PrepRuleCondition[]).map((k) => (
                    <option key={k} value={k}>{PREP_RULE_LABELS[k]}</option>
                  ))}
                </select>
              </div>
            )}
          </div>
        );
      })}

      {notice && <div className="muted" style={{ fontSize: '0.76rem', color: 'var(--warn)' }}>{notice}</div>}
    </div>
  );
}
