import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { ClassTypePicker } from '@/components/pickers';
import { Button, Choice, confirm, ErrorNotice, Field, QueryState, Screen, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import type { Tables } from '@/lib/database.types';
import { parseDate, scoreTypeLabel, shortDate, today, type ScoreType } from '@/lib/format';
import { api, useAction, useWod } from '@/lib/queries';

export default function WodEditor() {
  const { id, day } = useLocalSearchParams<{ id?: string; day?: string }>();
  const now = today(useGym().timezone);
  const wod = useWod(id);
  if (!id) return <Screen><Form day={day ?? now} /></Screen>;
  return (
    <Screen>
      <QueryState query={wod} />
      {wod.data === null && <Txt tone="muted">Este WOD ya no existe.</Txt>}
      {wod.data && <Form day={wod.data.day} saved={wod.data} />}
    </Screen>
  );
}

const close = () => (router.canGoBack() ? router.back() : router.replace('/wods'));

function Form({ day: initialDay, saved }: { day: string; saved?: Tables<'wods'> }) {
  const [day, setDay] = useState(shortDate(initialDay));
  const [title, setTitle] = useState(saved?.title ?? '');
  const [description, setDescription] = useState(saved?.description ?? '');
  const [scoreType, setScoreType] = useState<ScoreType>(saved?.score_type ?? 'time');
  const [classType, setClassType] = useState(saved?.class_type_id ?? null);
  const [published, setPublished] = useState(saved?.published ?? true);
  const gym = useGym();
  const save = useAction(api.saveWod);
  // Se cierra antes de refrescar: al refrescar, este formulario desaparece con el WOD.
  const remove = useAction(async (id: string) => {
    await api.deleteWod(id);
    close();
  });
  const date = parseDate(day);

  return (
    <>
      <Field label="Día (día/mes/año)" value={day} onChangeText={setDay} />
      <Field label="Título" value={title} onChangeText={setTitle} maxLength={80} />
      <Field label="Entrenamiento" value={description} onChangeText={setDescription} multiline maxLength={4000} />
      <Choice label="Cómo se puntúa" value={scoreType} onChange={setScoreType}
        options={(Object.keys(scoreTypeLabel) as ScoreType[]).map((value) => ({ value, label: scoreTypeLabel[value] }))} />
      <ClassTypePicker value={classType} onChange={setClassType} anyLabel="Todas" />
      <Choice label="Visibilidad" value={published} onChange={setPublished}
        options={[{ value: true, label: 'Publicado' }, { value: false, label: 'Borrador, solo personal' }]} />
      <ErrorNotice error={save.error ?? remove.error} />
      <Button title="Guardar WOD" busy={save.isPending} disabled={!date || !title.trim() || !description.trim()}
        onPress={() => save.mutate({
          id: saved?.id, gym_id: gym.id, day: date!, title: title.trim(), description: description.trim(),
          score_type: scoreType, class_type_id: classType, published,
        }, { onSuccess: close })} />
      {saved && (
        <Button title="Borrar WOD" kind="danger" busy={remove.isPending}
          onPress={() => confirm('¿Borrar este WOD?', 'También se borrarán los resultados apuntados.', 'Borrar',
            () => remove.mutate(saved.id))} />
      )}
    </>
  );
}
