export type Equipment = 'none' | 'kettle' | 'sandwich' | 'induction' | 'microwave';
export type Diet = 'veg' | 'egg' | 'nonveg';
export type Allergen = 'milk' | 'peanut' | 'soy' | 'gluten' | 'egg' | 'fish' | 'treenut';
export type Source = 'label' | 'brand' | 'estimate';
export type BillMode = 'SAMPLE' | 'CAPTURED' | 'LIVE';

export interface Profile {
  weightKg: number;
  targetG: number;
  diet: Diet;
  allergens: Allergen[];
  /** Multi-select; 'none' means no cooking. */
  equipment: Equipment[];
  hasFridge: boolean;
  monthlyBudget: number;
  spentThisMonth: number;
  planDays: number;
}

export interface CatalogItem {
  id: string;
  name: string;
  vertical: 'instamart';
  /** Pack price, INR. */
  price: number;
  serving: string;
  servingsPerPack: number;
  /** Grams per serving. Purchases always use the low figure. */
  proteinLow: number;
  proteinMid: number;
  maxPerDay: number;
  /** Days usable after opening, without a fridge. */
  shelfLifeDays: number;
  /** Days usable when the user says they have a fridge. */
  fridgeLifeDays?: number;
  /** Any one of these is enough; [] = ready to eat. */
  needs: Equipment[];
  diet: Diet;
  allergens: Allergen[];
  source: Source;
  verified: boolean;
  note?: string;
  /** How to recognise this product in a live search. */
  match?: { query: string; words: string[]; exclude: string[]; pack: { amount: number; unit: 'g' | 'ml' | 'count' } };
  spinId?: string;
  skuId?: string;
  /** Live only: the product name and pack size Swiggy returned. */
  listedAs?: string;
}

export interface Bill {
  itemTotal: number;
  discount: number;
  fees: { label: string; amount: number }[];
  taxes: number;
  toPay: number;
  /** ISO time the price was read, or null for placeholders. */
  priceAsOf: string | null;
  mode: BillMode;
  /** Item prices came from a live search, but fees did not. */
  liveItemPrices?: boolean;
}

/** Swiggy's own bill, shown line by line exactly as returned. */
export interface LiveBill {
  lines: { label: string; value: string }[];
  toPay: number;
  toPayLabel: string;
  priceAsOf: string;
}

export interface FoodOption {
  id: string;
  name: string;
  restaurantId: string;
  restaurantName: string;
  price: number;
  bill: Bill;
  proteinLow: number;
  diet: Diet;
  allergens: Allergen[] | 'unknown';
  source: Source;
  menuItemId?: string;
}

export interface BasketLine {
  item: CatalogItem;
  qty: number;
  usableServings: number;
}
export interface FoodNight {
  /** Index into the plan days. */
  day: number;
  option: FoodOption;
}
export interface Plan {
  basket: BasketLine[];
  basketBill: Bill | null;
  foodNights: FoodNight[];
  total: number;
  proteinG: number;
  gapG: number;
  shortfallG: number;
  /** null when protein is 0; shown as "n/a". */
  rupeesPerGram: number | null;
  feasible: boolean;
}

export interface Dish {
  name: string;
  unit: string;
  aliases: string[];
  proteinLow: number;
  proteinMid: number;
}

/** One real cart, copied line by line. Never a derived fee rule. */
export interface FeeObservation {
  observedAtItemTotal: number;
  fees: { label: string; amount: number }[];
  taxes: number;
}
export interface FeeData {
  capturedAt: string | null;
  instamart: FeeObservation[];
  food: FeeObservation[];
}

export interface LiveAddress { id: string; label: string }
/** One Swiggy call as shown to the user. Arguments are redacted before they get here. */
export interface LiveCall { tool: string; args: string; latencyMs: number; status: 'ok' | 'error' }
