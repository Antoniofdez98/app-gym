import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { DateField } from '@/components/date-field';
import { MembershipCard } from '@/components/membership-card';
import {
  Avatar, Button, Card, Choice, Columns, confirm, Disclosure, Empty, ErrorNotice, QueryState, Screen, Section, styles, toast, Txt,
} from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import type { Tables } from '@/lib/database.types';
import { addDays, money, today } from '@/lib/format';
import { api, useAction, useMember, useMemberships, usePlans } from '@/lib/queries';

export default function Member() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const member = useMember(id);
  return (
    <Screen sub columns onRefresh={member.refetch}>
      <QueryState query={member} />
      {member.data === null && <Empty>Esta cuenta ya no existe.</Empty>}
      {member.data && <Detail member={member.data} />}
    </Screen>
  );
}

function Detail({ member }: { member: Tables<'profiles'> }) {
  const { profile } = useAuth();
  const update = useAction(api.updateMember);
  const memberships = useMemberships(member.id);
  const change = (values: Partial<Pick<Tables<'profiles'>, 'role' | 'status'>>, done: string) =>
    update.mutate({ p_profile: member.id, p_role: values.role ?? member.role, p_status: values.status ?? member.status },
      { onSuccess: () => toast(done) });

  const pending = member.status === 'pending';
  return (
    <>
      <View style={[styles.row, { gap: 16 }]}>
        <Avatar name={member.full_name} size={64} />
        <View style={{ flex: 1 }}>
          <Txt variant="display" style={{ fontSize: 40, lineHeight: 41 }}>{member.full_name}</Txt>
          <Txt selectable tone="muted">{[member.email, member.phone].filter(Boolean).join(', ')}</Txt>
        </View>
      </View>
      <ErrorNotice error={update.error} />
      {pending && (
        <Card>
          <Txt>Ha pedido entrar en el box. Hasta que lo aceptes no ve las clases.</Txt>
          <Button title="Aceptar alta" busy={update.isPending} onPress={() => change({ status: 'active' }, 'Alta aceptada')} />
          <Button title="Rechazar" kind="secondary" busy={update.isPending} onPress={() => confirm(`¿Rechazar a ${member.full_name}?`,
            'No podrá usar la app con este box. Después podrás aceptarle desde «Bloqueados».', 'Rechazar', () => change({ status: 'blocked' }, 'Alta rechazada'))} />
        </Card>
      )}
      <Columns
        main={(
          <Section title="Tarifas contratadas">
            <QueryState query={memberships} empty="Todavía no tiene ninguna." />
            {memberships.data?.map((m) => <MembershipCard key={m.id} membership={m}><MembershipActions id={m.id} paid={m.paid} endsOn={m.ends_on} /></MembershipCard>)}
          </Section>
        )}
        aside={(
          <>
            {memberships.data && (
              <AssignPlan key={memberships.data.length} member={member.id} lastDay={memberships.data[0]?.ends_on} />
            )}
            {member.id !== profile?.id && !pending && (
              <Disclosure title="Rol y acceso" detail={{ athlete: 'Atleta', coach: 'Entrenador/a', admin: 'Administración' }[member.role]
                + (member.status === 'blocked' ? ', bloqueado' : '')} startOpen={member.status === 'blocked'}>
                <Choice label="Rol" value={member.role} onChange={(role) => change({ role }, 'Rol cambiado')} options={[
                  { value: 'athlete', label: 'Atleta' }, { value: 'coach', label: 'Entrenador/a' }, { value: 'admin', label: 'Administración' },
                ]} />
                {member.status === 'active' ? (
                  <Button title="Bloquear acceso" kind="danger" busy={update.isPending}
                    onPress={() => confirm(`¿Bloquear a ${member.full_name}?`,
                      'No podrá usar la app y se cancelarán sus próximas reservas.', 'Bloquear', () => change({ status: 'blocked' }, 'Acceso bloqueado'))} />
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

function MembershipActions({ id, paid, endsOn }: { id: string; paid: boolean; endsOn: string }) {
  const update = useAction(api.updateMembership);
  const remove = useAction(api.deleteMembership);
  const [editing, setEditing] = useState(false);
  const [end, setEnd] = useState(endsOn);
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
      <View style={styles.wrap}>
        <Button small kind={paid ? 'secondary' : 'primary'} title={paid ? 'Marcar sin pagar' : 'Marcar como pagada'}
          busy={update.isPending} 
          onPress={() => update.mutate({ id, paid: !paid }, { onSuccess: () => toast(paid ? 'Marcada sin pagar' : 'Pago anotado') })} />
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
  const [paid, setPaid] = useState(true);
  const assign = useAction(api.assignMembership);
  return (
    <Disclosure title={lastDay ? 'Renovar o añadir tarifa' : 'Asignar tarifa'} detail="Mensualidad o bono" startOpen={!lastDay || lastDay < now}>
        <QueryState query={plans} empty="Primero crea una tarifa en Gestión, «Tarifas»." />
        {!!plans.data?.length && (
          <>
            <Choice label="Tarifa" value={plan} onChange={setPlan}
              options={plans.data.map((p) => ({ value: p.id as string | null, label: `${p.name}, ${money(p.price_cents)}` }))} />
            <DateField label="Empieza el" value={start} onChange={setStart} />
            <Choice label="Pago" value={paid} onChange={setPaid}
              options={[{ value: true, label: 'Ya ha pagado' }, { value: false, label: 'Pendiente' }]} />
            <ErrorNotice error={assign.error} />
            <Button title="Asignar tarifa" busy={assign.isPending} needs={{ 'elegir la tarifa': !!plan }}
              onPress={() => assign.mutate({ p_profile: member, p_plan: plan!, p_starts_on: start, p_paid: paid },
                { onSuccess: () => toast('Tarifa asignada') })} />
          </>
        )}
    </Disclosure>
  );
}
