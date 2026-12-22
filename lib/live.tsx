'use client';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import type { BasketLine, CatalogItem, LiveAddress, LiveBill, LiveCall } from './types';

interface LiveState {
  addresses: LiveAddress[] | null;
  addressId: string | null;
  /** Non-null once live prices are loaded. This is what makes the mode LIVE. */
  items: CatalogItem[] | null;
  missing: string[];
  bill: { key: string; bill: LiveBill } | null;
  trace: LiveCall[];
  busy: string | null;
  error: string | null;
  notice: string | null;
  signedOut: boolean;
}
const EMPTY: LiveState = { addresses: null, addressId: null, items: null, missing: [], bill: null, trace: [], busy: null, error: null, notice: null, signedOut: false };
export const basketKey = (lines: BasketLine[]) => lines.map((l) => `${l.item.skuId}:${l.qty}`).join('|');

interface Live extends LiveState {
  connect: () => Promise<void>;
  loadPrices: (addressId: string, itemIds: string[]) => Promise<void>;
  /** Call only from the consent button. */
  priceCart: (lines: BasketLine[]) => Promise<void>;
  simulate: () => void;
  disconnect: () => Promise<void>;
}
const Ctx = createContext<Live | null>(null);

export function LiveProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<LiveState>(EMPTY);
  const live = useMemo<Live>(() => {
    const set = (p: Partial<LiveState>) => setS((o) => ({ ...o, ...p }));
    async function call<T>(busy: string, url: string, body: unknown, done: (r: T) => Partial<LiveState> | ((o: LiveState) => Partial<LiveState>)) {
      set({ busy, error: null, notice: null });
      try {
        const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
        const r = (await res.json()) as T & { error?: string; signedOut?: boolean; trace?: LiveCall[] };
        setS((o) => {
          const base = { ...o, busy: null, trace: [...o.trace, ...(r.trace ?? [])] };
          if (!res.ok) return { ...base, error: r.error ?? 'Something went wrong.', signedOut: r.signedOut === true };
          const p = done(r);
          return { ...base, signedOut: false, ...(typeof p === 'function' ? p(base) : p) };
        });
      } catch {
        set({ busy: null, error: 'Could not reach Swiggy. Any bill on screen is from earlier and may have changed.' });
      }
    }
    return {
      ...s,
      connect: () => call<{ addresses: LiveAddress[] }>('Connecting to Swiggy…', '/api/search', { kind: 'addresses' }, (r) => ({ addresses: r.addresses })),
      loadPrices: (addressId, itemIds) => call<{ items: CatalogItem[]; missing: string[] }>('Checking Instamart prices…', '/api/search',
        { kind: 'products', addressId, itemIds }, (r) => ({ addressId, items: r.items, missing: r.missing, bill: null })),
      priceCart: (lines) => call<{ bill: LiveBill | null; cleared: boolean; unavailable: string[] }>('Pricing with your cart…', '/api/price', {
        consent: true, addressId: s.addressId, items: lines.map((l) => ({ spinId: l.item.spinId, skuId: l.item.skuId, quantity: l.qty })),
      }, (r) => (o) => {
        const gone = lines.filter((l) => r.unavailable.includes(l.item.spinId ?? '')).map((l) => l.item.name);
        const notes = [
          ...(gone.length ? [`${gone.join(', ')} not available in this quantity, so the plan was worked out again.`] : []),
          ...(r.cleared ? [] : ['Your Swiggy cart was not cleared. Open Swiggy and check it.']),
        ];
        return {
          bill: r.bill && { key: basketKey(lines), bill: r.bill }, notice: notes.join(' ') || null,
          items: o.items?.filter((i) => !r.unavailable.includes(i.spinId ?? '')) ?? null, missing: [...o.missing, ...gone],
        };
      }),
      simulate: () => setS((o) => ({ ...EMPTY, addresses: o.addresses })),
      disconnect: () => call<{ revoked: boolean }>('Signing out…', '/api/auth/logout', {}, (r) => ({
        ...EMPTY, notice: r.revoked ? 'Signed out of Swiggy.' : 'Signed out here, but Swiggy did not confirm it.',
      })),
    };
  }, [s]);
  return <Ctx.Provider value={live}>{children}</Ctx.Provider>;
}
export function useLive(): Live {
  const l = useContext(Ctx);
  if (!l) throw new Error('useLive needs LiveProvider');
  return l;
}
