import { View } from 'react-native';

import { useAuth, useGym } from '@/lib/auth';
import { addDays, compactDate, longDay, money, planClasses, plural, shortDate, today } from '@/lib/format';
import { billing, usePayments, useSubscriptions, type Payment } from '@/lib/payments';
import { useAction, usePlanIncludes, usePlans, type Membership } from '@/lib/queries';

import { Button, Card, confirm, Disclosure, ErrorNotice, List, QueryState, Row, styles, Tag, toast, Txt } from './ui';

export const PAID_WITH: Record<string, string> = { cash: 'en efectivo', terminal: 'por TPV', transfer: 'por transferencia', online: 'en la app' };
const METHODS: Record<string, string> = { card: 'Tarjeta', sepa_debit: 'Domiciliación', bizum: 'Bizum', link: 'Link' };
const STATES: Record<string, { text: string; tone: 'success' | 'warning' | 'danger' | 'primary' }> = {
  processing: { text: 'En curso', tone: 'primary' },
  paid: { text: 'Cobrado', tone: 'success' },
  failed: { text: 'Rechazado', tone: 'danger' },
  refunded: { text: 'Devuelto', tone: 'primary' },
  disputed: { text: 'Reclamado al banco', tone: 'danger' },
  // El gimnasio desconectó su cuenta de Stripe con el pago en curso.
  unknown: { text: 'Sin confirmar', tone: 'warning' },
};

/** Qué pasa con el pago de una tarifa. */
export function membershipState(m: Membership): { text: string; tone: 'success' | 'warning' | 'danger' | 'primary' } {
  if (m.paid) return { text: 'Pagada', tone: 'success' };
  if (m.renews) return { text: 'Se cobrará sola', tone: 'primary' };
  if (m.online_status === 'processing') return { text: 'Pago en curso', tone: 'primary' };
  if (m.online_status === 'refunded') return { text: 'Pago devuelto', tone: 'primary' };
  if (m.online_status === 'unknown') return { text: 'Pago sin confirmar', tone: 'warning' };
  if (m.online_status === 'failed') return { text: 'Pago rechazado', tone: 'danger' };
  return { text: 'Pendiente de pago', tone: 'warning' };
}

/** Pagar en la app una tarifa que el gimnasio asignó sin cobrar. */
export function PayMembership({ membership: m }: { membership: Membership }) {
  const { online_payments: online } = useGym();
  const pay = useAction(billing.payMembership);
  if (!online || m.paid || m.renews || m.subscription_id || ['processing', 'refunded', 'unknown'].includes(m.online_status ?? '')) return null;
  return (
    <>
      <ErrorNotice error={pay.error} />
      <Button title={`Pagar ${money(m.price_cents)}`} busy={pay.isPending} onPress={() => pay.mutate(m.id)} />
    </>
  );
}

/** Las cuotas que se cobran solas. Las ve su dueño y, en la ficha del socio, la administración. */
export function Subscriptions({ profile }: { profile: string }) {
  const own = useAuth().profile?.id === profile;
  const subscriptions = useSubscriptions(profile);
  const cancel = useAction(billing.cancel);
  const card = useAction(billing.changeCard);
  return subscriptions.data?.map((s) => {
    const late = s.status === 'past_due';
    const day = shortDate(s.renews_on);
    return (
      <Card key={s.id}>
        <View style={styles.between}>
          <Txt variant="heading" style={{ flexShrink: 1 }}>Cuota automática</Txt>
          {late && <Tag tone="danger">Cobro rechazado</Tag>}
        </View>
        <Txt>
          {late ? `No se ha podido cobrar «${s.plan_name}». Se volverá a intentar en los próximos días.`
            : s.ending ? `«${s.plan_name}» no se renovará. Termina el ${day}.`
              : `«${s.plan_name}»: el próximo cobro, de ${money(s.price_cents)}, es el ${day}.`}
        </Txt>
        <ErrorNotice error={cancel.error ?? card.error} />
        <View style={styles.wrap}>
          {own && !s.ending && (
            <Button small kind={late ? 'primary' : 'secondary'} title="Cambiar forma de pago" busy={card.isPending} onPress={() => card.mutate(s.id)} />
          )}
          {s.ending ? (
            <Button small kind="secondary" title="Volver a renovar" busy={cancel.isPending}
              onPress={() => cancel.mutate({ subscription: s.id, undo: true }, { onSuccess: () => toast('Se renovará cada mes') })} />
          ) : (
            <Button small kind="plain" title="Cancelar cuota" busy={cancel.isPending} onPress={() => confirm('¿Cancelar la cuota?',
              late ? 'Se dejará de intentar el cobro, y la tarifa de este mes termina ya.'
                : `No se harán más cobros. Lo ya pagado vale hasta que acabe, y se cancelan las reservas desde el ${day}.`,
              'Cancelar cuota', () => cancel.mutate({ subscription: s.id }, { onSuccess: () => toast('Cuota cancelada') }))} />
          )}
        </View>
      </Card>
    );
  });
}

