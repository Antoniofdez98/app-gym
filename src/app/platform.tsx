import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Button, Card, Columns, confirm, Disclosure, ErrorNotice, Field, QueryState, Screen, Section, styles, Tag, Txt } from '@/components/ui';
import { InviteLink } from '@/components/share-code';
import { useAuth } from '@/lib/auth';
import { plural } from '@/lib/format';
import { api, useAction, useGyms, type GymRow } from '@/lib/queries';
import { BrandContext } from '@/theme';

/** Para quien lleva la plataforma: dar de alta boxes y a sus administradores. */
export default function PlatformScreen() {
  // Aquí no manda el color de ningún gimnasio.
  return <BrandContext value={null}><Platform /></BrandContext>;
}

function Platform() {
  const { home } = useAuth();
  const gyms = useGyms();
  return (
    <Screen title="Boxes" columns onRefresh={gyms.refetch}
      action={<Button small kind="secondary" title="Volver" onPress={() => (router.canGoBack() ? router.back() : router.replace(home))} />}>
      <Columns asideFirst
        main={(
          <Section title="Dados de alta">
            <QueryState query={gyms} empty="Todavía no hay ninguno. Crea el primero." />
            {gyms.data?.map((g) => <GymCard key={g.id} gym={g} />)}
          </Section>
        )}
        aside={gyms.data && <NewGym startOpen={gyms.data.length === 0} />} />
    </Screen>
  );
}

/** «Box Ñandú 2» -> `box-nandu-2` */
const toCode = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30).replace(/^-+|-+$/g, '');

const isEmail = (text: string) => /^\S+@\S+\.\S+$/.test(text.trim());

function NewGym({ startOpen }: { startOpen: boolean }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState<string | null>(null); // null: se deduce del nombre
  const [email, setEmail] = useState('');
  const create = useAction(api.createGym);
  const value = code ?? toCode(name);
  return (
    <Disclosure title="Nuevo box" detail="Nombre, código y quién lo administrará" startOpen={startOpen}>
        <Field label="Nombre" value={name} onChangeText={setName} maxLength={60} />
        <Field label="Código" value={value} onChangeText={(text) => setCode(text.toLowerCase())} autoCapitalize="none"
          autoCorrect={false} maxLength={30} hint="Lo usarán los socios para unirse. Letras sin tilde, números y guiones, 3 como mínimo." />
        <Field label="Correo de quien lo administrará" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" />
        <ErrorNotice error={create.error} />
        {create.isSuccess && <InviteLink email={create.variables.p_admin_email.trim()} token={create.data} />}
        <Button title="Crear box" busy={create.isPending}
          needs={{
            'el nombre': !!name.trim(), 'un código válido': /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) && value.length >= 3,
            'el correo': isEmail(email),
          }}
          onPress={() => create.mutate({ p_name: name, p_code: value, p_admin_email: email }, {
            onSuccess: () => { setName(''); setCode(null); setEmail(''); },
          })} />
    </Disclosure>
  );
}

function GymCard({ gym }: { gym: GymRow }) {
  const [adding, setAdding] = useState(false);
  const [email, setEmail] = useState('');
  const invite = useAction(api.addGymAdmin);
  const revoke = useAction(api.revokeInvite);
  const toggle = useAction(api.setGymActive);
  const setActive = (p_active: boolean) => toggle.mutate({ p_gym: gym.id, p_active });
  return (
    <Card>
      <View style={styles.between}>
        <Txt variant="heading" style={{ flexShrink: 1 }}>{gym.name}</Txt>
        {!gym.active && <Tag tone="danger">Cerrado</Tag>}
      </View>
      <View>
        <Txt variant="small" tone="muted">{`Código ${gym.code}, ${plural(gym.members, 'persona activa', 'personas activas')}`}</Txt>
        {gym.admins.length > 0 && <Txt variant="small">{`Administra: ${gym.admins.join(', ')}`}</Txt>}
      </View>
      {gym.invited.map((address) => (
        <View key={address} style={{ gap: 6 }}>
          <Txt variant="small" tone="warning">
            {`${address}: ${gym.expired.includes(address) ? 'la invitación ha caducado' : 'aún no ha aceptado la invitación'}`}
          </Txt>
          <View style={styles.wrap}>
            <Button small kind="secondary" title="Nuevo enlace" label={`Nuevo enlace para ${address}`} busy={invite.isPending}
              onPress={() => invite.mutate({ p_gym: gym.id, p_email: address })} />
            <Button small kind="plain" title="Retirar invitación" label={`Retirar la invitación a ${address}`} busy={revoke.isPending}
              onPress={() => confirm(`¿Retirar la invitación a ${address}?`, 'El enlace dejará de funcionar.', 'Retirar', () => {
                invite.reset();
                revoke.mutate({ p_gym: gym.id, p_email: address });
              })} />
          </View>
        </View>
      ))}
      {invite.isSuccess && gym.invited.includes(invite.variables.p_email.trim().toLowerCase()) && (
        <InviteLink email={invite.variables.p_email.trim()} token={invite.data} />
      )}
      <ErrorNotice error={invite.error ?? revoke.error ?? toggle.error} />
      {adding && (
        <>
          <Field label="Correo" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" />
          <Button small title="Añadir" busy={invite.isPending} disabled={!isEmail(email)}
            onPress={() => invite.mutate({ p_gym: gym.id, p_email: email }, { onSuccess: () => { setAdding(false); setEmail(''); } })} />
        </>
      )}
      <View style={styles.wrap}>
        {!adding && <Button small kind="secondary" title="Añadir administrador/a" label={`Añadir administrador/a a ${gym.name}`} onPress={() => setAdding(true)} />}
        {gym.active ? (
          <Button small kind="plain" title="Cerrar box" label={`Cerrar box ${gym.name}`} busy={toggle.isPending}
            onPress={() => confirm(`¿Cerrar «${gym.name}»?`,
              'Nadie de ese box podrá usar la app. Sus datos se conservan y puedes volver a abrirlo.', 'Cerrar box', () => setActive(false))} />
        ) : (
          <Button small kind="plain" title="Volver a abrir" label={`Volver a abrir ${gym.name}`} busy={toggle.isPending} onPress={() => setActive(true)} />
        )}
      </View>
    </Card>
  );
}
