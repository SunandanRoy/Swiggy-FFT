'use client';
import { useState } from 'react';
import { Attribution } from '@/components/Attribution';
import { TraceDrawer } from '@/components/TraceDrawer';
import { AllergenNote, Empty, Loading, Picture, Pills, Problem, Protein, SearchBox, Stepper } from '@/components/ui';
import { rupees } from '@/lib/format';
import { useStore } from '@/lib/store';
import { useOp, useSwiggy } from '@/lib/swiggyContext';
import type { ProductView } from '@/lib/types';

const QUICK = ['go-to', 'eggs', 'paneer', 'curd', 'soya chunks', 'roasted chana', 'peanuts', 'sattu', 'toned milk'];
const perGram = (p: ProductView) => (p.proteinG ? p.price / p.proteinG : Infinity);
export default function Instamart() {
  const { profile } = useStore();
  const { addressId, mode, cart, addLine } = useSwiggy();
  const [query, setQuery] = useState('go-to');
  const [best, setBest] = useState(true);
  const usual = useOp('goTo', query === 'go-to' ? { addressId, mode } : null);
  const search = useOp('products', query === 'go-to' ? null : { addressId, mode, query });
  const { data, busy, error, retry } = query === 'go-to' ? usual : search;
  const products = data && (best ? [...data.products].sort((a, b) => perGram(a) - perGram(b)) : data.products);
  const cooks = (p: ProductView) => !p.needs.length || p.needs.some((n) => profile.equipment.includes(n));
  return (
    <>
      <div><h1 className="h1">Protein per rupee</h1><Attribution service="instamart" /></div>
      <SearchBox placeholder="Search groceries" value={query === 'go-to' ? '' : query} onSearch={setQuery} />
      <Pills label="Quick searches" value={query} onPick={setQuery} options={QUICK.map((q) => ({ id: q, label: q === 'go-to' ? 'My go-to items' : q[0]!.toUpperCase() + q.slice(1) }))} />
      <label className="flex min-h-10 items-center justify-between text-sm font-bold">Best protein value first<input type="checkbox" className="size-5 accent-accent" checked={best} onChange={(e) => setBest(e.target.checked)} /></label>
      {error ? <Problem error={error} retry={retry} /> : busy || !products ? <Loading>Checking stock…</Loading>
        : !products.length ? <Empty>{query === 'go-to' ? 'No go-to items yet. Try a search.' : `Nothing in stock for “${query}”. Try another word.`}</Empty> : (
        <ul className="grid grid-cols-2 gap-3">
          {products.map((p) => (
            <li key={p.key} className="card flex flex-col gap-1.5 !p-3">
              <Picture src={p.imageUrl} name={p.name} className="h-28 w-full" />
              <p className="font-bold leading-tight">{p.name}</p><p className="text-xs text-muted">{p.pack}</p>
              <p><Protein g={p.proteinG} price={p.price} /></p><AllergenNote allergens={p.allergens} mine={profile.allergens} />
              {!cooks(p) && <p className="text-xs font-bold text-warn">Needs {p.needs.join(' or ')}</p>}
              <div className="mt-auto flex items-end justify-between gap-1 pt-1"><span className="font-extrabold">{rupees(p.price)}{p.mrp > p.price && <s className="block text-xs font-normal text-muted">{rupees(p.mrp)}</s>}</span>
                <span className="-mr-1 origin-bottom-right scale-90"><Stepper qty={cart.im?.lines.find((l) => l.key === p.key)?.qty ?? 0} name={p.name}
                  onChange={(d) => addLine({ service: 'im' }, { key: p.key, name: p.name, detail: p.pack, price: p.price, proteinG: p.proteinG, spinId: p.spinId, skuId: p.skuId }, d)} /></span></div>
            </li>
          ))}
        </ul>
      )}
      <TraceDrawer />
    </>
  );
}
