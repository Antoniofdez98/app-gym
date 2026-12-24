import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { onPodium, Podium } from '@/components/podium';
import { Button, Card, Choice, Columns, confirm, Empty, ErrorNotice, Field, List, QueryState, Screen, Section, styles, Tag, toast, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { formatScore, longDay, parseDuration, parseInteger, parseNumber, type ScoreType } from '@/lib/format';
import { api, useAction, useRanking, useWod } from '@/lib/queries';
import { useWords } from '@/lib/words';

type Result = { score: number; extra_reps: number; rx: boolean; notes: string | null };

export default function Wod() {
  const { id } = useLocalSearchParams<{ id: string }>();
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
        <Columns
          main={(
            <View style={{ gap: 8 }}>
              <Txt variant="small" tone="muted">{longDay(wod.data.day)}</Txt>
              <Txt variant="display">{wod.data.title}</Txt>
              <Txt selectable style={{ fontSize: 18, lineHeight: 27, marginTop: 6 }}>{wod.data.description}</Txt>
            </View>
          )}
          aside={wod.data.score_type !== 'none' && (
            <>
              <Section title="Tu resultado">
                {/* La clave reinicia el formulario al guardar o borrar. */}
                <ResultForm key={mine ? 'saved' : 'new'} wod={id} type={wod.data.score_type} saved={mine} />
              </Section>
              <Section title="Ranking">
                <QueryState query={ranking} empty="Nadie ha apuntado su resultado todavía." />
                {podium.length > 0 && <Podium rows={podium} score={(row) => formatScore(wod.data!.score_type, row.score, row.extra_reps)} />}
                {!!ranking.data && ranking.data.length > podium.length && (
                  <List>
                    {ranking.data.slice(podium.length).map((row, index) => (
                      <View key={index} style={[styles.item, { minHeight: 52 }]}>
                        <Txt variant="heading" accessibilityRole="text" tone={row.position <= 3 ? 'text' : 'muted'} style={{ width: 26 }}>{row.position}</Txt>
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
  const zero = type === 'time' && /^0+:00$/.test(score.trim());
  const extraReps = type === 'rounds_reps' && extra.trim() ? parseInteger(extra) : 0;
  const label = { time: 'Tiempo (min:seg)', rounds_reps: 'Rondas', reps: 'Repeticiones', weight: 'Peso (kg)', none: '' }[type];

  return (
    <Card>
      <View style={styles.fields}>
        <Field label={label} value={score} error={zero && 'El tiempo no puede ser 0:00.'} onChangeText={setScore} placeholder={type === 'time' ? '8:45' : undefined}
          inputMode={type === 'weight' ? 'decimal' : type === 'time' ? 'text' : 'numeric'} />
        {type === 'rounds_reps' && <Field label="Reps extra" value={extra} onChangeText={setExtra} inputMode="numeric" />}
      </View>
      <Choice label="Nivel" value={rx} onChange={setRx} options={[{ value: true, label: 'RX' }, { value: false, label: 'Escalado' }]} />
      <Field label="Notas (solo las ves tú)" value={notes} onChangeText={setNotes} maxLength={500} />
      <ErrorNotice error={save.error ?? remove.error} />
      <Button title={saved ? 'Actualizar resultado' : 'Guardar resultado'} busy={save.isPending}
        needs={{ [type === 'time' ? 'el tiempo, por ejemplo 8:45' : 'el resultado']: value !== null && !zero && extraReps !== null }}
        onPress={() => save.mutate({ wod, profile: profile!.id, exists: !!saved, score: value!, extra_reps: extraReps!, rx, notes: notes.trim() || null },
          { onSuccess: () => toast('Resultado guardado') })} />
      {saved && <Button title="Borrar resultado" kind="plain" busy={remove.isPending} 
        onPress={() => confirm('¿Borrar tu resultado?', 'Desaparecerá también del ranking.', 'Borrar', () => remove.mutate(wod))} />}
    </Card>
  );
}
