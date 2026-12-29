import { Link } from 'expo-router';
import { Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { plural } from '@/lib/format';
import { useBook, useCancelBooking, type GymSession } from '@/lib/queries';
import { WHITE } from '@/lib/contrast';
import { fonts, useColors } from '@/theme';

import { Button, confirm, ErrorNotice, Tag, toast, Txt } from './ui';

const freeText = (session: GymSession) => {
  const free = Math.max(0, session.capacity - session.occupied);
  return free ? plural(free, 'plaza libre', 'plazas libres') : 'Completa';
};

/** Un disco por plaza; las ocupadas, del color de la actividad. */
export function Seats({ session, height = 8 }: { session: GymSession; height?: number }) {
  const colors = useColors();
  const { capacity, occupied, color } = session;
  // Con muchas plazas o poco sitio los discos no se distinguen.
  const narrow = useWindowDimensions().width < 360;
  if (capacity > (narrow ? 12 : 24)) {
    return (
      <View aria-hidden style={{ height, borderRadius: height, overflow: 'hidden', backgroundColor: colors.sunken }}>
        <View style={{ height, width: `${Math.min(100, (occupied / capacity) * 100)}%`, backgroundColor: color }} />
      </View>
    );
  }
  return (
    <View aria-hidden style={{ flexDirection: 'row', gap: 3 }}>
      {Array.from({ length: capacity }, (_, i) => (
        <View key={i} style={{ flex: 1, maxWidth: height, aspectRatio: 1, borderRadius: height, backgroundColor: i < occupied ? color : colors.sunken }} />
      ))}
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
  const book = useBook();
  const cancel = useCancelBooking();
  const mine = session.my_status === 'booked' || session.my_status === 'waitlisted';
  const full = session.occupied >= session.capacity;
  const start = () => { book.reset(); cancel.reset(); };
  const what = `${session.class_name} a las ${session.start_time}`;
  return {
    error: book.error ?? cancel.error,
    busy: book.isPending || cancel.isPending,
    canBook: session.bookable && (!session.my_status || session.my_status.endsWith('cancelled')),
    /** Recién reservada, falta un momento para saber qué reserva cancelar. */
    settling: mine && !session.my_booking_id,
    canCancel: mine && !session.started && !session.cancelled,
    full,
    book: () => {
      start();
      book.mutate(session.id, {
        // Manda lo que responde el servidor: la última plaza puede haber volado mientras tanto.
        onSuccess: (status) => toast(status === 'waitlisted' ? `En lista de espera: ${what}` : `Reservada: ${what}`),
      });
    },
    cancel: () => {
      start();
      const run = () => cancel.mutate(session, { onSuccess: () => toast(`Cancelada: ${what}`) });
      if (session.my_status === 'booked' && session.late_cancel) {
        confirm('¿Cancelar fuera de plazo?', 'La clase contará como usada en tu tarifa.', 'Cancelar reserva', run);
      } else if (session.my_status === 'booked' && session.waitlisted > 0) {
        confirm('¿Cancelar tu reserva?', 'Hay gente en lista de espera: tu plaza pasará a la primera persona.', 'Cancelar reserva', run);
      } else run();
    },
  };
}

export function ClassRow({ session, day }: { session: GymSession; day?: string }) {
  const colors = useColors();
  const booking = useBooking(session);
  const narrow = useWindowDimensions().width < 360;
  const past = session.started || session.cancelled;
  const waiting = session.waitlisted > 0 && !past ? `, ${session.waitlisted} en espera` : '';
  return (
    <View style={[styles.container, { borderColor: colors.border }]}>
      <View style={styles.row}>
        <Link href={{ pathname: '/class/[id]', params: { id: session.id } }} asChild>
          <Pressable style={styles.main}>
            {/* Lo pasado va en gris, no transparente: así se sigue leyendo. */}
            <Txt variant="title" tone={past ? 'muted' : 'text'} accessibilityRole="text" numberOfLines={1} style={styles.time}>{session.start_time}</Txt>
            <View style={[styles.stripe, { backgroundColor: session.color, opacity: past ? 0.5 : 1 }]} />
            <View style={{ flex: 1, gap: 2 }}>
              {day && <Txt variant="small" tone="muted">{day}</Txt>}
              <Txt variant="strong" tone={past ? 'muted' : 'text'} style={{ fontSize: 17 }}>{session.class_name}</Txt>
              {!!session.coach_name && <Txt variant="small" tone="muted">{session.coach_name}</Txt>}
              <View style={styles.row}><StatusTag session={session} /></View>
              {!past && (
                <View style={{ gap: 5, marginTop: 5, maxWidth: 260 }}>
                  <Seats session={session} />
                  <Txt variant="small" tone="muted">{freeText(session) + waiting}</Txt>
                </View>
              )}
            </View>
          </Pressable>
        </Link>
        {booking.canBook && (
          <Button small title={!booking.full ? 'Reservar' : narrow ? 'Esperar' : 'Esperar plaza'} busy={booking.busy} onPress={booking.book}
            kind={booking.full ? 'secondary' : 'primary'}
            label={`${booking.full ? 'Esperar plaza' : 'Reservar'}: ${session.class_name} ${session.start_time}`} />
        )}
        {booking.canCancel && (
          <Button small kind="secondary" title={session.my_status === 'waitlisted' ? 'Salir' : 'Cancelar'} busy={booking.busy} disabled={booking.settling} onPress={booking.cancel}
            label={`${session.my_status === 'waitlisted' ? 'Salir de la lista de espera' : 'Cancelar'}: ${session.class_name} ${session.start_time}`} />
        )}
      </View>
      <ErrorNotice error={booking.error} />
    </View>
  );
}

/** Lo primero que se quiere saber al abrir la app: cuándo me toca. */
export function NextClass({ session, day }: { session: GymSession; day: string }) {
  const colors = useColors();
  const color = WHITE;
  const waiting = session.my_status === 'waitlisted';
  return (
    <Link href={{ pathname: '/class/[id]', params: { id: session.id } }} asChild>
      <Pressable style={StyleSheet.flatten([styles.next, { backgroundColor: colors.cover }])}>
        <View aria-hidden style={[styles.nextDisc, { backgroundColor: session.color }]} />
        <Txt variant="small" style={{ color, fontFamily: fonts.semibold }}>
          {waiting ? `En lista de espera, puesto ${session.my_position}` : 'Tu próxima clase'}
        </Txt>
        <Txt accessibilityRole="text" style={[styles.nextTime, { color }]}>{session.start_time}</Txt>
        <Txt variant="heading" accessibilityRole="text" style={{ color }}>{session.class_name}</Txt>
        <Txt variant="small" style={{ color }}>{[day, session.coach_name].filter(Boolean).join(', con ')}</Txt>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  container: { borderTopWidth: 1, paddingVertical: 14, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'stretch', gap: 12 },
  time: { width: 62, fontSize: 21, lineHeight: 24, fontVariant: ['tabular-nums'] },
  stripe: { width: 5, borderRadius: 3 },
  next: { borderRadius: 26, paddingLeft: 22, paddingRight: 150, paddingVertical: 20, gap: 2, overflow: 'hidden' },
  nextDisc: { position: 'absolute', right: -34, bottom: -34, width: 168, height: 168, borderRadius: 84 },
  nextTime: { fontFamily: fonts.display, fontSize: 56, lineHeight: 62, letterSpacing: -2 },
});
