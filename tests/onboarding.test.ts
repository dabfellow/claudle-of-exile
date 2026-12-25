import { describe, expect, it } from 'vitest';
import { CLASSES } from '../src/data/classes';
import { COMBAT_HINTS, FIRST_BOSS_REWARDS, GUIDED_TOUR, PAGE_TUTORIALS, type TutorialStep } from '../src/data/tutorial';
import { SKILLS } from '../src/data/skills';
import { quickStart } from '../src/engine/quickStart';
import { makeCtx } from '../src/engine/context';
import { allocate, allocateReason } from '../src/engine/passives';
import { seeded } from '../src/engine/rng';
import { deserialize, SAVE_KEY, serialize } from '../src/engine/save';
import { newGame } from '../src/engine/state';
import { deriveStats } from '../src/engine/stats';
import { nextOnTour, replayTutorials, setTutorialMode, tutorialPending, tutorialSeen, withTutorial } from '../src/engine/tutorial';
import type { GameEvent, GameState, SkillId } from '../src/engine/types';
import { LocalAccounts } from '../src/platform/accounts';
import { LocalSaveStore } from '../src/platform/saves';

class MemoryStorage implements Storage {
  private m = new Map<string, string>();
  get length() {
    return this.m.size;
  }
  clear() {
    this.m.clear();
  }
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  key(i: number) {
    return [...this.m.keys()][i] ?? null;
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
}

describe('classes', () => {
  it('each class gets its kit, bonus and own tree start', () => {
    for (const c of CLASSES) {
      const s = newGame(1, { name: 'T', classId: c.id });
      expect(Object.values(s.equipment).map((i) => i!.baseId).sort()).toEqual(Object.values(c.kit).sort());
      const raw = deriveStats(s).raw;
      for (const [k, v] of Object.entries(c.bonus)) expect(raw[k as keyof typeof raw]).toBeGreaterThanOrEqual(v!);
      s.skills.combat = 1e5; // well past the levels needed for the first nodes
      const own = `${c.region}_hub`;
      const other = CLASSES.find((o) => o.region !== c.region)!;
      expect(allocateReason(s, `${other.region}_hub`)).toMatch(/connect/);
      expect(allocate(s, makeCtx(seeded(1)), own)).toBeNull();
    }
  });
});

describe('tutorial', () => {
  const run = (s: GameState, events: GameEvent[]) => {
    const base = makeCtx(seeded(1));
    const ctx = withTutorial(base, () => s);
    events.forEach((e) => ctx.emit(e));
    return base.events;
  };

  it('asks first, then shows each page once, or nothing at all', () => {
    const s = newGame(1);
    expect(s.tutorial.mode).toBeNull();
    expect(tutorialPending(s, 'mining')).toBe(false);
    setTutorialMode(s, 'popups');
    expect(tutorialPending(s, 'mining')).toBe(true);
    expect(tutorialPending(s, 'settings')).toBe(false);
    tutorialSeen(s, 'mining');
    expect(tutorialPending(s, 'mining')).toBe(false);
    expect(tutorialPending(s, 'smelting')).toBe(true);
    setTutorialMode(s, 'off');
    expect(tutorialPending(s, 'smelting')).toBe(false);
    setTutorialMode(s, 'popups');
    replayTutorials(s);
    expect(tutorialPending(s, 'mining')).toBe(true);
  });

  it('the tour goes in order and passes over closed pages', () => {
    const s = newGame(1);
    setTutorialMode(s, 'guided');
    expect(nextOnTour(s, () => false)).toBe('hideout');
    tutorialSeen(s, 'hideout');
    expect(nextOnTour(s, () => false)).toBe('campaign');
    expect(nextOnTour(s, (p) => p === 'campaign')).toBe('combat');
    GUIDED_TOUR.forEach((p) => tutorialSeen(s, p));
    expect(nextOnTour(s, () => false)).toBeNull();
  });

  it('every page reads in about 15 seconds', () => {
    for (const page of GUIDED_TOUR) expect(PAGE_TUTORIALS[page], page).toBeDefined();
    for (const [page, tut] of Object.entries(PAGE_TUTORIALS)) {
      const words = tut.steps.flatMap((x) => x.text.split(/\s+/)).length;
      expect(tut.steps.length, page).toBeLessThanOrEqual(4);
      expect(words, page).toBeLessThanOrEqual(45);
    }
  });

  it('points only at things the interface has', () => {
    const files = import.meta.glob<string>('../src/ui/**/*.{ts,tsx}', { eager: true, query: '?raw', import: 'default' });
    const source = Object.entries(files).filter(([path]) => !path.includes('TutorialCoach')).map(([, text]) => text).join(' ');
    // every data-tut (or tut prop) the pages set, with ${…} standing for anything
    const tutNames = [...source.matchAll(/\btut=(?:"([^"]+)"|\{`([^`]+)`\}|\{[^}]*?'([^']+)')/g)]
      .map(([, a, b, c]) => new RegExp(`^${(a ?? b ?? c).split(/\$\{[^}]*\}/).join('.+')}$`));
    const tabs = new Set(Object.keys(PAGE_TUTORIALS).map((p) => `nav-${p}`));
    const steps: [string, TutorialStep[]][] = Object.entries(PAGE_TUTORIALS).map(([page, tut]) => [page, [...tut.steps, ...(tut.waiting ? [tut.waiting] : [])]]);
    for (const [page, list] of [...steps, ['combat hints', Object.values(COMBAT_HINTS)] as [string, TutorialStep[]]]) {
      for (const selector of list.flatMap((x) => x.at)) {
        for (const [, cls] of selector.matchAll(/\.([a-z][\w-]*)/g)) expect(source, `${page}: .${cls}`).toMatch(new RegExp(`\\b${cls}\\b`));
        for (const [, id] of selector.matchAll(/data-tut="([^"]+)"/g)) {
          if (id.startsWith('nav-')) expect(tabs.has(id), id).toBe(true);
          else expect(tutNames.some((re) => re.test(id)) || source.includes(`'${id}'`), `${page}: ${id}`).toBe(true);
        }
        for (const [, prefix] of selector.matchAll(/data-tut\^="([^"]+)"/g)) expect(source, `${page}: ${prefix}`).toContain(prefix);
      }
    }
  });

  it('a skill page starts its tutorial at the start bar whenever it has one', () => {
    const s = newGame(1);
    for (const [page, tut] of Object.entries(PAGE_TUTORIALS)) {
      if (!(page in SKILLS) || page === 'combat' || SKILLS[page as SkillId].soon) continue;
      expect(quickStart(s, page as SkillId), page).not.toBeNull();
      expect(tut.steps[0].at[0], page).toBe(`[data-tut="start-${page}"]`);
      expect(tut.steps[0].click, page).toBe(true);
    }
  });

  it('the first boss pays the starting orbs once, and only what the old quest had not', () => {
    const s = newGame(1);
    const gold = s.storage.bank.gold;
    const evs = run(s, [
      { t: 'kill', name: 'a', boss: false },
      { t: 'kill', name: 'Bloated Gorger', boss: true },
      { t: 'kill', name: 'Bloated Gorger', boss: true },
    ]);
    expect(s.storage.bank.gold).toBe(gold + 250);
    const start = newGame(1).storage.bank;
    for (const [id, n] of Object.entries({ transmute: 2, augment: 2, regret: 1, regal: 1 })) expect(s.storage.bank[id] - (start[id] ?? 0), id).toBe(n);
    expect(evs.filter((e) => e.t === 'firstBoss')).toHaveLength(1);

    const partway = newGame(1);
    partway.tutorial.step = FIRST_BOSS_REWARDS.length - 1;
    const before = partway.storage.bank.gold;
    run(partway, [{ t: 'kill', name: 'Bloated Gorger', boss: true }]);
    expect(partway.storage.bank.gold).toBe(before + 150);
    expect(partway.storage.bank.augment).toBe(newGame(1).storage.bank.augment);
  });

  it('old saves: finished or skipped starts off, partway through is asked', () => {
    const old = JSON.parse(serialize(newGame(1)));
    old.version = 70;
    old.tutorial = { step: 4, progress: 2, done: true, skipped: true };
    expect(deserialize(JSON.stringify(old)).tutorial).toEqual({ step: 4, done: true, mode: 'off', seen: [] });
    old.tutorial = { step: 4, progress: 2, done: false, skipped: false };
    expect(deserialize(JSON.stringify(old)).tutorial).toEqual({ step: 4, done: false, mode: null, seen: [] });
  });
});

describe('saves & accounts', () => {
  it('guest accounts persist their id', async () => {
    const storage = new MemoryStorage();
    const a = new LocalAccounts(storage);
    expect(a.current()).toBeNull();
    const acc = await a.signIn('guest');
    expect((await new LocalAccounts(storage).signIn('guest')).id).toBe(acc.id);
    await expect(a.signIn('google')).rejects.toThrow(/not set up/);
  });

  it('stores characters separately and lists them', async () => {
    const storage = new MemoryStorage();
    const store = new LocalSaveStore(storage, 'acc');
    const a = newGame(1, { name: 'Ann', classId: 'mage' });
    const b = newGame(2, { name: 'Bo', classId: 'ranger' });
    await store.save(a);
    await store.save(b);
    a.clock = 999;
    await store.save(a);
    const list = await store.list();
    expect(list.map((c) => c.name).sort()).toEqual(['Ann', 'Bo']);
    expect((await store.load(a.character.id))?.clock).toBe(999);
    await store.remove(b.character.id);
    expect(await store.list()).toHaveLength(1);
    expect(await store.load(b.character.id)).toBeNull();
  });

  it('imports the legacy single save as a character', async () => {
    const storage = new MemoryStorage();
    const old = newGame(1) as unknown as Record<string, unknown>;
    delete old.character;
    delete old.tutorial;
    old.version = 1;
    old.passives = ['str_1_0'];
    storage.setItem(SAVE_KEY, serialize(old as unknown as GameState));
    const store = new LocalSaveStore(storage, 'acc');
    const list = await store.list();
    expect(list).toHaveLength(1);
    expect(list[0].name).toBe('Exile');
    const s = (await store.load('legacy'))!;
    expect(s.passives).toEqual([]);
    expect(s.tutorial.done).toBe(true);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
  });
});
