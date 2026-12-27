import { useState } from 'react';
import { View } from 'react-native';

import { BrandEditor } from '@/components/brand-editor';
import { NeedsContract } from '@/components/contract';
import { ShareCode } from '@/components/share-code';
import { Button, Card, Choice, Columns, Disclosure, ErrorNotice, Field, List, QueryState, Row, Screen, Section, styles, toast, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { clockText, deadlineLabel, longDay, parseInteger, parseTime, today, weekdayName } from '@/lib/format';
import { api, useAcceptedContracts, useAction, useAdminLog, useContractToAccept } from '@/lib/queries';
import { kindLabel, type GymKind } from '@/lib/words';

export default function Settings() {
  const gym = useGym();
  const [name, setName] = useState(gym.name);
  const [kind, setKind] = useState(gym.kind as GymKind);
  const [timezone, setTimezone] = useState(gym.timezone);
  const [openDays, setOpenDays] = useState(String(gym.booking_open_days));
  const [weekday, setWeekday] = useState(gym.booking_open_weekday);
  const [openTime, setOpenTime] = useState(gym.booking_open_time.slice(0, 5));
  const [deadline, setDeadline] = useState(gym.cancel_deadline_minutes);
  const save = useAction(api.updateGym);
  const days = parseInteger(openDays);
  const time = parseTime(openTime);
  return (
    <Screen sub title="Ajustes" columns>
      <Columns
        aside={(
          <>
            <Section title="Para que se unan tus socios">
              <NeedsContract><Card><ShareCode gym={gym} /></Card></NeedsContract>
            </Section>
            <Contract />
            <AdminLog />
          </>
        )}
        main={(
          <>
      <Section title="Datos y reservas">
        <View style={styles.form}>
        <Field label="Nombre del centro" value={name} onChangeText={setName} maxLength={60} />
        <View style={{ gap: 6 }}>
          <Choice label="Tipo de centro" value={kind} onChange={setKind}
            options={(Object.keys(kindLabel) as GymKind[]).map((value) => ({ value, label: kindLabel[value] }))} />
          <Txt variant="small" tone="muted">Cambia los nombres y lo que se propone al crear clases. En un estudio no hay ranking ni marcas.</Txt>
        </View>
        <Choice label="Cuándo se abren las reservas" value={weekday !== null} onChange={(weekly) => setWeekday(weekly ? 7 : null)}
          options={[{ value: false, label: 'Cada día' }, { value: true, label: 'Una vez a la semana' }]} />
        {weekday === null ? (
          <Field label="Días de antelación para reservar" value={openDays} onChangeText={setOpenDays} inputMode="numeric"
            hint="Con 7, el lunes se abre la reserva del lunes siguiente." />
        ) : (
          <>
            <Choice label="Día en que se abren" value={weekday} onChange={setWeekday}
              options={[1, 2, 3, 4, 5, 6, 7].map((value) => ({ value, label: weekdayName(value).slice(0, 3), spoken: weekdayName(value) }))} />
            <Field label="Hora a la que se abren" value={openTime} onChangeText={setOpenTime} placeholder="20:00" maxLength={5}
              hint={`Cada ${weekdayName(weekday).toLowerCase()}${time ? ` a ${clockText(time)}` : ''} se abre entera la semana siguiente, de lunes a domingo.`} />
          </>
        )}
        <View style={{ gap: 6 }}>
          <Choice label="Hasta cuándo se puede cancelar" value={deadline} onChange={setDeadline}
            options={[...new Set([0, 30, 60, 120, 240, 720, 1440, gym.cancel_deadline_minutes])].sort((a, b) => a - b)
              .map((value) => ({ value, label: deadlineLabel(value) }))} />
          <Txt variant="small" tone="muted">Quien cancele más tarde gasta la clase igualmente.</Txt>
        </View>
        <Disclosure title="Zona horaria" detail={timezone}>
          <Field label="Zona horaria" value={timezone} onChangeText={setTimezone} autoCapitalize="none"
            hint="Península y Baleares: Europe/Madrid. Canarias: Atlantic/Canary." />
        </Disclosure>
        <ErrorNotice error={save.error} />
        <Button title="Guardar ajustes" busy={save.isPending}
          needs={{ 'el nombre': !!name.trim(), ...(weekday === null ? { 'los días de antelación': !!days } : { 'la hora': !!time }) }}
          onPress={() => save.mutate({
            id: gym.id, name: name.trim(), kind, timezone: timezone.trim(), cancel_deadline_minutes: deadline,
            // Lo que no se ve se queda como estaba, aunque se haya dejado a medias.
            booking_open_days: (weekday === null && days) || gym.booking_open_days, booking_open_weekday: weekday, booking_open_time: time ?? gym.booking_open_time,
          }, { onSuccess: () => toast('Ajustes guardados') })} />
        </View>
      </Section>
            <BrandEditor />
          </>
        )} />
    </Screen>
  );
}

/** Solo si hay algo que leer: mientras no se pide, no aparece. */
function Contract() {
  const pending = useContractToAccept().data;
  const accepted = useAcceptedContracts().data;
  if (!pending && !accepted?.length) return null;
  return (
    <Section title="Protección de datos">
      <List><Row href="/manage/contract" title="Contrato de datos" detail={pending ? 'Falta aceptarlo' : 'Aceptado. Léelo o guarda una copia'} /></List>
    </Section>
  );
}

const actions: Record<string, string> = {
  invited: 'Invitación para administrar',
  invite_revoked: 'Invitación retirada',
  admin_added: 'Administra el centro',
  admin_removed: 'Ya no administra el centro',
};

/** Para que el box sepa quién puede ver sus datos, también si lo ha añadido la plataforma. */
function AdminLog() {
  const { timezone } = useGym();
  const now = today(timezone);
  const log = useAdminLog();
  return (
    <Section title="Cambios de administración">
      <QueryState query={log} empty="No ha habido cambios." />
      {!!log.data?.length && (
        <List>
          {log.data.map((entry) => (
            <Row key={entry.id} title={entry.email}
              detail={`${actions[entry.action]}${entry.by_platform ? ', desde la plataforma' : ''}. ${longDay(today(timezone, new Date(entry.created_at)), now)}`} />
          ))}
        </List>
      )}
    </Section>
  );
}
