import { grams, rupees } from '@/lib/format';
import type { Bill, LiveBill } from '@/lib/types';

const STATUS = { SAMPLE: 'Sample data, not Swiggy prices', CAPTURED: 'Captured from a Swiggy cart', LIVE: 'Live from Swiggy' };
export function BillTable({ bill, proteinG }: { bill: Bill; proteinG: number }) {
  const row = (label: string, value: string, strong = false) => (
    <tr key={label} className={strong ? 'border-t border-ink font-bold' : ''}>
      <th scope="row" className={`py-1 text-left ${strong ? '' : 'font-normal text-muted'}`}>{label}</th>
      <td className="num py-1 text-right">{value}</td>
    </tr>
  );
  return (
    <div className="mt-3 border-t border-dashed border-rule pt-2">
      <table className="w-full text-sm">
        <tbody>
          {row('Item total', rupees(bill.itemTotal))}
          {row('Discount', bill.discount ? `−${rupees(bill.discount)}` : rupees(0))}
          {bill.fees.map((f) => row(f.label, rupees(f.amount)))}
          {row('Taxes', rupees(bill.taxes))}
          {row('To pay', rupees(bill.toPay), true)}
          {row('Protein you can use', grams(proteinG))}
          {row('Cost per gram', proteinG > 0 ? rupees(Math.round((bill.toPay / proteinG) * 100) / 100) : 'n/a')}
        </tbody>
      </table>
      <p className={`mt-1 text-xs font-semibold ${bill.mode === 'SAMPLE' ? 'text-warn' : 'text-ok'}`}>
        {bill.liveItemPrices ? (bill.mode === 'SAMPLE' ? 'Live item prices, sample fees' : 'Live item prices, captured fees') : STATUS[bill.mode]}{bill.priceAsOf && `, ${new Date(bill.priceAsOf).toLocaleString('en-IN')}`}
      </p>
    </div>
  );
}

export function LiveBillTable({ bill, proteinG }: { bill: LiveBill; proteinG: number }) {
  return (
    <div className="mt-3 border-t border-dashed border-rule pt-2 text-sm">
      <dl className="space-y-2">
        {bill.lines.map((l, i) => <div key={i} className="flex justify-between gap-3"><dt className="text-muted">{l.label}</dt><dd>{l.value}</dd></div>)}
        <div className="flex justify-between border-t border-ink pt-1 font-bold"><dt>{bill.toPayLabel}</dt><dd>{rupees(bill.toPay)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Protein you can use</dt><dd>{grams(proteinG)}</dd></div>
        <div className="flex justify-between"><dt className="text-muted">Cost per gram</dt><dd>{proteinG > 0 ? rupees(Math.round((bill.toPay / proteinG) * 100) / 100) : 'n/a'}</dd></div>
      </dl>
      <p className="mt-1 text-xs font-semibold text-ok">{STATUS.LIVE}, {new Date(bill.priceAsOf).toLocaleString('en-IN')}. Prices may have changed since.</p>
    </div>
  );
}
