import { View } from 'react-native';

import { RefreshCw } from '@/components/icons';
import { PlatformScreen } from '@/components/platform-screen';
import { Button, Card, Columns, Empty, ErrorNotice, List, Notice, QueryState, Row, Section, styles, Tag, toast, Txt } from '@/components/ui';
import { compactDate, plural, today } from '@/lib/format';
import { ago, DATABASE_LIMIT, jobName, megabytes, percent, problems, uptime, type DayChecks, type PlatformStatus } from '@/lib/platform';
import { api, useAction, usePlatformStatus, usePlatformUsage, type GymUsage } from '@/lib/queries';
import { appVersion } from '@/lib/report';
import { useColors } from '@/theme';

/** Cómo va la app, para quien lleva la plataforma. Se refresca sola cada minuto. */
export default function Panel() {
  const status = usePlatformStatus();
  const usage = usePlatformUsage();
  const refresh = () => Promise.all([status.refetch(), usage.refetch()]);
  const broken = !!status.data && (status.data.status.errors.length > 0 || status.data.status.jobs.length > 0);
  return (
    <PlatformScreen title="Estado de la app" columns onRefresh={refresh}
      action={<Button small kind="secondary" icon={RefreshCw} title="Actualizar" busy={status.isFetching} onPress={refresh} />}>
      {/* Con datos de hace un rato en pantalla, hay que decir que ahora no llegan. */}
      {status.data && <ErrorNotice error={status.error} />}
      <QueryState query={status} />
      {status.data && <Problems status={status.data.status} />}
      <Columns asideFirst
        main={(
          <>
            {broken && <Errors status={status.data!.status} />}
            <Section title="Uso por centro">
              <QueryState query={usage} empty="Todavía no hay ningún centro dado de alta." />
              {usage.data?.map((g) => <Usage key={g.gym_id} gym={g} />)}
            </Section>
            {status.data && !broken && <Errors status={status.data.status} />}
          </>
        )}
        aside={status.data && <Service status={status.data.status} ms={status.data.ms} />} />
    </PlatformScreen>
  );
}

function Problems({ status }: { status: PlatformStatus }) {
  const found = problems(status);
  if (!found.length) return <Notice tone="success">Todo funciona.</Notice>;
  return <View style={{ gap: 8 }}>{found.map((p) => <Notice key={p.text} tone={p.tone}>{p.text}</Notice>)}</View>;
}

