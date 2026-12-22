'use client';
import { useCallback, useEffect, useState } from 'react';
import { TraceDrawer } from '@/components/TraceDrawer';
import { useStore } from '@/lib/store';
import { SignInNeeded, useSwiggy } from '@/lib/swiggyContext';
import type { CheckRow, LiveAddress } from '@/lib/types';

export default function Account() {
  const { clear } = useStore();
  const s = useSwiggy();
  const { run } = s;
  const [addresses, setAddresses] = useState<LiveAddress[] | null>(null);
  const [chosen, setChosen] = useState('');
  const [signIn, setSignIn] = useState(false);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [rows, setRows] = useState<CheckRow[] | null>(null);
  const live = s.mode === 'live';

  const attempt = useCallback(async (label: string, work: () => Promise<void>) => {
    setBusy(label); setMessage('');
    try { await work(); } catch (e) {
      if (e instanceof SignInNeeded) setSignIn(true); else setMessage(e instanceof Error ? e.message : 'Something went wrong.');
    }
    setBusy('');
  }, []);
  const connect = useCallback(() => attempt('Connecting to Swiggy…', async () => {
    const r = await run('addresses');
    setSignIn(false); setAddresses(r.addresses);
    // Swiggy only suggests an address. With several, the user picks.
    setChosen(r.addresses.length === 1 ? r.addresses[0]!.id : '');
  }), [attempt, run]);
  useEffect(() => {
    const result = new URLSearchParams(window.location.search).get('signin');
    if (!result) return;
    window.history.replaceState(null, '', '/account');
    if (result === 'ok') void connect(); else { setSignIn(true); setMessage(window.location.hostname === 'localhost' ? 'Sign-in didn’t finish. Try again.' : 'Sign-in didn’t finish. Try again. If Swiggy refused, it hasn’t approved this site’s address yet.'); }
  }, [connect]);
  const report = rows?.map((r) => `${r.ok ? 'OK' : 'PROBLEM'} ${r.service}/${r.tool}: ${r.note}\n  ${r.shape}`).join('\n') ?? '';
  return (
    <>
      <h1 className="h1">Swiggy connection</h1>
      <section className="card space-y-3">
        <p>{live ? <>Using <b>live Swiggy data</b> for {s.addressLabel}.</> : <>Using <b>sample data</b>. Connect your account for real prices, stock and orders.</>}</p>
        <p className="text-sm text-muted">MacroCFO can search, read your orders and fill an empty cart when you say so. It cannot order, pay, book or change addresses. You sign in on Swiggy’s own page.</p>
        {addresses ? (addresses.length === 0 ? <p>Add a delivery address in the Swiggy app, then connect again.</p> : (
          <><label className="block text-sm font-bold">Deliver to<select className="field mt-1 font-normal" value={chosen} onChange={(e) => setChosen(e.target.value)}><option value="" disabled>Choose an address</option>{addresses.map((a) => <option key={a.id} value={a.id}>{a.label}</option>)}</select></label>
            <button type="button" className="btn" disabled={!chosen} onClick={() => { s.goLive(addresses.find((a) => a.id === chosen)!); setAddresses(null); }}>Use live data</button></>
        )) : signIn ? <a href="/api/auth/login" className="btn">Sign in to Swiggy</a>
          : <button type="button" className="btn" disabled={busy !== ''} onClick={connect}>{live ? 'Change address' : 'Connect to Swiggy'}</button>}
        {busy && <p role="status" className="text-sm">{busy}</p>}{message && <p role="alert" className="text-sm font-bold text-bad">{message}</p>}
        {live && <div className="grid grid-cols-2 gap-2"><button type="button" className="btn-quiet" onClick={s.goSim}>Use sample data</button><button type="button" className="btn-quiet" onClick={() => attempt('Signing out…', async () => { setMessage((await s.signOut()) ? 'Signed out.' : 'Signed out here, but Swiggy did not confirm it.'); })}>Sign out</button></div>}
      </section>
      {live && (
        <section className="card space-y-3"><h2 className="h2">Check the connection</h2><p className="text-sm text-muted">Tries each Swiggy service once and shows whether MacroCFO can read the answer. The report has field names only, none of your details.</p>
          <button type="button" className="btn-quiet w-full" disabled={busy !== ''} onClick={() => attempt('Checking 11 tools…', async () => { setRows((await run('selfCheck', { addressId: s.addressId })).rows); })}>Run the check</button>
          {rows && <><ul className="space-y-1 text-sm">{rows.map((r) => <li key={r.service + r.tool}><b className={r.ok ? 'text-ok' : 'text-bad'}>{r.ok ? 'OK' : 'Problem'}</b> {r.service}/{r.tool}: {r.note}</li>)}</ul><textarea readOnly aria-label="Report to copy" rows={6} className="w-full rounded-xl border border-rule p-2 font-mono text-xs" value={report} onFocus={(e) => e.target.select()} /></>}</section>
      )}
      <TraceDrawer />
      <button type="button" className="mx-auto block min-h-10 text-sm text-muted underline" onClick={clear}>Clear my profile and mess menu</button>
    </>
  );
}
