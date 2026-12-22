import { NextResponse } from 'next/server';
import { cartIsOurs, instamartCartState, toLiveBill, unavailableItems, type CartRequestLine } from '@/lib/swiggy/live';
import { handleLive, rejectNonLocal } from '@/lib/swiggy/session';
import { MAX_ITEMS, MAX_QTY } from '@/lib/solver';

const isLine = (v: unknown): v is CartRequestLine => {
  const l = v as Partial<CartRequestLine> | null;
  return !!l && typeof l.spinId === 'string' && typeof l.skuId === 'string'
    && Number.isInteger(l.quantity) && l.quantity! >= 1 && l.quantity! <= MAX_QTY;
};

/** Instamart only. Fills an empty cart, reads the bill, then clears it. Needs consent: true. */
export async function POST(req: Request) {
  const refused = rejectNonLocal(req);
  if (refused) return refused;
  const body = (await req.json().catch(() => ({}))) as { consent?: unknown; addressId?: unknown; items?: unknown };
  const { addressId, items } = body;
  if (typeof addressId !== 'string' || !Array.isArray(items) || !items.length || items.length > MAX_ITEMS || !items.every(isLine)) {
    return NextResponse.json({ error: 'Bad request.' }, { status: 400 });
  }
  const lines = items.map(({ spinId, skuId, quantity }) => ({ spinId, skuId, quantity }));
  return handleLive(async (s) => {
    const { written, cart, cleared } = await s.priceCart({
      service: 'im', consent: body.consent === true, readArgs: {}, clearArgs: {},
      writeArgs: { selectedAddressId: addressId, items: lines },
      cartState: instamartCartState, isOurs: (c) => cartIsOurs(c, lines),
    });
    const unavailable = unavailableItems(written, cart, lines);
    return { cleared, unavailable, bill: unavailable.length ? null : toLiveBill(cart, new Date()) };
  });
}
