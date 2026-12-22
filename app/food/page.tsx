'use client';
import { useState } from 'react';
import { Attribution } from '@/components/Attribution';
import { TraceDrawer } from '@/components/TraceDrawer';
import { AllergenNote, DietMark, Empty, Loading, Picture, Pills, Problem, Protein, Rating, SearchBox, Stepper } from '@/components/ui';
import { rupees } from '@/lib/format';
import { useStore } from '@/lib/store';
import { useOp, useSwiggy } from '@/lib/swiggyContext';
import type { DishView, RestaurantView } from '@/lib/types';

const QUICK: [string, 'veg' | 'egg' | 'nonveg'][] = [['dal', 'veg'], ['paneer', 'veg'], ['rajma', 'veg'], ['chole', 'veg'], ['egg curry', 'egg'], ['chicken', 'nonveg'], ['idli', 'veg']];
function Dish({ d, showPlace, open = true }: { d: DishView; showPlace?: boolean; open?: boolean }) {
  const { profile } = useStore();
  const { cart, addLine } = useSwiggy();
  const [swap, setSwap] = useState(false);
  const other = cart.food && cart.food.restaurantId !== d.restaurantId;
  const add = (n: number) => { addLine({ service: 'food', restaurantId: d.restaurantId, restaurantName: d.restaurantName }, { key: d.id, name: d.name, price: d.price, proteinG: d.proteinG, menuItemId: d.id }, n); setSwap(false); };
  return (
    <li className="py-4">
      <div className="flex justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <p className="flex items-center gap-2"><DietMark diet={d.diet} />{d.bestseller && <span className="text-xs font-bold text-accent-ink">Bestseller</span>}</p>
          <p className="text-lg font-bold leading-tight">{d.name}</p><p className="font-bold">{rupees(d.price)}</p>
          {showPlace && <p className="text-sm text-muted">{d.restaurantName}</p>}<Rating value={d.rating} />
          <p><Protein g={d.proteinG} price={d.price} /></p><AllergenNote allergens={d.allergens} mine={profile.allergens} />
          {d.description && <p className="line-clamp-2 text-sm text-muted">{d.description}</p>}
        </div>
        <div className="flex shrink-0 flex-col items-center"><Picture src={d.imageUrl} name={d.name} />
          <span className="relative -mt-5"><Stepper qty={cart.food?.lines.find((l) => l.key === d.id)?.qty ?? 0} name={d.name} disabled={!open || !d.inStock ? 'Not available' : d.needsChoice ? 'Choose size in Swiggy' : undefined} onChange={(n) => (n > 0 && other ? setSwap(true) : add(n))} /></span></div>
      </div>
      {swap && <div role="alert" className="mt-3 space-y-2 rounded-xl bg-amber-50 p-3 text-sm"><p>This replaces your items from <b>{cart.food?.restaurantName}</b>. A Food cart holds one restaurant.</p><div className="flex gap-2"><button type="button" className="btn-quiet" onClick={() => add(1)}>Replace</button><button type="button" className="btn-quiet" onClick={() => setSwap(false)}>Keep my cart</button></div></div>}
    </li>
  );
}
function Menu({ place, onBack }: { place: RestaurantView; onBack: () => void }) {
  const { profile } = useStore();
  const { addressId, mode } = useSwiggy();
  const [page, setPage] = useState(1);
  const menu = useOp('menu', { restaurantId: place.id, addressId, mode, diet: profile.diet, page });
  const coupons = useOp('coupons', { restaurantId: place.id, addressId, mode });
  return (
    <>
      <button type="button" className="min-h-10 text-sm font-extrabold text-accent-ink" onClick={onBack}>‹ All restaurants</button>
      <section className="card"><h1 className="h1">{place.name}</h1><p className="flex flex-wrap gap-x-3 gap-y-1 text-sm font-bold"><Rating value={place.rating} count={place.ratings} />{place.time && <span>{place.time}</span>}{place.costForTwo && <span>{place.costForTwo}</span>}</p><p className="text-sm text-muted">{place.cuisines.join(', ')}</p><Attribution service="food" />
        {!place.open && <p className="font-bold text-bad">Closed now{place.nextOpen && `, opens ${place.nextOpen}`}</p>}</section>
      {!!coupons.data?.coupons.length && <div className="rail" aria-label="Coupons">{coupons.data.coupons.slice(0, 6).map((c) => <div key={c.code} className="card w-64 shrink-0 !p-3"><p className="font-extrabold">{c.title || c.code}</p><p className="line-clamp-2 text-xs text-muted">{c.detail}</p><p className="mt-1 text-xs font-bold text-accent-ink">{c.code}: {c.applicable ? 'available, not applied' : 'not for this cart yet'}</p></div>)}</div>}
      {menu.error ? <Problem error={menu.error} retry={menu.retry} /> : menu.busy || !menu.data ? <Loading>Opening the menu…</Loading> : (
        <>{menu.data.sections.length === 0 && <Empty>Nothing on this page fits your diet.</Empty>}
          {menu.data.sections.map((s, i) => <section key={i} className="card"><h2 className="h2">{s.title}</h2><ul className="divide-y divide-rule">{s.dishes.map((d) => <Dish key={d.id} d={d} open={place.open} />)}</ul></section>)}
          {(page > 1 || menu.data.hasMore) && <div className="grid grid-cols-2 gap-2"><button type="button" className="btn-quiet" disabled={page === 1} onClick={() => setPage(page - 1)}>Previous</button><button type="button" className="btn-quiet" disabled={!menu.data.hasMore} onClick={() => setPage(page + 1)}>More dishes</button></div>}</>
      )}
      <TraceDrawer />
    </>
  );
}
export default function Food() {
  const { profile } = useStore();
  const { addressId, mode } = useSwiggy();
  const [query, setQuery] = useState('dal');
  const [place, setPlace] = useState<RestaurantView | null>(null);
  const [best, setBest] = useState(true);
  const { data, busy, error, retry } = useOp('restaurants', { query, addressId, mode, diet: profile.diet });
  if (place) return <Menu place={place} onBack={() => setPlace(null)} />;
  const rank = { veg: 0, egg: 1, nonveg: 2 };
  const dishes = data && (best ? [...data.dishes].sort((a, b) => (b.proteinG ?? 0) / b.price - (a.proteinG ?? 0) / a.price) : data.dishes);
  return (
    <>
      <div><h1 className="h1">High-protein meals near you</h1><Attribution service="food" /></div>
      <SearchBox placeholder="Search dishes or restaurants" value={query} onSearch={setQuery} />
      <Pills label="Quick searches" value={query} onPick={setQuery} options={QUICK.filter(([, d]) => rank[d] <= rank[profile.diet]).map(([q]) => ({ id: q, label: q[0]!.toUpperCase() + q.slice(1) }))} />
      {error ? <Problem error={error} retry={retry} /> : busy || !data || !dishes ? <Loading>Looking nearby…</Loading> : (
        <>
          {data.restaurants.length > 0 && <section className="space-y-2"><h2 className="h2">Restaurants</h2><div className="rail">{data.restaurants.map((r) => (
            <button key={r.id} type="button" onClick={() => setPlace(r)} className="w-44 shrink-0 text-left">
              <span className="relative block"><Picture src={r.imageUrl} name={r.cuisines.join(' ')} className={`h-32 w-44 ${r.open ? '' : 'opacity-50 grayscale'}`} />{r.offer && <span className="absolute inset-x-0 bottom-0 rounded-b-2xl bg-gradient-to-t from-black/80 to-transparent px-3 pb-2 pt-6 text-sm font-extrabold text-white">{r.offer}</span>}</span>
              <span className="mt-1 block truncate font-extrabold">{r.name}</span><span className="flex gap-2 text-sm font-bold"><Rating value={r.rating} />{r.open ? r.time : 'Closed'}</span><span className="block truncate text-sm text-muted">{r.cuisines.join(', ')}</span>
            </button>))}</div></section>}
          <section className="card !py-2"><div className="flex min-h-11 items-center justify-between"><h2 className="h2">Dishes</h2><label className="flex items-center gap-2 text-sm font-bold">Best value first<input type="checkbox" className="size-5 accent-accent" checked={best} onChange={(e) => setBest(e.target.checked)} /></label></div>
            {dishes.length ? <ul className="divide-y divide-rule">{dishes.map((d) => <Dish key={d.id} d={d} showPlace />)}</ul> : <p className="py-4 text-muted">No dishes found for “{query}” that fit your diet.</p>}</section>
        </>
      )}
      <TraceDrawer />
    </>
  );
}
