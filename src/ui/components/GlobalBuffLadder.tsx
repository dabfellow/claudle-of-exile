import { useEffect, useState } from 'react';
import { GLOBAL_SKILL_BUFFS } from '../../data/globalBuffs';
import { accountSkillLevel } from '../../engine/globalBuffs';
import type { GameState, SkillId } from '../../engine/types';

export function GlobalBuffLadder({ s, skill }: { s: GameState; skill: SkillId }) {
  const tiers = GLOBAL_SKILL_BUFFS[skill];
  const [shiftHeld, setShiftHeld] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => setShiftHeld(e.shiftKey);
    window.addEventListener('keydown', onKey);
    window.addEventListener('keyup', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('keyup', onKey);
    };
  }, []);

  if (!tiers || tiers.length === 0) return null;
  const acctLvl = accountSkillLevel(s, skill);
  const nextTier = tiers.find((t) => acctLvl < t.level);

  return (
    <div className="card" style={{ padding: '8px 12px', marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
        <div className="row" style={{ gap: '8px', alignItems: 'center' }}>
          <b style={{ fontSize: '0.84rem' }}>Account Mastery Ladder</b>
          <div className="mastery-milestone-pips">
            {tiers.map((t) => {
              const unlocked = acctLvl >= t.level;
              return (
                <span
                  key={t.level}
                  className={`mastery-pip ${unlocked ? 'unlocked' : ''} global`}
                  title={`Lv ${t.level}: ${t.label}`}
                >
                  {t.level}
                </span>
              );
            })}
          </div>
        </div>
        <span className="muted" style={{ fontSize: '0.74rem' }}>
          {nextTier ? `Next at Lv ${nextTier.level}: ${nextTier.label} · ` : 'All tiers unlocked · '}
          Hold <b>Shift</b> for full breakdown
        </span>
      </div>

      {shiftHeld && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(210px, 1fr))', gap: '6px', borderTop: '1px solid var(--border)', paddingTop: '6px' }}>
          {tiers.map((t) => {
            const unlocked = acctLvl >= t.level;
            return (
              <div
                key={t.level}
                style={{
                  fontSize: '0.76rem',
                  padding: '4px 6px',
                  borderRadius: '4px',
                  background: unlocked ? 'rgba(255, 255, 255, 0.05)' : 'transparent',
                  opacity: unlocked ? 1 : 0.55,
                }}
              >
                <div className="row" style={{ justifyContent: 'space-between' }}>
                  <b>Lv {t.level}</b>
                  <span className={unlocked ? 'good' : 'muted'}>{unlocked ? 'Active' : 'Locked'}</span>
                </div>
                <div className="muted">{t.label}</div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