/** Contratar una tarifa desde Perfil, si el gimnasio cobra por la app. */
export function BuyPlan({ profile, memberships }: { profile: string; memberships: Membership[] }) {
  const gym = useGym();
  const now = today(gym.timezone);
  const plans = usePlans();
  const subscribed = !!useSubscriptions(profile).data?.some((s) => !s.ending);
  const buy = useAction(billing.buyPlan);
  const includes = usePlanIncludes();
  const offer = plans.data?.filter((p) => p.online) ?? [];
  if (!gym.online_payments || !offer.length) return null;

  const current = memberships.filter((m) => m.ends_on >= now);
  const until = current.filter((m) => m.kind === 'monthly').map((m) => m.ends_on).sort().at(-1);
  return (
    <Disclosure key={String(current.length > 0)} title="Contratar una tarifa" detail="Se paga en la página segura de Stripe" startOpen={!current.length}>
      <ErrorNotice error={buy.error} />
      <List>
        {offer.map((p) => {
          const monthly = p.kind === 'monthly';
          return (
            <Row key={p.id} title={p.name}
              detail={[`${planClasses(p)}${monthly ? ', se cobra cada mes' : ''}`, includes(p.class_type_ids)].filter(Boolean).join('. ')}
              right={monthly && subscribed ? <Txt variant="small" tone="muted">{money(p.price_cents)}</Txt> : (
                <Button small title={money(p.price_cents)} label={`Contratar ${p.name}, ${money(p.price_cents)}`} busy={buy.isPending && buy.variables === p.id}
                  disabled={buy.isPending} onPress={() => buy.mutate(p.id)} />
              )} />
          );
        })}
      </List>
      <Txt variant="small" tone="muted">
        {subscribed ? 'Ya tienes una cuota automática. Para cambiar de mensualidad, cancélala antes.'
          : `${until ? `Una mensualidad nueva empieza a cobrarse el ${shortDate(addDays(until, 1))}, cuando acaba la que tienes. ` : ''}Las mensualidades se cobran cada mes hasta que las canceles, desde aquí y cuando quieras. Le pagas a ${gym.name}.`}
      </Txt>
    </Disclosure>
  );
}

function PaymentRow({ payment: p, named }: { payment: Payment; named?: boolean }) {
  const { timezone } = useGym();
  const now = today(timezone);
  const day = today(timezone, new Date(p.created_at));
  const when = day >= now ? longDay(day, now) : compactDate(day, now);
  const state = STATES[p.status] ?? STATES.unknown;
  const partial = p.refunded_cents > 0 && p.status === 'paid';
  return (
    <Row title={named ? p.profiles?.full_name ?? 'Cuenta borrada' : p.plan_name}
      detail={[named && p.plan_name, named ? when.toLowerCase() : when, METHODS[p.method ?? ''], partial && `${money(p.refunded_cents)} devueltos`]
        .filter(Boolean).join(', ')}
      right={(
        <View style={{ alignItems: 'flex-end', gap: 4 }}>
          <Txt variant="strong">{money(p.amount_cents)}</Txt>
          <Tag tone={state.tone}>{state.text}</Tag>
        </View>
      )} />
  );
}

/** Los pagos por la app de una persona. Nada, si no ha hecho ninguno. */
export function PaymentHistory({ profile }: { profile: string }) {
  const payments = usePayments(profile);
  if (!payments.data?.length) return null;
  return (
    <Disclosure title="Pagos en la app" detail={plural(payments.data.length, 'pago', 'pagos')}>
      <List>{payments.data.map((p) => <PaymentRow key={p.id} payment={p} />)}</List>
    </Disclosure>
  );
}

export function GymPayments() {
  const payments = usePayments();
  return (
    <>
      <QueryState query={payments} empty="Aquí saldrán los pagos que hagan tus socios en la app." />
      {!!payments.data?.length && <List>{payments.data.map((p) => <PaymentRow key={p.id} payment={p} named />)}</List>}
    </>
  );
}
