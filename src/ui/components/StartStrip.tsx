import { Fragment } from 'react';
import { baseDef } from '../../data/bases';
import { isMaterial, materialDef } from '../../data/materials';
import { actionDef, SKILLS, type SkillAction } from '../../data/skills';
import { forgeAction } from '../../engine/forging';
import { quickStart, startQuick } from '../../engine/quickStart';
import { actionIntervalMs, stopAction } from '../../engine/skills';
import { deriveStats } from '../../engine/stats';
import type { GameState, SkillId } from '../../engine/types';
import { giantName } from '../../engine/woodcutting';
import { game, useGame } from '../../game';
import { FLASK_ART } from '../itemArt';
import type { Page } from '../Layout';
import { Art, fmt, GameIcon, MatIcon, ProgressBar } from './common';
import { Icon } from './Icon';
import { resolveMaterialSource } from './projectHelpers';
import './start-strip.css';

/** What each skill's one-click start is called. */
const VERB: Partial<Record<SkillId, string>> = {
  mining: 'Mine', woodcutting: 'Chop', harvesting: 'Forage', thieving: 'Pickpocket', archaeology: 'Dig', astrology: 'Research', smelting: 'Smelt',
  smithing: 'Forge', woodcrafting: 'Craft', tailoring: 'Sew', sawmilling: 'Saw', alchemy: 'Brew', gemcutting: 'Cut', runecarving: 'Carve', cooking: 'Cook',
  cartography: 'Draft', agility: 'Run',
};

function verbFor(a: SkillAction): string {
  if (a.skill === 'tailoring' && !a.baseId) return a.id.startsWith('weave_') ? 'Weave' : 'Tan';
  return VERB[a.skill] ?? 'Start';
}

function nameOf(s: GameState, a: SkillAction): string {
  if (a.skill === 'mining') return `Layer ${s.delve.deepest}`;
  if (a.id.startsWith('giant_') && s.giant.current) return giantName(s.giant.current);
  return a.baseId ? baseDef(a.baseId).name : a.name;
}

function ActionArt({ a }: { a: SkillAction }) {
  const out = Object.keys(a.protectedOutputs ?? a.outputs ?? {})[0];
  const flask = a.flaskId ? FLASK_ART[a.flaskId] : undefined;
  if (flask) return <img src={flask} width={30} height={30} alt="" draggable={false} style={{ imageRendering: 'pixelated' }} />;
  if (a.baseId) return <Art src={`items/${a.baseId}`} alt="" size={30} fallback={<Icon name={baseDef(a.baseId).slot} size={24} />} />;
  if (out) return <MatIcon id={out} size={26} />;
  return <GameIcon name={a.skill} size={24} color={SKILLS[a.skill].color} />;
}

/**
 * The first thing on every skill page: one button that sets the skill running, and what it is doing once it is.
 * With nothing startable it says what is missing and links to where to get it.
 */
export function StartStrip({ skill, go }: { skill: SkillId; go?: (page: Page) => void }) {
  const s = useGame();
  if (SKILLS[skill].soon) return null;
  const active = s.action?.kind === 'skill' ? s.action : null;
  const base = active ? forgeAction(s, active.actionId) ?? actionDef(active.actionId) : null;
  const d = deriveStats(s);

  if (active && base?.skill === skill) {
    const interval = actionIntervalMs(s, base, d);
    const pushing = base.id === 'delve_push';
    return (
      <section className="start-strip running" aria-label={`${SKILLS[skill].name} in progress`}>
        <span className="start-strip-art"><ActionArt a={base} /></span>
        <div className="start-strip-body">
          <b>{pushing ? `Pushing to layer ${s.delve.deepest + 1}` : skill === 'mining' ? `Layer ${active.delveLayer ?? s.delve.deepest}` : nameOf(s, base)}</b>
          <ProgressBar value={Math.min(1, active.progress / interval)} color={SKILLS[skill].color} />
        </div>
        <button type="button" className="btn" onClick={() => game.act(stopAction)}>Stop</button>
      </section>
    );
  }

  const offer = quickStart(s, skill);
  if (!offer) return null;
  const a = offer.action;
  const verb = verbFor(a);
  return (
    <section className={`start-strip ${offer.blocker ? 'blocked' : ''}`} aria-label={`Start ${SKILLS[skill].name}`}>
      <span className="start-strip-art"><ActionArt a={a} /></span>
      <div className="start-strip-body">
        <b>{nameOf(s, a)}</b>
        {offer.missing.length > 0 ? (
          <span className="small start-strip-missing">
            {offer.missing.map((m, i) => {
              const map = m.id.startsWith('map_t') && !isMaterial(m.id);
              const source = map ? undefined : resolveMaterialSource(m.id);
              return (
                <Fragment key={m.id}>
                  {i > 0 && ' · '}
                  <span className="bad">Needs {fmt(m.need)} {map ? `plain Tier ${m.id.slice(5)} maps` : materialDef(m.id).name}, you have {fmt(m.have)}</span>
                  {source && go && source.skill !== skill && source.skill !== 'combat' && (
                    <> <button type="button" className="start-strip-link" onClick={() => go(source.skill)}>Get it from {SKILLS[source.skill].name}</button></>
                  )}
                </Fragment>
              );
            })}
          </span>
        ) : offer.blocker ? <span className="small bad">{offer.blocker}</span>
          : <span className="small muted num">{(actionIntervalMs(s, a, d) / 1000).toFixed(1)}s each{offer.forge?.patternId ? ' · repeats your saved recipe' : ''}</span>}
      </div>
      <button type="button" className="btn primary start-strip-go" data-tut={`start-${skill}`} disabled={!!offer.blocker}
        onClick={() => game.act((st, ctx) => startQuick(st, ctx, skill))}>{verb}</button>
    </section>
  );
}
