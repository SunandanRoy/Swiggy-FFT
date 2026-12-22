'use client';
import { useEffect, useMemo, useState } from 'react';
import { foodEveryNightCost, foodExclusion, itemExclusion, solve } from './solver';
import { useStore } from './store';
import { priceLocalBasket, simAdapter } from './swiggy/adapters';
import { simulatedTrace } from './trace';
import type { CatalogItem, FoodOption } from './types';

/** Candidates come through the adapter; the plan re-solves whenever an input changes. */
export function usePlan() {
  const { profile, gaps } = useStore();
  const [found, setFound] = useState<{ items: CatalogItem[]; food: FoodOption[] } | null>(null);
  useEffect(() => {
    let live = true;
    void Promise.all([simAdapter.searchProducts(''), simAdapter.searchMenu('', false)]).then(([p, m]) => {
      if (live) setFound({ items: p.map((x) => x.item), food: m.map((x) => x.option) });
    });
    return () => { live = false; };
  }, []);
  return useMemo(() => {
    if (!found) return null;
    const plan = solve({ profile, gaps, catalog: found.items, food: found.food, priceBasket: priceLocalBasket });
    const excluded = [...found.items.map((i) => ({ name: i.name, why: itemExclusion(i, profile) })),
      ...found.food.map((o) => ({ name: o.name, why: foodExclusion(o, profile) }))]
      .filter((x): x is { name: string; why: string } => x.why !== null);
    const usable = found.items.filter((i) => !itemExclusion(i, profile));
    const food = found.food.filter((o) => !foodExclusion(o, profile));
    return { plan, excluded, everyNight: foodEveryNightCost({ profile, gaps, food: found.food }), trace: simulatedTrace(usable, food, plan) };
  }, [found, profile, gaps]);
}
