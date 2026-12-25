import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { DELVE_HAZARDS, DELVE_INSTALLATIONS, DELVE_TRAITS, WORLDROOT_DEPTH, delveBand, type DelveHazard, type DelveTrait } from '../../data/delve';
import type { DelveState } from '../../engine/delve';
import { game, useGame } from '../../game';
import { fmt, GameIcon } from './common';
import { Icon } from './Icon';
import type { StationGlyphName } from './StationDock';
import './delve.css';

/** Show nearby depths or all reached depths with the selected trait. */
function ShaftMap({ delve, layer, select, limit = delve.deepest, activeLayer, trait }: {
  delve: DelveState;
  layer: number;
  select?: (layer: number) => void;
  limit?: number;
  activeLayer?: number;
  trait?: DelveTrait;
}) {
  const first = Math.max(1, Math.min(layer - 2, limit - 4));
  const last = Math.min(limit + 1, first + 5);
  const { layers } = delve;
  const matches = useMemo(() => trait
    ? Object.keys(layers).map(Number).filter((depth) => depth <= limit && layers[depth].traits.includes(trait))
    : null, [layers, limit, trait]);
  const depths = matches ?? Array.from({ length: last - first + 1 }, (_, index) => first + index);
  return (
    <div className={`delve-shaft${trait ? ' filtered' : ''}`} aria-label={trait ? 'Matching depths' : 'Mine shaft'}>
      {matches?.length === 0 && <p className="delve-filter-empty">No reached depths have this trait yet.</p>}
      {depths.map((depth) => {
        const band = delveBand(depth);
        const reached = depth <= limit;
        const selected = depth === layer;
        const active = depth === activeLayer;
        const data = reached ? delve.layers[depth] : undefined;
        const traits = DELVE_TRAITS.filter((trait) => data?.traits.includes(trait.id));
        const stations = reached ? DELVE_HAZARDS.filter((hazard) =>
          delve.installations.some((station) => station.layer === depth && station.type === DELVE_INSTALLATIONS[hazard].id),
        ) : [];
        const classes = [
          'delve-layer', reached ? '' : 'unreached', selected ? 'selected' : '',
          active ? 'lantern' : '', traits.some((trait) => trait.id === 'motherlode') ? 'motherlode' : '',
        ].filter(Boolean).join(' ');
        const contents = (
          <>
            <span className="delve-depth num">Depth {fmt(depth)}</span>
            <span className="delve-layer-name">
              {reached ? (depth === WORLDROOT_DEPTH ? 'Worldroot Chamber' : band.name) : 'Unexplored'}
            </span>
            <span className="delve-marks">
              {active && <span className="delve-lantern-dot" role="img" aria-label="Mining here" />}
              {traits.map((trait) => <TraitIcon key={trait.id} trait={trait} />)}
              {stations.map((hazard) => (
                <span className="delve-mark" key={hazard} data-tone={hazard} title={DELVE_INSTALLATIONS[hazard].name}>
                  <HazardIcon hazard={hazard} />
                </span>
              ))}
            </span>
          </>
        );
        const style = { '--stratum': reached ? band.color : '#71675f' } as CSSProperties;
        return select ? (
          <button type="button" className={classes} key={depth} style={style} disabled={!reached}
            aria-pressed={selected} onClick={() => select(depth)}>
            {contents}
          </button>
        ) : <div className={classes} key={depth} style={style}>{contents}</div>;
      })}
    </div>
  );
}

const TRAIT_ICONS = {
  rich: 'mining', crystal: 'gemcutting', fossil: 'archaeology',
  flooded: 'drop', unstable: 'bolt', motherlode: 'astrology',
} as const;

export function TraitIcon({ trait }: { trait: (typeof DELVE_TRAITS)[number] }) {
  return (
    <span className="delve-mark" data-tone={trait.id} title={trait.name} role="img" aria-label={trait.name}>
      <GameIcon name={TRAIT_ICONS[trait.id]} size={16} />
    </span>
  );
}

const INSTALLATION_ICON: Record<DelveHazard, string> = { 'cave-in': 'support', flood: 'drop', gas: 'wind' };
/** Larger emblems on the installation cards: rock bolts, a pump and a ventilation fan. */
export const INSTALLATION_GLYPH: Record<DelveHazard, StationGlyphName> = { 'cave-in': 'rock-bolt', flood: 'pump', gas: 'vent-fan' };

export function HazardIcon({ hazard }: { hazard: DelveHazard }) {
  return <Icon name={INSTALLATION_ICON[hazard]} />;
}

/** Inline in the Time Away summary and available later in the Activity bar. */
export function DelveReplay() {
  const s = useGame();
  const events = s.delve.replay;
  const [shown, setShown] = useState(0);
  const [reducedMotion] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  useEffect(() => {
    if (!events.length || shown >= events.length || reducedMotion) return;
    const timer = window.setTimeout(() => setShown(shown + 1), 400);
    return () => window.clearTimeout(timer);
  }, [events.length, reducedMotion, shown]);
  if (!events.length) return null;
  const count = reducedMotion ? events.length : shown;
  const event = events[Math.max(0, count - 1)];
  const start = events[0].fromDepth;
  const displayDepth = count ? event.layer : start;
  const reached = count ? event.revealedDepth : start;
  return (
    <section className="delve-replay">
      <div className="delve-replay-heading">
        <h3>Descent replay</h3>
        <span className="num small">
          {count}/{events.length}
        </span>
        <button
          className="btn"
          onClick={() =>
            game.act((st) => {
              st.delve.replay = [];
              setShown(0);
            })
          }
        >
          {count >= events.length ? 'Done' : 'Skip'}
        </button>
      </div>
      <div className="delve-replay-frame" key={displayDepth}>
        <ShaftMap delve={s.delve} layer={displayDepth} limit={reached} />
      </div>
      <p className="small" aria-live={count >= events.length ? 'polite' : 'off'}>
        {count > 0 ? event.text : `Returning to layer ${displayDepth}…`}
      </p>
    </section>
  );
}

export function MineActivity({ delve }: { delve: DelveState }) {
  const [showReplay, setShowReplay] = useState(false);
  if (!delve.log.length && !delve.replay.length) return null;
  const latest = delve.log.at(-1);
  const heading = (
    <>
      <strong>Mine activity</strong>
      {latest && <span>{latest}</span>}
    </>
  );
  if (delve.log.length === 1 && !delve.replay.length) {
    return <li className="feed-item delve-feed">{heading}</li>;
  }
  return (
    <li className="feed-item delve-feed">
      <details>
        <summary>{heading}</summary>
        {delve.replay.length > 0 && (
          showReplay ? <DelveReplay /> : (
            <button className="btn sm" type="button" onClick={() => setShowReplay(true)}>Replay time away</button>
          )
        )}
        {delve.log.length > 1 && (
          <ol className="delve-feed-history">
            {delve.log.slice(0, -1).reverse().map((event, index) => <li key={index}>{event}</li>)}
          </ol>
        )}
      </details>
    </li>
  );
}
