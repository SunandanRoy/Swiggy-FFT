/** Pure translation between Swiggy's documented responses and MacroCFO. No network here. */
import type { Allergen, BillMode, CatalogItem, LiveAddress, LiveBill } from '../types';
import type { CartState } from './guard';

type Obj = Record<string, unknown>;
export const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
/** Only Swiggy's own image hosts are ever loaded. */
export const image = (v: unknown): string | undefined => (/^https:\/\/([\w-]+\.)+swiggy\.com\//.test(str(v)) ? str(v) : undefined);
export const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
export const arr = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
export const str = (v: unknown): string => (typeof v === 'string' ? v : '');

/** Turns "200 g", "1 pack (200 g)" or "6 pieces" into one amount; null if unclear or a multipack. */
export function parsePack(text: string): { amount: number; unit: 'g' | 'ml' | 'count' } | null {
  const s = text.toLowerCase();
  if (/\d\s*[x×]\s*\d/.test(s)) return null;
  const packs = /(\d+)\s*(?:packs?|packets?|pouch(?:es)?)\b/.exec(s);
  if (packs && packs[1] !== '1') return null;
  const found = [...s.matchAll(/(\d+(?:\.\d+)?)\s*(kg|gms?|grams?|g|ml|ltr|litres?|l|pcs?|pieces?|units?|eggs?)\b/g)];
  if (found.length !== 1) return null;
  const n = Number(found[0]![1]);
  const u = found[0]![2]!;
  if (u === 'kg') return { amount: n * 1000, unit: 'g' };
  if (u.startsWith('g')) return { amount: n, unit: 'g' };
  if (u === 'ml') return { amount: n, unit: 'ml' };
  if (u.startsWith('l')) return { amount: n * 1000, unit: 'ml' };
  return { amount: n, unit: 'count' };
}

/** A name that mentions one of these must already carry the matching allergen tag. */
const ALLERGEN_WORDS: [RegExp, Allergen][] = [
  [/milk|curd|paneer|cheese|butter(?!\s*milk)|ghee|whey|cream/, 'milk'], [/peanut|groundnut/, 'peanut'], [/soy/, 'soy'],
  [/wheat|barley|oat|multigrain|atta/, 'gluten'], [/\begg/, 'egg'], [/fish|prawn/, 'fish'], [/almond|cashew|walnut|pista|hazelnut|\bnuts\b/, 'treenut'],
];
/** Variants whose recipe, and so protein or allergens, may differ from the plain product. */
const VARIANT = /protein|mix|flavou?r|chocolate|masala|combo|muesli|vegan|cookie|bar\b/;

/** True when a product name is plainly this catalogue item and hides no untagged allergen. */
export function nameMatches(item: CatalogItem, productName: string): boolean {
  const rule = item.match;
  const name = productName.toLowerCase();
  if (!rule || !rule.words.every((w) => name.includes(w)) || rule.exclude.some((w) => name.includes(w)) || VARIANT.test(name)) return false;
  return allergensInName(name).every((a) => item.allergens.includes(a));
}

export function allergensInName(productName: string): Allergen[] {
  const name = productName.toLowerCase();
  // "Creamy peanut butter" is not dairy.
  const scan = name.includes('peanut') ? name.replace(/butter|creamy/g, '') : name;
  return ALLERGEN_WORDS.filter(([re]) => re.test(scan)).map(([, a]) => a);
}

export interface Variation { name: string; pack: string; price: number; mrp: number; spinId: string; skuId: string; maxQty: number; imageUrl?: string }

/** Every variation that can be bought now, with the ids Swiggy returned. */
export function variations(data: unknown): Variation[] {
  return arr(obj(data).products).filter((p) => p.inStock !== false && p.isAvail !== false).flatMap((p) => arr(p.variations).flatMap((v) => {
    const price = obj(v.price);
    const offer = num(price.offerPrice);
    if (!str(v.spinId) || !str(v.skuId) || v.isInStockAndAvailable !== true || !offer || offer <= 0) return [];
    const name = str(v.displayName) || str(p.displayName);
    return [{
      // Both names are checked for allergens, so both are kept when they differ.
      name: name.includes(str(p.displayName)) ? name : `${str(p.displayName)} ${name}`,
      pack: str(v.quantityDescription), price: offer, mrp: num(price.mrp) ?? offer,
      spinId: str(v.spinId), skuId: str(v.skuId), maxQty: num(v.maxQuantity) ?? 5, imageUrl: image(v.imageUrl),
    }];
  }));
}

/** Cheapest in-stock variation that is plainly this catalogue item in this pack size. Otherwise null. */
export function matchProduct(item: CatalogItem, data: unknown): CatalogItem | null {
  const want = item.match?.pack;
  let best: Variation | null = null;
  for (const v of variations(data)) {
    const pack = parsePack(v.pack);
    if (!want || !pack || pack.unit !== want.unit || pack.amount !== want.amount) continue;
    if (v.maxQty < 2 || !nameMatches(item, v.name)) continue; // the solver may ask for 2
    if (!best || v.price < best.price) best = v;
  }
  return best && { ...item, price: best.price, spinId: best.spinId, skuId: best.skuId, listedAs: best.name.includes(best.pack) ? best.name : `${best.name}, ${best.pack}`, imageUrl: best.imageUrl };
}

/** Only an id and a short tag leave the server: never the address line or phone number. */
export function toAddresses(data: unknown): LiveAddress[] {
  return arr(obj(data).addresses).filter((a) => str(a.id)).map((a, i) => {
    const tag = str(a.addressCategory).slice(0, 20);
    return { id: str(a.id), label: /^(home|work|hotel|other)$/i.test(tag) ? `${tag} (${i + 1})` : `Address ${i + 1}` };
  });
}

export function instamartCartState(data: unknown): CartState {
  const cart = obj(data);
  if (arr(cart.items).length || arr(cart.unserviceableItems).length) return 'not-empty';
  if (cart.cartAbsent === true || Array.isArray(cart.items)) return 'empty';
  return 'unknown';
}

export interface CartRequestLine { spinId: string; skuId: string; quantity: number }

export function cartIsOurs(data: unknown, wanted: CartRequestLine[]): boolean {
  const cart = obj(data);
  const items = [...arr(cart.items), ...arr(cart.unserviceableItems)];
  return items.length > 0 && items.every((i) => {
    const w = wanted.find((x) => x.spinId === i.spinId && x.skuId === i.skuId);
    return w !== undefined && typeof i.quantity === 'number' && i.quantity <= w.quantity;
  });
}

/** spinIds Swiggy removed, reduced, marked unavailable or left out of the cart. */
export function unavailableItems(written: unknown, cart: unknown, wanted: CartRequestLine[]): string[] {
  const flagged = new Set([
    ...arr(obj(written).removedOutOfStockItems), ...arr(obj(written).reducedQuantityItems), ...arr(obj(cart).unserviceableItems),
  ].map((i) => str(i.spinId)));
  const items = arr(obj(cart).items);
  return wanted.filter((w) => {
    const got = items.find((i) => i.spinId === w.spinId && i.skuId === w.skuId);
    return flagged.has(w.spinId) || !got || got.quantity !== w.quantity || got.isInStockAndAvailable === false;
  }).map((w) => w.spinId);
}

/** Reads "₹1,234.50" or "1234.5"; null for anything else. */
export function parseRupees(value: unknown): number | null {
  const m = /^\s*(?:₹|rs\.?|inr)?\s*(\d[\d,]*(?:\.\d+)?)\s*$/i.exec(str(value));
  return m ? Number(m[1]!.replace(/,/g, '')) : null;
}

export function toLiveBill(cart: unknown, now: Date, mode: BillMode = 'LIVE'): LiveBill {
  const bill = obj(obj(cart).billBreakdown);
  const pay = obj(bill.toPay);
  const toPay = parseRupees(pay.value);
  if (toPay === null) throw new Error('Swiggy returned a bill total in a format MacroCFO does not recognise.');
  return {
    lines: arr(bill.lineItems).map((l) => ({ label: str(l.label), value: str(l.value) })),
    toPay, toPayLabel: str(pay.label) || 'To pay', priceAsOf: now.toISOString(), mode,
  };
}

/** get_food_cart nests the cart one level down, under `data`. */
const foodCart = (data: unknown): Obj => obj(obj(data).data);

export function foodCartState(data: unknown): CartState {
  const cart = foodCart(data);
  if (arr(cart.items).length || (num(cart.item_count) ?? 0) > 0) return 'not-empty';
  return Array.isArray(cart.items) || cart.item_count === 0 ? 'empty' : 'unknown';
}
export interface FoodRequestLine { menu_item_id: string; quantity: number }
export function foodCartIsOurs(data: unknown, wanted: FoodRequestLine[]): boolean {
  const items = arr(foodCart(data).items);
  return items.length > 0 && items.every((i) => wanted.some((w) => w.menu_item_id === String(i.menu_item_id) && (num(i.quantity) ?? Infinity) <= w.quantity));
}
export function unavailableDishes(data: unknown, wanted: FoodRequestLine[]): string[] {
  const items = arr(foodCart(data).items);
  return wanted.filter((w) => {
    const got = items.find((i) => String(i.menu_item_id) === w.menu_item_id);
    return !got || got.quantity !== w.quantity || got.in_stock === false;
  }).map((w) => w.menu_item_id);
}
export function toFoodBill(data: unknown, now: Date, mode: BillMode = 'LIVE'): LiveBill {
  const pricing = obj(foodCart(data).pricing);
  const toPay = num(pricing.to_pay);
  if (toPay === undefined) throw new Error('Swiggy returned a bill total in a format MacroCFO does not recognise.');
  const discount = num(obj(foodCart(data).offers).coupon_discount) ?? 0;
  const line = (label: string, v: unknown) => (num(v) === undefined ? [] : [{ label, value: `₹${num(v)}` }]);
  return {
    lines: [...line('Item total', pricing.item_total), ...line('Delivery fee', pricing.delivery_charge), ...line('Taxes and charges', pricing.taxes_and_charges),
      ...(discount > 0 ? [{ label: 'Coupon discount', value: `−₹${discount}` }] : [])],
    toPay, toPayLabel: 'To pay', priceAsOf: now.toISOString(), mode,
  };
}
