import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AuthForm } from '@/components/auth-form';
import { Button, ErrorNotice, Field, Notice } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

/** Tras el enlace del correo (`recovery`) no se pide la contraseña actual; en otro caso la exige el servidor. */
export default function ResetPassword() {
  const { session, home } = useAuth();
  const { recovery } = useLocalSearchParams<{ recovery?: string }>();
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await supabase.auth.updateUser({ password, ...(!recovery && { current_password: current }) });
    if (!result.error && recovery) {
      // La sesión del correo permitiría volver a cambiarla sin la actual: se cambia por una normal.
      await supabase.auth.signInWithPassword({ email: session!.user.email!, password });
      await supabase.auth.signOut({ scope: 'others' });
    }
    setBusy(false);
    if (result.error) setError(result.error);
    else router.replace(home);
  }

  if (!session) {
    return (
      <AuthForm title="El enlace ha caducado">
        <Notice tone="warning">Pide otro para cambiar la contraseña.</Notice>
        <Button title="Pedir otro enlace" onPress={() => router.replace('/forgot')} />
      </AuthForm>
    );
  }
  return (
    <AuthForm title="Elige una contraseña nueva">
      {!recovery && (
        <Field label="Contraseña actual" value={current} onChangeText={setCurrent} secureTextEntry autoComplete="current-password" />
      )}
      <Field label="Contraseña nueva" value={password} onChangeText={setPassword} secureTextEntry
        autoComplete="new-password" hint="Al menos 8 caracteres." />
      <ErrorNotice error={error} />
      <Button title="Guardar contraseña" onPress={submit} busy={busy}
        needs={{ 'la contraseña actual': !!recovery || !!current, 'una nueva de 8 caracteres': password.length >= 8 }} />
      {!recovery && <Button title="Volver" kind="plain" onPress={() => (router.canGoBack() ? router.back() : router.replace(home))} />}
    </AuthForm>
  );
}
