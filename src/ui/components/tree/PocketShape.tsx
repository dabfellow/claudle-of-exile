/** Small nodes, notables and keystones on the character tree: the prizes wear their region's colour, the steps to them stay quiet. */
export function PocketShape({ kind, color, on, can }: { kind: 'small' | 'notable' | 'keystone'; color: string; on: boolean; can: boolean }) {
  const mix = (pct: number, base: string) => `color-mix(in srgb, ${color} ${pct}%, ${base})`;
  const stroke = (quiet: string) => (on ? 'var(--accent-2)' : can ? '#e3bd72' : quiet);
  if (kind === 'small') {
    return <circle className="body" r={on || can ? 11 : 10} style={{ fill: on ? mix(60, '#2a2010') : '#171a21', stroke: stroke(mix(22, '#414857')), strokeWidth: 3 }} />;
  }
  if (kind === 'keystone') {
    return (
      <>
        {on && <circle className="halo" r={36} style={{ ['--region' as string]: color }} />}
        <rect className="body" x={-23} y={-23} width={46} height={46} rx={6} transform="rotate(45)" style={{ fill: on ? mix(60, '#2a2010') : mix(20, '#14161c'), stroke: stroke(mix(70, '#c9c2b2')), strokeWidth: on || can ? 5 : 3.5 }} />
        <rect x={-14} y={-14} width={28} height={28} rx={3} transform="rotate(45)" fill="none" stroke={on ? 'var(--accent-2)' : mix(65, '#8a8577')} strokeWidth={2} />
        <circle r={7} fill={on ? '#fff2cf' : mix(80, '#c9c2b2')} />
      </>
    );
  }
  return (
    <>
      {on && <circle className="halo" r={27} style={{ ['--region' as string]: color }} />}
      <circle className="body" r={20} style={{ fill: on ? mix(62, '#2a2010') : mix(26, '#15181f'), stroke: stroke(mix(58, '#767b88')), strokeWidth: on || can ? 5 : 4 }} />
      <circle r={9} fill={on ? '#fff2cf' : mix(50, '#4a4e59')} />
    </>
  );
}
