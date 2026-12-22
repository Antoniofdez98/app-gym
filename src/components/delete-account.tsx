import { useAuth } from '@/lib/auth';
import { api, useAction } from '@/lib/queries';

import { Button, confirm, ErrorNotice } from './ui';

export function DeleteAccount() {
  const { signOut } = useAuth();
  const remove = useAction(async () => {
    await api.deleteAccount();
    await signOut();
  });
  return (
    <>
      <ErrorNotice error={remove.error} />
      <Button title="Borrar mi cuenta" kind="plain" small busy={remove.isPending}
        onPress={() => confirm('¿Borrar tu cuenta?',
          'Se borrarán, en todos tus boxes, tus datos, reservas, tarifas y resultados. Cada box conserva los cobros sin tu nombre y, si te bloqueó, el bloqueo. No se puede deshacer.',
          'Borrar cuenta', () => remove.mutate())} />
    </>
  );
}
