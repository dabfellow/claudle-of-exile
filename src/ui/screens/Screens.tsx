import { heroArt } from '../places/heroes';
import { Art } from '../components/common';
import { useEffect, useState } from 'react';
import { CLASSES, classDef, startClass, type ClassId } from '../../data/classes';
import { baseDef } from '../../data/bases';
import { activeGemDef } from '../../data/gems';
import { NEWS, type NewsEntry } from '../../data/news';
import { EXILE_START } from '../../data/passiveTree';
import { zoneDef } from '../../data/zones';
import { challengeName } from '../../engine/challenge';
import type { ChallengeFlags } from '../../engine/types';
import { game, useGame } from '../../game';
import { isCloudAccount, type AuthProviderId } from '../../platform/accounts';
import { errorText } from '../../platform/feedback';
import type { CharacterSummary } from '../../platform/saves';
import { Icon } from '../components/Icon';
import { placeArt } from '../places/art';
import { APP_VERSION } from '../../platform/errors';
import { Embers } from '../pages/HideoutPage';
import { preloadHeroMotion } from '../components/HeroPose';

function ago(ms: number): string {
  const m = Math.round((Date.now() - ms) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h}h ago` : `${Math.round(h / 24)}d ago`;
}

export function Crest({ classId, size = 56 }: { classId: ClassId; size?: number }) {
  const c = classDef(classId);
  return (
    <span className="crest" style={{ width: size, height: size, ['--class' as string]: c.color }}>
      <Art src={`portraits/class_${classId}`} alt={c.name} cover fallback={<Icon name={c.icon} size={size * 0.5} color={c.color} stroke={1.8} />} />
    </span>
  );
}

/** The class's colour for the stripe down a character card; the three starting classes use brighter tones there. */
const CARD_STRIPE: Partial<Record<ClassId, string>> = { warrior: '#ef4444', ranger: '#10b981', mage: '#3b82f6' };

/** The class's hero standing in their colours, for the character list and the quick-continue card. */
function ExilePortrait({ classId, size = 64 }: { classId: ClassId; size?: number }) {
  const c = classDef(classId);
  return (
    <span className="exile-portrait" style={{ width: size, height: size, ['--class' as string]: c.color }}>
      <img src={heroArt(classId)} alt={c.name} draggable={false} />
    </span>
  );
}

/** One small badge per challenge mode the character runs under. */
function ChallengeBadges({ challenge }: { challenge?: ChallengeFlags }) {
  if (!challenge || (!challenge.ssf && !challenge.hardcore && !challenge.classic)) return null;
  return (
    <span className="challenge-badges">
      {challenge.ssf && <span className="challenge-badge ssf">SSF</span>}
      {challenge.hardcore && <span className="challenge-badge hardcore">Hardcore</span>}
      {challenge.classic && <span className="challenge-badge classic">Classic</span>}
    </span>
  );
}

/** The whole window is the view: the moonlit castle, with the name and whatever the screen needs set into the sky beside it. */
function Vista({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`screen vista ${className}`}>
      <div className="vista-art" aria-hidden style={{ backgroundImage: `url(${placeArt('title')})` }} />
      <div className="vista-mist" aria-hidden />
      <div className="vista-shade" aria-hidden />
      <Embers />
      {children}
    </div>
  );
}

function Logo({ small }: { small?: boolean }) {
  return (
    <h1 className={`logo ${small ? 'small' : ''}`} aria-label="The Final Exile">
      <span className="logo-top" aria-hidden><i /><span>The Final</span><i /></span>
      <span className="logo-main" aria-hidden>Exile</span>
    </h1>
  );
}

/** Brand on top, the screen's content below. */
function ScreenShell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <Vista className="vista-inner">
      <div className={`screen-inner ${wide ? 'wide' : ''}`}>
        <Logo small />
        {children}
      </div>
    </Vista>
  );
}

const MIN_PASSWORD = 8;

/** Email and password fields plus Google and Discord; the title screen and a running demo share it. */
function AccountForm({ startOn = 'login' }: { startOn?: 'login' | 'create' }) {
  const [mode, setMode] = useState<'login' | 'create' | 'reset'>(startOn);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const online = game.accounts.isAvailable('email');

  const pick = (m: typeof mode) => {
    setMode(m);
    setError(null);
    setNotice(null);
  };
  const oauth = (provider: 'google' | 'discord') => {
    setBusy(provider);
    void game.signIn(provider).finally(() => setBusy(null));
  };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setBusy('email');
    try {
      if (mode === 'login') await game.signInWithEmail(email.trim(), password);
      else if (mode === 'reset') {
        await game.accounts.sendPasswordReset(email.trim());
        setNotice('If that address has an account, a reset link is on its way.');
      } else if (!(await game.signUpWithEmail(name.trim(), email.trim(), password))) {
        setNotice('Check your email: open the link there to finish creating your account.');
      }
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <form className="account-form" onSubmit={submit}>
        {mode === 'create' && (
          <input className="input lg" placeholder="Player name" autoComplete="nickname" required maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
        )}
        <input className="input lg" type="email" placeholder="Email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
        {mode !== 'reset' && (
          <input
            className="input lg"
            type="password"
            placeholder="Password"
            autoComplete={mode === 'create' ? 'new-password' : 'current-password'}
            required
            minLength={mode === 'create' ? MIN_PASSWORD : undefined}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        )}
        {error && <div className="warn small">{error}</div>}
        {notice && <div className="good small">{notice}</div>}
        <button className="btn lg btn-bronze" type="submit" disabled={!online || !!busy}>
          {busy === 'email' ? 'One moment…' : mode === 'login' ? 'Log in' : mode === 'create' ? 'Create account' : 'Send reset link'}
          {!online && <span className="soon">offline</span>}
        </button>
        <div className="account-form-links">
          {mode !== 'login' && (
            <button type="button" className="link-btn" onClick={() => pick('login')}>
              Have an account? Log in
            </button>
          )}
          {mode !== 'create' && (
            <button type="button" className="link-btn" onClick={() => pick('create')}>
              Create an account
            </button>
          )}
          {mode === 'login' && (
            <button type="button" className="link-btn" onClick={() => pick('reset')}>
              Forgot password?
            </button>
          )}
        </div>
      </form>
      <div className="divider">
        <span>or continue with</span>
      </div>
      <button className="btn lg" disabled={!online || !!busy} onClick={() => oauth('google')}>
        <span className="provider g">G</span> {busy === 'google' ? 'Opening Google…' : 'Sign in with Google'}
        {!online && <span className="soon">offline</span>}
      </button>
      <button className="btn lg" disabled={!online || !!busy} onClick={() => oauth('discord')}>
        <span className="provider d">D</span> {busy === 'discord' ? 'Opening Discord…' : 'Sign in with Discord'}
        {!online && <span className="soon">offline</span>}
      </button>
    </>
  );
}

export function TitleScreen() {
  useGame();
  const [form, setForm] = useState<'login' | 'create' | null>(null);
  const [news, setNews] = useState(false);
  return (
    <Vista className="vista-title">
      <main className="vista-main">
        <Logo />
        {form ? (
          <section className="title-form" aria-label={form === 'login' ? 'Log in' : 'Create account'}>
            <button className="title-form-back" onClick={() => setForm(null)}>
              ‹ Back
            </button>
            <AccountForm key={form} startOn={form} />
          </section>
        ) : (
          <nav className="title-menu" aria-label="Start">
            <button className="title-play" onClick={() => game.signIn(game.hasGuest ? 'guest' : 'demo')}>
              <span>{game.hasGuest ? 'Continue' : 'Play'}</span>
              <small>{game.hasGuest ? 'as guest, saved in this browser' : 'the demo, no account needed'}</small>
            </button>
            <button className="title-line" onClick={() => setForm('login')}>Log in</button>
            <button className="title-line" onClick={() => setForm('create')}>Create account</button>
          </nav>
        )}
      </main>
      <NewsRibbon open={() => setNews(true)} />
      <footer className="title-foot">
        <details>
          <summary>{game.hasGuest ? 'Guest progress stays in this browser' : 'The demo isn’t saved'} · Privacy</summary>
        <p>
          {game.hasGuest
            ? 'Guest progress stays in this browser. Make an account and you can move your guest characters to it.'
            : "The demo isn't saved: it ends when you close or refresh the tab. Make an account during it to keep your character."}
        </p>
        <p>An account stores your email and character saves; Google or Discord also share your name and avatar. No ads, no tracking.</p>
        </details>
        <span className="title-version">v{APP_VERSION}</span>
      </footer>
      {news && <NewsDialog close={() => setNews(false)} />}
    </Vista>
  );
}

/** The latest update, hung in the corner; a click opens every update. */
function NewsRibbon({ open }: { open: () => void }) {
  const latest = NEWS[0];
  return (
    <button className="news-ribbon" onClick={open} aria-haspopup="dialog">
      <span className="news-ribbon-seal" aria-hidden><Icon name="book" size={20} /></span>
      <span>
        <small>What's new · {latest.version}</small>
        <b>{latest.title}</b>
      </span>
      <span aria-hidden>›</span>
    </button>
  );
}

function NewsDialog({ close }: { close: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && close();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);
  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="news-dialog" role="dialog" aria-modal="true" aria-label="News" onClick={(e) => e.stopPropagation()}>
        <button className="btn ghost sm news-close" onClick={close} autoFocus>Close</button>
        <NewsCard />
      </div>
    </div>
  );
}

function NewsEntryView({ n }: { n: NewsEntry }) {
  return (
    <article>
      <h3>{n.title}</h3>
      <p className="dim">
        v{n.version} · {n.date}
      </p>
      <ul>
        {n.items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </article>
  );
}

/** News grouped by the first two version numbers (0.6, 0.5…), with the newest group open by default. */
function NewsCard() {
  const groups: { key: string; entries: NewsEntry[] }[] = [];
  for (const n of NEWS) {
    const key = n.version.split('.').slice(0, 2).join('.');
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.entries.push(n);
    else groups.push({ key, entries: [n] });
  }
  return (
    // the column takes the row's height and the panel fills it, so news always matches the panel beside it
    <div className="news-col">
    <section className="card news-card" aria-label="News">
      <h2>News</h2>
      {groups.map((g, index) => (
        <details key={g.key} className={index === 0 ? 'news-group' : 'news-group news-older'} open={index === 0}>
          <summary className="news-group-head">
            Beta {g.key}{' '}
            <span className="dim">
              {index === 0
                ? '· current'
                : `· ${g.entries.length} update${g.entries.length === 1 ? '' : 's'} · ${g.entries[g.entries.length - 1].date} – ${g.entries[0].date}`}
            </span>
          </summary>
          {g.entries.map((n) => <NewsEntryView key={n.version} n={n} />)}
        </details>
      ))}
    </section>
    </div>
  );
}

/** Admins testing with a throwaway copy of a character: says so, with the way out. */
export function SandboxBanner() {
  useGame();
  if (!game.sandbox) return null;
  return <div className="card guest-banner"><b>Admin sandbox — temporary progress</b><button className="btn sm" onClick={() => void game.exit()}>Exit sandbox</button></div>;
}

export function AccountModal() {
  useGame();
  if (!game.showAccountForm) return null;
  return (
    <div className="modal-backdrop" onClick={() => game.setAccountForm(false)}>
      <div className="card modal title-card" onClick={(e) => e.stopPropagation()}>
        <h2 style={{ fontSize: 20 }}>Keep your character</h2>
        <p className="muted" style={{ margin: 0 }}>
          Demo progress is lost when you close or refresh this tab. Make an account and {game.state.character.name} comes with you.
        </p>
        <AccountForm startOn="create" />
        <button className="btn ghost sm" onClick={() => game.setAccountForm(false)}>
          Back to the demo
        </button>
        <p className="dim small" style={{ margin: 0, textAlign: 'center' }}>Anonymous onboarding counters help improve the demo; Do Not Track is respected.</p>
      </div>
    </div>
  );
}

/** Shown after following a password reset link. */
export function NewPasswordModal() {
  useGame();
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  if (!game.showNewPassword) return null;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await game.updatePassword(password);
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="modal-backdrop">
      <form className="card modal title-card" onSubmit={submit}>
        <h2 style={{ fontSize: 20 }}>Choose a new password</h2>
        <input
          className="input lg"
          type="password"
          placeholder="New password"
          autoComplete="new-password"
          required
          minLength={MIN_PASSWORD}
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {error && <div className="warn small">{error}</div>}
        <button className="btn primary lg" type="submit" disabled={busy}>
          Save password
        </button>
        <button className="btn ghost sm" type="button" onClick={() => game.dismissNewPassword()}>
          Not now
        </button>
      </form>
    </div>
  );
}

/** Back to the title; a demo ends here, so it asks first. */
export function leaveAccount() {
  if (game.account?.provider === 'demo' && !confirm('Leave the demo? Your character will be lost.')) return;
  void game.signOut();
}

const SYNC_LABEL = { synced: 'Saved to cloud', saving: 'Saving…', offline: 'Offline — saving locally' } as const;

const PROVIDER_MARK: Partial<Record<AuthProviderId, { cls: string; letter: string }>> = {
  google: { cls: 'g', letter: 'G' },
  discord: { cls: 'd', letter: 'D' },
  email: { cls: 'e', letter: '@' },
};

export function AccountBadge() {
  useGame();
  const a = game.account;
  if (!a) return null;
  const mark = PROVIDER_MARK[a.provider];
  return (
    <span className="account-badge" title={a.email ?? a.displayName}>
      {mark && <span className={`provider ${mark.cls}`}>{mark.letter}</span>}
      <span>{a.displayName}</span>
      {game.sync && <span className={`sync ${game.sync}`}>{SYNC_LABEL[game.sync]}</span>}
    </span>
  );
}

export function ChallengeTag({ challenge }: { challenge?: ChallengeFlags }) {
  const name = challengeName(challenge);
  return name ? <div className={`challenge-tag ${challenge?.hardcore ? 'hardcore' : ''}`}>{name}</div> : null;
}

function CharacterCard({ c }: { c: CharacterSummary }) {
  const [confirming, setConfirming] = useState(false);
  const [typed, setTyped] = useState('');
  const cls = classDef(c.classId);
  return (
    <div className="card char-card" style={{ ['--class' as string]: cls.color, ['--stripe' as string]: CARD_STRIPE[c.classId] ?? cls.color }}>
      {!confirming && (
        <button className="char-delete" title="Delete character" aria-label={`Delete ${c.name}`} onClick={() => setConfirming(true)}>
          <Icon name="close" size={12} />
        </button>
      )}
      <div className="row char-card-body">
        <ExilePortrait classId={c.classId} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="char-name-row">
            <span className="char-name">{c.name}</span>
            <ChallengeBadges challenge={c.challenge} />
          </div>
          <div className="muted" style={{ fontSize: 'var(--fs-sm)' }}>
            Level {c.combatLevel} {cls.name} · Total level {c.totalLevel}
          </div>
          <div className="char-status">
            <span className="char-status-dot" />
            {c.activity ?? 'Resting'}
          </div>
          <div className="dim small">Last played {ago(c.lastPlayed)}</div>
        </div>
        {!confirming && (
          <button className="btn primary char-play" onClick={() => { void preloadHeroMotion(c.classId); game.enter(c.id); }}>
            Play
          </button>
        )}
      </div>
      {confirming && (
        <div className="row wrap" style={{ marginTop: 12 }}>
          <span className="warn" style={{ fontSize: 'var(--fs-sm)' }}>
            Type <b>{c.name}</b> to delete forever:
          </span>
          <input className="input" value={typed} onChange={(e) => setTyped(e.target.value)} autoFocus style={{ flex: 1, minWidth: 120 }} />
          <button className="btn danger sm" disabled={typed !== c.name} onClick={() => game.removeCharacter(c.id)}>
            Delete
          </button>
          <button
            className="btn ghost sm"
            onClick={() => {
              setConfirming(false);
              setTyped('');
            }}
          >
            Cancel
          </button>
        </div>
      )}
    </div>
  );
}

/** What every character on the account shares. */
function AccountSummary() {
  const a = game.realm;
  const items = a.stash.flat().length;
  return (
    <div className="realm-bar small">
      Shared by your normal characters: Hideout, {a.automation.offlineHours} hour offline cap, {a.stash.length} Guild Stash pages ({items} items)
      {a.overflow.length > 0 && <span className="warn"> · {a.overflow.length} in stash overflow</span>}
    </div>
  );
}

/** The exile you played last, one click from carrying on. */
function QuickContinue({ c }: { c: CharacterSummary }) {
  const cls = classDef(c.classId);
  return (
    <button
      className="quick-continue"
      style={{ ['--class' as string]: cls.color, ['--stripe' as string]: CARD_STRIPE[c.classId] ?? cls.color }}
      title={`Continue as ${c.name}`}
      onClick={() => { void preloadHeroMotion(c.classId); game.enter(c.id); }}
    >
      <span className="quick-continue-label">Continue your journey</span>
      <span className="quick-continue-body">
        <ExilePortrait classId={c.classId} size={72} />
        <span className="quick-continue-info">
          <span className="char-name-row">
            <span className="char-name">{c.name}</span>
            <ChallengeBadges challenge={c.challenge} />
          </span>
          <span className="muted" style={{ fontSize: 'var(--fs-sm)' }}>
            Level {c.combatLevel} {cls.name}
          </span>
          <span className="char-status">
            <span className="char-status-dot" />
            {c.activity ?? 'Resting'}
          </span>
          <span className="dim small">Last played {ago(c.lastPlayed)}</span>
        </span>
        <span className="quick-continue-arrow" aria-hidden>
          ›
        </span>
      </span>
    </button>
  );
}

/** Signed in: carry on with the exile you played last, or go to the rest. */
export function AccountScreen() {
  useGame();
  const [news, setNews] = useState(false);
  const a = game.account;
  if (!a) return null;
  const count = game.characters.length;
  const recent = game.characters.reduce<CharacterSummary | null>((best, c) => (!best || c.lastPlayed > best.lastPlayed ? c : best), null);
  return (
    <Vista className="vista-title">
      <main className="vista-main">
        <Logo />
        <nav className="title-menu" aria-label="Start">
          {recent && <QuickContinue c={recent} />}
          <button className={recent ? 'title-line' : 'title-play'} onClick={() => game.play()}>
            <span>{count === 0 ? 'Play' : 'Characters'}</span>
            <small>{count === 0 ? 'make your first exile' : `${count} exile${count === 1 ? '' : 's'}`}</small>
          </button>
          <button className="title-line" onClick={leaveAccount}>Sign out</button>
        </nav>
        <div className="title-account" title={a.email ?? undefined}>
          Signed in as <AccountBadge />
        </div>
      </main>
      <NewsRibbon open={() => setNews(true)} />
      <span className="title-version loose">v{APP_VERSION}</span>
      {news && <NewsDialog close={() => setNews(false)} />}
    </Vista>
  );
}

const PAGE_SIZE = 10;

export function CharacterSelect() {
  useGame();
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(game.characters.length / PAGE_SIZE));
  const shown = Math.min(page, pages - 1);
  const slice = game.characters.slice(shown * PAGE_SIZE, (shown + 1) * PAGE_SIZE);
  return (
    <ScreenShell wide>
      <div className="select-stage">
          <div className="select-head">
            <h2>Choose your exile</h2>
            <div className="select-head-account">
              <AccountBadge />
              <span className="select-head-sep" aria-hidden>
                •
              </span>
              <button className="link-btn" onClick={leaveAccount}>
                {isCloudAccount(game.account) ? 'Sign out' : 'Title'}
              </button>
            </div>
          </div>
          {game.notice && (
            <div className="card" role="alert" style={{ borderColor: 'var(--warn, #d9a441)' }}>
              <div className="row wrap">
                <span style={{ flex: 1 }}>{game.notice}</span>
                <button className="btn sm" onClick={() => game.dismissNotice()}>
                  OK
                </button>
              </div>
            </div>
          )}
          {game.guestCharacters.length > 0 && (
            <div className="card guest-banner">
              <div>
                <b>
                  {game.guestCharacters.length} guest character{game.guestCharacters.length === 1 ? '' : 's'} on this browser
                </b>
                <div className="dim" style={{ fontSize: 12 }}>
                  {game.guestCharacters.map((c) => c.name).join(', ')} — move them to your account to keep them in the cloud.
                </div>
              </div>
              <button className="btn primary sm" onClick={() => game.adoptGuestCharacters()}>
                Move to my account
              </button>
            </div>
          )}
          {game.characters.length === 0 && game.guestCharacters.length > 0 && (
            <div className="dim" style={{ textAlign: 'center', fontSize: 'var(--fs-sm)' }}>
              No characters on this account yet.
            </div>
          )}
          <div className="char-grid">
            {slice.map((c) => (
              <CharacterCard key={c.id} c={c} />
            ))}
          </div>
          {pages > 1 && (
            <div className="row" style={{ justifyContent: 'center', gap: 12 }}>
              <button className="btn ghost sm" disabled={shown === 0} onClick={() => setPage(shown - 1)}>
                ‹ Prev
              </button>
              <span className="muted small">
                Page {shown + 1} of {pages}
              </span>
              <button className="btn ghost sm" disabled={shown >= pages - 1} onClick={() => setPage(shown + 1)}>
                Next ›
              </button>
            </div>
          )}
          {game.characters.length > 0 && <AccountSummary />}
          <button className="btn lg new-char" onClick={() => game.setScreen('create')}>
            <Icon name="plus" size={16} /> New Character
          </button>
      </div>
    </ScreenShell>
  );
}

const NAME_RE = /^[A-Za-z][A-Za-z '-]{1,15}$/;

const CHALLENGE_TOGGLES: { id: keyof ChallengeFlags; name: string; desc: string }[] = [
  { id: 'hardcore', name: 'Hardcore', desc: 'One death deletes this character and everything it carries, even while you are away.' },
  { id: 'ssf', name: 'Solo Self-Found', desc: 'This character gets a stash and hideout of its own, shared with nobody.' },
  { id: 'classic', name: 'Classic', desc: 'No gathering or crafting skills, just combat. The Crafting Bench still works, and hideout upgrades cost gold instead.' },
];

function ChallengeCard({ value, onChange }: { value: ChallengeFlags; onChange: (v: ChallengeFlags) => void }) {
  return (
    <div className="card">
      <div className="section-label" style={{ marginBottom: 8 }}>
        Challenge modes
      </div>
      <div className="challenge-toggles">
        {CHALLENGE_TOGGLES.map((t) => (
          <label key={t.id} className={`challenge-toggle ${value[t.id] ? 'on' : ''}`}>
            <input type="checkbox" checked={!!value[t.id]} onChange={(e) => onChange({ ...value, [t.id]: e.target.checked })} />
            <span>
              <b>{t.name}</b>
              <span className="dim small">{t.desc}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="dim small" style={{ marginTop: 6 }}>
        {challengeName(value)
          ? `${value.ssf ? 'Starts with its own fresh stash and hideout.' : 'Shares a fresh stash and hideout with your other characters of the same mode.'} These can't be changed after you begin.`
          : 'Pick any mix, or none for a normal character. These can’t be changed after you begin.'}
      </div>
    </div>
  );
}

