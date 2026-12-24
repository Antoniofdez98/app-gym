import { useState } from 'react';
import { View } from 'react-native';

import { Trash } from '@/components/icons';
import { ClassTypePicker, CoachPicker } from '@/components/pickers';
import { Toggles } from '@/components/toggles';
import {
  Button, Columns, confirm, Disclosure, Empty, ErrorNotice, Field, IconButton, List, Notice, Option, QueryState, Row, Screen, Section, Segments, styles, toast, Txt,
} from '@/components/ui';
import { useGym } from '@/lib/auth';
import { isoWeekday, parseInteger, parseTime, plural, today, weekdayName } from '@/lib/format';
import { api, useAction, useClassTypes, useTemplates } from '@/lib/queries';
import { useWords } from '@/lib/words';
import { plateColors, plateNames, useColors } from '@/theme';

const WEEK = [1, 2, 3, 4, 5, 6, 7];
const OTHER = 'otra';

export default function Schedule() {
  const gym = useGym();
  const templates = useTemplates();
  const types = useClassTypes();
  const remove = useAction(api.removeTemplate);
  const [weekday, setWeekday] = useState(() => isoWeekday(today(gym.timezone)));
  const rows = templates.data?.filter((t) => t.weekday === weekday) ?? [];
  return (
    <Screen sub title="Horario semanal" columns onRefresh={templates.refetch}>
      <Columns
        main={(
          <>
            <Segments label="Día" value={weekday} onChange={setWeekday}
              options={WEEK.map((value) => ({ value, label: weekdayName(value).slice(0, 3), spoken: weekdayName(value) }))} />
            <ErrorNotice error={remove.error} />
            {!!remove.data && (
              <Notice tone="warning">
                {`${plural(remove.data, 'clase futura ya tenía', 'clases futuras ya tenían')} actividad y se mantiene en el calendario. Anúlala desde «Clases» si no se va a dar.`}
              </Notice>
            )}
            <Section title={weekdayName(weekday)}>
              <QueryState query={templates} />
              {templates.data && rows.length === 0 && <Empty>No hay clases este día.</Empty>}
              {rows.length > 0 && (
                <List>
                  {rows.map((t) => {
                    const title = `${t.start_time.slice(0, 5)} ${t.class_types.name}`;
                    return (
                      <Row key={t.id} title={t.class_types.name}
                        left={(
                          <>
                            <Txt variant="heading" accessibilityRole="text" numberOfLines={1} style={{ width: 60 }}>{t.start_time.slice(0, 5)}</Txt>
                            <Dot color={t.class_types.color} />
                          </>
                        )}
                        detail={[`${t.duration_min} min`, `${t.capacity} plazas`, t.profiles?.full_name].filter(Boolean).join(', ')}
                        right={(
                          <IconButton icon={Trash} tone="muted" label={`Quitar ${weekdayName(weekday)} ${title}`}
                            onPress={() => confirm('¿Quitar esta clase del horario?',
                              'Dejará de repetirse. Las próximas que ya tengan reservas se mantienen.', 'Quitar', () => remove.mutate(t.id))} />
                        )} />
                    );
                  })}
                </List>
              )}
            </Section>
          </>
        )}
        aside={types.data && templates.data && (
          <View style={{ gap: 12 }}>
            {/* Al empezar, primero las actividades: sin ellas no hay nada que poner en el horario. */}
            {templates.data.length === 0 && <Activities key="activities" startOpen={types.data.length === 0} />}
            {types.data.length > 0 && (
              <AddTemplates key={`add-${weekday}`} weekday={weekday} only={types.data.length === 1 ? types.data[0].id : null} startOpen={templates.data.length === 0} />
            )}
            {templates.data.length > 0 && <Activities key="activities" startOpen={false} />}
          </View>
        )} />
    </Screen>
  );
}

const Dot = ({ color }: { color: string }) => (
  <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: color }} />
);

