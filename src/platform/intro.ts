export const INTRO_SEEN_KEY = 'tfe-intro-seen';
export const INTRO_VIDEO_SRC = '/thefinalexile/the-final-exile-intro.mp4';

/**
 * Decides whether the first-visit intro bumper should play into the title screen.
 * `?intro=1` replays it on demand; dev playtest query flags bypass it.
 */
export function shouldPlayIntro(storage: Pick<Storage, 'getItem'> | null, search = ''): boolean {
  const params = new URLSearchParams(search);
  if (params.get('intro') === '1') return true;
  if ([...params.keys()].some((k) => /playtest/i.test(k) || k === 'phase06')) return false;
  if (!storage) return false;
  try {
    return storage.getItem(INTRO_SEEN_KEY) !== '1';
  } catch {
    return false;
  }
}

export function markIntroSeen(storage: Pick<Storage, 'setItem'> | null): void {
  if (!storage) return;
  try {
    storage.setItem(INTRO_SEEN_KEY, '1');
  } catch {
    // private browsing may block storage; the intro just finishes normally
  }
}

export function safeStorage(): Storage | null {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : null;
  } catch {
    return null;
  }
}
