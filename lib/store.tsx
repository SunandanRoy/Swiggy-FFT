'use client';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { parseMess, type MessResult } from './mess';
import { clampTarget, dayGaps, defaultTarget } from './protein';
import { DISHES } from './swiggy/adapters';
import type { Profile } from './types';

const KEY = 'macrocfo:v1';
interface Saved {
  profile: Profile;
  /** False once the user edits the target; until then it follows weight. */
  targetAuto: boolean;
  messText: string;
  noMess: boolean;
  manual: Record<string, number>;
}
const DEFAULTS: Saved = {
  profile: {
    weightKg: 65, targetG: defaultTarget(65), diet: 'veg', allergens: [], equipment: ['kettle'],
    hasFridge: false, monthlyBudget: 3000, spentThisMonth: 1200, planDays: 5,
  },
  targetAuto: true, messText: '', noMess: false, manual: {},
};

function load(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null;
    if (!raw) return DEFAULTS;
    return { ...DEFAULTS, ...raw, profile: { ...DEFAULTS.profile, ...raw.profile } };
  } catch { return DEFAULTS; }
}

interface Store extends Saved {
  ready: boolean;
  mess: MessResult;
  gaps: number[];
  /** Setup and mess are complete enough to plan from. */
  canPlan: boolean;
  setProfile: (p: Partial<Profile>) => void;
  setTarget: (g: number | null) => void;
  setMess: (m: Partial<Pick<Saved, 'messText' | 'noMess'>>) => void;
  setManual: (dish: string, grams: number | null) => void;
  clear: () => void;
  /** True once anything has been saved or changed. */
  started: boolean;
}
const Ctx = createContext<Store | null>(null);

export function StoreProvider({ children }: { children: ReactNode }) {
  const [s, setS] = useState<Saved>(DEFAULTS);
  const [ready, setReady] = useState(false);
  useEffect(() => { setS(load()); setReady(true); }, []);
  useEffect(() => {
    if (!ready) return;
    try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage blocked: keep going in memory */ }
  }, [s, ready]);

  const store = useMemo<Store>(() => {
    const mess = parseMess(s.noMess ? '' : s.messText, s.profile.planDays, DISHES, s.manual);
    return {
      ...s, ready, mess, started: s.messText !== '' || s.noMess,
      gaps: dayGaps(s.profile.targetG, mess.days.map((d) => d.proteinMid)),
      canPlan: s.noMess || (mess.days.some((d) => d.entered) && !mess.unmatched.length && !mess.unplaced.length),
      setProfile: (p) => setS((o) => {
        const profile = { ...o.profile, ...p };
        profile.targetG = o.targetAuto ? defaultTarget(profile.weightKg) : clampTarget(profile.targetG, profile.weightKg);
        return { ...o, profile };
      }),
      setTarget: (g) => setS((o) => ({
        ...o, targetAuto: g === null,
        profile: { ...o.profile, targetG: g === null ? defaultTarget(o.profile.weightKg) : clampTarget(g, o.profile.weightKg) },
      })),
      setMess: (m) => setS((o) => ({ ...o, ...m })),
      setManual: (dish, grams) => setS((o) => {
        const manual = { ...o.manual };
        if (grams === null) delete manual[dish]; else manual[dish] = grams;
        return { ...o, manual };
      }),
      clear: () => { try { localStorage.removeItem(KEY); } catch { /* nothing stored */ } setS(DEFAULTS); },
    };
  }, [s, ready]);
  return <Ctx.Provider value={store}>{children}</Ctx.Provider>;
}

export function useStore(): Store {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore needs StoreProvider');
  return s;
}
