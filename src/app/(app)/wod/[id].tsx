import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { onPodium, Podium } from '@/components/podium';
import { ReportLink } from '@/components/report-link';
import { Avatar, Button, Card, Choice, Columns, confirm, Empty, ErrorNotice, Field, List, QueryState, Screen, Section, styles, Tag, toast, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatScore, longDay, readScore, type ScoreType } from '@/lib/format';
import { api, useAction, useRanking, useWod } from '@/lib/queries';
import { useWords } from '@/lib/words';

type Result = { score: number; extra_reps: number; rx: boolean; notes: string | null };

export default function Wod() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isAdmin } = useAuth();
  const wod = useWod(id);
  const ranking = useRanking(id);
  const mine = wod.data?.wod_results[0];
  const { workout, gone } = useWords();
  const podium = onPodium(ranking.data ?? []);

  return (
    <Screen sub page={wod.data?.title ?? workout} columns onRefresh={() => Promise.all([wod.refetch(), ranking.refetch()])}>
      <QueryState query={wod} />
      {wod.data === null && <Empty>{gone}</Empty>}
      {wod.data && (
        <View style={{ gap: 8 }}>
          <Txt variant="small" tone="muted">{longDay(wod.data.day)}</Txt>
          <Txt variant="display">{wod.data.title}</Txt>
        </View>
      )}
      {/* En el móvil, el resultado va antes que el texto: es a lo que se viene. */}
      {wod.data && (
        <Columns asideFirst
          main={(
            <Section title="Entrenamiento">
              <Txt selectable style={{ fontSize: 18, lineHeight: 27 }}>{wod.data.description}</Txt>
              {!isAdmin && wod.data.published && <ReportLink params={{ wod: id }} />}
            </Section>
          )}
          aside={wod.data.score_type !== 'none' && (
            <>
              <MyResult wod={id} type={wod.data.score_type} saved={mine} />
              <Section title="Ranking">
                <QueryState query={ranking} empty="Nadie ha apuntado su resultado todavía." />
                {podium.length > 0 && <Podium rows={podium} score={(row) => formatScore(wod.data!.score_type, row.score, row.extra_reps)} />}
                {!!ranking.data && ranking.data.length > podium.length && (
                  <List>
                    {ranking.data.slice(podium.length).map((row, index) => (
                      <View key={index} style={[styles.item, { minHeight: 52 }]}>
                        <Txt variant="heading" accessibilityRole="text" tone={row.position <= 3 ? 'text' : 'muted'} style={{ width: 26 }}>{row.position}</Txt>
                        <Avatar name={row.name} photo={row.photo} size={32} />
                        <Txt variant={row.is_me ? 'strong' : 'body'} tone={row.is_me ? 'primary' : 'text'} style={{ flex: 1 }}>
                          {row.is_me ? `${row.name} (tú)` : row.name}
                        </Txt>
                        {row.rx && <Tag tone="primary">RX</Tag>}
                        <Txt variant="heading" accessibilityRole="text" style={{ fontVariant: ['tabular-nums'] }}>{formatScore(wod.data!.score_type, row.score, row.extra_reps)}</Txt>
                      </View>
                    ))}
                  </List>
                )}
              </Section>
            </>
          )} />
      )}
    </Screen>
  );
}

function MyResult({ wod, type, saved }: { wod: string; type: ScoreType; saved?: Result }) {
  const [editing, setEditing] = useState(false);
  const remove = useAction(api.deleteResult);
  if (!saved || editing) {
    return (
      <Section title={saved ? 'Cambia tu resultado' : 'Apunta tu resultado'}>
        <ResultForm wod={wod} type={type} saved={saved} onClose={() => setEditing(false)} />
      </Section>
    );
  }
  return (
    <Section title="Tu resultado">
      <Card>
        <View>
          <Txt variant="display" accessibilityRole="text">{formatScore(type, saved.score, saved.extra_reps)}</Txt>
          <Txt tone="muted">{saved.rx ? 'Tal cual (RX)' : 'Adaptado (escalado)'}</Txt>
        </View>
        {!!saved.notes && <Txt>{saved.notes}</Txt>}
        <ErrorNotice error={remove.error} />
        <View style={styles.wrap}>
          <Button small kind="secondary" title="Cambiar" label="Cambiar tu resultado" onPress={() => setEditing(true)} />
          <Button small kind="plain" title="Borrar" label="Borrar tu resultado" busy={remove.isPending}
            onPress={() => confirm('¿Borrar tu resultado?', 'Desaparecerá también del ranking.', 'Borrar', () => remove.mutate(wod))} />
        </View>
      </Card>
    </Section>
  );
}

