/**
 * A stand-in for Swiggy that answers tool calls in the response shapes from Swiggy's
 * docs, using only local sample data. Simulated mode runs the same code as live mode.
 */
import world from '@/data/sim-world.json';
import type { TraceEntry } from '../types';
import { CATALOG, FEES, MEALS } from './adapters';
import { billFromObservations } from '../bill';
import type { Swiggy } from './client';
import { createGuard, type CallTool } from './guard';
import { arr, num, str } from './live';
import { redact } from './protocol';

type Args = Record<string, unknown>;
type SimDish = { id: string; name: string; price: number; isVeg: boolean; isBestseller?: boolean; description?: string; restaurantId: string; restaurantName: string };

const DISHES: (SimDish & { section: string })[] = world.restaurants.flatMap((r) => r.menu.flatMap(([section, dishes]) =>
  (dishes as (string | { name: string; price: number; isVeg: boolean; isBestseller: boolean; description: string })[]).map((d, i) => {
    const place = { restaurantId: r.id, restaurantName: r.name, section: section as string };
    if (typeof d !== 'string') return { ...d, ...place, id: `${r.id}-${section}-${i}`.replace(/\s/g, '-') };
    const meal = MEALS.find((m) => m.id === `sample-${d}`);
    if (!meal) throw new Error(`sim-world.json names unknown meal "${d}"`);
    return { id: meal.id, name: meal.name, price: meal.price, isVeg: meal.diet === 'veg', ...place };
  })));

const product = (i: (typeof CATALOG)[number]) => ({
  displayName: i.name, brand: 'Sample', inStock: true, isAvail: true, productId: i.id, parentProductId: i.id,
  variations: [{
    spinId: `sim-${i.id}`, skuId: `sim-${i.id}`, displayName: i.name, brandName: 'Sample', isInStockAndAvailable: true,
    quantityDescription: i.match!.pack.unit === 'count' ? `${i.match!.pack.amount} pieces` : `${i.match!.pack.amount} ${i.match!.pack.unit}`,
    price: { mrp: i.price, offerPrice: i.price },
  }],
});
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString();
const rs = (n: number) => `₹${n}`;

