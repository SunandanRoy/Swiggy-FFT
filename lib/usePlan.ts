'use client';
import { useEffect, useMemo, useState } from 'react';
import { foodEveryNightCost, foodExclusion, itemExclusion, solve } from './solver';
import { basketKey, useLive } from './live';
import { useStore } from './store';
import { priceLocalBasket, simAdapter } from './swiggy/adapters';
import { simulatedTrace } from './trace';
import type { CatalogItem, FoodOption } from './types';

/** Candidates come through the adapter; the plan re-solves whenever an input changes. */
export function usePlan() {
  const { profile, gaps } = useStore();
  const { items: liveItems, bill: liveBill } = useLive();
  const [sim, setSim] = useState<{ items: CatalogItem[]; food: FoodOption[] } | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([simAdapter.searchProducts(''), simAdapter.searchMenu('', false)]).then(([p, m]) => {
      if (live) setSim({ items: p.map((x) => x.item), food: m.map((x) => x.option) });
    });
    return () => { live = false; };
  }, []);
  return useMemo(() => {
    if (!sim) return null;
    const found = liveItems ? { items: liveItems, food: [] as FoodOption[] } : sim;
    const priceBasket = (t: number) => ({ ...priceLocalBasket(t), ...(liveItems && { liveItemPrices: true }) });
    const plan = solve({ profile, gaps, catalog: found.items, food: found.food, priceBasket });
    const bill = liveItems && liveBill?.key === basketKey(plan.basket) ? liveBill.bill : null;
    const excluded = [...found.items.map((i) => ({ name: i.name, why: itemExclusion(i, profile) })),
      ...found.food.map((o) => ({ name: o.name, why: foodExclusion(o, profile) }))]
      .filter((x): x is { name: string; why: string } => x.why !== null);
    const usable = found.items.filter((i) => !itemExclusion(i, profile));
    const food = found.food.filter((o) => !foodExclusion(o, profile));
    return { plan, liveBill: bill, isLive: liveItems !== null, excluded, everyNight: foodEveryNightCost({ profile, gaps, food: found.food }), trace: simulatedTrace(usable, food, plan) };
  }, [sim, liveItems, liveBill, profile, gaps]);
}
