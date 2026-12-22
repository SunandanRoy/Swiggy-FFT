import type { Bill, BillMode, FeeObservation } from './types';

const money = (n: number) => Math.round(n * 100) / 100;

/**
 * Prices a cart with the fee lines seen on the observed cart closest in value.
 * Fees are copied, not calculated: there is no guessed Swiggy fee rule here.
 */
export function billFromObservations(
  itemTotal: number,
  observations: FeeObservation[],
  priceAsOf: string | null,
  mode: BillMode,
): Bill {
  const first = observations[0];
  if (!first) throw new Error('fees.json has no observed cart for this service');
  const nearest = observations.reduce((best, o) =>
    Math.abs(o.observedAtItemTotal - itemTotal) < Math.abs(best.observedAtItemTotal - itemTotal) ? o : best, first);
  const fees = nearest.fees.map((f) => ({ ...f }));
  const toPay = money(itemTotal + fees.reduce((a, f) => a + f.amount, 0) + nearest.taxes);
  return { itemTotal: money(itemTotal), discount: 0, fees, taxes: nearest.taxes, toPay, priceAsOf, mode };
}
