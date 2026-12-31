import { useEffect, useState } from 'react';
import { game, useGame } from '../../game';
import { isCloudAccount } from '../../platform/accounts';
import { errorText } from '../../platform/feedback';
import {
  adminSupporterGrant,
  adminSupporterPayments,
  KOFI_URL,
  mySupporterCode,
  setSupporterListing,
  supporterTier,
  supportOpen,
  torchbearerList,
  type SupporterPaymentRow,
  type SupporterTier,
  type TorchbearerEntry,
} from '../../platform/supporters';
import { Badge, GameIcon } from './common';
import '../torchbearers.css';

/** The small torch beside a supporter's name. */
export function TorchMark({ tier }: { tier: SupporterTier }) {
  if (!tier) return null;
  const label = tier === 'gold' ? 'Torchbearer: supports the game every month' : 'Torchbearer: has supported the game';
  return (
    <span className={`torch-mark ${tier}`} title={label} role="img" aria-label={label}>
      <GameIcon name="smelting" size={12} />
    </span>
  );
}

/** The signed-in player's own tier, for the sidebar and Settings. */
export function useMyTier(): SupporterTier {
  useGame();
  return supporterTier(game.supporter);
}

const until = (at: number) => new Date(at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

/** Settings → Account: how to support, the player's code, and their perks. Hidden until the Ko-fi page is live. */
export function SupportCard() {
  useGame();
  const [code, setCode] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!supportOpen()) return null;
  const cloud = isCloudAccount(game.account);
  const st = game.supporter;
  const tier = supporterTier(st);

  const getCode = async () => {
    setBusy(true);
    setError('');
    try {
      setCode(await mySupporterCode());
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
    } catch {
      // the code is on screen to copy by hand
    }
  };

  return (
    <div className="card torch-card">
      <div className="card-title">
        Support the game <TorchMark tier={tier} />
      </div>
      <p className="muted" style={{ marginTop: 0 }}>
        The Final Exile is free, and nothing you can buy makes you stronger. If you'd like to help keep it running, you can chip in on Ko-fi and become a
        Torchbearer: a torch by your name, a gold name and an ember frame on your portrait while you support monthly, and a spot on the thanks list if you want one.
      </p>
      {tier === 'gold' && st?.monthlyUntil && <p className="small">Thank you! Your monthly perks are on until {until(st.monthlyUntil)}, and renew with each payment.</p>}
      {tier === 'bronze' && <p className="small">Thank you! Your bronze torch is yours to keep.</p>}
      {!cloud ? (
        <p className="dim small" style={{ marginBottom: 0 }}>
          Perks go to accounts, so sign in with Google, Discord or email first. You can still support without them.
        </p>
      ) : (
        <>
          <ol className="small torch-steps">
            <li>Get your supporter code below and copy it.</li>
            <li>On Ko-fi, paste the code into the message box when you support.</li>
            <li>Come back here and press Check my perks.</li>
          </ol>
          <div className="row wrap" style={{ gap: 8 }}>
            {code ? (
              <>
                <code className="torch-code">{code}</code>
                <button className="btn sm" onClick={() => void copy()}>
                  {copied ? 'Copied' : 'Copy code'}
                </button>
              </>
            ) : (
              <button className="btn sm" disabled={busy} onClick={() => void getCode()}>
                {busy ? 'Getting code…' : 'Get my supporter code'}
              </button>
            )}
            <a className="btn sm primary" href={KOFI_URL} target="_blank" rel="noopener">
              Support on Ko-fi
            </a>
            <button className="btn sm ghost" onClick={() => void game.refreshSupporter()}>
              Check my perks
            </button>
          </div>
          {error && <p className="warn small">{error}</p>}
          {st && <ListOptIn showOnList={st.showOnList} listName={st.listName} />}
        </>
      )}
    </div>
  );
}

