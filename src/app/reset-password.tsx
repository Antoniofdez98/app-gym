import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AuthForm } from '@/components/auth-form';
import { Button, ErrorNotice, Field, Notice } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

/**
 * Tras el enlace de un correo no se pide la contraseña actual; en otro caso la exige el servidor.
 * `recovery`: la ha olvidado. `welcome`: acaba de confirmar su cuenta y escribe la que quiera, que
 * puede ser la que puso al crearla. Así, si la cuenta la creó otra persona, deja de poder entrar.
 */
export default function ResetPassword() {
  const { session, home, refresh } = useAuth();
  const { recovery, welcome } = useLocalSearchParams<{ recovery?: string; welcome?: string }>();
  const fromMail = !!recovery || !!welcome;
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const { error: failed } = await supabase.auth.updateUser({ password, ...(!fromMail && { current_password: current }) });
    const problem = welcome && failed?.code === 'same_password' ? null : failed;
    if (!problem && fromMail) {
      // Primero se echa a quien hubiera entrado con la contraseña de antes.
      await supabase.auth.signOut({ scope: 'others' });
      await supabase.rpc('claim_email');
      // La sesión del correo permitiría volver a cambiarla sin la actual: se cambia por una normal.
      await supabase.auth.signInWithPassword({ email: session!.user.email!, password });
      await supabase.auth.signOut({ scope: 'others' });
      await refresh();
    }
    setBusy(false);
    if (problem) setError(problem);
    else setDone(true);
  }

  // La pantalla de inicio depende de la cuenta, que se acaba de volver a cargar.
  if (done) return <Redirect href={home} />;
  if (!session) {
    return (
      <AuthForm title="El enlace ha caducado">
        <Notice tone="warning">Pide otro para cambiar la contraseña.</Notice>
        <Button title="Pedir otro enlace" onPress={() => router.replace('/forgot')} />
      </AuthForm>
    );
  }
  return (
    <AuthForm title={welcome ? 'Escribe tu contraseña' : 'Elige una contraseña nueva'}
      intro={welcome ? 'La que has puesto al crear la cuenta, o la que quieras usar a partir de ahora.' : undefined}>
      {!fromMail && (
        <Field label="Contraseña actual" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" />
      )}
      <Field label={welcome ? 'Contraseña' : 'Contraseña nueva'} value={password} onChangeText={setPassword} secureTextEntry
        autoComplete="new-password" hint="Al menos 8 caracteres." />
      <ErrorNotice error={error} />
      <Button title="Guardar contraseña" onPress={submit} busy={busy}
        needs={{ 'la contraseña actual': fromMail || !!current, 'una contraseña de 8 caracteres': password.length >= 8 }} />
      {!fromMail && <Button title="Volver" kind="plain" onPress={() => (router.canGoBack() ? router.back() : router.replace(home))} />}
    </AuthForm>
  );
}
