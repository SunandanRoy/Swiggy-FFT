export type BudgetLevel = 'green' | 'amber' | 'red';

/** Green below 0.65, amber from 0.65 to 0.85 inclusive, red above 0.85. */
export function budgetLevel(spent: number, budget: number): BudgetLevel {
  if (budget <= 0) return 'red';
  const used = spent / budget;
  if (used < 0.65) return 'green';
  return used <= 0.85 ? 'amber' : 'red';
}

export function remainingBudget(spent: number, budget: number): number {
  return Math.max(0, budget - spent);
}

/** Days left in the month, counting today. */
export function daysLeftInMonth(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate() - now.getDate() + 1;
}
