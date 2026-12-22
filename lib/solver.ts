import type { Allergen, BasketLine, Bill, CatalogItem, Diet, Equipment, FoodNight, FoodOption, Plan, Profile } from './types';
import { sum } from './protein';

export const INSTAMART_MIN = 99;
export const FOOD_CART_CAP = 1000;
export const MAX_ITEMS = 3;
export const MAX_QTY = 2;
const EPS = 1e-9;

const DIET_RANK: Record<Diet, number> = { veg: 0, egg: 1, nonveg: 2 };
type FilterProfile = Pick<Profile, 'diet' | 'allergens' | 'equipment'>;

export function dietAllows(user: Diet, food: Diet): boolean {
  return DIET_RANK[food] <= DIET_RANK[user];
}

/** Why an item is excluded, or null if it may be used. */
export function itemExclusion(item: CatalogItem, p: FilterProfile): string | null {
  if (!dietAllows(p.diet, item.diet)) return 'not in your diet';
  const hit = item.allergens.filter((a) => p.allergens.includes(a));
  if (hit.length) return `contains ${hit.join(', ')}`;
  const usable = (e: Equipment) => e !== 'none' && p.equipment.includes(e);
  if (item.needs.length && !item.needs.some(usable)) return `needs ${item.needs.join(' or ')}`;
  return null;
}

export function foodExclusion(option: FoodOption, p: { diet: Diet; allergens: Allergen[] }): string | null {
  if (!dietAllows(p.diet, option.diet)) return 'not in your diet';
  if (p.allergens.length) {
    if (option.allergens === 'unknown') return 'allergens not known';
    const hit = option.allergens.filter((a) => p.allergens.includes(a));
    if (hit.length) return `contains ${hit.join(', ')}`;
  }
  return null;
}

export function usableServings(item: CatalogItem, qty: number, daysCovered: number, hasFridge = false): number {
  const life = hasFridge ? Math.max(item.shelfLifeDays, item.fridgeLifeDays ?? 0) : item.shelfLifeDays;
  return Math.min(qty * item.servingsPerPack, item.maxPerDay * Math.min(daysCovered, life));
}

export interface SolveInput {
  profile: Pick<Profile, 'diet' | 'allergens' | 'equipment' | 'monthlyBudget' | 'spentThisMonth'> & { hasFridge?: boolean };
  /** Protein gap in grams for each plan day. */
  gaps: number[];
  catalog: CatalogItem[];
  food: FoodOption[];
  priceBasket: (itemTotal: number) => Bill;
}

interface Basket { lines: { item: CatalogItem; qty: number }[]; bill: Bill | null }
interface Candidate { lines: BasketLine[]; bill: Bill | null; nights: FoodNight[]; total: number; protein: number; shortfall: number }

/** Every basket of up to 3 distinct items, quantity 1 or 2, that meets the Instamart minimum. */
function enumerateBaskets(items: CatalogItem[], price: (t: number) => Bill): Basket[] {
  const out: Basket[] = [{ lines: [], bill: null }];
  const walk = (start: number, lines: Basket['lines']) => {
    if (lines.length) {
      const itemTotal = sum(lines.map((l) => l.item.price * l.qty));
      if (itemTotal >= INSTAMART_MIN) out.push({ lines, bill: price(itemTotal) });
    }
    if (lines.length === MAX_ITEMS) return;
    for (let i = start; i < items.length; i++)
      for (let qty = 1; qty <= MAX_QTY; qty++) walk(i + 1, [...lines, { item: items[i]!, qty }]);
  };
  walk(0, []);
  return out;
}

const orders = (c: Candidate) => c.nights.length + (c.lines.length ? 1 : 0);

/** Negative when a is the better plan. */
function compareFeasible(a: Candidate, b: Candidate): number {
  if (Math.abs(a.total - b.total) > EPS) return a.total - b.total;
  return orders(a) - orders(b) || a.lines.length - b.lines.length || b.protein - a.protein;
}

