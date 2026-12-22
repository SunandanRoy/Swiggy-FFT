import { grams, rupees } from '@/lib/format';
import type { BasketLine, Bill, FoodNight, LiveBill } from '@/lib/types';
import { Attribution } from './Attribution';
import { BillTable, LiveBillTable } from './BillTable';
import { SourceTag } from './SourceTag';

export function BasketCard({ lines, bill, live }: { lines: BasketLine[]; bill: Bill; live?: LiveBill | null }) {
  const protein = lines.reduce((a, l) => a + l.usableServings * l.item.proteinLow, 0);
  return (
    <section className="card">
      <h2 className="text-lg font-bold">Instamart basket</h2>
      <Attribution service="instamart" />
      <ul className="mt-2 divide-y divide-rule">
        {lines.map(({ item, qty, usableServings }) => {
          const left = qty * item.servingsPerPack - usableServings;
          return (
            <li key={item.id} className="py-3">
              <div className="flex justify-between gap-3 font-semibold">
                <span>{item.name}{qty > 1 && ` × ${qty}`}</span><span className="num">{rupees(item.price * qty)}</span>
              </div>
              <p className="num mt-1 text-sm text-muted">
                {usableServings} servings of {item.serving}, up to {item.maxPerDay} a day: {grams(usableServings * item.proteinLow)} protein
              </p>
              <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                <SourceTag source={item.source} />
                {item.allergens.length > 0 && <span>Contains {item.allergens.join(', ')}</span>}
                {left > 0 && <span className="num">{left} {left === 1 ? 'serving' : 'servings'} not counted</span>}
              </div>
              {item.listedAs && <p className="mt-1 text-xs text-muted">On Instamart: {item.listedAs}</p>}
              {item.note && <p className="mt-1 text-xs text-muted">{item.note}</p>}
            </li>
          );
        })}
      </ul>
      {live ? <LiveBillTable bill={live} proteinG={protein} /> : <BillTable bill={bill} proteinG={protein} />}
    </section>
  );
}

export function FoodNightCard({ night, dayLabel }: { night: FoodNight; dayLabel: string }) {
  const { option } = night;
  return (
    <section className="card">
      <h2 className="text-lg font-bold">{dayLabel} night, Food</h2>
      <Attribution service="food" />
      <p className="mt-2 font-semibold">{option.name}</p>
      <p className="text-sm text-muted">{option.restaurantName}</p>
      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
        <SourceTag source={option.source} />
        {option.allergens === 'unknown' ? <span>Allergens not known</span>
          : option.allergens.length > 0 && <span>Contains {option.allergens.join(', ')}</span>}
      </div>
      <BillTable bill={option.bill} proteinG={option.proteinLow} />
    </section>
  );
}
