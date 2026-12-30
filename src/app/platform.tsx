import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Button, Card, Choice, Columns, confirm, Disclosure, ErrorNotice, Field, QueryState, Section, styles, Tag, Txt } from '@/components/ui';
import { PlatformFrame, PlatformScreen } from '@/components/platform-screen';
import { InviteLink } from '@/components/share-code';
import { reasonLabel, type ReportKind } from '@/lib/content-reports';
import type { Tables } from '@/lib/database.types';
import { compactDate, isEmail, plural, today } from '@/lib/format';
import { api, useAction, useContactRequests, useGyms, usePlatformReports, type GymRow } from '@/lib/queries';
import { kindLabel, type GymKind } from '@/lib/words';

/** Para quien lleva la plataforma: dar de alta centros y a sus administradores. */
export default function PlatformBoxes() {
  return <PlatformFrame><Boxes /></PlatformFrame>;
}

function Boxes() {
  const gyms = useGyms();
  const requests = useContactRequests();
  const reports = usePlatformReports();
  return (
    <PlatformScreen title="Centros" columns onRefresh={() => Promise.all([gyms.refetch(), requests.refetch(), reports.refetch()])}>
      <Columns asideFirst
        main={(
          <>
            {(reports.error || !!reports.data?.length) && (
              <Section title="Denuncias por revisar">
                <QueryState query={reports} />
                {reports.data?.map((r) => <ReportCard key={r.id} report={r} />)}
              </Section>
            )}
            {!reports.isPending && (requests.error || !!requests.data?.length) && (
              <Section title="Solicitudes de información">
                <QueryState query={requests} />
                {/* Primero las que esperan respuesta. */}
                {requests.data?.filter((r) => !r.answered_at).map((r) => <RequestCard key={r.id} request={r} />)}
                {requests.data?.filter((r) => r.answered_at).map((r) => <RequestCard key={r.id} request={r} />)}
              </Section>
            )}
            <Section title="Dados de alta">
              <QueryState query={gyms} empty="Todavía no hay ninguno. Crea el primero." />
              {!reports.isPending && gyms.data?.map((g) => <GymCard key={g.id} gym={g} />)}
            </Section>
          </>
        )}
        aside={gyms.data && <NewGym startOpen={gyms.data.length === 0} />} />
    </PlatformScreen>
  );
}

const REPORTED: Record<ReportKind, string> = {
  person: 'Persona que administra el centro', announcement: 'Aviso', workout: 'Entrenamiento', centre: 'Otra cosa del centro',
};

function ReportCard({ report: r }: { report: NonNullable<ReturnType<typeof usePlatformReports>['data']>[number] }) {
  const resolve = useAction(api.resolveReport);
  const day = (time?: string) => today('Europe/Madrid', time ? new Date(time) : undefined);
  return (
    <Card>
      <View>
        <Txt variant="heading">{r.gym_name}</Txt>
        <Txt variant="small" tone="muted">{`${REPORTED[r.kind as ReportKind]}. ${reasonLabel(r.reason)}, ${compactDate(day(r.created_at), day())}`}</Txt>
      </View>
      {r.kind !== 'centre' && <Txt selectable>{r.content}</Txt>}
      {!!r.details && <Txt>{`Quien denuncia dice: ${r.details}`}</Txt>}
      <ErrorNotice error={resolve.error} />
      <View style={styles.wrap}>
        <Button small title="Revisada" label={`Marcar como revisada la denuncia de ${r.gym_name}`} busy={resolve.isPending} onPress={() => resolve.mutate(r.id)} />
      </View>
    </Card>
  );
}

function RequestCard({ request: r }: { request: Tables<'contact_requests'> }) {
  const answer = useAction(api.answerRequest);
  const remove = useAction(api.deleteRequest);
  const day = (time: string) => today('Europe/Madrid', new Date(time));
  return (
    <Card>
      <View style={styles.between}>
        <Txt variant="heading" style={{ flexShrink: 1 }}>{r.gym_name}</Txt>
        {!r.answered_at && <Tag tone="warning">Sin responder</Tag>}
      </View>
      <View>
        <Txt variant="small">{[r.name, r.email, r.phone].filter(Boolean).join(', ')}</Txt>
        <Txt variant="small" tone="muted">
          {[compactDate(day(r.created_at), day(new Date().toISOString())), r.kind, r.members && `${r.members} socios`].filter(Boolean).join(', ')}
        </Txt>
      </View>
      {!!r.message && <Txt>{r.message}</Txt>}
      <ErrorNotice error={answer.error ?? remove.error} />
      <View style={styles.wrap}>
        <Button small kind="secondary" title="Correo" label={`Correo a ${r.name}`}
          onPress={() => Linking.openURL(`mailto:${encodeURIComponent(r.email)}`)} />
        {!!r.phone && (
          <Button small kind="secondary" title="Llamar" label={`Llamar a ${r.name}`}
            onPress={() => Linking.openURL(`tel:${r.phone!.replace(/[^\d+]/g, '')}`)} />
        )}
        <Button small kind={r.answered_at ? 'plain' : 'primary'} title={r.answered_at ? 'Sin responder' : 'Respondida'}
          label={`Marcar como ${r.answered_at ? 'sin responder' : 'respondida'}: ${r.gym_name}`} busy={answer.isPending}
          onPress={() => answer.mutate({ id: r.id, answered: !r.answered_at })} />
        <Button small kind="plain" title="Borrar" label={`Borrar la solicitud de ${r.gym_name}`} busy={remove.isPending}
          onPress={() => confirm(`¿Borrar la solicitud de «${r.gym_name}»?`, 'Se borran sus datos y no se pueden recuperar.', 'Borrar', () => remove.mutate(r.id))} />
      </View>
    </Card>
  );
}

