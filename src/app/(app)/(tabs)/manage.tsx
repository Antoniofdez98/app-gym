import { router, type Href } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { QueryState, Screen, Section, styles, Txt } from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import { addDays, plural, shortDate, today } from '@/lib/format';
import { useMembers } from '@/lib/queries';
import { useColors } from '@/theme';

export default function Manage() {
  const { isAdmin } = useAuth();
  return (
    <Screen>
      {isAdmin && <Pending />}
      <Section title="Clases y WOD">
        <LinkRow href="/manage/new-class" title="Crear una clase suelta" detail="Fuera del horario semanal" />
        <LinkRow href="/manage/wod" title="Añadir WOD" />
        <LinkRow href="/planning" title="Generar un planning" detail="Para publicarlo como WOD o ponerlo en la pizarra" />
      </Section>
      {isAdmin && (
        <Section title="Gimnasio">
          <LinkRow href="/manage/members" title="Socios" detail="Altas, tarifas contratadas y pagos" />
          <LinkRow href="/manage/schedule" title="Horario semanal" detail="Actividades y clases que se repiten" />
          <LinkRow href="/manage/plans" title="Tarifas" detail="Mensualidades y bonos" />
          <LinkRow href="/manage/settings" title="Ajustes" detail="Nombre, reservas y cancelaciones" />
        </Section>
      )}
      {!isAdmin && <Txt tone="muted">Para pasar lista, abre la clase desde «Clases».</Txt>}
    </Screen>
  );
}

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
      {members.data && count === 0 && <Txt tone="muted">Todo al día.</Txt>}
      {requests.length > 0 && (
        <LinkRow href={{ pathname: '/manage/members', params: { filter: 'pending' } }}
          title={plural(requests.length, 'alta por aceptar', 'altas por aceptar')} detail={requests.map((m) => m.full_name).join(', ')} />
      )}
      {unpaid.map((m) => (
        <LinkRow key={`u${m.id}`} href={{ pathname: '/manage/member/[id]', params: { id: m.id } }}
          title={m.full_name} detail="Tiene una tarifa pendiente de pago" />
      ))}
      {ending.map((m) => (
        <LinkRow key={`e${m.id}`} href={{ pathname: '/manage/member/[id]', params: { id: m.id } }}
          title={m.full_name} detail={`Su tarifa termina el ${shortDate(m.last)}`} />
      ))}
    </Section>
  );
}

function LinkRow({ href, title, detail }: { href: Href; title: string; detail?: string }) {
  const colors = useColors();
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push(href)}
      style={({ pressed }) => [styles.card, styles.between, { backgroundColor: colors.surface }, pressed && { opacity: 0.6 }]}>
      <View style={{ flex: 1 }}>
        <Txt variant="strong">{title}</Txt>
        {detail && <Txt variant="small" tone="muted" numberOfLines={2}>{detail}</Txt>}
      </View>
      <ChevronRight color={colors.muted} size={20} />
    </Pressable>
  );
}
