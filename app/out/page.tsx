'use client';
import { useState } from 'react';
import { TraceDrawer } from '@/components/TraceDrawer';
import { Empty, Loading, Picture, Pills, Problem, Rating, SearchBox } from '@/components/ui';
import brand from '@/data/brand.json';
import { remainingBudget } from '@/lib/budget';
import { rupees } from '@/lib/format';
import { useStore } from '@/lib/store';
import { useOp, useSwiggy } from '@/lib/swiggyContext';
import { usePlan } from '@/lib/usePlan';
import type { EventView, TableView } from '@/lib/types';

const CITIES: Record<string, [string, number, number]> = {
  shillong: ['Shillong', 25.5788, 91.8933], guwahati: ['Guwahati', 26.1445, 91.7362], kolkata: ['Kolkata', 22.5726, 88.3639], delhi: ['Delhi', 28.6139, 77.209], mumbai: ['Mumbai', 19.076, 72.8777],
  pune: ['Pune', 18.5204, 73.8567], bengaluru: ['Bengaluru', 12.9716, 77.5946], hyderabad: ['Hyderabad', 17.385, 78.4867], chennai: ['Chennai', 13.0827, 80.2707],
};
/** First rupee figure in "₹500 for two" or "₹199 onwards"; null when there is none. */
const amount = (s: string) => { const m = /₹\s*([\d,]+)/.exec(s); return m ? Number(m[1]!.replace(/,/g, '')) : null; };
type At = { latitude: number; longitude: number; mode: string };
function Fit({ cost, left }: { cost: number | null; left: number }) {
  if (cost === null) return null;
  return <span className={`text-xs font-bold ${cost <= left ? 'text-ok' : 'text-bad'}`}>{cost <= left ? `Fits, leaves about ${rupees(left - cost)}` : `${rupees(cost - left)} over what’s left`}</span>;
}
function Table({ t, at, left }: { t: TableView; at: At; left: number }) {
  const [open, setOpen] = useState(false);
  const { data, error, retry } = useOp('table', open ? { restaurantId: t.id, ...at } : null);
  const two = amount(t.costForTwo);
  return (
    <li className="card space-y-2"><div className="flex gap-3"><Picture src={t.imageUrl} name={t.name} className="size-20" /><div className="min-w-0"><p className="font-extrabold">{t.name}</p><p className="flex gap-2 text-sm"><Rating value={t.rating} />{t.costForTwo}</p><p className="truncate text-sm text-muted">{[t.cuisines.join(', '), t.area, t.distance].filter(Boolean).join(', ')}</p><Fit cost={two && Math.round(two / 2)} left={left} /></div></div>
      {t.offer && <p className="text-sm font-bold text-accent-ink">{t.offer}</p>}
      {!open ? <button type="button" className="btn-quiet w-full" onClick={() => setOpen(true)}>See table times</button> : error ? <Problem error={error} retry={retry} /> : !data ? <p className="text-sm text-muted">Checking tables…</p> : (
        <div className="space-y-2 text-sm"><p className="text-muted">{[data.timings, data.address].filter(Boolean).join('. ')}</p>{data.amenities.length > 0 && <p className="text-muted">{data.amenities.slice(0, 6).join(', ')}</p>}
          {data.slots.length ? <ul className="flex flex-wrap gap-2">{data.slots.slice(0, 12).map((s, i) => <li key={i} className="rounded-lg border border-rule px-3 py-1.5"><b>{s.time}</b> <span className="text-xs text-muted">{[s.day, s.free ? 'free booking' : s.deal].filter(Boolean).join(', ')}</span></li>)}</ul> : <p>No tables open right now.</p>}
          <p className="text-xs text-muted">Book in the Swiggy app.</p></div>)}
    </li>
  );
}
function Event({ e, at, left }: { e: EventView; at: At; left: number }) {
  const [open, setOpen] = useState(false);
  const { data, error, retry } = useOp('shows', open ? { eventId: e.id, ...at } : null);
  return (
    <li className="card space-y-2"><div className="flex gap-3"><Picture name={`${e.name} mic`} className="size-20" /><div><p className="font-extrabold">{e.name}</p><p className="text-sm text-muted">{[e.venue, e.area].filter(Boolean).join(', ')}</p><p className="text-sm font-bold">{[e.date, e.price].filter(Boolean).join(', ')}</p><Fit cost={amount(e.price)} left={left} /></div></div>
      {!open ? <button type="button" className="btn-quiet w-full" onClick={() => setOpen(true)}>See shows</button> : error ? <Problem error={error} retry={retry} /> : !data ? <p className="text-sm text-muted">Checking shows…</p> : (
        <div className="space-y-1 text-sm"><p className="text-muted">{data.address}</p>{data.shows.length ? data.shows.map((s, i) => <p key={i}><b>{s.when}</b> {s.tickets.map((t) => `${t.title} ${t.price === null ? '' : rupees(t.price)}`).join(', ')}</p>) : <p>No shows listed in the next few days.</p>}<p className="text-xs text-muted">Book in the Swiggy app.</p></div>)}
    </li>
  );
}
function Tables({ at, left }: { at: At; left: number }) {
  const [query, setQuery] = useState('cafe');
  const { data, busy, error, retry } = useOp('tables', { query, ...at });
  return <><p className="flex items-center gap-2 text-sm font-medium"><img src={brand.dineoutLogo} alt="" width={24} height={24} className="rounded-[20%]" />Powered by Dineout</p>
    <SearchBox placeholder="Cuisine, place or vibe" value={query} onSearch={setQuery} />
    {error ? <Problem error={error} retry={retry} /> : busy || !data ? <Loading>Finding tables…</Loading> : data.tables.length ? <ul className="space-y-3">{data.tables.map((t) => <Table key={t.id} t={t} at={at} left={left} />)}</ul> : <Empty>No places found. Try another word.</Empty>}</>;
}
function Events({ at, left }: { at: At; left: number }) {
  const [chip, setChip] = useState('');
  const [query, setQuery] = useState('');
  const all = useOp('events', at);
  const picked = useOp('events', chip || query ? { chip, query, ...at } : null);
  const { data, busy, error, retry } = chip || query ? picked : all;
  return <><p className="text-sm font-medium">Events from Swiggy Scenes</p>
    <SearchBox placeholder="Search an artist or show" value={query} onSearch={(q) => { setQuery(q); setChip(''); }} />
    <Pills label="Event types" value={chip || (query ? '-' : '')} onPick={(c) => { setChip(c); setQuery(''); }} options={[{ id: '', label: 'All' }, ...(all.data?.chips ?? [])]} />
    {error ? <Problem error={error} retry={retry} /> : busy || !data ? <Loading>Finding events…</Loading> : data.events.length ? <ul className="space-y-3">{data.events.map((e) => <Event key={e.id} e={e} at={at} left={left} />)}</ul> : <Empty>No events found here.</Empty>}</>;
}
export default function Out() {
  const { profile } = useStore();
  const { mode } = useSwiggy();
  const { result } = usePlan();
  const [tab, setTab] = useState('tables');
  const [city, setCity] = useState('shillong');
  const left = Math.max(0, remainingBudget(profile.spentThisMonth, profile.monthlyBudget) - (result?.total ?? 0));
  const at = { latitude: CITIES[city]![1], longitude: CITIES[city]![2], mode };
  return (
    <>
      <div><h1 className="h1">Go out on what’s left</h1><p className="text-muted">You have about <b className="text-ink">{rupees(left)}</b> after this week’s protein plan. Costs are per person.</p></div>
      <div className="flex items-center gap-3"><Pills label="What to find" value={tab} onPick={setTab} options={[{ id: 'tables', label: 'Eat out' }, { id: 'events', label: 'Events' }]} />
        <select aria-label="City" className="field ml-auto !h-10 !w-36 text-sm font-bold" value={city} onChange={(e) => setCity(e.target.value)}>{Object.entries(CITIES).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select></div>
      {tab === 'tables' ? <Tables key={city + mode} at={at} left={left} /> : <Events key={city + mode} at={at} left={left} />}
      <TraceDrawer />
    </>
  );
}
