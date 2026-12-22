import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { exchangeCode, ORIGIN } from '@/lib/swiggy/oauth';
import { COOKIE, rejectOtherOrigin, saveTokens } from '@/lib/swiggy/session';

export async function GET(req: Request) {
  const refused = rejectOtherOrigin(req);
  if (refused) return refused;
  const q = new URL(req.url).searchParams;
  const jar = await cookies();
  const state = jar.get(COOKIE.state)?.value;
  const verifier = jar.get(COOKIE.verifier)?.value;
  const code = q.get('code');
  jar.delete(COOKIE.state);
  jar.delete(COOKIE.verifier);
  let outcome = 'failed';
  if (code && state && verifier && q.get('state') === state) {
    try { await saveTokens(await exchangeCode(code, verifier)); outcome = 'ok'; } catch { /* reported by the redirect */ }
  }
  return NextResponse.redirect(`${ORIGIN}/account?signin=${outcome}`);
}