function createSimCall(): CallTool {
  let im: { spinId: string; skuId: string; quantity: number }[] = [];
  let food: { restaurant: string; items: { menu_item_id: string; quantity: number }[] } | null = null;
  const matches = (name: string, q: unknown) => str(q).toLowerCase().split(/\s+/).every((w) => name.toLowerCase().includes(w.replace(/s$/, '')));

  const imCart = () => {
    const items = im.map((l) => {
      const c = CATALOG.find((x) => `sim-${x.id}` === l.skuId)!;
      return { ...l, productId: c.id, itemName: c.name, isInStockAndAvailable: true, mrp: c.price, discountedFinalPrice: c.price };
    });
    if (!items.length) return { cartTotalAmount: rs(0), items, cartAbsent: true };
    const bill = billFromObservations(items.reduce((t, i) => t + i.mrp * i.quantity, 0), FEES.instamart, null, 'SAMPLE');
    return {
      cartTotalAmount: rs(bill.toPay), items,
      billBreakdown: {
        lineItems: [{ label: 'Item total', value: rs(bill.itemTotal) }, ...bill.fees.map((f) => ({ label: f.label, value: rs(f.amount) })), { label: 'Taxes', value: rs(bill.taxes) }],
        toPay: { label: 'To pay', value: rs(bill.toPay) },
      },
    };
  };
  const foodCart = () => {
    const items = (food?.items ?? []).map((l) => {
      const d = DISHES.find((x) => x.id === l.menu_item_id)!;
      return { menu_item_id: d.id, name: d.name, quantity: l.quantity, subtotal: d.price * l.quantity, total: d.price * l.quantity, final_price: d.price * l.quantity, in_stock: true };
    });
    if (!items.length) return { data: { items, item_count: 0 }, addressId: 'sim-home' };
    const bill = billFromObservations(items.reduce((t, i) => t + i.total, 0), FEES.food, null, 'SAMPLE');
    const delivery = bill.fees.find((f) => /delivery/i.test(f.label))?.amount ?? 0;
    return { data: { items, item_count: items.length, pricing: { item_total: bill.itemTotal, delivery_charge: delivery, taxes_and_charges: bill.toPay - bill.itemTotal - delivery, to_pay: bill.toPay } }, addressId: 'sim-home' };
  };
  const restaurant = (r: (typeof world.restaurants)[number]) => {
    const { menu: _menu, closed, ...rest } = r as typeof r & { closed?: boolean };
    return { ...rest, availabilityStatus: closed ? 'CLOSED' : 'OPEN', isOpen: !closed };
  };
  const dish = (d: SimDish) => ({ name: d.name, price: d.price, isVeg: d.isVeg, menu_item_id: d.id, id: d.id, inStock: 1, restaurant_id: d.restaurantId, restaurant_name: d.restaurantName, isBestseller: d.isBestseller ?? false, description: d.description });
  const open = (id: string) => !(world.restaurants.find((r) => r.id === id) as { closed?: boolean } | undefined)?.closed;

  const tools: Record<string, (a: Args) => unknown> = {
    get_addresses: () => ({ addresses: [{ id: 'sim-home', addressCategory: 'Home', addressLine: '', phoneNumber: '' }], pagination: { page: 1, hasMore: false }, resolution: { defaultAddressId: 'sim-home' } }),
    search_products: (a) => ({ nextOffset: '', products: CATALOG.filter((i) => matches(i.name, a.query) || i.match?.query === a.query).map(product) }),
    your_go_to_items: () => ({ nextOffset: '', products: CATALOG.filter((i) => world.goTo.includes(i.id)).map(product) }),
    get_cart: imCart,
    update_cart: (a) => { im = arr(a.items).map((i) => ({ spinId: str(i.spinId), skuId: str(i.skuId), quantity: num(i.quantity) ?? 1 })); return imCart(); },
    clear_cart: () => { im = []; return { verified: true }; },
    search_restaurants: (a) => ({
      restaurants: world.restaurants.filter((r) => [r.name, ...r.cuisines, ...DISHES.filter((d) => d.restaurantId === r.id).map((d) => d.name)].some((n) => matches(n, a.query))).map(restaurant), dishes: [], query: a.query,
    }),
    search_menu: (a) => ({ items: DISHES.filter((d) => open(d.restaurantId) && matches(d.name, a.query) && (a.vegFilter !== 1 || d.isVeg)).map(dish), query: a.query, totalItems: 0, hasMore: false }),
    get_restaurant_menu: (a) => {
      const r = world.restaurants.find((x) => x.id === a.restaurantId);
      if (!r) throw new Error('Restaurant not found');
      return { restaurant: restaurant(r), categories: r.menu.map(([title]) => ({ title, items: DISHES.filter((d) => d.restaurantId === r.id && d.section === title).map(dish) })), page: 1, hasMore: false };
    },
    fetch_food_coupons: () => ({ coupon_sections: [{ title: 'Sample', coupons: world.coupons }], summary: {} }),
    get_food_cart: foodCart,
    update_food_cart: (a) => { food = { restaurant: str(a.restaurantId), items: arr(a.cartItems).map((i) => ({ menu_item_id: str(i.menu_item_id), quantity: num(i.quantity) ?? 1 })) }; return foodCart(); },
    flush_food_cart: () => { food = null; return { success: true }; },
    get_food_orders: () => ({ orders: world.foodOrders.map((o) => ({ orderId: o.orderId, restaurantId: o.restaurantId, restaurantName: o.restaurantName, orderTotal: rs(o.total), orderStatus: o.status, orderedItems: o.orderedItems, orderedTime: daysAgo(o.daysAgo), isActiveOrder: o.active })) }),
    get_food_order_details: (a) => {
      const o = world.foodOrders.find((x) => x.orderId === a.orderId);
      return { order: { order_items: (o?.orderedItems ?? '').split(', ').map((x) => ({ name: x.replace(/^\d+ x /, ''), quantity: x.split(' ')[0], final_price: '' })), order_total: o?.total } };
    },
    track_food_order: (a) => ({ orders: [{ orderId: a.orderId, title: 'On the way', subtitle: 'Sample order, nothing was placed', etaText: '12 mins', orderStatus: 'On the way' }] }),
    get_food_delivery_status: (a) => ({ orderId: a.orderId, etaText: '12 mins', statusText: 'On the way. Sample order, nothing was placed', delivered: false, cancelled: false, pollIntervalSec: 30 }),
    get_orders: () => ({ orders: world.imOrders.map((o) => ({ orderId: o.orderId, status: o.status, currentStatus: o.status, createdAt: daysAgo(o.daysAgo), totalAmount: o.itemTotal + o.deliveryFee + o.packagingFee, isActive: false, items: o.items.map(([name, quantity]) => ({ name, quantity })), billDetails: { itemTotal: o.itemTotal, deliveryFee: o.deliveryFee, packagingFee: o.packagingFee } })), hasMore: false }),
    get_delivery_status: (a) => ({ orderId: a.orderId, delivered: true, statusText: 'Delivered', pollIntervalSec: 30 }),
    search_restaurants_dineout: () => ({ restaurants: world.tables.map((t) => ({ ...t, locality: t.area, rating: { value: t.rating, count: 0 }, offers: t.offer ? [{ offerTitle: t.offer }] : [] })) }),
    get_restaurant_details: () => ({ data: { restaurant: { timings: 'Sample timings', address: 'Sample address', deals: [{ title: 'Sample table offer' }] }, amenities: ['Wi-Fi', 'Outdoor seating'] } }),
    get_available_slots: () => ({ slots: ['7:00 PM', '7:30 PM', '8:00 PM'].map((displayTime, slotId) => ({ slotId, displayTime, slotGroupName: 'Dinner', availableInventory: 4, dateStr: 'Today', isFree: true, deals: [] })) }),
    discover_events: () => ({ events: world.events, collectionChips: world.chips }),
    get_events_collection: (a) => ({ events: world.events.filter((e) => e.chip === a.collectionIdentifier) }),
    search_events: (a) => ({ suggestions: world.events.filter((e) => matches(e.eventName, a.query)).map((e) => ({ eventId: e.eventId, eventName: e.eventName, location: e.area })) }),
    get_event_details: (a) => ({ ...world.events.find((e) => e.eventId === a.eventId), venueId: 'sample-v', formattedAddress: 'Sample address' }),
    list_event_shows: () => ({ eventShowListing: { dateGroupedEventShow: [{ eventShow: [{ show_time_ist: 'Sample show, 7:30 pm', availableSeats: 20, tickets: [{ ticketTitle: 'General', price: 199 }] }] }] } }),
  };
  return async (_service, tool, args) => {
    const run = tools[tool];
    if (!run) throw new Error(`The simulator has no "${tool}".`);
    return structuredClone(run(args));
  };
}

const simCall = createSimCall();
export function simSwiggy(trace: TraceEntry[]): Swiggy {
  return {
    ...createGuard(async (service, tool, args) => {
      const data = await simCall(service, tool, args);
      trace.push({ service, tool, args: redact(args), status: 'simulated' });
      return data;
    }),
    listTools: async () => [],
  };
}
