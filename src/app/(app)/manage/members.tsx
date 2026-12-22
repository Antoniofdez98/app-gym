import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Card, Choice, Field, QueryState, Screen, styles, Tag, Txt } from '@/components/ui';
import { money, shortDate } from '@/lib/format';
import { useMembers, usePastPayments, type MemberFilter } from '@/lib/queries';
import { useColors } from '@/theme';

type Filter = MemberFilter | 'deleted';

export default function Members() {
  const params = useLocalSearchParams<{ filter?: Filter }>();
  const [filter, setFilter] = useState<Filter>(params.filter ?? 'active');
  const [search, setSearch] = useState('');
  const colors = useColors();
  const members = useMembers(filter === 'deleted' ? 'active' : filter, search, filter !== 'deleted');
  const shown = filter === 'deleted' ? undefined : members.data;

  return (
    <Screen onRefresh={members.refetch}>
      {filter !== 'deleted' && <Field label="Buscar por nombre o correo" value={search} onChangeText={setSearch} autoCapitalize="none" />}
      <Choice label="Mostrar" value={filter} onChange={setFilter} options={[
        { value: 'active', label: 'Activos' }, { value: 'pending', label: 'Por aceptar' },
        { value: 'none', label: 'Sin tarifa' }, { value: 'blocked', label: 'Bloqueados' }, { value: 'deleted', label: 'Cuentas borradas' },
      ]} />
      {filter === 'deleted' ? <PastPayments /> : <QueryState query={members} />}
      {shown?.length === 0 && <Txt tone="muted">No hay nadie en esta lista.</Txt>}
      <View style={{ gap: 8 }}>
        {shown?.map((m) => (
            <Pressable key={m.id} accessibilityRole="link"
              onPress={() => router.push({ pathname: '/manage/member/[id]', params: { id: m.id } })}
              style={({ pressed }) => [styles.card, styles.between, { backgroundColor: colors.surface }, pressed && { opacity: 0.6 }]}>
              <View style={{ flex: 1 }}>
                <Txt variant="strong">{m.full_name}</Txt>
                <Txt variant="small" tone="muted">{m.plan_ends_on ? `${m.plan_name}, hasta el ${shortDate(m.plan_ends_on)}` : m.email}</Txt>
              </View>
              {m.unpaid && <Tag tone="warning">Debe</Tag>}
              {m.role !== 'athlete' && <Tag tone="primary">{m.role === 'admin' ? 'Admin' : 'Coach'}</Tag>}
            </Pressable>
        ))}
      </View>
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
      {payments.data?.map((p) => (
        <Card key={p.id}>
          <View style={styles.between}>
            <View style={{ flex: 1 }}>
              <Txt variant="strong">{p.plan_name}</Txt>
              <Txt variant="small" tone="muted">{`Del ${shortDate(p.starts_on)} al ${shortDate(p.ends_on)}`}</Txt>
            </View>
            <Txt variant="heading">{money(p.price_cents)}</Txt>
          </View>
        </Card>
      ))}
    </>
  );
}
