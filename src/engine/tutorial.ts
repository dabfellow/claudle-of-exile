import { FIRST_BOSS_REWARDS, GUIDED_TOUR, PAGE_TUTORIALS, type TutorialMode } from '../data/tutorial';
import { addBank } from './bank';
import { hideoutCost } from './challenge';
import type { Ctx } from './context';
import type { GameEvent, GameState } from './types';

export function setTutorialMode(s: GameState, mode: TutorialMode): void {
  s.tutorial.mode = mode;
}

/** A page's tutorial is finished or skipped. */
export function tutorialSeen(s: GameState, page: string): void {
  if (!s.tutorial.seen.includes(page)) s.tutorial.seen.push(page);
}

/** Show every page's tutorial again. */
export function replayTutorials(s: GameState): void {
  s.tutorial.seen = [];
}

/** Whether this page has a tutorial still to show. */
export function tutorialPending(s: GameState, page: string): boolean {
  const { mode, seen } = s.tutorial;
  return (mode === 'guided' || mode === 'popups') && !!PAGE_TUTORIALS[page] && !seen.includes(page);
}

/** The next page on the guided tour, passing over any that aren't open to this character. */
export function nextOnTour(s: GameState, closed: (page: string) => boolean): string | null {
  return GUIDED_TOUR.find((page) => !s.tutorial.seen.includes(page) && !closed(page)) ?? null;
}

/** The first boss kill pays a new character their starting orbs and gold, whichever tutorials they chose. */
export function tutorialEvent(s: GameState, ctx: Ctx, e: GameEvent): void {
  if (s.tutorial.done || e.t !== 'kill' || !e.boss) return;
  s.tutorial.done = true;
  const total: Record<string, number> = {};
  for (const step of FIRST_BOSS_REWARDS.slice(s.tutorial.step)) {
    for (const [id, n] of Object.entries(step)) total[id] = (total[id] ?? 0) + n;
  }
  const rewards = hideoutCost(s, total);
  for (const [id, n] of Object.entries(rewards)) addBank(s, id, n);
  ctx.emit({ t: 'firstBoss', rewards });
}

/** Wrap a ctx so every emitted event also reaches the tutorial. */
export function withTutorial(ctx: Ctx, getState: () => GameState): Ctx {
  const wrapped: Ctx = {
    get rng() {
      return ctx.rng;
    },
    get now() {
      return ctx.now;
    },
    get offline() {
      return ctx.offline;
    },
    get event() {
      return ctx.event;
    },
    get eventRows() {
      return ctx.eventRows;
    },
    emit(e) {
      ctx.emit(e);
      tutorialEvent(getState(), wrapped, e);
    },
  };
  return wrapped;
}
