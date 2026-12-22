import { router } from 'expo-router';
import { useState } from 'react';

import { AuthForm } from '@/components/auth-form';
import { Button, ErrorNotice, Field } from '@/components/ui';
import { supabase } from '@/lib/supabase';

export default function SignIn() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setError(result.error);
    setBusy(false);
  }

  return (
    <AuthForm title="Entra y reserva tu clase">
      <Field label="Correo" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoComplete="email" />
      <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry
        autoComplete="current-password" onSubmitEditing={submit} />
      <ErrorNotice error={error} />
      <Button title="Entrar" onPress={submit} busy={busy} disabled={!email.trim() || !password} />
      <Button title="Crear una cuenta" kind="secondary" onPress={() => router.push('/sign-up')} />
      <Button title="He olvidado mi contraseña" kind="plain" onPress={() => router.push('/forgot')} />
    </AuthForm>
  );
}
