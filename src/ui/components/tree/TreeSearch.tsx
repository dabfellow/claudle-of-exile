import { useId, useState, type KeyboardEvent } from 'react';
import { KEYWORDS, hasTerm, suggest, takeSuggestion, toggleTerm, type SearchStops } from './search';

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const CHIPS_KEY = 'tree-keywords-open';

function chipsWereOpen(): boolean {
  try {
    return localStorage.getItem(CHIPS_KEY) === '1';
  } catch {
    return false;
  }
}

/** The tree's search box: suggestions while typing, quick keywords, a count, and steps from match to match. */
export function TreeSearch({
  query,
  onQuery,
  result,
  matched,
  at,
  onStep,
}: {
  query: string;
  onQuery: (q: string) => void;
  /** null when nothing is being searched for */
  result: SearchStops | null;
  /** how many nodes match, of any kind */
  matched: number;
  /** which stop the view is on, -1 before the first */
  at: number;
  onStep: (by: 1 | -1) => void;
}) {
  const [typing, setTyping] = useState(false);
  const [pick, setPick] = useState(-1);
  const [chips, setChips] = useState(chipsWereOpen);
  const listId = useId();
  const options = typing ? suggest(query) : [];
  const choose = (word: string) => {
    onQuery(takeSuggestion(query, word));
    setPick(-1);
  };

  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' && options.length) {
      e.preventDefault();
      setPick((pick + 1) % options.length);
    } else if (e.key === 'ArrowUp' && options.length) {
      e.preventDefault();
      setPick(pick <= 0 ? options.length - 1 : pick - 1);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (options[pick]) choose(options[pick]);
      else if (result?.stops.length) {
        setTyping(false);
        onStep(e.shiftKey ? -1 : 1);
      }
    } else if (e.key === 'Escape') {
      e.stopPropagation();
      if (options.length) setTyping(false);
      else onQuery('');
      setPick(-1);
    }
  };

  const count = !result
    ? ''
    : matched === 0
      ? 'Nothing matches'
      : [result.notables && plural(result.notables, 'notable'), result.keystones && plural(result.keystones, 'keystone')].filter(Boolean).join(', ') || plural(matched, 'node');

  return (
    <div className="tree-search-block">
      <div className="tree-search-row">
        <div className="tree-search-field">
          <input
            className="input tree-search"
            type="text"
            placeholder="Search, e.g. bleed crit"
            title={'Every word has to match. Put a phrase in quotes to match it exactly: "attack speed"'}
            aria-label="Search the tree"
            role="combobox"
            aria-expanded={options.length > 0}
            aria-controls={listId}
            aria-activedescendant={options[pick] ? `${listId}-${pick}` : undefined}
            autoComplete="off"
            spellCheck={false}
            value={query}
            onChange={(e) => {
              onQuery(e.target.value);
              setTyping(true);
              setPick(-1);
            }}
            onKeyDown={onKey}
            onBlur={() => setTyping(false)}
          />
          {query && (
            <button className="tree-search-clear" onClick={() => onQuery('')} aria-label="Clear search">
              ×
            </button>
          )}
          {options.length > 0 && (
            <div className="tree-suggest" id={listId} role="listbox">
              {options.map((o, i) => (
                <div
                  key={o}
                  id={`${listId}-${i}`}
                  role="option"
                  aria-selected={i === pick}
                  className={i === pick ? 'on' : ''}
                  // before the box loses focus, which would close the list
                  onPointerDown={(e) => {
                    e.preventDefault();
                    choose(o);
                  }}
                >
                  {o}
                </div>
              ))}
            </div>
          )}
        </div>
        {result && (
          <div className="tree-search-result">
            <span role="status">{count}</span>
            {result.stops.length > 0 && (
              <>
                <button className="btn sm ghost" onClick={() => onStep(-1)} aria-label="Previous match">
                  ‹
                </button>
                <span className="dim tree-search-at">
                  {at >= 0 ? at + 1 : '–'} / {result.stops.length}
                </span>
                <button className="btn sm ghost" onClick={() => onStep(1)} aria-label="Next match">
                  ›
                </button>
              </>
            )}
          </div>
        )}
        <button
          className="btn sm ghost tree-chips-toggle"
          aria-expanded={chips}
          onClick={() => {
            setChips(!chips);
            try {
              localStorage.setItem(CHIPS_KEY, chips ? '0' : '1');
            } catch {
              // only a convenience
            }
          }}
        >
          {chips ? 'Fewer' : 'More'} <span className="tree-wide-only">keywords</span> {chips ? '▴' : '▾'}
        </button>
      </div>
      <div className={`tree-chips ${chips ? 'is-open' : ''}`} role="group" aria-label="Quick keywords">
        {KEYWORDS.map((k) => {
          const on = hasTerm(query, k);
          return (
            <button key={k} className={`tree-chip ${on ? 'on' : ''}`} aria-pressed={on} onClick={() => onQuery(toggleTerm(query, k))}>
              {k}
            </button>
          );
        })}
      </div>
    </div>
  );
}
