'use client';
import Link from 'next/link';
import { OrderCard } from '@/components/OrderCard';
import { Stepper } from '@/components/ui';
import { rupees } from '@/lib/format';
import { orderKey, useSwiggy } from '@/lib/swiggyContext';

export default function Cart() {
  const { cart, addLine, clearOrder } = useSwiggy();
  const orders = [cart.im, cart.food].filter((o) => o !== null);
  if (!orders.length) return <section className="card space-y-3"><h1 className="h1">Your cart is empty</h1><p className="text-muted">Add groceries or a meal, or follow your weekly plan.</p><Link href="/instamart" className="btn">Browse Instamart</Link></section>;
  return (
    <>
      <h1 className="h1">Your cart</h1>
      {orders.map((o) => (
        <OrderCard key={orderKey(o)} order={o} title={o.service === 'im' ? 'Instamart' : 'Food'}>
          <ul className="space-y-3">{o.lines.map((l) => (
            <li key={l.key} className="flex items-center justify-between gap-3"><span className="font-bold">{l.name}<span className="block text-sm font-normal text-muted">{[l.detail, rupees(l.price * l.qty)].filter(Boolean).join(', ')}</span></span>
              <Stepper qty={l.qty} name={l.name} onChange={(d) => addLine(o, l, d)} /></li>
          ))}</ul>
          <button type="button" className="text-sm font-bold text-muted underline" onClick={() => clearOrder(o.service)}>Remove all</button>
        </OrderCard>
      ))}
    </>
  );
}
