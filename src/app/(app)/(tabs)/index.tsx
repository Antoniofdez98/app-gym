import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { Announcements } from '@/components/announcements';
import { GymLogo } from '@/components/brand';
import { ClassRow, NextClass } from '@/components/class-row';
import { ConsistencySection } from '@/components/consistency';
import { GymMenu } from '@/components/gym-switcher';
import { ChevronLeft, ChevronRight } from '@/components/icons';
import { InstallOffer } from '@/components/install';
import { usage, UsageBar } from '@/components/membership-card';
import { PushOffer } from '@/components/notifications';
import { SetupGuide } from '@/components/setup-guide';
import { Avatar, Button, Columns, Empty, IconButton, Notice, Option, QueryState, Screen, Section, Segments, Txt, useWide } from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import { addDays, compactDate, dayNumber, isoWeekday, longDay, openingText, shortWeekday, today, weekStart, type Day } from '@/lib/format';
import { useAnnouncements, useManageAhead, useMemberships, useMySessions, useWeekSessions, type GymSession } from '@/lib/queries';
import { useColors } from '@/theme';

type Mode = 'all' | 'mine';

const isNext = (s: GymSession) =>
  !s.started && !s.cancelled && (s.my_status === 'booked' || s.my_status === 'waitlisted');

export default function Classes() {
  const { view = 'all' } = useLocalSearchParams<{ view?: Mode }>();
  const gym = useGym();
  const { isAdmin, profile, profiles } = useAuth();
  const now = today(gym.timezone);
  const mine = useMySessions(addDays(now, -30));
  const next = mine.data?.find(isNext);
  const wide = useWide();
  // Encima del horario van la próxima clase, la tarifa y los avisos, y cada uno llega a su tiempo. Pintando según
  // llegan, el horario salía el primero y bajaba dos veces, justo cuando se iba a pulsar «Reservar». Hasta tenerlos
  // no se pinta nada, y el horario se va pidiendo mientras tanto.
  const waiting = [mine, useMemberships(profile!.id), useAnnouncements()].some((query) => query.isPending);
  useManageAhead(isAdmin && !waiting);

  return (
    <Screen title="Clases" action={!wide && (
      <GymMenu>
        {/* Sin logo, las iniciales: algo hay que tocar para cambiar de centro. */}
        <GymLogo gym={gym} height={44} fallback={profiles.length > 1 && <Avatar name={gym.name} size={44} />} />
      </GymMenu>
    )} columns onRefresh={mine.refetch}>
      {waiting ? (
        <>
          <WeekAhead monday={weekStart(now)} />
          <QueryState query={{ isPending: true, error: null, data: undefined, refetch: mine.refetch }} />
        </>
      ) : (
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
      )}
    </Screen>
  );
}

/** Pide el horario de la semana antes de que haya dónde pintarlo. */
function WeekAhead({ monday }: { monday: Day }) {
  useWeekSessions(monday);
  return null;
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

/** Semana a semana, de lunes a viernes; el sábado y el domingo solo si hay clases. */
function Timetable({ now, booked }: { now: Day; booked: Day[] }) {
  const gym = useGym();
  const [picked, setPicked] = useState<Day>(now);
  const first = weekStart(now);
  const day = picked < first ? now : picked; // la app puede quedarse abierta de una semana para otra
  const week = weekStart(day);
  const sessions = useWeekSessions(week);
  const last = weekStart(addDays(now, Math.max(gym.booking_open_days, 14))); // hasta donde el servidor crea clases
  const go = (monday: Day) => setPicked(monday === first ? now : monday);
  // Mientras llega otra semana valen los días de la anterior, para que la fila no cambie de ancho.
  const days = Array.from({ length: 7 }, (_, n) => addDays(week, n)).filter((d) =>
    isoWeekday(d) < 6 || d === day || sessions.data?.some((s) => isoWeekday(s.day) === isoWeekday(d)));
  const loading = sessions.isPlaceholderData;
  const ofDay = loading ? undefined : sessions.data?.filter((s) => s.day === day);
  const closed = ofDay?.find((s) => s.opens_day && !s.cancelled);
  return (
    <>
      <View style={{ gap: 10 }}>
        <View style={styles.week}>
          <IconButton icon={ChevronLeft} label="Semana anterior" disabled={week === first} onPress={() => go(addDays(week, -7))} />
          <View style={{ flex: 1, alignItems: 'center' }} aria-live="polite">
            <Txt variant="strong">{week === first ? 'Esta semana' : week === addDays(first, 7) ? 'La semana que viene' : `Semana del ${dayNumber(week)}`}</Txt>
            <Txt variant="small" tone="muted">{`Del ${compactDate(week, now)} al ${compactDate(days.at(-1)!, now)}`}</Txt>
          </View>
          <IconButton icon={ChevronRight} label="Semana siguiente" disabled={week >= last} onPress={() => go(addDays(week, 7))} />
        </View>
        <View accessibilityRole="radiogroup" accessibilityLabel="Día" style={styles.days}>
          {days.map((d) => (
            <DayButton key={d} day={d} now={now} selected={d === day} booked={booked.includes(d)} onPress={() => setPicked(d)} />
          ))}
        </View>
      </View>
      <View style={{ gap: 10 }}>
        <Txt variant="title">{longDay(day, now)}</Txt>
        <QueryState query={{ ...sessions, isPending: sessions.isPending || loading }} />
        {closed && (
          <Notice tone="primary">
            {`Las reservas para estas clases se abren ${openingText(closed.opens_day!, closed.opens_time!, now)}.`}
          </Notice>
        )}
        {ofDay?.length === 0 && (
          <Empty action={week === first && isoWeekday(day) > 5 && <Button small title="Ver la semana que viene" onPress={() => go(addDays(week, 7))} />}>
            No hay clases este día. Prueba con otro.
          </Empty>
        )}
        <View>{ofDay?.map((session) => <ClassRow key={session.id} session={session} />)}</View>
      </View>
    </>
  );
}

function DayButton({ day, now, selected, booked, onPress }: {
  day: Day; now: Day; selected: boolean; booked: boolean; onPress: () => void;
}) {
  const colors = useColors();
  const past = day < now;
  return (
    <Option role="radio" checked={selected} label={`${longDay(day, now)}${booked ? ', tienes reserva' : ''}`} onPress={onPress}
      style={[styles.day, { backgroundColor: selected ? colors.primary : past ? colors.background : colors.surface, borderColor: selected ? colors.primaryEdge : colors.surface }]}>
      <Txt variant="small" style={{ color: selected ? colors.onPrimary : colors.muted }}>{shortWeekday(day)}</Txt>
      <View style={[styles.number, selected && { backgroundColor: colors.spark }]}>
        <Txt variant="heading" accessibilityRole="text" style={{ color: selected ? colors.onSpark : past ? colors.muted : colors.text }}>{dayNumber(day)}</Txt>
      </View>
      <View style={[styles.dot, booked && { backgroundColor: selected ? colors.onPrimary : colors.text }]} />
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
  week: { flexDirection: 'row', alignItems: 'center' },
  days: { flexDirection: 'row', justifyContent: 'center', gap: 5 },
  day: { flex: 1, maxWidth: 64, borderRadius: 25, borderWidth: 1, paddingTop: 9, paddingBottom: 7, alignItems: 'center' },
  dot: { width: 6, height: 6, borderRadius: 3, marginTop: 4 },
  number: { width: '88%', maxWidth: 38, aspectRatio: 1, borderRadius: 19, marginTop: 3, alignItems: 'center', justifyContent: 'center' },
});
