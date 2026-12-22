import { useState } from 'react';
import { View } from 'react-native';

import { parseInteger } from '@/lib/format';
import { api, useAction, useMembers, useRoster, type GymSession } from '@/lib/queries';

import { CoachPicker } from './pickers';
import { Button, Card, confirm, ErrorNotice, Field, QueryState, Section, styles, Tag, Txt } from './ui';

/** Lo que ve el personal en una clase: pasar lista, apuntar gente y cambiarla. */
export function SessionAdmin({ session }: { session: GymSession }) {
  const roster = useRoster(session.id, true);
  const attendance = useAction(api.setAttendance);
  const cancel = useAction(api.cancelBooking);
  const open = !session.started && !session.cancelled;
  const inClass = roster.data?.filter((b) => ['booked', 'attended', 'no_show'].includes(b.status)) ?? [];
  const waiting = roster.data?.filter((b) => b.status === 'waitlisted') ?? [];
  const late = roster.data?.filter((b) => b.status === 'late_cancelled') ?? [];

  const remove = (id: string, name: string) =>
    confirm(`¿Quitar a ${name}?`, 'Se le devolverá la clase.', 'Quitar', () => cancel.mutate(id));

  return (
    <>
      <Section title={`Pasar lista (${session.occupied}/${session.capacity})`}>
        <QueryState query={roster} />
        <ErrorNotice error={attendance.error ?? cancel.error} />
        {roster.data && inClass.length === 0 && <Txt tone="muted">Nadie ha reservado todavía.</Txt>}
        {inClass.length > 0 && (
          <Card>
            {inClass.map((b) => {
              const name = b.profiles.full_name;
              const toggle = (status: 'attended' | 'no_show') =>
                attendance.mutate({ booking: b.id, status: b.status === status ? 'booked' : status });
              return (
                <View key={b.id} style={[styles.between, { flexWrap: 'wrap' }]}>
                  <Txt style={{ flexGrow: 1, flexShrink: 1, flexBasis: 130 }}>{name}</Txt>
                  <View style={[styles.row, { gap: 6 }]}>
                    <Button small title="Vino" kind={b.status === 'attended' ? 'primary' : 'secondary'}
                      label={`${name}: vino`} onPress={() => toggle('attended')} />
                    <Button small title="Faltó" kind={b.status === 'no_show' ? 'danger' : 'plain'}
                      label={`${name}: faltó`} onPress={() => toggle('no_show')} />
                    {open && <Button small title="Quitar" kind="plain" label={`Quitar a ${name}`} onPress={() => remove(b.id, name)} />}
                  </View>
                </View>
              );
            })}
          </Card>
        )}
      </Section>

      {waiting.length > 0 && (
        <Section title="Lista de espera">
          <Card>
            {waiting.map((b, index) => (
              <View key={b.id} style={styles.between}>
                <Txt style={{ flex: 1 }}>{`${index + 1}. ${b.profiles.full_name}`}</Txt>
                {open && <Button small title="Quitar" kind="plain" label={`Quitar a ${b.profiles.full_name}`}
                  onPress={() => remove(b.id, b.profiles.full_name)} />}
              </View>
            ))}
          </Card>
        </Section>
      )}

      {late.length > 0 && (
        <Section title="Cancelaron tarde">
          <Card>
            {late.map((b) => (
              <View key={b.id} style={styles.between}>
                <Txt style={{ flex: 1 }}>{b.profiles.full_name}</Txt>
                {open ? (
                  <Button small title="Perdonar" kind="secondary" label={`Perdonar a ${b.profiles.full_name}`}
                    onPress={() => cancel.mutate(b.id)} />
                ) : <Tag tone="warning">Clase usada</Tag>}
              </View>
            ))}
          </Card>
        </Section>
      )}

      {open && <AddMember session={session} taken={new Set(roster.data
        ?.filter((b) => b.status !== 'late_cancelled').map((b) => b.profile_id))} />}
      {open && <EditSession key={`${session.capacity}-${session.coach_id}`} session={session} />}
    </>
  );
}

function AddMember({ session, taken }: { session: GymSession; taken: Set<string> }) {
  const [search, setSearch] = useState('');
  const members = useMembers();
  const book = useAction(api.book);
  const text = search.trim().toLowerCase();
  const found = !text ? [] : (members.data ?? [])
    .filter((m) => m.status === 'active' && !taken.has(m.id) && m.full_name.toLowerCase().includes(text)).slice(0, 6);
  return (
    <Section title="Apuntar a un socio">
      <Field label="Buscar por nombre" value={search} onChangeText={(v) => { setSearch(v); book.reset(); }} />
      <ErrorNotice error={book.error} />
      {!!text && members.isSuccess && found.length === 0 && <Txt tone="muted">Nadie disponible con ese nombre.</Txt>}
      {found.map((m) => (
        <View key={m.id} style={styles.between}>
          <Txt style={{ flex: 1 }}>{m.full_name}</Txt>
          <Button small kind="secondary" title="Apuntar" label={`Apuntar a ${m.full_name}`} disabled={book.isPending}
            onPress={() => book.mutate({ session: session.id, profile: m.id }, { onSuccess: () => setSearch('') })} />
        </View>
      ))}
    </Section>
  );
}

function EditSession({ session }: { session: GymSession }) {
  const [capacity, setCapacity] = useState(String(session.capacity));
  const [coach, setCoach] = useState(session.coach_id);
  const save = useAction(api.updateSession);
  const cancel = useAction(api.cancelSession);
  const value = parseInteger(capacity);
  return (
    <Section title="Cambiar esta clase">
      <Card>
        <Field label="Plazas" value={capacity} onChangeText={setCapacity} inputMode="numeric" />
        <CoachPicker value={coach} onChange={setCoach} />
        <ErrorNotice error={save.error ?? cancel.error} />
        <Button title="Guardar cambios" busy={save.isPending}
          disabled={!value || (value === session.capacity && coach === session.coach_id)}
          onPress={() => save.mutate({ id: session.id, capacity: value!, coach_id: coach })} />
        <Button title="Anular la clase" kind="danger" busy={cancel.isPending}
          onPress={() => confirm('¿Anular la clase?',
            'Se cancelarán todas las reservas y se devolverá la clase a cada socio. No se puede deshacer.',
            'Anular clase', () => cancel.mutate(session.id))} />
      </Card>
    </Section>
  );
}
