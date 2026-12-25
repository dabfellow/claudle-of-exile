import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { facetFamilies, facetGem, facetLabel } from '../../data/gemFacets';
import type { GemFamily } from '../../data/gemcutting';
import { materialDef } from '../../data/materials';
import { actionDef, type SkillAction } from '../../data/skills';
import { recipeMaterialCount } from '../../engine/bank';
import { cutTray, recutGem } from '../../engine/gemFacets';
import { getUnequippedGems, selectGemForRecycle } from '../../engine/gemcutting';
import { ROUGH_TYPES, STAR_ROUGH, roughType } from '../../engine/roughGems';
import { actionIntervalMs, startSkillAction, stopAction } from '../../engine/skills';
import { deriveStats } from '../../engine/stats';
import type { GameState } from '../../engine/types';
import { game, useGame } from '../../game';
import { GEM_GLYPHS } from '../assets';
import { Badge, EmptyState, fmt, GameIcon, MatIcon, ProgressBar } from './common';
import { GemIcon } from './GemView';
import { HelpTip } from './SkillHelp';
import './lapidary.css';

const PERKS = [
  [10, 'One extra plan slot'], [25, 'Small rough takes two facets'], [50, '10% less Arcane Dust per cut'],
  [100, '50% higher Star Stone chance'], [200, '10% faster cutting'],
] as const;

const stationArt = import.meta.glob<string>('../../../public/assets/gemcutting/*.png', { eager: true, import: 'default', query: '?url&no-inline' });
const polished = { str: 'ruby', dex: 'emerald', int: 'sapphire' };
const accents = { str: '#e47b86', dex: '#7cd4a3', int: '#84c5f3' };

export function StationIcon({ name, size }: { name: string; size: number }) {
  return <img className="lapidary-art" src={stationArt[`../../../public/assets/gemcutting/${name}.png`]} alt="" width={size} height={size} draggable={false} />;
}

function ReagentIcon({ id, size = 24 }: { id: string; size?: number }) {
  if (id === STAR_ROUGH) return <StationIcon name="amber" size={size} />;
  if (roughType(id)) return <StationIcon name="rough-gem" size={size} />;
  if (id === 'arcane_dust' || id === 'emberroot') return <StationIcon name={id.replace('_', '-')} size={size} />;
  return <MatIcon id={id} size={size} />;
}

export function LapidaryMaterials({ s }: { s: GameState }) {
  return <ul className="lapidary-material-dock" aria-label="Gemcutting materials">
    {(['rough_gem', 'arcane_dust', 'emberroot'] as const).map((id) => (
      <li key={id}>
        <span className="lapidary-socket"><MatIcon id={id} size={32} /></span>
        <span>{id === 'rough_gem' ? 'Rough Gems' : materialDef(id).name}</span>
        <b className="num" title={recipeMaterialCount(s.storage.bank, id).toLocaleString()}>{fmt(recipeMaterialCount(s.storage.bank, id))}</b>
      </li>
    ))}
  </ul>;
}

export function PaintedGem({ def, support, size }: { def: { id: string; name: string; attr: keyof typeof polished; signatureFor?: string }; support: boolean; size: number }) {
  const glyph = GEM_GLYPHS[def.signatureFor ?? def.id] ?? GEM_GLYPHS[def.id];
  const initials = def.name.split(/\s+/).map((word) => word[0]).join('').slice(0, 2);
  return <span className="lapidary-painted-gem" aria-hidden="true">
    <StationIcon name={def.signatureFor ? 'amber' : `${polished[def.attr]}${support ? '-support' : ''}`} size={size} />
    {size >= 40 && <span className="lapidary-sigil">
      {glyph ? <span style={{ '--lapidary-glyph': `url(${glyph})` } as CSSProperties} /> : initials}
    </span>}
  </span>;
}

