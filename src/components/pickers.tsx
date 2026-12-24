import { router } from 'expo-router';

import { Button, Choice, Empty } from './ui';

import { useAuth } from '@/lib/auth';
import { useClassTypes, useCoaches } from '@/lib/queries';
import { useWords } from '@/lib/words';

export function CoachPicker({ value, onChange }: { value: string | null; onChange: (id: string | null) => void }) {
  const coaches = useCoaches();
  return (
    <Choice label="Entrenador/a" value={value} onChange={onChange}
      options={[{ value: null, label: 'Sin asignar' }, ...(coaches.data ?? []).map((c) => ({ value: c.id, label: c.full_name }))]} />
  );
}

export function ClassTypePicker({
  value, onChange, anyLabel,
}: {
  value: string | null; onChange: (id: string | null) => void; anyLabel?: string;
}) {
  const types = useClassTypes();
  const { place, activities } = useWords();
  const { isAdmin } = useAuth();
  if (types.data?.length === 0 && !anyLabel) {
    return isAdmin ? (
      <Empty action={<Button small title="Crear una actividad" onPress={() => router.push('/manage/schedule')} />}>
        {`Antes de crear clases hace falta una actividad, por ejemplo «${activities[0]}».`}
      </Empty>
    ) : <Empty>{`Todavía no hay actividades. Pide a quien administra el ${place} que cree la primera.`}</Empty>;
  }
  return (
    <Choice label="Actividad" value={value} onChange={onChange}
      options={[...(anyLabel ? [{ value: null, label: anyLabel }] : []),
        ...(types.data ?? []).map((t) => ({ value: t.id, label: t.name }))]} />
  );
}
