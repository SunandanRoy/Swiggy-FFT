'use client';
import { useState, type ReactNode } from 'react';
import { grams, perGram, rupees } from '@/lib/format';
import { INSTAMART_MIN, FOOD_CART_CAP } from '@/lib/solver';
import { priceLocalBasket, priceLocalFood } from '@/lib/swiggy/adapters';
import { lineId, orderKey, useSwiggy } from '@/lib/swiggyContext';
import type { Order } from '@/lib/types';
import { Attribution } from './Attribution';
import { BillRows } from './ui';

/** One Swiggy order: its lines, bill, and the two consented cart actions. It cannot order or pay. */
export function OrderCard({ order, title, inPlan, children }: { order: Order; title: string; inPlan?: boolean; children?: ReactNode }) {
  const { mode, addressId, run, bills, saveBill, drop } = useSwiggy();
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; good: boolean } | null>(null);
  const key = orderKey(order);
  const live = bills[key] ?? null;
  const im = order.service === 'im';
  const itemTotal = order.lines.reduce((t, l) => t + l.price * l.qty, 0);
  const protein = order.lines.every((l) => l.proteinG === null) ? null : order.lines.reduce((t, l) => t + (l.proteinG ?? 0) * l.qty, 0);
  const estimate = { ...(im ? priceLocalBasket(itemTotal) : priceLocalFood(itemTotal)), ...(mode === 'live' && { liveItemPrices: true }) };
  const blocked = im && itemTotal < INSTAMART_MIN ? `Instamart needs at least ${rupees(INSTAMART_MIN)} of items. Add ${rupees(INSTAMART_MIN - itemTotal)} more.`
    : !im && (live?.toPay ?? estimate.toPay) > FOOD_CART_CAP ? `Swiggy limits Food orders here to ${rupees(FOOD_CART_CAP)}.` : null;

  async function price(keep: boolean) {
    setBusy(true); setMessage(null); drop([], '');
    try {
      const r = await run('price', {
        service: order.service, consent, keep, addressId, restaurantId: order.restaurantId, restaurantName: order.restaurantName,
        lines: order.lines.map((l) => ({ spinId: l.spinId, skuId: l.skuId, menuItemId: l.menuItemId, quantity: l.qty })),
      });
      if (r.bill) saveBill(key, r.bill);
      const gone = order.lines.filter((l) => r.unavailable.includes(im ? l.spinId ?? '' : l.menuItemId ?? ''));
      const left = r.kept || r.cleared ? '' : ' Your Swiggy cart was not cleared, so check it in the app.';
      if (gone.length) {
        const text = `Not available in this quantity: ${gone.map((l) => l.name).join(', ')}.`;
        if (inPlan) drop(gone.map(lineId), `${text} The plan now uses something else.${left}`);
        else setMessage({ good: false, text: `${text} Remove it or lower the quantity.${left}` });
      } else if (r.kept) {
        setMessage({ good: true, text: mode === 'live' ? 'It’s in your Swiggy cart. Open the Swiggy app to check it and order.' : 'In live mode this would now be in your Swiggy cart. Nothing was sent.' });
      } else if (left) setMessage({ good: false, text: left.trim() });
    } catch (e) { setMessage({ good: false, text: e instanceof Error ? e.message : 'Something went wrong.' }); }
    setBusy(false); setConsent(false);
  }

  return (
    <section className="card space-y-3">
      <div><h2 className="h2">{title}</h2>{order.restaurantName && <p className="text-sm text-muted">{order.restaurantName}</p>}<Attribution service={im ? 'instamart' : 'food'} /></div>
      {children ?? (
        <ul className="space-y-2">
          {order.lines.map((l) => <li key={l.key} className="flex justify-between gap-3 font-semibold"><span>{l.name}<span className="text-muted"> × {l.qty}</span>{l.detail && l.detail !== l.name && <span className="block text-xs font-normal text-muted">{l.detail}</span>}</span><span>{rupees(l.price * l.qty)}</span></li>)}
        </ul>
      )}
      <BillRows bill={estimate} live={live} />
      {protein !== null && <p className="flex justify-between text-sm"><span className="text-muted">Protein you can use</span><span className="font-bold">{grams(protein)}{protein > 0 && `, ${perGram(live?.toPay ?? estimate.toPay, protein)} per gram`}</span></p>}
      {blocked ? <p className="rounded-xl bg-amber-50 p-3 text-sm font-bold text-warn">{blocked}</p> : (
        <div className="space-y-3 rounded-xl bg-paper p-3">
          <label className="flex gap-3 text-sm">
            <input type="checkbox" className="mt-0.5 size-5 shrink-0 accent-accent" checked={consent} disabled={busy} onChange={(e) => setConsent(e.target.checked)} />
            <span>This uses {mode === 'live' ? 'your live' : 'a simulated'} {im ? 'Instamart' : 'Food'} cart, which has to be empty first. MacroCFO never orders or pays.</span>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <button type="button" className="btn-quiet !px-2" disabled={!consent || busy} onClick={() => price(false)}>Get exact bill</button>
            <button type="button" className="btn-quiet !border-accent !px-2 !text-accent-ink disabled:!border-rule disabled:!text-muted" disabled={!consent || busy} onClick={() => price(true)}>Send to Swiggy</button>
          </div>
          {busy && <p role="status" className="text-sm">Checking with Swiggy…</p>}
        </div>
      )}
      {message && <p role="status" className={`text-sm font-bold ${message.good ? 'text-ok' : 'text-bad'}`}>{message.text}</p>}
    </section>
  );
}
