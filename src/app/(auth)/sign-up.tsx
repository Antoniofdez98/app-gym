import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AuthForm } from '@/components/auth-form';
import { Button, ErrorNotice, Field, Notice } from '@/components/ui';
import { supabase, webUrl } from '@/lib/supabase';

export default function SignUp() {
  const params = useLocalSearchParams<{ code?: string }>();
  const [code, setCode] = useState(params.code ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [sent, setSent] = useState(false);

  async function submit() {
    setBusy(true);
    setError(null);
    if (code.trim()) {
      const gym = await supabase.rpc('gym_by_code', { p_code: code });
      if (gym.error || !gym.data) {
        setError(gym.error ?? { message: 'gym_not_found' });
        setBusy(false);
        return;
      }
    }
    const result = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { full_name: name.trim(), phone: phone.trim(), gym_code: code.trim() }, emailRedirectTo: webUrl },
    });
    setError(result.error);
    setSent(!result.error && !result.data.session);
    setBusy(false);
  }

  if (sent) {
    return (
      <AuthForm title="Revisa tu correo">
        <Notice tone="success">{`Hemos enviado un enlace a ${email.trim()}. Ábrelo para confirmar tu cuenta y después entra.`}</Notice>
        <Button title="Ir a entrar" onPress={() => router.dismissTo('/sign-in')} />
      </AuthForm>
    );
  }

  return (
    <AuthForm title="Crea tu cuenta" intro="El gimnasio la revisará antes de que puedas reservar.">
      <Field label="Código de tu box" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false}
        hint="Te lo da tu gimnasio. Si vas a administrar uno, déjalo vacío." />
      <Field label="Nombre y apellidos" value={name} onChangeText={setName} autoComplete="name" maxLength={80} />
      <Field label="Teléfono (opcional)" value={phone} onChangeText={setPhone} inputMode="tel" autoComplete="tel" maxLength={30} />
      <Field label="Correo" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoComplete="email" />
      <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password"
        hint="Al menos 8 caracteres." />
      <ErrorNotice error={error} />
      <Button title="Crear cuenta" onPress={submit} busy={busy}
        disabled={!name.trim() || !email.trim() || password.length < 8} />
      <Button title="Ya tengo cuenta" kind="plain" onPress={() => router.dismissTo('/sign-in')} />
    </AuthForm>
  );
}
