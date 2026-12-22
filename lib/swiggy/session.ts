import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { SignedOutError, withSwiggy, type Swiggy } from './client';
import { GuardError } from './guard';
import { IS_LOCAL, ORIGIN, refresh, type Tokens } from './oauth';
import { BadRequest } from './ops';
import type { TraceEntry } from '../types';

export const COOKIE = { access: 'mc_access', refresh: 'mc_refresh', verifier: 'mc_verifier', state: 'mc_state', client: 'mc_client' } as const;
/** `secure` is off only on http://localhost. */
export const cookieOptions = (maxAge: number) => ({ httpOnly: true, secure: !IS_LOCAL, sameSite: 'lax' as const, path: '/', maxAge });

export async function saveTokens(t: Tokens): Promise<void> {
  const jar = await cookies();
  jar.set(COOKIE.access, t.accessToken, cookieOptions(t.expiresIn));
  if (t.refreshToken) jar.set(COOKIE.refresh, t.refreshToken, cookieOptions(30 * 86_400));
}
export async function clearTokens(): Promise<void> {
  const jar = await cookies();
  jar.delete(COOKIE.access);
  jar.delete(COOKIE.refresh);
}

/** Live mode answers only at ORIGIN. Also blocks other sites from reaching the API. */
export function rejectOtherOrigin(req: Request): NextResponse | null {
  const origin = req.headers.get('origin');
  if (req.headers.get('host') === new URL(ORIGIN).host && (origin === null || origin === ORIGIN)) return null;
  return NextResponse.json({
    error: IS_LOCAL ? 'Live prices are not set up for this address. Set APP_ORIGIN to it, then redeploy. Sample data still works here.' : `Live prices only work at ${ORIGIN}. Open the app there.`,
  }, { status: 403 });
}

/** Runs `work` signed in. On an expired token, refreshes once, then asks for a new sign-in. */
export async function handleLive(work: (s: Swiggy) => Promise<object>): Promise<NextResponse> {
  const jar = await cookies();
  const trace: TraceEntry[] = [];
  const reply = (body: object, status = 200) => NextResponse.json({ ...body, trace }, { status });
  try {
    let access = jar.get(COOKIE.access)?.value;
    const refreshToken = jar.get(COOKIE.refresh)?.value;
    const renew = async () => {
      if (!refreshToken) throw new SignedOutError();
      const t = await refresh(refreshToken).catch(() => { throw new SignedOutError(); });
      await saveTokens(t);
      return t.accessToken;
    };
    let renewed = false;
    if (!access) { access = await renew(); renewed = true; }
    try {
      return reply(await withSwiggy(access, trace, work));
    } catch (e) {
      // Only retry if Swiggy refused before any tool ran, so no cart write is repeated.
      if (!(e instanceof SignedOutError) || renewed || trace.some((c) => c.status === 'ok')) throw e;
      return reply(await withSwiggy(await renew(), trace, work));
    }
  } catch (e) {
    if (e instanceof SignedOutError) {
      await clearTokens();
      return reply({ error: 'Sign in to Swiggy to use live prices.', signedOut: true }, 401);
    }
    if (e instanceof BadRequest) return reply({ error: e.message }, 400);
    if (e instanceof GuardError) return reply({ error: e.message }, 409);
    return reply({ error: e instanceof Error ? e.message : 'Swiggy could not be reached.' }, 502);
  }
}
