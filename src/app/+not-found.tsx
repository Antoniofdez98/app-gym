import { router } from 'expo-router';

import { AuthForm } from '@/components/auth-form';
import { Button } from '@/components/ui';
import { useAuth } from '@/lib/auth';

export default function NotFound() {
  const { session, home } = useAuth();
  return (
    <AuthForm title="Esta página no existe" intro="Puede que el enlace esté mal copiado o que ya no sirva.">
      <Button title="Ir al inicio" onPress={() => router.replace(session ? home : '/sign-in')} />
    </AuthForm>
  );
}
