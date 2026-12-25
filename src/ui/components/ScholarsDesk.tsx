import { useState } from 'react';
import {
  CHAPTERS, chapterNeed, CODEX_TIERS, EARLY_SCRIPTS, FIRST_SCRIPT_GATE, INSCRIPTION_CHANCE, meaningDef, SCRIPTS, SECRET_CHAPTERS, SECRET_DATA,
  type ChapterReward, type ScriptDef, type ScriptId,
} from '../../data/deciphering';
import { ROSETTA_STONE, SITES } from '../../data/expedition';
import {
  clearArrivals, codexTier, crackedCount, firstScriptHintSource, firstScriptOpen, glyphOf, meaningName, readInscription, revealThreshold, seenMeanings, setGuess,
  trueMeaning, useRosetta, type ReadResult,
} from '../../engine/deciphering';
import { glyphIds } from '../../data/deciphering';
import type { GameState, Inscription } from '../../engine/types';
import { game, useGame } from '../../game';
import { MatIcon, ProgressBar } from './common';
import { GlyphTile } from './Glyph';
import { HelpTip } from './SkillHelp';
import '../archaeology.css';

export function rewardText(r: ChapterReward): string {
  switch (r.kind) {
    case 'data': return `${r.amount} Ancient Data`;
    case 'passport': return `Expedition Passport: ${SITES.find((x) => x.id === r.site)?.name ?? r.site}`;
    case 'chamber': return `Hidden chamber at ${SITES.find((x) => x.id === r.site)?.name ?? r.site}`;
    case 'stock': return 'A better shelf at their merchant';
    case 'forms': return `${r.forms.length > 1 ? 'Relic forms' : 'A relic form'} at the Relic Forge${r.title ? ` and the title "${r.title}"` : ''}`;
  }
}

function Meaning({ id, size = 'md' }: { id: string; size?: 'sm' | 'md' }) {
  const m = meaningDef(id);
  return (
    <span className={`meaning ${size}`}>
      <span className="meaning-icon" aria-hidden>{m.icon}</span>
      <span className="meaning-name">{m.name}</span>
    </span>
  );
}

// ---------- the return card ----------

/** The pile of rubbings that came in while you were away or digging, and the glyphs that revealed themselves. */
export function RubbingsCard({ s, onOpen, openLabel = 'Open the desk' }: { s: GameState; onOpen: () => void; openLabel?: string }) {
  const arr = s.archaeology.arrivals;
  const total = Object.values(arr.inscriptions).reduce((a, b) => a + b, 0);
  if (!total && !arr.revealed.length) return null;
  return (
    <div className="rubbings-card">
      <div className="dig-kicker">A stack of new inscriptions</div>
      {total > 0 && (
        <p className="rubbings-line">
          {SCRIPTS.filter((x) => arr.inscriptions[x.id]).map((x) => `${arr.inscriptions[x.id]} ${x.name}`).join(', ')}
          {' '}· <b className="num">{arr.hints}</b> new picture hint{arr.hints === 1 ? '' : 's'}
        </p>
      )}
      {arr.revealed.slice(-8).map((r, i) => (
        <p key={`${r.culture}${r.glyph}${i}`} className="rubbings-note">
          <GlyphTile script={r.culture as ScriptId} glyph={r.glyph} size={22} cracked />
          The meaning came to you: it means {meaningName(trueMeaning(s.archaeology, r.culture as ScriptId, r.glyph))}.
        </p>
      ))}
      <button className="btn sm primary" onClick={onOpen}>{openLabel}</button>
    </div>
  );
}

// ---------- the desk ----------

function HintRow({ s, ins }: { s: GameState; ins: Inscription }) {
  const a = s.archaeology;
  if (!ins.hints.length) return <p className="dim small">No picture hints on this one.</p>;
  return (
    <div className="hint-row" aria-label="Picture hints">
      {ins.hints.map((h, i) => {
        if (ins.culture !== 'first') return <Meaning key={`${h}${i}`} id={h} />;
        // the First Script's hints are glyphs of the earlier scripts, readable only with what you've learned
        const from = firstScriptHintSource(a, h);
        if (!from) return <Meaning key={`${h}${i}`} id={h} />;
        return (
          <span key={`${h}${i}`} className={`hint-glyph ${from.cracked ? 'known' : 'unknown'}`}>
            <GlyphTile script={from.script} glyph={from.glyph} size={36} cracked={from.cracked} label={`${from.cracked ? 'Cracked' : 'Uncracked'} glyph of the ${SCRIPTS.find((x) => x.id === from.script)!.name}`} />
            <span className="small dim">{SCRIPTS.find((x) => x.id === from.script)!.name}</span>
          </span>
        );
      })}
    </div>
  );
}

