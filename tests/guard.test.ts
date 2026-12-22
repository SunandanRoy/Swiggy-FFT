import { describe, expect, it, vi } from 'vitest';
import { assertToolAllowed, CART_WRITE_TOOLS, createGuard, DENIED_TOOLS, READ_TOOLS, type CartState } from '@/lib/swiggy/guard';

const request = (state: CartState = 'empty', consent = true) => ({
  service: 'im' as const, consent, readArgs: {}, writeArgs: { items: [] }, clearArgs: {}, cartState: () => state,
});
const toolsCalled = (fn: ReturnType<typeof vi.fn>) => fn.mock.calls.map((c) => c[1]);

describe('tool lists', () => {
  it.each([...DENIED_TOOLS])('denies %s without calling Swiggy', async (tool) => {
    const call = vi.fn();
    expect(() => assertToolAllowed(tool)).toThrow(/blocked/);
    await expect(createGuard(call).read('food', tool, {})).rejects.toThrow(/blocked/);
    expect(call).not.toHaveBeenCalled();
  });
  it('covers the whole deny list from the spec', () => {
    expect([...DENIED_TOOLS].sort()).toEqual(['apply_food_coupon', 'check_payment_status', 'checkout', 'confirm_order',
      'create_address', 'delete_address', 'get_payment_options', 'place_food_order']);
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
  it('reads, writes, reads, clears in that order', async () => {
    const call = vi.fn().mockResolvedValue({});
    expect((await createGuard(call).priceCart(request())).cleared).toBe(true);
    expect(toolsCalled(call)).toEqual(['get_cart', 'update_cart', 'get_cart', 'clear_cart']);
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
  it('runs one at a time', async () => {
    const g = createGuard(vi.fn().mockResolvedValue({}));
    const first = g.priceCart(request());
    await expect(g.priceCart(request())).rejects.toThrow(/in progress/);
    await first;
  });
});
