import { runOp } from '@/lib/swiggy/ops';
import { handleLive, rejectOtherOrigin } from '@/lib/swiggy/session';

/** Swiggy is called one step at a time, which can outlast a host's default limit. */
export const maxDuration = 60;

/** The only route that can change a cart. The guard refuses it without consent: true. */
export async function POST(req: Request) {
  const refused = rejectOtherOrigin(req);
  if (refused) return refused;
  const body = (await req.json().catch(() => null)) as { params?: Record<string, unknown> } | null;
  return handleLive((swiggy) => runOp('price', { swiggy, sim: false, now: new Date() }, body?.params ?? {}));
}
