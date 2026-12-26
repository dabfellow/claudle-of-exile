import { useEffect, useRef, useState } from 'react';
import { materialDef } from '../../data/materials';
import { LEGENDS, LODGE, quirkDef, TROPHY_WALL, WORLD_TREE_GROWTH_MS, woodDef, type LodgeDef } from '../../data/woodcutting';
import { buildLodge, fellWorldTree, lodgeBlocker, lodgeTierOf, nextLodgeTier, plantBlocker, plantWorldTree, worldTreeGrowth, worldTreeReady } from '../../engine/woodcutting';
import type { Giant, GameState, LodgeId } from '../../engine/types';
import { game } from '../../game';
import { CostChips } from '../places/Bench';
import { Badge, fmt, ProgressBar } from './common';
import LOOKOUT_FRAME from '../../assets/woodcutting/lodge/cainos-lookout-frame.png';
import LOOKOUT_ROOF from '../../assets/woodcutting/lodge/cainos-lookout-roof.png';
import DRYING_AWNING from '../../assets/woodcutting/lodge/cainos-drying-awning.png';
import DRYING_RACK from '../../assets/woodcutting/lodge/cainos-drying-rack.png';
import GRINDSTONE_WHEEL from '../../assets/woodcutting/lodge/cainos-grindstone-wheel.png';
import SAP_BUCKET from '../../assets/woodcutting/lodge/cainos-sap-bucket.png';
import LOG_RACK from '../../assets/woodcutting/lodge/cainos-log-rack.png';
import LOG_STACK from '../../assets/woodcutting/lodge/cainos-log-stack.png';
import LOOSE_LOG from '../../assets/woodcutting/lodge/cainos-loose-log.png';
import CHISEL_BENCH from '../../assets/woodcutting/lodge/cainos-chisel-bench.png';
import CHISEL_TOOL from '../../assets/woodcutting/lodge/cainos-chisel-tool.png';
import WORLD_TREE_STUMP from '../../assets/woodcutting/lodge/cainos-world-tree-stump.png';
import WORLD_TREE from '../../assets/woodcutting/lodge/cainos-world-tree.png';
import './woodcutters-lodge.css';
import './giants.css';

/** Short names for what a part gave: "52 resin", "140 logs", "3 heartwood". */
export function yieldWords(yields: Record<string, number>): string {
  return Object.entries(yields)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => {
      const name = id.endsWith('_resin') ? 'resin' : id.endsWith('_log') ? 'logs' : id === 'heartwood_fragment' ? 'heartwood' : materialDef(id).name.toLowerCase();
      return `${fmt(n)} ${name}`;
    })
    .join(', ');
}

export function QuirkChips({ g }: { g: Pick<Giant, 'quirks'> }) {
  return (
    <>
      {g.quirks.map((q) => <Badge key={q} tone="gold" title={quirkDef(q).desc}>{quirkDef(q).name}</Badge>)}
    </>
  );
}

const LODGE_UPGRADES = [...LODGE, TROPHY_WALL];
type LodgeStationId = LodgeId | 'worldTree';

function LodgeStationArt({ id, tier }: { id: LodgeStationId; tier: number }) {
  switch (id) {
    case 'scoutTower':
      return <><img className="lookout-frame" src={LOOKOUT_FRAME} alt="" />{tier > 0 && <img className="lookout-roof" src={LOOKOUT_ROOF} alt="" />}</>;
    case 'dryingShed':
      return <><img className="drying-rack" src={DRYING_RACK} alt="" /><img className="drying-awning" src={DRYING_AWNING} alt="" />{tier > 0 && <img className="drying-logs" src={LOG_STACK} alt="" />}</>;
    case 'whetstone':
      return <><img className="grindstone-stand" src={LOOKOUT_FRAME} alt="" /><img className="grindstone-wheel" src={GRINDSTONE_WHEEL} alt="" /></>;
    case 'sapBuckets':
      return <>{Array.from({ length: Math.min(3, tier + 1) }, (_, i) => <img className="sap-bucket" key={i} src={SAP_BUCKET} alt="" />)}</>;
    case 'logRack':
      return <><img className="log-rack" src={LOG_RACK} alt="" /><img className="rack-logs" src={tier ? LOG_STACK : LOOSE_LOG} alt="" /></>;
    case 'heartChisel':
      return <><img className="chisel-bench" src={CHISEL_BENCH} alt="" />{tier > 0 && <img className="chisel-tool" src={CHISEL_TOOL} alt="" />}</>;
    case 'worldTree':
      return <img className={tier ? 'world-tree' : 'world-tree-stump'} src={tier ? WORLD_TREE : WORLD_TREE_STUMP} alt="" />;
    default:
      return null;
  }
}

