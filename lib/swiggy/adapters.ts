import catalogJson from '@/data/catalog.json';
import dishesJson from '@/data/dishes.json';
import feesJson from '@/data/fees.json';
import foodJson from '@/data/food-samples.json';
import { billFromObservations } from '../bill';
import type { Bill, BillMode, CatalogItem, Dish, FeeData, FoodOption } from '../types';

export interface CatalogMatch { query: string; item: CatalogItem }
export interface MenuMatch { query: string; option: FoodOption }

/** SIM and live mode both sit behind this. */
export interface SwiggyAdapter {
  searchProducts(q: string): Promise<CatalogMatch[]>;
  searchMenu(q: string, vegOnly: boolean): Promise<MenuMatch[]>;
  priceInstamart(items: { spinId: string; skuId: string; quantity: number }[]): Promise<Bill>;
  priceFood(restaurantId: string, menuItemId: string): Promise<Bill>;
}

export const DISHES = dishesJson as Dish[];
export const CATALOG = catalogJson.items as CatalogItem[];
const FEES = feesJson as FeeData;

const older = (a: string | null, b: string | null) => (a && b ? (a < b ? a : b) : null);
const INSTAMART_AS_OF = older(catalogJson.capturedAt, FEES.capturedAt);
const FOOD_AS_OF = older(foodJson.capturedAt, FEES.capturedAt);
const modeFor = (asOf: string | null): BillMode => (asOf ? 'CAPTURED' : 'SAMPLE');

/** True while any price or fee on screen is still a placeholder. */
export const HAS_SAMPLE_DATA = !INSTAMART_AS_OF || !FOOD_AS_OF;

export const priceLocalBasket = (itemTotal: number): Bill =>
  billFromObservations(itemTotal, FEES.instamart, INSTAMART_AS_OF, modeFor(INSTAMART_AS_OF));

const priceLocalFood = (itemTotal: number): Bill =>
  billFromObservations(itemTotal, FEES.food, FOOD_AS_OF, modeFor(FOOD_AS_OF));

/** Meal protein is the sum of its dishes' low figures, so it traces back to dishes.json. */
export const FOOD_OPTIONS: FoodOption[] = foodJson.options.map(({ components, ...o }) => ({
  ...o,
  diet: o.diet as FoodOption['diet'],
  allergens: o.allergens as FoodOption['allergens'],
  source: 'estimate',
  bill: priceLocalFood(o.price),
  proteinLow: components.reduce((total, c) => {
    const dish = DISHES.find((d) => d.name === c.dish);
    if (!dish) throw new Error(`food-samples.json uses unknown dish "${c.dish}"`);
    return total + dish.proteinLow * c.qty;
  }, 0),
}));

const matches = (name: string, q: string) => name.toLowerCase().includes(q.trim().toLowerCase());

export const simAdapter: SwiggyAdapter = {
  async searchProducts(q) {
    return CATALOG.filter((i) => matches(i.name, q)).map((item) => ({ query: q, item }));
  },
  async searchMenu(q, vegOnly) {
    return FOOD_OPTIONS.filter((o) => matches(o.name, q) && (!vegOnly || o.diet === 'veg')).map((option) => ({ query: q, option }));
  },
  /** Local data has no Swiggy ids, so SIM uses the catalog id in both fields. */
  async priceInstamart(items) {
    return priceLocalBasket(items.reduce((total, l) => {
      const item = CATALOG.find((i) => i.id === l.skuId);
      if (!item) throw new Error(`Unknown item ${l.skuId}`);
      return total + item.price * l.quantity;
    }, 0));
  },
  async priceFood(restaurantId, menuItemId) {
    const option = FOOD_OPTIONS.find((o) => o.id === menuItemId && o.restaurantId === restaurantId);
    if (!option) throw new Error(`Unknown menu item ${menuItemId}`);
    return option.bill;
  },
};
