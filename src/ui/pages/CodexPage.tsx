import { useState } from 'react';
import { UNIQUES } from '../../data/bases';
import {
  BESTIARY_FAMILIES,
  BESTIARY_TIERS,
  COLLECTION_TIERS,
  MAX_PINNED_BESTIARY,
  REALM_BESTIARY_BONUS,
  REALM_BESTIARY_MILESTONE,
} from '../../data/codex';
import { MONSTER_PROFILES } from '../../data/monsterProfiles';
import { RELIC_FORMS } from '../../data/relics';
import { bestiaryBonusFor, collectionProgress, togglePinnedBestiary } from '../../engine/codex';
import { game, useGame } from '../../game';
import { CampaignJournal } from '../components/CampaignJournal';
import { fmt, PageHeader, ProgressBar, Tabs } from '../components/common';
import { AchievementsPage } from './AchievementsPage';

type CodexTab = 'quests' | 'achievements' | 'bestiary' | 'collection';

/** Your story so far, your deeds, and what you've met and found. */
export function CodexPage({ onSelectZone }: { onSelectZone: (zoneId: string) => void }) {
  const s = useGame();
  const [tab, setTab] = useState<CodexTab>('quests');
  const pinned = s.pinnedBestiary ?? [];
  const col = collectionProgress(s);
  const seenUniques = new Set(s.account.uniquesSeen ?? []);
  const seenRelics = new Set(s.account.relicsSeen ?? []);

  return (
    <div className="page">
      <PageHeader title="Codex" art="codex">Your quests and achievements, the monsters you've met, and the Uniques and relics you've found.</PageHeader>

      <Tabs<CodexTab>
        tabs={[
          { id: 'quests', label: 'Quests' },
          { id: 'achievements', label: 'Achievements', count: s.achievements.length },
          { id: 'bestiary', label: 'Bestiary' },
          { id: 'collection', label: `Collection (${col.found}/${col.total})` },
        ]}
        value={tab}
        onChange={setTab}
      />

      {tab === 'quests' && <CampaignJournal showRewards onSelectZone={onSelectZone} />}
      {tab === 'achievements' && <AchievementsPage />}

      {tab === 'bestiary' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: '12px' }}>
          {BESTIARY_FAMILIES.map((family) => {
            const prof = MONSTER_PROFILES[family];
            const b = bestiaryBonusFor(s, family);
            const nextTier = BESTIARY_TIERS.find((t) => b.charKills < t.kills);
            const isPinned = pinned.includes(family);
            const realmPct = Math.min(100, (b.realmKills / REALM_BESTIARY_MILESTONE) * 100);

            return (
              <div key={family} className="card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <b>{prof.name}</b>
                    <div className="muted" style={{ fontSize: '0.76rem' }}>
                      Character: {fmt(b.charKills)} kills · Realm: {fmt(b.realmKills)}
                    </div>
                  </div>
                  <button
                    className={`btn sm ${isPinned ? '' : 'ghost'}`}
                    disabled={!isPinned && pinned.length >= MAX_PINNED_BESTIARY}
                    onClick={() => game.act((st) => togglePinnedBestiary(st, family))}
                    title={isPinned ? 'Unpin from info bar' : `Pin to info bar (max ${MAX_PINNED_BESTIARY})`}
                  >
                    {isPinned ? 'Pinned' : 'Pin'}
                  </button>
                </div>

                {nextTier ? (
                  <div>
                    <div className="row" style={{ justifyContent: 'space-between', fontSize: '0.76rem' }}>
                      <span className="muted">Next tier ({fmt(nextTier.kills)})</span>
                      <span>{fmt(b.charKills)} / {fmt(nextTier.kills)}</span>
                    </div>
                    <ProgressBar value={b.charKills / nextTier.kills} />
                  </div>
                ) : (
                  <div className="pill good" style={{ fontSize: '0.74rem', alignSelf: 'flex-start' }}>
                    Max character tier reached
                  </div>
                )}

                <div className="row" style={{ flexWrap: 'wrap', gap: '6px', fontSize: '0.76rem' }}>
                  <span className="pill">+{b.dmgPct}% Damage</span>
                  <span className="pill">+{b.rarityPct}% Rarity</span>
                  {b.ailmentReductionPct > 0 && <span className="pill">-{b.ailmentReductionPct}% Ailment Dur.</span>}
                </div>

                <div style={{ borderTop: '1px solid var(--border)', paddingTop: '6px', fontSize: '0.75rem' }}>
                  <div className="row" style={{ justifyContent: 'space-between' }}>
                    <span className="muted">Realm 1M Milestone</span>
                    <span className={b.realmUnlocked ? 'good' : 'muted'}>
                      {b.realmUnlocked
                        ? `Unlocked (+${REALM_BESTIARY_BONUS.dmgPct}% Dmg, +${REALM_BESTIARY_BONUS.rarityPct}% Rarity)`
                        : `${realmPct.toFixed(1)}%`}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'collection' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          <div className="card" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            <div className="row" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
              <b>Realm Catalog Progress</b>
              <span>{col.found} / {col.total} ({col.pct}%)</span>
            </div>
            <ProgressBar value={col.found / col.total} />
            <div className="muted" style={{ fontSize: '0.78rem' }}>
              Uniques: {col.uniquesFound}/{col.uniquesTotal} · Restored Relics: {col.relicsFound}/{col.relicsTotal} (Account-wide, non-stacking)
            </div>
            <div className="row" style={{ flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
              {COLLECTION_TIERS.map((tier) => {
                const active = col.pct >= tier.pct;
                const desc = [
                  tier.stats.itemRarity ? `+${tier.stats.itemRarity}% Rarity` : null,
                  tier.stats.goldFind ? `+${tier.stats.goldFind}% Gold` : null,
                ].filter(Boolean).join(', ');
                return (
                  <span key={tier.pct} className={`pill ${active ? 'good' : ''}`} style={{ fontSize: '0.75rem' }}>
                    {tier.label}: {desc}
                  </span>
                );
              })}
            </div>
          </div>

          <div className="card">
            <b style={{ display: 'block', marginBottom: '8px' }}>Restored Relics ({col.relicsFound}/{col.relicsTotal})</b>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '6px' }}>
              {RELIC_FORMS.map((r) => {
                const ok = seenRelics.has(r.id);
                return (
                  <div key={r.id} className="row" style={{ justifyContent: 'space-between', fontSize: '0.8rem', opacity: ok ? 1 : 0.45 }}>
                    <span>{r.name}</span>
                    <span className={ok ? 'good' : 'muted'}>{ok ? 'Logged' : 'Locked'}</span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="card">
            <b style={{ display: 'block', marginBottom: '8px' }}>Unique Items ({col.uniquesFound}/{col.uniquesTotal})</b>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '6px' }}>
              {UNIQUES.map((u) => {
                const ok = seenUniques.has(u.id);
                return (
                  <div key={u.id} className="row" style={{ justifyContent: 'space-between', fontSize: '0.8rem', opacity: ok ? 1 : 0.45 }}>
                    <span style={{ color: ok ? 'var(--unique)' : undefined }}>{u.name}</span>
                    <span className={ok ? 'good' : 'muted'}>{ok ? 'Found' : '???'}</span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
