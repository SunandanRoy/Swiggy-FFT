import type { TraceEntry } from '@/lib/trace';
export function TraceDrawer({ entries }: { entries: TraceEntry[] }) {
  return (
    <details className="card">
      <summary className="cursor-pointer font-semibold">Swiggy MCP calls ({entries.length}, simulated)</summary>
      <p className="mt-2 text-sm text-muted">These are the calls live mode would make for this plan. None were sent.</p>
      <ol className="mt-3 space-y-2">
        {entries.map((e, i) => (
          <li key={i} className="border-t border-rule pt-2 text-xs">
            <div className="flex justify-between gap-2">
              <code className="font-bold">{e.tool}</code>
              <span className="text-muted">{e.status}{e.latencyMs !== undefined && `, ${e.latencyMs} ms`}</span>
            </div>
            <code className="block break-words text-muted">{e.args}</code>
            <span>{e.purpose}</span>
          </li>
        ))}
      </ol>
    </details>
  );
}