function LodgeStation({ id, name, tier, note, selected, available, onSelect }: {
  note: string;
  id: LodgeStationId;
  name: string;
  tier: number;
  selected: boolean;
  available?: boolean;
  onSelect: () => void;
}) {
  return (
    <button type="button" className={`lodge-station station-${id}`} data-tier={tier}
      aria-expanded={selected} aria-controls="lodge-station-details" onClick={onSelect}>
      {id !== 'trophyWall' && (
        <span className="lodge-station-art" aria-hidden="true"><LodgeStationArt id={id} tier={tier} /></span>
      )}
      <span className="lodge-station-name">{name}</span>
      <small className={`lodge-station-note ${available ? 'go' : ''}`}>{note}</small>
      {available && <span className="lodge-up-arrow" title="Upgrade available"><span aria-hidden="true">↑</span><span className="lodge-sr-only">Upgrade available</span></span>}
    </button>
  );
}

function LodgeUpgradeDetails({ s, def }: { s: GameState; def: LodgeDef }) {
  const tier = lodgeTierOf(s, def.id);
  const next = nextLodgeTier(s, def.id);
  const blocker = lodgeBlocker(s, def.id);
  const short = Object.entries(next?.cost ?? {}).map(([id, n]) => [id, n - (s.storage.bank[id] ?? 0)] as const).find(([, n]) => n > 0);
  const legendLocked = def.id === 'trophyWall' && !!next && !s.giant.legends.length;
  return (
    <>
      <div className="lodge-detail-title">
        <h3>{def.name}</h3>
        <span className="muted small num">{def.tiers.length === 1 ? 'Unbuilt' : `Level ${tier} / ${def.tiers.length}`}</span>
      </div>
      <span className="muted small">{def.desc}</span>
      <div className="lodge-effects">
        {def.tiers.slice(0, tier).map((t) => <span key={t.level} className="small good">Built: {t.effect}</span>)}
      </div>
      {next ? (
        <div className="lodge-upgrade-action">
          <div className="lodge-effects">
            {!legendLocked && <CostChips s={s} inputs={next.cost} />}
          </div>
          <button
            className="btn primary"
            disabled={!!blocker}
            onClick={() => game.act((st, ctx) => buildLodge(st, ctx, def.id))}
          >
            {blocker === 'Missing materials' && short ? `Need ${fmt(short[1])} more ${materialDef(short[0]).name}` : blocker ?? (def.id === 'trophyWall' ? 'Build Trophy Wall' : `Build level ${next.tier}`)}
          </button>
        </div>
      ) : <Badge tone="success">Fully built</Badge>}
    </>
  );
}

function WorldTreeDetails({ s }: { s: GameState }) {
  const wt = s.giant.worldTree;
  const now = Date.now();
  const growth = worldTreeGrowth(s, now);
  const ready = worldTreeReady(s, now);
  const blocker = plantBlocker(s);
  const daysLeft = wt ? Math.max(0, Math.ceil(((1 - growth) * WORLD_TREE_GROWTH_MS) / 86400000)) : 0;
  return (
    <>
      <div className="lodge-detail-title"><h3>World Tree</h3><span className="muted small">{s.storage.bank.world_tree_seed ?? 0} seeds</span></div>
      {wt ? (
        <>
          <ProgressBar value={growth} color="var(--success)" label={ready ? 'Fully grown' : `${Math.floor(growth * 100)}%, about ${daysLeft} days to go`} />
          {ready && (
            <div className="giant-actions">
              <button className="btn primary" disabled={!!s.giant.current?.worldTree} onClick={() => game.act((st, ctx) => fellWorldTree(st, ctx))}>Fell your World Tree</button>
            </div>
          )}
          <p className="muted small giant-note">It grows for 120 real days, offline included. Grown, it is a personal legend with the best parts in the game. The giant you were on waits for you.</p>
        </>
      ) : (
        <>
          <span className="muted small">A rare seed from legendary giants grows here over 120 days. Planting requires the Trophy Wall.</span>
          <button className="btn sm primary" disabled={!!blocker} title={blocker ?? undefined} onClick={() => game.act((st, ctx) => plantWorldTree(st, ctx))}>{blocker ?? 'Plant the seed'}</button>
        </>
      )}
    </>
  );
}

