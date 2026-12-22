import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { authorizeUrl, ORIGIN, pkce, registerClient } from '@/lib/swiggy/oauth';
import { COOKIE, cookieOptions, rejectOtherOrigin } from '@/lib/swiggy/session';

export async function GET(req: Request) {
  const refused = rejectOtherOrigin(req);
  if (refused) return refused;
  try {
    const jar = await cookies();
    const clientId = jar.get(COOKIE.client)?.value ?? (await registerClient());
    const { verifier, challenge, state } = pkce();
    jar.set(COOKIE.client, clientId, cookieOptions(365 * 86_400));
    jar.set(COOKIE.verifier, verifier, cookieOptions(600));
    jar.set(COOKIE.state, state, cookieOptions(600));
    return NextResponse.redirect(authorizeUrl(clientId, challenge, state));
  } catch {
    return NextResponse.redirect(`${ORIGIN}/account?signin=failed`);
  }
}
