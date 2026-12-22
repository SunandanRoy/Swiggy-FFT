import { describe, expect, it } from 'vitest';
import { createGuard, DENIED_TOOLS, type Service } from '@/lib/swiggy/guard';
import { inMonth, runOp, type OpContext, type OpName } from '@/lib/swiggy/ops';
import { simSwiggy } from '@/lib/swiggy/sim';
import { CATALOG, dishProtein } from '@/lib/swiggy/adapters';
import type { TraceEntry } from '@/lib/types';

const now = new Date('2026-10-15T12:00:00Z');
/** Answers in the field names from Swiggy's reference pages. Values are test data. */
function live(answers: Record<string, unknown>) {
  const calls: { service: Service; tool: string; args: Record<string, unknown> }[] = [];
  const guard = createGuard(async (service, tool, args) => {
    calls.push({ service, tool, args });
    if (!(tool in answers)) throw new Error(`no answer for ${tool}`);
    const a = answers[tool];
    return typeof a === 'function' ? a(args) : a;
  });
  const ctx: OpContext = { swiggy: { ...guard, listTools: async () => Object.keys(answers) }, sim: false, now };
  return { ctx, calls };
}
const at = { latitude: 12.9, longitude: 77.5 };
const dish = { name: 'Dal Tadka', price: 120, isVeg: true, menu_item_id: 'd1', inStock: 1, restaurant_id: 'r1', restaurant_name: 'R', hasVariants: false };

describe('live reads', () => {
  it('ranks unknown dishes without inventing protein, and never claims to know allergens', async () => {
    const { ctx } = live({ search_restaurants: { restaurants: [] }, search_menu: { items: [dish, { ...dish, menu_item_id: 'd2', name: 'Chef Surprise' }, { ...dish, menu_item_id: 'd3', price: 0 }] } });
    const r = await runOp('restaurants', ctx, { query: 'dal', addressId: 'a', diet: 'veg' });
    expect(r.dishes.map((d) => [d.id, d.proteinG, d.allergens])).toEqual([['d1', dishProtein('Dal Tadka')!.proteinLow, 'unknown'], ['d2', null, 'unknown']]);
  });
  it('plans only dishes with known protein, in stock and without a size to choose', async () => {
    const items = [dish, { ...dish, menu_item_id: 'd2', inStock: 0 }, { ...dish, menu_item_id: 'd3', hasVariants: true }, { ...dish, menu_item_id: 'd4', name: 'Mystery' }];
    const { ctx, calls } = live({ search_products: { products: [] }, search_menu: { items } });
    const r = await runOp('candidates', ctx, { addressId: 'a', diet: 'veg' });
    expect([...new Set(r.food.map((f) => f.menuItemId))]).toEqual(['d1']);
    expect(r.food.map((f) => [f.quantity, f.price])).toEqual([[1, 120], [2, 240]]);
    expect(r.items).toEqual([]);
    expect(r.missing).toEqual(CATALOG.filter((i) => i.match && i.diet === 'veg').map((i) => i.name));
    expect(calls.filter((c) => c.tool === 'search_menu').every((c) => c.args.vegFilter === 1)).toBe(true);
  });
  it('counts spending only from readable dates and totals', async () => {
    const o = { orderId: '1', restaurantName: 'R', orderTotal: '₹205', orderStatus: 'Delivered', orderedItems: 'x', orderedTime: '2026-10-02T10:00:00Z', isActiveOrder: false };
    const { ctx } = live({ get_food_orders: { orders: [o, { ...o, orderedTime: 'last week' }, { ...o, orderStatus: 'Cancelled' }] }, get_orders: { orders: [] } });
    const r = await runOp('orders', ctx, { addressId: 'a' });
    expect(r.orders.map((x) => [x.total, x.thisMonth, x.cancelled])).toEqual([[205, true, false], [205, null, false], [205, true, true]]);
    expect(inMonth('2026-09-30T00:00:00Z', now)).toBe(false);
  });
  it('reads event suggestions, which use different fields from event lists', async () => {
    const { ctx } = live({ search_events: { suggestions: [{ eventId: 'e', eventName: 'Show', location: 'Pune' }] } });
    expect((await runOp('events', ctx, { query: 'show', ...at })).events).toMatchObject([{ id: 'e', name: 'Show', venue: 'Pune' }]);
  });
  it('rejects missing or odd parameters before calling Swiggy', async () => {
    const { ctx, calls } = live({});
    await expect(runOp('products', ctx, { query: '', addressId: 'a' })).rejects.toThrow(/query/);
    await expect(runOp('tables', ctx, { query: 'x', latitude: 200, longitude: 0 })).rejects.toThrow(/location/);
    await expect(runOp('price', ctx, { service: 'im', consent: true, addressId: 'a', lines: [{ spinId: 's', skuId: 'k', quantity: 50 }] })).rejects.toThrow(/quantities/);
    expect(calls).toEqual([]);
  });
});

