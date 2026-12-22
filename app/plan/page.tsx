'use client';
import Link from 'next/link';
import { Attribution } from '@/components/Attribution';
import { BudgetBar } from '@/components/BudgetBar';
import { AllergenChips, EquipmentChips } from '@/components/Chips';
import { NeedMess } from '@/components/NeedMess';
import { SourceTag } from '@/components/SourceTag';
import { TraceDrawer } from '@/components/TraceDrawer';
import { AllergenNote, BillRows, DietMark, Loading, Picture, Problem } from '@/components/ui';
import { grams, gramsUp, perGram, rupees } from '@/lib/format';
import { useStore } from '@/lib/store';
import { usePlan } from '@/lib/usePlan';
import type { BasketLine } from '@/lib/types';

function BasketItem({ line: { item, qty, usableServings }, mine }: { line: BasketLine; mine: Parameters<typeof AllergenNote>[0]['mine'] }) {
  const left = qty * item.servingsPerPack - usableServings;
  return (
    <li className="flex gap-3 py-3">
      <Picture src={item.imageUrl} name={item.name} className="size-16" />
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex justify-between gap-2 font-bold"><span>{item.name}{qty > 1 && ` × ${qty}`}</span><span>{rupees(item.price * qty)}</span></p>
        <p className="text-sm text-muted">{usableServings} servings of {item.serving}, up to {item.maxPerDay} a day: {grams(usableServings * item.proteinLow)} protein</p>
        <p className="flex flex-wrap items-center gap-2"><DietMark diet={item.diet} /><SourceTag source={item.source} /><AllergenNote allergens={item.allergens} mine={mine} />{left > 0 && <span className="text-xs text-muted">{left} {left === 1 ? 'serving' : 'servings'} not counted</span>}</p>
        {item.listedAs && item.listedAs !== item.name && <p className="text-xs text-muted">On Instamart: {item.listedAs}</p>}
        {item.note && <p className="text-xs text-muted">{item.note}</p>}
      </div>
    </li>
  );
}
export default function PlanPage() {
  const { profile, mess, canPlan } = useStore();
  const { result, busy, error, retry } = usePlan();
  if (!canPlan) return <NeedMess />;
  if (error) return <Problem error={error} retry={retry} />;
  if (!result) return <Loading>Checking prices and working out your plan…</Loading>;
  const { plan, basketBill, nights, total, excluded, missing, everyNight } = result;
  const hasOrder = plan.basket.length > 0 || nights.length > 0;
  const over = total > Math.max(0, profile.monthlyBudget - profile.spentThisMonth);
  if (plan.gapG === 0) return <section className="card"><h1 className="h1">Your mess covers this week</h1><p className="mt-1 text-muted">Every day reaches your {profile.targetG} g target, so there is nothing to buy.</p></section>;
  const stat = (label: string, value: string, tone = '') => <div><dt className="text-xs text-muted">{label}</dt><dd className={`text-xl font-extrabold ${tone}`}>{value}</dd></div>;
  return (
    <>
      <h1 className="h1">You need {gramsUp(plan.gapG)} more this week</h1>
      <section className="card" aria-live="polite" aria-busy={busy}>
        <p className={`mb-3 font-bold ${plan.feasible ? 'text-ok' : 'text-bad'}`}>
          {plan.feasible ? 'This is the cheapest plan that closes the gap.'
            : hasOrder ? `Nothing closes the whole gap within your limits. This gets closest and leaves you ${gramsUp(plan.shortfallG)} short.`
            : `Nothing fits your budget and filters, so you stay ${gramsUp(plan.shortfallG)} short.`}
        </p>
        <dl className="grid grid-cols-3 gap-x-3 gap-y-3">
          {stat('Total', rupees(total))}{stat('Per gram', plan.proteinG > 0 ? perGram(total, plan.proteinG) : 'n/a')}{stat('Protein', grams(plan.proteinG))}
          {stat('Pay today', rupees(basketBill?.toPay ?? plan.basketBill?.toPay ?? 0))}{stat('Shortfall', plan.feasible ? '0 g' : gramsUp(plan.shortfallG), plan.feasible ? '' : 'text-bad')}{stat('Orders', String(nights.length + (plan.basket.length ? 1 : 0)))}
        </dl>
        {everyNight !== null && plan.feasible && everyNight > total && <p className="mt-3 border-t border-rule pt-3 text-sm">Food every night would cost {rupees(everyNight)}. You save <b>{rupees(everyNight - total)}</b>.</p>}
        {over && hasOrder && <p role="alert" className="mt-3 text-sm font-bold text-bad">Swiggy’s bill is more than your remaining budget.</p>}
      </section>
      <section className="card space-y-4"><EquipmentChips /><AllergenChips /></section>
      {plan.basketBill && (
        <section className="card">
          <h2 className="h2">Instamart basket</h2><Attribution service="instamart" />
          <ul className="divide-y divide-rule">{plan.basket.map((l) => <BasketItem key={l.item.id} line={l} mine={profile.allergens} />)}</ul>
          <BillRows bill={plan.basketBill} live={basketBill} />
        </section>
      )}
      {nights.map(({ night, bill }) => (
        <section key={night.day} className="card">
          <h2 className="h2">{mess.days[night.day]!.label} night, Food</h2><Attribution service="food" />
          <div className="flex gap-3 py-3">
            <Picture src={night.option.imageUrl} name={night.option.name} className="size-16" />
            <div className="space-y-1"><p className="font-bold">{night.option.name}</p><p className="text-sm text-muted">{night.option.restaurantName}, {grams(night.option.proteinLow)} protein</p>
              <p className="flex flex-wrap gap-2"><DietMark diet={night.option.diet} /><SourceTag source={night.option.source} /><AllergenNote allergens={night.option.allergens} mine={profile.allergens} /></p></div>
          </div>
          <BillRows bill={night.option.bill} live={bill} />
        </section>
      ))}
      <BudgetBar spent={profile.spentThisMonth} budget={profile.monthlyBudget} planned={total} />
      {(excluded.length > 0 || missing.length > 0) && (
        <details className="card text-sm"><summary className="font-bold">Left out for you ({excluded.length + missing.length})</summary>
          <ul className="mt-2 space-y-1">{excluded.map((x) => <li key={x.name}>{x.name}: <span className="text-muted">{x.why}</span></li>)}{missing.map((n) => <li key={n}>{n}: <span className="text-muted">no sure match in stock</span></li>)}</ul></details>
      )}
      <TraceDrawer />
      {hasOrder && <Link href="/confirm" className="btn">Review plan</Link>}
    </>
  );
}
