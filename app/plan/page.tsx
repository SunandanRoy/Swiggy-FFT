'use client';
import Link from 'next/link';
import { BudgetBar } from '@/components/BudgetBar';
import { AllergenChips, EquipmentChips } from '@/components/Chips';
import { NeedMess } from '@/components/NeedMess';
import { BasketCard, FoodNightCard } from '@/components/PlanCard';
import { TraceDrawer } from '@/components/TraceDrawer';
import { grams, gramsUp, rupees } from '@/lib/format';
import { useStore } from '@/lib/store';
import { usePlan } from '@/lib/usePlan';

export default function PlanPage() {
  const { profile, mess, canPlan } = useStore();
  const result = usePlan();
  if (!canPlan) return <NeedMess />;
  if (!result) return <p className="text-muted">Working out your plan…</p>;
  const { plan, excluded, everyNight, trace } = result;
  const hasOrder = plan.basket.length > 0 || plan.foodNights.length > 0;
  const leftover = plan.basket.reduce((a, l) => a + l.qty * l.item.servingsPerPack - l.usableServings, 0);
  const budgetBar = <BudgetBar spent={profile.spentThisMonth} budget={profile.monthlyBudget} planned={plan.total} />;

  if (plan.gapG === 0) return (
    <>
      {budgetBar}
      <section className="card">
        <h1 className="text-2xl font-extrabold tracking-tight">Your mess covers this week</h1>
        <p className="mt-1 text-muted">Every day reaches your {profile.targetG} g target, so there is nothing to buy.</p>
      </section>
    </>
  );
  const stat = (label: string, value: string, tone = '') => (
    <div><dt className="text-xs text-muted">{label}</dt><dd className={`num text-xl font-bold ${tone}`}>{value}</dd></div>
  );
  return (
    <>
      <h1 className="text-2xl font-extrabold tracking-tight">You need {gramsUp(plan.gapG)} more this week</h1>
      <section className="card" aria-live="polite">
        <p className={`mb-3 font-semibold ${plan.feasible ? 'text-ok' : 'text-bad'}`}>
          {plan.feasible ? 'This is the cheapest plan that closes the gap.'
            : hasOrder ? `Nothing closes the whole gap within your limits. This gets closest and leaves you ${gramsUp(plan.shortfallG)} short.`
            : `Nothing fits your budget and filters, so you stay ${gramsUp(plan.shortfallG)} short.`}
        </p>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3">
          {stat('Total', rupees(plan.total))}
          {stat('Cost per gram', plan.rupeesPerGram === null ? 'n/a' : rupees(plan.rupeesPerGram))}
          {stat('Protein bought', grams(plan.proteinG))}
          {stat('Shortfall', plan.feasible ? '0 g' : gramsUp(plan.shortfallG), plan.feasible ? '' : 'text-bad')}
          {stat('Pay today', rupees(plan.basketBill?.toPay ?? 0))}
          {stat('Servings not counted', String(leftover))}
        </dl>
        {everyNight !== null && plan.feasible && everyNight > plan.total && (
          <p className="num mt-3 border-t border-rule pt-3 text-sm">Food every night would cost {rupees(everyNight)}.</p>
        )}
      </section>
      {budgetBar}
      <section className="card space-y-4"><EquipmentChips /><AllergenChips /></section>
      {plan.basketBill && <BasketCard lines={plan.basket} bill={plan.basketBill} />}
      {plan.foodNights.map((n) => <FoodNightCard key={n.day} night={n} dayLabel={mess.days[n.day]!.label} />)}
      {excluded.length > 0 && (
        <details className="card text-sm">
          <summary className="cursor-pointer font-semibold">Left out for you ({excluded.length})</summary>
          <ul className="mt-2 space-y-1">{excluded.map((x) => <li key={x.name}>{x.name}: <span className="text-muted">{x.why}</span></li>)}</ul>
        </details>
      )}
      <TraceDrawer entries={trace} />
      {hasOrder && <Link href="/confirm" className="btn">Review plan</Link>}
    </>
  );
}
