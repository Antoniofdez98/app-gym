import { useState } from 'react';
import { View } from 'react-native';

import { useGym } from '@/lib/auth';
import { compactDate, isEmail, money, plural, today } from '@/lib/format';
import { api, useAction, useMemberInvites, usePlans } from '@/lib/queries';

import { InviteLink } from './share-code';
import { Button, Choice, confirm, Disclosure, ErrorNotice, Field, styles, Txt } from './ui';

/** Invitar a una persona por su correo: entra con un enlace de un solo uso, sin que haya que aceptarla. */
export function InviteMember() {
  const gym = useGym();
  const [email, setEmail] = useState('');
  const [plan, setPlan] = useState<string | null>(null);
  const plans = usePlans().data ?? [];
  const invites = useMemberInvites();
  const invite = useAction(api.inviteMember);
  const remove = useAction(api.removeMemberInvite);
  const waiting = invites.data ?? [];
  const now = today(gym.timezone);
  const chosen = plans.find((p) => p.id === plan);
  const send = (address: string, planId: string | null) =>
    invite.mutate({ p_gym: gym.id, p_email: address, p_plan: planId ?? undefined }, { onSuccess: () => { setEmail(''); setPlan(null); } });

  return (
    <Disclosure title="Invitar a una persona"
      detail={waiting.length ? `${plural(waiting.length, 'invitación', 'invitaciones')} sin usar` : 'Entra directamente, sin que tengas que aceptarla'}>
      <Txt>Escribe su correo y le llegará la invitación. Al crear su cuenta quedará dentro, sin que tengas que aceptarla.</Txt>
      <Field label="Correo de la persona" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoCorrect={false} />
      <Choice label="Tarifa al entrar" value={plan} onChange={setPlan}
        options={[{ value: null as string | null, label: 'Sin tarifa' }, ...plans.map((p) => ({ value: p.id as string | null, label: `${p.name}, ${money(p.price_cents)}` }))]} />
      <Txt variant="small" tone="muted">
        {!chosen ? 'Sin tarifa no podrá reservar hasta que le asignes una. Para una clase de prueba, crea en Tarifas un bono de 1 clase a 0 €.'
          : `Empezará el día que entre y podrá reservar desde ese momento.${chosen.price_cents ? ' Quedará pendiente de pago.' : ''}`}
      </Txt>
      <ErrorNotice error={invite.error ?? remove.error ?? invites.error} />
      <Button title="Enviar invitación" busy={invite.isPending} needs={{ 'un correo válido': isEmail(email) }} onPress={() => send(email, plan)} />
      {invite.isSuccess && waiting.some((i) => i.email === invite.variables.p_email.trim().toLowerCase()) && (
        <InviteLink email={invite.variables.p_email.trim()} invite={invite.data} gym={gym.name} />
      )}
      {waiting.length > 0 && <Txt variant="strong">Aún no han entrado</Txt>}
      {waiting.map((i) => (
        <View key={i.id} style={{ gap: 6 }}>
          <Txt>{i.plans ? `${i.email}, con ${i.plans.name}` : i.email}</Txt>
          <Txt variant="small" tone={new Date(i.expires_at) > new Date() ? 'muted' : 'warning'}>
            {new Date(i.expires_at) > new Date()
              ? `El enlace caduca el ${compactDate(today(gym.timezone, new Date(i.expires_at)), now)}` : 'El enlace ha caducado'}
          </Txt>
          <View style={styles.wrap}>
            <Button small kind="secondary" title="Volver a enviar" label={`Volver a enviar la invitación a ${i.email}`} busy={invite.isPending} onPress={() => send(i.email, i.plan_id)} />
            <Button small kind="plain" title="Retirar" label={`Retirar la invitación a ${i.email}`} busy={remove.isPending}
              onPress={() => confirm(`¿Retirar la invitación a ${i.email}?`, 'El enlace dejará de funcionar.', 'Retirar', () => remove.mutate(i.id))} />
          </View>
        </View>
      ))}
    </Disclosure>
  );
}
