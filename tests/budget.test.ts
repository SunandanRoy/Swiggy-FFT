import { expect, it } from 'vitest';
import { budgetLevel, daysLeftInMonth, remainingBudget } from '@/lib/budget';

it('changes colour exactly at 0.65 and above 0.85', () => {
  expect([649, 650, 850, 851].map((s) => budgetLevel(s, 1000))).toEqual(['green', 'amber', 'amber', 'red']);
  expect(budgetLevel(0, 0)).toBe('red');
});
it('never reports negative money', () => expect(remainingBudget(1200, 1000)).toBe(0));
it('counts today in days left', () => {
  expect(daysLeftInMonth(new Date(2026, 11, 22))).toBe(10);
  expect(daysLeftInMonth(new Date(2026, 11, 31))).toBe(1);
});