/** Qué se pregunta según cómo se puntúa el entrenamiento. */
const ASK: Record<Exclude<ScoreType, 'none'>, { question: string; first: string; second?: string; hint?: string; missing: string }> = {
  time: { question: '¿Cuánto has tardado?', first: 'Minutos', second: 'Segundos', missing: 'el tiempo' },
  rounds_reps: {
    question: '¿Hasta dónde has llegado?', first: 'Rondas completas', second: 'Reps sueltas',
    hint: 'Reps sueltas: las que llevabas de la última ronda, si se quedó a medias.', missing: 'las rondas completas',
  },
  reps: { question: '¿Cuántas repeticiones has hecho?', first: 'Repeticiones en total', missing: 'las repeticiones' },
  weight: { question: '¿Cuánto peso has levantado?', first: 'Kilos', hint: 'El peso más alto que hayas conseguido.', missing: 'el peso' },
};

function ResultForm({ wod, type, saved, onClose }: { wod: string; type: ScoreType; saved?: Result; onClose: () => void }) {
  const isTime = type === 'time';
  const [first, setFirst] = useState(
    !saved ? '' : isTime ? String(Math.floor(saved.score / 60)) : String(saved.score).replace('.', ','));
  const [second, setSecond] = useState(!saved ? '' : isTime ? String(Math.round(saved.score % 60)).padStart(2, '0') : String(saved.extra_reps));
  const [rx, setRx] = useState(saved?.rx ?? true);
  const [notes, setNotes] = useState(saved?.notes ?? '');
  const { profile } = useAuth();
  const save = useAction(api.saveResult);
  if (type === 'none') return null;

  const ask = ASK[type];
  const result = readScore(type, first, second);
  // Al llegar el resultado guardado este formulario se desmonta: por eso el aviso va con la promesa.
  const submit = () => save.mutateAsync({ wod, profile: profile!.id, exists: !!saved, ...result!, rx, notes: notes.trim() || null })
    .then(() => { toast('Resultado guardado'); onClose(); }, () => {});

  return (
    <Card style={{ gap: 20 }}>
      <View style={{ gap: 10 }}>
        <Txt variant="strong">{ask.question}</Txt>
        <View style={styles.fields}>
          <Field label={ask.first} value={first} onChangeText={setFirst} inputMode={type === 'weight' ? 'decimal' : 'numeric'}
            maxLength={isTime ? 3 : 6} style={big} />
          {ask.second && (
            <Field label={ask.second} value={second} onChangeText={setSecond} inputMode="numeric" maxLength={isTime ? 2 : 4} style={big}
              error={isTime && Number(second) > 59 && 'De 0 a 59'} />
          )}
        </View>
        {ask.hint && <Txt variant="small" tone="muted">{ask.hint}</Txt>}
      </View>
      <View style={{ gap: 8 }}>
        <Choice label="¿Cómo lo has hecho?" value={rx} onChange={setRx}
          options={[{ value: true, label: 'Tal cual (RX)' }, { value: false, label: 'Adaptado (escalado)' }]} />
        <Txt variant="small" tone="muted">
          {rx ? 'Con los pesos y ejercicios que están escritos.' : 'Con menos peso o cambiando algún ejercicio.'}
        </Txt>
      </View>
      <Field label="Notas (opcional, solo las ves tú)" value={notes} onChangeText={setNotes} maxLength={500} />
      <ErrorNotice error={save.error} />
      <Button title="Guardar resultado" busy={save.isPending} needs={{ [ask.missing]: !!result }} onPress={submit} />
      {saved && <Button title="Cancelar" kind="plain" onPress={onClose} />}
    </Card>
  );
}

const big = { minHeight: 60, fontSize: 24 };
