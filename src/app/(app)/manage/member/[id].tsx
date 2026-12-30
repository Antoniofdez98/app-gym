import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DateField } from '@/components/date-field';
import { MembershipCard } from '@/components/membership-card';
import { PaymentHistory, Subscriptions } from '@/components/payments';
import {
  Avatar, Button, Card, Choice, Columns, confirm, Disclosure, Empty, ErrorNotice, Notice, QueryState, Screen, Section, styles, toast, Txt,
} from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import type { Tables } from '@/lib/database.types';
import { addDays, compactDate, money, monthEnd, plural, shortDate, today } from '@/lib/format';
import { billing } from '@/lib/payments';
import { api, useAction, useAttendance, useMember, useMemberships, usePlans, type Membership, type PaidWith } from '@/lib/queries';
import { useWords } from '@/lib/words';

export default function Member() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const member = useMember(id);
  return (
    <Screen sub page="Ficha de socio" columns onRefresh={member.refetch}>
      <QueryState query={member} />
      {member.data === null && <Empty>Esta cuenta ya no existe.</Empty>}
      {member.data && <Detail member={member.data} />}
    </Screen>
  );
}

function Detail({ member }: { member: Tables<'profiles'> }) {
  const { profile } = useAuth();
  const words = useWords();
  const update = useAction(api.updateMember);
  const removePhoto = useAction(api.setPhoto);
  const memberships = useMemberships(member.id);
  const change = (values: Partial<Pick<Tables<'profiles'>, 'role' | 'status'>>, done: string) =>
    update.mutate({ p_profile: member.id, p_role: values.role ?? member.role, p_status: values.status ?? member.status },
      { onSuccess: () => toast(done) });

  const attendance = useAttendance(member.id).data;
  const now = today(useGym().timezone);

  const pending = member.status === 'pending';
  return (
    <>
      <View style={[styles.row, { gap: 16 }]}>
        <Avatar name={member.full_name} photo={member.photo} size={64} />
        <View style={{ flex: 1 }}>
          <Txt variant="display" style={{ fontSize: 40, lineHeight: 41 }}>{member.full_name}</Txt>
          <Txt selectable tone="muted">{[member.email, member.phone].filter(Boolean).join(', ')}</Txt>
          {attendance && member.role === 'athlete' && !pending && (
            <Txt tone="muted">{attendance.last_visit
              ? `Última clase: ${compactDate(attendance.last_visit, now)}. ${plural(attendance.last_30_days, 'día', 'días')} en el último mes.`
              : 'Aún no ha venido a ninguna clase.'}</Txt>
          )}
        </View>
      </View>
      <ErrorNotice error={update.error ?? removePhoto.error} />
      {pending && (
        <Card>
          <Txt>Ha pedido entrar. Hasta que lo aceptes no ve las clases.</Txt>
          <Button title="Aceptar alta" busy={update.isPending} onPress={() => change({ status: 'active' }, memberships.data?.some((m) => m.current) ? 'Alta aceptada' : 'Alta aceptada. Ahora asígnale una tarifa')} />
          <Button title="Rechazar" kind="secondary" busy={update.isPending} onPress={() => confirm(`¿Rechazar a ${member.full_name}?`,
            'No podrá usar la app en tu centro. Después podrás aceptarle desde «Bloqueados».', 'Rechazar', () => change({ status: 'blocked' }, 'Alta rechazada'))} />
        </Card>
      )}
      <Columns
        main={(
          <Section title="Tarifas contratadas">
            <QueryState query={memberships} empty="Todavía no tiene ninguna. Sin tarifa no puede reservar." />
            {member.role === 'athlete' && !!memberships.data?.length && !memberships.data.some((m) => m.current) && (
              <Notice tone="warning">No tiene ninguna tarifa en vigor: hoy no puede reservar.</Notice>
            )}
            {memberships.data?.map((m) => <MembershipCard key={m.id} membership={m}><MembershipActions membership={m} /></MembershipCard>)}
            <Subscriptions profile={member.id} />
            <PaymentHistory profile={member.id} />
          </Section>
        )}
        aside={(
          <>
            {memberships.data && (
              <AssignPlan key={memberships.data.length} member={member.id} lastDay={memberships.data[0]?.ends_on} />
            )}
            {member.id !== profile?.id && !pending && (
              <Disclosure title="Rol y acceso" detail={{ athlete: words.member, coach: 'Entrenador/a', admin: 'Administración' }[member.role]
                + (member.status === 'blocked' ? ', bloqueado' : '')} startOpen={member.status === 'blocked'}>
                <Choice label="Rol" value={member.role} onChange={(role) => change({ role }, 'Rol cambiado')} options={[
                  { value: 'athlete', label: words.member }, { value: 'coach', label: 'Entrenador/a' }, { value: 'admin', label: 'Administración' },
                ]} />
                {member.photo && (
                  <Button title="Quitar su foto" kind="secondary" busy={removePhoto.isPending}
                    onPress={() => confirm(`¿Quitar la foto de ${member.full_name}?`, 'Se quita en todos sus centros. Podrá poner otra cuando quiera.', 'Quitar foto',
                      () => removePhoto.mutate({ profile: member.id, image: null }, { onSuccess: () => toast('Foto quitada') }))} />
                )}
                {member.status === 'active' ? (
                  <Button title="Bloquear acceso" kind="danger" busy={update.isPending}
                    onPress={() => confirm(`¿Bloquear a ${member.full_name}?`,
                      'No podrá usar la app y se cancelarán sus próximas reservas. Si tiene una cuota automática, no se le cobrará otro mes.', 'Bloquear', () => change({ status: 'blocked' }, 'Acceso bloqueado'))} />
                ) : (
                  <Button title="Devolver el acceso" busy={update.isPending} onPress={() => change({ status: 'active' }, 'Acceso devuelto')} />
                )}
              </Disclosure>
            )}
          </>
        )} />
    </>
  );
}

