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
  imageUrl?: string;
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
  mode: BillMode;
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
  /** How many of the dish this option orders. */
  quantity: number;
  unitPrice: number;
  imageUrl?: string;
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
/** One Swiggy tool call as shown to the user. Arguments are redacted before they get here. */
export interface TraceEntry {
  service: string;
  tool: string;
  args: string;
  /** Absent for simulated calls: no latency is ever made up. */
  latencyMs?: number;
  status: 'simulated' | 'ok' | 'error';
}

export interface OrderLine {
  key: string;
  name: string;
  detail?: string;
  price: number;
  qty: number;
  /** Low-end grams for one unit, or null when there is no figure. */
  proteinG: number | null;
  spinId?: string;
  skuId?: string;
  menuItemId?: string;
}
export interface Order {
  service: 'im' | 'food';
  restaurantId?: string;
  restaurantName?: string;
  lines: OrderLine[];
}

export interface ProductView {
  key: string; name: string; pack: string; price: number; mrp: number; imageUrl?: string;
  spinId: string; skuId: string; proteinG: number | null; allergens: Allergen[]; needs: Equipment[]; maxQty: number;
}
export interface DishView {
  id: string; name: string; price: number; diet: Diet; proteinG: number | null; allergens: Allergen[] | 'unknown';
  restaurantId: string; restaurantName: string; rating?: string; imageUrl?: string; description?: string;
  inStock: boolean; bestseller: boolean;
  /** Has sizes or options, so it has to be added in the Swiggy app. */
  needsChoice: boolean;
}
export interface RestaurantView {
  id: string; name: string; cuisines: string[]; rating?: number; ratings?: string; costForTwo?: string; area?: string;
  distanceKm?: number; time?: string; veg: boolean; offer?: string; imageUrl?: string; open: boolean; nextOpen?: string;
}
export interface MenuView { restaurant: RestaurantView; sections: { title: string; dishes: DishView[] }[]; page: number; hasMore: boolean }
export interface CouponView { code: string; title: string; detail: string; applicable: boolean }
export interface PastOrder {
  id: string; service: 'im' | 'food'; from: string; items: string; total: number | null; when: string;
  thisMonth: boolean | null; status: string; active: boolean; cancelled: boolean; fees: number | null;
}
export interface TrackView { status: string; eta: string | null; done: boolean; cancelled: boolean; unavailable: boolean; pollSec: number }
export interface TableView { id: string; name: string; cuisines: string[]; area: string; rating: string; costForTwo: string; distance?: string; offer?: string; imageUrl?: string }
export interface TableDetail { timings: string; address: string; amenities: string[]; deals: string[]; slots: { day: string; time: string; group: string; free: boolean; deal: string }[] }
export interface EventView { id: string; name: string; venue: string; area: string; date: string; price: string }
export interface ShowView { when: string; tickets: { title: string; price: number | null }[] }
export interface CheckRow { service: string; tool: string; ok: boolean; note: string; shape: string }
