import { useState } from 'react';
import { TUTORIAL_MODES } from '../../data/tutorial';
import { exportSave, importSave } from '../../engine/save';
import { newGame } from '../../engine/state';
import { replayTutorials, setTutorialMode } from '../../engine/tutorial';
import { game, useGame } from '../../game';
import { isCloudAccount } from '../../platform/accounts';
import { cloudConfigured } from '../../platform/supabase';
import { fmt, GameIcon, MatIcon } from '../components/common';
import { FeedbackCard } from '../components/FeedbackCard';
import { LootFilterManager } from '../components/LootFilterManager';
import { SupportCard, TorchbearersList } from '../components/Torchbearers';
import { PictureTabs } from '../places/Bench';
import { useMusicPrefs } from '../music';
import { placeArt } from '../places/art';
import './settings.css';
import { AccountBadge, leaveAccount } from '../screens/Screens';
import '../round2-session3.css';

type SettingsTab = 'game' | 'loot' | 'display' | 'account' | 'feedback';

const TAB_KEY = 'poi-settings-tab';

/** The tab Settings opens on: unread replies from the developer first, then wherever you were last. */
function startTab(): SettingsTab {
  if (!game.sandbox && game.adminMail.some((m) => !m.read_at)) return 'feedback';
  try {
    const saved = localStorage.getItem(TAB_KEY) as SettingsTab | null;
    if (saved && ['game', 'loot', 'display', 'account', 'feedback'].includes(saved)) return saved;
  } catch {
    // storage blocked: just open on Game
  }
  return 'game';
}

export function SettingsPage() {
  const s = useGame();
  const [tab, setTabState] = useState<SettingsTab>(startTab);
  const setTab = (next: SettingsTab) => {
    setTabState(next);
    try {
      localStorage.setItem(TAB_KEY, next);
    } catch {
      // not remembered, which is fine
    }
  };
  const unread = game.sandbox ? 0 : game.adminMail.filter((m) => !m.read_at).length;
  return (
    <div className="page r2-settings">
      <header className="settings-scene" style={{ backgroundImage: `url(${placeArt('hideout')})` }}><h1>Settings</h1></header>
        <PictureTabs<SettingsTab>
          label="Settings"
          value={tab}
          onChange={setTab}
          tabs={[
            { id: 'game', label: 'Game', art: <GameIcon name="settings" size={28} /> },
            { id: 'loot', label: 'Loot filters', art: <GameIcon name="stash" size={28} /> },
            { id: 'display', label: 'Sound and motion', art: <Speaker /> },
            { id: 'account', label: 'Account', art: <GameIcon name="lock" size={28} /> },
            ...(cloudConfigured() ? [{ id: 'feedback' as const, label: 'Feedback', art: <GameIcon name="book" size={28} />, note: unread ? `${unread} new` : undefined, alert: unread > 0 }] : []),
          ]}
        />
      <div className="settings-body">
      {tab === 'game' && <GameTab />}
      {tab === 'loot' && <LootTab />}
      {tab === 'display' && <SoundTab />}
      {tab === 'display' && (
        <div className="card">
          <div className="card-title">Motion</div>
          <label className="chip" style={{ cursor: 'pointer' }}>
            <input type="checkbox" checked={s.settings.reducedMotion} onChange={(e) => game.act((st) => void (st.settings.reducedMotion = e.target.checked))} />
            Reduce motion
          </label>
          <p className="dim small" style={{ marginBottom: 0 }}>
            Calms the game's animations, for comfort or a slower device.
          </p>
        </div>
      )}
      {tab === 'account' && <AccountTab />}
      {tab === 'feedback' && <FeedbackCard />}
      </div>
    </div>
  );
}

const Speaker = () => <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden><path fill="currentColor" d="M3 9h4l5-4v14l-5-4H3z" /><path d="M16 9q3 3 0 6M19 6q6 6 0 12" /></svg>;

