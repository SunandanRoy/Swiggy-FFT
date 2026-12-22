'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { rupees } from '@/lib/format';
import { useStore } from '@/lib/store';
import { HAS_SAMPLE_DATA } from '@/lib/swiggy/adapters';
import { useSwiggy } from '@/lib/swiggyContext';

const icon = (d: string) => <svg aria-hidden viewBox="0 0 24 24" className="size-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d={d} /></svg>;
const TABS = [
  ['/', 'Plan', icon('M4 19V9m5 10V5m5 14v-7m5 7V8')],
  ['/food', 'Food', icon('M6 3v7a2 2 0 0 0 4 0V3M8 12v9M17 3c-2 1-3 4-3 7h3m0-7v18')],
  ['/instamart', 'Instamart', icon('M5 8h14l-1 12H6L5 8Zm4 0V6a3 3 0 0 1 6 0v2')],
  ['/out', 'Go out', icon('M4 8h16v3a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V8Zm10 0v10')],
  ['/orders', 'Orders', icon('M6 3h12v18l-3-2-3 2-3-2-3 2V3Zm3 5h6m-6 4h6')],
] as const;
const PLAN_PATHS = ['/', '/setup', '/mess', '/plan', '/confirm'];

export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { ready } = useStore();
  const s = useSwiggy();
  const live = s.mode === 'live';
  const lines = [...(s.cart.im?.lines ?? []), ...(s.cart.food?.lines ?? [])];
  const count = lines.reduce((t, l) => t + l.qty, 0);
  return (
    <div className="mx-auto min-h-dvh max-w-[430px] bg-paper pb-36">
      <header className="sticky top-0 z-20 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center justify-between gap-3">
          <Link href="/account" className="min-w-0">
            <span className="flex items-center gap-1 text-lg font-extrabold leading-tight"><span aria-hidden className="text-accent">●</span>{s.addressLabel}<span aria-hidden className="text-sm">▾</span></span>
            <span className="block text-xs text-muted">MacroCFO, protein on a budget</span>
          </Link>
          <Link href="/account" className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-extrabold text-white ${live ? 'bg-ok' : 'bg-ink'}`}>{live ? 'LIVE' : 'SIMULATED'}</Link>
        </div>
      </header>
      {(live || HAS_SAMPLE_DATA) && <p className="bg-amber-100 px-4 py-1.5 text-center text-xs font-bold text-warn">{live ? 'Live prices. Fees are samples until you get the exact bill.' : 'SAMPLE DATA: not Swiggy prices'}</p>}
      {ready && s.ready ? <main className="space-y-4 px-4 pt-4">{children}</main> : <p className="p-4 text-muted">Loading…</p>}
      <footer className="space-y-1 px-4 pt-6 text-xs text-muted">
        <p>Estimates, not medical advice. Check pack labels for allergens.</p>
        <p>If you have a kidney or other health condition, ask a doctor before changing protein intake.</p>
        <p>MacroCFO is an independent student prototype, not a Swiggy app.</p>
      </footer>
      <div className="fixed inset-x-0 bottom-0 z-20 mx-auto max-w-[430px]">
        {count > 0 && path !== '/cart' && (
          <Link href="/cart" className="mx-3 mb-2 flex items-center justify-between rounded-2xl bg-ok px-4 py-3 font-extrabold text-white shadow-lg">
            <span>{count} {count === 1 ? 'item' : 'items'}, {rupees(lines.reduce((t, l) => t + l.qty * l.price, 0))}</span><span>View cart</span>
          </Link>
        )}
        <nav aria-label="Main" className="grid grid-cols-5 border-t border-rule bg-white pb-[env(safe-area-inset-bottom)]">
          {TABS.map(([href, label, svg]) => {
            const on = href === '/' ? PLAN_PATHS.includes(path) : path === href;
            return <Link key={href} href={href} aria-current={on ? 'page' : undefined} className={`flex flex-col items-center gap-0.5 py-2 text-xs font-bold ${on ? 'text-accent-ink' : 'text-muted'}`}>{svg}{label}</Link>;
          })}
        </nav>
      </div>
    </div>
  );
}
