import { bossCalled, bossIsNext } from '../../engine/combat';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { COMBAT_HINTS, PAGE_TUTORIALS, TUTORIAL_MODES, type TutorialStep } from '../../data/tutorial';
import { nextOnTour, setTutorialMode, tutorialPending, tutorialSeen } from '../../engine/tutorial';
import { game, useGame } from '../../game';
import type { Page } from '../Layout';
import { noTutorialHere } from '../pageLock';
import './tutorial-coach.css';

const GAP = 16;
const EDGE = 10;
/** room left for the XP bar */
const BOTTOM = 54;
/** on phones, room for the XP bar and the row of buttons under it */
const PHONE_BOTTOM = 92;

/** The first thing the step points at that's drawn on the page. */
function findTarget(at: string[]): Element | null {
  for (const selector of at) {
    for (const el of document.querySelectorAll(selector)) if (el.getClientRects().length > 0) return el;
  }
  // on a phone a recipe's details are folded into its bar
  for (const selector of at) {
    const bar = document.querySelector(selector)?.closest('.bench-card')?.querySelector(':scope > header');
    if (bar?.getClientRects().length) return bar;
  }
  // on a phone the page list is behind the Menu button
  return at.some((selector) => selector.includes('nav-')) ? document.querySelector('.phone-bar [data-tut="nav-menu"]') : null;
}

/** Where a target can be seen: itself, cut off by whatever scrolls around it. Null once it's scrolled away. */
function visibleRect(el: Element): DOMRect | null {
  const r = el.getBoundingClientRect();
  let [left, top, right, bottom] = [r.left, r.top, r.right, r.bottom];
  for (let p = el.parentElement; p; p = p.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(p);
    if (overflowX === 'visible' && overflowY === 'visible') continue;
    const box = p.getBoundingClientRect();
    left = Math.max(left, box.left);
    top = Math.max(top, box.top);
    right = Math.min(right, box.right);
    bottom = Math.min(bottom, box.bottom);
  }
  left = Math.max(left, 0);
  top = Math.max(top, 0);
  right = Math.min(right, window.innerWidth);
  // on a phone the XP bar lies over the end of the page
  if (!el.closest('.phone-bar')) bottom = Math.min(bottom, document.querySelector('.xpbar')?.getBoundingClientRect().top ?? window.innerHeight);
  bottom = Math.min(bottom, window.innerHeight);
  return right - left > 1 && bottom - top > 1 ? new DOMRect(left, top, right - left, bottom - top) : null;
}

/** Keeps the ring around the step's target and the card beside it, without covering it where there's room not to. */
function usePointer(step: TutorialStep, key: string) {
  const card = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let frame = 0;
    let scrolledTo: Element | null = null;
    let shutFor: Element | null = null;
    const started = performance.now();
    const place = () => {
      frame = requestAnimationFrame(place);
      const c = card.current;
      const r = ring.current;
      if (!c || !r) return;
      const target = findTarget(step.at);
      // a slide-up panel left open would cover the next thing to look at
      if (target && !target.closest('.bench-card, .clipboard') && target !== shutFor) {
        shutFor = target;
        document.querySelector<HTMLElement>('.bench-shade, .clipboard-shade.open')?.click();
      }
      // an open window goes first: the tutorial waits under it, unless it's pointing at something inside
      const modal = document.querySelector('.modal-backdrop');
      if (modal && !(target && modal.contains(target))) {
        r.style.display = 'none';
        c.style.visibility = 'hidden';
        return;
      }
      // a page scrolls to its top as it opens: bring the target into view after that
      if (target && target !== scrolledTo && performance.now() - started > 120) {
        scrolledTo = target;
        const box = target.getBoundingClientRect();
        const seen = visibleRect(target);
        if (!seen || seen.height < Math.min(box.height, 120)) {
          target.scrollIntoView({ block: box.height > window.innerHeight * 0.6 ? 'start' : 'center', inline: 'center', behavior: 'instant' });
        }
      }
      const at = target && visibleRect(target);
      r.style.display = at ? '' : 'none';
      if (at) {
        // a passive node zoomed out is a few pixels across: the ring stays big enough to see
        const rw = Math.max(at.width + 8, 28);
        const rh = Math.max(at.height + 8, 28);
        r.style.left = `${at.left + (at.width - rw) / 2}px`;
        r.style.top = `${at.top + (at.height - rh) / 2}px`;
        r.style.width = `${rw}px`;
        r.style.height = `${rh}px`;
      }
      const w = c.offsetWidth;
      const h = c.offsetHeight;
      const maxX = window.innerWidth - w - EDGE;
      const maxY = window.innerHeight - h - (window.innerWidth <= 860 ? PHONE_BOTTOM : BOTTOM);
      let x = maxX;
      let y = maxY;
      if (at) {
        const fitsX = (n: number) => n >= EDGE && n <= maxX;
        const middle = Math.min(Math.max(at.left + at.width / 2 - w / 2, EDGE), maxX);
        if (at.bottom + GAP <= maxY) [x, y] = [middle, at.bottom + GAP];
        else if (at.top - h - GAP >= EDGE) [x, y] = [middle, at.top - h - GAP];
        else if (fitsX(at.right + GAP)) [x, y] = [at.right + GAP, Math.min(Math.max(at.top, EDGE), maxY)];
        else if (fitsX(at.left - w - GAP)) [x, y] = [at.left - w - GAP, Math.min(Math.max(at.top, EDGE), maxY)];
      }
      c.style.transform = `translate(${Math.round(Math.max(EDGE, x))}px, ${Math.round(Math.max(EDGE, y))}px)`;
      c.style.visibility = 'visible';
    };
    frame = requestAnimationFrame(place);
    return () => cancelAnimationFrame(frame);
  }, [key]);
  return { card, ring };
}