function GameTab() {
  const s = useGame();
  const [text, setText] = useState('');
  const [exported, setExported] = useState('');
  const demo = game.account?.provider === 'demo';
  return (
    <>
      {!demo && (
        <div className="card">
          <div className="card-title">Save data</div>
          <p className="muted" style={{ marginTop: 0 }}>
            The game saves automatically every 10 seconds in this browser.
          </p>
          <div className="row wrap">
            <button className="btn" onClick={() => game.save()}>
              Save now
            </button>
            <button
              className="btn"
              onClick={() => {
                const str = exportSave(game.state);
                setExported(str);
                navigator.clipboard?.writeText(str).then(
                  () => game.pushToast('Save copied to clipboard', 'good'),
                  () => undefined,
                );
              }}
            >
              Export
            </button>
            <button
              className="btn danger"
              onClick={() => {
                const c = s.character;
                if (confirm(`Reset ${c.name} back to level 1? This keeps their Stash, the Guild Stash and Hideout. This cannot be undone.`)) {
                  const reset = newGame(Date.now(), { id: c.id, name: c.name, classId: c.classId, startNode: c.startNode, challenge: c.challenge }, s.account);
                  reset.storage = s.storage;
                  reset.maps.stock = s.maps.stock;
                  reset.guildTransferRev = s.guildTransferRev;
                  void game.replace(reset);
                }
              }}
            >
              Reset character
            </button>
          </div>
          {exported && <textarea className="input textarea" readOnly value={exported} rows={3} onFocus={(e) => e.target.select()} />}
          <div className="section-label" style={{ marginTop: 16 }}>
            Import
          </div>
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3} placeholder="Paste an exported save" className="input textarea" />
          <button
            className="btn"
            disabled={!text.trim()}
            style={{ marginTop: 8 }}
            onClick={() => {
              try {
                void game.replace(importSave(text)).then((error) => {
                  if (error) { game.pushToast(error, 'bad'); return; }
                  setText('');
                  game.pushToast('Save imported', 'good');
                }).catch(() => game.pushToast('The save could not be imported', 'bad'));
              } catch {
                game.pushToast('That save string is invalid', 'bad');
              }
            }}
          >
            Import save
          </button>
        </div>
      )}
      {demo && (
        <div className="card">
          <div className="card-title">Save data</div>
          <p className="muted" style={{ margin: 0 }}>
            The demo isn't saved. Create an account from the title screen to keep a character.
          </p>
        </div>
      )}
      <div className="card">
        <div className="card-title">Tutorials</div>
        <div className="tut-choice-row">
          {TUTORIAL_MODES.map((m) => (
            <button key={m.id} type="button" className="tut-choice-option" aria-pressed={s.tutorial.mode === m.id} onClick={() => game.act((st) => setTutorialMode(st, m.id))}>
              <b>{m.label}</b>
              <span>{m.desc}</span>
            </button>
          ))}
        </div>
        <button
          className="btn sm"
          disabled={!s.tutorial.seen.length}
          onClick={() => {
            game.act((st) => replayTutorials(st));
            game.pushToast('Tutorials will show again', 'good');
          }}
        >
          Show them all again
        </button>
      </div>
      <div className="card">
        <div className="card-title">Lifetime</div>
        <div className="settings-tally">
          <span><GameIcon name="combat" size={26} /><b className="num">{fmt(s.lifetime.kills)}</b>Kills</span>
          <span><GameIcon name="skull" size={26} /><b className="num">{fmt(s.lifetime.bossKills)}</b>Bosses</span>
          <span><GameIcon name="heart" size={26} /><b className="num">{fmt(s.lifetime.deaths)}</b>Deaths</span>
          <span><GameIcon name="stash" size={26} /><b className="num">{fmt(s.lifetime.itemsLooted)}</b>Items looted</span>
          <span><MatIcon id="chaos" size={26} /><b className="num">{fmt(s.lifetime.orbsUsed)}</b>Orbs used</span>
        </div>
      </div>
    </>
  );
}

function LootTab() {
  const s = useGame();
  return (
    <div className="card">
      <div className="card-title">Loot filters</div>
      <LootFilterManager s={s} />
    </div>
  );
}

function SoundTab() {
  const [music, setMusic] = useMusicPrefs();
  return (
    <div className="card">
      <div className="card-title">Sound</div>
      <div className="row wrap">
        <label className="muted row" style={{ cursor: 'pointer' }}>
          Master volume
          <input
            type="range"
            min={0}
            max={100}
            value={Math.round(music.volume * 100)}
            aria-label="Master volume"
            style={{ accentColor: 'var(--accent)', width: 180, maxWidth: '50vw' }}
            onChange={(e) => setMusic({ ...music, volume: Number(e.target.value) / 100 })}
          />
          <b>{Math.round(music.volume * 100)}%</b>
        </label>
        <label className="chip" style={{ cursor: 'pointer' }}>
          <input type="checkbox" checked={music.muted} onChange={(e) => setMusic({ ...music, muted: e.target.checked })} />
          Mute
        </label>
      </div>
      <p className="dim small" style={{ marginBottom: 0 }}>
        Saved on this device.
      </p>
    </div>
  );
}

function AccountTab() {
  const demo = game.account?.provider === 'demo';
  return (
    <>
      <div className="card">
        <div className="card-title">Account</div>
        <div className="row wrap" style={{ gap: 8 }}>
          <AccountBadge />
          <span className="spacer" />
          <button className="btn sm" onClick={() => game.exit()}>
            Switch character
          </button>
          <button className="btn sm ghost" onClick={leaveAccount}>
            {isCloudAccount(game.account) ? 'Sign out' : 'Back to title'}
          </button>
        </div>
        {game.account?.provider === 'guest' && (
          <p className="dim small" style={{ marginBottom: 0 }}>
            Playing as a guest: progress is saved in this browser only. Use an account from the title screen to save to the cloud — you can bring your guest
            characters with you.
          </p>
        )}
        {demo && (
          <p className="dim small" style={{ marginBottom: 0 }}>
            Playing the demo: nothing is saved, and your progress is lost when you close or refresh this tab. Create an account to keep this character.
          </p>
        )}
      </div>
      <SupportCard />
      <TorchbearersList />
      <div className="card">
        <div className="card-title">About</div>
        <p className="muted" style={{ marginTop: 0 }}>
          <b>The Final Exile</b> has seven acts across Veyrath, ten map tiers, doomed maps and twelve ascendancies. Progress continues while you are away.
        </p>
        <details className="small">
          <summary>Privacy: what we store</summary>
          <p className="dim" style={{ marginBottom: 0 }}>The demo isn't saved anywhere, and guest saves stay in this browser. With an account, our sign-in service (Supabase) stores your
          email and player name (Google or Discord also share your name and avatar), and we store your character saves there so you can play anywhere.
          That's all: no ads, no analytics, no tracking. Signing out keeps your cloud saves. Feedback and reviews you send are stored there too. If you support the game on Ko-fi, we keep what Ko-fi sends us about the payment (amount, the name, email and message you gave Ko-fi) so we can give you your perks. If the
          game crashes, an error report (what went wrong, your browser and game version, never your name or email) goes to our error tracker, Sentry.
        </p>
        </details>
        <p className="dim small" style={{ marginBottom: 0 }}>
          <b>Support:</b> questions, or want your account and saves deleted? Email <a href="mailto:support@dabfellow.party">support@dabfellow.party</a>.
        </p>
      </div>
    </>
  );
}
