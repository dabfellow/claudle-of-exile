import { GLOBAL_SKILL_BUFFS } from '../../data/globalBuffs';
import { accountSkillLevel } from '../../engine/globalBuffs';
import type { GameState, SkillId } from '../../engine/types';
import './late-finds.css';

/** What training this skill gives every character on the account, as a row of medals. */
export function GlobalBuffLadder({ s, skill }: { s: GameState; skill: SkillId }) {
  const tiers = GLOBAL_SKILL_BUFFS[skill];
  if (!tiers?.length) return null;
  const level = accountSkillLevel(s, skill);
  return (
    <section className="reward-ladder">
      <h3>Level rewards <small>for all your characters</small></h3>
      <ol>{tiers.map((t) => <li key={t.level} className={level >= t.level ? 'got' : ''} title={level >= t.level ? 'Active' : `Opens at level ${t.level}`}><b className="num">{t.level}</b>{t.label}</li>)}</ol>
    </section>
  );
}
