'use client';
import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { perGram, rupees } from '@/lib/format';
import { SignInNeeded, useSwiggy } from '@/lib/swiggyContext';
import type { Allergen, Bill, Diet, LiveBill } from '@/lib/types';

const PICTURES: [RegExp, string][] = [
  [/egg|anda/i, '🥚'], [/chicken/i, '🍗'], [/paneer|cheese/i, '🧀'], [/milk/i, '🥛'], [/curd|dahi/i, '🥣'], [/peanut/i, '🥜'], [/rice|biryani/i, '🍚'],
  [/roti|phulka|bread/i, '🫓'], [/dal|rajma|chole|sambar|curry/i, '🍛'], [/chana|soya|sattu/i, '🫘'], [/oat|poha|upma|idli/i, '🥣'], [/cafe/i, '☕'], [/mic|gig|music|comedy/i, '🎤'],
];
/** Swiggy's photo in live mode, a neutral picture for sample data. */
export function Picture({ src, name, className = 'size-28' }: { src?: string; name: string; className?: string }) {
  const [broken, setBroken] = useState<string>();
  return (
    <span className={`relative block shrink-0 overflow-hidden rounded-2xl bg-tint ${className}`}>
      <span aria-hidden className="absolute inset-0 grid place-items-center text-4xl">{PICTURES.find(([re]) => re.test(name))?.[1] ?? '🍽️'}</span>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src && src !== broken && <img src={src} alt="" loading="lazy" onError={() => setBroken(src)} referrerPolicy="no-referrer" className="absolute inset-0 size-full object-cover" />}
    </span>
  );
}
export function DietMark({ diet }: { diet: Diet }) {
  const [label, color] = diet === 'veg' ? ['Veg', 'border-ok text-ok'] : diet === 'egg' ? ['Contains egg', 'border-warn text-warn'] : ['Non-veg', 'border-bad text-bad'];
  return <span role="img" aria-label={label} title={label} className={`inline-grid size-4 shrink-0 place-items-center rounded border-2 ${color}`}><span className="size-1.5 rounded-full bg-current" /></span>;
}
export function Rating({ value, count }: { value?: number | string; count?: string }) {
  if (!value) return null;
  return <span className="inline-flex items-center gap-1 text-sm font-bold"><span aria-hidden className="grid size-4.5 place-items-center rounded-full bg-ok text-[10px] text-white">★</span>{value}{count && <span className="font-medium text-muted">({count})</span>}</span>;
}
export function Protein({ g, price }: { g: number | null; price: number }) {
  if (g === null) return <span className="text-xs text-muted">No protein figure</span>;
  return <span className="rounded-md bg-green-50 px-1.5 py-0.5 text-xs font-bold text-ok" title="Low-end estimate">about {Math.round(g)} g protein{g > 0 && `, ${perGram(price, g)}/g`}</span>;
}
export function AllergenNote({ allergens, mine }: { allergens: Allergen[] | 'unknown'; mine: Allergen[] }) {
  if (allergens === 'unknown') return mine.length ? <span className="text-xs font-bold text-bad">Allergens not known</span> : null;
  if (!allergens.length) return null;
  const hit = allergens.some((a) => mine.includes(a));
  return <span className={`text-xs ${hit ? 'font-bold text-bad' : 'text-muted'}`}>Contains {allergens.join(', ')}</span>;
}
export function Stepper({ qty, name, disabled, onChange }: { qty: number; name: string; disabled?: string; onChange: (delta: number) => void }) {
  const box = 'h-10 w-26 rounded-xl border border-rule bg-white font-extrabold text-ok shadow-md';
  if (disabled) return <span className={`${box} grid place-items-center px-1 text-center text-xs leading-tight !text-muted`}>{disabled}</span>;
  if (!qty) return <button type="button" className={box} aria-label={`Add ${name}`} onClick={() => onChange(1)}>ADD</button>;
  return (
    <span className={`${box} grid grid-cols-3 items-center text-center`}>
      <button type="button" className="h-full" aria-label={`Remove one ${name}`} onClick={() => onChange(-1)}>−</button>
      <span aria-live="polite">{qty}</span>
      <button type="button" className="h-full disabled:text-rule" disabled={qty >= 5} aria-label={`Add one more ${name}`} onClick={() => onChange(1)}>+</button>
    </span>
  );
}
export function SearchBox({ placeholder, value, onSearch }: { placeholder: string; value: string; onSearch: (q: string) => void }) {
  return (
    <form role="search" className="relative" onSubmit={(e) => { e.preventDefault(); const q = String(new FormData(e.currentTarget).get('q') ?? '').trim(); if (q) onSearch(q); }}>
      <input key={value} name="q" type="search" defaultValue={value} aria-label={placeholder} placeholder={placeholder} className="field !rounded-2xl pr-20 shadow-sm" enterKeyHint="search" />
      <button type="submit" className="absolute inset-y-0 right-0 px-4 text-sm font-extrabold text-accent-ink">Search</button>
    </form>
  );
}
export function Pills({ options, value, onPick, label }: { options: { id: string; label: string }[]; value: string; onPick: (id: string) => void; label: string }) {
  return (
    <div className="rail" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onPick(o.id)}
          className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-bold ${value === o.id ? 'border-ink bg-ink text-white' : 'border-rule bg-white'}`}>{o.label}</button>
      ))}
    </div>
  );
}
export function Loading({ children }: { children: ReactNode }) {
  return <div role="status" className="space-y-3"><p className="text-sm text-muted">{children}</p>{[0, 1, 2].map((i) => <div key={i} className="h-28 animate-pulse rounded-2xl bg-white motion-reduce:animate-none" />)}</div>;
}
/** Live errors stay visible. The app never swaps in sample data on its own. */
export function Problem({ error, retry }: { error: Error; retry: () => void }) {
  const { goSim } = useSwiggy();
  const signIn = error instanceof SignInNeeded;
  return (
    <section role="alert" className="card space-y-3">
      <p className="font-bold">{signIn ? 'Your Swiggy sign-in has ended.' : error.message}</p>
      <div className="flex gap-2">
        {signIn ? <Link href="/account" className="btn-quiet">Sign in again</Link> : <button type="button" className="btn-quiet" onClick={retry}>Try again</button>}
        <button type="button" className="btn-quiet" onClick={goSim}>Use sample data</button>
      </div>
    </section>
  );
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="card text-muted">{children}</p>;

const STATUS = { SAMPLE: 'Sample data, not Swiggy prices', CAPTURED: 'Captured from a Swiggy cart', LIVE: 'Live from your Swiggy cart' };
export function BillRows({ bill, live }: { bill: Bill; live: LiveBill | null }) {
  const lines = live?.lines ?? [
    { label: 'Item total', value: rupees(bill.itemTotal) }, { label: 'Discount', value: bill.discount ? `−${rupees(bill.discount)}` : rupees(0) },
    ...bill.fees.map((f) => ({ label: f.label, value: rupees(f.amount) })), { label: 'Taxes', value: rupees(bill.taxes) },
  ];
  const mode = live?.mode ?? bill.mode;
  const at = live?.priceAsOf ?? bill.priceAsOf;
  return (
    <div className="border-t border-dashed border-rule pt-3">
      <dl className="space-y-1.5 text-sm">
        {lines.map((l, i) => <div key={i} className="flex justify-between gap-3"><dt className="text-muted">{l.label}</dt><dd>{l.value}</dd></div>)}
        <div className="flex justify-between border-t border-rule pt-2 text-base font-extrabold"><dt>{live?.toPayLabel ?? 'To pay'}</dt><dd>{rupees(live?.toPay ?? bill.toPay)}</dd></div>
      </dl>
      <p className={`mt-1 text-xs font-bold ${mode === 'LIVE' ? 'text-ok' : 'text-warn'}`}>
        {!live && bill.liveItemPrices ? `Live item prices, ${bill.mode === 'SAMPLE' ? 'sample' : 'captured'} fees` : STATUS[mode]}
        {mode !== 'SAMPLE' && at && `, ${new Date(at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}. May have changed`}
      </p>
    </div>
  );
}
