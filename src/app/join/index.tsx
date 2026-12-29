import { Redirect, router } from 'expo-router';
import { useState } from 'react';

import { AuthForm } from '@/components/auth-form';
import { JoinForm } from '@/components/join-form';
import { MyInvites } from '@/components/my-invites';
import { Button } from '@/components/ui';
import { useAuth } from '@/lib/auth';

export default function Join({ code }: { code?: string }) {
  const { session, home } = useAuth();
  const [joined, setJoined] = useState(false);
  if (!session) return <Redirect href={{ pathname: '/sign-up', params: { code } }} />;
  if (joined) return <Redirect href={home} />;
  return (
    <AuthForm code={code} title="Únete a un centro" intro="Usarás la misma cuenta. El centro tendrá que aceptarte.">
      <MyInvites onAccepted={() => setJoined(true)} />
      <JoinForm initialCode={code} onJoined={() => setJoined(true)} />
      <Button title="Volver" kind="plain" onPress={() => (router.canGoBack() ? router.back() : router.replace(home))} />
    </AuthForm>
  );
}
