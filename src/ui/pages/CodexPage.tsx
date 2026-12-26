import { KindPicker } from '../components/KindPicker';
import { useState, type CSSProperties } from 'react';
import { baseDef, UNIQUES } from '../../data/bases';
import { BESTIARY_FAMILIES, BESTIARY_TIERS, COLLECTION_TIERS, MAX_PINNED_BESTIARY, REALM_BESTIARY_BONUS, REALM_BESTIARY_MILESTONE } from '../../data/codex';
import { MONSTER_PROFILES, type MonsterArchetype } from '../../data/monsterProfiles';
import { RELIC_FORMS } from '../../data/relics';
import { uniqueSections } from '../../data/uniqueList';
import { bestiaryBonusFor, collectionProgress, togglePinnedBestiary } from '../../engine/codex';
import type { GameState, Item } from '../../engine/types';
import { game, useGame } from '../../game';
import { CampaignJournal } from '../components/CampaignJournal';
import { fmt } from '../components/common';
import { EnemyIcon } from '../components/EnemyIcon';
import { Icon } from '../components/Icon';
import { ItemIcon } from '../components/ItemView';
import { SECTION_LABEL, UniqueSpot } from '../components/UniqueShelf';
import { placeArt } from '../places/art';
import { PictureTabs } from '../places/Bench';
import { AchievementsPage } from './AchievementsPage';
import '../places/stage.css';
import './library.css';

type CodexTab = 'quests' | 'achievements' | 'bestiary' | 'collection';

/** Your story so far, your deeds, and what you've met and found: a library with an open book in it. */
export function CodexPage({ onSelectZone }: { onSelectZone: (zoneId: string) => void }) {
  const s = useGame();
  const [tab, setTab] = useState<CodexTab>('quests');
  const col = collectionProgress(s);
  return (
    <div className="page library">
      <section className="stage library-hall" style={{ '--skill': '#e0b365', backgroundImage: `url(${placeArt('codex')})` } as CSSProperties}><div className="stage-title"><h1>Codex</h1></div></section>
      <PictureTabs<CodexTab> label="Codex" value={tab} onChange={setTab} tabs={[
        { id: 'quests', label: 'Story', art: <Icon name="book" size={30} /> },
        { id: 'achievements', label: 'Achievements', art: <Icon name="trophy" size={30} />, note: `${s.achievements.length} earned` },
        { id: 'bestiary', label: 'Bestiary', art: <EnemyIcon id={TROPHY.beast} />, note: 'Your hunts' },
        { id: 'collection', label: 'Collection', art: <ItemIcon item={{ baseId: UNIQUES[0].baseId, uniqueId: UNIQUES[0].id } as Item} size={36} />, note: `${col.found} of ${col.total}` },
      ]} />
      {tab === 'quests' && <CampaignJournal showRewards onSelectZone={onSelectZone} />}
      {tab === 'achievements' && <AchievementsPage />}
      {tab === 'bestiary' && <Trophies s={s} />}
      {tab === 'collection' && <Museum s={s} />}
    </div>
  );
}

/** A face for each kind of monster. */
const TROPHY: Record<MonsterArchetype, string> = { brute: 'hillgiant', armoured: 'gildedknight', duelist: 'dervish', swarm: 'rat', venom: 'gardenwasp', beast: 'direwolf', caster: 'hexmerchant', spectral: 'frostwraith', ice_golem: 'screegolem' };

