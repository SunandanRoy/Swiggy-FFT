'use client';
import Link from 'next/link';
import { NeedMess } from '@/components/NeedMess';
import { OrderCard } from '@/components/OrderCard';
import { TraceDrawer } from '@/components/TraceDrawer';
import { Loading, Problem } from '@/components/ui';
import { gramsUp, rupees } from '@/lib/format';
import { useStore } from '@/lib/store';
import { orderKey, useSwiggy } from '@/lib/swiggyContext';
import { usePlan } from '@/lib/usePlan';

export default function Confirm() {
  const { mess, canPlan } = useStore();
  const { result, error, retry } = usePlan();
  const { notice } = useSwiggy();
  if (!canPlan) return <NeedMess />;
  if (error) return <Problem error={error} retry={retry} />;
  if (!result) return <Loading>Working out your plan…</Loading>;
  const { plan, order, nights, total } = result;
  const count = nights.length + (order ? 1 : 0);
  if (!count) return <section className="card space-y-3"><h1 className="h1">Nothing to order</h1><Link href="/plan" className="btn">Back to plan</Link></section>;
  return (
    <>
      <div><h1 className="h1">Check before you order</h1>
        <p className="mt-1 text-muted">{count} {count === 1 ? 'order' : 'orders'}, {rupees(total)} in total.{!plan.feasible && ` Leaves you ${gramsUp(plan.shortfallG)} short.`}</p></div>
      {notice && <p role="status" className="rounded-xl bg-amber-50 p-3 text-sm font-bold text-warn">{notice}</p>}
      {order && <OrderCard key={orderKey(order)} order={order} title="Instamart basket" inPlan />}
      {nights.map((n) => <OrderCard key={`${n.night.day}${orderKey(n.order)}`} order={n.order} title={`${mess.days[n.night.day]!.label} night, Food`} inPlan />)}
      <section className="card text-sm"><p className="font-bold">You place the order yourself, in the Swiggy app.</p><p className="mt-1 text-muted">Check pack labels for allergens. Prices and stock can change, and Swiggy shows the final bill.</p></section>
      <TraceDrawer />
    </>
  );
}
