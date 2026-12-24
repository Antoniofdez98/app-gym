import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { AuthForm } from '@/components/auth-form';
import { SignInForm } from '@/components/sign-in-form';
import { Button, ErrorNotice, QueryState, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { api, useAction, useInvite } from '@/lib/queries';

/** Destino del enlace con el que alguien pasa a administrar un box. */
export default function InviteScreen() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { session, home, selectGym, refresh, signOut } = useAuth();
  const [accepted, setAccepted] = useState(false);
  const [cameSignedIn] = useState(!!session);
  const invite = useInvite(token, session?.user.id);
  const accept = useAction(async () => {
    selectGym(await api.acceptInvite(token));
    await refresh();
  });

  // Si el correo no hay que confirmarlo, crear la cuenta ya gasta la invitación.
  const claimed = !cameSignedIn && !!session && invite.data === null;
  if (accepted || claimed) return <Redirect href={home} />;
  if (!invite.data) {
    return (
      <AuthForm title="Invitación">
        <QueryState query={invite} />
        {invite.data === null && <Txt tone="muted">Este enlace ya se ha usado o ha caducado. Si aún no administras tu centro, pide otro.</Txt>}
        <Button title="Ir al inicio" kind="secondary" onPress={() => router.replace(session ? home : '/sign-in')} />
      </AuthForm>
    );
  }

  const { gym_name, email } = invite.data;
  return (
    <AuthForm title={`Administra ${gym_name}`} intro={`Esta invitación es para ${email}.`}>
      {session ? (
        <>
          <Txt tone="muted">{`Has entrado como ${session.user.email}.`}</Txt>
          <ErrorNotice error={accept.error} />
          <Button title="Aceptar invitación" busy={accept.isPending}
            onPress={() => accept.mutate(undefined, { onSuccess: () => setAccepted(true) })} />
          <Button title="Entrar con otra cuenta" kind="secondary" onPress={signOut} />
        </>
      ) : (
        <>
          <Button title="Crear mi cuenta" onPress={() => router.push({ pathname: '/sign-up', params: { invite: token, email } })} />
          <Txt variant="heading">¿Ya tienes cuenta?</Txt>
          <SignInForm initialEmail={email} />
          <Button title="He olvidado mi contraseña" kind="plain" onPress={() => router.push('/forgot')} />
        </>
      )}
    </AuthForm>
  );
}