function ListOptIn({ showOnList, listName }: { showOnList: boolean; listName: string | null }) {
  const [name, setName] = useState(listName ?? game.account?.displayName ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const save = async (show: boolean) => {
    setBusy(true);
    setError('');
    try {
      await setSupporterListing(show, name);
      await game.refreshSupporter();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="torch-optin">
      <div className="small">{showOnList ? `You're on the thanks list as ${listName}.` : 'Want your name on the Torchbearers thanks list?'}</div>
      <div className="row wrap" style={{ gap: 8 }}>
        <input className="input" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} aria-label="Name for the thanks list" />
        <button className="btn sm" disabled={busy || !name.trim()} onClick={() => void save(true)}>
          {showOnList ? 'Update name' : 'Add me'}
        </button>
        {showOnList && (
          <button className="btn sm ghost" disabled={busy} onClick={() => void save(false)}>
            Take me off
          </button>
        )}
      </div>
      {error && <p className="warn small">{error}</p>}
    </div>
  );
}

/** Settings → Account: everyone who opted in to the thanks list. */
export function TorchbearersList() {
  const [list, setList] = useState<TorchbearerEntry[] | null>(null);
  useEffect(() => {
    if (supportOpen()) void torchbearerList().then(setList);
  }, []);
  if (!supportOpen() || !list || list.length === 0) return null;
  return (
    <div className="card">
      <div className="card-title">Torchbearers</div>
      <p className="dim small" style={{ marginTop: 0 }}>
        The players who help keep The Final Exile lit. Thank you.
      </p>
      <div className="torch-list">
        {list.map((t, i) => (
          <span key={i} className={`torch-name ${t.monthly ? 'gold' : 'bronze'}`}>
            <TorchMark tier={t.monthly ? 'gold' : 'bronze'} />
            {t.name}
          </span>
        ))}
      </div>
    </div>
  );
}

const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

/** Admin → Supporters: every Ko-fi payment, and a way to give an unmatched one to the right player. */
export function AdminSupporters() {
  const [rows, setRows] = useState<SupporterPaymentRow[] | null>(null);
  const [error, setError] = useState('');
  const [assign, setAssign] = useState<Record<string, string>>({});
  const load = () => {
    setError('');
    adminSupporterPayments().then(setRows, (e) => setError(errorText(e)));
  };
  useEffect(load, []);
  const grant = async (id: string) => {
    setError('');
    try {
      await adminSupporterGrant(id, (assign[id] ?? '').trim());
      load();
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <div className="card">
      <div className="card-title">
        Ko-fi payments
        <span className="grow" />
        <button className="btn sm" onClick={load}>
          Refresh
        </button>
      </div>
      {!supportOpen() && <p className="dim small">The Support card is hidden until KOFI_URL is set in src/platform/supporters.ts.</p>}
      {error && <p className="warn small">{error}</p>}
      {rows && rows.length === 0 && <p className="dim small">No payments yet.</p>}
      {rows?.map((r) => (
        <div key={r.message_id} className="torch-payment">
          <div className="row wrap" style={{ gap: 8 }}>
            <b>
              {r.amount} {r.currency}
            </b>
            <span>{r.is_subscription ? 'Monthly' : r.kind}</span>
            <span className="dim small">{when(r.paid_at)}</span>
            <Badge tone={r.user_id ? 'success' : 'warn'}>{r.user_id ? `Matched by ${r.matched_by}` : 'Not matched'}</Badge>
            <span className="dim small">{r.account_email ?? ''}</span>
          </div>
          <div className="dim small">
            From {r.from_name || 'someone'}
            {r.email ? ` (${r.email})` : ''}
            {r.message ? `: “${r.message}”` : ''}
          </div>
          {!r.user_id && (
            <div className="row wrap" style={{ gap: 8 }}>
              <input
                className="input"
                placeholder="Player's account id (Players tab)"
                value={assign[r.message_id] ?? ''}
                onChange={(e) => setAssign({ ...assign, [r.message_id]: e.target.value })}
              />
              <button className="btn sm" disabled={!(assign[r.message_id] ?? '').trim()} onClick={() => void grant(r.message_id)}>
                Give to player
              </button>
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
