/**
 * Everything MacroCFO does with Swiggy. The same code runs in both modes: in the
 * browser against the simulator, and on the server against the real MCP servers.
 * Each op returns only what the screens need. Addresses, phone numbers and names are dropped here.
 */
import { MAX_QTY } from '../solver';
import type {
  CatalogItem, CheckRow, CouponView, Diet, DishView, EventView, FoodOption, LiveAddress, LiveBill, MenuView, PastOrder, ProductView,
  RestaurantView, ShowView, TableDetail, TableView, TrackView,
} from '../types';
import { CATALOG, dishProtein, FOOD_AS_OF, INSTAMART_AS_OF, MEALS, modeFor, priceLocalFood } from './adapters';
import type { Swiggy } from './client';
import type { Service } from './guard';
import {
  allergensInName, arr, cartIsOurs, foodCartIsOurs, foodCartState, image, instamartCartState, matchProduct, nameMatches, num, obj, parsePack,
  parseRupees, str, toAddresses, toFoodBill, toLiveBill, unavailableDishes, unavailableItems, variations,
} from './live';
import { shapeOf } from './protocol';

type Obj = Record<string, unknown>;
export interface OpContext { swiggy: Swiggy; sim: boolean; now: Date }
export class BadRequest extends Error { override name = 'BadRequest'; }

const need = (p: Obj, key: string): string => {
  const v = p[key];
  if (typeof v !== 'string' || !v.trim() || v.length > 200) throw new BadRequest(`Missing ${key}.`);
  return v.trim();
};
const coords = (p: Obj) => {
  const latitude = num(p.latitude);
  const longitude = num(p.longitude);
  if (latitude === undefined || longitude === undefined || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) throw new BadRequest('Missing location.');
  return { latitude, longitude };
};
const dietOf = (v: unknown): Diet => (v === 'egg' || v === 'nonveg' ? v : 'veg');
const allowed = (user: Diet, d: Diet) => d === 'veg' || user === 'nonveg' || (user === 'egg' && d === 'egg');
const isId = (v: unknown): v is string | number => (typeof v === 'string' && v !== '') || typeof v === 'number';

/* ---------- views ---------- */

function productViews(data: unknown): ProductView[] {
  return variations(data).map((v) => {
    const known = CATALOG.find((i) => nameMatches(i, v.name));
    const pack = parsePack(v.pack);
    const want = known?.match?.pack;
    const scaled = known && want && pack && pack.unit === want.unit
      ? known.proteinLow * known.servingsPerPack * (pack.amount / want.amount) : null;
    return {
      key: v.skuId, name: v.name, pack: v.pack, price: v.price, mrp: v.mrp, imageUrl: v.imageUrl, spinId: v.spinId, skuId: v.skuId,
      proteinG: scaled === null ? null : Math.round(scaled),
      allergens: [...new Set([...(known?.allergens ?? []), ...allergensInName(v.name)])], needs: known?.needs ?? [], maxQty: Math.min(5, v.maxQty),
    };
  });
}

function dishView(i: Obj, sim: boolean, place: { id: string; name: string }): DishView | null {
  const id = i.menu_item_id ?? i.id;
  const price = num(i.price);
  if (!isId(id) || !str(i.name) || price === undefined || price <= 0) return null;
  const name = str(i.name);
  // Curated sample meals carry allergen tags. A real listing never does, so it stays unknown.
  const meal = sim ? MEALS.find((m) => m.name === name) : undefined;
  const dish = dishProtein(name);
  const diet: Diet = i.isVeg === true ? 'veg' : /\b(egg|anda)\b/i.test(name) && !/chicken|mutton|fish|prawn/i.test(name) ? 'egg' : 'nonveg';
  return {
    id: String(id), name, price, diet, proteinG: meal?.proteinLow ?? dish?.proteinLow ?? null, allergens: meal?.allergens ?? 'unknown',
    restaurantId: place.id, restaurantName: place.name, rating: i.rating === undefined ? undefined : String(i.rating), imageUrl: image(i.imageUrl),
    description: str(i.description) || undefined, inStock: i.inStock === undefined || i.inStock === true || (num(i.inStock) ?? 0) > 0,
    bestseller: i.isBestseller === true, needsChoice: i.hasVariants === true,
  };
}
const menuSearch = (data: unknown, sim: boolean) => arr(obj(data).items)
  .map((i) => (isId(i.restaurant_id) ? dishView(i, sim, { id: String(i.restaurant_id), name: str(i.restaurant_name) || 'Restaurant' }) : null))
  .filter((d): d is DishView => d !== null);