function Picker({ s, ins, glyph, onDone }: { s: GameState; ins: Inscription; glyph: string; onDone: () => void }) {
  const a = s.archaeology;
  const seen = seenMeanings(a, ins.culture);
  const current = glyphOf(a, ins.culture, glyph).guess;
  const pick = (m: string | null) => {
    game.act((st) => setGuess(st, ins.culture, glyph, m));
    onDone();
  };
  return (
    <div className="picker" role="group" aria-label="Pick a meaning">
      <b className="small">What does it mean?</b>
      <div className="picker-grid">
        {seen.map((m) => (
          <button key={m} type="button" className={`picker-opt ${current === m ? 'on' : ''}`} onClick={() => pick(m)} aria-pressed={current === m}>
            <Meaning id={m} size="sm" />
          </button>
        ))}
        <button type="button" className={`picker-opt ${!current ? 'on' : ''}`} onClick={() => pick(null)} aria-pressed={!current}>?</button>
      </div>
      {!seen.length && <div className="small dim">No pictures seen yet. Hints arrive with new inscriptions.</div>}
    </div>
  );
}

function Inscriptions({ s }: { s: GameState }) {
  const a = s.archaeology;
  const [index, setIndex] = useState(0);
  const [picking, setPicking] = useState<string | null>(null);
  const [result, setResult] = useState<{ id: string; r: ReadResult; script: ScriptId } | null>(null);
  const list = a.inscriptions;
  const i = Math.min(index, Math.max(0, list.length - 1));
  const ins = list[i];
  if (!ins) {
    return (
      <div className="desk-paper empty">
        {result?.r.translated && <p className="read-result good">Translated. +{SCRIPTS.find((x) => x.id === result.script)!.data} Ancient Data</p>}
        <h3>Nothing to read yet</h3>
        <p>About 1 dig in {Math.round(1 / INSCRIPTION_CHANCE)} turns up an inscription</p>
      </div>
    );
  }
  const def = SCRIPTS.find((x) => x.id === ins.culture)!;
  const read = () => {
    let r: ReadResult | null = null;
    game.act((st, ctx) => { r = readInscription(st, ctx, ins.id); });
    if (r) {
      setResult({ id: ins.id, r, script: ins.culture });
      setPicking(null);
    }
  };
  const shown = result && result.id === ins.id ? result.r : null;
  return (
    <div className="desk-paper" style={{ ['--script' as string]: def.color }}>
      <div className="desk-paper-head">
        <button className="btn sm ghost" disabled={i <= 0} onClick={() => { setIndex(i - 1); setPicking(null); }} aria-label="Previous inscription">‹</button>
        <div className="grow">
          <div className="dig-kicker">{def.name} · inscription {i + 1} of {list.length}</div>
        </div>
        <button className="btn sm ghost" disabled={i >= list.length - 1} onClick={() => { setIndex(i + 1); setPicking(null); }} aria-label="Next inscription">›</button>
      </div>
      {result?.r.translated && result.id !== ins.id && <p className="read-result good">Translated. +{SCRIPTS.find((x) => x.id === result.script)!.data} Ancient Data</p>}
      <div className="inscription-row">
        {ins.glyphs.map((g) => {
          const st = glyphOf(a, ins.culture, g);
          const meaning = st.guess;
          return (
            <div key={g} className={`inscription-glyph ${st.cracked ? 'done' : ''}`}>
              <GlyphTile script={ins.culture} glyph={g} size={64} selected={picking === g} cracked={st.cracked}
                onClick={st.cracked ? undefined : () => setPicking(picking === g ? null : g)}
                label={`${def.name} glyph ${Number(g.slice(1)) + 1}${meaning ? `, pencilled as ${meaningName(meaning)}` : ', no guess yet'}${st.cracked ? ', cracked' : ''}`} />
              <span className="glyph-guess">{meaning ? <Meaning id={meaning} size="sm" /> : <span className="dim">?</span>}</span>
              {st.cracked && <span className="glyph-check small">cracked</span>}
            </div>
          );
        })}
      </div>
      <div className="hints">
        <b className="small">Somewhere in it</b>
        <HintRow s={s} ins={ins} />
      </div>
      {picking && <Picker s={s} ins={ins} glyph={picking} onDone={() => setPicking(null)} />}
      <div className="read-bar">
        <button className="btn primary" onClick={read}>Read</button>
        {shown && (
          <span className={`read-result ${shown.translated ? 'good' : ''}`} role="status">
            {shown.translated ? 'Translated!' : `${shown.right} of ${shown.total} glyphs right`}
          </span>
        )}
      </div>
    </div>
  );
}

