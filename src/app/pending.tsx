import { useState } from 'react';

import { AuthForm } from '@/components/auth-form';
import { DeleteAccount } from '@/components/delete-account';
import { Button } from '@/components/ui';
import { useAuth } from '@/lib/auth';

export default function Pending() {
  const { profile, refreshProfile, signOut } = useAuth();
  const [busy, setBusy] = useState(false);
  const blocked = profile?.status === 'blocked';

  async function check() {
    setBusy(true);
    await refreshProfile();
    setBusy(false);
  }

  return (
    <AuthForm
      title={blocked ? 'Tu cuenta está bloqueada' : 'Falta que el gimnasio te dé de alta'}
      intro={blocked
        ? 'Habla con el gimnasio para recuperar el acceso.'
        : 'Ya tienen tu solicitud. En cuanto la acepten podrás ver las clases y reservar.'}>
      <Button title="Comprobar de nuevo" onPress={check} busy={busy} />
      <Button title="Cerrar sesión" kind="secondary" onPress={signOut} />
      <DeleteAccount />
    </AuthForm>
  );
}
