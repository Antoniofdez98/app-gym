import { useState } from 'react';
import { View } from 'react-native';

import { useGym } from '@/lib/auth';
import { parseInteger, today } from '@/lib/format';
import { api, useAction, useMembers, useRoster, type GymSession } from '@/lib/queries';
import { useColors } from '@/theme';

import { Check, Trash, X } from './icons';
import { CoachPicker } from './pickers';
import {
  Button, confirm, Disclosure, Empty, ErrorNotice, Field, IconButton, List, Option, QueryState, Row, Section, styles, Tag, toast, Txt,
} from './ui';

/** Pasar lista: lo que hace el personal a pie de clase, con una mano. */
export function Roster({ session }: { session: GymSession }) {
  const now = today(useGym().timezone);
  const roster = useRoster(session.id, true);
  const attendance = useAction(api.setAttendance);
  const all = useAction((ids: string[]) => Promise.all(ids.map((booking) => api.setAttendance({ booking, status: 'attended' }))));
  const cancel = useAction(api.cancelBooking);
  const open = !session.started && !session.cancelled;
  // Se puede ir marcando a quien llega antes de empezar; que alguien falta solo se sabe después.
  const canMark = !session.cancelled && (session.started || session.day === now);
  const inClass = roster.data?.filter((b) => ['booked', 'attended', 'no_show'].includes(b.status)) ?? [];
  const unmarked = inClass.filter((b) => b.status === 'booked');
  const waiting = roster.data?.filter((b) => b.status === 'waitlisted') ?? [];
  const late = roster.data?.filter((b) => b.status === 'late_cancelled') ?? [];
  const came = inClass.filter((b) => b.status === 'attended').length;

  const remove = (id: string, name: string) =>
    confirm(`¿Quitar a ${name}?`, 'Se le devolverá la clase.', 'Quitar', () => cancel.mutate(id));

  return (
    <>
      <Section title={canMark ? 'Pasar lista' : 'Apuntados'}
        action={canMark && inClass.length > 0 && <Txt variant="small" tone="muted" aria-live="polite">{`${came} de ${inClass.length} han venido`}</Txt>}>
        <QueryState query={roster} />
        <ErrorNotice error={attendance.error ?? all.error ?? cancel.error} />
        {roster.data && inClass.length === 0 && <Empty>Nadie ha reservado todavía.</Empty>}
        {inClass.length > 0 && (
          <List>
            {inClass.map((b) => {
              const name = b.profiles.full_name;
              const toggle = (status: 'attended' | 'no_show') =>
                attendance.mutate({ booking: b.id, status: b.status === status ? 'booked' : status });
              return (
                <Row key={b.id} title={name} strong={false} right={(
                  <View style={[styles.row, { gap: 6 }]}>
                    {canMark && <Mark name={name} came checked={b.status === 'attended'} onPress={() => toggle('attended')} />}
                    {canMark && session.started && <Mark name={name} checked={b.status === 'no_show'} onPress={() => toggle('no_show')} />}
                    {open && <IconButton icon={Trash} tone="muted" label={`Quitar a ${name}`} onPress={() => remove(b.id, name)} />}
                  </View>
                )} />
              );
            })}
          </List>
        )}
        {canMark && unmarked.length > 1 && (
          <Button kind="secondary" icon={Check} busy={all.isPending} onPress={() => all.mutate(unmarked.map((b) => b.id))}
            title={unmarked.length === inClass.length ? 'Han venido todos' : `Han venido los ${unmarked.length} que quedan`} />
        )}
      </Section>

      {waiting.length > 0 && (
        <Section title="Lista de espera">
          <List>
            {waiting.map((b, index) => (
              <Row key={b.id} title={b.profiles.full_name} strong={false}
                left={<Txt variant="heading" accessibilityRole="text" tone="muted" style={{ width: 20 }}>{index + 1}</Txt>}
                right={open && <IconButton icon={Trash} tone="muted" label={`Quitar a ${b.profiles.full_name}`}
                  onPress={() => remove(b.id, b.profiles.full_name)} />} />
            ))}
          </List>
        </Section>
      )}

      {late.length > 0 && (
        <Section title="Cancelaron tarde">
          <List>
            {late.map((b) => (
              <Row key={b.id} title={b.profiles.full_name} strong={false} right={open ? (
                <Button small title="Perdonar" kind="secondary" label={`Perdonar a ${b.profiles.full_name}`}
                  onPress={() => cancel.mutate(b.id)} />
              ) : <Tag tone="warning">Clase usada</Tag>} />
            ))}
          </List>
        </Section>
      )}
    </>
  );
}

