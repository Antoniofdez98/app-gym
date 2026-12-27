import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { NeedsContract } from '@/components/contract';
import { InviteMember } from '@/components/invite-member';
import { ShareCode } from '@/components/share-code';
import { Avatar, Button, Choice, Disclosure, Empty, Field, List, QueryState, Row, Screen, Tag, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { compactDate, money, plural, shortDate, today } from '@/lib/format';
import { useMemberCount, useMembers, usePastPayments, type MemberFilter } from '@/lib/queries';

type Filter = MemberFilter | 'deleted';

export default function Members() {
  const params = useLocalSearchParams<{ filter?: Filter }>();
  const [filter, setFilter] = useState<Filter>(params.filter ?? 'active');
  const [search, setSearch] = useState('');
  const gym = useGym();
  const now = today(gym.timezone);
  // Con el box recién creado solo está quien lo administra: lo siguiente es invitar.
  const alone = useMembers('active', '').data?.length === 1;
  const count = useMemberCount().data;
  const members = useMembers(filter === 'deleted' ? 'active' : filter, search, filter !== 'deleted');
  const shown = filter === 'deleted' ? undefined : members.data;

  return (
    <Screen sub title="Socios" onRefresh={members.refetch}
      action={<Button small kind="secondary" title="Importar" label="Importar socios de otro programa" onPress={() => router.push('/manage/import')} />}>
      <NeedsContract>
        <InviteMember />
        <Disclosure key={String(alone)} title="Invitar a socios" detail="Un enlace para todos. Tendrás que aceptar cada alta" startOpen={alone}>
          <ShareCode gym={gym} />
        </Disclosure>
      </NeedsContract>
      <View style={{ gap: 14 }}>
        {filter !== 'deleted' && (
          <Field label="Buscar por nombre o correo" value={search} onChangeText={setSearch} autoCapitalize="none" autoCorrect={false} />
        )}
        <Choice label="Mostrar" hideLabel value={filter} onChange={setFilter} options={[
          { value: 'active', label: 'Activos' }, { value: 'pending', label: 'Por aceptar' },
          { value: 'none', label: 'Sin tarifa' }, { value: 'blocked', label: 'Bloqueados' }, { value: 'deleted', label: 'Cuentas borradas' },
        ]} />
      </View>
      {filter === 'active' && !search.trim() && count != null && (
        <View>
          <Txt variant="heading">{plural(count, 'socio activo', 'socios activos')}</Txt>
          <Txt variant="small" tone="muted">Sin contar administración ni entrenadores.</Txt>
        </View>
      )}
      {filter === 'deleted' ? <PastPayments /> : <QueryState query={members} />}
      {shown?.length === 0 && (
        <Empty>{search.trim() ? 'Nadie coincide con esa búsqueda.' : 'No hay nadie en esta lista.'}</Empty>
      )}
      {!!shown?.length && (
        <List>
          {shown.map((m) => (
            <Row key={m.id} href={{ pathname: '/manage/member/[id]', params: { id: m.id } }} left={<Avatar name={m.full_name} photo={m.photo} />}
              title={m.full_name} detail={m.plan_ends_on ? `${m.plan_name}, hasta el ${compactDate(m.plan_ends_on, now)}` : m.email ?? undefined}
              right={(
                <>
                  {m.unpaid && <Tag tone="warning">Debe</Tag>}
                  {m.role !== 'athlete' && <Tag tone="primary">{m.role === 'admin' ? 'Admin' : 'Coach'}</Tag>}
                </>
              )} />
          ))}
        </List>
      )}
      {shown && members.hasNextPage && (
        <Button kind="secondary" title="Ver más" busy={members.isFetchingNextPage} onPress={() => members.fetchNextPage()} />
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
