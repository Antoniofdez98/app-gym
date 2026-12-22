import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Choice, ErrorNotice, Field, QueryState, Screen, Section, styles, Tag, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatScore, longDay, parseDuration, parseInteger, parseNumber, type ScoreType } from '@/lib/format';
import { api, useAction, useRanking, useWod } from '@/lib/queries';

type Result = { score: number; extra_reps: number; rx: boolean; notes: string | null };

export default function Wod() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const wod = useWod(id);
  const ranking = useRanking(id);
  const mine = wod.data?.wod_results[0];

  return (
    <Screen onRefresh={() => Promise.all([wod.refetch(), ranking.refetch()])}>
      <QueryState query={wod} />
      {wod.data === null && <Txt tone="muted">Este WOD ya no está disponible.</Txt>}
      {wod.data && (
        <>
          <View style={{ gap: 6 }}>
            <Txt variant="small" tone="muted">{longDay(wod.data.day)}</Txt>
            <Txt variant="display">{wod.data.title}</Txt>
            <Txt selectable>{wod.data.description}</Txt>
          </View>
          {wod.data.score_type !== 'none' && (
            <>
              <Section title="Tu resultado">
                {/* La clave reinicia el formulario al guardar o borrar. */}
                <ResultForm key={mine ? 'saved' : 'new'} wod={id} type={wod.data.score_type} saved={mine} />
              </Section>
              <Section title="Ranking">
                <QueryState query={ranking} empty="Nadie ha apuntado su resultado todavía." />
                {!!ranking.data?.length && (
                  <Card>
                    {ranking.data.map((row, index) => (
                      <View key={index} style={styles.row}>
                        <Txt variant="heading" tone="muted" style={{ width: 28 }}>{row.position}</Txt>
                        <Txt variant={row.is_me ? 'strong' : 'body'} tone={row.is_me ? 'primary' : 'text'} style={{ flex: 1 }}>
                          {row.is_me ? `${row.name} (tú)` : row.name}
                        </Txt>
                        {row.rx && <Tag tone="primary">RX</Tag>}
                        <Txt variant="heading">{formatScore(wod.data!.score_type, row.score, row.extra_reps)}</Txt>
                      </View>
                    ))}
                  </Card>
                )}
              </Section>
            </>
          )}
        </>
      )}
    </Screen>
  );
}

function ResultForm({ wod, type, saved }: { wod: string; type: ScoreType; saved?: Result }) {
  const [score, setScore] = useState(
    !saved ? '' : type === 'time' ? formatScore('time', saved.score, 0) : String(saved.score).replace('.', ','));
  const [extra, setExtra] = useState(saved ? String(saved.extra_reps) : '');
  const [rx, setRx] = useState(saved?.rx ?? true);
  const [notes, setNotes] = useState(saved?.notes ?? '');
  const { profile } = useAuth();
  const save = useAction(api.saveResult);
  const remove = useAction(api.deleteResult);

  const value = type === 'time' ? parseDuration(score) : type === 'weight' ? parseNumber(score) : parseInteger(score);
  const extraReps = type === 'rounds_reps' && extra.trim() ? parseInteger(extra) : 0;
  const label = { time: 'Tiempo (min:seg)', rounds_reps: 'Rondas', reps: 'Repeticiones', weight: 'Peso (kg)', none: '' }[type];

  return (
    <Card>
      <View style={styles.fields}>
        <Field label={label} value={score} onChangeText={setScore} placeholder={type === 'time' ? '8:45' : undefined}
          inputMode={type === 'weight' ? 'decimal' : type === 'time' ? 'text' : 'numeric'} />
        {type === 'rounds_reps' && <Field label="Reps extra" value={extra} onChangeText={setExtra} inputMode="numeric" />}
      </View>
      <Choice label="Nivel" value={rx} onChange={setRx} options={[{ value: true, label: 'RX' }, { value: false, label: 'Escalado' }]} />
      <Field label="Notas (solo las ves tú)" value={notes} onChangeText={setNotes} maxLength={500} />
      <ErrorNotice error={save.error ?? remove.error} />
      <Button title={saved ? 'Actualizar resultado' : 'Guardar resultado'} busy={save.isPending}
        disabled={value === null || extraReps === null}
        onPress={() => save.mutate({ wod, profile: profile!.id, exists: !!saved, score: value!, extra_reps: extraReps!, rx, notes: notes.trim() || null })} />
      {saved && <Button title="Borrar resultado" kind="plain" busy={remove.isPending} onPress={() => remove.mutate(wod)} />}
    </Card>
  );
}
