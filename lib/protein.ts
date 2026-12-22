export const G_PER_KG = 0.83; // ICMR-NIN allowance, healthy adults
export const MAX_G_PER_KG = 2.0;
export const MIN_TARGET_G = 30;

export function clampTarget(targetG: number, weightKg: number): number {
  const cap = Math.max(MIN_TARGET_G, Math.floor(MAX_G_PER_KG * weightKg));
  if (!Number.isFinite(targetG)) return defaultTarget(weightKg);
  return Math.min(cap, Math.max(MIN_TARGET_G, Math.round(targetG)));
}

export function defaultTarget(weightKg: number): number {
  return clampTarget(Math.round(G_PER_KG * weightKg), weightKg);
}

export function dayGaps(targetG: number, messMid: number[]): number[] {
  return messMid.map((m) => Math.max(0, targetG - m));
}

export const sum = (xs: number[]): number => xs.reduce((a, b) => a + b, 0);
