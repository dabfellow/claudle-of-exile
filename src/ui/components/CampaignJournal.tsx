import { campaignQuestAction, campaignQuestView } from '../../engine/campaignQuests';
import type { CampaignQuestStep } from '../../data/campaignQuests';
import { bossTable } from '../../data/drops';
import { materialDef } from '../../data/materials';
import { zoneDef } from '../../data/zones';
import { game, useGame } from '../../game';
import { actRevealed } from '../campaignExploration';
import { Badge, GameIcon, MatIcon, ProgressBar } from './common';
import { zoneArt } from './mapLook';
import './campaign-journal.css';

/** Main story lives beside the map; it never replaces the onboarding tutorial. */
export function CampaignJournal({ chapter, onSelectZone, showRewards = false }: { chapter?: number; onSelectZone: (zoneId: string) => void; showRewards?: boolean }) {
  const s = useGame();
  const view = campaignQuestView(s, chapter);
  const current = view.steps.find((entry) => entry.current);
  const completed = view.steps.filter((entry) => entry.complete);
  const zone = current ? zoneDef(current.step.zoneId) : null;

  const journal = (
    <section className="card campaign-journal" aria-label="Campaign journal">
      <div className="campaign-journal-heading">
        <div>
          <span className="dim small">Main story · Act {view.chapter.act}</span>
          <h3>{view.chapter.title}</h3>
        </div>
        <Badge tone={view.complete ? 'success' : 'neutral'}>{view.complete ? 'Complete' : `${completed.length}/${view.steps.length}`}</Badge>
      </div>
      <ProgressBar value={completed.length / view.steps.length} />
      {view.complete ? (
        <p className="muted">{view.chapter.conclusion}</p>
      ) : view.locked ? (
        <p className="muted">Continue the earlier chapters to uncover this part of the story.</p>
      ) : current && zone ? (
        <div className="campaign-journal-current" key={current.step.id}>
          <h4>{current.step.title}</h4>
          <p className="campaign-journal-dialogue">{current.step.speaker && <strong>{current.step.speaker}: </strong>}{current.step.text}</p>
          <p className="campaign-journal-objective">{current.step.objective}</p>
          <div className="campaign-journal-actions">
            {current.step.kind === 'interaction' ? (
              <button className="btn primary" disabled={!current.available} title={current.available ? undefined : 'Reach this zone before continuing.'} onClick={() => game.act((st) => campaignQuestAction(st, current.step.id))}>
                {current.step.action}
              </button>
            ) : <span className="dim small">Clear {zone.name} to continue.</span>}
            <button className="btn sm" disabled={!actRevealed(s, zone.act)} onClick={() => onSelectZone(zone.id)}>Show {zone.name}</button>
          </div>
          {!current.available && <p className="dim small">Reach {zone.name} first.</p>}
        </div>
      ) : null}
      {completed.length > 0 && (
        <details className="campaign-journal-record">
          <summary>Story so far · {completed.length} completed</summary>
          <ol>{completed.map(({ step }) => <li key={step.id}><strong>{step.title}</strong><p>{step.text}</p></li>)}</ol>
        </details>
      )}
    </section>
  );
  if (!showRewards) return journal;

  const picture = zoneArt((zone ?? zoneDef(view.steps[view.steps.length - 1].step.zoneId)).id);
  return (
    <section className="story-book" aria-label="Campaign journal">
      <article className="story-page">
        {picture && <span className="story-plate" style={{ backgroundImage: `url(${picture})` }} aria-hidden="true" />}
        <WaxSeal status={view.complete ? 'completed' : view.locked ? 'sealed' : 'active'} />
        <h2>{current && zone && !view.locked ? current.step.title : view.chapter.title}</h2>
        {view.complete ? <p className="story-words">{view.chapter.conclusion}</p> : view.locked ? <p className="story-words">These pages stay shut until the earlier chapters are done.</p> : current && zone && (
          <>
            <p className="story-words">{current.step.speaker && <strong>{current.step.speaker}: </strong>}{current.step.text}</p>
            <div className="story-task"><GameIcon name={current.step.kind === 'interaction' ? 'campaign' : 'combat'} size={26} /><b>{current.step.objective}</b></div>
            <StoryRewards step={current.step} />
            <div className="story-actions">
              {current.step.kind === 'interaction' && <button className="btn primary" disabled={!current.available} title={current.available ? undefined : `Reach ${zone.name} first`} onClick={() => game.act((st) => campaignQuestAction(st, current.step.id))}>{current.available ? current.step.action : `Reach ${zone.name} first`}</button>}
              <button className="btn" disabled={!actRevealed(s, zone.act)} onClick={() => onSelectZone(zone.id)}><GameIcon name="map" size={16} /> {zone.name}</button>
            </div>
          </>
        )}
      </article>
      <article className="story-page">
        <h2>Act {view.chapter.act}: {view.chapter.title}</h2>
        <ol className="story-steps">
          {view.steps.map(({ step, complete, current: isCurrent }) => (
            <li key={step.id} className={complete ? 'complete' : isCurrent ? 'current' : ''}>
              {complete ? (
                <details><summary><b>{step.title}</b></summary><p>{step.text}</p></details>
              ) : isCurrent ? <b>{step.title}</b> : <b>Not yet written</b>}
              <span className="sr-only">{complete ? 'Completed' : isCurrent ? 'Active' : 'Not yet revealed'}</span>
            </li>
          ))}
        </ol>
      </article>
    </section>
  );
}

const SEAL_LABEL = { active: 'Active', completed: 'Completed', sealed: 'Sealed' } as const;

/** A coloured wax seal stamped on the chronicle: red while active, green once done, grey while locked. */
function WaxSeal({ status }: { status: keyof typeof SEAL_LABEL }) {
  return (
    <span className={`chronicle-seal ${status}`} role="status">
      <span className="chronicle-seal-wax" aria-hidden="true" />
      <span className="chronicle-seal-label">{SEAL_LABEL[status]}</span>
    </span>
  );
}

/** What this step pays, as pictures: the boss's certain drops. Story steps pay nothing but the story. */
function StoryRewards({ step }: { step: CampaignQuestStep }) {
  if (step.kind !== 'clear') return null;
  return (
    <ul className="story-rewards" aria-label="Reward">
      {[{ id: 'boss_trophy', qty: 1 }, ...bossTable(zoneDef(step.zoneId).tier).guaranteed].map(({ id, qty }) => <li key={id} title={materialDef(id).name}><MatIcon id={id} size={34} /><b className="num">{qty}</b></li>)}
    </ul>
  );
}
