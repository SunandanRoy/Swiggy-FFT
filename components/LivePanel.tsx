'use client';
import { useEffect, useState } from 'react';
import { basketKey, useLive } from '@/lib/live';
import { itemExclusion } from '@/lib/solver';
import { useStore } from '@/lib/store';
import { CATALOG } from '@/lib/swiggy/adapters';
import type { BasketLine } from '@/lib/types';

export function LivePanel({ lines }: { lines: BasketLine[] }) {
  const live = useLive();
  const { profile } = useStore();
  const [address, setAddress] = useState('');
  const [consent, setConsent] = useState(false);
  const [signin, setSignin] = useState<string | null>(null);
  useEffect(() => setSignin(new URLSearchParams(window.location.search).get('signin')), []);
  const key = basketKey(lines);
  useEffect(() => setConsent(false), [key]);
  const busy = live.busy !== null;
  // Every item allowed by diet and allergies, so changing equipment needs no new search.
  const ids = CATALOG.filter((i) => !itemExclusion(i, { ...profile, equipment: ['kettle', 'induction', 'microwave', 'sandwich'] })).map((i) => i.id);
  const chosen = address || (live.addresses?.length === 1 ? live.addresses[0]!.id : '');

  return (
    <section className="card space-y-3">
      <h2 className="font-bold">{live.items ? 'Live Instamart prices' : 'Use live Instamart prices'}</h2>
      {!live.items && !live.addresses && (
        <>
          <p className="text-sm text-muted">Reads prices from your Swiggy account. It can’t order or pay.</p>
          {live.signedOut || signin === 'failed'
            ? <a href="/api/auth/login" className="btn">Sign in to Swiggy</a>
            : <button type="button" className="btn-quiet" disabled={busy} onClick={live.connect}>Connect to Swiggy</button>}
          {signin === 'failed' && <p role="alert" className="text-sm font-medium text-bad">Sign-in didn’t finish. Try again.</p>}
        </>
      )}
      {live.addresses && !live.items && (live.addresses.length === 0
        ? <p className="text-sm">Add a delivery address in the Swiggy app, then try again.</p>
        : <>
            <label className="block text-sm font-semibold">Deliver to
              <select className="field mt-1 font-normal" value={chosen} onChange={(e) => setAddress(e.target.value)}>
                <option value="" disabled>Choose an address</option>
                {live.addresses.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}
              </select>
            </label>
            <button type="button" className="btn" disabled={busy || !chosen} onClick={() => live.loadPrices(chosen, ids)}>Get live prices</button>
          </>)}
      {live.items && (
        <>
          {live.missing.length > 0 && <p className="text-sm text-muted">No sure match in stock: {live.missing.join(', ')}.</p>}
          <p className="text-sm text-muted">Food orders are left out in live mode.</p>
          {lines.length > 0 && live.bill?.key !== key && (
            <div className="space-y-2 rounded-lg bg-tint p-3">
              <label className="flex gap-3 text-sm">
                <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-accent" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
                <span>This uses your live cart. MacroCFO adds these items to your empty Instamart cart, reads the bill, then removes them.</span>
              </label>
              <button type="button" className="btn" disabled={busy || !consent} onClick={() => live.priceCart(lines)}>Price with my Swiggy cart</button>
            </div>
          )}
        </>
      )}
      {live.busy && <p role="status" className="text-sm">{live.busy}</p>}
      {live.error && !live.signedOut && <p role="alert" className="text-sm font-medium text-bad">{live.error}</p>}
      {live.notice && <p role="status" className="text-sm font-medium text-warn">{live.notice}</p>}
      {(live.items || live.addresses) && (
        <div className="flex gap-2">
          {live.items && <button type="button" className="btn-quiet" disabled={busy} onClick={live.simulate}>Back to simulated</button>}
          <button type="button" className="btn-quiet" disabled={busy} onClick={live.disconnect}>Sign out of Swiggy</button>
        </div>
      )}
    </section>
  );
}
