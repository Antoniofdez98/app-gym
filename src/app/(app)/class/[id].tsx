import { useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { Seats, StatusTag, useBooking } from '@/components/class-row';
import { ReportLink } from '@/components/report-link';
import { AddMember, EditSession, Roster } from '@/components/session-admin';
import { Avatar, Button, Columns, Empty, ErrorNotice, List, Notice, QueryState, Row, Screen, Section, Txt, useWide } from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import { cancelLimit, longDay, minutesUntil, openingText, plural, today } from '@/lib/format';
import { useAttendees, useSession, type GymSession } from '@/lib/queries';
import { fonts, inkOn } from '@/theme';

export default function ClassScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useSession(id);
  if (session.data) return <Detail session={session.data} onRefresh={session.refetch} />;
  return (
    <Screen sub page="Clase">
      <QueryState query={session} />
      {session.data === null && <Empty>Esta clase ya no existe.</Empty>}
    </Screen>
  );
}

function Detail({ session, onRefresh }: { session: GymSession; onRefresh: () => Promise<unknown> }) {
  const { isStaff, isAdmin } = useAuth();
  const gym = useGym();
  const wide = useWide();
  const booking = useBooking(session);
  const color = inkOn(session.color);
  const free = Math.max(0, session.capacity - session.occupied);
  const late = booking.canCancel && session.my_status === 'booked' && session.late_cancel;

  // Quien entró tarde desde la lista de espera puede salir gratis ya pasada la hora: ahí no se dice ninguna.
  const inTime = booking.canCancel && session.my_status === 'booked' && !session.late_cancel
    && minutesUntil(session.day, session.start_time, gym.timezone) > gym.cancel_deadline_minutes;

  const action = booking.canBook ? (
    <Button title={booking.full ? 'Apuntarme a la lista de espera' : 'Reservar plaza'} kind={isStaff ? 'secondary' : 'primary'} busy={booking.busy} onPress={booking.book} />
  ) : booking.canCancel ? (
    <Button kind="secondary" title={session.my_status === 'waitlisted' ? 'Salir de la lista de espera' : 'Cancelar mi reserva'}
      busy={booking.busy} disabled={booking.settling} onPress={booking.cancel} />
  ) : null;

  const about = (
    <>
      <View style={[styles.hero, { backgroundColor: session.color }]}>
        <Txt variant="small" style={{ color, fontFamily: fonts.semibold }}>{longDay(session.day, today(gym.timezone))}</Txt>
        <Txt variant="display" style={{ color }}>{session.class_name}</Txt>
        <Txt style={[styles.time, { color }]}>{session.start_time}</Txt>
        <Txt style={{ color }}>{`Hasta las ${session.end_time}${session.coach_name ? `, con ${session.coach_name}` : ''}`}</Txt>
      </View>
      <View style={{ gap: 8 }}>
        <Seats session={session} height={14} />
        <Txt>{[
          free ? plural(free, 'plaza libre', 'plazas libres') : 'Completa',
          `${session.occupied} de ${session.capacity} ocupadas`,
          session.waitlisted > 0 && `${session.waitlisted} en espera`,
        ].filter(Boolean).join(', ')}</Txt>
        <View style={{ flexDirection: 'row' }}><StatusTag session={session} /></View>
      </View>
      <ErrorNotice error={booking.error} />
      {late && <Notice tone="warning">Ya ha pasado el plazo para cancelar: si lo haces, la clase contará como usada.</Notice>}
      {inTime && (
        <Txt tone="muted">{`¿No puedes venir? Cancela antes de ${cancelLimit(session.start_time, gym.cancel_deadline_minutes)} y no gastarás la clase.`}</Txt>
      )}
      {session.opens_day && !session.started && !session.cancelled && (
        <Txt tone="muted">{`Las reservas se abren ${openingText(session.opens_day, session.opens_time!, today(gym.timezone))}.`}</Txt>
      )}
      {(wide || isStaff) && action}
      {isStaff && wide && <Admin session={session} />}
    </>
  );
  return (
    <Screen sub page="Clase" columns onRefresh={onRefresh} footer={wide || isStaff ? undefined : action}>
      <Columns asideFirst main={!isStaff ? <Attendees session={session} /> : (
        <>
          <Roster session={session} />
          {!isAdmin && session.occupied > 0 && <ReportLink params={{ session: session.id }} />}
        </>
      )} aside={about} />
      {isStaff && !wide && <Admin session={session} />}
    </Screen>
  );
}

const Admin = ({ session }: { session: GymSession }) => !session.started && !session.cancelled && (
  <>
    <AddMember session={session} />
    <EditSession key={`${session.capacity}-${session.coach_id}`} session={session} />
  </>
);

function Attendees({ session }: { session: GymSession }) {
  const attendees = useAttendees(session.id);
  return (
    <Section title="Quién va">
      <QueryState query={attendees} empty="Todavía no se ha apuntado nadie." />
      {!!attendees.data?.length && (
        <List>
          {attendees.data.map((a, index) => (
            <Row key={index} left={<Avatar name={a.name} photo={a.photo} />} title={a.is_me ? `${a.name} (tú)` : a.name} strong={a.is_me} />
          ))}
        </List>
      )}
      {attendees.data?.some((a) => !a.is_me) && <ReportLink params={{ session: session.id }} />}
    </Section>
  );
}

const styles = StyleSheet.create({
  hero: { borderRadius: 26, padding: 22, gap: 2 },
  time: { fontFamily: fonts.display, fontSize: 72, lineHeight: 78, letterSpacing: -2 },
});
