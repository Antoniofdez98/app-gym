import { ClassRow } from '@/components/class-row';
import { QueryState, Screen, Section, Txt } from '@/components/ui';
import { addDays, longDay, today } from '@/lib/format';
import { useMySessions, useSettings } from '@/lib/queries';

export default function Bookings() {
  const settings = useSettings();
  const now = today(settings.timezone);
  const query = useMySessions(addDays(now, -30));
  const isNext = (s: { started: boolean; my_status: string | null }) =>
    !s.started && (s.my_status === 'booked' || s.my_status === 'waitlisted');
  const next = query.data?.filter(isNext) ?? [];
  const past = query.data?.filter((s) => !isNext(s)).reverse() ?? [];

  return (
    <Screen onRefresh={query.refetch}>
      <QueryState query={query} />
      {query.data && (
        <Section title="Próximas">
          {next.length === 0 && <Txt tone="muted">No tienes reservas. Elige una clase en «Clases».</Txt>}
          {next.map((s) => <ClassRow key={s.id} session={s} day={longDay(s.day, now)} />)}
        </Section>
      )}
      {past.length > 0 && (
        <Section title="Últimos 30 días">
          {past.map((s) => <ClassRow key={s.id} session={s} day={longDay(s.day, now)} />)}
        </Section>
      )}
    </Screen>
  );
}
