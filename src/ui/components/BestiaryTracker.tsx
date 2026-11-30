import { BESTIARY_TIERS } from '../../data/codex';
import { MONSTER_PROFILES } from '../../data/monsterProfiles';
import { bestiaryBonusFor } from '../../engine/codex';
import { useGame } from '../../game';
import { fmt } from './common';

export function BestiaryTracker() {
  const s = useGame();
  const pinned = s.pinnedBestiary ?? [];
  if (pinned.length === 0) return null;

  return (
    <div style={{ padding: '8px 10px', borderBottom: '1px solid var(--border)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
      <div className="muted" style={{ fontSize: '0.7rem', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
        Pinned Bestiary
      </div>
      {pinned.map((family) => {
        const b = bestiaryBonusFor(s, family);
        const nextTier = BESTIARY_TIERS.find((t) => b.charKills < t.kills);
        return (
          <div key={family} className="row" style={{ justifyContent: 'space-between', fontSize: '0.76rem' }}>
            <span>{MONSTER_PROFILES[family].name}</span>
            <span className="muted">
              {fmt(b.charKills)}{nextTier ? ` / ${fmt(nextTier.kills)}` : ' (Max)'}
            </span>
          </div>
        );
      })}
    </div>
  );
}