const restaurantView = (r: Obj): RestaurantView => ({
  id: isId(r.id) ? String(r.id) : '', name: str(r.name), cuisines: (Array.isArray(r.cuisines) ? r.cuisines : []).map(String), rating: num(r.avgRating),
  ratings: str(r.totalRatings) || str(r.totalRatingsString) || undefined, costForTwo: str(r.costForTwo) || str(r.costForTwoMessage) || undefined,
  area: str(r.areaName) || undefined, distanceKm: num(r.distanceKm),
  time: str(r.deliveryTimeRange) || str(r.slaString) || (num(r.deliveryTimeMinutes ?? r.deliveryTime) ? `${num(r.deliveryTimeMinutes ?? r.deliveryTime)} mins` : undefined),
  veg: r.veg === true, offer: str(r.offer) || undefined, imageUrl: image(r.imageUrl),
  open: r.availabilityStatus === undefined ? r.isOpen !== false : r.availabilityStatus === 'OPEN', nextOpen: str(r.nextOpenTime) || undefined,
});

/** True or false when the date is readable, null when it is not. Never assumes. */
export function inMonth(value: string, now: Date): boolean | null {
  const n = /^\d{10,13}$/.test(value) ? Number(value) * (value.length === 10 ? 1000 : 1) : Date.parse(value);
  if (Number.isNaN(n)) return null;
  const d = new Date(n);
  return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

const eventView = (e: Obj): EventView => ({ id: String(e.eventId ?? ''), name: str(e.eventName), venue: str(e.venueName), area: str(e.area), date: str(e.date), price: str(e.price) });

/* ---------- plan candidates ---------- */

const MEAL_SEARCHES: [string, Diet][] = [['dal', 'veg'], ['rajma', 'veg'], ['paneer', 'veg'], ['egg curry', 'egg'], ['chicken curry', 'nonveg']];

/** A live dish at 1 or 2 portions; a curated sample meal is already a full plate. */
function foodOptions(d: DishView, sim: boolean): FoodOption[] {
  if (d.proteinG === null || !d.inStock || d.needsChoice) return [];
  const fullPlate = sim && MEALS.some((m) => m.name === d.name);
  return Array.from({ length: fullPlate ? 1 : MAX_QTY }, (_, i) => i + 1).map((quantity) => ({
    id: `${d.id}x${quantity}`, name: quantity > 1 ? `${d.name} × ${quantity}` : d.name, restaurantId: d.restaurantId, restaurantName: d.restaurantName,
    price: d.price * quantity, unitPrice: d.price, quantity, menuItemId: d.id, imageUrl: d.imageUrl,
    bill: { ...priceLocalFood(d.price * quantity), ...(!sim && { liveItemPrices: true }) },
    proteinLow: d.proteinG! * quantity, diet: d.diet, allergens: d.allergens, source: 'estimate' as const,
  }));
}

/* ---------- ops ---------- */

const ops = {
  async addresses({ swiggy }: OpContext): Promise<{ addresses: LiveAddress[]; suggested: string | null }> {
    const addresses: LiveAddress[] = [];
    let suggested: string | null = null;
    for (let page = 1; page <= 5; page++) {
      const data = obj(await swiggy.read('im', 'get_addresses', { page }));
      addresses.push(...toAddresses(data));
      if (page === 1) suggested = str(obj(data.resolution).defaultAddressId) || null;
      if (obj(data.pagination).hasMore !== true) break;
    }
    return { addresses: addresses.map((a, i) => ({ ...a, label: a.label.replace(/\d+/, String(i + 1)) })), suggested };
  },

  /** Priced, in-stock choices for the weekly solver. Allergies and equipment are filtered later, on the device. */
  async candidates({ swiggy, sim }: OpContext, p: Obj): Promise<{ items: CatalogItem[]; food: FoodOption[]; missing: string[] }> {
    const addressId = need(p, 'addressId');
    const diet = dietOf(p.diet);
    const items: CatalogItem[] = [];
    const missing: string[] = [];
    for (const item of CATALOG) { // one after another: Swiggy asks clients not to send bursts
      if (!item.match || !allowed(diet, item.diet)) continue;
      const found = matchProduct(item, await swiggy.read('im', 'search_products', { query: item.match.query, addressId }));
      if (found) items.push(found); else missing.push(item.name);
    }
    const dishes = new Map<string, DishView>();
    for (const [query, d] of MEAL_SEARCHES) {
      if (!allowed(diet, d)) continue;
      const data = await swiggy.read('food', 'search_menu', { query, addressId, vegFilter: diet === 'veg' ? 1 : 0 });
      for (const x of menuSearch(data, sim)) if (allowed(diet, x.diet)) dishes.set(x.id, x);
    }
    return { items, missing, food: [...dishes.values()].flatMap((d) => foodOptions(d, sim)) };
  },

  async products({ swiggy }: OpContext, p: Obj): Promise<{ products: ProductView[] }> {
    return { products: productViews(await swiggy.read('im', 'search_products', { query: need(p, 'query'), addressId: need(p, 'addressId') })) };
  },
  async goTo({ swiggy }: OpContext, p: Obj): Promise<{ products: ProductView[] }> {
    return { products: productViews(await swiggy.read('im', 'your_go_to_items', { addressId: need(p, 'addressId') })) };
  },

  async restaurants({ swiggy, sim }: OpContext, p: Obj): Promise<{ restaurants: RestaurantView[]; dishes: DishView[] }> {
    const query = need(p, 'query');
    const addressId = need(p, 'addressId');
    const diet = dietOf(p.diet);
    const found = obj(await swiggy.read('food', 'search_restaurants', { query, addressId }));
    const menu = await swiggy.read('food', 'search_menu', { query, addressId, vegFilter: diet === 'veg' ? 1 : 0 });
    return {
      restaurants: arr(found.restaurants).map(restaurantView).filter((r) => r.id && r.name),
      dishes: menuSearch(menu, sim).filter((d) => allowed(diet, d.diet)),
    };
  },
  async menu({ swiggy, sim }: OpContext, p: Obj): Promise<MenuView> {
    const restaurantId = need(p, 'restaurantId');
    const diet = dietOf(p.diet);
    const data = obj(await swiggy.read('food', 'get_restaurant_menu', { restaurantId, addressId: need(p, 'addressId'), page: num(p.page) ?? 1 }));
    const restaurant = { ...restaurantView(obj(data.restaurant)), id: restaurantId };
    const flat = arr(data.categories).flatMap((c) => (Array.isArray(c.subcategories) ? arr(c.subcategories) : [c]));
    return {
      restaurant, page: num(data.page) ?? 1, hasMore: data.hasMore === true,
      sections: flat.map((c) => ({
        title: str(c.title), dishes: arr(c.items).map((i) => dishView(i, sim, restaurant)).filter((d): d is DishView => d !== null && allowed(diet, d.diet)),
      })).filter((s) => s.dishes.length),
    };
  },
  async coupons({ swiggy }: OpContext, p: Obj): Promise<{ coupons: CouponView[] }> {
    const data = obj(await swiggy.read('food', 'fetch_food_coupons', { restaurantId: need(p, 'restaurantId'), addressId: need(p, 'addressId') }));
    return {
      coupons: arr(data.coupon_sections).flatMap((s) => arr(s.coupons)).filter((c) => str(c.id)).map((c) => ({
        code: str(c.id), title: str(c.title), detail: str(c.subtitle) || str(c.description), applicable: c.applicable === true,
      })),
    };
  },

  /** Food gives at most 15 recent orders and Instamart 15 days, so a month's total can be incomplete. */
  async orders({ swiggy, now }: OpContext, p: Obj): Promise<{ orders: PastOrder[] }> {
    const food = obj(await swiggy.read('food', 'get_food_orders', { addressId: need(p, 'addressId'), orderCount: 15 }));
    const im = obj(await swiggy.read('im', 'get_orders', { count: 20 }));
    return {
      orders: [
        ...arr(food.orders).map((o): PastOrder => ({
          id: str(o.orderId), service: 'food', from: str(o.restaurantName), items: str(o.orderedItems), total: parseRupees(o.orderTotal) ?? num(o.orderTotal) ?? null,
          when: str(o.orderedTime), thisMonth: inMonth(str(o.orderedTime), now), status: str(o.orderDeliveryStatus) || str(o.orderStatus),
          active: o.isActiveOrder === true, cancelled: /cancel/i.test(`${str(o.orderStatus)} ${str(o.orderDeliveryStatus)}`), fees: null,
        })),
        ...arr(im.orders).map((o): PastOrder => {
          const bill = obj(o.billDetails);
          const fees = (num(bill.deliveryFee) ?? 0) + (num(bill.packagingFee) ?? 0);
          return {
            id: str(o.orderId), service: 'im', from: 'Instamart', items: arr(o.items).map((i) => `${num(i.quantity) ?? 1} × ${str(i.name)}`).join(', '),
            total: num(o.totalAmount) ?? null, when: str(o.createdAt), thisMonth: inMonth(str(o.createdAt), now),
            status: str(o.currentStatus) || str(o.status), active: o.isActive === true, cancelled: /cancel/i.test(`${str(o.status)} ${str(o.currentStatus)}`),
            fees: o.billDetails ? fees : null,
          };
        }),
      ],
    };
  },
  async orderDetails({ swiggy }: OpContext, p: Obj): Promise<{ lines: { label: string; value: string }[] }> {
    const o = obj(obj(await swiggy.read('food', 'get_food_order_details', { orderId: need(p, 'orderId') })).order);
    const line = (label: string, v: unknown, sign = '') => (num(v) ? [{ label, value: `${sign}₹${num(v)}` }] : []);
    return {
      lines: [
        ...arr(o.order_items).map((i) => ({ label: `${String(i.quantity ?? 1)} × ${str(i.name)}`, value: str(i.final_price) ? `₹${str(i.final_price)}` : '' })),
        ...line('Delivery fee', o.order_delivery_charge), ...line('Tax', o.order_tax), ...line('Discount', o.order_discount, '−'), ...line('Total', o.order_total),
      ],
    };
  },
  async track({ swiggy }: OpContext, p: Obj): Promise<TrackView> {
    const orderId = need(p, 'orderId');
    const data = obj(p.service === 'im'
      ? await swiggy.read('im', 'get_delivery_status', { orderId, addressId: need(p, 'addressId') })
      : await swiggy.read('food', 'get_food_delivery_status', { orderId }));
    let status = str(data.statusText);
    let eta = str(data.etaText);
    if (p.service !== 'im' && (!status || data.disabled === true)) {
      const o = arr(obj(await swiggy.read('food', 'track_food_order', { orderId })).orders)[0] ?? {};
      status = [str(o.title), str(o.subtitle)].filter(Boolean).join('. ');
      eta = eta || str(o.etaText);
    }
    return {
      status: status || 'No status from Swiggy yet', eta: eta || null, done: data.delivered === true, cancelled: data.cancelled === true,
      unavailable: data.disabled === true, pollSec: Math.max(10, num(data.pollIntervalSec) ?? 30),
    };
  },

  async tables({ swiggy }: OpContext, p: Obj): Promise<{ tables: TableView[] }> {
    const data = obj(await swiggy.read('dineout', 'search_restaurants_dineout', { query: need(p, 'query'), ...coords(p), limit: 10 }));
    return {
      tables: arr(data.restaurants).map((r) => ({
        id: String(r.id ?? ''), name: str(r.name), cuisines: (Array.isArray(r.cuisine) ? r.cuisine : []).map(String), area: str(r.area) || str(r.locality),
        rating: str(obj(r.rating).value), costForTwo: str(r.costForTwo), distance: str(r.distance) || undefined,
        offer: str(arr(r.offers)[0]?.offerTitle) || undefined, imageUrl: image(r.imageUrl),
      })).filter((t) => t.id && t.name),
    };
  },
  async table({ swiggy, now }: OpContext, p: Obj): Promise<TableDetail> {
    const at = coords(p);
    const restaurantId = need(p, 'restaurantId');
    const raw = obj(await swiggy.read('dineout', 'get_restaurant_details', { restaurantId, ...at }));
    const info = obj(raw.data ?? raw);
    const r = obj(info.restaurant);
    const date = new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10); // today in India
    const slots = obj(await swiggy.read('dineout', 'get_available_slots', { restaurantId, date, ...at }));
    return {
      timings: str(r.timings), address: str(r.address), amenities: (Array.isArray(info.amenities) ? info.amenities : []).map(String), deals: arr(r.deals).map((d) => str(d.title)).filter(Boolean),
      slots: arr(slots.slots).filter((s) => (num(s.availableInventory) ?? 0) > 0).map((s) => {
        const deals = arr(s.deals).filter((d) => d.soldOut !== true);
        const free = s.isFree === true || deals.some((d) => d.isFree === true);
        const deal = deals.find((d) => d.isFree === true) ?? deals[0] ?? {};
        return { day: str(s.dateStr), time: str(s.displayTime), group: str(s.slotGroupName), free, deal: str(deal.title) || (free ? 'Free booking' : str(deal.displayFee)) };
      }),
    };
  },

  async events({ swiggy }: OpContext, p: Obj): Promise<{ events: EventView[]; chips: { id: string; label: string }[] }> {
    const at = coords(p);
    const chip = str(p.chip);
    const query = str(p.query).trim();
    if (query && !chip) { // an artist or show name: at most four suggestions
      const found = obj(await swiggy.read('scenes', 'search_events', { query, ...at }));
      return { chips: [], events: arr(found.suggestions).map((e) => ({ ...eventView(e), venue: str(e.location) })).filter((e) => e.id && e.name) };
    }
    const data = obj(chip ? await swiggy.read('scenes', 'get_events_collection', { collectionIdentifier: chip, ...at })
      : await swiggy.read('scenes', 'discover_events', at));
    return {
      events: arr(data.events).map(eventView).filter((e) => e.id && e.name),
      chips: arr(data.collectionChips).map((c) => ({ id: String(c.collectionIdentifier ?? ''), label: str(c.label) })).filter((c) => c.id && c.label),
    };
  },
  async shows({ swiggy }: OpContext, p: Obj): Promise<{ address: string; shows: ShowView[] }> {
    const at = coords(p);
    const eventId = need(p, 'eventId');
    const event = obj(await swiggy.read('scenes', 'get_event_details', { eventId, ...at }));
    const venueId = str(event.venueId);
    const listing = obj(obj(await swiggy.read('scenes', 'list_event_shows', { eventId, ...(venueId && { venueId }), ...at })).eventShowListing);
    return {
      address: str(event.formattedAddress),
      shows: arr(listing.dateGroupedEventShow).flatMap((g) => arr(g.eventShow)).filter((s) => s.availableSeats !== 0).slice(0, 12)
        .map((s) => ({ when: str(s.show_time_ist), tickets: arr(s.tickets).map((t) => ({ title: str(t.ticketTitle), price: num(t.price) ?? null })) })),
    };
  },

  /**
   * Fills an empty cart and reads Swiggy's own bill. The cart is then cleared, or left
   * for the user to order from in the Swiggy app if they asked for that.
   */
  async price({ swiggy, sim, now }: OpContext, p: Obj): Promise<{ bill: LiveBill | null; kept: boolean; cleared: boolean; unavailable: string[] }> {
    const addressId = need(p, 'addressId');
    const lines = arr(p.lines);
    const quantityOk = (q: unknown): q is number => Number.isInteger(q) && (q as number) >= 1 && (q as number) <= 5;
    if (!lines.length || lines.length > 10 || !lines.every((l) => quantityOk(l.quantity))) throw new BadRequest('Check the items and quantities.');
    const consent = p.consent === true;
    const keep = p.keep === true;
    if (p.service === 'im') {
      const want = lines.map((l) => ({ spinId: need(l, 'spinId'), skuId: need(l, 'skuId'), quantity: l.quantity as number }));
      const r = await swiggy.priceCart({
        service: 'im', consent, readArgs: {}, clearArgs: {}, writeArgs: { selectedAddressId: addressId, items: want },
        cartState: instamartCartState, isOurs: (c) => cartIsOurs(c, want), keepIf: (w, c) => keep && !unavailableItems(w, c, want).length,
      });
      const unavailable = unavailableItems(r.written, r.cart, want);
      return { kept: r.kept, cleared: r.cleared, unavailable, bill: unavailable.length ? null : toLiveBill(r.cart, now, sim ? modeFor(INSTAMART_AS_OF) : 'LIVE') };
    }
    const want = lines.map((l) => ({ menu_item_id: need(l, 'menuItemId'), quantity: l.quantity as number }));
    const restaurantName = need(p, 'restaurantName');
    const r = await swiggy.priceCart({
      service: 'food', consent, readArgs: { addressId, restaurantName }, clearArgs: {},
      writeArgs: { restaurantId: need(p, 'restaurantId'), restaurantName, addressId, cartItems: want },
      cartState: foodCartState, isOurs: (c) => foodCartIsOurs(c, want), keepIf: (_w, c) => keep && !unavailableDishes(c, want).length,
    });
    const unavailable = unavailableDishes(r.cart, want);
    return { kept: r.kept, cleared: r.cleared, unavailable, bill: unavailable.length ? null : toFoodBill(r.cart, now, sim ? modeFor(FOOD_AS_OF) : 'LIVE') };
  },

  /** Calls the read tools once and compares each answer with what MacroCFO expects. Returns field names, never values. */
  async selfCheck({ swiggy }: OpContext, p: Obj): Promise<{ rows: CheckRow[] }> {
    const addressId = need(p, 'addressId');
    const at = { latitude: 12.9716, longitude: 77.5946 }; // central Bengaluru
    const rows: CheckRow[] = [];
    const tests: [Service, string, Obj, (d: unknown) => string | null][] = [
      ['im', 'get_addresses', { page: 1 }, (d) => (toAddresses(d).length ? null : 'no addresses read')],
      ['im', 'search_products', { query: 'curd', addressId }, (d) => (variations(d).length ? null : 'no products read')],
      ['im', 'your_go_to_items', { addressId }, (d) => (Array.isArray(obj(d).products) ? null : 'no product list')],
      ['im', 'get_cart', {}, (d) => (instamartCartState(d) === 'unknown' ? 'cannot tell if the cart is empty' : null)],
      ['im', 'get_orders', { count: 5 }, (d) => (Array.isArray(obj(d).orders) ? null : 'no order list')],
      ['food', 'search_restaurants', { query: 'thali', addressId }, (d) => (arr(obj(d).restaurants).length ? null : 'no restaurants read')],
      ['food', 'search_menu', { query: 'dal tadka', addressId, vegFilter: 1 }, (d) => (menuSearch(d, false).length ? null : 'no dishes read')],
      ['food', 'get_food_cart', { addressId }, (d) => (foodCartState(d) === 'unknown' ? 'cannot tell if the cart is empty' : null)],
      ['food', 'get_food_orders', { addressId, orderCount: 5 }, (d) => (Array.isArray(obj(d).orders) ? null : 'no order list')],
      ['dineout', 'search_restaurants_dineout', { query: 'buffet', ...at, limit: 3 }, (d) => (arr(obj(d).restaurants).length ? null : 'no restaurants read')],
      ['scenes', 'discover_events', at, (d) => (Array.isArray(obj(d).events) ? null : 'no event list')],
    ];
    for (const service of ['im', 'food', 'dineout', 'scenes'] as const) {
      let offered: string[];
      try { offered = await swiggy.listTools(service); } catch (e) {
        if (e instanceof Error && e.name === 'SignedOutError') throw e;
        rows.push({ service, tool: 'connect', ok: false, note: e instanceof Error ? e.message : 'failed', shape: '' });
        continue;
      }
      for (const [s, tool, args, check] of tests) {
        if (s !== service) continue;
        if (!offered.includes(tool)) { rows.push({ service, tool, ok: false, note: 'not offered to this account', shape: '' }); continue; }
        try {
          const data = await swiggy.read(service, tool, args);
          const problem = check(data);
          rows.push({ service, tool, ok: !problem, note: problem ?? 'read correctly', shape: shapeOf(data) });
        } catch (e) {
          if (e instanceof Error && e.name === 'SignedOutError') throw e;
          rows.push({ service, tool, ok: false, note: e instanceof Error ? e.message : 'failed', shape: '' });
        }
      }
    }
    return { rows };
  },
};

export type OpName = keyof typeof ops;
export type OpResult<K extends OpName> = Awaited<ReturnType<(typeof ops)[K]>>;
export const isOp = (v: unknown): v is OpName => typeof v === 'string' && Object.hasOwn(ops, v);
export const runOp = <K extends OpName>(name: K, ctx: OpContext, params: Obj): Promise<OpResult<K>> =>
  (ops[name] as (c: OpContext, p: Obj) => Promise<OpResult<K>>)(ctx, params);
