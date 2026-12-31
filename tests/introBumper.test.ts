import { describe, expect, it } from 'vitest';
import { INTRO_SEEN_KEY, markIntroSeen, shouldPlayIntro } from '../src/platform/intro';

function makeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
  };
}

describe('first-visit intro bumper', () => {
  it('plays once on a fresh visit and skips after it is marked seen', () => {
    const store = makeStorage();
    expect(shouldPlayIntro(store)).toBe(true);
    markIntroSeen(store);
    expect(store.getItem(INTRO_SEEN_KEY)).toBe('1');
    expect(shouldPlayIntro(store)).toBe(false);
  });

  it('replays with ?intro=1 even after seen', () => {
    const store = makeStorage({ [INTRO_SEEN_KEY]: '1' });
    expect(shouldPlayIntro(store, '?intro=1')).toBe(true);
  });

  it('skips during dev playtest URLs', () => {
    const store = makeStorage();
    expect(shouldPlayIntro(store, '?campaignPlaytest=1')).toBe(false);
    expect(shouldPlayIntro(store, '?phase06')).toBe(false);
  });

  it('handles unavailable or throwing storage safely', () => {
    expect(shouldPlayIntro(null)).toBe(false);
    const broken = { getItem: () => { throw new Error('blocked'); } };
    expect(shouldPlayIntro(broken)).toBe(false);
  });
});
