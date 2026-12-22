import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { plural } from '@/lib/format';
import { api, useAction, type GymSession } from '@/lib/queries';
import { useColors } from '@/theme';

import { Button, confirm, ErrorNotice, Tag, Txt } from './ui';

/** Disco que se va cargando con la ocupación; dentro, las plazas libres. */
export function Plate({ session, size = 54 }: { session: GymSession; size?: number }) {
  const colors = useColors();
  const stroke = size * 0.13;
  const radius = (size - stroke) / 2;
  const length = 2 * Math.PI * radius;
  const load = Math.min(1, session.occupied / session.capacity);
  const free = Math.max(0, session.capacity - session.occupied);
  return (
    <View
      accessible
      accessibilityLabel={free ? plural(free, 'plaza libre', 'plazas libres') : 'Completa'}
      style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={radius} stroke={colors.sunken} strokeWidth={stroke} fill="none" />
        {load > 0 && (
          <Circle
            cx={size / 2} cy={size / 2} r={radius} stroke={session.color} strokeWidth={stroke} fill="none"
            strokeDasharray={`${length * load} ${length}`} transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        )}
      </Svg>
      <Txt variant="heading" style={{ fontSize: size * 0.4, lineHeight: size * 0.48 }}>{free}</Txt>
    </View>
  );
}

export function StatusTag({ session }: { session: GymSession }) {
  if (session.cancelled) return <Tag tone="danger">Anulada</Tag>;
  switch (session.my_status) {
    case 'booked': return <Tag tone="success">Reservada</Tag>;
    case 'waitlisted':
      if (session.started) return <Tag tone="warning">Sin plaza</Tag>;
      return <Tag tone="warning">{`En espera: puesto ${session.my_position}`}</Tag>;
    case 'attended': return <Tag tone="success">Asististe</Tag>;
    case 'no_show': return <Tag tone="danger">No asististe</Tag>;
    case 'late_cancelled': return <Tag tone="danger">Cancelada tarde</Tag>;
    default: return null;
  }
}

export function useBooking(session: GymSession) {
  const book = useAction(api.book);
  const cancel = useAction(api.cancelBooking);
  const mine = session.my_status === 'booked' || session.my_status === 'waitlisted';
  const full = session.occupied >= session.capacity;
  const start = () => { book.reset(); cancel.reset(); };
  return {
    error: book.error ?? cancel.error,
    busy: book.isPending || cancel.isPending,
    canBook: session.bookable && (!session.my_status || session.my_status.endsWith('cancelled')),
    canCancel: mine && !session.started && !session.cancelled,
    bookTitle: full ? 'Lista de espera' : 'Reservar',
    book: () => { start(); book.mutate({ session: session.id }); },
    cancel: () => {
      start();
      const run = () => cancel.mutate(session.my_booking_id!);
      if (session.my_status === 'booked' && session.late_cancel) {
        confirm('¿Cancelar fuera de plazo?', 'La clase contará como usada en tu tarifa.', 'Cancelar reserva', run);
      } else run();
    },
  };
}

export function ClassRow({ session, day }: { session: GymSession; day?: string }) {
  const colors = useColors();
  const booking = useBooking(session);
  const past = session.started || session.cancelled;
  return (
    <View style={[styles.container, { backgroundColor: colors.surface }]}>
      <View style={styles.row}>
        <Pressable
          accessibilityRole="link"
          accessibilityLabel={`${session.class_name}, ${day ? `${day}, ` : ''}${session.start_time}`}
          onPress={() => router.push({ pathname: '/class/[id]', params: { id: session.id } })}
          style={({ pressed }) => [styles.main, past && { opacity: 0.6 }, pressed && { opacity: 0.6 }]}>
          <Plate session={session} />
          <View style={{ flex: 1, gap: 1 }}>
            {day && <Txt variant="small" tone="muted">{day}</Txt>}
            <Txt variant="heading">{`${session.start_time}  ${session.class_name}`}</Txt>
            <Txt variant="small" tone="muted">
              {[session.coach_name, `${session.occupied}/${session.capacity}`,
                session.waitlisted > 0 && `${session.waitlisted} en espera`].filter(Boolean).join(' · ')}
            </Txt>
            <StatusTag session={session} />
          </View>
        </Pressable>
        {booking.canBook && (
          <Button small title={booking.bookTitle} busy={booking.busy} onPress={booking.book}
            kind={booking.bookTitle === 'Reservar' ? 'primary' : 'secondary'}
            label={`${booking.bookTitle}: ${session.class_name} ${session.start_time}`} />
        )}
        {booking.canCancel && (
          <Button small kind="danger" title="Cancelar" busy={booking.busy} onPress={booking.cancel}
            label={`Cancelar: ${session.class_name} ${session.start_time}`} />
        )}
      </View>
      <ErrorNotice error={booking.error} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { borderRadius: 12, padding: 12, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 13 },
});