/** A script shows on the desk once you have met it: the first is always there, the rest once something of theirs turns up. */
function scriptMet(s: GameState, id: ScriptId): boolean {
  const a = s.archaeology;
  return id === EARLY_SCRIPTS[0] || crackedCount(a, id) > 0 || (a.chapters[id] ?? 0) > 0 || a.inscriptions.some((x) => x.culture === id);
}

export function DeskView() {
  const s = useGame();
  const a = s.archaeology;
  const rosettas = s.storage.bank[ROSETTA_STONE] ?? 0;
  return (
    <section className="scholar">
      <RubbingsCard s={s} onOpen={() => game.act((st) => clearArrivals(st))} openLabel="Got it" />
      <Inscriptions s={s} />
      <footer>
        {SCRIPTS.filter((x) => scriptMet(s, x.id)).map((x) => <span key={x.id} style={{ ['--script' as string]: x.color }}><GlyphTile script={x.id} glyph="g0" size={26} cracked /><b>{x.name}</b><small className="num">{crackedCount(a, x.id)}/{x.glyphs} known</small></span>)}
        {a.title && <em>{a.title}</em>}
        {rosettas > 0 && <button className="btn" title="Reveals glyphs in every script, and opens a people's secret chapter once you are 3 chapters in" onClick={() => game.act((st, ctx) => useRosetta(st, ctx))}><MatIcon id={ROSETTA_STONE} size={24} /> Use a Rosetta Stone ×{rosettas}</button>}
      </footer>
    </section>
  );
}

// ---------- the codex ----------

