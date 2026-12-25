import { useState } from 'react';
import { ATLAS_SPECIAL_PERKS, SPECIAL_MAP_ACTIONS, type SpecialMapKind } from '../../data/cartography';
import { materialDef } from '../../data/materials';
import type { SkillAction } from '../../data/skills';
import type { GameState } from '../../engine/types';
import { game, useGame } from '../../game';
import { fmt, MatIcon } from './common';
import './cartography-board.css';

const SCRAP_KEYS = [
  ['boss_scrap', 'Boss Scraps'],
  ['vault_scrap', 'Vault Scraps'],
  ['guardian_scrap', 'Guardian Scraps'],
  ['guardian_trophy', 'Guardian Trophies'],
  ['lost_chart', 'Lost Charts'],
] as const;

export const SPECIAL = {
  boss: { label: 'Boss Map', seal: '#b4693e', icon: 'boss-map' },
  vault: { label: 'Vault Map', seal: '#d4a347', icon: 'vault-map' },
  guardian: { label: 'Guardian Map', seal: '#b84444', icon: 'guardian-map' },
  pinnacle: { label: 'Pinnacle Map', seal: '#8b5cf6', icon: 'pinnacle-map' },
  lost: { label: 'Lost Chart', seal: '#2dd4bf', icon: 'lost-chart' },
} satisfies Record<SpecialMapKind, { label: string; seal: string; icon: string }>;

const STOCK_ART: Partial<Record<string, string>> = {
  boss_scrap: 'boss-scrap', vault_scrap: 'vault-scrap', guardian_scrap: 'guardian-scrap',
  guardian_trophy: 'guardian-trophy', lost_chart: 'lost-chart',
  completed_atlas_chart: 'pinnacle-map', atlas_survey_record: 'plain-map',
  doom_key_fragment: 'guardian-trophy',
  inscription_fragment: 'inscription-fragment', return_inscription: 'return-inscription',
  choir_inscription: 'choir-inscription', circuit_inscription: 'circuit-inscription', convergence_inscription: 'convergence-inscription',
};

const stationArt = import.meta.glob<string>('../../../public/assets/cartography/*.png', { eager: true, import: 'default', query: '?url&no-inline' });

export function StationArt({ name, size = 36 }: { name: string; size?: number }) {
  return <img className="carto-item-art" src={stationArt[`../../../public/assets/cartography/${name}.png`]} width={size} height={size} alt="" draggable={false} />;
}

function MaterialArt({ id, size = 34 }: { id: string; size?: number }) {
  const art = STOCK_ART[id];
  return art ? <StationArt name={art} size={size} /> : <MatIcon id={id} size={size} />;
}

export function CartographyStocks({ s }: { s: GameState }) {
  return <ul className="carto-stocks" aria-label="Survey currencies">
    {SCRAP_KEYS.map(([id, label]) => <li key={id} title={materialDef(id).desc}>
      <span className="carto-socket"><MaterialArt id={id} /><b className="num">{fmt(s.storage.bank[id] ?? 0)}</b></span>
      <span>{label}</span>
    </li>)}
  </ul>;
}

export function OutputArt({ a, size = 44 }: { a: SkillAction; size?: number }) {
  if (a.specialMap) return <StationArt name={SPECIAL[a.specialMap.kind].icon} size={size} />;
  if (a.chart) return <StationArt name="plain-map" size={size} />;
  const material = Object.keys(a.outputs ?? a.protectedOutputs ?? {})[0];
  return material ? <MaterialArt id={material} size={size} /> : null;
}

export function AwayMaps() {
  const s = useGame();
  const rows = s.cartography.awayMaps;
  if (!rows.length) return null;
  return <section className="away-alert" aria-label="Special maps crafted">
    <div className="row">
      <b>Cartography · Special maps assembled</b>
      <span className="spacer" />
      <button className="btn sm" onClick={() => game.act((st) => { st.cartography.awayMaps = []; })}>Clear</button>
    </div>
    {rows.map((r, i) => <p key={i} className="small">{r.count}× {r.kind[0].toUpperCase() + r.kind.slice(1)} Map (T{r.tier})</p>)}
  </section>;
}

const ATLAS_PAGE_SIZE = 18;
const atlasSlots = new Map(SPECIAL_MAP_ACTIONS.map(({ name, specialMap }) => {
  const { kind, tier } = specialMap!;
  return [`${kind}:${tier}`, { name, icon: SPECIAL[kind].icon }];
}));

export function AtlasTab({ s }: { s: GameState }) {
  const [page, setPage] = useState(0);
  const count = s.cartography.atlas.length;
  const filed = new Set(s.cartography.atlas);
  const slots = [...new Set([...atlasSlots.keys(), ...filed])];
  const pageCount = Math.ceil(slots.length / ATLAS_PAGE_SIZE);
  const currentPage = Math.min(page, pageCount - 1);
  const first = currentPage * ATLAS_PAGE_SIZE;
  return <section className="carto-panel carto-atlas" aria-label="Atlas of special maps">
    <div className="carto-section-heading"><h2>Each new special map earns a place here</h2><b className="num">{count} entries</b></div>
    <ol className="carto-milestones">
      {ATLAS_SPECIAL_PERKS.map((p) => <li key={p.entries} className={count >= p.entries ? 'reached' : ''}>
        <strong className="num">{p.entries}</strong><span>{p.label}</span>
      </li>)}
    </ol>
    <ul className="carto-atlas-grid" aria-label="Map pedestals">
      {slots.slice(first, first + ATLAS_PAGE_SIZE).map((key) => {
        const slot = atlasSlots.get(key);
        const filled = filed.has(key);
        return <li key={key} className={filled ? 'filed' : 'unfiled'}>
          <StationArt name={slot?.icon ?? 'plain-map'} size={42} />
          <span>{slot?.name ?? key.replace(':', ' T')}</span>
          <small>{filled ? 'Charted' : 'Uncharted'}</small>
        </li>;
      })}
    </ul>
    <div className="carto-atlas-pages">
      {Array.from({ length: pageCount }, (_, i) => <button key={i} type="button" className="btn sm"
        aria-pressed={currentPage === i} onClick={() => setPage(i)}>Folio {i + 1}</button>)}
    </div>
  </section>;
}
