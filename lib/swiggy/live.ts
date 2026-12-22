/** Pure translation between Swiggy's documented responses and MacroCFO. No network here. */
import type { Allergen, CatalogItem, LiveAddress, LiveBill } from '../types';
import type { CartState } from './guard';

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Obj) : {});
const arr = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const str = (v: unknown): string => (typeof v === 'string' ? v : '');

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
  [/wheat|barley|oat|multigrain|atta/, 'gluten'], [/\begg/, 'egg'], [/fish|prawn/, 'fish'], [/almond|cashew|walnut|pista|hazelnut|nuts\b/, 'treenut'],
];
/** Variants whose recipe, and so protein or allergens, may differ from the plain product. */
const VARIANT = /protein|mix|flavou?r|chocolate|masala|combo|muesli|vegan|cookie|bar\b/;

/** Cheapest in-stock variation that is plainly this catalogue item. No confident match returns null. */
export function matchProduct(item: CatalogItem, data: unknown): CatalogItem | null {
  const rule = item.match;
  if (!rule) return null;
  let best: CatalogItem | null = null;
  for (const p of arr(obj(data).products)) {
    if (p.inStock === false || p.isAvail === false) continue;
    for (const v of arr(p.variations)) {
      const spinId = str(v.spinId);
      const skuId = str(v.skuId);
      const price = obj(v.price).offerPrice;
      const title = str(v.displayName) || str(p.displayName);
      const name = `${str(p.displayName)} ${str(v.displayName)}`.toLowerCase();
      const quantity = str(v.quantityDescription);
      const pack = parsePack(quantity);
      if (!spinId || !skuId || v.isInStockAndAvailable !== true) continue;
      if (typeof price !== 'number' || price <= 0) continue;
      if (!pack || pack.unit !== rule.pack.unit || pack.amount !== rule.pack.amount) continue;
      if (!rule.words.every((w) => name.includes(w)) || rule.exclude.some((w) => name.includes(w)) || VARIANT.test(name)) continue;
      // "Creamy peanut butter" is not dairy.
      const scan = name.includes('peanut') ? name.replace(/butter|creamy/g, '') : name;
      if (ALLERGEN_WORDS.some(([re, a]) => re.test(scan) && !item.allergens.includes(a))) continue;
      if (typeof v.maxQuantity === 'number' && v.maxQuantity < 2) continue; // the solver may ask for 2
      if (!best || price < best.price) best = { ...item, price, spinId, skuId, listedAs: `${title}, ${quantity}` };
    }
  }
  return best;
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

export function toLiveBill(cart: unknown, now: Date): LiveBill {
  const bill = obj(obj(cart).billBreakdown);
  const pay = obj(bill.toPay);
  const toPay = parseRupees(pay.value);
  if (toPay === null) throw new Error('Swiggy returned a bill total in a format MacroCFO does not recognise.');
  return {
    lines: arr(bill.lineItems).map((l) => ({ label: str(l.label), value: str(l.value) })),
    toPay, toPayLabel: str(pay.label) || 'To pay', priceAsOf: now.toISOString(),
  };
}
