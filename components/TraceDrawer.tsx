'use client';
import { useSwiggy } from '@/lib/swiggyContext';
export function TraceDrawer() {
  const { trace, mode } = useSwiggy();
  return (
    <details className="card">
      <summary className="font-bold">Swiggy MCP calls ({trace.length}, {mode === 'live' ? 'live' : 'simulated'})</summary>
      <p className="mt-2 text-sm text-muted">{mode === 'live' ? 'Calls sent to Swiggy this session. Address and order ids are hidden.' : 'The calls live mode sends, answered here from sample data. Nothing went to Swiggy.'}</p>
      <ol className="mt-3 max-h-96 space-y-2 overflow-y-auto">
        {trace.map((e, i) => (
          <li key={i} className="border-t border-rule pt-2 text-xs">
            <div className="flex justify-between gap-2"><code className="font-bold">{e.service}/{e.tool}</code><span className="text-muted">{e.status}{e.latencyMs !== undefined && `, ${e.latencyMs} ms`}</span></div>
            <code className="block break-words text-muted">{e.args}</code>
          </li>
        ))}
      </ol>
    </details>
  );
}
