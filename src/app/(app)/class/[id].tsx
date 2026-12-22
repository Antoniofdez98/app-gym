import { useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Plate, StatusTag, useBooking } from '@/components/class-row';
import { SessionAdmin } from '@/components/session-admin';
import { Button, Card, ErrorNotice, Notice, QueryState, Screen, Section, styles, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { longDay, plural, today } from '@/lib/format';
import { useAttendees, useSession, useSettings, type GymSession } from '@/lib/queries';

export default function ClassScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const session = useSession(id);
  return (
    <Screen onRefresh={session.refetch}>
      <QueryState query={session} />
      {session.data === null && <Txt tone="muted">Esta clase ya no existe.</Txt>}
      {session.data && <Detail session={session.data} />}
    </Screen>
  );
}

function Detail({ session }: { session: GymSession }) {
  const { isStaff } = useAuth();
  const settings = useSettings();
  const booking = useBooking(session);
  return (
    <>
      <View style={[styles.row, { gap: 18 }]}>
        <Plate session={session} size={92} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="small" tone="muted">{longDay(session.day, today(settings.timezone))}</Txt>
          <Txt variant="display">{session.class_name}</Txt>
          <Txt>{`${session.start_time} a ${session.end_time}${session.coach_name ? ` con ${session.coach_name}` : ''}`}</Txt>
          <StatusTag session={session} />
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <ErrorNotice error={booking.error} />
        {booking.canBook && <Button title={booking.bookTitle} busy={booking.busy} onPress={booking.book} />}
        {booking.canCancel && (
          <>
            <Button kind="danger" title={session.my_status === 'waitlisted' ? 'Salir de la lista de espera' : 'Cancelar reserva'}
              busy={booking.busy} onPress={booking.cancel} />
            {session.my_status === 'booked' && session.late_cancel && (
              <Notice tone="warning">Ya ha pasado el plazo para cancelar: si lo haces, la clase contará como usada.</Notice>
            )}
          </>
        )}
        {!session.bookable && !session.started && !session.cancelled && (
          <Txt tone="muted">
            {`Las reservas se abren ${plural(settings.booking_open_days, 'día', 'días')} antes de la clase.`}
          </Txt>
        )}
      </View>

      {isStaff ? <SessionAdmin session={session} /> : <Attendees session={session} />}
    </>
  );
}

function Attendees({ session }: { session: GymSession }) {
  const attendees = useAttendees(session.id);
  return (
    <Section title={`Van a clase (${session.occupied}/${session.capacity})`}>
      <QueryState query={attendees} empty="Nadie ha reservado todavía." />
      {!!attendees.data?.length && (
        <Card>
          {attendees.data.map((a, index) => (
            <Txt key={index} variant={a.is_me ? 'strong' : 'body'}>{a.is_me ? `${a.name} (tú)` : a.name}</Txt>
          ))}
        </Card>
      )}
    </Section>
  );
}