const PAYMENT: { value: PaidWith; label: string }[] = [
  { value: 'cash', label: 'Efectivo' }, { value: 'terminal', label: 'TPV' }, { value: 'transfer', label: 'Transferencia' },
];

function MembershipActions({ membership: { id, paid, paid_with, renews, online_status, ends_on: endsOn } }: { membership: Membership }) {
  const { online_payments: sellsOnline } = useGym();
  const update = useAction(api.updateMembership);
  const remove = useAction(api.deleteMembership);
  const [editing, setEditing] = useState(false);
  const [end, setEnd] = useState(endsOn);
  const [paying, setPaying] = useState(false);
  // Lo que cobra la app lo lleva Stripe: aquí no se marca a mano.
  const online = renews || online_status === 'processing' || (paid && paid_with === 'online');
  if (renews) return null;
  return (
    <>
      <ErrorNotice error={update.error ?? remove.error} />
      {editing && (
        <View style={{ gap: 10 }}>
          <DateField label="Termina el" value={end} onChange={setEnd} />
          <Button small title="Guardar fecha" busy={update.isPending}
            onPress={() => update.mutate({ id, ends_on: end }, { onSuccess: () => setEditing(false) })} />
        </View>
      )}
      {paying && !paid && (
        <View style={{ gap: 7 }}>
          <Txt variant="small">¿Cómo ha pagado?</Txt>
          <View style={styles.wrap}>
            {PAYMENT.map((p) => (
              <Button key={p.value} small title={p.label} busy={update.isPending}
                onPress={() => update.mutate({ id, paid: true, paid_with: p.value }, { onSuccess: () => {
                  setPaying(false);
                  toast('Pago anotado');
                  // Si falla, el pago queda anotado igual: solo es para que no lo haga también en la app.
                  if (sellsOnline) billing.closeCheckout(id).catch(() => {});
                } })} />
            ))}
          </View>
        </View>
      )}
      <View style={styles.wrap}>
        {!online && !paying && (
          <Button small kind={paid ? 'secondary' : 'primary'} title={paid ? 'Marcar sin pagar' : 'Marcar como pagada'} busy={update.isPending}
            onPress={() => (paid ? update.mutate({ id, paid: false }, { onSuccess: () => toast('Marcada sin pagar') }) : setPaying(true))} />
        )}
        {!editing && <Button small kind="secondary" title="Cambiar fecha" onPress={() => setEditing(true)} />}
        <Button small kind="plain" title="Borrar" label="Borrar esta tarifa" onPress={() => confirm('¿Borrar esta tarifa?',
          'Solo se puede si no se ha usado para reservar. Si ya se usó, cambia la fecha de fin.', 'Borrar', () => remove.mutate(id))} />
      </View>
    </>
  );
}

function AssignPlan({ member, lastDay }: { member: string; lastDay?: string }) {
  const plans = usePlans();
  const now = today(useGym().timezone);
  const [plan, setPlan] = useState<string | null>(null);
  // Si renueva, empieza al día siguiente de la anterior.
  const [start, setStart] = useState(lastDay && lastDay >= now ? addDays(lastDay, 1) : now);
  const [paidWith, setPaidWith] = useState<PaidWith | 'pending' | null>(null);
  const assign = useAction(api.assignMembership);
  return (
    <Disclosure title={lastDay ? 'Renovar o añadir tarifa' : 'Asignar tarifa'} detail="Mensualidad o bono" startOpen={!lastDay || lastDay < now}>
        <QueryState query={plans} />
        {plans.data?.length === 0 && (
          <>
            <Txt tone="muted">Todavía no hay ninguna tarifa creada.</Txt>
            <Button small title="Crear una tarifa" onPress={() => router.push('/manage/plans')} />
          </>
        )}
        {!!plans.data?.length && (
          <>
            <Choice label="Tarifa" value={plan} onChange={setPlan}
              options={plans.data.map((p) => ({ value: p.id as string | null, label: `${p.name}, ${money(p.price_cents)}` }))} />
            <DateField label="Empieza el" value={start} onChange={setStart} />
            {plans.data.find((p) => p.id === plan)?.calendar_month && (
              <Txt variant="small" tone="muted">{`Vale hasta el ${shortDate(monthEnd(start))}, el último día de ese mes.`}</Txt>
            )}
            <Choice label="Pago" value={paidWith} onChange={setPaidWith}
              options={[...PAYMENT, { value: 'pending', label: 'Aún no ha pagado' }] as { value: PaidWith | 'pending' | null; label: string }[]} />
            <ErrorNotice error={assign.error} />
            <Button title="Asignar tarifa" busy={assign.isPending} needs={{ 'elegir la tarifa': !!plan, 'decir cómo ha pagado': !!paidWith }}
              onPress={() => assign.mutate({ p_profile: member, p_plan: plan!, p_starts_on: start, p_paid: paidWith !== 'pending', p_paid_with: paidWith === 'pending' ? undefined : paidWith! },
                { onSuccess: () => toast('Tarifa asignada') })} />
          </>
        )}
    </Disclosure>
  );
}
