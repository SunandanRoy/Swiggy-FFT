import { describe, expect, it } from 'vitest';
import { foodEveryNightCost, foodExclusion, itemExclusion, solve, usableServings, type SolveInput } from '@/lib/solver';
import { billFromObservations } from '@/lib/bill';
import { CATALOG, priceLocalBasket } from '@/lib/swiggy/adapters';
import { runOp } from '@/lib/swiggy/ops';
import { simSwiggy } from '@/lib/swiggy/sim';
import type { Allergen, Bill, CatalogItem, Diet, Equipment, FoodOption } from '@/lib/types';

const flat = (itemTotal: number): Bill => billFromObservations(itemTotal,
  [{ observedAtItemTotal: 100, fees: [{ label: 'Fee', amount: 30 }], taxes: 0 }], null, 'SAMPLE');
const item = (o: Partial<CatalogItem> & { id: string }): CatalogItem => ({
  name: o.id, vertical: 'instamart', price: 100, serving: '1', servingsPerPack: 5, proteinLow: 10, proteinMid: 10,
  maxPerDay: 1, shelfLifeDays: 30, needs: [], diet: 'veg', allergens: [], source: 'estimate', verified: false, ...o,
});
const meal = (o: Partial<FoodOption> & { id: string }, toPay = 150): FoodOption => ({
  name: o.id, restaurantId: 'r', restaurantName: 'r', price: toPay, unitPrice: toPay, quantity: 1, proteinLow: 20, diet: 'veg', allergens: [], source: 'estimate',
  bill: { itemTotal: toPay, discount: 0, fees: [], taxes: 0, toPay, priceAsOf: null, mode: 'SAMPLE' }, ...o,
});
const A = item({ id: 'A', price: 100, servingsPerPack: 5, proteinLow: 12, maxPerDay: 1, shelfLifeDays: 7 });
const B = item({ id: 'B', price: 60, servingsPerPack: 6, proteinLow: 6, maxPerDay: 2, shelfLifeDays: 30 });
const base: SolveInput = {
  profile: { diet: 'nonveg', allergens: [], equipment: ['none'], monthlyBudget: Infinity, spentThisMonth: 0 },
  gaps: [16, 16, 16, 16, 16], catalog: [A, B], food: [], priceBasket: flat,
};
const { food: FOOD_OPTIONS } = await runOp('candidates', { swiggy: simSwiggy([]), sim: true, now: new Date() }, { addressId: 'sim-home', diet: 'nonveg' });
const ids = (p: ReturnType<typeof solve>) => p.basket.map((l) => `${l.item.id}x${l.qty}`);

describe('spec fixture', () => {
  it('picks A x1 + B x1', () => {
    const p = solve(base);
    expect(ids(p)).toEqual(['Ax1', 'Bx1']);
    expect(p).toMatchObject({ feasible: true, proteinG: 96, total: 190, rupeesPerGram: 1.98, shortfallG: 0, gapG: 80 });
  });
  it('B alone is infeasible: 10 usable servings, 60 g', () => {
    expect(usableServings(B, 2, 5)).toBe(10);
    expect(solve({ ...base, catalog: [B] })).toMatchObject({ feasible: false, proteinG: 60, shortfallG: 20 });
  });
  it('A alone is infeasible: capped at 5 servings, 60 g', () => {
    expect(usableServings(A, 2, 5)).toBe(5);
    const p = solve({ ...base, catalog: [A] });
    expect(p).toMatchObject({ feasible: false, proteinG: 60, shortfallG: 20 });
    expect(ids(p)).toEqual(['Ax1']); // no point paying for a second pack
  });
  it('rejects a basket below the 99 minimum', () => {
    const p = solve({ ...base, catalog: [B], gaps: [5, 5, 5, 5, 5] }); // B x1 = 60 would be enough protein
    expect(ids(p)).toEqual(['Bx2']);
    expect(p.basketBill?.itemTotal).toBe(120);
  });
});

