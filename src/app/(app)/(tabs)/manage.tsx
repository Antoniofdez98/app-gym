import { router, type Href } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { QueryState, Screen, Section, styles, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { plural, shortDate } from '@/lib/format';
import { usePendingTasks } from '@/lib/queries';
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
  const tasks = usePendingTasks();
  const requests = tasks.data?.filter((t) => t.kind === 'request') ?? [];
  const unpaid = tasks.data?.filter((t) => t.kind === 'unpaid') ?? [];
  const ending = tasks.data?.filter((t) => t.kind === 'ending') ?? [];

  return (
    <Section title="Por atender">
      <QueryState query={tasks} />
      {tasks.data?.length === 0 && <Txt tone="muted">Todo al día.</Txt>}
      {requests.length > 0 && (
        <LinkRow href={{ pathname: '/manage/members', params: { filter: 'pending' } }}
          title={plural(requests.length, 'alta por aceptar', 'altas por aceptar')} detail={requests.map((m) => m.full_name).join(', ')} />
      )}
      {unpaid.map((m) => (
        <LinkRow key={`u${m.profile_id}`} href={{ pathname: '/manage/member/[id]', params: { id: m.profile_id } }}
          title={m.full_name} detail="Tiene una tarifa pendiente de pago" />
      ))}
      {ending.map((m) => (
        <LinkRow key={`e${m.profile_id}`} href={{ pathname: '/manage/member/[id]', params: { id: m.profile_id } }}
          title={m.full_name} detail={`Su tarifa termina el ${shortDate(m.ends_on)}`} />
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
