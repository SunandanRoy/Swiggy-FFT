import { createHash, randomBytes } from 'node:crypto';

export const SWIGGY = 'https://mcp.swiggy.com';
const LOCAL = 'http://localhost:3000';
/** Where live mode runs. Swiggy decides whether an address may sign people in; it must be HTTPS or localhost. */
export function appOrigin(value: string | undefined): string {
  if (!value) return LOCAL;
  const u = new URL(value);
  if (u.origin !== LOCAL && u.protocol !== 'https:') throw new Error('APP_ORIGIN must start with https://');
  return u.origin;
}
/** Vercel tells each deployment its own address, so a hosted copy needs no settings. APP_ORIGIN overrides it. */
export function hostedAt(env: Record<string, string | undefined>): string | undefined {
  if (env.APP_ORIGIN) return env.APP_ORIGIN;
  const host = env.VERCEL_ENV === 'production' ? env.VERCEL_PROJECT_PRODUCTION_URL : env.VERCEL_ENV === 'preview' ? env.VERCEL_BRANCH_URL : undefined;
  return host && `https://${host}`;
}
export const ORIGIN = appOrigin(hostedAt(process.env));
export const IS_LOCAL = ORIGIN === LOCAL;
export const REDIRECT_URI = `${ORIGIN}/api/auth/callback`;
export interface Tokens { accessToken: string; refreshToken: string | null; expiresIn: number }

export function pkce() {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url'), state: randomBytes(16).toString('base64url') };
}

async function postJson(path: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
  const res = await fetch(SWIGGY + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store',
    signal: AbortSignal.timeout(15_000),
  });
  if (!res.ok) throw new Error(`Swiggy sign-in failed (HTTP ${res.status}).`);
  return (await res.json()) as Record<string, unknown>;
}

/** Dynamic client registration (RFC 7591) as a public client: PKCE, no secret. */
export async function registerClient(): Promise<string> {
  const r = await postJson('/auth/register', {
    client_name: 'MacroCFO (prototype)', redirect_uris: [REDIRECT_URI],
    grant_types: ['authorization_code', 'refresh_token'], response_types: ['code'], token_endpoint_auth_method: 'none',
  });
  if (typeof r.client_id !== 'string') throw new Error('Swiggy did not return a client id.');
  return r.client_id;
}

export function authorizeUrl(clientId: string, challenge: string, state: string): string {
  const u = new URL('/auth/authorize', SWIGGY);
  u.search = new URLSearchParams({
    response_type: 'code', client_id: clientId, redirect_uri: REDIRECT_URI, code_challenge: challenge,
    code_challenge_method: 'S256', state, scope: 'mcp:tools',
  }).toString();
  return u.toString();
}

function toTokens(r: Record<string, unknown>): Tokens {
  if (typeof r.access_token !== 'string') throw new Error('Swiggy did not return an access token.');
  return {
    accessToken: r.access_token,
    refreshToken: typeof r.refresh_token === 'string' ? r.refresh_token : null,
    expiresIn: typeof r.expires_in === 'number' ? r.expires_in : 432_000,
  };
}
export const exchangeCode = async (code: string, verifier: string) => toTokens(await postJson('/auth/token', {
  grant_type: 'authorization_code', code, code_verifier: verifier, redirect_uri: REDIRECT_URI,
}));
export const refresh = async (refreshToken: string) => toTokens(await postJson('/auth/token', {
  grant_type: 'refresh_token', refresh_token: refreshToken,
}));
export async function revoke(accessToken: string): Promise<void> {
  const res = await fetch(`${SWIGGY}/auth/logout`, {
    method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) throw new Error(`Swiggy sign-out failed (HTTP ${res.status}).`);
}
