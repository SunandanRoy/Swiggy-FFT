import { runOp } from '@/lib/swiggy/ops';
import { handleLive, rejectNonLocal } from '@/lib/swiggy/session';

/** The only route that can change a cart. The guard refuses it without consent: true. */
export async function POST(req: Request) {
  const refused = rejectNonLocal(req);
  if (refused) return refused;
  const body = (await req.json().catch(() => null)) as { params?: Record<string, unknown> } | null;
  return handleLive((swiggy) => runOp('price', { swiggy, sim: false, now: new Date() }, body?.params ?? {}));
}
