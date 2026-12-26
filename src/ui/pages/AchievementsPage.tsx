import { KindPicker } from '../components/KindPicker';
import { useState, type CSSProperties, type ReactNode } from 'react';
import { ACHIEVEMENTS, CATEGORY_NAMES, perkTotals, type AchievementCategory, type AchievementDef } from '../../data/achievements';
import { baseDef, uniqueDef } from '../../data/bases';
import { materialDef } from '../../data/materials';
import { HARD_BOSSES, UBER_BOSSES } from '../../data/maps';
import { actBossZone, zonesInAct } from '../../data/zones';
import { describeStats } from '../../data/statText';
import { achievementProgress, perkText } from '../../engine/achievements';
import { describeUniqueModDef } from '../../engine/items';
import { isClassic } from '../../engine/challenge';
import type { GameState } from '../../engine/types';
import { useGame } from '../../game';
import { Art, fmt, GameIcon, MatIcon, Tabs, Tooltip } from '../components/common';
import { EnemyIcon } from '../components/EnemyIcon';
import { Icon } from '../components/Icon';
import { FLASK_ART } from '../itemArt';
import './hall-of-deeds.css';

const CATEGORIES = Object.keys(CATEGORY_NAMES) as AchievementCategory[];
type Show = 'all' | 'todo' | 'done';

const CATEGORY_ICON: Record<AchievementCategory, string> = { campaign: 'book', combat: 'combat', bosses: 'skull', maps: 'map', crafting: 'forge', skilling: 'mining', character: 'tree', challenge: 'trophy' };

/** A picture of the deed: the boss you beat, the thing you made. Falls back to its category's sign. */
function deedArt(a: AchievementDef): ReactNode {
  const mat = (id: string) => <MatIcon id={id} size={44} />;
  const thing = (src: string) => <Art src={src} alt="" size={46} fallback={<Icon name={CATEGORY_ICON[a.category]} size={30} />} />;
  const act = /act_(\d)/.exec(a.id) ?? /^conqueror_?(\d?)$/.exec(a.id);
  if (act) {
    const n = Number(act[1] || 1);
    const zone = a.id.startsWith('conqueror') ? zonesInAct(n).find((z) => z.id !== actBossZone(n)?.id) : actBossZone(n);
    if (zone) return <EnemyIcon id={zone.boss.id} />;
  }
  const by: [RegExp, () => ReactNode][] = [
    [/^slayer/, () => thing('items/bastard_sword')], [/^rare_kills/, () => thing('monsters/hexmerchant')], [/^deaths/, () => <Icon name="skull" size={32} />], [/^deathless/, () => <Icon name="shield" size={32} />],
    [/^flask|^brewer/, () => <img src={Object.values(FLASK_ART)[0]} width={42} height={42} alt="" />], [/^looter/, () => mat('gold')], [/^boss_/, () => <EnemyIcon id="boss_crownless" />], [/^hard_all/, () => <EnemyIcon id={HARD_BOSSES[0].id} />], [/^uber_all/, () => mat(UBER_BOSSES[0].keyId)],
    [/^crafter/, () => mat('chaos')], [/^bench/, () => mat('alchemy')], [/^salvager/, () => mat('arcane_dust')], [/^unique|^rare_find/, () => thing(a.id.startsWith('rare') ? 'items/gladiator_sword' : 'items/dragonfang_sword')],
    [/^total|^skill_99$/, () => <Icon name="mining" size={32} />], [/astrology/, () => <Icon name="astrology" size={32} />], [/^gatherer/, () => mat('yew_log')], [/^delve/, () => mat('adamant_ore')], [/^smith/, () => mat('mithril_bar')],
    [/^heist/, () => thing('monsters/vaultthief')], [/^expedition/, () => mat('ancient_data')], [/^meals/, () => <Icon name="cooking" size={32} />], [/^maps_drawn/, () => <GameIcon name="map" size={34} color="#cfc9ff" />], [/^doomed_\d/, () => <GameIcon name="map" size={34} color="#ff7468" />],
    [/^gem_/, () => mat('rough_gem')], [/^full_bar/, () => <Icon name="gem" size={32} />],
  ];
  return by.find(([test]) => test.test(a.id))?.[1]() ?? <Icon name={CATEGORY_ICON[a.category]} size={30} />;
}

/** The medal itself: bronze-dark with a ring filling up around it, then solid gold. */
function Medal({ art, pct }: { art: ReactNode; pct: number }) {
  return <span className="deed-medal" style={{ '--done': `${pct * 360}deg` } as CSSProperties} aria-hidden="true"><i>{art}</i></span>;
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
      <Medal art={deedArt(a)} pct={pct} />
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
  // Cooking and Rune-carving have no pages any more, so they can't be the next thing to chase
  const reach = inPlay.filter((a) => !s.achievements.includes(a.id) && !/cooking|runecarving/.test(a.id)).map((a) => ({ a, p: achievementProgress(s, a.id) })).sort((x, y) => y.p.value / y.p.target - x.p.value / x.p.target || x.p.target - y.p.target).filter(({ a, p }) => p.value / p.target >= 0.4 || (p.target <= 10 && a.category !== 'bosses' && a.category !== 'challenge')).slice(0, 12).map((x) => x.a);
  const cats = CATEGORIES.filter((c) => c !== 'skilling' || !isClassic(s));
  const [kind, setKind] = useState<string>('reach');
  const wanted = (a: AchievementDef) => show === 'all' || (show === 'done') === s.achievements.includes(a.id);
  return (
    <section className="deeds" aria-label="Achievements">
      <EarnedBonuses s={s} />
      <KindPicker label="Kind of achievement" value={kind} onChange={setKind} kinds={[
        { id: 'reach', label: 'Within reach', art: <Icon name="target" size={26} />, note: reach.length },
        ...cats.map((c) => { const all = inPlay.filter((a) => a.category === c); return { id: c as string, label: CATEGORY_NAMES[c], art: <Icon name={CATEGORY_ICON[c]} size={26} />, note: `${all.filter((a) => s.achievements.includes(a.id)).length}/${all.length}` }; }),
        { id: 'all', label: 'Everything', art: <Icon name="trophy" size={26} />, note: `${done}/${inPlay.length}` },
      ]} />
      {kind === 'reach' && <ul className="deed-wall">{reach.map((a) => <Deed key={a.id} s={s} a={a} />)}</ul>}
      {kind !== 'reach' && <Tabs<Show>
        compact
        value={show}
        onChange={setShow}
        tabs={[
          { id: 'all', label: 'All', count: inPlay.length },
          { id: 'todo', label: 'To do', count: inPlay.length - done },
          { id: 'done', label: 'Done', count: done },
        ].map((t) => (kind === 'all' ? t : { ...t, count: undefined })) as { id: Show; label: string; count?: number }[]}
      />}
      {cats.filter((c) => kind === 'all' || kind === c).map((c) => {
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
