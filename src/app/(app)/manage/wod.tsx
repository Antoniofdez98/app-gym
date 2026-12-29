import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Trash } from '@/components/icons';
import { ClassTypePicker } from '@/components/pickers';
import { Button, Choice, confirm, Disclosure, Empty, ErrorNotice, Field, List, QueryState, Row, Screen, styles, toast } from '@/components/ui';
import { useGym } from '@/lib/auth';
import type { Tables } from '@/lib/database.types';
import { scoreTypeLabel, today, type ScoreType } from '@/lib/format';
import { sessionGist, sessionMinutes, toWod } from '@/lib/planner/generate';
import { api, useAction, useWod, useWorkoutPlans } from '@/lib/queries';
import { useWords } from '@/lib/words';

export default function WodEditor() {
  const { id, day } = useLocalSearchParams<{ id?: string; day?: string }>();
  const now = today(useGym().timezone);
  const wod = useWod(id);
  const { workout, gone } = useWords();
  if (!id) return <Form day={day ?? now} />;
  if (wod.data) return <Form day={wod.data.day} saved={wod.data} />;
  return (
    <Screen sub page={workout}>
      <QueryState query={wod} />
      {wod.data === null && <Empty>{gone}</Empty>}
    </Screen>
  );
}

const close = () => (router.canGoBack() ? router.back() : router.replace('/wods'));

function Form({ day: initialDay, saved }: { day: string; saved?: Tables<'wods'> }) {
  const words = useWords();
  const [day, setDay] = useState(initialDay);
  const [title, setTitle] = useState(saved?.title ?? '');
  const [description, setDescription] = useState(saved?.description ?? '');
  const [scoreType, setScoreType] = useState<ScoreType>(saved?.score_type ?? (words.scored ? 'time' : 'none'));
  const [classType, setClassType] = useState(saved?.class_type_id ?? null);
  const [published, setPublished] = useState(saved?.published ?? true);
  const gym = useGym();
  const save = useAction(api.saveWod);
  // Se cierra antes de refrescar: al refrescar, este formulario desaparece con el WOD.
  const remove = useAction(async (id: string) => {
    await api.deleteWod(id);
    close();
  });

  return (
    <Screen sub title={saved ? words.edit : words.new} footer={(
      <Button title={published ? 'Publicar' : 'Guardar borrador'} busy={save.isPending}
        needs={{ 'el título': !!title.trim(), 'el entrenamiento': !!description.trim() }}
        onPress={() => save.mutate({
          id: saved?.id, gym_id: gym.id, day, title: title.trim(), description: description.trim(),
          score_type: scoreType, class_type_id: classType, published,
        }, { onSuccess: () => { toast(published ? words.published : 'Borrador guardado'); close(); } })} />
    )}>
      {!saved && (
        <SavedPlans onPick={(wod) => {
          setTitle(wod.title);
          setDescription(wod.description);
          setScoreType(words.scored ? wod.score_type : 'none');
        }} />
      )}
      <View style={styles.form}>
        <DateField label="Día" value={day} onChange={setDay} />
        <Field label="Título" value={title} onChangeText={setTitle} maxLength={80} placeholder={words.scored ? 'Fran' : 'Barre: piernas y glúteo'} />
        <Field label="Entrenamiento" value={description} onChangeText={setDescription} multiline maxLength={4000}
          placeholder={words.scored ? '21-15-9 por tiempo:\n\nThrusters 43/30 kg\nDominadas' : 'Plié en primera posición: 16 reps y 20 pulsos\nSilla en la barra: 40 s'} />
        {(words.scored || scoreType !== 'none') && (
          <Choice label="Cómo se puntúa" value={scoreType} onChange={setScoreType}
            options={(Object.keys(scoreTypeLabel) as ScoreType[]).map((value) => ({ value, label: scoreTypeLabel[value] }))} />
        )}
        <ClassTypePicker value={classType} onChange={setClassType} anyLabel="Todas" />
        <Choice label="Quién lo ve" value={published} onChange={setPublished}
          options={[{ value: true, label: `Todo el ${words.place}` }, { value: false, label: 'Borrador, solo personal' }]} />
      </View>
      <ErrorNotice error={save.error ?? remove.error} />
      {saved && (
        <View style={{ alignItems: 'flex-start' }}>
          <Button small icon={Trash} title="Borrar" kind="danger" busy={remove.isPending}
            onPress={() => confirm(words.remove, 'También se borrarán los resultados apuntados.', 'Borrar',
              () => remove.mutate(saved.id))} />
        </View>
      )}
    </Screen>
  );
}

/** Rellena el entrenamiento con un día de un planning guardado. */
function SavedPlans({ onPick }: { onPick: (wod: ReturnType<typeof toWod>) => void }) {
  const plans = useWorkoutPlans().data?.filter((plan) => plan.saved);
  const [picks, setPicks] = useState(0);
  if (!plans?.length) return null;
  return (
    // La clave lo cierra al elegir, para que se vea lo que se ha rellenado.
    <Disclosure key={picks} title="Usar un planning guardado" detail="Rellena el título y el entrenamiento">
      <List>
        {plans.flatMap((plan) => plan.sessions.map((session, i) => {
          const wod = toWod(plan.options, session);
          const name = plan.sessions.length > 1 ? `${wod.title}, día ${i + 1}` : wod.title;
          return (
            <Row key={`${plan.id}${i}`} title={name} detail={`${sessionGist(session)}. ${sessionMinutes(session)} min`}
              right={<Button small kind="secondary" title="Usar" label={`Usar ${name}`} onPress={() => { onPick(wod); setPicks(picks + 1); }} />} />
          );
        }))}
      </List>
    </Disclosure>
  );
}
