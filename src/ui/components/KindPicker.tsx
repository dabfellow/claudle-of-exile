import type { ReactNode } from 'react';
import '../places/bench.css';

export interface Kind {
  id: string;
  label: string;
  art: ReactNode;
  note?: ReactNode;
}

/** A row of pictured buttons that shows one part of a long list at a time. */
export function KindPicker({ kinds, value, onChange, label }: { kinds: Kind[]; value: string; onChange: (id: string) => void; label: string }) {
  if (kinds.length < 2) return null;
  return (
    <div className="shelf-kinds icon-kinds" role="group" aria-label={label}>
      {kinds.map((k) => (
        <button key={k.id} type="button" aria-pressed={k.id === value} onClick={() => onChange(k.id)}>
          {k.art}
          {k.label} {k.note !== undefined && <small className="num">{k.note}</small>}
        </button>
      ))}
    </div>
  );
}
