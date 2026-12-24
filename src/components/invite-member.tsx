import { useState } from 'react';
import { View } from 'react-native';

import { useGym } from '@/lib/auth';
import { compactDate, isEmail, plural, today } from '@/lib/format';
import { api, useAction, useMemberInvites } from '@/lib/queries';

import { InviteLink } from './share-code';
import { Button, confirm, Disclosure, ErrorNotice, Field, styles, Txt } from './ui';

/** Invitar a una persona por su correo: entra con un enlace de un solo uso, sin que haya que aceptarla. */
export function InviteMember() {
  const gym = useGym();
  const [email, setEmail] = useState('');
  const invites = useMemberInvites();
  const invite = useAction(api.inviteMember);
  const remove = useAction(api.removeMemberInvite);
  const waiting = invites.data ?? [];
  const now = today(gym.timezone);
  const send = (address: string) => invite.mutate({ p_gym: gym.id, p_email: address }, { onSuccess: () => setEmail('') });

  return (
    <Disclosure title="Invitar a una persona"
      detail={waiting.length ? `${plural(waiting.length, 'invitación', 'invitaciones')} sin usar` : 'Entra directamente, sin que tengas que aceptarla'}>
      <Txt>Escribe su correo y envíale el enlace. Al crear su cuenta quedará dentro, sin que tengas que aceptarla.</Txt>
      <Field label="Correo de la persona" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} />
      <ErrorNotice error={invite.error ?? remove.error ?? invites.error} />
      <Button title="Crear enlace" busy={invite.isPending} needs={{ 'un correo válido': isEmail(email) }} onPress={() => send(email)} />
      {invite.isSuccess && waiting.some((i) => i.email === invite.variables.p_email.trim().toLowerCase()) && (
        <InviteLink email={invite.variables.p_email.trim()} token={invite.data} gym={gym.name} />
      )}
      {waiting.length > 0 && <Txt variant="strong">Aún no han entrado</Txt>}
      {waiting.map((i) => (
        <View key={i.id} style={{ gap: 6 }}>
          <Txt>{i.email}</Txt>
          <Txt variant="small" tone={new Date(i.expires_at) > new Date() ? 'muted' : 'warning'}>
            {new Date(i.expires_at) > new Date()
              ? `El enlace caduca el ${compactDate(today(gym.timezone, new Date(i.expires_at)), now)}` : 'El enlace ha caducado'}
          </Txt>
          <View style={styles.wrap}>
            <Button small kind="secondary" title="Nuevo enlace" label={`Nuevo enlace para ${i.email}`} busy={invite.isPending} onPress={() => send(i.email)} />
            <Button small kind="plain" title="Retirar" label={`Retirar la invitación a ${i.email}`} busy={remove.isPending}
              onPress={() => confirm(`¿Retirar la invitación a ${i.email}?`, 'El enlace dejará de funcionar.', 'Retirar', () => remove.mutate(i.id))} />
          </View>
        </View>
      ))}
    </Disclosure>
  );
}
