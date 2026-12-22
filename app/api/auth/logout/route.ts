import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { revoke } from '@/lib/swiggy/oauth';
import { clearTokens, COOKIE, rejectOtherOrigin } from '@/lib/swiggy/session';

export async function POST(req: Request) {
  const refused = rejectOtherOrigin(req);
  if (refused) return refused;
  const access = (await cookies()).get(COOKIE.access)?.value;
  const revoked = access ? await revoke(access).then(() => true, () => false) : true;
  await clearTokens();
  return NextResponse.json({ revoked });
}