describe('food nights, budget and edges', () => {
  it('uses Food only where it lowers the total', () => {
    const p = solve({ ...base, gaps: [16, 0, 0, 0, 0], food: [meal({ id: 'cheap' }, 110)] });
    expect(p.foodNights.map((n) => n.day)).toEqual([0]);
    expect(p).toMatchObject({ total: 110, feasible: true, basket: [] });
    expect(solve({ ...base, food: [meal({ id: 'dear' }, 150)] }).foodNights).toEqual([]);
  });
  it('mixes one Food night with a basket', () => {
    const p = solve({ ...base, catalog: [A], food: [meal({ id: 'm' }, 60)], gaps: [20, 12, 12, 12, 12] });
    expect(p.foodNights).toHaveLength(1);
    expect(p).toMatchObject({ total: 190, feasible: true });
  });
  it('honours the 1000 Food cap and the protein needed that night', () => {
    const q = { ...base, catalog: [], gaps: [16] };
    expect(solve({ ...q, food: [meal({ id: 'x' }, 1001)] }).feasible).toBe(false);
    expect(solve({ ...q, food: [meal({ id: 'x' }, 1000)] }).feasible).toBe(true);
    expect(solve({ ...q, food: [meal({ id: 'x', proteinLow: 15 })] }).feasible).toBe(false);
  });
  it('never exceeds the remaining budget and reports the shortfall', () => {
    const p = solve({ ...base, profile: { ...base.profile, monthlyBudget: 1000, spentThisMonth: 850 } });
    expect(p.total).toBeLessThanOrEqual(150);
    expect(p).toMatchObject({ feasible: false, shortfallG: 20 });
    const broke = solve({ ...base, profile: { ...base.profile, monthlyBudget: 1000, spentThisMonth: 1200 } });
    expect(broke).toMatchObject({ feasible: false, total: 0, shortfallG: 80, rupeesPerGram: null });
  });
  it('does not let a protein-heavy night hide a shortfall on other days', () => {
    const p = solve({ ...base, catalog: [], gaps: [10, 30], food: [meal({ id: 'm', proteinLow: 25 })] });
    expect(p).toMatchObject({ feasible: false, shortfallG: 30, proteinG: 25 });
  });
  it('buys nothing when there is no gap', () => {
    expect(solve({ ...base, gaps: [0, 0, 0, 0, 0] })).toMatchObject({ basket: [], foodNights: [], total: 0, feasible: true });
  });
  it('compares with Food every night only when computable', () => {
    expect(foodEveryNightCost({ ...base, food: [meal({ id: 'm' }, 150)] })).toBe(750);
    expect(foodEveryNightCost({ ...base, food: [] })).toBeNull();
  });
  it('counts only what a fridge-less room can keep', () => {
    const milk = item({ id: 'milk', servingsPerPack: 2, maxPerDay: 2, shelfLifeDays: 2, fridgeLifeDays: 5 });
    expect(usableServings(milk, 5, 5)).toBe(4);
    expect(usableServings(milk, 5, 5, true)).toBe(10);
  });
});

describe('filters', () => {
  const p = { diet: 'nonveg' as Diet, allergens: [] as Allergen[], equipment: ['none'] as Equipment[] };
  it('excludes allergens', () => {
    expect(itemExclusion(item({ id: 'x', allergens: ['milk'] }), { ...p, allergens: ['milk'] })).toMatch('milk');
    expect(foodExclusion(meal({ id: 'x', allergens: ['milk'] }), { ...p, allergens: ['milk'] })).toMatch('milk');
  });
  it('excludes unknown allergens as soon as any allergen is selected', () => {
    const o = meal({ id: 'x', allergens: 'unknown' });
    expect(foodExclusion(o, p)).toBeNull();
    expect(foodExclusion(o, { ...p, allergens: ['fish'] })).not.toBeNull();
  });
  it('excludes what the room cannot cook; any one device is enough', () => {
    const x = item({ id: 'x', needs: ['kettle', 'induction'] });
    expect(itemExclusion(x, p)).toMatch('needs');
    expect(itemExclusion(x, { ...p, equipment: ['sandwich'] })).toMatch('needs');
    expect(itemExclusion(x, { ...p, equipment: ['induction'] })).toBeNull();
  });
  it('applies the diet ladder', () => {
    const ok = (user: Diet, food: Diet) => itemExclusion(item({ id: 'x', diet: food }), { ...p, diet: user }) === null;
    expect([ok('veg', 'veg'), ok('veg', 'egg'), ok('egg', 'egg'), ok('egg', 'nonveg'), ok('nonveg', 'nonveg')]).toEqual([true, false, true, false, true]);
  });
  it('no excluded item appears in any plan from the shipped data', () => {
    const allergens: Allergen[] = ['milk', 'peanut', 'soy', 'gluten', 'egg'];
    for (const diet of ['veg', 'egg', 'nonveg'] as Diet[])
      for (const equipment of [['none'], ['kettle'], ['sandwich']] as Equipment[][])
        for (let mask = 0; mask < 32; mask++) {
          const profile = { ...p, diet, equipment, allergens: allergens.filter((_, i) => mask & (1 << i)), monthlyBudget: 3000, spentThisMonth: 0 };
          const plan = solve({ profile, gaps: [15, 20, 22], catalog: CATALOG, food: FOOD_OPTIONS, priceBasket: priceLocalBasket });
          for (const l of plan.basket) expect(itemExclusion(l.item, profile)).toBeNull();
          for (const n of plan.foodNights) expect(foodExclusion(n.option, profile)).toBeNull();
        }
  }, 60_000);
});