function Mark({ name, came, checked, onPress }: { name: string; came?: boolean; checked: boolean; onPress: () => void }) {
  const colors = useColors();
  const [background, color] = !checked ? [colors.background, colors.text]
    : came ? [colors.success, colors.background] : [colors.danger, colors.background];
  return (
    <Option role="checkbox" checked={checked} label={`${name}: ${came ? 'vino' : 'faltó'}`} onPress={onPress}
      style={[styles.chip, { minHeight: 44, flexDirection: 'row', gap: 5, paddingHorizontal: 12, backgroundColor: background, borderColor: checked ? background : colors.outline }]}>
      {checked && (came ? <Check color={color} size={16} /> : <X color={color} size={16} />)}
      <Txt variant="small" style={{ color }}>{came ? 'Vino' : 'Faltó'}</Txt>
    </Option>
  );
}

export function AddMember({ session }: { session: GymSession }) {
  const roster = useRoster(session.id, true);
  const taken = new Set(roster.data?.filter((b) => b.status !== 'late_cancelled').map((b) => b.profile_id));
  const [search, setSearch] = useState('');
  const members = useMembers();
  const book = useAction(api.book);
  const text = search.trim().toLowerCase();
  const found = !text ? [] : (members.data ?? [])
    .filter((m) => m.status === 'active' && !taken.has(m.id) && m.full_name.toLowerCase().includes(text)).slice(0, 6);
  return (
    <Disclosure title="Apuntar a un socio" detail="Buscándolo por su nombre">
      <Field label="Buscar por nombre" value={search} onChangeText={(v) => { setSearch(v); book.reset(); }} />
      <ErrorNotice error={book.error} />
      {!!text && members.isSuccess && found.length === 0 && <Txt tone="muted">Nadie disponible con ese nombre.</Txt>}
      {found.map((m) => (
        <View key={m.id} style={styles.between}>
          <Txt style={{ flex: 1 }}>{m.full_name}</Txt>
          <Button small kind="secondary" title="Apuntar" label={`Apuntar a ${m.full_name}`} disabled={book.isPending}
            onPress={() => book.mutate({ session: session.id, profile: m.id }, { onSuccess: (status) => { setSearch(''); toast(status === 'waitlisted' ? `${m.full_name}: en lista de espera` : `${m.full_name}: con plaza`); } })} />
        </View>
      ))}
    </Disclosure>
  );
}

export function EditSession({ session }: { session: GymSession }) {
  const [capacity, setCapacity] = useState(String(session.capacity));
  const [coach, setCoach] = useState(session.coach_id);
  const save = useAction(api.updateSession);
  const cancel = useAction(api.cancelSession);
  const value = parseInteger(capacity);
  return (
    <Disclosure title="Cambiar esta clase" detail="Plazas, entrenador o anularla">
        <Field label="Plazas" value={capacity} onChangeText={setCapacity} inputMode="numeric" />
        <CoachPicker value={coach} onChange={setCoach} />
        <ErrorNotice error={save.error ?? cancel.error} />
        <Button title="Guardar cambios" busy={save.isPending}
          disabled={!value || (value === session.capacity && coach === session.coach_id)}
          onPress={() => save.mutate({ id: session.id, capacity: value!, coach_id: coach }, { onSuccess: () => toast('Clase actualizada') })} />
        <Button title="Anular la clase" kind="danger" busy={cancel.isPending}
          onPress={() => confirm('¿Anular la clase?',
            'Se cancelarán todas las reservas y se devolverá la clase a cada socio. No se puede deshacer.',
            'Anular clase', () => cancel.mutate(session.id))} />
    </Disclosure>
  );
}
