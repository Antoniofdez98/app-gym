import { useAuth } from '@/lib/auth';
import { billing } from '@/lib/payments';
import { api, useAction } from '@/lib/queries';

import { Button, confirm, ErrorNotice } from './ui';

export function DeleteAccount() {
  const { signOut } = useAuth();
  const remove = useAction(async () => {
    await billing.cancelAll();
    await api.deleteAccount();
    await signOut();
  });
  return (
    <>
      <ErrorNotice error={remove.error} />
      <Button title="Borrar mi cuenta" kind="plain" small busy={remove.isPending}
        onPress={() => confirm('¿Borrar tu cuenta?',
          'Se borrarán, en todos tus centros, tus datos, reservas, tarifas y resultados, y se cancelarán tus cuotas automáticas. Cada centro conserva los cobros sin tu nombre y, si te bloqueó, el bloqueo. No se puede deshacer.',
          'Borrar cuenta', () => remove.mutate())} />
    </>
  );
}
