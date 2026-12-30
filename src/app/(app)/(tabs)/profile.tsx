import { useState } from 'react';

import { DeleteAccount } from '@/components/delete-account';
import { GymSwitcher } from '@/components/gym-switcher';
import { InstallHelp } from '@/components/install';
import { MembershipCard } from '@/components/membership-card';
import { PushSettings } from '@/components/notifications';
import { BuyPlan, PaymentHistory, PayMembership, Subscriptions } from '@/components/payments';
import { PhotoEditor } from '@/components/photo-editor';
import { Button, Columns, Disclosure, Empty, ErrorNotice, Field, List, QueryState, Row, Screen, Section, Segments, toast, Txt } from '@/components/ui';
import { setAppearance, useAppearance, type AppearanceMode } from '@/lib/appearance';
import { useAuth, useGym, type Profile } from '@/lib/auth';
import { today } from '@/lib/format';
import { api, useAction, useMemberships, useWaitingRequests } from '@/lib/queries';
import { webUrl } from '@/lib/supabase';

const APPEARANCES: { value: AppearanceMode; label: string }[] = [
  { value: 'auto', label: 'Automática' }, { value: 'light', label: 'Clara' }, { value: 'dark', label: 'Oscura' },
];

/** La clave reinicia el formulario al cambiar de box: cada ficha tiene sus datos. */
export default function ProfileTab() {
  const { profile } = useAuth();
  return profile && <ProfileScreen key={profile.id} profile={profile} />;
}

function ProfileScreen({ profile }: { profile: Profile }) {
  const { isAdmin, isPlatformAdmin, signOut } = useAuth();
  const gym = useGym();
  const appearance = useAppearance();
  const memberships = useMemberships(profile.id);
  const requests = useWaitingRequests(isPlatformAdmin);
  const save = useAction(api.updateProfile);
  const [name, setName] = useState(profile.full_name);
  const [phone, setPhone] = useState(profile.phone ?? '');

  const valid = memberships.data?.filter((m) => m.ends_on >= today(gym.timezone));
  const changed = name.trim() !== profile.full_name || phone.trim() !== (profile.phone ?? '');

  return (
    <Screen title={profile.full_name} page="Perfil" columns onRefresh={memberships.refetch}>
      <Columns
        main={(
          <>
            <PhotoEditor profile={profile} />
            <GymSwitcher />
            <Section title="Tu tarifa">
              <QueryState query={memberships} />
              {valid?.length === 0 && <Empty>{`No tienes ninguna tarifa activa. ${isAdmin ? 'Si tú también vas a reservar, asígnate una en Gestión, «Socios».' : gym.online_payments ? 'Contrata una aquí o habla con tu centro.' : 'Habla con tu centro para contratar una.'}`}</Empty>}
              {valid?.map((m) => <MembershipCard key={m.id} membership={m}><PayMembership membership={m} /></MembershipCard>)}
              <Subscriptions profile={profile.id} />
              {memberships.data && <BuyPlan profile={profile.id} memberships={memberships.data} />}
              <PaymentHistory profile={profile.id} />
            </Section>
            <Disclosure title="Tus datos" detail={[profile.email, profile.phone].filter(Boolean).join(', ')}>
              <Field label="Correo" value={profile.email} editable={false} />
              <Field label="Nombre y apellidos" value={name} onChangeText={setName} maxLength={80} autoComplete="name" />
              <Field label="Teléfono (opcional)" value={phone} onChangeText={setPhone} maxLength={30} inputMode="tel" autoComplete="tel" />
              <ErrorNotice error={save.error} />
              <Button title="Guardar cambios" busy={save.isPending} disabled={!changed} needs={{ 'tu nombre': !!name.trim() }}
                onPress={() => save.mutate({ id: profile.id, full_name: name.trim(), phone: phone.trim() || null },
                  { onSuccess: () => toast('Datos guardados') })} />
            </Disclosure>
          </>
        )}
        aside={(
          <>
            <PushSettings profile={profile} />
            <InstallHelp />
            <Section title="Apariencia">
              <Segments label="Apariencia" options={APPEARANCES} value={appearance} onChange={setAppearance} />
              <Txt variant="small" tone="muted">{appearance === 'auto' ? 'Cambia sola, según esté tu dispositivo.' : 'Se guarda solo en este dispositivo.'}</Txt>
            </Section>
            <Section title="Cuenta">
              <List>
                {isPlatformAdmin && <Row title="Panel de la app" href="/panel" />}
                {isPlatformAdmin && <Row title="Gestionar los centros" detail={requests} href="/platform" />}
                <Row title="Unirme a otro centro" href="/join" />
                <Row title="Cambiar contraseña" href="/reset-password" />
                <Row title="Denunciar un contenido" href="/report" />
                <Row title="Ayuda" href={`${webUrl}/ayuda`} />
                <Row title="Normas de uso" href={`${webUrl}/normas`} />
                <Row title="Privacidad" href={`${webUrl}/privacidad`} />
              </List>
              <Button title="Cerrar sesión" kind="secondary" onPress={signOut} />
              <DeleteAccount />
            </Section>
          </>
        )} />
    </Screen>
  );
}
