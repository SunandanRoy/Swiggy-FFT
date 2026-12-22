import { budgetLevel, daysLeftInMonth, remainingBudget } from '@/lib/budget';
import { rupees } from '@/lib/format';

const STYLE = {
  green: { bar: 'bg-ok', text: 'text-ok', label: 'On track' },
  amber: { bar: 'bg-warn', text: 'text-warn', label: 'Getting tight' },
  red: { bar: 'bg-bad', text: 'text-bad', label: 'Nearly out' },
};
export function BudgetBar({ spent, budget, planned = 0 }: { spent: number; budget: number; planned?: number }) {
  const level = budgetLevel(spent, budget);
  const pct = (n: number) => (budget > 0 ? Math.min(100, (n / budget) * 100) : 100);
  const days = daysLeftInMonth(new Date());
  return (
    <section className="card" aria-label="Monthly budget">
      <div className="flex items-baseline justify-between">
        <p className="font-semibold"><span className="num text-xl">{rupees(remainingBudget(spent, budget))}</span> left</p>
        <p className={`text-sm font-semibold ${STYLE[level].text}`}>{spent > budget ? 'Over budget' : STYLE[level].label}</p>
      </div>
      <div className="relative mt-2 h-3 overflow-hidden rounded-full bg-rule">
        <div className="absolute inset-y-0 left-0 bg-accent/40" style={{ width: `${pct(spent + planned)}%` }} />
        <div className={`absolute inset-y-0 left-0 ${STYLE[level].bar}`} style={{ width: `${pct(spent)}%` }} />
      </div>
      <p className="num mt-2 text-sm text-muted">
        {rupees(spent)} of {rupees(budget)} spent{planned > 0 && `, this plan adds ${rupees(planned)}`}. {days} {days === 1 ? 'day' : 'days'} left this month.
      </p>
    </section>
  );
}