export function RecipeArt({ recipe, size }: { recipe: SkillAction; size: number }) {
  const gem = recipe.gem;
  const exact = gem?.exactId ? facetGem(gem.exactId) : undefined;
  if (exact) return <PaintedGem def={exact} support={!('role' in exact)} size={size} />;
  const output = Object.keys(recipe.protectedOutputs ?? recipe.outputs ?? {})[0];
  if (output) return <ReagentIcon id={output} size={size} />;
  const family = gem?.family;
  const stone = gem?.kind === 'signature' ? 'amber' : family === 'summon' ? 'amethyst'
    : family === 'damage_support' ? 'ruby-support' : family === 'attack' ? 'ruby'
    : family === 'defence' || gem?.kind === 'support' ? 'emerald-support' : 'sapphire';
  return <StationIcon name={stone} size={size} />;
}

export function possibleFamilies(a: SkillAction): GemFamily[] {
  const cut = a.gem;
  if (cut?.kind === 'exact' && cut.exactId) {
    const def = facetGem(cut.exactId);
    return def ? facetFamilies(def) : [];
  }
  if (cut?.kind === 'family' && cut.family) return [cut.family];
  if (cut?.kind === 'support' || cut?.kind === 'signature') return ['defence', 'damage_support'];
  return ['attack', 'elemental', 'summon', 'defence'];
}

function facetNames(facets: string[]): string {
  return facets.map((facet) => facetLabel(facet)?.name ?? facet).join(' · ') || 'Plain cut';
}

export function GemTray() {
  const s = useGame();
  const gems = cutTray(s);
  if (!gems.length) return null;
  return <section className="away-alert lapidary-tray" aria-label="Gem tray">
    <div className="row"><b>Gem tray</b><span className="spacer" /><button className="btn sm" onClick={() => game.act((st) => { st.gemcutting.tray = []; })}>Clear tray</button></div>
    {gems.map((gem) => {
      const def = facetGem('gemId' in gem ? gem.gemId : gem.supportId);
      return def && <div className={gem.rough === STAR_ROUGH ? 'lapidary-tray-piece star' : 'lapidary-tray-piece'} key={gem.uid}>
        <GemIcon def={def} support={'supportId' in gem} size={32} />
        <div><b>{def.name}</b>{gem.rough === STAR_ROUGH && <span className="good"> · Star Stone</span>}
          <p className="small muted">{facetNames(gem.facets ?? [])}</p></div>
      </div>;
    })}
  </section>;
}

export function Catalogue({ s }: { s: GameState }) {
  const count = s.gemcutting.catalogue.length;
  return <section className="card lapidary-card lapidary-catalogue">
    <header className="lapidary-panel-head"><h2>Every new gem and facet pairing counts</h2><Badge tone="gold">{count} cut</Badge></header>
    <ol className="lapidary-milestones" aria-label="Catalogue milestones">
      {PERKS.map(([threshold, text]) => (
        <li key={threshold} className={count >= threshold ? 'earned' : ''}>
          <b className="num" aria-label={`${threshold} entries${count >= threshold ? ', unlocked' : ''}`}>{threshold}</b>
          <span>{text}</span>
        </li>
      ))}
    </ol>
    <div className="gem-case"><h3>Display case</h3>
    {count === 0 && <p>Cut a gem with a facet to fill the first cushion.</p>}
    <div className="lapidary-display">{s.gemcutting.catalogue.map((entry) => {
      const [id, facets] = entry.split('|');
      const def = facetGem(id);
      return <div className="lapidary-entry" key={entry}>
        <span className="lapidary-socket">{def ? <PaintedGem def={def} support={!('role' in def)} size={48} /> : <StationIcon name="amethyst" size={48} />}</span>
        <b>{def?.name ?? id}</b>
        <p className="muted small">{facetNames(facets ? facets.split(',') : [])}</p>
      </div>;
    })}{Array.from({ length: Math.max(0, 12 - count) }, (_, i) => <span key={i} className="gem-cushion" aria-hidden><GameIcon name="gemcutting" size={34} /></span>)}</div></div>
  </section>;
}

const recycleFilters = ['All', 'Skill', 'Support', 'Lv 1'] as const;
type RecycleBatch = { current: number; remaining: number[]; total: number };

function startRecycle(uid: number) {
  return game.act((st, ctx) => {
    selectGemForRecycle(st, uid);
    return startSkillAction(st, ctx, 'recycle_gem');
  });
}