/** «Box Ñandú 2» -> `box-nandu-2` */
const toCode = (name: string) =>
  name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 30).replace(/^-+|-+$/g, '');

function NewGym({ startOpen }: { startOpen: boolean }) {
  const [name, setName] = useState('');
  const [code, setCode] = useState<string | null>(null); // null: se deduce del nombre
  const [kind, setKind] = useState<GymKind>('box');
  const [email, setEmail] = useState('');
  const create = useAction(api.createGym);
  const value = code ?? toCode(name);
  return (
    <Disclosure title="Nuevo centro" detail="Nombre, tipo, código y quién lo administrará" startOpen={startOpen}>
        <Field label="Nombre" value={name} onChangeText={setName} maxLength={60} />
        <Choice label="Tipo de centro" value={kind} onChange={setKind}
          options={(Object.keys(kindLabel) as GymKind[]).map((value) => ({ value, label: kindLabel[value] }))} />
        <Field label="Código" value={value} onChangeText={(text) => setCode(text.toLowerCase())} autoCapitalize="none"
          autoCorrect={false} maxLength={30} hint="Lo usarán los socios para unirse. Letras sin tilde, números y guiones, 3 como mínimo." />
        <Field label="Correo de quien lo administrará" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" />
        <ErrorNotice error={create.error} />
        {create.isSuccess && <InviteLink email={create.variables.p_admin_email.trim()} invite={create.data} />}
        <Button title="Crear centro" busy={create.isPending}
          needs={{
            'el nombre': !!name.trim(), 'un código válido': /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) && value.length >= 3,
            'el correo': isEmail(email),
          }}
          onPress={() => create.mutate({ p_name: name, p_code: value, p_admin_email: email, p_kind: kind }, {
            onSuccess: () => { setName(''); setCode(null); setEmail(''); },
          })} />
    </Disclosure>
  );
}

function GymCard({ gym }: { gym: GymRow }) {
  const [adding, setAdding] = useState(false);
  const [email, setEmail] = useState('');
  const invite = useAction(api.addGymAdmin);
  const revoke = useAction(api.revokeInvite);
  const toggle = useAction(api.setGymActive);
  const setActive = (p_active: boolean) => toggle.mutate({ p_gym: gym.id, p_active });
  return (
    <Card>
      <View style={styles.between}>
        <Txt variant="heading" style={{ flexShrink: 1 }}>{gym.name}</Txt>
        {!gym.active && <Tag tone="danger">Cerrado</Tag>}
      </View>
      <View>
        <Txt variant="small" tone="muted">{`Código ${gym.code}, ${plural(gym.members, 'persona activa', 'personas activas')}`}</Txt>
        {gym.admins.length > 0 && <Txt variant="small">{`Administra: ${gym.admins.join(', ')}`}</Txt>}
      </View>
      {gym.invited.map((address) => (
        <View key={address} style={{ gap: 6 }}>
          <Txt variant="small" tone="warning">
            {`${address}: ${gym.expired.includes(address) ? 'la invitación ha caducado' : 'aún no ha aceptado la invitación'}`}
          </Txt>
          <View style={styles.wrap}>
            <Button small kind="secondary" title="Volver a enviar" label={`Volver a enviar la invitación a ${address}`} busy={invite.isPending}
              onPress={() => invite.mutate({ p_gym: gym.id, p_email: address })} />
            <Button small kind="plain" title="Retirar invitación" label={`Retirar la invitación a ${address}`} busy={revoke.isPending}
              onPress={() => confirm(`¿Retirar la invitación a ${address}?`, 'El enlace dejará de funcionar.', 'Retirar', () => {
                invite.reset();
                revoke.mutate({ p_gym: gym.id, p_email: address });
              })} />
          </View>
        </View>
      ))}
      {invite.isSuccess && gym.invited.includes(invite.variables.p_email.trim().toLowerCase()) && (
        <InviteLink email={invite.variables.p_email.trim()} invite={invite.data} />
      )}
      <ErrorNotice error={invite.error ?? revoke.error ?? toggle.error} />
      {adding && (
        <>
          <Field label="Correo" value={email} onChangeText={setEmail} inputMode="email" autoCapitalize="none" />
          <Button small title="Añadir" busy={invite.isPending} disabled={!isEmail(email)}
            onPress={() => invite.mutate({ p_gym: gym.id, p_email: email }, { onSuccess: () => { setAdding(false); setEmail(''); } })} />
        </>
      )}
      <View style={styles.wrap}>
        {!adding && <Button small kind="secondary" title="Añadir administrador/a" label={`Añadir administrador/a a ${gym.name}`} onPress={() => setAdding(true)} />}
        {gym.active ? (
          <Button small kind="plain" title="Cerrar centro" label={`Cerrar centro ${gym.name}`} busy={toggle.isPending}
            onPress={() => confirm(`¿Cerrar «${gym.name}»?`,
              'Nadie de ese centro podrá usar la app. Sus datos se conservan y puedes volver a abrirlo.', 'Cerrar centro', () => setActive(false))} />
        ) : (
          <Button small kind="plain" title="Volver a abrir" label={`Volver a abrir ${gym.name}`} busy={toggle.isPending} onPress={() => setActive(true)} />
        )}
      </View>
    </Card>
  );
}
