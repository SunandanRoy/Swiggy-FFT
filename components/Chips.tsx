'use client';
import { useStore } from '@/lib/store';
import type { Allergen, Equipment } from '@/lib/types';

const EQUIPMENT: [Equipment, string][] = [['none', 'No cooking'], ['kettle', 'Kettle'], ['sandwich', 'Sandwich maker'], ['induction', 'Induction'], ['microwave', 'Microwave']];
const ALLERGENS: [Allergen, string][] = [['milk', 'Milk'], ['peanut', 'Peanut'], ['soy', 'Soy'], ['gluten', 'Gluten'], ['egg', 'Egg'], ['fish', 'Fish'], ['treenut', 'Tree nuts']];

function Chip({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`min-h-10 rounded-full border px-3 text-sm font-medium ${on ? 'border-accent bg-accent text-white' : 'border-rule bg-white'}`}>
      {label}
    </button>
  );
}
export function EquipmentChips() {
  const { profile, setProfile } = useStore();
  const toggle = (e: Equipment) => {
    if (e === 'none') return setProfile({ equipment: ['none'] });
    const rest = profile.equipment.filter((x) => x !== 'none' && x !== e);
    const next = profile.equipment.includes(e) ? rest : [...rest, e];
    setProfile({ equipment: next.length ? next : ['none'] });
  };
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">What can you cook with?</legend>
      <div className="flex flex-wrap gap-2">
        {EQUIPMENT.map(([e, l]) => <Chip key={e} label={l} on={profile.equipment.includes(e)} onClick={() => toggle(e)} />)}
      </div>
    </fieldset>
  );
}
export function AllergenChips() {
  const { profile, setProfile } = useStore();
  const toggle = (a: Allergen) => setProfile({
    allergens: profile.allergens.includes(a) ? profile.allergens.filter((x) => x !== a) : [...profile.allergens, a],
  });
  return (
    <fieldset>
      <legend className="mb-2 text-sm font-semibold">Any allergies?</legend>
      <div className="flex flex-wrap gap-2">
        {ALLERGENS.map(([a, l]) => <Chip key={a} label={l} on={profile.allergens.includes(a)} onClick={() => toggle(a)} />)}
      </div>
    </fieldset>
  );
}
