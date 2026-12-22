import { describe, expect, it } from 'vitest';
import { parseMess } from '@/lib/mess';
import { clampTarget, dayGaps, defaultTarget } from '@/lib/protein';
import { DISHES } from '@/lib/swiggy/adapters';
import samples from '@/data/mess-samples.json';

describe('mess menu', () => {
  it('sums mid protein, with aliases, case and quantities', () => {
    const r = parseMess('Mon lunch: DAL Fry, rice, chapati x3\nMon dinner: Rajma', 1, DISHES);
    expect(r.days[0]!.proteinMid).toBe(6.5 + 3.5 + 9 + 7);
  });
  it('accepts a day heading above its meals', () => {
    const r = parseMess('Monday\nLunch: dal\nTuesday\nroti x2', 2, DISHES);
    expect(r.days.map((d) => [d.label, d.proteinMid])).toEqual([['Mon', 6.5], ['Tue', 6]]);
  });
  it('reports unmatched dishes and counts nothing for them', () => {
    const r = parseMess('Mon: dal, mystery stew x2', 1, DISHES);
    expect(r.unmatched).toEqual(['mystery stew']);
    expect(r.days[0]!.proteinMid).toBe(6.5);
  });
  it('uses the grams the user gives, including zero', () => {
    const text = 'Mon: mystery stew x2, papad';
    const r = parseMess(text, 1, DISHES, { 'mystery stew': 4, papad: 0 });
    expect(r.unmatched).toEqual([]);
    expect(r.days[0]!.proteinMid).toBe(8);
  });
  it('flags lines with no day, missing days and extra days', () => {
    expect(parseMess('dal, rice', 1, DISHES).unplaced).toEqual(['dal, rice']);
    expect(parseMess('Mon: dal', 3, DISHES).days.map((d) => d.entered)).toEqual([true, false, false]);
    expect(parseMess('Mon: dal\nTue: dal', 1, DISHES).ignoredDays).toEqual(['Tue']);
  });
  it('sample menus cover 5 days with every dish known', () => {
    for (const s of samples) {
      const r = parseMess(s.text, 5, DISHES);
      expect([r.unmatched, r.unplaced, r.days.every((d) => d.entered)]).toEqual([[], [], true]);
    }
  });
});

describe('target and gap', () => {
  it('defaults to 0.83 g per kg within limits', () => {
    expect(defaultTarget(65)).toBe(54);
    expect(clampTarget(500, 65)).toBe(130);
    expect(clampTarget(5, 65)).toBe(30);
  });
  it('a surplus day never offsets another day', () => expect(dayGaps(54, [60, 40])).toEqual([0, 14]));
});
