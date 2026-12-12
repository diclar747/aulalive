import { Check } from "lucide-react";

export type PickerSubject = { id: string; name: string; category: string };

/** Selector de materias en forma de chips, agrupado por categoría (envía `subjects` múltiples). */
export function SubjectPicker({ subjects, selected = [], name = "subjects" }: { subjects: PickerSubject[]; selected?: string[]; name?: string }) {
  const groups = new Map<string, PickerSubject[]>();
  for (const s of subjects) groups.set(s.category, [...(groups.get(s.category) ?? []), s]);
  const chosen = new Set(selected);
  return (
    <div className="space-y-4">
      {[...groups.entries()].map(([category, items]) => (
        <fieldset key={category}>
          <legend className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">{category}</legend>
          <div className="flex flex-wrap gap-2">
            {items.map((s) => (
              <label
                key={s.id}
                className="group inline-flex cursor-pointer select-none items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition hover:border-brand-300 has-checked:border-brand-600 has-checked:bg-brand-600 has-checked:text-white has-focus-visible:ring-2 has-focus-visible:ring-brand-300"
              >
                <input type="checkbox" name={name} value={s.id} defaultChecked={chosen.has(s.id)} className="sr-only" />
                <Check className="hidden h-4 w-4 group-has-checked:block" aria-hidden />
                {s.name}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
