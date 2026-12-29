import { useAuth } from '@/lib/auth';
import { api, useAction, useMyInvites } from '@/lib/queries';

import { Button, Card, ErrorNotice, Txt } from './ui';

/** Las invitaciones a su correo, para quien ha entrado sin pasar por el enlace. Sin ninguna, no se ve. */
export function MyInvites({ onAccepted }: { onAccepted?: () => void }) {
  const { selectGym, refresh } = useAuth();
  const invites = useMyInvites();
  const accept = useAction(async (gym: string) => {
    selectGym(await api.acceptMyInvite(gym));
    await refresh();
  });
  return invites.data?.map((i) => (
    <Card key={i.gym_id}>
      <Txt variant="heading">{i.gym_name}</Txt>
      <Txt>{i.role === 'admin' ? 'Te han invitado a administrar este centro.' : 'Te han invitado a entrar. No hace falta que te acepten.'}</Txt>
      {accept.variables === i.gym_id && <ErrorNotice error={accept.error} />}
      <Button title="Aceptar invitación" label={`Aceptar la invitación de ${i.gym_name}`} busy={accept.isPending}
        onPress={() => accept.mutate(i.gym_id, { onSuccess: onAccepted })} />
    </Card>
  ));
}