function CodexPage({ s, script }: { s: GameState; script: ScriptDef }) {
  const a = s.archaeology;
  const cracked = crackedCount(a, script.id);
  const tier = codexTier(a, script.id);
  const need = revealThreshold(a);
  return (
    <div className="card codex-page" style={{ ['--script' as string]: script.color }}>
      <div className="card-title">
        Glyphs
        <span className="grow" />
        <span className="num dim">{cracked}/{script.glyphs} cracked</span>
      </div>
      {script.id === 'first' && !firstScriptOpen(a) && (
        <p className="lock-note small">Its inscriptions appear once the Giants, Surveyors and Rimebound are each past chapter {FIRST_SCRIPT_GATE}.</p>
      )}
      <div className="codex-grid">
        {glyphIds(script.id).map((g) => {
          const st = glyphOf(a, script.id, g);
          return (
            <div key={g} className={`codex-cell ${st.cracked ? 'done' : ''}`} title={st.cracked ? undefined : `${st.evidence} of ${need} evidence`}>
              <GlyphTile script={script.id} glyph={g} size={40} cracked={st.cracked} />
              {st.cracked ? <Meaning id={trueMeaning(a, script.id, g)} size="sm" /> : (
                <>
                  <span className="dim small">{st.guess ? meaningName(st.guess) : '?'}</span>
                  <ProgressBar value={Math.min(1, st.evidence / need)} color={script.color} className="evidence-bar" />
                </>
              )}
            </div>
          );
        })}
      </div>
      <ul className="codex-perks">
        {CODEX_TIERS.map((t, i) => (
          <li key={t.share} className={i < tier ? 'on' : ''}>
            <span className="num">{t.share * 100}% cracked:</span> {t.text}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** The codex and the story, one people at a time: their glyph dictionary beside the chapters it has translated. */
export function CodexView() {
  const s = useGame();
  const a = s.archaeology;
  const order = [...EARLY_SCRIPTS, 'first' as ScriptId].map((id) => SCRIPTS.find((x) => x.id === id)!);
  const working = order.find((x) => (a.chapters[x.id] ?? 0) < x.chapters && (x.id !== 'first' || firstScriptOpen(a))) ?? order[0];
  const [picked, setPicked] = useState<ScriptId | null>(null);
  const script = order.find((x) => x.id === picked) ?? working;
  return (
    <section className="lost-book">
      <div className="script-tabs" role="tablist" aria-label="Choose a people">
        {order.map((x) => {
          const gated = x.id === 'first' && !firstScriptOpen(a);
          return (
            <button
              key={x.id}
              type="button"
              role="tab"
              aria-selected={x.id === script.id}
              className={`script-tab ${x.id === script.id ? 'on' : ''} ${gated ? 'gated' : ''}`}
              style={{ ['--script' as string]: x.color }}
              onClick={() => setPicked(x.id)}
            >
              <GlyphTile script={x.id} glyph="g0" size={40} cracked={!gated} />
              <b>{x.name}</b>
              <span className="small dim num">
                {gated ? 'Not yet' : `Chapter ${a.chapters[x.id] ?? 0} of ${x.chapters}`}
              </span>
            </button>
          );
        })}
      </div>
      <div className="codex-story">
        <StoryCard s={s} script={script} />
        <div>
          <CodexPage s={s} script={script} />
          <p className="small dim codex-help">
            A glyph reveals itself once it reaches {revealThreshold(a)} evidence.{' '}
            <HelpTip tip="Each time you press Read on an inscription at the Scholar's Desk, every glyph you got right gains 1 evidence. Codex perks stack across scripts." />
          </p>
        </div>
      </div>
    </section>
  );
}

// ---------- the story ----------

function StoryCard({ s, script }: { s: GameState; script: ScriptDef }) {
  const a = s.archaeology;
  const done = a.chapters[script.id] ?? 0;
  const next = CHAPTERS[script.id].find((c) => c.n === done + 1);
  const gated = script.id === 'first' && !firstScriptOpen(a);
  return (
    <div className="card chapters-card" style={{ ['--script' as string]: script.color }}>
      <div className="card-title">
        The story
        <span className="grow" />
        <span className="num dim">chapter {done} of {script.chapters}</span>
      </div>
      {gated && <p className="lock-note small">Locked until the Giants, Surveyors and Rimebound are each past chapter {FIRST_SCRIPT_GATE}.</p>}
      <ol className="chapter-list">
        {CHAPTERS[script.id].map((c) => (
          <li key={c.n} className={c.n <= done ? 'done' : c.n === done + 1 ? 'next' : 'later'}>
            <b>{c.n <= done ? c.title : `Chapter ${c.n}`}</b>
            {c.n <= done && (
              <>
                {c.lore.map((l) => <p key={l} className="chapter-lore">{l}</p>)}
                <span className="small dim">Reward: {rewardText(c.reward)}</span>
              </>
            )}
            {c.n === done + 1 && !gated && (
              <>
                <ProgressBar value={Math.min(1, (a.sinceChapter[script.id] ?? 0) / chapterNeed(c.n))} color={script.color} className="chapter-progress" />
                <span className="small dim num">{a.sinceChapter[script.id] ?? 0} of {chapterNeed(c.n)} translated · Reward: {rewardText(c.reward)}</span>
              </>
            )}
          </li>
        ))}
      </ol>
      {!next && <p className="small dim">Every chapter translated.</p>}
      {a.secret[script.id] && (
        <div className="secret-chapter">
          <b>Secret: {SECRET_CHAPTERS[script.id].title}</b>
          {SECRET_CHAPTERS[script.id].lore.map((l) => <p key={l} className="chapter-lore">{l}</p>)}
          <span className="small dim">+{SECRET_DATA} Ancient Data and a glow on these relics</span>
        </div>
      )}
    </div>
  );
}
