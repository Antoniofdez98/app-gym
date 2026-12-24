import { useState } from 'react';
import { View } from 'react-native';

import { Trash } from '@/components/icons';
import { CoachPicker, nextColor, useActivity } from '@/components/pickers';
import { Toggles } from '@/components/toggles';
import {
  Button, Columns, confirm, Disclosure, Empty, ErrorNotice, Field, IconButton, List, Notice, Option, QueryState, Row, Screen, Section, Segments, styles, toast, Txt,
} from '@/components/ui';
import { useGym } from '@/lib/auth';
import { isoWeekday, parseInteger, parseTime, plural, startTimes, today, weekdayName } from '@/lib/format';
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
            {/* Al empezar, primero las actividades: se eligen varias de una vez. */}
            {templates.data.length === 0 && <Activities key="activities" startOpen={types.data.length === 0} />}
            <AddTemplates key={`add-${weekday}-${types.data.length > 0}`} weekday={weekday}
              startOpen={types.data.length > 0 && templates.data.length === 0} />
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
  const colorAt = (index: number) => nextColor(used, index);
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

function AddTemplates({ weekday, startOpen }: { weekday: number; startOpen: boolean }) {
  const { activity, picker, saved } = useActivity();
  const [coach, setCoach] = useState<string | null>(null);
  const [days, setDays] = useState<number[]>([weekday]);
  const [first, setFirst] = useState('6:00');
  const [last, setLast] = useState('22:00');
  const [all, setAll] = useState(false); // con todas marcadas, si cambia el tramo o la duración siguen todas
  const [picked, setPicked] = useState<string[]>([]);
  const [extra, setExtra] = useState<string[]>([]);
  const [typed, setTyped] = useState('');
  const [duration, setDuration] = useState('60');
  const [capacity, setCapacity] = useState('12');
  const gym = useGym();
  const add = useAction(api.addTemplates);

  const written = typed.split(/[,\s]+/).filter(Boolean).map(parseTime);
  const valid = written.filter((time) => time !== null);
  const wrong = valid.length < written.length;
  // Lo escrito cuenta aunque no se haya pulsado «Añadir hora».
  const minutes = parseInteger(duration);
  const from = parseTime(first);
  const to = parseTime(last);
  // Una clase detrás de otra. Mientras se escribe la duración («3» de «30»), de hora en hora.
  const slots = from && to ? startTimes(from, to, minutes && minutes >= 10 ? minutes : 60) : [];
  const marked = [...(all ? slots : slots.filter((time) => picked.includes(time))), ...extra];
  const hours = [...new Set([...marked, ...valid])].sort();
  const total = days.length * hours.length;
  const places = parseInteger(capacity);

  const addTyped = () => {
    if (!valid.length || wrong) return;
    setExtra([...new Set([...extra, ...valid])]);
    setTyped('');
  };
  const mark = (times: string[]) => {
    setAll(slots.length > 0 && slots.every((time) => times.includes(time)));
    setPicked(times);
    setExtra(extra.filter((time) => times.includes(time)));
  };

  return (
    <Disclosure title="Añadir clases" detail="Varios días y horas a la vez" startOpen={startOpen}>
        {picker}
        <Toggles label="Días" value={days} onChange={setDays}
          options={WEEK.map((value) => ({ value, label: weekdayName(value).slice(0, 3), spoken: weekdayName(value) }))} />
        <View style={styles.fields}>
          <Field label="Duración (min)" value={duration} onChangeText={setDuration} inputMode="numeric" />
          <Field label="Plazas" value={capacity} onChangeText={setCapacity} inputMode="numeric" />
        </View>
        <View style={styles.fields}>
          <Field label="Primera clase" value={first} onChangeText={setFirst} placeholder="7:00"
            error={!!first.trim() && !from && 'Escríbela así: 7:00'} />
          <Field label="Última clase" value={last} onChangeText={setLast} placeholder="21:00"
            error={!!last.trim() && (!to ? 'Escríbela así: 21:00' : !!from && to < from && 'Va antes que la primera')} />
        </View>
        <Toggles label="Horas de inicio" hint="Salen según la primera clase, la última y lo que duran. Marca las que quieras."
          value={marked} onChange={mark}
          options={[...new Set([...slots, ...extra])].sort().map((value) => ({ value, label: value }))} />
        {slots.length > 1 && (
          <Button small kind="secondary" title={all ? 'Desmarcar todas' : `Marcar las ${slots.length} horas`}
            onPress={() => { setAll(!all); setPicked([]); }} />
        )}
        <Field label="Otra hora" value={typed} onChangeText={setTyped} placeholder="9:30"
          error={wrong && 'Escríbela así: 9:30'} hint="Para una suelta que no salga arriba." submitBehavior="submit" onSubmitEditing={addTyped} />
        <Button small kind="secondary" title="Añadir hora" disabled={!valid.length || wrong} onPress={addTyped} />
        <CoachPicker value={coach} onChange={setCoach} />
        <ErrorNotice error={add.error} />
        <Button title={total > 1 ? `Añadir ${total} clases al horario` : 'Añadir al horario'} busy={add.isPending}
          needs={{
            'la actividad': !!activity, 'algún día': days.length > 0, 'las horas': hours.length > 0 && !wrong,
            'la duración': !!minutes, 'las plazas': !!places,
          }}
          onPress={() => add.mutate(
            {
              activity: activity!,
              rows: days.flatMap((weekday) => hours.map((start_time) => ({
                gym_id: gym.id, coach_id: coach, weekday, start_time, duration_min: minutes!, capacity: places!,
              }))),
            },
            { onSuccess: () => { saved(); setAll(false); setPicked([]); setExtra([]); setTyped(''); toast('Clases añadidas al horario'); } },
          )} />
    </Disclosure>
  );
}
