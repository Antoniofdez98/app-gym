import { router } from 'expo-router';
import { useState } from 'react';

import { AuthForm } from '@/components/auth-form';
import { Button, ErrorNotice, Field, Notice } from '@/components/ui';
import { supabase, webUrl } from '@/lib/supabase';

export default function Forgot() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [sent, setSent] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    const result = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: webUrl && `${webUrl}/reset-password`,
    });
    setError(result.error);
    setSent(!result.error);
    setBusy(false);
  }

  return (
    <AuthForm title="Cambia tu contraseña" intro="Te enviaremos un enlace para elegir una nueva.">
      <Field label="Correo" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoComplete="email" />
      <ErrorNotice error={error} />
      {sent && <Notice tone="success">Si hay una cuenta con ese correo, recibirás el enlace en unos minutos.</Notice>}
      <Button title="Enviar enlace" onPress={submit} busy={busy} needs={{ 'el correo': !!email.trim() }} />
      <Button title="Volver" kind="plain" onPress={() => router.dismissTo('/sign-in')} />
    </AuthForm>
  );
}