/** Monster heads on the wall. Hunt a kind and you hit it harder and it drops better loot. */
function Trophies({ s }: { s: GameState }) {
  const pinned = s.pinnedBestiary ?? [];
  return (
    <ul className="trophy-wall">
      {BESTIARY_FAMILIES.map((family) => {
        const b = bestiaryBonusFor(s, family);
        const rank = BESTIARY_TIERS.filter((t) => b.charKills >= t.kills).length;
        const next = BESTIARY_TIERS[rank];
        const isPinned = pinned.includes(family);
        const earns = next && [next.dmgPct > 0 && `+${next.dmgPct}% damage`, next.rarityPct > 0 && `+${next.rarityPct}% rarity`, next.ailmentReductionPct > 0 && `ailments ${next.ailmentReductionPct}% shorter`].filter(Boolean).join(', ');
        return (
          <li key={family} className={`trophy ${rank ? 'hung' : ''}`}>
            <span className="trophy-head"><EnemyIcon id={TROPHY[family]} /></span>
            <button type="button" className="trophy-pin" aria-pressed={isPinned} disabled={!isPinned && pinned.length >= MAX_PINNED_BESTIARY} title={isPinned ? 'Stop showing this in the sidebar' : `Show this count in the sidebar (up to ${MAX_PINNED_BESTIARY})`} onClick={() => game.act((st) => togglePinnedBestiary(st, family))}><Icon name="target" size={16} /> {isPinned ? 'Tracked' : 'Track'}</button>
            <h2>{MONSTER_PROFILES[family].name}</h2>
            <span className="trophy-stars" aria-label={`Rank ${rank} of ${BESTIARY_TIERS.length}`}>{BESTIARY_TIERS.map((_, i) => <i key={i} className={i < rank ? 'on' : ''}>★</i>)}</span>
            <div className="trophy-bar" title={next ? `At ${fmt(next.kills)} kills: ${earns}` : 'Every rank earned'}><u style={{ width: `${next ? Math.min(1, b.charKills / next.kills) * 100 : 100}%` }} /><b className="num">{next ? `${fmt(b.charKills)} / ${fmt(next.kills)}` : `${fmt(b.charKills)} killed`}</b></div>
            {rank > 0 && <p><b>+{b.dmgPct}%</b> damage <b>+{b.rarityPct}%</b> rarity{b.ailmentReductionPct > 0 && <> <b>-{b.ailmentReductionPct}%</b> ailments</>}</p>}
            {next && <small>Next: {earns}</small>}
            <small title={`At ${fmt(REALM_BESTIARY_MILESTONE)} kills by all your characters: +${REALM_BESTIARY_BONUS.dmgPct}% damage, +${REALM_BESTIARY_BONUS.rarityPct}% rarity`}>{b.realmUnlocked ? 'Million-kill bonus earned' : `All your characters: ${fmt(b.realmKills)}`}</small>
          </li>
        );
      })}
    </ul>
  );
}

const SLOT_ORDER = ['weapon', 'offhand', 'helmet', 'body', 'gloves', 'boots', 'belt', 'amulet', 'ring'];
const SLOT_WORD: Record<string, string> = { weapon: 'Weapons', offhand: 'Off hand', helmet: 'Helmets', body: 'Body armour', gloves: 'Gloves', boots: 'Boots', belt: 'Belts', amulet: 'Amulets', ring: 'Rings' };

/** Every unique and relic in the game, each in its spot: dark until you find it. */
function Museum({ s }: { s: GameState }) {
  const col = collectionProgress(s);
  const seen = new Set(s.account.uniquesSeen ?? []);
  const relics = new Set(s.account.relicsSeen ?? []);
  const every = uniqueSections();
  const slotOf = (u: { baseId: string }) => baseDef(u.baseId).slot;
  const slots = [...new Set(every.flatMap(([, list]) => list.map(slotOf)))].sort((a, b) => SLOT_ORDER.indexOf(a) - SLOT_ORDER.indexOf(b));
  const [slot, setSlot] = useState<string>(slots[0]);
  const sections = every.map(([title, list]) => [title, list.filter((u) => slotOf(u) === slot)] as const).filter(([, list]) => list.length);
  return (
    <div className="museum">
      <div className="museum-road" role="progressbar" aria-label="Collection" aria-valuenow={col.pct}>
        <u style={{ width: `${(col.found / col.total) * 100}%` }} />
        {COLLECTION_TIERS.map((t) => <span key={t.pct} className={col.pct >= t.pct ? 'on' : ''} style={{ left: `${t.pct}%` }}><i>{col.pct >= t.pct ? '✓' : `${t.pct}%`}</i><b>{t.stats.itemRarity ? `+${t.stats.itemRarity}% rarity` : ''}</b><b>{t.stats.goldFind ? `+${t.stats.goldFind}% gold` : ''}</b></span>)}
      </div>
      <h2>Restored relics <small className="num">{col.relicsFound} of {col.relicsTotal}</small></h2>
      <ul className="museum-relics">{RELIC_FORMS.map((r) => <li key={r.id} className={relics.has(r.id) ? 'on' : ''} title={relics.has(r.id) ? r.lore : 'Restore this in Archaeology'}><ItemIcon item={{ baseId: r.baseId } as Item} size={62} /><b>{r.name}</b></li>)}</ul>
      <KindPicker label="Kind of item" value={slot} onChange={setSlot} kinds={slots.map((x) => { const all = every.flatMap(([, list]) => list.filter((u) => slotOf(u) === x)); return { id: x, label: SLOT_WORD[x] ?? x, art: <Icon name={x} size={26} />, note: `${all.filter((u) => seen.has(u.id)).length}/${all.length}` }; })} />
      {sections.map(([title, list]) => (
        <section key={title}>
          <h2>{SECTION_LABEL[title] ?? title} <small className="num">{list.filter((u) => seen.has(u.id)).length} of {list.length}</small></h2>
          <div className="museum-shelf">{list.map((u) => <UniqueSpot key={u.id} s={s} u={u} known={seen.has(u.id)} status={seen.has(u.id) ? 'Found' : 'Not found yet'} />)}</div>
        </section>
      ))}
    </div>
  );
}
