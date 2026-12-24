import { useState } from 'react';

import { Choice, Empty, Field } from './ui';

import { useAuth, useGym } from '@/lib/auth';
import { type Activity, useClassTypes, useCoaches } from '@/lib/queries';
import { useWords } from '@/lib/words';
import { plateColors } from '@/theme';

export function CoachPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const coaches = useCoaches();
  return (
    <Choice label="Entrenador/a" value={value} onChange={onChange}
      options={[{ value: null, label: 'Sin asignar' }, ...(coaches.data ?? []).map((c) => ({ value: c.id, label: c.full_name }))]} />
  );
}

/** Para filtrar o publicar: una actividad de las que hay, o todas. */
export function ClassTypePicker({ value, onChange, anyLabel }: {
  value: string | null; onChange: (id: string | null) => void; anyLabel: string;
}) {
  const types = useClassTypes();
  return (
    <Choice label="Actividad" value={value} onChange={onChange}
      options={[{ value: null, label: anyLabel }, ...(types.data ?? []).map((t) => ({ value: t.id, label: t.name }))]} />
  );
}

const OTHER = 'Otra';

/** El color siguiente que no se use, para que cada actividad se distinga en el horario. */
export function nextColor(used: { color: string }[], index = 0) {
  const free = plateColors.filter((c) => !used.some((t) => t.color === c));
  return free[index] ?? plateColors[(used.length + index) % plateColors.length];
}

/**
 * La actividad de una clase nueva: las del centro, las ya hechas que aún no usa y «Otra», para escribirla ahí mismo.
 * Las que no están se crean al guardar la clase, y solo puede hacerlo quien administra.
 */
export function useActivity() {
  const gym = useGym().id;
  const { place, activities } = useWords();
  const { isAdmin } = useAuth();
  const types = useClassTypes().data;
  const [picked, setPicked] = useState<string | null>(null);
  const [name, setName] = useState('');

  const used = types ?? [];
  const suggested = isAdmin ? activities.filter((a) => !used.some((t) => t.name.toLowerCase() === a.toLowerCase())) : [];
  // Si solo hay una, ya viene elegida.
  const options = [...used.map((t) => t.name), ...suggested, ...(isAdmin ? [OTHER] : [])];
  const choice = picked && options.includes(picked) ? picked : used.length === 1 ? used[0].name : null;
  const typed = choice === OTHER ? name.trim() : choice;
  const same = used.find((t) => t.name.toLowerCase() === typed?.toLowerCase());
  const activity: Activity | null = same ? { id: same.id } : typed ? { gym_id: gym, name: typed, color: nextColor(used) } : null;

  const picker = types && (types.length === 0 && !isAdmin ? (
    <Empty>{`Todavía no hay actividades. Pide a quien administra el ${place} que cree la primera.`}</Empty>
  ) : (
    <>
      <Choice label="Actividad" value={choice} onChange={setPicked}
        options={options.map((value) => ({ value, label: value }))} />
      {choice === OTHER && (
        <Field label="Qué actividad es" value={name} onChangeText={setName} maxLength={40}
          hint="Escribe la que quieras. Se queda guardada para las próximas clases." />
      )}
    </>
  ));
  /** Tras guardar, la que se ha escrito pasa a ser una más. */
  const saved = () => {
    if (choice === OTHER && typed) setPicked(same?.name ?? typed);
    setName('');
  };
  return { activity, picker, saved };
}
