import { useState } from 'react';

import { supabase } from '@/lib/supabase';

import { Button, ErrorNotice, Field } from './ui';

export function SignInForm({ initialEmail = '' }: { initialEmail?: string }) {
  const [email, setEmail] = useState(initialEmail);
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
    <>
      <Field label="Correo" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoComplete="email" />
      <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry
        autoComplete="current-password" onSubmitEditing={submit} />
      <ErrorNotice error={error} />
      <Button title="Entrar" onPress={submit} busy={busy} disabled={!email.trim() || !password} />
    </>
  );
}
