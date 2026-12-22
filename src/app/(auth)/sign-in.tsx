import { router } from 'expo-router';

import { AuthForm } from '@/components/auth-form';
import { SignInForm } from '@/components/sign-in-form';
import { Button } from '@/components/ui';

export default function SignIn() {
  return (
    <AuthForm title="Entra y reserva tu clase">
      <SignInForm />
      <Button title="Crear una cuenta" kind="secondary" onPress={() => router.push('/sign-up')} />
      <Button title="He olvidado mi contraseña" kind="plain" onPress={() => router.push('/forgot')} />
    </AuthForm>
  );
}