function Service({ status, ms }: { status: PlatformStatus; ms: number }) {
  const { web, push, accounts, payments, alerts, backup, database } = status;
  const test = useAction(api.testAlert);
  return (
    <>
      <Section title="Servicio">
        <List>
          <Row title="Web" detail={web ? `Comprobada ${ago(web.at)}` : 'Aún no se ha comprobado'}
            right={web && <Tag tone={web.ok ? 'success' : 'danger'}>{web.ok ? 'Responde' : 'No responde'}</Tag>} />
          <Row title="Servidor" detail={`Ha contestado en ${ms} ms`} right={<Tag tone="success">Responde</Tag>} />
          <Row title="Base de datos" detail={`${megabytes(database.bytes)} de ${megabytes(DATABASE_LIMIT)} del plan gratuito`} />
          <Row title="Copia de seguridad" detail={backup ? `La última, ${ago(backup.at)}` : 'Todavía ninguna'} />
          <Row title="Cobros" detail={payments.gyms ? [
            `${plural(payments.gyms, 'centro cobra', 'centros cobran')} en la app`,
            plural(payments.subscriptions, 'cuota activa', 'cuotas activas'),
            payments.processing && plural(payments.processing, 'pago en curso', 'pagos en curso'),
          ].filter(Boolean).join(', ') : 'Ningún centro cobra todavía en la app'}
            right={payments.late + payments.stale > 0 && <Tag tone="danger">A medias</Tag>} />
          <Row title="Avisos al móvil" detail={`${plural(push.devices, 'móvil apuntado', 'móviles apuntados')}, ${plural(push.waiting, 'aviso', 'avisos')} por salir`} />
          <Row title="Cuentas" detail={[
            `${plural(accounts.total, 'cuenta', 'cuentas')}, ${accounts.week} de esta semana`,
            accounts.unconfirmed && `${accounts.unconfirmed} sin confirmar el correo`,
          ].filter(Boolean).join('. ')} />
          {/* Si algo falla, el servidor escribe a quien lleva la plataforma. La prueba sale por el mismo camino. */}
          <Row title="Avisos por correo" detail={alerts.on ? [
            alerts.last_at ? `El último, ${ago(alerts.last_at)}` : 'Todavía ninguno',
            alerts.waiting && `${plural(alerts.waiting, 'correo', 'correos')} por salir`,
          ].filter(Boolean).join('. ') : 'Sin activar en este servidor'}
            right={alerts.on && (
              <View style={[styles.row, { gap: 8 }]}>
                {alerts.stuck > 0 && <Tag tone="danger">Atascado</Tag>}
                <Button small kind="secondary" title="Probar" label="Mandar un correo de prueba" busy={test.isPending}
                  onPress={() => test.mutate(undefined, { onSuccess: () => toast('Correo de prueba en camino') })} />
              </View>
            )} />
        </List>
        {/* Justo debajo de su fila, para que al salir no mueva el botón que se acaba de pulsar. */}
        <ErrorNotice error={test.error} />
      </Section>
      <Uptime days={status.days} />
      <Section title="Versión">
        <List>
          <Row title="App" detail={appVersion} />
          <Row title="Base de datos" detail={database.migration} />
        </List>
      </Section>
    </>
  );
}

function Uptime({ days }: { days: DayChecks[] }) {
  const colors = useColors();
  const total = uptime(days);
  if (total === null) return null;
  const now = today('Europe/Madrid');
  const bad = days.filter((d) => uptime([d])! < 1);
  return (
    <Section title="Disponibilidad">
      <Card>
        <View>
          <Txt variant="title" accessibilityRole="text">{percent(total)}</Txt>
          <Txt variant="small" tone="muted">{days.length === 1 ? 'Hoy' : `En los últimos ${days.length} días`}</Txt>
        </View>
        <View aria-hidden style={{ flexDirection: 'row', gap: 2 }}>
          {days.map((d) => (
            <View key={d.day} style={{
              flex: 1, maxWidth: 24, height: 28, borderRadius: 4,
              backgroundColor: uptime([d])! < 0.95 ? colors.danger : uptime([d])! < 1 ? colors.warning : colors.success,
            }} />
          ))}
        </View>
        {bad.length === 0 ? <Txt variant="small">Sin cortes.</Txt> : bad.map((d) => (
          <Txt key={d.day} variant="small">
            {`${compactDate(d.day, now)}: ${percent(uptime([d])!)}. ${[
              d.done > d.ok && `La web falló ${plural(d.done - d.ok, 'vez', 'veces')}.`,
              d.done < d.expected && `Faltan ${plural(d.expected - d.done, 'comprobación', 'comprobaciones')} del servidor.`,
            ].filter(Boolean).join(' ')}`}
          </Txt>
        ))}
      </Card>
      <Txt variant="small" tone="muted">Se comprueba cada 10 minutos.</Txt>
    </Section>
  );
}

const PLATFORMS = { web: 'Web', android: 'Android', ios: 'iPhone' };

