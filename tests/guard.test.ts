import { describe, expect, it, vi } from 'vitest';
import { assertToolAllowed, CART_WRITE_TOOLS, createGuard, DENIED_TOOLS, READ_TOOLS, type CartState } from '@/lib/swiggy/guard';

/** First read reports `state`; later reads see our items in the cart. */
const request = (state: CartState = 'empty', consent = true, ours = true) => {
  let reads = 0;
  return {
    service: 'im' as const, consent, readArgs: {}, writeArgs: { items: [] }, clearArgs: {},
    cartState: (): CartState => (reads++ === 0 ? state : 'not-empty'), isOurs: () => ours,
  };
};
const toolsCalled = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.map((c) => c[1]);

describe('tool lists', () => {
  it.each([...DENIED_TOOLS])('denies %s without calling Swiggy', async (tool) => {
    const call = vi.fn();
    expect(() => assertToolAllowed(tool)).toThrow(/blocked/);
    await expect(createGuard(call).read('food', tool, {})).rejects.toThrow(/blocked/);
    expect(call).not.toHaveBeenCalled();
  });
  it('covers the deny list from the spec, plus bookings and event orders', () => {
    expect([...DENIED_TOOLS].sort()).toEqual(['apply_food_coupon', 'book_table', 'check_payment_status', 'checkout', 'confirm_order',
      'create_address', 'create_cart', 'create_event_cart', 'delete_address', 'get_payment_options', 'place_event_order', 'place_food_order']);
  });
  it('throws on unknown names and allows listed reads', () => {
    expect(() => assertToolAllowed('some_new_tool')).toThrow(/allow list/);
    for (const t of READ_TOOLS) expect(() => assertToolAllowed(t)).not.toThrow();
  });
  it.each([...CART_WRITE_TOOLS])('refuses %s outside a pricing run', async (tool) => {
    const call = vi.fn();
    await expect(createGuard(call).read('im', tool, {})).rejects.toThrow(/consent/);
    expect(call).not.toHaveBeenCalled();
  });
});

describe('cart pricing', () => {
  it('needs consent', async () => {
    const call = vi.fn();
    await expect(createGuard(call).priceCart(request('empty', false))).rejects.toThrow(/consent/);
    expect(call).not.toHaveBeenCalled();
  });
  it.each(['not-empty', 'unknown'] as const)('writes nothing when the cart is %s', async (state) => {
    const call = vi.fn().mockResolvedValue({});
    await expect(createGuard(call).priceCart(request(state))).rejects.toThrow(/cart/);
    expect(toolsCalled(call)).toEqual(['get_cart']);
  });
  it('checks, writes, reads the bill, re-checks, then clears', async () => {
    const call = vi.fn().mockResolvedValue({});
    expect((await createGuard(call).priceCart(request())).cleared).toBe(true);
    expect(toolsCalled(call)).toEqual(['get_cart', 'update_cart', 'get_cart', 'get_cart', 'clear_cart']);
  });
  it('leaves the cart only when the user asked to keep it and it is right', async () => {
    const call = vi.fn().mockResolvedValue({});
    expect(await createGuard(call).priceCart({ ...request(), keepIf: () => true })).toMatchObject({ kept: true, cleared: false });
    expect(toolsCalled(call)).not.toContain('clear_cart');
    expect(await createGuard(call).priceCart({ ...request(), keepIf: () => false })).toMatchObject({ kept: false, cleared: true });
  });
  it('clears after a failed write and allows the next run', async () => {
    let fail = true;
    const call = vi.fn(async (_s: string, tool: string) => {
      if (tool === 'update_cart' && fail) throw new Error('timeout');
      return {};
    });
    const g = createGuard(call);
    await expect(g.priceCart(request())).rejects.toThrow('timeout');
    expect(toolsCalled(call).at(-1)).toBe('clear_cart');
    fail = false;
    await expect(g.priceCart(request())).resolves.toBeTruthy();
  });
  it('leaves the cart alone if the user added something meanwhile', async () => {
    const call = vi.fn().mockResolvedValue({});
    expect((await createGuard(call).priceCart(request('empty', true, false))).cleared).toBe(false);
    expect(toolsCalled(call)).not.toContain('clear_cart');
  });
  it('says so when it could not clean up after a failure', async () => {
    const call = vi.fn(async (_s: string, tool: string) => {
      if (tool !== 'get_cart') throw new Error('timeout');
      return {};
    });
    await expect(createGuard(call).priceCart(request())).rejects.toThrow(/may have left items/);
  });
  it('locks across separate guards', async () => {
    const first = createGuard(vi.fn().mockResolvedValue({})).priceCart(request());
    await expect(createGuard(vi.fn().mockResolvedValue({})).priceCart(request())).rejects.toThrow(/in progress/);
    await first;
  });
  it('runs one at a time', async () => {
    const g = createGuard(vi.fn().mockResolvedValue({}));
    const first = g.priceCart(request());
    await expect(g.priceCart(request())).rejects.toThrow(/in progress/);
    await first;
  });
});