describe('live food cart', () => {
  const setup = () => {
    let items: { menu_item_id: string; quantity: number }[] = [];
    const cart = () => ({ data: { items: items.map((i) => ({ ...i, in_stock: true })), item_count: items.length, pricing: { item_total: 240, to_pay: 290 } }, addressId: 'a' });
    return live({
      get_food_cart: cart, flush_food_cart: () => { items = []; return {}; },
      update_food_cart: (a: { cartItems: typeof items }) => { items = a.cartItems; return cart(); },
    });
  };
  const params = { service: 'food', addressId: 'a', restaurantId: 'r1', restaurantName: 'R', lines: [{ menuItemId: 'd1', quantity: 2 }] };
  it('needs consent', async () => {
    const { ctx, calls } = setup();
    await expect(runOp('price', ctx, params)).rejects.toThrow(/consent/);
    expect(calls).toEqual([]);
  });
  it('sends the documented cartItems, reads the bill and empties the cart', async () => {
    const { ctx, calls } = setup();
    expect(await runOp('price', ctx, { ...params, consent: true })).toMatchObject({ kept: false, cleared: true, unavailable: [], bill: { toPay: 290 } });
    expect(calls.find((c) => c.tool === 'update_food_cart')!.args).toEqual({ restaurantId: 'r1', restaurantName: 'R', addressId: 'a', cartItems: [{ menu_item_id: 'd1', quantity: 2 }] });
  });
  it('leaves the cart filled when asked to', async () => {
    const { ctx, calls } = setup();
    expect(await runOp('price', ctx, { ...params, consent: true, keep: true })).toMatchObject({ kept: true });
    expect(calls.map((c) => c.tool)).not.toContain('flush_food_cart');
  });
});

describe('simulator', () => {
  it('answers every op, marks each call simulated, and never touches a denied tool', async () => {
    const trace: TraceEntry[] = [];
    const ctx: OpContext = { swiggy: simSwiggy(trace), sim: true, now };
    const a = { addressId: 'sim-home', diet: 'nonveg' };
    const jobs: [OpName, Record<string, unknown>][] = [
      ['addresses', {}], ['candidates', a], ['products', { ...a, query: 'eggs' }], ['goTo', a], ['restaurants', { ...a, query: 'dal' }], ['menu', { ...a, restaurantId: 'sample-a' }],
      ['coupons', { ...a, restaurantId: 'sample-a' }], ['orders', a], ['orderDetails', { orderId: 'sample-f1' }], ['track', { orderId: 'sample-f1' }], ['tables', { ...at, query: 'cafe' }],
      ['table', { ...at, restaurantId: 'sample-t1' }], ['events', at], ['events', { ...at, chip: '1' }], ['events', { ...at, query: 'mic' }], ['shows', { ...at, eventId: 'sample-e1' }],
    ];
    const empty: string[] = [];
    for (const [op, p] of jobs) {
      const result = await runOp(op, ctx, p);
      const lists = Object.values(result).filter(Array.isArray);
      if (lists.length && !lists.some((l) => l.length)) empty.push(`${op} ${JSON.stringify(p)}`);
    }
    expect(empty).toEqual([]);
    expect((await runOp('candidates', ctx, a)).missing).toEqual([]);
    expect(trace.every((t) => t.status === 'simulated' && t.latencyMs === undefined)).toBe(true);
    expect(trace.some((t) => (DENIED_TOOLS as readonly string[]).includes(t.tool))).toBe(false);
  });
});