function Errors({ status: { errors, jobs } }: { status: PlatformStatus }) {
  const clear = useAction(api.clearError);
  return (
    <Section title="Fallos">
      <ErrorNotice error={clear.error} />
      {!errors.length && !jobs.length && <Empty>Ningún fallo. Aquí sale lo que se rompe en la app y en las tareas del servidor.</Empty>}
      {jobs.map((j) => (
        <Card key={j.name}>
          <View style={styles.between}>
            <Txt variant="strong" style={{ flexShrink: 1 }}>{`Tarea del servidor: ${jobName(j.name)}`}</Txt>
            <Tag tone={j.failing ? 'danger' : 'success'}>{j.failing ? 'Falla' : 'Recuperada'}</Tag>
          </View>
          {!!j.message && <Txt variant="small" selectable>{j.message}</Txt>}
          <Txt variant="small" tone="muted">{`${plural(j.failed, 'vez', 'veces')} en 7 días, la última ${ago(j.last_at)}`}</Txt>
        </Card>
      ))}
      {errors.map((e) => (
        <Card key={e.id}>
          <Txt variant="strong" selectable>{e.message}</Txt>
          <View style={styles.between}>
            <Txt variant="small" tone="muted" style={{ flexShrink: 1 }}>
              {`${PLATFORMS[e.platform]} ${e.version}, en ${e.screen}. ${plural(e.times, 'vez', 'veces')}, la última ${ago(e.last_at)}`}
            </Txt>
            <Button small kind="secondary" title="Resuelto" label={`Marcar como resuelto: ${e.message}`}
              busy={clear.isPending && clear.variables === e.id} onPress={() => clear.mutate(e.id)} />
          </View>
        </Card>
      ))}
    </Section>
  );
}

function Usage({ gym }: { gym: GymUsage }) {
  return (
    <Card>
      <View style={styles.between}>
        <Txt variant="heading" style={{ flexShrink: 1 }}>{gym.name}</Txt>
        {!gym.active && <Tag tone="danger">Cerrado</Tag>}
      </View>
      <View style={[styles.wrap, { gap: 20 }]}>
        <Figure value={gym.members} label="socios activos" />
        <Figure value={gym.training} label="han venido en 7 días" />
        <Figure value={gym.new_members} label="altas en 30 días" />
        <Figure value={gym.classes_ahead} label="clases en los próximos 7 días" />
      </View>
      <Weeks weeks={gym.weeks} />
      <Txt variant="small" tone="muted">
        {[
          gym.last_activity ? `Última reserva ${ago(gym.last_activity)}.` : 'Todavía no hay reservas.',
          gym.pending > 0 && `${plural(gym.pending, 'alta', 'altas')} por aceptar.`,
          `${plural(gym.results, 'resultado', 'resultados')} de entrenamientos en 7 días.`,
        ].filter(Boolean).join(' ')}
      </Txt>
    </Card>
  );
}

function Figure({ value, label }: { value: number; label: string }) {
  return (
    <View style={{ minWidth: 88, maxWidth: 130 }}>
      <Txt variant="title" accessibilityRole="text">{value}</Txt>
      <Txt variant="small" tone="muted">{label}</Txt>
    </View>
  );
}

const HEIGHT = 56;

/** Las visitas de cada semana. La última son los siete días hasta hoy. */
function Weeks({ weeks }: { weeks: number[] }) {
  const colors = useColors();
  const top = Math.max(...weeks);
  if (!top) return null;
  return (
    <View style={{ gap: 6 }}>
      <Txt variant="small">Visitas por semana</Txt>
      <View accessible accessibilityRole="image" accessibilityLabel={`Visitas por semana, de la más antigua a la última: ${weeks.join(', ')}`}
        style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 6, maxWidth: 420 }}>
        {weeks.map((n, i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', gap: 3 }}>
            <Txt variant="small" tone={i === weeks.length - 1 ? 'text' : 'muted'}>{n}</Txt>
            <View style={{
              width: '100%', maxWidth: 32, height: Math.max(2, (n / top) * HEIGHT), borderTopLeftRadius: 4, borderTopRightRadius: 4,
              backgroundColor: i === weeks.length - 1 ? colors.primary : colors.outline,
            }} />
          </View>
        ))}
      </View>
      <View style={[styles.between, { maxWidth: 420 }]}>
        <Txt variant="small" tone="muted">Hace 8 semanas</Txt>
        <Txt variant="small" tone="muted">Últimos 7 días</Txt>
      </View>
    </View>
  );
}
