'use client';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { GapStrip } from '@/components/GapStrip';
import samples from '@/data/mess-samples.json';
import { grams, gramsUp } from '@/lib/format';
import { sum } from '@/lib/protein';
import { useStore } from '@/lib/store';

function UnmatchedRow({ dish, onSave }: { dish: string; onSave: (g: number) => void }) {
  const [text, setText] = useState('');
  const n = Number(text);
  const valid = text.trim() !== '' && Number.isFinite(n) && n >= 0 && n <= 100;
  return (
    <li className="space-y-2 border-t border-rule pt-3">
      <p className="font-semibold">{dish}</p>
      <div className="flex gap-2">
        <input className="field num !h-10 !w-24" inputMode="decimal" placeholder="grams" aria-label={`Protein in one serving of ${dish}, grams`}
          value={text} onChange={(e) => setText(e.target.value)} />
        <button type="button" className="btn-quiet disabled:text-muted" disabled={!valid} onClick={() => onSave(n)}>Save</button>
        <button type="button" className="btn-quiet" onClick={() => onSave(0)}>Count as zero</button>
      </div>
    </li>
  );
}

export default function Mess() {
  const { profile, messText, noMess, manual, mess, gaps, canPlan, setMess, setManual } = useStore();
  const router = useRouter();
  const started = noMess || messText.trim() !== '';
  const dishes = [...new Map(mess.days.flatMap((d) => d.dishes).map((d) => [d.dish, d])).values()];
  return (
    <>
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">What is your mess serving?</h1>
        <p className="mt-1 text-muted">One line per meal, dishes separated by commas. Add x2 for two servings.</p>
      </div>
      <section className="card space-y-3">
        <div className="flex flex-wrap gap-2">
          {samples.map((s) => (
            <button key={s.id} type="button" className="btn-quiet" onClick={() => setMess({ messText: s.text, noMess: false })}>Use sample: {s.label}</button>
          ))}
        </div>
        <textarea aria-label="Mess menu" rows={8} disabled={noMess} value={messText} onChange={(e) => setMess({ messText: e.target.value })}
          placeholder={'Mon breakfast: poha\nMon lunch: dal, rice, roti x3\nMon dinner: rajma, rice'}
          className="w-full rounded-lg border border-rule p-3 text-base leading-relaxed disabled:bg-paper disabled:text-muted" />
        <label className="flex min-h-10 items-center justify-between text-sm font-semibold">
          I don’t have a mess
          <input type="checkbox" className="size-5 accent-accent" checked={noMess} onChange={(e) => setMess({ noMess: e.target.checked })} />
        </label>
      </section>

      {mess.unplaced.length > 0 && (
        <section className="card border-warn text-sm" role="status">
          <h2 className="font-bold text-warn">Which day are these for?</h2>
          <p className="mt-1 text-muted">Start each line with a day, like “Mon lunch:”. Not counted yet:</p>
          <ul className="mt-1 list-disc pl-5">{mess.unplaced.map((l, i) => <li key={i}>{l}</li>)}</ul>
        </section>
      )}
      {mess.unmatched.length > 0 && (
        <section className="card border-warn" role="status">
          <h2 className="font-bold text-warn">We don’t know these dishes</h2>
          <p className="my-1 text-sm text-muted">Enter the protein in one serving, or count them as zero.</p>
          <ul className="mt-2 space-y-3">{mess.unmatched.map((d) => <UnmatchedRow key={d} dish={d} onSave={(g) => setManual(d, g)} />)}</ul>
        </section>
      )}
      {started && (
        <section className="card">
          <h2 className="text-lg font-bold">You are about {gramsUp(sum(gaps))} short over {profile.planDays} days</h2>
          <p className="mb-4 text-sm text-muted">The line marks your {profile.targetG} g daily target. Mess figures are estimates.</p>
          <GapStrip days={mess.days} gaps={gaps} targetG={profile.targetG} />
          {mess.ignoredDays.length > 0 && <p className="mt-3 text-sm text-muted">Outside your {profile.planDays}-day plan: {mess.ignoredDays.join(', ')}.</p>}
          {dishes.length > 0 && (
            <details className="mt-4 text-sm">
              <summary className="cursor-pointer font-semibold">Protein used for each dish</summary>
              <ul className="mt-2 space-y-1">
                {dishes.map((d) => (
                  <li key={d.dish} className="flex items-center justify-between gap-2">
                    <span>{d.dish} <span className="text-muted">({d.unit})</span></span>
                    <span className="num">{grams(d.manual ? manual[d.dish] ?? 0 : d.proteinMid / d.qty)}
                      {d.manual && <button type="button" className="ml-2 text-accent underline" onClick={() => setManual(d.dish, null)}>Change</button>}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </section>
      )}
      <button type="button" className="btn" disabled={!canPlan} onClick={() => router.push('/plan')}>See my plan</button>
      {!canPlan && <p className="text-center text-sm text-muted">{started ? 'Sort out the dishes and lines above first.' : 'Add a menu or pick a sample to continue.'}</p>}
    </>
  );
}
