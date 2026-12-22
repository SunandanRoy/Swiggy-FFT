import { NextResponse } from 'next/server';
import { CATALOG } from '@/lib/swiggy/adapters';
import { matchProduct, toAddresses } from '@/lib/swiggy/live';
import { handleLive, rejectNonLocal } from '@/lib/swiggy/session';
import type { CatalogItem, LiveAddress } from '@/lib/types';

/** { kind: 'addresses' } or { kind: 'products', addressId, itemIds }. Reads only. */
export async function POST(req: Request) {
  const refused = rejectNonLocal(req);
  if (refused) return refused;
  const body = (await req.json().catch(() => ({}))) as { kind?: unknown; addressId?: unknown; itemIds?: unknown };

  if (body.kind === 'addresses') return handleLive(async (s) => {
    const addresses: LiveAddress[] = [];
    for (let page = 1; page <= 5; page++) {
      const data = (await s.read('im', 'get_addresses', { page })) as { pagination?: { hasMore?: boolean } } | undefined;
      addresses.push(...toAddresses(data));
      if (!data?.pagination?.hasMore) break;
    }
    return { addresses };
  });

  const { addressId, itemIds } = body;
  if (body.kind !== 'products' || typeof addressId !== 'string' || !Array.isArray(itemIds)) {
    return NextResponse.json({ error: 'Bad request.' }, { status: 400 });
  }
  const wanted = CATALOG.filter((i) => i.match && itemIds.includes(i.id));
  return handleLive(async (s) => {
    const items: CatalogItem[] = [];
    const missing: string[] = [];
    for (const item of wanted) { // one after another: Swiggy asks clients not to send bursts
      const found = matchProduct(item, await s.read('im', 'search_products', { query: item.match!.query, addressId }));
      if (found) items.push(found); else missing.push(item.name);
    }
    return { items, missing };
  });
}
