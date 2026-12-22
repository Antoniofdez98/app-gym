import { router } from 'expo-router';
import { useState } from 'react';

import { AuthForm } from '@/components/auth-form';
import { Button, ErrorNotice, Field, Notice } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { supabase } from '@/lib/supabase';

/** Destino del enlace del correo: llega con la sesión ya iniciada. */
export default function ResetPassword() {
  const { session, home } = useAuth();
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await supabase.auth.updateUser({ password });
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
      <Field label="Contraseña nueva" value={password} onChangeText={setPassword} secureTextEntry
        autoComplete="new-password" hint="Al menos 8 caracteres." />
      <ErrorNotice error={error} />
      <Button title="Guardar contraseña" onPress={submit} busy={busy} disabled={password.length < 8} />
    </AuthForm>
  );
}
