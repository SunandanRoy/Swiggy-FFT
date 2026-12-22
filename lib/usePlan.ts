'use client';
import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react';
import { foodEveryNightCost, foodExclusion, itemExclusion, solve } from './solver';
import { useStore } from './store';
import { priceLocalBasket } from './swiggy/adapters';
import { orderKey, useOp, useSwiggy } from './swiggyContext';
import type { FoodNight, Order, Plan } from './types';

export function basketOrder(plan: Plan): Order | null {
  if (!plan.basket.length) return null;
  return {
    service: 'im',
    lines: plan.basket.map((l) => ({
      key: l.item.skuId ?? l.item.id, name: l.item.name, detail: l.item.listedAs, price: l.item.price, qty: l.qty,
      proteinG: (l.usableServings * l.item.proteinLow) / l.qty, spinId: l.item.spinId, skuId: l.item.skuId,
    })),
  };
}
export function nightOrder({ option: o }: FoodNight): Order {
  return {
    service: 'food', restaurantId: o.restaurantId, restaurantName: o.restaurantName,
    lines: [{ key: o.menuItemId ?? o.id, name: o.name.replace(/ × \d+$/, ''), price: o.unitPrice, qty: o.quantity, proteinG: o.proteinLow / o.quantity, menuItemId: o.menuItemId }],
  };
}

function usePlanValue() {
  const { profile, gaps, canPlan } = useStore();
  const { mode, addressId, bills, dropped } = useSwiggy();
  // Equipment, allergies and budget are applied on the device, so changing them needs no new search.
  const found = useOp('candidates', canPlan ? { addressId, diet: profile.diet, mode } : null);
  const result = useMemo(() => {
    if (!found.data) return null;
    const items = found.data.items.filter((i) => !dropped.includes(i.skuId ?? ''));
    const food = found.data.food.filter((o) => !dropped.includes(o.menuItemId ?? ''));
    const priceBasket = (t: number) => ({ ...priceLocalBasket(t), ...(mode === 'live' && { liveItemPrices: true }) });
    const plan = solve({ profile, gaps, catalog: items, food, priceBasket });
    const names = new Map<string, string>();
    for (const i of items) { const why = itemExclusion(i, profile); if (why) names.set(i.name, why); }
    for (const o of food) { const why = foodExclusion(o, profile); if (why) names.set(o.name.replace(/ × \d+$/, ''), why); }
    const order = basketOrder(plan);
    const basketBill = order ? bills[orderKey(order)] ?? null : null;
    const nights = plan.foodNights.map((n) => ({ night: n, order: nightOrder(n), bill: bills[orderKey(nightOrder(n))] ?? null }));
    const total = (basketBill?.toPay ?? plan.basketBill?.toPay ?? 0) + nights.reduce((t, n) => t + (n.bill?.toPay ?? n.night.option.bill.toPay), 0);
    return { plan, order, basketBill, nights, total, excluded: [...names].map(([name, why]) => ({ name, why })), missing: found.data.missing, everyNight: foodEveryNightCost({ profile, gaps, food }) };
  }, [found.data, profile, gaps, mode, bills, dropped]);
  return { result, busy: found.busy, error: found.error, retry: found.retry };
}
const PlanContext = createContext<ReturnType<typeof usePlanValue> | null>(null);
/** Shared, so moving between screens does not search Swiggy again. */
export function PlanProvider({ children }: { children: ReactNode }) {
  return createElement(PlanContext.Provider, { value: usePlanValue() }, children);
}
export function usePlan() {
  const p = useContext(PlanContext);
  if (!p) throw new Error('usePlan needs PlanProvider');
  return p;
}
