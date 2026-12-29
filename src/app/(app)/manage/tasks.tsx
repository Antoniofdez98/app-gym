import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';

import { Button, Empty, List, QueryState, Row, Screen, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { plural, today, whenText } from '@/lib/format';
import { usePendingTasks } from '@/lib/queries';

const PAGE = 50;

/** La lista de un asunto de «Por atender»: a quién falta por cobrar o a quién se le acaba la tarifa. */
export default function Tasks() {
  const ending = useLocalSearchParams<{ kind?: string }>().kind === 'ending';
  const now = today(useGym().timezone);
  const tasks = usePendingTasks();
  const [limit, setLimit] = useState(PAGE);
  const rows = tasks.data?.filter((t) => t.kind === (ending ? 'ending' : 'unpaid')) ?? [];
  // Lo primero que se acaba, arriba. Lo demás ya viene por nombre.
  if (ending) rows.sort((a, b) => a.ends_on.localeCompare(b.ends_on));

  return (
    <Screen sub title={ending ? 'Tarifas que acaban' : 'Pagos pendientes'} onRefresh={tasks.refetch}
      footer={ending && rows.length > 0 && <Button title="Renovar varias a la vez" onPress={() => router.push('/manage/renew')} />}>
      <Txt tone="muted">
        {ending ? 'Las que terminan en los próximos siete días. Para renovar solo una, abre la ficha.' : 'Abre la ficha de cada socio para apuntar cómo ha pagado.'}
      </Txt>
      <QueryState query={tasks} />
      {tasks.data && !rows.length && <Empty>{ending ? 'Ninguna tarifa acaba esta semana.' : 'Nadie tiene pagos pendientes.'}</Empty>}
      {rows.length > 0 && (
        <>
          <Txt variant="heading">{ending ? plural(rows.length, 'tarifa', 'tarifas') : plural(rows.length, 'socio', 'socios')}</Txt>
          <List>
            {rows.slice(0, limit).map((t) => (
              <Row key={t.profile_id} href={{ pathname: '/manage/member/[id]', params: { id: t.profile_id } }}
                title={t.full_name} detail={ending ? `Termina ${whenText(t.ends_on, now)}` : undefined} />
            ))}
          </List>
        </>
      )}
      {rows.length > limit && <Button kind="secondary" title="Ver más" onPress={() => setLimit(limit + PAGE)} />}
    </Screen>
  );
}
