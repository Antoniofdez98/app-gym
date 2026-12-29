import { router } from 'expo-router';
import { useState } from 'react';

import { AuthForm } from '@/components/auth-form';
import { DeleteAccount } from '@/components/delete-account';
import { GymSwitcher } from '@/components/gym-switcher';
import { JoinForm } from '@/components/join-form';
import { MyInvites } from '@/components/my-invites';
import { PushOffer } from '@/components/notifications';
import { Button, Notice, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useMyInvites, useWaitingRequests } from '@/lib/queries';

function message(status: string | undefined, open: boolean | undefined) {
  if (!status) {
    return { title: 'Únete a tu centro', intro: 'Escribe el código que te han dado.' };
  }
  if (!open) return { title: 'Este centro está cerrado', intro: 'Ya no usa la app. Habla con el centro si crees que es un error.' };
  if (status === 'blocked') return { title: 'Tu cuenta está bloqueada', intro: 'Habla con el centro para recuperar el acceso.' };
  return {
    title: 'Falta que el centro te dé de alta',
    intro: 'Ya tienen tu solicitud. En cuanto la acepten podrás ver las clases y reservar.',
  };
}

/** Con sesión pero sin un centro donde entrar: sin ficha, pendiente, bloqueada o con el centro cerrado. */
export default function Pending() {
  const { profile, isPlatformAdmin, refresh, signOut } = useAuth();
  const requests = useWaitingRequests(isPlatformAdmin);
  const invited = !!useMyInvites().data?.length;
  const [busy, setBusy] = useState(false);
  const [still, setStill] = useState(false);

  async function check() {
    setBusy(true);
    setStill(false);
    const { data } = await refresh();
    setBusy(false);
    // Sin esto, pulsar parece no hacer nada.
    setStill(!!data?.profiles.some((p) => p.id === profile?.id && p.status === 'pending'));
  }

  return (
    <AuthForm {...(invited && !profile ? { title: 'Te han invitado' } : message(profile?.status, profile?.gyms.active))}>
      <MyInvites />
      <GymSwitcher />
      {isPlatformAdmin && <Button title="Panel de la app" onPress={() => router.push('/panel')} />}
      {isPlatformAdmin && <Button title="Gestionar los centros" kind="secondary" onPress={() => router.push('/platform')} />}
      {requests && <Txt variant="small" tone="muted">{`Tienes ${requests}.`}</Txt>}
      {profile ? (
        <>
          {profile.status === 'pending' && profile.gyms.active && <PushOffer>Te avisamos en este móvil cuando te acepten.</PushOffer>}
          <Button title="Comprobar de nuevo" onPress={check} busy={busy} />
          {still && <Notice tone="warning">Aún no te han aceptado. Puedes avisar al centro.</Notice>}
          <Button title="Unirme a otro centro" kind="secondary" onPress={() => router.push('/join')} />
        </>
      ) : (
        <>
          {invited && <Txt variant="heading">¿Buscas otro centro?</Txt>}
          <JoinForm />
        </>
      )}
      <Button title="Cerrar sesión" kind="plain" onPress={signOut} />
      <DeleteAccount />
    </AuthForm>
  );
}
