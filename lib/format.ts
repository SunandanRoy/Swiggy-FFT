const inr = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 });
export const rupees = (n: number) => `₹${inr.format(n)}`;
export const grams = (n: number) => `${Math.round(n * 10) / 10} g`;
/** Rounds up so a small remaining gap never shows as 0. */
export const gramsUp = (n: number) => `${Math.ceil(n - 1e-9)} g`;
export const perGram = (cost: number, g: number) => `₹${(cost / g).toFixed(2)}`;
