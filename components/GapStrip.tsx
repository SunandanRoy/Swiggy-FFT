import { grams } from '@/lib/format';
import type { MessDay } from '@/lib/mess';

export function GapStrip({ days, gaps, targetG }: { days: MessDay[]; gaps: number[]; targetG: number }) {
  const scale = Math.max(targetG, ...days.map((d) => d.proteinMid));
  return (
    <div>
      <ul className="space-y-3">
        {days.map((d, i) => (
          <li key={i} className="grid grid-cols-[2.5rem_1fr_5.75rem] items-center gap-2 text-sm">
            <span className="font-semibold">{d.label}</span>
            <span className="relative h-5 overflow-hidden rounded bg-amber-100" aria-hidden>
              <span className="absolute inset-y-0 left-0 bg-accent" style={{ width: `${(d.proteinMid / scale) * 100}%` }} />
              <span className="absolute inset-y-0 w-0.5 bg-ink" style={{ left: `calc(${(targetG / scale) * 100}% - 2px)` }} />
            </span>
            <span className={`num text-right font-semibold ${gaps[i] ? 'text-warn' : 'text-ok'}`}>
              {gaps[i] ? `${grams(gaps[i]!)} short` : 'Covered'}
            </span>
            <span className="num col-start-2 col-end-4 -mt-1 text-xs text-muted">
              {d.entered ? `Mess gives about ${grams(d.proteinMid)} of ${targetG} g` : 'No menu entered, counted as 0 g'}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}