/**
 * When no plan is feasible: most of the gap closed, then cheapest. Ranking on
 * gap closed (not raw protein) stops a big meal on one night masking other days.
 */
function compareBestEffort(a: Candidate, b: Candidate): number {
  if (Math.abs(a.shortfall - b.shortfall) > EPS) return a.shortfall - b.shortfall;
  return compareFeasible(a, b);
}

function cheapestOption(options: FoodOption[], gap: number): FoodOption | null {
  let best: FoodOption | null = null;
  for (const o of options) {
    if (o.proteinLow + EPS < gap || o.bill.toPay > FOOD_CART_CAP) continue;
    if (!best || o.bill.toPay < best.bill.toPay || (o.bill.toPay === best.bill.toPay && o.proteinLow > best.proteinLow)) best = o;
  }
  return best;
}

export function solve(input: SolveInput): Plan {
  const { profile, gaps } = input;
  const weekGap = sum(gaps);
  const budget = Math.max(0, profile.monthlyBudget - profile.spentThisMonth);
  const baskets = enumerateBaskets(input.catalog.filter((i) => !itemExclusion(i, profile)), input.priceBasket);
  const options = input.food.filter((o) => !foodExclusion(o, profile));
  const perDay = gaps.map((g) => (g > EPS ? cheapestOption(options, g) : null));

  let best: Candidate | null = null;
  let effort: Candidate | null = null;

  for (let mask = 0; mask < 1 << gaps.length; mask++) {
    const nights: FoodNight[] = [];
    let remaining = 0;
    let daysCovered = 0;
    let valid = true;
    gaps.forEach((gap, day) => {
      if (mask & (1 << day)) {
        const option = perDay[day];
        if (option) nights.push({ day, option });
        else valid = false;
      } else if (gap > EPS) {
        remaining += gap;
        daysCovered++;
      }
    });
    if (!valid) continue;
    const foodCost = sum(nights.map((n) => n.option.bill.toPay));
    if (foodCost > budget + EPS) continue;
    const foodProtein = sum(nights.map((n) => n.option.proteinLow));

    for (const b of baskets) {
      const total = foodCost + (b.bill?.toPay ?? 0);
      if (total > budget + EPS) continue;
      const lines = b.lines.map((l) => ({
        ...l, usableServings: usableServings(l.item, l.qty, daysCovered, profile.hasFridge),
      }));
      const basketProtein = sum(lines.map((l) => l.usableServings * l.item.proteinLow));
      const shortfall = Math.max(0, remaining - basketProtein);
      const c: Candidate = { lines, bill: b.bill, nights, total, protein: foodProtein + basketProtein, shortfall };
      if (shortfall <= EPS) {
        if (!best || compareFeasible(c, best) < 0) best = c;
      } else if (!effort || compareBestEffort(c, effort) < 0) effort = c;
    }
  }

  const chosen = best ?? effort!; // the empty plan is always a candidate
  return {
    basket: chosen.lines,
    basketBill: chosen.bill,
    foodNights: chosen.nights,
    total: Math.round(chosen.total * 100) / 100,
    proteinG: chosen.protein,
    gapG: weekGap,
    shortfallG: chosen.shortfall,
    rupeesPerGram: chosen.protein > 0 ? Math.round((chosen.total / chosen.protein) * 100) / 100 : null,
    feasible: best !== null,
  };
}

/** Cost of ordering Food on every day with a gap, or null if some day has no suitable option. */
export function foodEveryNightCost(input: Pick<SolveInput, 'profile' | 'gaps' | 'food'>): number | null {
  const options = input.food.filter((o) => !foodExclusion(o, input.profile));
  const days = input.gaps.filter((g) => g > EPS);
  if (!days.length) return null;
  let total = 0;
  for (const g of days) {
    const o = cheapestOption(options, g);
    if (!o) return null;
    total += o.bill.toPay;
  }
  return total;
}
