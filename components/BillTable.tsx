import { grams, rupees } from '@/lib/format';
import type { Bill } from '@/lib/types';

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
        {STATUS[bill.mode]}{bill.priceAsOf && `, ${new Date(bill.priceAsOf).toLocaleString('en-IN')}`}
      </p>
    </div>
  );
}
