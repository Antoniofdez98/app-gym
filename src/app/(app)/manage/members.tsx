import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Avatar, Choice, Empty, Field, List, QueryState, Row, Screen, Tag, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { compactDate, money, shortDate, today } from '@/lib/format';
import { useMembers, usePastPayments, type MemberRow } from '@/lib/queries';

type Filter = 'active' | 'pending' | 'none' | 'blocked' | 'deleted';

export default function Members() {
  const params = useLocalSearchParams<{ filter?: Filter }>();
  const [filter, setFilter] = useState<Filter>(params.filter ?? 'active');
  const [search, setSearch] = useState('');
  const members = useMembers();
  const now = today(useGym().timezone);

  const current = (m: MemberRow) => m.memberships.find((x) => x.starts_on <= now && x.ends_on >= now);
  const text = search.trim().toLowerCase();
  const shown = members.data?.filter((m) =>
    (filter === 'none' ? m.status === 'active' && m.role === 'athlete' && !current(m) : m.status === filter)
    && (m.full_name.toLowerCase().includes(text) || m.email.toLowerCase().includes(text)));

  return (
    <Screen sub title="Socios" onRefresh={members.refetch}>
      <View style={{ gap: 14 }}>
        {filter !== 'deleted' && (
          <Field label="Buscar" value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false} placeholder="Nombre o correo" />
        )}
        <Choice label="Mostrar" hideLabel value={filter} onChange={setFilter} options={[
          { value: 'active', label: 'Activos' }, { value: 'pending', label: 'Por aceptar' },
          { value: 'none', label: 'Sin tarifa' }, { value: 'blocked', label: 'Bloqueados' }, { value: 'deleted', label: 'Cuentas borradas' },
        ]} />
      </View>
      {filter === 'deleted' ? <PastPayments /> : <QueryState query={members} />}
      {filter !== 'deleted' && shown?.length === 0 && (
        <Empty>{text ? 'Nadie coincide con esa búsqueda.' : 'No hay nadie en esta lista.'}</Empty>
      )}
      {!!shown?.length && (
        <List>
          {shown.map((m) => {
            const plan = current(m);
            return (
              <Row key={m.id} href={{ pathname: '/manage/member/[id]', params: { id: m.id } }} left={<Avatar name={m.full_name} />}
                title={m.full_name} detail={plan ? `${plan.plan_name}, hasta el ${compactDate(plan.ends_on, now)}` : m.email}
                right={(
                  <>
                    {m.memberships.some((x) => !x.paid) && <Tag tone="warning">Debe</Tag>}
                    {m.role !== 'athlete' && <Tag tone="primary">{m.role === 'admin' ? 'Admin' : 'Coach'}</Tag>}
                  </>
                )} />
            );
          })}
        </List>
      )}
    </Screen>
  );
}

/** De quien borró su cuenta solo quedan los cobros, para que cuadren las cuentas del box. */
function PastPayments() {
  const payments = usePastPayments();
  return (
    <>
      <Txt tone="muted">Tarifas que pagó gente que ya ha borrado su cuenta. No se guarda de quién eran.</Txt>
      <QueryState query={payments} empty="No hay ninguna." />
      {!!payments.data?.length && (
        <List>
          {payments.data.map((p) => (
            <Row key={p.id} title={p.plan_name} detail={`Del ${shortDate(p.starts_on)} al ${shortDate(p.ends_on)}`}
              right={<Txt variant="heading" accessibilityRole="text">{money(p.price_cents)}</Txt>} />
          ))}
        </List>
      )}
    </>
  );
}
