import { infusionDef } from '../../data/alchemy';
import { game, useGame } from '../../game';

/** Strength is stored as a multiplier (1.1); players read it as a percentage. */
const strengthPct = (n: number) => `${Math.round(n * 100)}%`;

export function AwayVials() {
  const s = useGame();
  const vials = s.alchemy.awayVials;
  const ranks = s.alchemy.awayRankUps;
  if (!vials.length && !ranks.length) return null;
  return <section className="away-alert" aria-label="Brewed infusions">
    <div className="row">
      <b>While you were away, your cauldron brewed {vials.length} vial{vials.length === 1 ? '' : 's'}</b>
      <span className="spacer" />
      <button className="btn sm" onClick={() => game.act((st) => { st.alchemy.awayVials = []; st.alchemy.awayRankUps = []; })}>Got it</button>
    </div>
    {ranks.map((r, idx) => <p key={idx} className="small good">{infusionDef(r.infusion)?.name ?? r.infusion} reached Rank {r.rank}: new vials of it come out stronger.</p>)}
    {vials.length > 0 && <p className="small muted" style={{ marginTop: 4 }}>
      {vials.slice(0, 8).map((v) => `${infusionDef(v.infusion)?.name ?? v.infusion} (${strengthPct(v.strength)})`).join(' · ')}
      {vials.length > 8 ? ` and ${vials.length - 8} more` : ''}. Pour them into your flasks on the Alchemy page.
    </p>}
  </section>;
}
