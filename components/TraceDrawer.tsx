import type { TraceEntry } from '@/lib/trace';
export function TraceDrawer({ entries, live }: { entries: TraceEntry[]; live: boolean }) {
  return (
    <details className="card">
      <summary className="cursor-pointer font-semibold">Swiggy MCP calls ({entries.length}, {live ? 'live' : 'simulated'})</summary>
      <p className="mt-2 text-sm text-muted">{live ? 'Calls sent this session. Address details are hidden.' : 'These are the calls live mode would make for this plan. None were sent.'}</p>
      <ol className="mt-3 space-y-2">
        {entries.map((e, i) => (
          <li key={i} className="border-t border-rule pt-2 text-xs">
            <div className="flex justify-between gap-2">
              <code className="font-bold">{e.tool}</code>
              <span className="text-muted">{e.status}{e.latencyMs !== undefined && `, ${e.latencyMs} ms`}</span>
            </div>
            <code className="block break-words text-muted">{e.args}</code>
            {e.purpose && <span>{e.purpose}</span>}
          </li>
        ))}
      </ol>
    </details>
  );
}
