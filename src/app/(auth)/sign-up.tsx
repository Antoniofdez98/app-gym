import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking } from 'react-native';

import { AuthForm } from '@/components/auth-form';
import { Button, ErrorNotice, Field, Notice, Txt } from '@/components/ui';
import { supabase, webUrl } from '@/lib/supabase';

export default function SignUp() {
  const params = useLocalSearchParams<{ code?: string; invite?: string; email?: string; role?: string }>();
  const [code, setCode] = useState(params.code ?? '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState(params.email ?? '');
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
    const allowed = await supabase.rpc('is_name_allowed', { p_name: name });
    if (allowed.error || !allowed.data) {
      setError(allowed.error ?? { message: 'offensive_text' });
      setBusy(false);
      return;
    }
    const result = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        data: { full_name: name.trim(), phone: phone.trim(), gym_code: code.trim(), invite: params.invite },
        emailRedirectTo: webUrl,
      },
    });
    setError(result.error);
    setSent(!result.error && !result.data.session);
    setBusy(false);
  }

  const intro = !params.invite ? 'Tu centro la revisará antes de que puedas reservar.'
    : params.role === 'athlete' ? 'Con tu invitación entrarás en el centro sin esperar a que te acepten.'
      : 'Administrarás tu centro en cuanto confirmes el correo.';

  if (sent) {
    return (
      <AuthForm title="Revisa tu correo">
        <Notice tone="success">{`Hemos enviado un enlace a ${email.trim()}. Ábrelo para confirmar tu cuenta y después entra.`}</Notice>
        {params.invite && (
          <Txt tone="muted">Si no te deja entrar con esta contraseña, ese correo ya tenía cuenta: usa «He olvidado mi contraseña» y vuelve a abrir la invitación.</Txt>
        )}
        <Button title="Ir a entrar" onPress={() => router.dismissTo('/sign-in')} />
      </AuthForm>
    );
  }

  return (
    <AuthForm code={params.code} title="Crea tu cuenta" intro={intro}>
      {!params.invite && (
        <Field label="Código de tu centro" value={code} onChangeText={setCode} autoCapitalize="none" autoCorrect={false}
          hint="Te lo da tu box, gimnasio o estudio. ¿Te han invitado por correo? Déjalo vacío y usa ese mismo correo: verás la invitación al entrar." />
      )}
      <Field label="Nombre y apellidos" value={name} onChangeText={setName} autoComplete="name" maxLength={80} />
      <Field label="Teléfono (opcional)" value={phone} onChangeText={setPhone} inputMode="tel" autoComplete="tel" maxLength={30} />
      <Field label="Correo" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" autoComplete="email"
        editable={!params.invite} />
      <Field label="Contraseña" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password"
        hint="Al menos 8 caracteres." />
      <ErrorNotice error={error} />
      <Button title="Crear cuenta" onPress={submit} busy={busy}
        needs={{ 'tu nombre': !!name.trim(), 'el correo': !!email.trim(), 'una contraseña de 8 caracteres': password.length >= 8 }} />
      <Button title="Cómo se usan tus datos" kind="plain" onPress={() => Linking.openURL(`${webUrl}/privacidad`)} />
      <Button title="Ya tengo cuenta" kind="plain" onPress={() => router.dismissTo('/sign-in')} />
    </AuthForm>
  );
}
