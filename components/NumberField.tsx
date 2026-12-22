'use client';
import { useEffect, useState } from 'react';
/** Lets the user clear and retype; the value is committed and clamped on blur or Enter. */
export function NumberField({ label, value, min, max, unit, hint, onCommit }: {
  label: string; value: number; min: number; max: number; unit: string; hint?: string; onCommit: (n: number) => void;
}) {
  const [text, setText] = useState(String(value));
  useEffect(() => setText(String(value)), [value]);
  const commit = () => {
    const n = text.trim() === '' ? NaN : Number(text);
    const next = Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : value;
    setText(String(next));
    if (next !== value) onCommit(next);
  };
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-semibold">{label}</span>
      <span className="relative block">
        <input className="field num pr-12" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)}
          onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} />
        <span className="pointer-events-none absolute right-3 top-2.5 text-muted">{unit}</span>
      </span>
      {hint && <span className="mt-1 block text-xs text-muted">{hint}</span>}
    </label>
  );
}
