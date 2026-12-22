/** Every Swiggy MCP call goes through this file. */

/** Anything that orders, pays, books, applies a coupon or edits an address. */
export const DENIED_TOOLS = [
  'checkout', 'place_food_order', 'confirm_order', 'get_payment_options', 'check_payment_status',
  'create_address', 'delete_address', 'apply_food_coupon',
  'book_table', 'create_cart', 'place_event_order', 'create_event_cart',
] as const;

export const READ_TOOLS = [
  // Food
  'get_addresses', 'search_restaurants', 'get_restaurant_menu', 'search_menu', 'fetch_food_coupons', 'get_food_cart',
  'get_food_orders', 'get_food_order_details', 'track_food_order', 'get_food_delivery_status',
  // Instamart
  'search_products', 'your_go_to_items', 'get_cart', 'get_orders', 'get_delivery_status',
  // Dineout
  'search_restaurants_dineout', 'get_restaurant_details', 'get_available_slots',
  // Scenes
  'discover_events', 'get_events_collection', 'search_events', 'get_event_details', 'list_event_shows',
] as const;

export const CART_WRITE_TOOLS = ['update_cart', 'clear_cart', 'update_food_cart', 'flush_food_cart'] as const;

export type Service = 'im' | 'food' | 'dineout' | 'scenes';
export type CallTool = (service: Service, tool: string, args: Record<string, unknown>) => Promise<unknown>;
/** 'unknown' is treated as not empty: an unfamiliar response never permits a write. */
export type CartState = 'empty' | 'not-empty' | 'unknown';

export class GuardError extends Error {
  override name = 'GuardError';
}

const has = (list: readonly string[], tool: string) => list.includes(tool);

export function assertToolAllowed(tool: string): void {
  if (has(DENIED_TOOLS, tool)) throw new GuardError(`"${tool}" is blocked: MacroCFO never orders, pays or edits addresses.`);
  if (!has(READ_TOOLS, tool) && !has(CART_WRITE_TOOLS, tool)) throw new GuardError(`"${tool}" is not on the allow list.`);
}

const CART = {
  im: { read: 'get_cart', write: 'update_cart', clear: 'clear_cart' },
  food: { read: 'get_food_cart', write: 'update_food_cart', clear: 'flush_food_cart' },
} as const;

export interface PricingRequest {
  service: 'im' | 'food';
  /** True only after the user accepted "this uses your live cart". */
  consent: boolean;
  readArgs: Record<string, unknown>;
  writeArgs: Record<string, unknown>;
  clearArgs: Record<string, unknown>;
  cartState: (response: unknown) => CartState;
  /** True only if everything in the cart is something this run asked for. */
  isOurs: (response: unknown) => boolean;
  /** Set only when the user asked to send the order to their Swiggy cart. Return false to clear it after all. */
  keepIf?: (written: unknown, cart: unknown) => boolean;
}

export class PricingError extends Error {
  override name = 'PricingError';
}

/** Shared by all requests to this server, so two tabs cannot price at once. */
let pricing = false;

export function createGuard(callTool: CallTool) {
  return {
    /** Reads only. Cart writes are possible solely through priceCart. */
    async read(service: Service, tool: string, args: Record<string, unknown>): Promise<unknown> {
      assertToolAllowed(tool);
      if (has(CART_WRITE_TOOLS, tool)) throw new GuardError(`"${tool}" changes a cart and needs a consented pricing run.`);
      return callTool(service, tool, args);
    },

    /** Fill an empty cart, read its bill, then clear what this run added (unless the user asked to keep it). */
    async priceCart(req: PricingRequest): Promise<{ written: unknown; cart: unknown; cleared: boolean; kept: boolean }> {
      if (req.consent !== true) throw new GuardError('This changes your Swiggy cart, so it needs your consent first.');
      if (pricing) throw new GuardError('Another pricing run is in progress.');
      pricing = true;
      const tools = CART[req.service];
      try {
        const state = req.cartState(await callTool(req.service, tools.read, req.readArgs));
        if (state !== 'empty') {
          throw new GuardError(state === 'not-empty'
            ? 'Your Swiggy cart has items in it. Empty it in the Swiggy app, then try again.'
            : 'Could not confirm that your Swiggy cart is empty, so nothing was changed.');
        }
        // From here Swiggy may hold our items, even if the write reports a failure.
        const cleanUp = async (): Promise<boolean> => {
          try {
            const now = await callTool(req.service, tools.read, req.readArgs);
            if (req.cartState(now) === 'empty') return true;
            if (!req.isOurs(now)) return false; // the user added something meanwhile: leave it alone
            await callTool(req.service, tools.clear, req.clearArgs);
            return true;
          } catch {
            return false;
          }
        };
        let written: unknown;
        let cart: unknown;
        try {
          written = await callTool(req.service, tools.write, req.writeArgs);
          cart = await callTool(req.service, tools.read, req.readArgs);
        } catch (e) {
          const why = e instanceof Error ? e.message : 'Pricing failed.';
          if (await cleanUp()) throw e;
          throw new PricingError(`${why} Check your Swiggy cart: MacroCFO may have left items in it.`);
        }
        if (req.keepIf?.(written, cart)) return { written, cart, cleared: false, kept: true };
        return { written, cart, cleared: await cleanUp(), kept: false };
      } finally {
        pricing = false;
      }
    },
  };
}
