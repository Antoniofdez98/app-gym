import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { Announcements } from '@/components/announcements';
import { GymLogo } from '@/components/brand';
import { ClassRow, NextClass } from '@/components/class-row';
import { ConsistencySection } from '@/components/consistency';
import { GymMenu } from '@/components/gym-switcher';
import { InstallOffer } from '@/components/install';
import { usage, UsageBar } from '@/components/membership-card';
import { PushOffer } from '@/components/notifications';
import { SetupGuide } from '@/components/setup-guide';
import { Avatar, Button, Columns, Empty, Option, QueryState, Screen, Section, Segments, Txt, useWide } from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import { addDays, compactDate, dayNumber, longDay, monthName, shortWeekday, today, type Day } from '@/lib/format';
import { useDaySessions, useMemberships, useMySessions, type GymSession } from '@/lib/queries';
import { useColors } from '@/theme';

type Mode = 'all' | 'mine';

const isNext = (s: GymSession) =>
  !s.started && !s.cancelled && (s.my_status === 'booked' || s.my_status === 'waitlisted');

export default function Classes() {
  const { view = 'all' } = useLocalSearchParams<{ view?: Mode }>();
  const gym = useGym();
  const { isAdmin, profiles } = useAuth();
  const now = today(gym.timezone);
  const mine = useMySessions(addDays(now, -30));
  const next = mine.data?.find(isNext);
  const wide = useWide();

  return (
    <Screen title="Clases" action={!wide && (
      <GymMenu>
        {/* Sin logo, las iniciales: algo hay que tocar para cambiar de centro. */}
        <GymLogo gym={gym} height={44} fallback={profiles.length > 1 && <Avatar name={gym.name} size={44} />} />
      </GymMenu>
    )} columns onRefresh={mine.refetch}>
      <Columns asideFirst
        main={(
          <>
            {isAdmin && <SetupGuide />}
            <Announcements />
            <InstallOffer />
            <PushOffer>Te avisamos si entras desde la lista de espera o si anulan tu clase, y te recordamos las que tienes.</PushOffer>
            <Segments label="Qué clases ver" value={view} onChange={(value) => router.setParams({ view: value })}
              options={[{ value: 'all', label: 'Horario' }, { value: 'mine', label: 'Mis reservas' }]} />
            {view === 'mine' ? <Mine query={mine} now={now} /> : <Timetable now={now} booked={mine.data?.filter(isNext).map((s) => s.day) ?? []} />}
          </>
        )}
        aside={next && view === 'all' ? <><NextClass session={next} day={longDay(next.day, now)} /><Plan now={now} /></> : <Plan now={now} />} />
    </Screen>
  );
}

/** Cuántas clases quedan, para no descubrirlo al reservar. */
function Plan({ now }: { now: Day }) {
  const { profile, isStaff } = useAuth();
  const memberships = useMemberships(profile!.id);
  const current = memberships.data?.filter((m) => m.current);
  if (!current || (!current.length && isStaff)) return null;
  if (!current.length) return <Empty>No tienes ninguna tarifa activa. Habla con tu centro para poder reservar.</Empty>;
  return (
    <View style={{ gap: 16 }}>
      {current.map((m) => (
        <View key={m.id} style={{ gap: 8 }}>
          {/* Solo lo que se va gastando: un límite semanal no es algo que se acabe. */}
          {m.credits !== null && <UsageBar membership={m} />}
          <Txt variant="small" tone="muted">
            {`${m.plan_name}: ${usage(m).toLowerCase()}. Hasta el ${compactDate(m.ends_on, now)}.`}
          </Txt>
        </View>
      ))}
    </View>
  );
}

function Timetable({ now, booked }: { now: Day; booked: Day[] }) {
  const wide = useWide();
  const gym = useGym();
  const [picked, setPicked] = useState<Day>(now);
  const day = picked < now ? now : picked; // la app puede quedarse abierta de un día para otro
  const sessions = useDaySessions(day);
  const days = Array.from({ length: Math.max(gym.booking_open_days, 14) + 1 }, (_, n) => addDays(now, n));
  const buttons = days.map((d) => (
    <DayButton key={d} day={d} now={now} selected={d === day} booked={booked.includes(d)} onPress={() => setPicked(d)} />
  ));
  return (
    <>
      <View style={{ gap: 8 }}>
        <Txt variant="small" tone="muted">{monthName(day)}</Txt>
        {/* Con ratón no se puede arrastrar una tira: en pantallas anchas se ven todos los días. */}
        {wide ? <View accessibilityRole="radiogroup" accessibilityLabel="Día" style={styles.days}>{buttons}</View> : (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} accessibilityRole="radiogroup" accessibilityLabel="Día"
            contentContainerStyle={{ gap: 6, paddingHorizontal: 20 }} style={{ flexGrow: 0, marginHorizontal: -20 }}>
            {buttons}
          </ScrollView>
        )}
      </View>
      <View style={{ gap: 10 }}>
        <Txt variant="title">{longDay(day, now)}</Txt>
        <QueryState query={sessions} empty="No hay clases este día. Prueba con otro." />
        <View>{sessions.data?.map((session) => <ClassRow key={session.id} session={session} />)}</View>
      </View>
    </>
  );
}

function DayButton({ day, now, selected, booked, onPress }: {
  day: Day; now: Day; selected: boolean; booked: boolean; onPress: () => void;
}) {
  const colors = useColors();
  const color = selected ? colors.onPrimary : colors.text;
  return (
    <Option role="radio" checked={selected} label={`${longDay(day, now)}${booked ? ', tienes reserva' : ''}`} onPress={onPress}
      style={[styles.day, { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primaryEdge : colors.surface }]}>
      <Txt variant="small" style={{ color: selected ? colors.onPrimary : colors.muted }}>{shortWeekday(day)}</Txt>
      <View style={[styles.number, selected && { backgroundColor: colors.spark }]}>
        <Txt variant="heading" accessibilityRole="text" style={{ color: selected ? colors.onSpark : colors.text }}>{dayNumber(day)}</Txt>
      </View>
      <View style={[styles.dot, booked && { backgroundColor: color }]} />
    </Option>
  );
}

function Mine({ query, now }: { query: ReturnType<typeof useMySessions>; now: Day }) {
  const next = query.data?.filter(isNext) ?? [];
  const past = query.data?.filter((s) => !isNext(s)).reverse() ?? [];
  return (
    <>
      <QueryState query={query} />
      {query.data && (
        <Section title="Próximas">
          {next.length === 0 && (
            <Empty action={<Button small title="Ver el horario" onPress={() => router.setParams({ view: 'all' })} />}>
              No tienes ninguna clase reservada.
            </Empty>
          )}
          <View>{next.map((s) => <ClassRow key={s.id} session={s} day={longDay(s.day, now)} />)}</View>
        </Section>
      )}
      <ConsistencySection />
      {past.length > 0 && (
        <Section title="Últimos 30 días">
          <View>{past.map((s) => <ClassRow key={s.id} session={s} day={longDay(s.day, now)} />)}</View>
        </Section>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  day: { width: 50, borderRadius: 25, borderWidth: 1, paddingTop: 9, paddingBottom: 7, alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 4 },
  number: { width: 38, height: 38, borderRadius: 19, marginTop: 3, alignItems: 'center', justifyContent: 'center' },
});
