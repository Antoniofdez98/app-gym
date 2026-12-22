import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { MembershipCard } from '@/components/membership-card';
import { Button, Card, Choice, confirm, ErrorNotice, Field, QueryState, Screen, Section, styles, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { addDays, money, parseDate, shortDate, today } from '@/lib/format';
import { api, useAction, useMembers, useMemberships, usePlans, useSettings, type MemberRow } from '@/lib/queries';

export default function Member() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const members = useMembers();
  const member = members.data?.find((m) => m.id === id);
  return (
    <Screen onRefresh={members.refetch}>
      <QueryState query={members} />
      {members.data && !member && <Txt tone="muted">Esta cuenta ya no existe.</Txt>}
      {member && <Detail member={member} />}
    </Screen>
  );
}

function Detail({ member }: { member: MemberRow }) {
  const { profile } = useAuth();
  const update = useAction(api.updateMember);
  const memberships = useMemberships(member.id);
  const change = (values: Partial<Pick<MemberRow, 'role' | 'status'>>) =>
    update.mutate({ p_profile: member.id, p_role: values.role ?? member.role, p_status: values.status ?? member.status });

  return (
    <>
      <View>
        <Txt variant="display">{member.full_name}</Txt>
        <Txt selectable tone="muted">{[member.email, member.phone].filter(Boolean).join(' · ')}</Txt>
      </View>
      <ErrorNotice error={update.error} />
      {member.status === 'pending' && (
        <Button title="Aceptar alta" busy={update.isPending} onPress={() => change({ status: 'active' })} />
      )}

      <Section title="Tarifas contratadas">
        <QueryState query={memberships} empty="Todavía no tiene ninguna." />
        {memberships.data?.map((m) => <MembershipCard key={m.id} membership={m}><MembershipActions id={m.id} paid={m.paid} endsOn={m.ends_on} /></MembershipCard>)}
      </Section>
      {memberships.data && (
        <AssignPlan key={memberships.data.length} member={member.id} lastDay={memberships.data[0]?.ends_on} />
      )}

      {member.id !== profile?.id && member.status !== 'pending' && (
        <Section title="Acceso">
          <Card>
            <Choice label="Rol" value={member.role} onChange={(role) => change({ role })} options={[
              { value: 'athlete', label: 'Atleta' }, { value: 'coach', label: 'Entrenador/a' }, { value: 'admin', label: 'Administración' },
            ]} />
            {member.status === 'active' ? (
              <Button title="Bloquear acceso" kind="danger" busy={update.isPending}
                onPress={() => confirm(`¿Bloquear a ${member.full_name}?`,
                  'No podrá usar la app y se cancelarán sus próximas reservas.', 'Bloquear', () => change({ status: 'blocked' }))} />
            ) : (
              <Button title="Devolver el acceso" kind="secondary" busy={update.isPending} onPress={() => change({ status: 'active' })} />
            )}
          </Card>
        </Section>
      )}
      {member.status === 'pending' && (
        <Button title="Rechazar alta" kind="danger" busy={update.isPending} onPress={() => change({ status: 'blocked' })} />
      )}
    </>
  );
}

function MembershipActions({ id, paid, endsOn }: { id: string; paid: boolean; endsOn: string }) {
  const update = useAction(api.updateMembership);
  const remove = useAction(api.deleteMembership);
  const [editing, setEditing] = useState(false);
  const [end, setEnd] = useState(shortDate(endsOn));
  const date = parseDate(end);
  return (
    <>
      <ErrorNotice error={update.error ?? remove.error} />
      {editing && (
        <View style={{ gap: 10 }}>
          <Field label="Termina el (día/mes/año)" value={end} onChangeText={setEnd} />
          <Button small title="Guardar fecha" disabled={!date} busy={update.isPending}
            onPress={() => update.mutate({ id, ends_on: date! }, { onSuccess: () => setEditing(false) })} />
        </View>
      )}
      <View style={styles.wrap}>
        <Button small kind={paid ? 'plain' : 'primary'} title={paid ? 'Marcar sin pagar' : 'Marcar como pagada'}
          busy={update.isPending} onPress={() => update.mutate({ id, paid: !paid })} />
        {!editing && <Button small kind="plain" title="Cambiar fecha" onPress={() => setEditing(true)} />}
        <Button small kind="plain" title="Borrar" onPress={() => confirm('¿Borrar esta tarifa?',
          'Solo se puede si no se ha usado para reservar. Si ya se usó, cambia la fecha de fin.', 'Borrar', () => remove.mutate(id))} />
      </View>
    </>
  );
}

function AssignPlan({ member, lastDay }: { member: string; lastDay?: string }) {
  const plans = usePlans();
  const now = today(useSettings().timezone);
  const [plan, setPlan] = useState<string | null>(null);
  // Si renueva, empieza al día siguiente de la anterior.
  const [start, setStart] = useState(shortDate(lastDay && lastDay >= now ? addDays(lastDay, 1) : now));
  const [paid, setPaid] = useState(true);
  const assign = useAction(api.assignMembership);
  const date = parseDate(start);
  return (
    <Section title={lastDay ? 'Renovar o añadir tarifa' : 'Asignar tarifa'}>
      <Card>
        <QueryState query={plans} empty="Primero crea una tarifa en Gestión, «Tarifas»." />
        {!!plans.data?.length && (
          <>
            <Choice label="Tarifa" value={plan} onChange={setPlan}
              options={plans.data.map((p) => ({ value: p.id as string | null, label: `${p.name} · ${money(p.price_cents)}` }))} />
            <Field label="Empieza el (día/mes/año)" value={start} onChangeText={setStart} />
            <Choice label="Pago" value={paid} onChange={setPaid}
              options={[{ value: true, label: 'Ya ha pagado' }, { value: false, label: 'Pendiente' }]} />
            <ErrorNotice error={assign.error} />
            <Button title="Asignar tarifa" busy={assign.isPending} disabled={!plan || !date}
              onPress={() => assign.mutate({ p_profile: member, p_plan: plan!, p_starts_on: date!, p_paid: paid })} />
          </>
        )}
      </Card>
    </Section>
  );
}
