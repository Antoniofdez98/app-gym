import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DateField } from '@/components/date-field';
import { Trash } from '@/components/icons';
import { Progress, type Point } from '@/components/records';
import {
  Button, Card, Choice, Columns, confirm, Disclosure, Empty, ErrorNotice, Field, IconButton, List, QueryState, Row, Screen, Section, styles,
  toast, Txt,
} from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import { compactDate, parseInteger, parseNumber, plural, today } from '@/lib/format';
import { api, useAction, useRecords } from '@/lib/queries';
import {
  bestByReps, bestRecord, compareRecords, hasRx, oneRepMax, parseLongTime, percentOf, recordExercise, recordText,
  type PersonalRecord, type RecordExercise,
} from '@/lib/records';

export default function RecordScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const exercise = recordExercise(id);
  const records = useRecords();
  const rows = records.data?.filter((r) => r.exercise === id) ?? [];
  if (!exercise) return <Screen sub page="Tu marca"><Empty>Este ejercicio no existe.</Empty></Screen>;
  return (
    <Screen sub page="Tu marca" columns onRefresh={records.refetch}>
      <View style={{ gap: 4 }}>
        <Txt variant="display">{exercise.name}</Txt>
        {!!exercise.detail && <Txt tone="muted">{exercise.detail}</Txt>}
      </View>
      <QueryState query={records} />
      {records.data && (
        <Columns asideFirst
          main={rows.length > 0 ? <History exercise={exercise} rows={rows} /> : <Empty>Aún no tienes ninguna marca aquí. Solo las ves tú.</Empty>}
          aside={(
            <>
              {rows.length > 0 && <Best exercise={exercise} rows={rows} />}
              {/* La clave limpia el formulario al guardar. */}
              <Section title="Nueva marca"><RecordForm key={rows.length} exercise={exercise} rows={rows} /></Section>
            </>
          )} />
      )}
    </Screen>
  );
}

function Best({ exercise, rows }: { exercise: RecordExercise; rows: PersonalRecord[] }) {
  if (exercise.type !== 'weight') {
    const best = bestRecord(rows)!;
    return (
      <Card>
        <View>
          <Txt variant="small" tone="muted">{`Tu mejor marca${best.rx ? '' : ' (escalado)'}`}</Txt>
          <Txt variant="display" accessibilityRole="text">{recordText(best)}</Txt>
        </View>
      </Card>
    );
  }
  const max = oneRepMax(rows);
  return (
    <>
      <Card>
        {max && (
          <View>
            <Txt variant="small" tone="muted">{max.estimated ? 'Tu máximo a una repetición, estimado' : 'Tu máximo a una repetición'}</Txt>
            <Txt variant="display" accessibilityRole="text">{kg(max.kg)}</Txt>
          </View>
        )}
        <View style={{ gap: 4 }}>
          {bestByReps(rows).map((r) => (
            <View key={r.reps} style={styles.between}>
              <Txt variant="small" tone="muted">{plural(r.reps!, 'repetición', 'repeticiones')}</Txt>
              <Txt variant="strong">{kg(r.score)}</Txt>
            </View>
          ))}
        </View>
      </Card>
      {max && (
        <Disclosure title="Porcentajes" detail="Qué peso es el 70 % de tu máximo">
          <View style={{ gap: 6 }}>
            {[95, 90, 85, 80, 75, 70, 65, 60, 50].map((percent) => (
              <View key={percent} style={styles.between}>
                <Txt>{`${percent} %`}</Txt>
                <Txt variant="strong">{kg(percentOf(max.kg, percent))}</Txt>
              </View>
            ))}
          </View>
        </Disclosure>
      )}
    </>
  );
}

const kg = (n: number) => `${String(n).replace('.', ',')} kg`;

/** Lo que se puede comparar entre sí: en pesos, el máximo estimado; en lo demás, lo hecho igual que la mejor marca. */
function progress(rows: PersonalRecord[]): Point[] {
  const best = bestRecord(rows)!;
  const days = new Map<string, Point>();
  // De la más antigua a la más nueva; de cada día, la mejor.
  for (const row of [...rows].sort((a, b) => a.day.localeCompare(b.day) || compareRecords(b, a))) {
    if (best.score_type === 'weight') {
      const max = oneRepMax([row]);
      const before = days.get(row.day);
      if (max && !(before && before.value > max.kg)) days.set(row.day, { day: row.day, value: max.kg, text: kg(max.kg) });
    } else if (row.rx === best.rx) {
      days.set(row.day, { day: row.day, value: row.score + Math.min(row.extra_reps, 999) / 1000, text: recordText(row) });
    }
  }
  return [...days.values()];
}

