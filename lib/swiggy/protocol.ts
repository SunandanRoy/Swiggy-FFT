type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Follows Swiggy's "Read tool results" page: structuredContent IS the data, not a
 * { success, data } envelope. The envelope is only a fallback, carried as text by
 * Dineout and Scenes. Failures can appear in any of the three places.
 */
export function readToolData(result: unknown): unknown {
  const r = isObj(result) ? result : {};
  const structured = isObj(r.structuredContent) ? r.structuredContent : undefined;
  const block = Array.isArray(r.content) ? r.content.find((b) => isObj(b) && b.type === 'text') : undefined;
  const text = isObj(block) && typeof block.text === 'string' ? block.text : undefined;
  let envelope: Obj | undefined;
  try {
    const parsed: unknown = text ? JSON.parse(text) : undefined;
    if (isObj(parsed)) envelope = parsed;
  } catch { /* prose meant for a chat model, not data */ }

  const failed = (p?: Obj) => p?.success === false && p.error != null;
  if (r.isError || failed(structured) || failed(envelope)) {
    const error = structured?.error ?? envelope?.error;
    const message = isObj(error) ? error.message : error;
    throw new Error(typeof message === 'string' ? message : (text ?? 'Swiggy returned an error without details.'));
  }
  if (structured && Object.keys(structured).length) return structured;
  if (envelope) {
    const { success: _s, message: _m, data, ...siblings } = envelope;
    if (data === undefined) return siblings;
    return isObj(data) ? { ...siblings, ...data } : data;
  }
  throw new Error('Swiggy returned nothing MacroCFO can read.');
}

/** Arguments known to be harmless. Everything else, such as address and order ids, is hidden. */
const SAFE = new Set(['query', 'offset', 'page', 'pageSize', 'items', 'cartItems', 'restaurantId', 'restaurantName', 'vegFilter', 'count', 'orderCount', 'activeOnly', 'date', 'eventId', 'venueId', 'collectionIdentifier', 'limit']);
export function redact(args: Record<string, unknown>): string {
  return JSON.stringify(Object.fromEntries(Object.entries(args).map(([k, v]) => [k, SAFE.has(k) ? v : '[hidden]'])));
}

/** Field names and types only, never values. Safe to share when a response looks different from the docs. */
export function shapeOf(v: unknown, depth = 4): string {
  if (Array.isArray(v)) return v.length ? `[${shapeOf(v[0], depth)}]` : '[]';
  if (v === null) return 'null';
  if (!isObj(v)) return typeof v;
  if (depth === 0) return '{…}';
  return `{ ${Object.entries(v).map(([k, x]) => `${/^[a-z_][a-z0-9_]*$/i.test(k) ? k : '(key)'}: ${shapeOf(x, depth - 1)}`).join(', ')} }`;
}
