import type { Dish } from './types';

export interface MatchedDish { raw: string; dish: string; unit: string; qty: number; proteinMid: number; manual: boolean }
export interface MessDay { label: string; dishes: MatchedDish[]; unmatched: string[]; proteinMid: number; entered: boolean }
export interface MessResult {
  days: MessDay[];
  /** Distinct dishes with no match and no user decision. They add nothing until resolved. */
  unmatched: string[];
  /** Lines that belong to no day, so nothing in them was counted. */
  unplaced: string[];
  /** Days in the text beyond the plan length. */
  ignoredDays: string[];
}

const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const DAY_RE = /^(mon(?:day)?|tue(?:s|sday)?|wed(?:nesday)?|thu(?:rs?|rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|day\s*\d+)\b\s*[:\-–]?\s*/i;
const MEAL_RE = /^(breakfast|lunch|snacks?|dinner)\b\s*[:\-–]?\s*/i;

export const normalise = (s: string) => s.toLowerCase().trim().replace(/\s+/g, ' ');

function dayLabel(raw: string): string {
  const s = raw.toLowerCase();
  return s.startsWith('day') ? `Day ${s.replace(/\D/g, '')}` : s.charAt(0).toUpperCase() + s.slice(1, 3);
}

function buildIndex(dishes: Dish[]): Map<string, Dish> {
  const index = new Map<string, Dish>();
  for (const d of dishes) for (const n of [d.name, ...d.aliases]) index.set(normalise(n), d);
  return index;
}

/**
 * One line per meal per day: "Mon lunch: dal, rice, roti x3". A day name on its
 * own line also works. `manual` holds grams per serving the user typed for
 * unknown dishes, keyed by normalised name; 0 means "count as zero".
 */
export function parseMess(text: string, planDays: number, dishes: Dish[], manual: Record<string, number> = {}): MessResult {
  const index = buildIndex(dishes);
  const byDay = new Map<string, MessDay>();
  const unplaced: string[] = [];
  let current: MessDay | null = null;

  for (const line of text.split(/\r?\n/)) {
    let rest = line.trim();
    if (!rest) continue;
    const m = DAY_RE.exec(rest);
    if (m) {
      const label = dayLabel(m[1]!);
      current = byDay.get(label) ?? { label, dishes: [], unmatched: [], proteinMid: 0, entered: true };
      byDay.set(label, current);
      rest = rest.slice(m[0].length);
    }
    if (!current) { unplaced.push(line.trim()); continue; }
    rest = rest.replace(MEAL_RE, '');
    for (const part of rest.split(',')) {
      const raw = normalise(part);
      if (!raw) continue;
      const q = /^(.+?)\s*[x×]\s*(\d+(?:\.\d+)?)$/.exec(raw);
      const name = q ? q[1]! : raw;
      const qty = q ? Number(q[2]) : 1;
      const dish = index.get(name);
      if (dish) {
        current.dishes.push({ raw, dish: dish.name, unit: dish.unit, qty, proteinMid: dish.proteinMid * qty, manual: false });
      } else if (Object.hasOwn(manual, name)) {
        current.dishes.push({ raw, dish: name, unit: 'serving, your figure', qty, proteinMid: manual[name]! * qty, manual: true });
      } else current.unmatched.push(name);
    }
  }

  const entered = [...byDay.values()];
  const days = entered.slice(0, planDays);
  for (const d of days) d.proteinMid = d.dishes.reduce((a, x) => a + x.proteinMid, 0);
  // Days with no menu count as zero mess protein; `entered: false` lets the UI say so.
  const spare = DAY_NAMES.filter((n) => !byDay.has(n));
  while (days.length < planDays) {
    days.push({ label: spare.shift() ?? `Day ${days.length + 1}`, dishes: [], unmatched: [], proteinMid: 0, entered: false });
  }
  return {
    days,
    unmatched: [...new Set(days.flatMap((d) => d.unmatched))],
    unplaced,
    ignoredDays: entered.slice(planDays).map((d) => d.label),
  };
}
