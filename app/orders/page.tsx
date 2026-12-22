'use client';
import { useEffect, useState } from 'react';
import { Attribution } from '@/components/Attribution';
import { BudgetBar } from '@/components/BudgetBar';
import { TraceDrawer } from '@/components/TraceDrawer';
import { Empty, Loading, Problem } from '@/components/ui';
import { rupees } from '@/lib/format';
import { useStore } from '@/lib/store';
import { useOp, useSwiggy } from '@/lib/swiggyContext';
import type { PastOrder } from '@/lib/types';

function Tracking({ order }: { order: PastOrder }) {
  const { addressId, mode } = useSwiggy();
  const { data, error, retry } = useOp('track', { orderId: order.id, service: order.service, addressId, mode });
  const live = data && !data.done && !data.cancelled && !data.unavailable;
  const wait = data?.pollSec ?? 30;
  useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => { if (document.visibilityState === 'visible') retry(); }, wait * 1000);
    return () => clearTimeout(t);
  }, [data, live, wait]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="rounded-2xl bg-ink p-4 text-white" aria-live="polite">
      <p className="text-sm">{order.from}</p>
      <p className="text-2xl font-extrabold">{data?.cancelled ? 'Cancelled' : data?.done ? 'Delivered' : data?.eta ?? 'On its way'}</p>
      <p className="text-sm">{error ? error.message : data?.status ?? 'Getting the latest status…'}</p>
    </section>
  );
}
function Details({ id }: { id: string }) {
  const { mode } = useSwiggy();
  const { data, busy, error } = useOp('orderDetails', { orderId: id, mode });
  if (busy) return <p className="text-sm text-muted">Loading…</p>;
  if (error) return <p className="text-sm text-bad">{error.message}</p>;
  return <dl className="space-y-1 text-sm">{data?.lines.map((l, i) => <div key={i} className="flex justify-between gap-3"><dt className="text-muted">{l.label}</dt><dd>{l.value}</dd></div>)}</dl>;
}
export default function Orders() {
  const { profile, setProfile } = useStore();
  const { addressId, mode } = useSwiggy();
  const { data, busy, error, retry } = useOp('orders', { addressId, mode });
  const [openId, setOpenId] = useState('');
  if (error) return <Problem error={error} retry={retry} />;
  if (busy || !data) return <Loading>Reading your orders…</Loading>;
  const month = data.orders.filter((o) => o.thisMonth && !o.cancelled && o.total !== null);
  const spent = Math.round(month.reduce((t, o) => t + o.total!, 0));
  const unclear = data.orders.filter((o) => !o.cancelled && (o.thisMonth === null || o.total === null)).length;
  const fees = data.orders.filter((o) => o.thisMonth && !o.cancelled && o.fees !== null).reduce((t, o) => t + o.fees!, 0);
  return (
    <>
      <h1 className="h1">Orders and spending</h1>
      {data.orders.filter((o) => o.active).map((o) => <Tracking key={o.id} order={o} />)}
      <section className="card space-y-2">
        <h2 className="h2">{rupees(spent)} on Swiggy this month</h2>
        <p className="text-sm text-muted">{month.length} orders{fees > 0 && `, including ${rupees(fees)} in Instamart delivery and packing fees`}. Swiggy shares your last 15 Food orders and about 15 days of Instamart, so this can be low.{unclear > 0 && ` ${unclear} orders had no readable date or total.`}</p>
        {spent === profile.spentThisMonth ? <p className="text-sm font-bold text-ok">Used in your budget.</p> : <button type="button" className="btn-quiet w-full" onClick={() => setProfile({ spentThisMonth: spent })}>Use {rupees(spent)} as spent so far</button>}
      </section>
      <BudgetBar spent={profile.spentThisMonth} budget={profile.monthlyBudget} />
      {!data.orders.length && <Empty>No recent orders.</Empty>}
      {(['food', 'im'] as const).map((s) => {
        const list = data.orders.filter((o) => o.service === s);
        return list.length > 0 && <section key={s} className="card"><h2 className="h2">{s === 'food' ? 'Food' : 'Instamart'}</h2><Attribution service={s === 'food' ? 'food' : 'instamart'} />
          <ul className="divide-y divide-rule">{list.map((o) => <li key={o.id} className="space-y-1 py-3"><p className="flex justify-between gap-3 font-bold"><span>{o.from}</span><span>{o.total === null ? '' : rupees(o.total)}</span></p><p className="text-sm text-muted">{o.items}</p><p className="text-xs text-muted">{o.status}{o.when && `, ${Number.isNaN(Date.parse(o.when)) ? o.when : new Date(o.when).toLocaleDateString('en-IN', { dateStyle: 'medium' })}`}</p>
            {s === 'food' && (openId === o.id ? <Details id={o.id} /> : <button type="button" className="min-h-8 text-sm font-bold text-accent-ink" onClick={() => setOpenId(o.id)}>See the bill</button>)}</li>)}</ul></section>;
      })}
      <TraceDrawer />
    </>
  );
}
