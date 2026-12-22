import { describe, expect, it } from 'vitest';
import { readToolData, redact, shapeOf } from '@/lib/swiggy/protocol';
import { cartIsOurs, foodCartIsOurs, foodCartState, image, toFoodBill, unavailableDishes, instamartCartState, matchProduct, parsePack, parseRupees, toAddresses, toLiveBill, unavailableItems } from '@/lib/swiggy/live';
import { appOrigin, hostedAt, authorizeUrl, pkce } from '@/lib/swiggy/oauth';
import { CATALOG } from '@/lib/swiggy/adapters';

// Shapes follow the output schemas in Swiggy's docs. Names, ids and prices are test values.
const item = (id: string) => CATALOG.find((i) => i.id === id)!;
const product = (name: string, quantityDescription: string, offerPrice: number, extra = {}) => ({
  displayName: name, brand: 'T', inStock: true, isAvail: true, productId: 'p', parentProductId: 'pp',
  variations: [{ spinId: `spin-${offerPrice}`, skuId: `sku-${offerPrice}`, quantityDescription, displayName: name, brandName: 'T', price: { mrp: offerPrice, offerPrice }, isInStockAndAvailable: true, ...extra }],
});

describe('product matching', () => {
  it('reads pack sizes and refuses unclear ones', () => {
    expect(['200 g', '1 pack (200 g)', '0.5 kg', '6 pieces', '500 ml', '1 L'].map(parsePack)).toEqual([
      { amount: 200, unit: 'g' }, { amount: 200, unit: 'g' }, { amount: 500, unit: 'g' }, { amount: 6, unit: 'count' }, { amount: 500, unit: 'ml' }, { amount: 1000, unit: 'ml' }]);
    expect(['2 x 200 g', '2 packs (200 g)', '1 pack', ''].map(parsePack)).toEqual([null, null, null, null]);
  });
  it('takes the cheapest plain match of the right size', () => {
    const m = matchProduct(item('paneer-200'), { products: [product('Fresh Paneer', '200 g', 99), product('Paneer', '200 g', 90), product('Paneer', '500 g', 50)] });
    expect(m).toMatchObject({ price: 90, spinId: 'spin-90', skuId: 'sku-90', proteinLow: 14 });
  });
  it.each([
    ['a variant recipe', product('High Protein Paneer', '200 g', 90)],
    ['out of stock', product('Paneer', '200 g', 90, { isInStockAndAvailable: false })],
    ['another product', product('Paneer Tikka', '200 g', 90)],
    ['a missing id', product('Paneer', '200 g', 90, { spinId: '' })],
  ])('rejects %s', (_n, p) => expect(matchProduct(item('paneer-200'), { products: [p] })).toBeNull());
  it('does not mistake peanuts for tree nuts', () => {
    expect(matchProduct(item('peanuts-200'), { products: [product('Raw Peanuts', '200 g', 62)] })).not.toBeNull();
    expect(matchProduct(item('peanuts-200'), { products: [product('Peanuts and Mixed Nuts', '200 g', 62)] })).toBeNull();
  });
  it('rejects a name that mentions an allergen the item is not tagged with', () => {
    expect(matchProduct(item('roasted-chana-200'), { products: [product('Roasted Chana with Peanuts', '200 g', 60)] })).toBeNull();
    expect(matchProduct(item('peanut-butter-340'), { products: [product('Creamy Peanut Butter', '340 g', 150)] })).not.toBeNull();
    expect(matchProduct(item('peanut-butter-340'), { products: [product('Peanut Butter with Almond', '340 g', 150)] })).toBeNull();
  });
});

describe('cart responses', () => {
  const want = [{ spinId: 's1', skuId: 'k1', quantity: 2 }];
  const line = { spinId: 's1', skuId: 'k1', quantity: 2, isInStockAndAvailable: true };
  it('treats anything unfamiliar as not confirmed empty', () => {
    expect([{ items: [] }, { cartAbsent: true }, { items: [line] }, { items: [], unserviceableItems: [line] }, {}, null, 'x'].map(instamartCartState))
      .toEqual(['empty', 'empty', 'not-empty', 'not-empty', 'unknown', 'unknown', 'unknown']);
  });
  it('knows its own items', () => {
    expect(cartIsOurs({ items: [line] }, want)).toBe(true);
    expect(cartIsOurs({ items: [line, { ...line, spinId: 'other' }] }, want)).toBe(false);
    expect(cartIsOurs({ items: [{ ...line, quantity: 3 }] }, want)).toBe(false);
  });
  it('reports removed, reduced and missing items', () => {
    expect(unavailableItems({}, { items: [line] }, want)).toEqual([]);
    expect(unavailableItems({ reducedQuantityItems: [{ spinId: 's1' }] }, { items: [line] }, want)).toEqual(['s1']);
    expect(unavailableItems({}, { items: [] }, want)).toEqual(['s1']);
  });
  it('shows bill lines as returned and refuses an unreadable total', () => {
    const cart = { billBreakdown: { lineItems: [{ label: 'Any label', value: 'FREE' }], toPay: { label: 'To Pay', value: '₹1,234.50' } } };
    expect(toLiveBill(cart, new Date(0))).toMatchObject({ toPay: 1234.5, lines: [{ label: 'Any label', value: 'FREE' }] });
    expect(() => toLiveBill({ billBreakdown: { toPay: { value: 'soon' } } }, new Date())).toThrow();
    expect(['₹90', '-₹20', '', undefined].map(parseRupees)).toEqual([90, null, null, null]);
  });
});