/** Unas pocas ya hechas, según el tipo de centro, y «Otra» para lo que no esté. */
function Activities({ startOpen }: { startOpen: boolean }) {
  const colors = useColors();
  const types = useClassTypes();
  const gym = useGym();
  const { activities } = useWords();
  const add = useAction(api.addClassTypes);
  const archive = useAction(api.archiveClassType);
  const [picked, setPicked] = useState<string[]>([]);
  const [name, setName] = useState('');
  const [color, setColor] = useState<string | null>(null); // null: el siguiente que no se use
  const used = types.data ?? [];
  const missing = activities.filter((a) => !used.some((t) => t.name.toLowerCase() === a.toLowerCase()));
  const other = !missing.length || picked.includes(OTHER);
  const own = other ? name.trim() : '';
  const names = [...missing.filter((a) => picked.includes(a)), ...(own ? [own] : [])];
  const free = plateColors.filter((c) => !used.some((t) => t.color === c));
  const colorAt = (index: number) => free[index] ?? plateColors[(used.length + index) % plateColors.length];
  return (
    <Disclosure title="Actividades" detail={types.data?.map((t) => t.name).join(', ')} startOpen={startOpen}>
        <QueryState query={types} />
        {types.data?.map((t) => (
          <View key={t.id} style={styles.between}>
            <Dot color={t.color} />
            <Txt variant="strong" style={{ flex: 1 }}>{t.name}</Txt>
            <IconButton icon={Trash} tone="muted" label={`Retirar ${t.name}`} onPress={() => confirm(`¿Retirar «${t.name}»?`,
              'No se podrá usar en clases nuevas. Las que ya están en el horario siguen.', 'Retirar', () => archive.mutate(t.id))} />
          </View>
        ))}
        {missing.length > 0 && (
          <Toggles label="Elige las que das" value={picked} onChange={setPicked}
            options={[...missing.map((value) => ({ value, label: value })), { value: OTHER, label: 'Otra' }]} />
        )}
        {other && (
          <>
            <Field label="Nombre de la actividad" value={name} onChangeText={setName} maxLength={40} hint="La que quieras: así la verán tus socios." />
            <Txt variant="small">Color, para distinguirla en el horario</Txt>
            <View style={[styles.wrap, { gap: 12 }]} accessibilityRole="radiogroup" accessibilityLabel="Color">
              {plateColors.map((c, index) => {
                const checked = c === (color ?? colorAt(own ? names.length - 1 : names.length));
                return (
                  <Option key={c} role="radio" label={plateNames[index]} checked={checked} onPress={() => setColor(c)}
                    style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c, borderWidth: 4, borderColor: checked ? colors.text : c }} />
                );
              })}
            </View>
          </>
        )}
        <ErrorNotice error={add.error ?? archive.error} />
        <Button kind="secondary" title={names.length > 1 ? `Añadir ${names.length} actividades` : 'Añadir actividad'} busy={add.isPending}
          needs={{ 'elegir alguna': names.length > 0 || other, 'el nombre': !other || !!own }}
          onPress={() => add.mutate(
            names.map((each, index) => ({ gym_id: gym.id, name: each, color: (each === own && color) || colorAt(index) })),
            {
              onSuccess: () => {
                setPicked([]);
                setName('');
                setColor(null);
                toast(names.length > 1 ? 'Actividades añadidas' : 'Actividad añadida');
              },
            },
          )} />
    </Disclosure>
  );
}

function AddTemplates({ weekday, only, startOpen }: {
  weekday: number; /** Si solo hay una actividad, ya viene elegida. */ only: string | null; startOpen: boolean;
}) {
  const [picked, setType] = useState<string | null>(null);
  const [coach, setCoach] = useState<string | null>(null);
  const [days, setDays] = useState<number[]>([weekday]);
  const [times, setTimes] = useState('');
  const [duration, setDuration] = useState('60');
  const [capacity, setCapacity] = useState('12');
  const gym = useGym();
  const type = picked ?? only;
  const add = useAction(api.addTemplates);

  const hours = times.split(/[,\s]+/).filter(Boolean).map(parseTime);
  const minutes = parseInteger(duration);
  const places = parseInteger(capacity);

  return (
    <Disclosure title="Añadir clases" detail="Varios días y horas a la vez" startOpen={startOpen}>
        <ClassTypePicker value={type} onChange={setType} />
        <Toggles label="Días" value={days} onChange={setDays}
          options={WEEK.map((value) => ({ value, label: weekdayName(value).slice(0, 3), spoken: weekdayName(value) }))} />
        <Field label="Horas de inicio" value={times} onChangeText={setTimes} placeholder="7:00, 9:30, 18:00"
          error={hours.includes(null) && 'Escríbelas así: 7:00, 18:30'} hint="Puedes poner varias separadas por comas." />
        <View style={styles.fields}>
          <Field label="Duración (min)" value={duration} onChangeText={setDuration} inputMode="numeric" />
          <Field label="Plazas" value={capacity} onChangeText={setCapacity} inputMode="numeric" />
        </View>
        <CoachPicker value={coach} onChange={setCoach} />
        <ErrorNotice error={add.error} />
        <Button title="Añadir al horario" busy={add.isPending}
          needs={{
            'la actividad': !!type, 'algún día': days.length > 0, 'las horas': hours.length > 0 && !hours.includes(null),
            'la duración': !!minutes, 'las plazas': !!places,
          }}
          onPress={() => add.mutate(
            days.flatMap((weekday) => [...new Set(hours)].map((start_time) => ({
              gym_id: gym.id, class_type_id: type!, coach_id: coach, weekday, start_time: start_time!, duration_min: minutes!, capacity: places!,
            }))),
            { onSuccess: () => { setTimes(''); toast('Clases añadidas al horario'); } },
          )} />
    </Disclosure>
  );
}
