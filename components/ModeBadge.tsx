'use client';
import { useLive } from '@/lib/live';
export function ModeBadge() {
  const live = useLive().items !== null;
  return <span className={`rounded-md px-2 py-1 text-xs font-bold tracking-wide text-white ${live ? 'bg-ok' : 'bg-ink'}`}>{live ? 'LIVE' : 'SIMULATED'}</span>;
}
