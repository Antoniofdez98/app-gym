import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AuthForm } from '@/components/auth-form';
import { Button, ErrorNotice, Notice, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

/**
 * Destino de los enlaces de los correos (`supabase/templates/`). No hace nada hasta pulsar el botón:
 * así un enlace ajeno no cambia de cuenta sin avisar, ni lo gasta un antivirus que abra los correos.
 *
 * Ojo con el nombre del archivo: cuando la ruta actual se cierra, Expo Router abre la de nombre más
 * corto que quede. Tiene que ser más largo que `pending`.
 */
export default function Confirm() {
  const { token_hash, type } = useLocalSearchParams<{ token_hash?: string; type?: string }>();
  const { session, home } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const recovery = type === 'recovery';

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await supabase.auth.verifyOtp({ token_hash: token_hash!, type: recovery ? 'recovery' : 'email' });
    setBusy(false);
    if (result.error) setError(result.error);
    // También al crear la cuenta: quien recibe el correo pone la contraseña, y no quien la creó.
    else router.replace({ pathname: '/reset-password', params: { [recovery ? 'recovery' : 'welcome']: '1' } });
  }

  return (
    <AuthForm title={recovery ? 'Cambia tu contraseña' : 'Confirma tu cuenta'}>
      {session && (
        <Notice tone="warning">{`Ahora estás dentro como ${session.user.email}. Si continúas, pasarás a la cuenta que recibió el correo.`}</Notice>
      )}
      {!token_hash && <Txt tone="muted">A este enlace le falta una parte. Ábrelo desde el correo.</Txt>}
      <ErrorNotice error={error} />
      <Button title="Continuar" onPress={submit} busy={busy} disabled={!token_hash} />
      <Button title="Ir al inicio" kind="plain" onPress={() => router.replace(session ? home : '/sign-in')} />
    </AuthForm>
  );
}
