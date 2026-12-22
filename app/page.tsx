'use client';
import Link from 'next/link';
import { Attribution } from '@/components/Attribution';
import { BudgetBar } from '@/components/BudgetBar';
import { Picture, Problem } from '@/components/ui';
import { gramsUp, rupees } from '@/lib/format';
import { sum } from '@/lib/protein';
import { useStore } from '@/lib/store';
import { usePlan } from '@/lib/usePlan';

const SHORTCUTS = [
  ['/food', 'High-protein meals', 'From restaurants near you', 'chicken curry'],
  ['/instamart', 'Protein groceries', 'Ranked by cost per gram', 'egg'],
  ['/out', 'Eat out and events', 'That fit what’s left', 'cafe'],
  ['/orders', 'Track and tally', 'Orders and monthly spend', 'milk'],
] as const;
export default function Home() {
  const { canPlan, gaps, profile } = useStore();
  const { result, error, retry } = usePlan();
  return (
    <>
      <section className="rounded-3xl bg-accent p-5 text-white">
        {canPlan ? (
          <>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight">{sum(gaps) > 0 ? `${gramsUp(sum(gaps))} of protein to go this week` : 'Your mess covers this week'}</h1>
            {result && sum(gaps) > 0 && <p className="mt-2 text-lg font-bold">{result.plan.feasible ? `Closed for ${rupees(result.total)}, the cheapest way we found.` : `Best we can do leaves you ${gramsUp(result.plan.shortfallG)} short.`}</p>}
            <Link href="/plan" className="mt-4 flex h-12 items-center justify-center rounded-xl bg-white text-lg font-extrabold text-accent-ink">See the plan</Link>
          </>
        ) : (
          <>
            <h1 className="text-3xl font-extrabold leading-tight tracking-tight">Close your protein gap for the least money</h1>
            <p className="mt-2 text-lg font-bold">Tell us about your mess, room and budget.</p>
            <Link href="/setup" className="mt-4 flex h-12 items-center justify-center rounded-xl bg-white text-lg font-extrabold text-accent-ink">Get started</Link>
          </>
        )}
      </section>
      {error && <Problem error={error} retry={retry} />}
      <BudgetBar spent={profile.spentThisMonth} budget={profile.monthlyBudget} planned={result?.total ?? 0} />
      <div className="grid grid-cols-2 gap-3">
        {SHORTCUTS.map(([href, title, text, pic]) => (
          <Link key={href} href={href} className="card flex flex-col !p-3">
            <Picture name={pic} className="mb-2 h-20 w-full" /><span className="font-extrabold leading-tight">{title}</span><span className="text-xs text-muted">{text}</span>
          </Link>
        ))}
      </div>
      <div className="flex justify-between"><Attribution service="food" /><Attribution service="instamart" /></div>
      {canPlan && <div className="grid grid-cols-2 gap-2"><Link href="/setup" className="btn-quiet">Edit profile</Link><Link href="/mess" className="btn-quiet">Edit mess menu</Link></div>}
    </>
  );
}
