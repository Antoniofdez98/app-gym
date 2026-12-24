import { useState } from 'react';
import { View } from 'react-native';

import { useAuth, type Profile } from '@/lib/auth';
import { usePushDevice, usePushPermission } from '@/lib/push';
import { api, useAction } from '@/lib/queries';
import { useColors } from '@/theme';

import { X } from './icons';
import { Toggles } from './toggles';
import { Button, Disclosure, ErrorNotice, IconButton, Notice, Section, styles, Txt } from './ui';

const HIDDEN_KEY = 'push-hidden';

/** Ofrece activar los avisos antes de que el móvil pida permiso, que solo se puede pedir una vez. */
export function PushOffer({ children }: { children: string }) {
  const colors = useColors();
  const { permission, request } = usePushPermission();
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1');
  if (hidden || permission !== 'undetermined') return null;
  const hide = () => {
    localStorage.setItem(HIDDEN_KEY, '1');
    setHidden(true);
  };
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, gap: 12 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
        <Txt style={{ flex: 1 }}>{children}</Txt>
        <View style={{ marginTop: -10, marginRight: -10 }}><IconButton icon={X} label="Ocultar" tone="muted" onPress={hide} /></View>
      </View>
      <Button small title="Activar avisos" onPress={request} />
    </View>
  );
}

type Kind = 'waitlist' | 'class_changes' | 'reminder' | 'news' | 'requests' | 'absences';
const KINDS: { value: Kind; label: string }[] = [
  { value: 'waitlist', label: 'Entro desde la lista de espera' },
  { value: 'class_changes', label: 'Anulan mi clase o me quitan' },
  { value: 'reminder', label: 'Recordatorio de clase' },
  { value: 'news', label: 'Novedades del centro' },
];
const ADMIN_KINDS: typeof KINDS = [
  { value: 'requests', label: 'Altas por aceptar' },
  { value: 'absences', label: 'Socios que dejan de venir (los lunes)' },
];

export function PushSettings({ profile }: { profile: Profile }) {
  const { session, isAdmin, profiles } = useAuth();
  const { permission, request, openSettings } = usePushPermission();
  const { failed, retry } = usePushDevice(session?.user.id);
  const save = useAction(api.setNotificationsOff);
  const options = isAdmin ? [...KINDS, ...ADMIN_KINDS] : KINDS;
  // Mientras se guarda se enseña lo elegido, para que responda al momento.
  const off = save.isPending ? save.variables.off : profile.notifications_off;
  const kinds = (
    <>
      <Toggles label={profiles.length > 1 ? `Avísame en ${profile.gyms.name} cuando` : 'Avísame de'} options={options}
        value={options.map((o) => o.value).filter((kind) => !off.includes(kind))}
        onChange={(on) => save.mutate({ id: profile.id, off: options.map((o) => o.value).filter((kind) => !on.includes(kind)) })} />
      <ErrorNotice error={save.error} />
    </>
  );
  // En la web no llegan: se pueden elegir para el móvil, pero sin ocupar media pantalla.
  if (permission === 'unsupported') {
    return <Disclosure title="Avisos en el móvil" detail="Llegan a la app del móvil, no a la web">{kinds}</Disclosure>;
  }
  return (
    <Section title="Avisos en el móvil">
      {permission === 'undetermined' && <Button title="Activar en este móvil" kind="secondary" onPress={request} />}
      {permission === 'denied' && (
        <>
          <Notice tone="warning">Los avisos están apagados en los ajustes de este móvil.</Notice>
          <Button title="Abrir los ajustes" kind="secondary" onPress={openSettings} />
        </>
      )}
      {permission === 'granted' && failed && (
        <>
          <Notice tone="danger">No se ha podido activar los avisos en este móvil. Comprueba la conexión.</Notice>
          <Button title="Reintentar" kind="secondary" onPress={retry} />
        </>
      )}
      {kinds}
    </Section>
  );
}