/** A Hardcore character's end. Its save has already gone. */
export function FallenScreen() {
  useGame();
  const f = game.fallen;
  if (!f) return null;
  const cls = classDef(f.classId);
  const place = f.zoneId ? zoneDef(f.zoneId).name : 'the wilds';
  return (
    <ScreenShell>
      <div className="card title-card fallen-card">
        <Crest classId={f.classId} size={72} />
        <h2 style={{ fontSize: 24 }}>{f.name} has fallen</h2>
        <div className="muted">
          Level {f.level} {cls.name}
        </div>
        <ChallengeTag challenge={f.challenge} />
        <p className="muted" style={{ margin: 0 }}>
          Slain in {place}{f.offline ? ' while you were away' : ''}. Hardcore deaths are final: the character is gone, and everything it carried with it{f.challenge?.ssf ? ', including its stash' : ''}.
        </p>
        <button className="btn primary lg" onClick={() => game.dismissFallen()}>
          Continue
        </button>
      </div>
    </ScreenShell>
  );
}

/**
 * Two steps, so nobody names a character before choosing what it is: pick a class, then Next to the name and
 * challenge modes, then Begin. Back on the second step returns to the classes with everything kept.
 */
export function CharacterCreate() {
  useGame();
  const [step, setStep] = useState<'class' | 'name'>('class');
  const [classId, setClassId] = useState<ClassId | null>(null);
  const [exileStart, setExileStart] = useState(EXILE_START);
  const [challenge, setChallenge] = useState<ChallengeFlags>({});
  const [name, setName] = useState('');
  const trimmed = name.trim();
  const error = !trimmed
    ? null
    : !NAME_RE.test(trimmed)
      ? '2–16 letters; spaces, hyphens and apostrophes allowed'
      : game.nameTaken(trimmed)
        ? 'You already have a character with that name'
        : null;
  const valid = !!classId && !!trimmed && !error;
  const cls = classId ? classDef(classId) : null;
  const begin = () => classId && game.create(trimmed, classId, classId === 'exile' ? exileStart : undefined, challenge);
  const toTop = () => window.scrollTo({ top: 0 });

  if (step === 'name' && cls) {
    return (
      <ScreenShell wide>
        <div className="row create-head">
          <div>
            <div className="create-step">Step 2 of 2</div>
            <h2 style={{ fontSize: 20 }}>Name your {cls.name.toLowerCase()}</h2>
          </div>
          <span className="spacer" />
          <button className="btn ghost sm" onClick={() => (setStep('class'), toTop())}>
            ‹ Back to classes
          </button>
        </div>
        <div className="card create-chosen" style={{ ['--class' as string]: cls.color }}>
          <Crest classId={cls.id} size={56} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div className="class-name">{cls.name}</div>
            <div className="class-attr" style={{ marginTop: 0 }}>
              {cls.challenge ? 'Challenge class' : cls.attribute}
            </div>
            <div className="class-tag">{cls.tagline}</div>
          </div>
        </div>
        {cls.id === 'exile' && (
          <div className="card">
            <div className="section-label" style={{ marginBottom: 8 }}>
              Start on the passive tree as
            </div>
            <div className="row wrap" style={{ gap: 8 }}>
              <button
                className={`btn sm ${exileStart === EXILE_START ? 'primary' : ''}`}
                title={`Starter gems: ${startClass('exile', EXILE_START).starterGems.map((g) => activeGemDef(g).name).join(', ')}`}
                onClick={() => setExileStart(EXILE_START)}
              >
                Centre
              </button>
              {CLASSES.filter((c) => !c.challenge).map((c) => (
                <button
                  key={c.id}
                  className={`btn sm ${exileStart === c.startNode ? 'primary' : ''}`}
                  title={`Starter gems: ${c.starterGems.map((g) => activeGemDef(g).name).join(', ')}`}
                  onClick={() => setExileStart(c.startNode)}
                >
                  {c.name}
                </button>
              ))}
            </div>
            <div className="dim small" style={{ marginTop: 6 }}>
              {exileStart === EXILE_START
                ? `You begin in the middle of the tree with the ${startClass('exile', exileStart).name}'s starter gems.`
                : `You begin at the ${startClass('exile', exileStart).name}'s tree start with their starter gems.`}{' '}
              Other classes' starts don't block an Exile, so you can path into any class's area. Your character's skills start fresh.
            </div>
          </div>
        )}
        <div className="card create-bar" style={{ ['--class' as string]: cls.color }}>
          <div style={{ flex: 1, minWidth: 200 }}>
            <input
              className="input lg"
              placeholder={`Name your ${cls.name.toLowerCase()}`}
              value={name}
              maxLength={16}
              autoFocus
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && valid && begin()}
            />
            <div className={error ? 'warn' : 'dim'} style={{ fontSize: 'var(--fs-xs)', marginTop: 4, minHeight: 16 }}>
              {error ?? 'This is the name the world will forget.'}
            </div>
          </div>
        </div>
        <ChallengeCard value={challenge} onChange={setChallenge} />
        <div className="create-actions">
          <button className="btn ghost lg" onClick={() => (setStep('class'), toTop())}>
            ‹ Back
          </button>
          <button className="btn primary lg" disabled={!valid} onClick={begin}>
            Begin
          </button>
        </div>
      </ScreenShell>
    );
  }

  return (
    <ScreenShell wide>
      <div className="row create-head">
        <div>
          <div className="create-step">Step 1 of 2</div>
          <h2 style={{ fontSize: 20 }}>Choose your class</h2>
        </div>
        <span className="spacer" />
        {game.characters.length > 0 && (
          <button className="btn ghost sm" onClick={() => game.setScreen('select')}>
            Back
          </button>
        )}
      </div>
      <div className="class-faces" role="radiogroup" aria-label="Class">
        {CLASSES.map((c) => {
          const locked = c.challenge && !game.exileUnlocked;
          return (
            <button
              key={c.id}
              role="radio"
              aria-checked={classId === c.id}
              className={`class-face ${classId === c.id ? 'chosen' : ''} ${locked ? 'locked' : ''}`}
              style={{ ['--class' as string]: c.color }}
              disabled={locked}
              title={locked ? 'Finish the campaign with another character to unlock' : c.tagline}
              onClick={() => { void preloadHeroMotion(c.id); setClassId(c.id); }}
            >
              <Art src={`portraits/class_${c.id}`} alt="" fallback={<Crest classId={c.id} size={64} />} />
              {locked && <span className="class-face-lock"><Icon name="lock" size={28} /></span>}
              <span className="class-face-name">
                {c.name}
                <small>{locked ? 'Finish the campaign' : c.challenge ? 'Challenge class' : c.attribute}</small>
              </span>
            </button>
          );
        })}
      </div>
      {cls ? (
        <section className="class-open" style={{ ['--class' as string]: cls.color }} aria-live="polite">
          <div>
            <h3>{cls.name}</h3>
            <em>{cls.tagline}</em>
            <p>{cls.desc}</p>
            <div className="class-stats">
              <span><b style={{ color: 'var(--str)' }}>{cls.baseAttributes.str}</b>Strength</span>
              <span><b style={{ color: 'var(--dex)' }}>{cls.baseAttributes.dex}</b>Dexterity</span>
              <span><b style={{ color: 'var(--int)' }}>{cls.baseAttributes.int}</b>Intelligence</span>
            </div>
          </div>
          <dl>
            <dt title="Class mechanic"><Icon name="bolt" size={22} /></dt>
            <dd>{cls.mechanicText}</dd>
            {cls.bonusText.length > 0 && <><dt title="Class bonus"><Icon name="plus" size={22} /></dt><dd>{cls.bonusText.map((b) => <div key={b}>{b}</div>)}</dd></>}
            <dt title="Starting gear"><Icon name="stash" size={22} /></dt>
            <dd className="class-kit">{Object.values(cls.kit).map((id) => <span key={id}><Icon name={baseDef(id).slot} size={13} /> {baseDef(id).name}</span>)}</dd>
          </dl>
        </section>
      ) : (
        <div className="class-open empty">Who walks out of the Mud Flats?</div>
      )}
      {/* held at the bottom of the screen, so Next is always in reach however far down the classes you are */}
      <div className="card create-next" style={cls ? { ['--class' as string]: cls.color } : undefined}>
        {cls ? <Crest classId={cls.id} size={40} /> : null}
        <div style={{ flex: 1, minWidth: 0 }}>
          {cls ? (
            <>
              <b>{cls.name}</b>
              <div className="dim small">{cls.tagline}</div>
            </>
          ) : (
            <span className="muted">Choose a class to continue.</span>
          )}
        </div>
        <button className="btn primary lg" disabled={!cls} onClick={() => (setStep('name'), toTop())}>
          Next ›
        </button>
      </div>
    </ScreenShell>
  );
}
