import { useState } from 'react';
import { View } from 'react-native';

import { Check } from '@/components/icons';
import { Button, confirm, Empty, ErrorNotice, List, Option, QueryState, Screen, Section, styles, toast, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { compactDate, money, plural, today, type Day } from '@/lib/format';
import { api, useAction, useRenewals } from '@/lib/queries';
import { useColors } from '@/theme';

type Renewal = NonNullable<ReturnType<typeof useRenewals>['data']>[number];

export default function Renew() {
  const gym = useGym();
  const now = today(gym.timezone);
  const renewals = useRenewals();
  const renew = useAction(api.renewMemberships);
  /** Lo cambiado a mano. Si no se toca, se renueva a quien aún la tiene en marcha. */
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const all = renewals.data ?? [];
  const isOn = (r: Renewal) => picked[r.profile_id] ?? r.ended_on >= now;
  const chosen = all.filter(isOn);
  const total = chosen.reduce((sum, r) => sum + r.price_cents, 0);
  const set = (rows: Renewal[], on: boolean) => setPicked({ ...picked, ...Object.fromEntries(rows.map((r) => [r.profile_id, on])) });
  const count = plural(chosen.length, 'tarifa', 'tarifas');
  const save = () => renew.mutate({ gym: gym.id, profiles: chosen.map((r) => r.profile_id) }, {
    onSuccess: (n) => {
      setPicked({});
      toast(n === 1 ? '1 tarifa renovada' : `${n} tarifas renovadas`);
    },
  });

  return (
    <Screen sub title="Renovar tarifas" onRefresh={renewals.refetch}
      footer={all.length > 0 && (
        <>
          <ErrorNotice error={renew.error} />
          <Button title={chosen.length ? `Renovar ${count} (${money(total)})` : 'Renovar'} busy={renew.isPending} needs={{ 'marcar a alguien': chosen.length > 0 }}
            onPress={() => confirm(`¿Renovar ${count}?`, 'Quedarán pendientes de pago hasta que lo anotes en la ficha de cada socio.', 'Renovar', save)} />
        </>
      )}>
      <Txt tone="muted">
        Mensualidades que acaban en 10 días o menos. La nueva empieza al día siguiente, con el precio y las condiciones de hoy.
        No salen las cuotas que se cobran solas por la app.
      </Txt>
      <QueryState query={renewals} />
      {renewals.data?.length === 0 && <Empty>No hay ninguna mensualidad que renovar ahora.</Empty>}
      <Group title="Están acabando" rows={all.filter((r) => r.ended_on >= now)} isOn={isOn} set={set} now={now} />
      <Group title="Acabaron hace menos de un mes" detail="Marca a quien siga viniendo. Su tarifa empezará hoy; las de mes natural acaban a final de mes."
        rows={all.filter((r) => r.ended_on < now)} isOn={isOn} set={set} now={now} />
    </Screen>
  );
}

function Group({ title, detail, rows, isOn, set, now }: {
  title: string; detail?: string; rows: Renewal[]; isOn: (r: Renewal) => boolean; set: (rows: Renewal[], on: boolean) => void; now: Day;
}) {
  const colors = useColors();
  if (!rows.length) return null;
  const every = rows.every(isOn);
  return (
    <Section title={title} action={rows.length > 1 && (
      <Button small kind="plain" title={every ? 'Quitar todos' : 'Marcar todos'} label={`${every ? 'Quitar' : 'Marcar'} todos: ${title}`} onPress={() => set(rows, !every)} />
    )}>
      {!!detail && <Txt variant="small" tone="muted">{detail}</Txt>}
      <List>
        {rows.map((r) => {
          const on = isOn(r);
          const text = `${r.plan_name}, ${money(r.price_cents)}. ${r.ended_on < now ? 'Acabó' : 'Acaba'} el ${compactDate(r.ended_on, now)}.`;
          return (
            <Option key={r.profile_id} role="checkbox" checked={on} label={`${r.full_name}. ${text}${r.unpaid ? ' La anterior está sin pagar.' : ''}`}
              onPress={() => set([r], !on)} style={styles.item}>
              <View style={{
                width: 24, height: 24, borderRadius: 7, borderWidth: on ? 1 : 2, alignItems: 'center', justifyContent: 'center',
                borderColor: on ? colors.primaryEdge : colors.outline, backgroundColor: on ? colors.primary : colors.background,
              }}>
                {on && <Check color={colors.onPrimary} size={17} />}
              </View>
              <View style={{ flex: 1, paddingVertical: 11 }}>
                <Txt variant="strong">{r.full_name}</Txt>
                <Txt variant="small" tone="muted">{text}</Txt>
                {r.unpaid && <Txt variant="small" tone="warning">La anterior está sin pagar</Txt>}
              </View>
            </Option>
          );
        })}
      </List>
    </Section>
  );
}