interface CoachProps {
  id: string;
  title: string;
  step: TutorialStep;
  count?: string;
  next?: { label: string; run: () => void };
  skip?: () => void;
}

function Coach({ id, title, step, count, next, skip }: CoachProps) {
  const { card, ring } = usePointer(step, id);
  const advance = useRef(next?.run);
  advance.current = next?.run;
  useEffect(() => {
    if (!step.click) return;
    const onClick = (e: MouseEvent) => {
      const hit = e.target instanceof Element && step.at.some((selector) => (e.target as Element).closest(selector));
      const run = advance.current;
      // after the game has handled the press itself
      if (hit && run) setTimeout(run, 0);
    };
    window.addEventListener('click', onClick, true);
    return () => window.removeEventListener('click', onClick, true);
  }, [id]);
  // on the body, not in the page, so a tooltip a tap left open can't cover it
  return createPortal(
    <>
      <div className="coach-ring" ref={ring} style={{ display: 'none' }} aria-hidden />
      <div className="coach" ref={card} role="dialog" aria-label={`${title} tutorial`} style={{ visibility: 'hidden' }}>
        <div className="coach-head">
          <b>{title}</b>
          {count && <span className="dim num">{count}</span>}
        </div>
        <p aria-live="polite">{step.text}</p>
        <div className="coach-foot">
          {skip && (
            <button type="button" className="btn sm ghost" onClick={skip}>
              Skip
            </button>
          )}
          {next && (
            <button
              type="button"
              className="btn sm primary"
              onClick={() => {
                const target = step.press ? findTarget(step.at) : null;
                // a press of the target moves on by itself
                if (target) target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
                else next.run();
              }}
            >
              {next.label}
            </button>
          )}
        </div>
      </div>
    </>,
    document.body,
  );
}

/** A page's tutorial: a few short steps, each with a way past the lot. */
function PageCoach({ page }: { page: Page }) {
  const tut = PAGE_TUTORIALS[page];
  const [index, setIndex] = useState(0);
  const finish = () => game.act((s) => tutorialSeen(s, page));
  const last = index === tut.steps.length - 1;
  return (
    <Coach
      id={`${page}:${index}`}
      title={tut.title}
      step={tut.steps[index]}
      count={`${index + 1}/${tut.steps.length}`}
      skip={finish}
      next={{ label: last ? 'Done' : 'Next', run: () => (last ? finish() : setIndex(index + 1)) }}
    />
  );
}

/** Shows the open page's tutorial, and on the guided tour, where to go after it. */
export function TutorialCoach({ page, go }: { page: Page; go: (p: Page) => void }) {
  const s = useGame();
  if (game.offline || game.catchUpProgress() !== null) return null;
  const tut = PAGE_TUTORIALS[page];
  const waiting = !!tut?.when && !tut.when(s);
  if (tutorialPending(s, page) && !noTutorialHere(s, page) && !waiting) return <PageCoach key={page} page={page} />;
  if (page === 'combat' && s.combat && (s.tutorial.mode === 'guided' || s.tutorial.mode === 'popups')) {
    const c = s.combat;
    const hints = [
      { id: 'first-boss-ready' as const, show: !s.maps.run && !c.bossFarm && bossIsNext(s,c.zoneId) && !bossCalled(s,c.zoneId) && !c.monsters.some(m => m.isBoss) },
      { id: 'first-drop' as const, show: s.ground.length > 0 },
      { id: 'first-support' as const, show: s.storage.supportGems.length > 0 },
    ];
    const hint = hints.find(h => h.show && !s.tutorial.seen.includes(h.id));
    if (hint) return <Coach id={hint.id} title="Combat" step={COMBAT_HINTS[hint.id]}
      next={{label:'Got it', run:() => game.act(st => tutorialSeen(st,hint.id))}} />;
  }
  if (s.tutorial.mode !== 'guided') return null;

  const next = nextOnTour(s, (p) => noTutorialHere(s, p)) as Page | null;
  if (!next) {
    return (
      <Coach
        id="tour-end"
        title="That's the basics"
        step={{ text: 'Other pages explain themselves the first time you open them.', at: [] }}
        next={{ label: 'Done', run: () => game.act((st) => setTutorialMode(st, 'popups')) }}
      />
    );
  }
  const skip = () => game.act((st) => tutorialSeen(st, next));
  const { title, waiting: hold } = PAGE_TUTORIALS[next];
  if (next === page) return hold ? <Coach id={`${next}:wait`} title={title} step={hold} skip={skip} /> : null;
  return (
    <Coach
      id={`${next}:go`}
      title={`Next: ${title}`}
      step={{ text: `Open ${title} when you're ready.`, at: [`[data-tut="nav-${next}"]`] }}
      skip={skip}
      next={{ label: 'Go', run: () => go(next) }}
    />
  );
}

/** Asked once per character: how much of this do you want? */
export function TutorialChoice() {
  const s = useGame();
  if (s.tutorial.mode !== null || game.offline || game.catchUpProgress() !== null) return null;
  return (
    <div className="modal-backdrop">
      <div className="card modal tut-choice" role="dialog" aria-label="Tutorials">
        <h2>Want a tutorial, {s.character.name}?</h2>
        {TUTORIAL_MODES.map((m) => (
          <button key={m.id} type="button" className="tut-choice-option" onClick={() => game.act((st) => setTutorialMode(st, m.id))}>
            <b>{m.label}</b>
            <span>{m.desc}</span>
          </button>
        ))}
        <p className="dim small">You can change this in Settings.</p>
      </div>
    </div>
  );
}