function History({ exercise, rows }: { exercise: RecordExercise; rows: PersonalRecord[] }) {
  const now = today(useGym().timezone);
  const remove = useAction(api.deleteRecord);
  const points = progress(rows);
  return (
    <>
      {points.length > 1 && (
        <Section title={exercise.type === 'weight' ? 'Tu máximo estimado' : 'Tu evolución'}>
          <Card><Progress points={points} lowerIsBetter={exercise.type === 'time'} /></Card>
        </Section>
      )}
      <Section title="Historial">
        <ErrorNotice error={remove.error} />
        <List>
          {rows.map((r) => (
            <Row key={r.id} title={recordText(r)} detail={`${compactDate(r.day, now)}${r.rx ? '' : ', escalado'}`}
              right={<IconButton icon={Trash} tone="muted" label={`Borrar ${recordText(r)}, ${compactDate(r.day, now)}`} disabled={remove.isPending}
                onPress={() => confirm('¿Borrar esta marca?', `${recordText(r)}, ${compactDate(r.day, now)}.`, 'Borrar', () => remove.mutate(r.id))} />} />
          ))}
        </List>
      </Section>
    </>
  );
}

const LABEL = { time: 'Tiempo (min:seg)', rounds_reps: 'Rondas', reps: 'Repeticiones', weight: 'Peso (kg)' };
const REPS = [1, 2, 3, 5, 8, 10];

function RecordForm({ exercise, rows }: { exercise: RecordExercise; rows: PersonalRecord[] }) {
  const { type } = exercise;
  const { profile } = useAuth();
  const now = today(useGym().timezone);
  const [score, setScore] = useState('');
  const [extra, setExtra] = useState('');
  const [reps, setReps] = useState(1);
  const [rx, setRx] = useState(true);
  const [day, setDay] = useState(now);
  const save = useAction(api.addRecord);

  const read = type === 'time' ? parseLongTime(score) : type === 'weight' ? parseNumber(score) : parseInteger(score);
  const value = read && read < 100_000 ? Math.round(read * 100) / 100 : null;
  const extraReps = type === 'rounds_reps' && extra.trim() ? parseInteger(extra) : 0;
  const valid = !!value && extraReps !== null && extraReps < 10_000;

  const submit = () => {
    const row = { score_type: type, score: value!, extra_reps: extraReps!, reps: type === 'weight' ? reps : null, rx, day };
    // Un peso se compara con lo hecho a esas repeticiones o más; una escalada, con todas.
    const rivals = rows.filter((r) => type !== 'weight' || r.reps! >= reps);
    const isBest = rows.length > 0 && rivals.every((r) => compareRecords({ ...r, ...row }, r) < 0);
    // La clave cambia al llegar los datos y desmonta esto: por eso el aviso va con la promesa.
    save.mutateAsync({ ...row, profile_id: profile!.id, exercise: exercise.id })
      .then(() => toast(isBest ? '¡Nueva mejor marca!' : 'Marca guardada'), () => {});
  };

  return (
    <Card>
      <View style={styles.fields}>
        <Field label={LABEL[type]} value={score} onChangeText={setScore} placeholder={type === 'time' ? '8:45' : undefined}
          inputMode={type === 'weight' ? 'decimal' : type === 'time' ? 'text' : 'numeric'} />
        {type === 'rounds_reps' && <Field label="Reps extra" value={extra} onChangeText={setExtra} inputMode="numeric" />}
      </View>
      {type === 'weight' && (
        <Choice label="Repeticiones seguidas" value={reps} onChange={setReps}
          options={REPS.map((n) => ({ value: n, label: String(n), spoken: plural(n, 'repetición', 'repeticiones') }))} />
      )}
      {hasRx(exercise) && <Choice label="Nivel" value={rx} onChange={setRx} options={[{ value: true, label: 'RX' }, { value: false, label: 'Escalado' }]} />}
      <DateField label="Día" value={day} onChange={setDay} />
      <ErrorNotice error={save.error} />
      <Button title="Guardar marca" busy={save.isPending} onPress={submit}
        needs={{ [type === 'time' ? 'el tiempo, por ejemplo 8:45' : type === 'weight' ? 'el peso' : 'el resultado']: valid, 'un día que ya haya llegado': day <= now }} />
    </Card>
  );
}
