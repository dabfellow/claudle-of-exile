import { gearVerdict, type GearVerdict as Verdict } from '../../engine/gearVerdict';
import type { GameState, Item } from '../../engine/types';
import { Icon } from './Icon';

const pct = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n) >= 1000 ? '999' : Math.abs(n).toFixed(Math.abs(n) < 10 ? 1 : 0)}%`;
const tone = (n: number) => (n > 0.5 ? 'up' : n < -0.5 ? 'down' : 'flat');

export const VERDICT_TEXT: Record<Verdict['kind'], string> = {
  better: 'Better than what you wear',
  worse: 'Worse than what you wear',
  mixed: 'Better in some ways, worse in others',
  same: 'About the same as what you wear',
};

/** The corner mark on an item: a green arrow for an upgrade, a red one for a downgrade, both for a trade-off. */
export function VerdictMark({ verdict }: { verdict: Verdict | null }) {
  if (!verdict || verdict.kind === 'same') return null;
  return (
    <svg className={`verdict-mark ${verdict.kind}`} viewBox="0 0 20 20" role="img" aria-label={VERDICT_TEXT[verdict.kind]}>
      {verdict.kind === 'better' && <path className="up" d="M10 2 18 11H13V18H7V11H2Z" />}
      {verdict.kind === 'worse' && <path className="down" d="M10 18 2 9H7V2H13V9H18Z" />}
      {verdict.kind === 'mixed' && <><path className="up" d="M5.5 2 11 9H8V17H3V9H0Z" /><path className="down" d="M14.5 18 9 11H12V3H17V11H20Z" /></>}
    </svg>
  );
}

/** The two numbers on one line, for a card on a shelf. */
export function VerdictLine({ verdict, why }: { verdict: Verdict | null; why: string | null }) {
  if (why) return <span className="verdict-line bad">{why.replace(/^Requires level /i, 'Level ')}</span>;
  if (!verdict) return null;
  return (
    <span className="verdict-line num">
      <span className={tone(verdict.damage)} title="Your damage"><Icon name="weapon" size={13} />{pct(verdict.damage)}</span>
      <span className={tone(verdict.toughness)} title="Your toughness"><Icon name="offhand" size={13} />{pct(verdict.toughness)}</span>
    </span>
  );
}

/** The same answer in two big numbers, for the item panel. */
export function VerdictStrip({ s, item }: { s: GameState; item: Item }) {
  const v = gearVerdict(s, item);
  if (!v) return null;
  return (
    <div className={`verdict-strip ${v.kind}`} title={VERDICT_TEXT[v.kind]}>
      <span className={tone(v.damage)}><Icon name="weapon" size={18} /><b>{pct(v.damage)}</b><small>Damage</small></span>
      <span className={tone(v.toughness)}><Icon name="offhand" size={18} /><b>{pct(v.toughness)}</b><small>Toughness</small></span>
    </div>
  );
}