describe('food cart responses', () => {
  const cart = (items: object[], extra = {}) => ({ data: { items, item_count: items.length, ...extra }, addressId: 'a' });
  const want = [{ menu_item_id: '7', quantity: 2 }];
  it('reads the nested cart', () => {
    expect([cart([]), cart([{ menu_item_id: 7 }]), {}, { data: {} }].map(foodCartState)).toEqual(['empty', 'not-empty', 'unknown', 'unknown']);
    expect(foodCartIsOurs(cart([{ menu_item_id: 7, quantity: 2 }]), want)).toBe(true);
    expect(foodCartIsOurs(cart([{ menu_item_id: 7, quantity: 2 }, { menu_item_id: 8, quantity: 1 }]), want)).toBe(false);
    expect(unavailableDishes(cart([{ menu_item_id: 7, quantity: 1 }]), want)).toEqual(['7']);
  });
  it('shows the bill as returned', () => {
    const bill = toFoodBill(cart([], { pricing: { item_total: 200, delivery_charge: 30, taxes_and_charges: 12.5, to_pay: 242.5 } }), new Date(0));
    expect(bill).toMatchObject({ toPay: 242.5, mode: 'LIVE' });
    expect(bill.lines.map((l) => l.value)).toEqual(['₹200', '₹30', '₹12.5']);
    expect(() => toFoodBill(cart([]), new Date())).toThrow();
  });
});

describe('privacy and protocol', () => {
  it('passes on neither address text nor phone numbers', () => {
    const out = JSON.stringify(toAddresses({ addresses: [{ id: 'a1', addressLine: '12 Secret Road', phoneNumber: '9999999999', addressCategory: 'Home', addressTag: 'Secret name' }] }));
    expect(out).toBe('[{"id":"a1","label":"Home (1)"}]');
  });
  it('hides address ids in the trace', () => expect(redact({ query: 'curd', addressId: 'a1' })).toBe('{"query":"curd","addressId":"[hidden]"}'));
  it('reads structuredContent as the data itself, as Swiggy documents', () => {
    expect(readToolData({ structuredContent: { addresses: [1] }, content: [{ type: 'text', text: 'prose' }] })).toEqual({ addresses: [1] });
    // get_food_cart and get_restaurant_details really do have a field called data: it must survive.
    expect(readToolData({ structuredContent: { data: { items: [] }, addressId: 'a' } })).toEqual({ data: { items: [] }, addressId: 'a' });
  });
  it('falls back to the JSON envelope in text, keeping its siblings', () => {
    const text = JSON.stringify({ success: true, data: { restaurants: [1] }, message: 'ok', next: 2 });
    expect(readToolData({ content: [{ type: 'text', text }] })).toEqual({ next: 2, restaurants: [1] });
    expect(() => readToolData({ content: [{ type: 'text', text: 'Here are some restaurants' }] })).toThrow();
  });
  it('finds failures wherever Swiggy puts them', () => {
    expect(() => readToolData({ structuredContent: { success: false, error: { message: 'No' } } })).toThrow('No');
    expect(() => readToolData({ content: [{ type: 'text', text: '{"success":false,"error":{"message":"Nope"}}' }] })).toThrow('Nope');
    expect(() => readToolData({ isError: true, content: [{ type: 'text', text: '{"success":true}' }] })).toThrow();
  });
  it('reports shapes without any values', () => {
    expect(shapeOf({ phone: '9999999999', a: [{ b: 1 }], '12 Secret Road': true })).toBe('{ phone: string, a: [{ b: number }], (key): boolean }');
  });
  it('loads images only from Swiggy', () => {
    expect(image('https://media-assets.swiggy.com/x.png')).toBeTruthy();
    expect([image('https://evilswiggy.com/x'), image('http://a.swiggy.com/x'), image('https://evil.test/.swiggy.com/x')]).toEqual([undefined, undefined, undefined]);
  });
  it('runs live on localhost unless given an HTTPS address', () => {
    expect([undefined, '', 'https://my-app.vercel.app/'].map(appOrigin)).toEqual(['http://localhost:3000', 'http://localhost:3000', 'https://my-app.vercel.app']);
    expect(() => appOrigin('http://my-app.vercel.app')).toThrow(/https/);
  });
  it('finds its own address on Vercel, and lets APP_ORIGIN win', () => {
    const vercel = { VERCEL_PROJECT_PRODUCTION_URL: 'a.vercel.app', VERCEL_BRANCH_URL: 'a-git-x.vercel.app' };
    expect([{ ...vercel, VERCEL_ENV: 'production' }, { ...vercel, VERCEL_ENV: 'preview' }, vercel, { ...vercel, VERCEL_ENV: 'production', APP_ORIGIN: 'https://b.com' }].map(hostedAt))
      .toEqual(['https://a.vercel.app', 'https://a-git-x.vercel.app', undefined, 'https://b.com']);
  });
  it('builds an S256 authorize link', () => {
    const { challenge, state } = pkce();
    const u = new URL(authorizeUrl('cid', challenge, state));
    expect(Object.fromEntries(u.searchParams)).toMatchObject({ response_type: 'code', client_id: 'cid', code_challenge_method: 'S256', scope: 'mcp:tools', redirect_uri: 'http://localhost:3000/api/auth/callback' });
    expect(challenge).toMatch(/^[\w-]{43}$/);
  });
});
