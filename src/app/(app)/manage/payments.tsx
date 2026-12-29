import { router } from 'expo-router';
import { Linking } from 'react-native';

import { GymPayments } from '@/components/payments';
import { Toggles } from '@/components/toggles';
import { Button, Card, Columns, Empty, ErrorNotice, Notice, QueryState, Screen, Section, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { money } from '@/lib/format';
import { billing, isNotReady, usePaymentAccount } from '@/lib/payments';
import { useAction, usePlans } from '@/lib/queries';

export default function Payments() {
  const account = usePaymentAccount();
  if (isNotReady(account.error)) {
    return (
      <Screen sub title="Cobros online" onRefresh={account.refetch}>
        <Empty action={<Button small title="Ver los socios" onPress={() => router.push('/manage/members')} />}>
          Cobrar en la app todavía no está disponible: lo estamos preparando. Mientras tanto, apunta en la ficha de cada socio si ha pagado en efectivo, por TPV o por transferencia.
        </Empty>
      </Screen>
    );
  }
  return (
    <Screen sub title="Cobros online" columns onRefresh={account.refetch}>
      <Columns
        asideFirst
        main={<Section title="Últimos pagos"><GymPayments /></Section>}
        aside={(
          <>
            <Section title="Cuenta de cobro">
              <QueryState query={account} />
              {account.data && <Account {...account.data} />}
            </Section>
            <OnlinePlans />
          </>
        )} />
    </Screen>
  );
}

function Account({ connected, ready }: { connected: boolean; ready: boolean }) {
  const gym = useGym();
  const connect = useAction(billing.connect);
  if (ready) {
    return (
      <Card>
        <Notice tone="success">Tus socios ya pueden pagar en la app.</Notice>
        <Txt>El dinero llega a tu cuenta de Stripe, que lo pasa a tu banco. Desde su panel devuelves pagos y ves las comisiones.</Txt>
        <Button kind="secondary" title="Abrir el panel de Stripe" onPress={() => Linking.openURL('https://dashboard.stripe.com')} />
      </Card>
    );
  }
  return (
    <Card>
      <Txt>
        {connected ? 'Falta terminar el alta en Stripe, o Stripe está revisando los datos. Hasta entonces no se puede cobrar.'
          : 'Tus socios pueden pagar su tarifa en la app, y las mensualidades se cobran solas. Es opcional: puedes seguir cobrando en mano y activar la tarifa tú.'}
      </Txt>
      {!connected && <Txt tone="muted">Los cobros los hace Stripe, en una cuenta a tu nombre. Te pedirá los datos del negocio y tu cuenta del banco, y te descuenta su comisión de cada pago.</Txt>}
      <ErrorNotice error={connect.error} />
      <Button title={connected ? 'Seguir con el alta' : 'Conectar con Stripe'} busy={connect.isPending} onPress={() => connect.mutate(gym.id)} />
    </Card>
  );
}

function OnlinePlans() {
  const plans = usePlans();
  const save = useAction(billing.setPlanOnline);
  if (!plans.data?.length) return null;
  const online = plans.data.filter((p) => p.online).map((p) => p.id);
  return (
    <Section title="Tarifas a la venta">
      <Toggles label="Las que cada socio puede contratar en la app" value={online}
        options={plans.data.map((p) => ({ value: p.id, label: `${p.name}, ${money(p.price_cents)}` }))}
        hint="Las demás solo las asignas tú, desde la ficha del socio."
        onChange={(next) => {
          const changed = plans.data.find((p) => p.online !== next.includes(p.id))!;
          save.mutate({ id: changed.id, online: !changed.online });
        }} />
      <ErrorNotice error={save.error} />
    </Section>
  );
}
