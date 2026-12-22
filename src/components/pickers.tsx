import { Txt, Choice } from './ui';

import { useClassTypes, useMembers } from '@/lib/queries';

export function CoachPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const members = useMembers();
  const coaches = members.data?.filter((m) => m.role !== 'athlete' && m.status === 'active') ?? [];
  return (
    <Choice label="Entrenador/a" value={value} onChange={onChange}
      options={[{ value: null, label: 'Sin asignar' }, ...coaches.map((c) => ({ value: c.id, label: c.full_name }))]} />
  );
}

export function ClassTypePicker({
  value, onChange, anyLabel,
}: {
  value: string | null; onChange: (id: string | null) => void; anyLabel?: string;
}) {
  const types = useClassTypes();
  if (types.data?.length === 0 && !anyLabel) {
    return <Txt tone="muted">Primero hay que crear una actividad en «Horario semanal».</Txt>;
  }
  return (
    <Choice label="Actividad" value={value} onChange={onChange}
      options={[...(anyLabel ? [{ value: null, label: anyLabel }] : []),
        ...(types.data ?? []).map((t) => ({ value: t.id, label: t.name }))]} />
  );
}
