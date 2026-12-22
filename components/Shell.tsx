'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import type { ReactNode } from 'react';
import { useLive } from '@/lib/live';
import { useStore } from '@/lib/store';
import { HAS_SAMPLE_DATA } from '@/lib/swiggy/adapters';
import { ModeBadge } from './ModeBadge';

const STEPS = [['/', 'Setup'], ['/mess', 'Mess'], ['/plan', 'Plan'], ['/confirm', 'Confirm']] as const;
export function Shell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const { ready } = useStore();
  const live = useLive().items !== null;
  return (
    <div className="mx-auto min-h-dvh max-w-[430px] px-4 pb-10">
      <header className="flex items-center justify-between py-4">
        <span className="text-lg font-extrabold tracking-tight">MacroCFO</span><ModeBadge />
      </header>
      {HAS_SAMPLE_DATA && (
        <p className="mb-3 rounded-lg bg-amber-100 px-3 py-2 text-sm font-semibold text-warn">{live ? 'Live item prices. Fees are samples until you price your cart, and protein is estimated.' : 'SAMPLE DATA: not Swiggy prices'}</p>
      )}
      <nav aria-label="Steps" className="mb-5 grid grid-cols-4 gap-1 text-sm">
        {STEPS.map(([href, label]) => (
          <Link key={href} href={href} aria-current={path === href ? 'step' : undefined}
            className={`border-b-2 py-2 text-center ${path === href ? 'border-accent font-bold text-accent' : 'border-rule text-muted'}`}>{label}</Link>
        ))}
      </nav>
      {ready ? <main className="space-y-4">{children}</main> : <p className="text-muted">Loading your profile…</p>}
      <footer className="mt-6 space-y-1 text-xs text-muted">
        <p>Estimates, not medical advice. Check pack labels for allergens.</p>
        <p>If you have a kidney or other health condition, ask a doctor before changing protein intake.</p>
      </footer>
    </div>
  );
}
