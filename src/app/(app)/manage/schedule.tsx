import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { ClassTypePicker, CoachPicker } from '@/components/pickers';
import { Button, Card, confirm, ErrorNotice, Field, Notice, QueryState, Screen, Section, styles, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { parseInteger, parseTime, plural, weekdayName } from '@/lib/format';
import { api, useAction, useClassTypes, useTemplates } from '@/lib/queries';
import { plateColors, useColors } from '@/theme';

const WEEK = [1, 2, 3, 4, 5, 6, 7];

export default function Schedule() {
  const templates = useTemplates();
  const remove = useAction(api.removeTemplate);
  return (
    <Screen onRefresh={templates.refetch}>
      <Activities />
      <AddTemplates />
      <Section title="Clases que se repiten">
        <QueryState query={templates} empty="El horario está vacío." />
        <ErrorNotice error={remove.error} />
        {!!remove.data && (
          <Notice tone="warning">
            {`${plural(remove.data, 'clase futura ya tenía', 'clases futuras ya tenían')} actividad y se mantiene en el calendario. Anúlala desde «Clases» si no se va a dar.`}
          </Notice>
        )}
        {WEEK.map((weekday) => {
          const rows = templates.data?.filter((t) => t.weekday === weekday);
          if (!rows?.length) return null;
          return (
            <Card key={weekday}>
              <Txt variant="heading">{weekdayName(weekday)}</Txt>
              {rows.map((t) => {
                const title = `${t.start_time.slice(0, 5)} ${t.class_types.name}`;
                return (
                  <View key={t.id} style={styles.between}>
                    <Dot color={t.class_types.color} />
                    <View style={{ flex: 1 }}>
                      <Txt variant="strong">{title}</Txt>
                      <Txt variant="small" tone="muted">
                        {[`${t.duration_min} min`, `${t.capacity} plazas`, t.profiles?.full_name].filter(Boolean).join(' · ')}
                      </Txt>
                    </View>
                    <Button small kind="plain" title="Quitar" label={`Quitar ${weekdayName(weekday)} ${title}`}
                      onPress={() => confirm('¿Quitar esta clase del horario?',
                        'Dejará de repetirse. Las próximas que ya tengan reservas se mantienen.', 'Quitar', () => remove.mutate(t.id))} />
                  </View>
                );
              })}
            </Card>
          );
        })}
      </Section>
    </Screen>
  );
}

const Dot = ({ color }: { color: string }) => (
  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: color }} />
);

function Activities() {
  const colors = useColors();
  const types = useClassTypes();
  const gym = useGym();
  const add = useAction(api.addClassType);
  const archive = useAction(api.archiveClassType);
  const [name, setName] = useState('');
  const [color, setColor] = useState(plateColors[1]);
  return (
    <Section title="Actividades">
      <Card>
        <QueryState query={types} empty="Crea la primera, por ejemplo «WOD» u «Open Box»." />
        {types.data?.map((t) => (
          <View key={t.id} style={styles.between}>
            <Dot color={t.color} />
            <Txt variant="strong" style={{ flex: 1 }}>{t.name}</Txt>
            <Button small kind="plain" title="Retirar" label={`Retirar ${t.name}`} onPress={() => confirm(`¿Retirar «${t.name}»?`,
              'No se podrá usar en clases nuevas. Las que ya están en el horario siguen.', 'Retirar', () => archive.mutate(t.id))} />
          </View>
        ))}
        <Field label="Nueva actividad" value={name} onChangeText={setName} maxLength={40} />
        <View style={[styles.wrap, { gap: 12 }]} accessibilityRole="radiogroup" accessibilityLabel="Color">
          {plateColors.map((c, index) => (
            <Pressable key={c} accessibilityRole="radio" accessibilityLabel={`Color ${index + 1}`} accessibilityState={{ checked: c === color }}
              onPress={() => setColor(c)}
              style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c, borderWidth: 4, borderColor: c === color ? colors.text : c }} />
          ))}
        </View>
        <ErrorNotice error={add.error ?? archive.error} />
        <Button kind="secondary" title="Añadir actividad" busy={add.isPending} disabled={!name.trim()}
          onPress={() => add.mutate({ gym_id: gym.id, name: name.trim(), color }, { onSuccess: () => setName('') })} />
      </Card>
    </Section>
  );
}

function AddTemplates() {
  const colors = useColors();
  const [type, setType] = useState<string | null>(null);
  const [coach, setCoach] = useState<string | null>(null);
  const [days, setDays] = useState<number[]>([]);
  const [times, setTimes] = useState('');
  const [duration, setDuration] = useState('60');
  const [capacity, setCapacity] = useState('12');
  const gym = useGym();
  const add = useAction(api.addTemplates);

  const hours = times.split(/[,\s]+/).filter(Boolean).map(parseTime);
  const minutes = parseInteger(duration);
  const places = parseInteger(capacity);
  const valid = type && days.length > 0 && hours.length > 0 && !hours.includes(null) && minutes && places;

  return (
    <Section title="Añadir al horario">
      <Card>
        <ClassTypePicker value={type} onChange={setType} />
        <View style={{ gap: 6 }}>
          <Txt variant="small">Días</Txt>
          <View style={styles.wrap}>
            {WEEK.map((d) => {
              const on = days.includes(d);
              return (
                <Pressable key={d} accessibilityRole="checkbox" accessibilityLabel={weekdayName(d)} accessibilityState={{ checked: on }}
                  onPress={() => setDays(on ? days.filter((x) => x !== d) : [...days, d])}
                  style={[styles.chip, { backgroundColor: on ? colors.primary : colors.surface, borderColor: on ? colors.primary : colors.border }]}>
                  <Txt variant="small" style={{ color: on ? colors.onPrimary : colors.text }}>{weekdayName(d).slice(0, 3)}</Txt>
                </Pressable>
              );
            })}
          </View>
        </View>
        <Field label="Horas de inicio" value={times} onChangeText={setTimes} placeholder="7:00, 9:30, 18:00"
          hint="Puedes poner varias separadas por comas." />
        <View style={styles.fields}>
          <Field label="Duración (min)" value={duration} onChangeText={setDuration} inputMode="numeric" />
          <Field label="Plazas" value={capacity} onChangeText={setCapacity} inputMode="numeric" />
        </View>
        <CoachPicker value={coach} onChange={setCoach} />
        <ErrorNotice error={add.error} />
        <Button title="Añadir al horario" busy={add.isPending} disabled={!valid}
          onPress={() => add.mutate(
            days.flatMap((weekday) => [...new Set(hours)].map((start_time) => ({
              gym_id: gym.id, class_type_id: type!, coach_id: coach, weekday, start_time: start_time!, duration_min: minutes!, capacity: places!,
            }))),
            { onSuccess: () => { setDays([]); setTimes(''); } },
          )} />
      </Card>
    </Section>
  );
}
