import { NextResponse } from 'next/server';
import { isOp, runOp } from '@/lib/swiggy/ops';
import { handleLive, rejectOtherOrigin } from '@/lib/swiggy/session';

/** Swiggy is called one step at a time, which can outlast a host's default limit. */
export const maxDuration = 60;

/** { op, params }. Reads only: the cart-changing op has its own route. */
export async function POST(req: Request) {
  const refused = rejectOtherOrigin(req);
  if (refused) return refused;
  const body = (await req.json().catch(() => null)) as { op?: unknown; params?: Record<string, unknown> } | null;
  const op = body?.op;
  if (!isOp(op) || op === 'price') return NextResponse.json({ error: 'Bad request.' }, { status: 400 });
  return handleLive((swiggy) => runOp(op, { swiggy, sim: false, now: new Date() }, body?.params ?? {}));
}
