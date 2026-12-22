import { useState } from 'react';

import { DeleteAccount } from '@/components/delete-account';
import { MembershipCard } from '@/components/membership-card';
import { Button, Card, ErrorNotice, Field, QueryState, Screen, Section, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { today } from '@/lib/format';
import { api, useAction, useMemberships, useSettings } from '@/lib/queries';

export default function Profile() {
  const { profile, signOut } = useAuth();
  const settings = useSettings();
  const memberships = useMemberships();
  const save = useAction(api.updateProfile);
  const [name, setName] = useState(profile?.full_name ?? '');
  const [phone, setPhone] = useState(profile?.phone ?? '');
  if (!profile) return null;

  const valid = memberships.data?.filter((m) => m.ends_on >= today(settings.timezone));
  const changed = name.trim() !== profile.full_name || phone.trim() !== (profile.phone ?? '');

  return (
    <Screen onRefresh={memberships.refetch}>
      <Section title="Tu tarifa">
        <QueryState query={memberships} />
        {valid?.length === 0 && <Txt tone="muted">No tienes ninguna tarifa activa. Habla con el gimnasio para contratar una.</Txt>}
        {valid?.map((m) => <MembershipCard key={m.id} membership={m} />)}
      </Section>
      <Section title="Tus datos">
        <Card>
          <Txt tone="muted">{profile.email}</Txt>
          <Field label="Nombre y apellidos" value={name} onChangeText={setName} maxLength={80} autoComplete="name" />
          <Field label="Teléfono" value={phone} onChangeText={setPhone} maxLength={30} inputMode="tel" autoComplete="tel" />
          <ErrorNotice error={save.error} />
          <Button title="Guardar cambios" busy={save.isPending} disabled={!changed || !name.trim()}
            onPress={() => save.mutate({ id: profile.id, full_name: name.trim(), phone: phone.trim() || null })} />
        </Card>
      </Section>
      <Section title="Cuenta">
        <Button title="Cerrar sesión" kind="secondary" onPress={signOut} />
        <DeleteAccount />
      </Section>
    </Screen>
  );
}
