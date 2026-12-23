import { useState } from 'react';
import { View } from 'react-native';

import { BrandEditor } from '@/components/brand-editor';
import { ShareCode } from '@/components/share-code';
import { Button, Card, Choice, Columns, Disclosure, ErrorNotice, Field, List, QueryState, Row, Screen, Section, styles, toast, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { deadlineLabel, longDay, parseInteger, today } from '@/lib/format';
import { api, useAction, useAdminLog } from '@/lib/queries';

export default function Settings() {
  const gym = useGym();
  const [name, setName] = useState(gym.name);
  const [timezone, setTimezone] = useState(gym.timezone);
  const [openDays, setOpenDays] = useState(String(gym.booking_open_days));
  const [deadline, setDeadline] = useState(gym.cancel_deadline_minutes);
  const save = useAction(api.updateGym);
  const days = parseInteger(openDays);
  return (
    <Screen sub title="Ajustes" columns>
      <Columns
        aside={(
          <>
            <Section title="Para que se unan tus socios">
              <Card><ShareCode gym={gym} /></Card>
            </Section>
            <AdminLog />
          </>
        )}
        main={(
          <>
      <Section title="Datos y reservas">
        <View style={styles.form}>
        <Field label="Nombre del gimnasio" value={name} onChangeText={setName} maxLength={60} />
        <Field label="Días de antelación para reservar" value={openDays} onChangeText={setOpenDays} inputMode="numeric"
          hint="Con 7, el lunes se abre la reserva del lunes siguiente." />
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
          needs={{ 'el nombre': !!name.trim(), 'los días de antelación': !!days }}
          onPress={() => save.mutate({
            id: gym.id, name: name.trim(), timezone: timezone.trim(), booking_open_days: days!, cancel_deadline_minutes: deadline,
          }, { onSuccess: () => toast('Ajustes guardados') })} />
        </View>
      </Section>
            <BrandEditor />
          </>
        )} />
    </Screen>
  );
}

const actions: Record<string, string> = {
  invited: 'Invitación para administrar',
  invite_revoked: 'Invitación retirada',
  admin_added: 'Administra el box',
  admin_removed: 'Ya no administra el box',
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
