import type { PassiveNode } from '../../../data/passiveTree';

const ATTR_COLOR = { str: 'var(--str)', dex: 'var(--dex)', int: 'var(--int)' } as const;

/** A stretch of road between pockets, giving attributes. */
export const isRoad = (n: PassiveNode): boolean => n.kind === 'travel' || n.kind === 'highway';

/** The colours of the attributes a road gives: one, or two on a border. A road giving all three is left neutral. */
function roadColors(n: PassiveNode): string[] {
  const keys = (['str', 'dex', 'int'] as const).filter((k) => n.stats[k]);
  return keys.length > 2 ? [] : keys.map((k) => ATTR_COLOR[k]);
}

const R = 9;

/** A road on the map, tinted by its attribute and filled in once taken. A road giving two attributes is split down the middle. */
export function RoadShape({ node, on, can }: { node: PassiveNode; on: boolean; can: boolean }) {
  const [a, b] = roadColors(node);
  const tint = (c: string | undefined) => (c ? `color-mix(in srgb, ${c} ${on ? 80 : 26}%, #171a22)` : on ? '#b9b3a4' : '#1c1f28');
  return (
    <>
      <circle
        className="body"
        r={R}
        style={{ fill: tint(a), stroke: on ? 'var(--accent-2)' : can ? '#b89a62' : a ? `color-mix(in srgb, ${a} 45%, #4a5060)` : '#5c6374', strokeWidth: 3 }}
      />
      {b && <path d={`M0,${-R + 1.5}A${R - 1.5},${R - 1.5} 0 0 1 0,${R - 1.5}Z`} style={{ fill: tint(b), pointerEvents: 'none' }} />}
    </>
  );
}