export function LodgeTab({ s }: { s: GameState }) {
  const [selected, select] = useState<LodgeStationId | null>(() => LODGE_UPGRADES.find((d) => !lodgeBlocker(s, d.id))?.id ?? LODGE_UPGRADES.find((d) => nextLodgeTier(s, d.id))?.id ?? null);
  const touched = useRef(false);
  const detailsRef = useRef<HTMLDivElement>(null);
  const selectedUpgrade = LODGE_UPGRADES.find((def) => def.id === selected);
  const wall = lodgeTierOf(s, TROPHY_WALL.id) > 0;
  const built = LODGE_UPGRADES.reduce((n, def) => n + lodgeTierOf(s, def.id), 0);
  const total = LODGE_UPGRADES.reduce((n, def) => n + def.tiers.length, 0);
  useEffect(() => {
    if (selected && touched.current) detailsRef.current?.scrollIntoView({ block: 'nearest' });
  }, [selected]);
  const choose = (id: LodgeStationId) => { touched.current = true; select((current) => current === id ? null : id); };
  const noteOf = (def: LodgeDef) => { const next = nextLodgeTier(s, def.id); return !next ? 'Fully built' : !lodgeBlocker(s, def.id) ? 'Ready to build' : next.effect; };
  return (
    <section className="woodcutters-lodge" aria-labelledby="lodge-title">
      <header className="lodge-header">
        <div className="lodge-window" aria-hidden="true" />
        <div className="lodge-heading">
          <h2 id="lodge-title">Woodcutter&apos;s Lodge</h2>
          <ProgressBar value={built / total} color="#d5a665" label={`${built} / ${total} built`} />
        </div>
      </header>
      <div className="lodge-workshop" role="group" aria-label="Lodge stations">
        {LODGE_UPGRADES.map((def) => (
          <LodgeStation key={def.id} id={def.id} name={def.name} tier={lodgeTierOf(s, def.id)} note={noteOf(def)}
            selected={selected === def.id} available={!lodgeBlocker(s, def.id)} onSelect={() => choose(def.id)} />
        ))}
        <LodgeStation id="worldTree" name="World Tree" tier={worldTreeReady(s, Date.now()) ? 2 : Number(!!s.giant.worldTree)} note={worldTreeReady(s, Date.now()) ? 'Fully grown' : s.giant.worldTree ? 'Growing' : 'Plant a rare seed'}
          selected={selected === 'worldTree'} onSelect={() => choose('worldTree')} />
      </div>
      <div id="lodge-station-details" className="lodge-station-details" ref={detailsRef} hidden={!selected}>
        {selected === 'worldTree' && <WorldTreeDetails s={s} />}
        {selected === 'trophyWall' && wall
          ? <TrophyWall s={s} />
          : selectedUpgrade && <LodgeUpgradeDetails s={s} def={selectedUpgrade} />}
      </div>
    </section>
  );
}

function TrophyWall({ s }: { s: GameState }) {
  return (
    <section className="lodge-trophy-wall" aria-labelledby="lodge-trophy-title">
      <div className="lodge-detail-title">
        <h3 id="lodge-trophy-title">Trophy Wall</h3>
        <span className="muted small num">{LEGENDS.filter((l) => s.giant.legends.includes(l.id)).length} / {LEGENDS.length} legends felled</span>
      </div>
      <div className="lodge-mounts">
        {LEGENDS.map((l) => {
          const log = s.giant.legendLog[l.id];
          const felled = s.giant.legends.includes(l.id);
          return (
            <article key={l.id} className={`lodge-trophy ${felled ? 'mounted' : ''}`}>
              <h4 className="lodge-nameplate">{felled ? l.name : 'Empty placard'}</h4>
              <span className="muted small">{woodDef(l.region).region} · Lv 80+</span>
              {felled && (
                <>
                  <span className="muted small">{l.desc}</span>
                  {log && <span className="small">Felled {new Date(log.at).toLocaleDateString()} · {yieldWords(log.yields)}</span>}
                </>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}
