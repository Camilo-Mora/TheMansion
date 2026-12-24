import React, { useEffect, useRef, useState } from 'react';

interface NumberBoxProps {
  value: number;
  min: number;
  max: number;
  onCommit: (value: number) => void;
  className?: string;
  title?: string;
  unit?: string;
}

/**
 * A number to type over. Nothing changes while typing: Enter or leaving the box uses
 * the number, Esc keeps the old one. Out of range goes to the nearest allowed number.
 */
export const NumberBox: React.FC<NumberBoxProps> = ({
  value, min, max, onCommit, className = 'ps-stepper-input', title, unit = 'cm',
}) => {
  const shown = String(Math.round(value));
  const [draft, setDraft] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const cancelled = useRef(false);
  const fresh = useRef(false);

  useEffect(() => {
    if (!note) return;
    const t = setTimeout(() => setNote(''), 3000);
    return () => clearTimeout(t);
  }, [note]);

  const finish = () => {
    const text = draft;
    setDraft(null);
    if (cancelled.current) {
      cancelled.current = false;
      return;
    }
    if (text === null || text.trim() === shown) return;
    const n = Math.round(Number(text.trim().replace(',', '.')));
    if (!text.trim() || !Number.isFinite(n)) return; // not a number: the old one stays
    const used = Math.max(min, Math.min(max, n));
    if (used !== n) setNote(n < min ? `Smallest: ${min} ${unit}` : `Largest: ${max} ${unit}`);
    if (used !== Math.round(value)) onCommit(used);
  };

  return (
    <span className="ps-num">
      <input
        type="text"
        inputMode="decimal"
        autoComplete="off"
        className={className}
        title={title}
        aria-label={title}
        value={draft ?? shown}
        onFocus={(e) => {
          fresh.current = true;
          setNote('');
          e.currentTarget.select();
        }}
        onClick={(e) => {
          // the click that opens the box selects everything, a second click places the cursor
          if (fresh.current) e.currentTarget.select();
          fresh.current = false;
        }}
        onChange={(e) => setDraft(e.target.value.replace(/[^0-9.,]/g, ''))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            cancelled.current = true;
            e.currentTarget.blur();
          }
        }}
        onBlur={finish}
        onDragStart={(e) => e.preventDefault()}
      />
      {note && <span className="ps-num-note" role="status">{note}</span>}
    </span>
  );
};
