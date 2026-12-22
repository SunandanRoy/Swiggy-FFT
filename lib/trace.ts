import type { CatalogItem, FoodOption, Plan } from './types';

export interface TraceEntry {
  tool: string;
  args: string;
  purpose?: string;
  /** Absent for simulated calls: no latency is ever made up. */
  latencyMs?: number;
  status: 'simulated' | 'ok' | 'error';
}

/** The calls live mode would make for this plan. Nothing here is sent. */
export function simulatedTrace(items: CatalogItem[], food: FoodOption[], plan: Plan): TraceEntry[] {
  const t = (tool: string, args: string, purpose: string): TraceEntry => ({ tool, args, purpose, status: 'simulated' });
  const out = [t('get_addresses', '{}', 'Pick a delivery address')];
  for (const i of items) out.push(t('search_products', JSON.stringify({ query: i.name }), 'Price and stock'));
  for (const f of food) out.push(t('search_menu', JSON.stringify({ query: f.name }), 'Price and stock'));
  if (plan.basket.length) {
    const lines = plan.basket.map((l) => `{ ${l.item.name}, quantity: ${l.qty} }`).join(', ');
    out.push(
      t('get_cart', '{}', 'Stop unless the cart is empty'),
      t('update_cart', `items: [${lines}]`, 'Only after consent'),
      t('get_cart', '{}', 'Read the real bill'),
      t('get_cart', '{}', 'Check nothing else was added'),
      t('clear_cart', '{}', 'Remove what this run added'),
    );
  }
  for (const n of plan.foodNights) {
    out.push(
      t('get_food_cart', 'addressId: [hidden]', 'Stop unless the cart is empty'),
      t('update_food_cart', `cartItems: [${n.option.name}]`, 'Only after consent'),
      t('get_food_cart', 'addressId: [hidden]', 'Read the real bill'),
      t('get_food_cart', 'addressId: [hidden]', 'Check nothing else was added'),
      t('flush_food_cart', '{}', 'Remove what this run added'),
    );
  }
  return out;
}
