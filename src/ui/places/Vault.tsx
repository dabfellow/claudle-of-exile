import type { ReactNode } from 'react';
import { ACTIVE_GEMS } from '../../data/gems';
import { UNIQUES } from '../../data/bases';
import type { FlaskInstance, Item } from '../../engine/types';
import { fmt, MatIcon } from '../components/common';
import { mapIcon } from '../components/mapIcon';
import { FlaskIcon } from '../components/FlaskView';
import { GemIcon } from '../components/GemView';
import { ItemIcon } from '../components/ItemView';
import { placeArt } from './art';

/** The picture on the front of each drawer. */
const DRAWER_ART: Record<string, ReactNode> = {
  gear: <ItemIcon item={{ baseId: 'plate_vest' } as Item} size={30} />,
  uniques: <ItemIcon item={{ baseId: UNIQUES[0].baseId, uniqueId: UNIQUES[0].id } as Item} size={30} />,
  currency: <MatIcon id="divine" size={42} />,
  materials: <MatIcon id="iron_ore" size={42} />,
  gems: <GemIcon def={ACTIVE_GEMS[0]} size={40} />,
  flasks: <FlaskIcon f={{ uid: 0, flaskId: 'life_medium', rarity: 'normal', charges: 99, prefixes: [], suffixes: [] } as unknown as FlaskInstance} size={40} />,
  maps: <img src={mapIcon()} alt="" width={42} height={42} />,
};

export function MapArt({ id, size = 48 }: { id?: string; size?: number }) {
  return <img src={mapIcon(id)} alt="" width={size} height={size} />;
}

/** A treasure room with a row of drawers under it: one per kind of thing kept there. */
export function VaultScene<T extends string>({ place, title, drawers, value, onChange, children }: {
  place: 'vault' | 'guildvault';
  title: string;
  drawers: { id: T; label: string; art: keyof typeof DRAWER_ART; count?: number }[];
  value: T;
  onChange: (id: T) => void;
  children?: ReactNode;
}) {
  return (
    <header className="vault-scene" style={{ backgroundImage: `url(${placeArt(place)})` }}>
      <div className="vault-title"><h2>{title}</h2>{children}</div>
      <div className="vault-drawers" role="tablist" aria-label={title}>
        {drawers.map((x) => (
          <button key={x.id} type="button" role="tab" aria-selected={value === x.id} onClick={() => onChange(x.id)}>
            <span className="vault-drawer-art">{DRAWER_ART[x.art]}</span>
            <b>{x.label}</b>
            {!!x.count && <i className="num">{fmt(x.count)}</i>}
          </button>
        ))}
      </div>
    </header>
  );
}
