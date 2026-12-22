import { useState } from 'react';

import { Button, ErrorNotice, Field, Notice, Screen } from '@/components/ui';
import { parseInteger } from '@/lib/format';
import { api, useAction, useSettings } from '@/lib/queries';

export default function Settings() {
  const settings = useSettings();
  // No se edita sobre los valores por defecto mientras cargan los reales.
  return <Screen>{settings.loaded && <Form initial={settings} />}</Screen>;
}

function Form({ initial }: { initial: ReturnType<typeof useSettings> }) {
  const [name, setName] = useState(initial.name);
  const [timezone, setTimezone] = useState(initial.timezone);
  const [openDays, setOpenDays] = useState(String(initial.booking_open_days));
  const [deadline, setDeadline] = useState(String(initial.cancel_deadline_minutes));
  const save = useAction(api.updateSettings);
  const days = parseInteger(openDays);
  const minutes = parseInteger(deadline);
  return (
    <>
      <Field label="Nombre del gimnasio" value={name} onChangeText={setName} maxLength={60} />
      <Field label="Días de antelación para reservar" value={openDays} onChangeText={setOpenDays} inputMode="numeric"
        hint="Con 7, el lunes se abre la reserva del lunes siguiente." />
      <Field label="Plazo para cancelar (minutos antes)" value={deadline} onChangeText={setDeadline} inputMode="numeric"
        hint="Quien cancele más tarde gasta la clase igualmente." />
      <Field label="Zona horaria" value={timezone} onChangeText={setTimezone} autoCapitalize="none" hint="Ejemplo: Europe/Madrid" />
      <ErrorNotice error={save.error} />
      {save.isSuccess && <Notice tone="success">Ajustes guardados.</Notice>}
      <Button title="Guardar ajustes" busy={save.isPending} disabled={!name.trim() || !days || minutes === null}
        onPress={() => save.mutate({ name: name.trim(), timezone: timezone.trim(), booking_open_days: days!, cancel_deadline_minutes: minutes! })} />
    </>
  );
}