export function Recycling({ s, notify, onGoLoupe }: { s: GameState; notify: (message: string) => void; onGoLoupe: () => void }) {
  const [filter, setFilter] = useState<(typeof recycleFilters)[number]>('All');
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<number[]>([]);
  const [batch, setBatch] = useState<RecycleBatch>();
  const currentBatch = useRef<RecycleBatch>();
  const updateBatch = useCallback((next: RecycleBatch | undefined) => {
    currentBatch.current = next;
    setBatch(next);
  }, []);
  const available = getUnequippedGems(s);
  const shown = available.filter((gem) => filter === 'All'
    || (filter === 'Skill' && gem.kind === 'skill')
    || (filter === 'Support' && gem.kind === 'support')
    || (filter === 'Lv 1' && gem.level === 1));
  const selected = available.filter((gem) => picked.includes(gem.uid));
  const d = deriveStats(s);
  const recycleAction = actionDef('recycle_gem');
  const recyclingUid = s.action?.kind === 'skill' && s.action.actionId === 'recycle_gem' ? s.selectedGemRecycleUid : null;
  const recycleInterval = actionIntervalMs(s, recycleAction, d);

  useEffect(() => {
    const queued = currentBatch.current;
    if (!queued) return;
    // Starting the next cycle notifies React synchronously. Publish its UID before starting it.
    const state = game.state;
    if (state.action?.kind === 'skill' && state.action.actionId === 'recycle_gem'
        && state.selectedGemRecycleUid === queued.current) return;
    const stillOwned = state.storage.gems.some((gem) => gem.uid === queued.current)
      || state.storage.supportGems.some((gem) => gem.uid === queued.current);
    if (stillOwned || state.action) {
      updateBatch(undefined);
      notify('Bulk recycling stopped.');
      return;
    }
    const [next, ...remaining] = queued.remaining;
    if (next === undefined) {
      notify(`Recycled ${queued.total} gems.`);
      updateBatch(undefined);
      return;
    }
    updateBatch({ ...queued, current: next, remaining });
    const result = startRecycle(next);
    if (result !== null) updateBatch(undefined);
    if (result) notify(result);
  }, [batch, notify, recyclingUid, updateBatch]);

  const togglePick = (uid: number) => setPicked((prev) => prev.includes(uid) ? prev.filter((id) => id !== uid) : [...prev, uid]);

  const beginBatch = () => {
    const [first, ...rest] = selected;
    if (!first || s.action) return;
    const result = startRecycle(first.uid);
    if (result === null) {
      updateBatch({ current: first.uid, remaining: rest.map((gem) => gem.uid), total: selected.length });
      setPicked([]);
      setSelecting(false);
      notify(`Recycling ${selected.length} ${selected.length === 1 ? 'gem' : 'gems'}.`);
    } else if (result) notify(result);
  };
  const stopBatch = () => {
    const queued = currentBatch.current;
    updateBatch(undefined);
    game.act((state) => {
      if (state.action?.kind === 'skill' && state.action.actionId === 'recycle_gem'
          && state.selectedGemRecycleUid === queued?.current) stopAction(state);
    });
    notify('Bulk recycling stopped.');
  };

  return <section className="card lapidary-card lapidary-crusher">
    <header className="lapidary-panel-head">
      <span className="lapidary-tool"><StationIcon name="crusher" size={38} /></span>
      <h2>Crush spare gems into dust</h2>
      <Badge>{available.length} unsocketed</Badge>
    </header>
    {!!available.length && <div className="lapidary-crusher-controls">
      <div className="gem-chips" role="group" aria-label="Filter gems">
        {recycleFilters.map((value) => <button type="button" className={`gem-chip ${value === filter ? 'active' : ''}`} key={value} aria-pressed={value === filter} onClick={() => setFilter(value)}>{value}</button>)}
      </div>
      {batch ? (
        <button className="btn sm" onClick={stopBatch}>Stop batch · {batch.remaining.length + 1} left</button>
      ) : (
        <button className="btn sm" aria-pressed={selecting} onClick={() => { setSelecting(!selecting); setPicked([]); }}>{selecting ? 'Cancel selection' : 'Bulk recycle'}</button>
      )}
    </div>}
    {selecting && <div className="lapidary-bulk">
      <span className="small">{selected.length} selected · Recycles one gem at a time while this tab is open.</span>
      <button className="btn sm" disabled={!shown.length} onClick={() => setPicked((prev) => [...new Set([...prev, ...shown.map((gem) => gem.uid)])])}>Select shown</button>
      <button className="btn sm primary" disabled={!selected.length || !!s.action} title={s.action ? 'Stop the current activity to start a batch' : undefined} onClick={beginBatch}>
        Recycle {selected.length || 'selected'} {selected.length === 1 ? 'gem' : 'gems'}
      </button>
    </div>}
    {!available.length ? (
      <EmptyState
        icon={<GameIcon name="gemcutting" size={28} />}
        title="No spare gems"
        action={<button className="btn sm primary" onClick={onGoLoupe}>Cut a gem</button>}
      >
        Gems you aren't using show up here.
      </EmptyState>
    ) : !shown.length ? (
      <EmptyState small title="No gems match this filter" />
    ) : (
      <div className="lapidary-recycle-grid">
        {shown.map((g) => {
          const gem = g.kind === 'skill'
            ? s.storage.gems.find((item) => item.uid === g.uid)
            : s.storage.supportGems.find((item) => item.uid === g.uid);
          const def = facetGem(g.gemId) ?? { id: g.gemId, name: g.name, attr: 'str' as const };
          const gemFacets = gem?.facets ?? [];
          const carats = roughType(gem?.rough)?.carats ?? 1;
          const smaller = ROUGH_TYPES.find((r) => r.carats === carats - 1);
          const isRecycling = recyclingUid === g.uid;

          return <div key={g.uid} className="lapidary-recycle-card" style={{ '--stone': accents[def.attr] } as CSSProperties}>
            {selecting && <label className="lapidary-pick-gem" title={`Select ${g.name} for recycling`}><input type="checkbox" checked={picked.includes(g.uid)} onChange={() => togglePick(g.uid)} aria-label={`Select ${g.name} for recycling`} /></label>}
            <div className="lapidary-recycle-head">
              <span className="lapidary-socket"><PaintedGem def={def} support={g.kind === 'support'} size={60} /></span>
              <div>
                <div className="lapidary-gem-name">
                  <b>{g.name}</b>
                  {g.level !== undefined ? <Badge>Lv {g.level}</Badge> : <Badge>Support</Badge>}
                </div>
                <div className="lapidary-faces">
                  {gemFacets.length > 0 ? gemFacets.map((f, idx) => (
                    <span key={idx} className="lapidary-face filled pill">{facetLabel(f)?.name ?? f}</span>
                  )) : <span className="muted small">Plain cut (no facets)</span>}
                </div>
              </div>
            </div>

            {gemFacets.length > 0 && (
              <span className="lapidary-recut-tip">
                <HelpTip tip={smaller ? (
                  <>Scour returns <b>1× {smaller.name}</b> ({smaller.carats} ct) and keeps the gem{g.level !== undefined ? ` (Lv ${g.level})` : ''}.</>
                ) : (
                  <>Scour removes facets and keeps the gem{g.level !== undefined ? ` (Lv ${g.level})` : ''}. A 1 ct rough returns no stone.</>
                )} />
              </span>
            )}

            {isRecycling && s.action?.kind === 'skill' && (
              <ProgressBar value={s.action.progress / recycleInterval} />
            )}

            <div className="lapidary-split-actions">
              <button
                className="btn sm"
                disabled={!gemFacets.length || !!batch}
                title={!gemFacets.length ? 'Only faceted gems can be recut' : 'Remove facets and recover a smaller rough stone'}
                onClick={() => notify(game.act((st) => recutGem(st, g.uid)) ?? 'Facets removed. The gem is ready to equip again.')}
              >
                Scour
              </button>
              {isRecycling ? (
                <button className="btn sm" onClick={() => game.act(stopAction)}>Stop</button>
              ) : (
                <button
                  className="btn sm primary"
                  disabled={!!batch}
                  aria-label={`Recycle ${g.name} for 5 Arcane Dust`}
                  onClick={() => notify(startRecycle(g.uid) ?? `Recycling ${g.name} for 5 Arcane Dust`)}
                >
                  +5 Dust
                </button>
              )}
            </div>
          </div>;
        })}
      </div>
    )}
  </section>;
}
