import type { Source } from '@/lib/types';
const TEXT: Record<Source, string> = { label: 'Pack label', brand: 'Brand figure', estimate: 'Estimate' };
export function SourceTag({ source }: { source: Source }) {
  return (
    <span title="Where the protein figure comes from"
      className={`whitespace-nowrap rounded px-1.5 py-0.5 text-xs font-medium ${source === 'estimate' ? 'bg-amber-100 text-warn' : 'bg-green-100 text-ok'}`}>
      {TEXT[source]}
    </span>
  );
}
