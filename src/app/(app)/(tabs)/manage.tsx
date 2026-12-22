import { router } from 'expo-router';
import { View } from 'react-native';

import { CalendarPlus, Clock, Dumbbell, NotebookPen, Settings, Tag, Users } from '@/components/icons';
import { Button, Columns, Empty, List, QueryState, Row, Screen, Section } from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import { addDays, longDay, plural, today } from '@/lib/format';
import { useMembers } from '@/lib/queries';
import { useColors } from '@/theme';

export default function Manage() {
  const { isAdmin } = useAuth();
  return (
    <Screen title="Gestión" columns>
      <Columns asideFirst
        main={(
          <>
            <Section title="Clases y WOD">
              <List>
                <Row href="/manage/wod" left={<Glyph icon={Dumbbell} />} title="Añadir WOD" />
                <Row href="/manage/new-class" left={<Glyph icon={CalendarPlus} />} title="Crear una clase suelta" detail="Fuera del horario semanal" />
                <Row href="/planning" left={<Glyph icon={NotebookPen} />} title="Generar un planning" detail="Para publicarlo o ponerlo en la pizarra" />
              </List>
            </Section>
            {isAdmin && (
              <Section title="Gimnasio">
                <List>
                  <Row href="/manage/members" left={<Glyph icon={Users} />} title="Socios" detail="Altas, tarifas contratadas y pagos" />
                  <Row href="/manage/schedule" left={<Glyph icon={Clock} />} title="Horario semanal" detail="Actividades y clases que se repiten" />
                  <Row href="/manage/plans" left={<Glyph icon={Tag} />} title="Tarifas" detail="Mensualidades y bonos" />
                  <Row href="/manage/settings" left={<Glyph icon={Settings} />} title="Ajustes" detail="Nombre, reservas y cancelaciones" />
                </List>
              </Section>
            )}
          </>
        )}
        aside={isAdmin ? <Pending /> : (
          <Empty action={<Button small title="Ver las clases" onPress={() => router.navigate('/')} />}>Para pasar lista, abre la clase.</Empty>
        )} />
    </Screen>
  );
}

const Glyph = ({ icon: Icon }: { icon: typeof Users }) => <Icon color={useColors().text} size={22} />;

/** Lo que alguien tiene que resolver: altas, cobros y renovaciones. */
function Pending() {
  const members = useMembers();
  const now = today(useGym().timezone);
  const soon = addDays(now, 7);
  const requests = members.data?.filter((m) => m.status === 'pending') ?? [];
  const active = members.data?.filter((m) => m.status === 'active') ?? [];
  const unpaid = active.filter((m) => m.memberships.some((x) => !x.paid));
  const ending = active.flatMap((m) => {
    const last = m.memberships.map((x) => x.ends_on).sort().at(-1);
    return last && last >= now && last <= soon ? [{ ...m, last }] : [];
  });
  const count = requests.length + unpaid.length + ending.length;

  return (
    <Section title="Por atender">
      <QueryState query={members} />
      {members.data && count === 0 && <Empty>Todo al día.</Empty>}
      {count > 0 && (
        <List>
          {requests.length > 0 && (
            <Row href={{ pathname: '/manage/members', params: { filter: 'pending' } }} left={<Badge tone="danger" />}
              title={plural(requests.length, 'alta por aceptar', 'altas por aceptar')} detail={requests.map((m) => m.full_name).join(', ')} />
          )}
          {unpaid.map((m) => (
            <Row key={`u${m.id}`} href={{ pathname: '/manage/member/[id]', params: { id: m.id } }} left={<Badge tone="warning" />}
              title={m.full_name} detail="Tiene una tarifa pendiente de pago" />
          ))}
          {ending.map((m) => (
            <Row key={`e${m.id}`} href={{ pathname: '/manage/member/[id]', params: { id: m.id } }} left={<Badge tone="muted" />}
              title={m.full_name} detail={`Su tarifa termina el ${longDay(m.last, now).toLowerCase()}`} />
          ))}
        </List>
      )}
    </Section>
  );
}

const Badge = ({ tone }: { tone: 'danger' | 'warning' | 'muted' }) => (
  <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: useColors()[tone] }} />
);
