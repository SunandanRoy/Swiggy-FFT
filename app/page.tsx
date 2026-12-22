'use client';
import { useRouter } from 'next/navigation';
import { AllergenChips, EquipmentChips } from '@/components/Chips';
import { NumberField } from '@/components/NumberField';
import { MAX_G_PER_KG, MIN_TARGET_G } from '@/lib/protein';
import { useStore } from '@/lib/store';
import type { Diet } from '@/lib/types';

const DIETS: [Diet, string][] = [['veg', 'Veg'], ['egg', 'Veg and egg'], ['nonveg', 'Non-veg']];
export default function Setup() {
  const { profile: p, targetAuto, setProfile, setTarget, clear } = useStore();
  const router = useRouter();
  return (
    <>
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Close this week’s protein gap for the least money</h1>
        <p className="mt-1 text-muted">Tell us about you and your room. It stays on this device.</p>
      </div>
      <section className="card space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <NumberField label="Weight" unit="kg" min={30} max={200} value={p.weightKg} onCommit={(weightKg) => setProfile({ weightKg })} />
          <NumberField label="Daily protein" unit="g" min={MIN_TARGET_G} max={Math.max(MIN_TARGET_G, Math.floor(MAX_G_PER_KG * p.weightKg))}
            value={p.targetG} onCommit={setTarget} />
        </div>
        <p className="text-xs text-muted">
          {targetAuto ? 'Set from your weight at 0.83 g per kg, the ICMR-NIN allowance for healthy adults.'
            : <>Your own target. <button type="button" className="font-semibold text-accent underline" onClick={() => setTarget(null)}>Use 0.83 g per kg</button></>}
        </p>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Diet</legend>
          <div className="grid grid-cols-3 rounded-lg border border-rule p-1">
            {DIETS.map(([d, l]) => (
              <button key={d} type="button" aria-pressed={p.diet === d} onClick={() => setProfile({ diet: d })}
                className={`min-h-10 rounded-md text-sm font-medium ${p.diet === d ? 'bg-accent text-white' : ''}`}>{l}</button>
            ))}
          </div>
        </fieldset>
        <AllergenChips />
      </section>
      <section className="card space-y-4">
        <EquipmentChips />
        <label className="flex min-h-10 items-center justify-between gap-3 text-sm font-semibold">
          I have a fridge
          <input type="checkbox" className="size-5 accent-accent" checked={p.hasFridge} onChange={(e) => setProfile({ hasFridge: e.target.checked })} />
        </label>
      </section>
      <section className="card grid grid-cols-2 gap-3">
        <NumberField label="Monthly budget" unit="₹" min={0} max={100000} value={p.monthlyBudget} onCommit={(monthlyBudget) => setProfile({ monthlyBudget })} />
        <NumberField label="Spent so far" unit="₹" min={0} max={100000} value={p.spentThisMonth} onCommit={(spentThisMonth) => setProfile({ spentThisMonth })} />
        <label className="col-span-2 block">
          <span className="mb-1 block text-sm font-semibold">Days to plan</span>
          <select className="field" value={p.planDays} onChange={(e) => setProfile({ planDays: Number(e.target.value) })}>
            {[3, 4, 5, 6, 7].map((n) => <option key={n} value={n}>{n} days</option>)}
          </select>
        </label>
      </section>
      <button type="button" className="btn" onClick={() => router.push('/mess')}>Continue</button>
      <button type="button" className="mx-auto block min-h-10 text-sm text-muted underline" onClick={clear}>Clear my data</button>
    </>
  );
}
