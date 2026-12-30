import { router } from 'expo-router';
import { View } from 'react-native';

import { CalendarPlus, Clock, CreditCard, Dumbbell, Megaphone, NotebookPen, RefreshCw, Settings, Tag, UserMinus, Users } from '@/components/icons';
import { SetupGuide } from '@/components/setup-guide';
import { Button, Columns, Empty, List, QueryState, Row, Screen, Section } from '@/components/ui';
import { isSnoozed } from '@/lib/absences';
import { useAuth, useGym } from '@/lib/auth';
import { listText, plural, today, whenText } from '@/lib/format';
import { useAbsences, useContractToAccept, usePendingTasks, useReports } from '@/lib/queries';
import { useWords } from '@/lib/words';
import { useColors } from '@/theme';

export default function Manage() {
  const { isAdmin } = useAuth();
  const words = useWords();
  return (
    <Screen title="Gestión" columns>
      <Columns asideFirst
        main={(
          <>
            <Section title="Clases y entrenamientos">
              <List>
                <Row href="/manage/wod" left={<Glyph icon={Dumbbell} />} title={words.new} />
                <Row href="/manage/new-class" left={<Glyph icon={CalendarPlus} />} title="Crear una clase suelta" detail="Fuera del horario semanal" />
                <Row href="/planning" left={<Glyph icon={NotebookPen} />} title="Generar un planning" detail="Para publicarlo o ponerlo en la pizarra" />
              </List>
            </Section>
            {isAdmin && (
              <>
                <Section title="Socios">
                  <List>
                    <Row href="/manage/members" left={<Glyph icon={Users} />} title="Socios" detail="Invitar, altas, tarifas contratadas y pagos" />
                    <Row href="/manage/inactive" left={<Glyph icon={UserMinus} />} title="Dejan de venir" detail="A quién escribir para que vuelva" />
                    <Row href="/manage/renew" left={<Glyph icon={RefreshCw} />} title="Renovar tarifas" detail="El mes siguiente, a todos a la vez" />
                    <Row href="/manage/news" left={<Glyph icon={Megaphone} />} title="Avisos a los socios" detail="Un festivo, un cambio, un evento" />
                  </List>
                </Section>
                <Section title={`Configurar el ${words.place}`}>
                  <List>
                    <Row href="/manage/schedule" left={<Glyph icon={Clock} />} title="Horario semanal" detail="Actividades y clases que se repiten" />
                    <Row href="/manage/plans" left={<Glyph icon={Tag} />} title="Tarifas" detail="Mensualidades y bonos" />
                    <Row href="/manage/payments" left={<Glyph icon={CreditCard} />} title="Cobros online" detail="Que tus socios paguen en la app" />
                    <Row href="/manage/settings" left={<Glyph icon={Settings} />} title="Ajustes" detail="Reservas, cancelaciones, logo y color" />
                  </List>
                </Section>
              </>
            )}
          </>
        )}
        aside={isAdmin ? <><SetupGuide /><Pending /></> : (
          <Empty action={<Button small title="Ver las clases" onPress={() => router.navigate('/')} />}>Para pasar lista, abre la clase.</Empty>
        )} />
    </Screen>
  );
}

const Glyph = ({ icon: Icon }: { icon: typeof Users }) => <Icon color={useColors().text} size={22} />;

/**
 * Lo que alguien tiene que resolver: altas, cobros y renovaciones, y a quién hay que recuperar.
 * Una fila por asunto, haya una persona o el centro entero: con varias, la fila abre su lista.
 */
function Pending() {
  const tasks = usePendingTasks();
  const toAccept = useContractToAccept();
  const absences = useAbsences();
  const reports = useReports();
  const reported = reports.data ?? [];
  const contract = toAccept.data;
  const now = today(useGym().timezone);
  const away = absences.data?.filter((a) => !isSnoozed(a, now)) ?? [];
  // Cada pregunta llega a su tiempo. Hasta tener todas no se pinta ninguna fila: la que llegara después se
  // colaría encima de otra justo cuando se va a pulsar, y se abriría la que no es.
  const isPending = tasks.isPending || absences.isLoading || toAccept.isLoading || reports.isLoading;
  const requests = tasks.data?.filter((t) => t.kind === 'request') ?? [];
  const unpaid = tasks.data?.filter((t) => t.kind === 'unpaid') ?? [];
  const ending = tasks.data?.filter((t) => t.kind === 'ending') ?? [];

  return (
    <Section title="Por atender">
      <QueryState query={{ isPending, error: tasks.error, data: tasks.data, refetch: tasks.refetch }} empty={away.length || contract || reported.length ? undefined : 'Todo al día.'} />
      {!isPending && tasks.data && (tasks.data.length + away.length + reported.length > 0 || contract) && (
        <List>
          {contract && (
            <Row href="/manage/contract" left={<Badge tone={contract.required ? 'danger' : 'warning'} />}
              title={contract.required ? 'Acepta el contrato de datos' : 'Hay un contrato de datos nuevo'}
              detail={contract.required ? 'Sin él no puedes añadir socios' : 'Léelo y acéptalo'} />
          )}
          {reported.length > 0 && (
            <Row href="/manage/reports" left={<Badge tone="danger" />}
              title={plural(reported.length, 'denuncia por revisar', 'denuncias por revisar')} detail={names([...new Set(reported.map((r) => r.full_name))])} />
          )}
          {requests.length > 0 && (
            <Row href={{ pathname: '/manage/members', params: { filter: 'pending' } }} left={<Badge tone="danger" />}
              title={plural(requests.length, 'alta por aceptar', 'altas por aceptar')} detail={names(requests.map((m) => m.full_name))} />
          )}
          {away.length > 0 && (
            <Row href="/manage/inactive" left={<Badge tone="warning" />}
              title={plural(away.length, 'socio está dejando de venir', 'socios están dejando de venir')} detail={names(away.map((a) => a.full_name))} />
          )}
          {unpaid.length === 1 && (
            <Row href={{ pathname: '/manage/member/[id]', params: { id: unpaid[0].profile_id } }} left={<Badge tone="warning" />}
              title={unpaid[0].full_name} detail="Tiene una tarifa pendiente de pago" />
          )}
          {unpaid.length > 1 && (
            <Row href={{ pathname: '/manage/tasks', params: { kind: 'unpaid' } }} left={<Badge tone="warning" />}
              title={`${unpaid.length} socios tienen pagos pendientes`} detail={names(unpaid.map((m) => m.full_name))} />
          )}
          {ending.length === 1 && (
            <Row href={{ pathname: '/manage/member/[id]', params: { id: ending[0].profile_id } }} left={<Badge tone="muted" />}
              title={ending[0].full_name} detail={`Su tarifa termina ${whenText(ending[0].ends_on, now)}`} />
          )}
          {ending.length > 1 && (
            <Row href={{ pathname: '/manage/tasks', params: { kind: 'ending' } }} left={<Badge tone="muted" />}
              title={`${ending.length} tarifas acaban esta semana`} detail={names(ending.map((m) => m.full_name))} />
          )}
        </List>
      )}
    </Section>
  );
}

const names = (all: string[]) => (all.length > 3 ? `${all.slice(0, 3).join(', ')} y ${all.length - 3} más` : listText(all));

const Badge = ({ tone }: { tone: 'danger' | 'warning' | 'muted' }) => (
  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: useColors()[tone] }} />
);
