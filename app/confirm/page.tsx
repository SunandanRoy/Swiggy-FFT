'use client';
import Link from 'next/link';
import { useState } from 'react';
import { NeedMess } from '@/components/NeedMess';
import { BasketCard, FoodNightCard } from '@/components/PlanCard';
import { gramsUp, rupees } from '@/lib/format';
import { useStore } from '@/lib/store';
import { usePlan } from '@/lib/usePlan';

export default function Confirm() {
  const { mess, canPlan } = useStore();
  const result = usePlan();
  const [notice, setNotice] = useState(false);
  if (!canPlan) return <NeedMess />;
  if (!result) return <p className="text-muted">Working out your plan…</p>;
  const { plan, liveBill } = result;
  const orders = plan.foodNights.length + (plan.basketBill ? 1 : 0);
  if (!orders) return (
    <section className="card space-y-3"><h1 className="text-xl font-bold">Nothing to order</h1><Link href="/plan" className="btn">Back to plan</Link></section>
  );
  return (
    <>
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Check before you order</h1>
        <p className="num mt-1 text-muted">{orders} {orders === 1 ? 'order' : 'orders'}, {rupees(liveBill?.toPay ?? plan.total)} in total.{!plan.feasible && ` Leaves you ${gramsUp(plan.shortfallG)} short.`}</p>
      </div>
      {plan.basketBill && <BasketCard lines={plan.basket} bill={plan.basketBill} live={liveBill} />}
      {plan.foodNights.map((n) => <FoodNightCard key={n.day} night={n} dayLabel={mess.days[n.day]!.label} />)}
      <section className="card text-sm">
        <p className="font-semibold">Estimates, not medical advice. Check pack labels for allergens.</p>
        <p className="mt-1 text-muted">Prices and stock can change. Swiggy shows the final bill.</p>
      </section>
      <button type="button" className="btn" onClick={() => setNotice(true)}>Open in Swiggy to order</button>
      {notice && (
        <p role="status" className="rounded-lg bg-tint p-3 text-sm font-medium text-accent">
          This is a prototype, so it stops here. Nothing was ordered. To buy these, search for them in the Swiggy app.
        </p>
      )}
    </>
  );
}
