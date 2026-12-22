import catalogJson from '@/data/catalog.json';
import dishesJson from '@/data/dishes.json';
import feesJson from '@/data/fees.json';
import foodJson from '@/data/food-samples.json';
import { billFromObservations } from '../bill';
import { normalise } from '../mess';
import type { Allergen, Bill, BillMode, CatalogItem, Diet, Dish, FeeData } from '../types';

export const DISHES = dishesJson as Dish[];
export const CATALOG = catalogJson.items as CatalogItem[];
export const FEES = feesJson as FeeData;

const older = (a: string | null, b: string | null) => (a && b ? (a < b ? a : b) : null);
export const INSTAMART_AS_OF = older(catalogJson.capturedAt, FEES.capturedAt);
export const FOOD_AS_OF = older(foodJson.capturedAt, FEES.capturedAt);
export const modeFor = (asOf: string | null): BillMode => (asOf ? 'CAPTURED' : 'SAMPLE');

/** True while any price or fee on screen is still a placeholder. */
export const HAS_SAMPLE_DATA = !INSTAMART_AS_OF || !FOOD_AS_OF;

export const priceLocalBasket = (itemTotal: number): Bill =>
  billFromObservations(itemTotal, FEES.instamart, INSTAMART_AS_OF, modeFor(INSTAMART_AS_OF));

export const priceLocalFood = (itemTotal: number): Bill =>
  billFromObservations(itemTotal, FEES.food, FOOD_AS_OF, modeFor(FOOD_AS_OF));


/** A curated sample meal. Its protein is the sum of its dishes' low figures, so it traces back to dishes.json. */
export interface Meal { id: string; name: string; restaurantId: string; price: number; diet: Diet; allergens: Allergen[] | 'unknown'; proteinLow: number }
export const MEALS: Meal[] = foodJson.options.map((o) => ({
  id: o.id, name: o.name, restaurantId: o.restaurantId, price: o.price, diet: o.diet as Diet, allergens: o.allergens as Meal['allergens'],
  proteinLow: o.components.reduce((total, c) => {
    const dish = DISHES.find((d) => d.name === c.dish);
    if (!dish) throw new Error(`food-samples.json uses unknown dish "${c.dish}"`);
    return total + dish.proteinLow * c.qty;
  }, 0),
}));

const FILLER = /\b(home ?style|homestyle|special|classic|traditional|spicy|fresh|desi|punjabi|dhaba|style|bowl|plate)\b/g;
/** Low-end protein for a dish name in dishes.json, or null. Half portions and combos never match. */
export function dishProtein(name: string): Dish | null {
  const plain = normalise(name.replace(/\(.*?\)|\[.*?\]/g, ' '));
  const bare = normalise(plain.replace(FILLER, ' '));
  return DISHES.find((d) => [d.name, ...d.aliases].some((a) => normalise(a) === plain || normalise(a) === bare)) ?? null;
}
