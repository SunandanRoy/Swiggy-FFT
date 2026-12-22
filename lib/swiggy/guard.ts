/** Every Swiggy MCP call goes through this file. */

export const DENIED_TOOLS = [
  'checkout', 'place_food_order', 'confirm_order', 'get_payment_options',
  'check_payment_status', 'create_address', 'delete_address', 'apply_food_coupon',
] as const;

export const READ_TOOLS = [
  'get_addresses', 'search_products', 'get_cart', 'search_menu',
  'get_food_cart', 'fetch_food_coupons', 'get_food_orders', 'get_orders',
] as const;

export const CART_WRITE_TOOLS = ['update_cart', 'clear_cart', 'update_food_cart', 'flush_food_cart'] as const;

export type Service = 'im' | 'food';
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
  service: Service;
  /** True only after the user accepted "this uses your live cart". */
  consent: boolean;
  readArgs: Record<string, unknown>;
  writeArgs: Record<string, unknown>;
  clearArgs: Record<string, unknown>;
  cartState: (response: unknown) => CartState;
}

export function createGuard(callTool: CallTool) {
  let pricing = false;

  return {
    /** Reads only. Cart writes are possible solely through priceCart. */
    async read(service: Service, tool: string, args: Record<string, unknown>): Promise<unknown> {
      assertToolAllowed(tool);
      if (has(CART_WRITE_TOOLS, tool)) throw new GuardError(`"${tool}" changes a cart and needs a consented pricing run.`);
      return callTool(service, tool, args);
    },

    /** Fill an empty cart, read its bill, then clear what this run added. */
    async priceCart(req: PricingRequest): Promise<{ written: unknown; cart: unknown; cleared: boolean }> {
      if (req.consent !== true) throw new GuardError('Pricing changes your live cart, so it needs your consent first.');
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
        let cleared = false;
        let result: { written: unknown; cart: unknown };
        try {
          const written = await callTool(req.service, tools.write, req.writeArgs);
          result = { written, cart: await callTool(req.service, tools.read, req.readArgs) };
        } finally {
          // Even a failed write may have reached Swiggy, and the cart was empty before it.
          cleared = await callTool(req.service, tools.clear, req.clearArgs).then(() => true, () => false);
        }
        return { ...result, cleared };
      } finally {
        pricing = false;
      }
    },
  };
}
