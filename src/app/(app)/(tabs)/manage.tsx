import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { CalendarPlus, Clock, CreditCard, Dumbbell, Megaphone, NotebookPen, RefreshCw, Settings, Tag, UserMinus, Users } from '@/components/icons';
import { SetupGuide } from '@/components/setup-guide';
import { Button, Columns, Empty, List, QueryState, Row, Screen, Section } from '@/components/ui';
import { isSnoozed } from '@/lib/absences';
import { useAuth, useGym } from '@/lib/auth';
import { listText, longDay, plural, today } from '@/lib/format';
import { useAbsences, useContractToAccept, usePendingTasks } from '@/lib/queries';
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

/** Cuántas personas se ven de cada tipo sin pulsar: a fin de mes, o al renovar a todos, puede salir el box entero. */
const SHORT = 5;

/** Lo que alguien tiene que resolver: altas, cobros y renovaciones, y a quién hay que recuperar. */
function Pending() {
  const tasks = usePendingTasks();
  const contract = useContractToAccept().data;
  const now = today(useGym().timezone);
  const [all, setAll] = useState(false);
  const away = useAbsences().data?.filter((a) => !isSnoozed(a, now)) ?? [];
  const requests = tasks.data?.filter((t) => t.kind === 'request') ?? [];
  const unpaid = tasks.data?.filter((t) => t.kind === 'unpaid') ?? [];
  const ending = tasks.data?.filter((t) => t.kind === 'ending') ?? [];
  const short = <T,>(rows: T[]) => (all ? rows : rows.slice(0, SHORT));
  const more = unpaid.length + ending.length - short(unpaid).length - short(ending).length;

  return (
    <Section title="Por atender">
      <QueryState query={tasks} empty={away.length || contract ? undefined : 'Todo al día.'} />
      {tasks.data && (tasks.data.length + away.length > 0 || contract) && (
        <List>
          {contract && (
            <Row href="/manage/contract" left={<Badge tone={contract.required ? 'danger' : 'warning'} />}
              title={contract.required ? 'Acepta el contrato de datos' : 'Hay un contrato de datos nuevo'}
              detail={contract.required ? 'Sin él no puedes añadir socios' : 'Léelo y acéptalo'} />
          )}
          {requests.length > 0 && (
            <Row href={{ pathname: '/manage/members', params: { filter: 'pending' } }} left={<Badge tone="danger" />}
              title={plural(requests.length, 'alta por aceptar', 'altas por aceptar')} detail={requests.map((m) => m.full_name).join(', ')} />
          )}
          {away.length > 0 && (
            <Row href="/manage/inactive" left={<Badge tone="warning" />}
              title={plural(away.length, 'socio está dejando de venir', 'socios están dejando de venir')} detail={names(away.map((a) => a.full_name))} />
          )}
          {short(unpaid).map((m) => (
            <Row key={`u${m.profile_id}`} href={{ pathname: '/manage/member/[id]', params: { id: m.profile_id } }} left={<Badge tone="warning" />}
              title={m.full_name} detail="Tiene una tarifa pendiente de pago" />
          ))}
          {ending.length > 1 && (
            <Row href="/manage/renew" left={<Badge tone="muted" />} title={`${ending.length} tarifas acaban esta semana`} detail="Renuévalas a la vez" />
          )}
          {short(ending).map((m) => (
            <Row key={`e${m.profile_id}`} href={{ pathname: '/manage/member/[id]', params: { id: m.profile_id } }} left={<Badge tone="muted" />}
              title={m.full_name} detail={`Su tarifa termina ${whenText(m.ends_on, now)}`} />
          ))}
        </List>
      )}
      {more > 0 && (
        <Button small kind="secondary" title={`Ver ${more} más`} onPress={() => setAll(true)} />
      )}
    </Section>
  );
}

/** «hoy», «mañana» o «el lunes 28 de diciembre». */
function whenText(day: string, now: string) {
  const text = longDay(day, now).toLowerCase();
  return text.includes(' ') ? `el ${text}` : text;
}

const names = (all: string[]) => (all.length > 3 ? `${all.slice(0, 3).join(', ')} y ${all.length - 3} más` : listText(all));

const Badge = ({ tone }: { tone: 'danger' | 'warning' | 'muted' }) => (
  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: useColors()[tone] }} />
);
