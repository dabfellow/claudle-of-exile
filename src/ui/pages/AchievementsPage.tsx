import { useState, type CSSProperties } from 'react';
import { ACHIEVEMENTS, CATEGORY_NAMES, perkTotals, type AchievementCategory, type AchievementDef } from '../../data/achievements';
import { baseDef, uniqueDef } from '../../data/bases';
import { materialDef } from '../../data/materials';
import { describeStats } from '../../data/statText';
import { achievementProgress, perkText } from '../../engine/achievements';
import { describeUniqueModDef } from '../../engine/items';
import { isClassic } from '../../engine/challenge';
import type { GameState } from '../../engine/types';
import { useGame } from '../../game';
import { fmt, GameIcon, MatIcon, Tabs, Tooltip } from '../components/common';
import { Icon } from '../components/Icon';
import './hall-of-deeds.css';

const CATEGORIES = Object.keys(CATEGORY_NAMES) as AchievementCategory[];
type Show = 'all' | 'todo' | 'done';

const CATEGORY_ICON: Record<AchievementCategory, string> = { campaign: 'book', combat: 'combat', bosses: 'skull', maps: 'map', crafting: 'forge', skilling: 'mining', character: 'tree', challenge: 'trophy' };

/** The medal itself: bronze-dark with a ring filling up around it, then solid gold. */
function Medal({ icon, pct }: { icon: string; pct: number }) {
  return <span className="deed-medal" style={{ '--done': `${pct * 360}deg` } as CSSProperties} aria-hidden="true"><i><Icon name={icon} size={30} /></i></span>;
}

/** An achievement-only unique, with its mods on hover or tap. */
function UniqueReward({ id }: { id: string }) {
  const u = uniqueDef(id);
  const base = baseDef(u.baseId);
  return (
    <Tooltip
      content={
        <div className="tip">
          <div className="tip-title rarity-unique">{u.name}</div>
          <div className="muted">
            {base.name} · level {base.reqLevel}
          </div>
          {u.mods.map((m, i) => (
            <div key={i} className="small">
              {describeUniqueModDef(m)}
            </div>
          ))}
          <div className="dim small" style={{ fontStyle: 'italic', marginTop: 4 }}>
            {u.flavour}
          </div>
          <div className="dim small">Only from this achievement. Never drops, can't be traded.</div>
        </div>
      }
    >
      <span className="deed-perk unique-name">
        <GameIcon name="trophy" size={12} /> {u.name}
      </span>
    </Tooltip>
  );
}

/** Lasting rewards first (they change play), then currency as pictures. */
function Rewards({ a }: { a: AchievementDef }) {
  const perks = [...perkText(a.perks ?? {}), ...describeStats(a.perks?.stats ?? {})];
  if (!a.reward && !a.unique && !perks.length) return null;
  return (
    <span className="deed-rewards">
      {a.unique && <UniqueReward id={a.unique} />}
      {perks.map((t) => <span key={t} className="deed-perk">{t}</span>)}
      {Object.entries(a.reward ?? {}).map(([id, n]) => <span key={id} className="deed-pay" title={`${fmt(n)} ${materialDef(id).name}`}><MatIcon id={id} size={24} /><b className="num">{fmt(n)}</b></span>)}
    </span>
  );
}

function Deed({ s, a }: { s: GameState; a: AchievementDef }) {
  const p = achievementProgress(s, a.id);
  const pct = p.done ? 1 : Math.min(1, p.value / p.target);
  return (
    <li className={`deed-tile ${p.done ? 'done' : ''}`}>
      <Medal icon={CATEGORY_ICON[a.category]} pct={pct} />
      <b>{a.name}</b>
      <span className="deed-what">{a.desc}</span>
      {!p.done && p.target > 1 && <span className="deed-far num">{fmt(p.value)} / {fmt(p.target)}</span>}
      <Rewards a={a} />
    </li>
  );
}

/** What this character's achievements add up to, and what the realm has from them. */
function EarnedBonuses({ s }: { s: GameState }) {
  const mine = perkTotals(s.achievements);
  const realm = perkTotals(s.account.achievementRewards ?? []);
  const lines = [
    ...perkText({ passivePoints: mine.passivePoints, offlineHours: mine.offlineHours }),
    ...describeStats(mine.stats),
    ...perkText({ atlasPoints: realm.atlasPoints, stashTabs: realm.stashTabs }),
  ];
  const uniques = ACHIEVEMENTS.filter((a) => a.unique && s.achievements.includes(a.id)).map((a) => a.unique!);
  if (!lines.length && !uniques.length) return null;
  return <div className="deed-ribbon" title="These stay with this character for good. Atlas points and stash tabs are shared by all of them."><b>Earned so far</b>{lines.map((t) => <span key={t} className="deed-perk">{t}</span>)}{uniques.map((id) => <UniqueReward key={id} id={id} />)}</div>;
}

export function AchievementsPage() {
  const s = useGame();
  const [show, setShow] = useState<Show>('all');
  const inPlay = ACHIEVEMENTS.filter((a) => (!a.hidden || s.achievements.includes(a.id)) && (a.category !== 'skilling' || !isClassic(s)));
  const done = inPlay.filter((a) => s.achievements.includes(a.id)).length;
  const wanted = (a: AchievementDef) => show === 'all' || (show === 'done') === s.achievements.includes(a.id);
  return (
    <section className="deeds" aria-label="Achievements">
      <EarnedBonuses s={s} />
      <Tabs<Show>
        compact
        value={show}
        onChange={setShow}
        tabs={[
          { id: 'all', label: 'All', count: inPlay.length },
          { id: 'todo', label: 'To do', count: inPlay.length - done },
          { id: 'done', label: 'Done', count: done },
        ]}
      />
      {CATEGORIES.filter((c) => c !== 'skilling' || !isClassic(s)).map((c) => {
        const all = inPlay.filter((a) => a.category === c);
        const list = all.filter(wanted);
        if (!list.length) return null;
        const n = all.filter((a) => s.achievements.includes(a.id)).length;
        return (
          <section key={c}>
            <h2><Icon name={CATEGORY_ICON[c]} size={22} /> {CATEGORY_NAMES[c]} <small className="num">{n} of {all.length}</small></h2>
            <ul className="deed-wall">{list.map((a) => <Deed key={a.id} s={s} a={a} />)}</ul>
          </section>
        );
      })}
    </section>
  );
}
