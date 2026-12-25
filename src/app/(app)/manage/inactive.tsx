import { Link } from 'expo-router';
import { useState } from 'react';
import { Linking, Pressable, View } from 'react-native';

import {
  Avatar, Button, Card, Choice, Disclosure, ErrorNotice, QueryState, Screen, Section, Segments, styles, Tag, toast, Txt,
} from '@/components/ui';
import { absenceMessage, absenceReason, isBack, isSnoozed, whatsappNumber, type Absence } from '@/lib/absences';
import { useAuth, useGym } from '@/lib/auth';
import { compactDate, today } from '@/lib/format';
import { api, useAbsences, useAction } from '@/lib/queries';

const GROUPS = [
  { kind: 'stopped', title: 'Han dejado de venir' },
  { kind: 'less', title: 'Vienen mucho menos' },
  { kind: 'never', title: 'Aún no han venido' },
] as const;

export default function Inactive() {
  const gym = useGym();
  const now = today(gym.timezone);
  const absences = useAbsences();
  const [view, setView] = useState<'todo' | 'done'>('todo');
  const done = absences.data?.filter((a) => isSnoozed(a, now)) ?? [];
  const todo = absences.data?.filter((a) => !isSnoozed(a, now)) ?? [];

  return (
    <Screen sub title="Dejan de venir" onRefresh={absences.refetch}>
      <Segments label="Mostrar" value={view} onChange={setView} options={[
        { value: 'todo', label: `Por contactar${todo.length ? ` (${todo.length})` : ''}` },
        { value: 'done', label: `Contactados${done.length ? ` (${done.length})` : ''}` },
      ]} />
      <QueryState query={absences} />
      {absences.data && (view === 'todo' ? (
        <>
          {!todo.length && <Txt tone="muted">Nadie está dejando de venir. Cuando pase, lo verás aquí.</Txt>}
          {GROUPS.map(({ kind, title }) => <Group key={kind} title={title} rows={todo.filter((a) => a.kind === kind)} />)}
          <Threshold />
        </>
      ) : (
        <>
          <Txt tone="muted">A quién has contactado. Si no vuelve, pasa otra vez a «Por contactar» en la fecha que elegiste.</Txt>
          {done.map((a) => <Person key={a.profile_id} absence={a} />)}
        </>
      ))}
    </Screen>
  );
}

const PAGE = 20;

function Group({ title, rows }: { title: string; rows: Absence[] }) {
  const [shown, setShown] = useState(PAGE);
  if (!rows.length) return null;
  return (
    <Section title={title}>
      {rows.slice(0, shown).map((a) => <Person key={a.profile_id} absence={a} />)}
      {rows.length > shown && <Button kind="secondary" title="Ver más" onPress={() => setShown(shown + PAGE)} />}
    </Section>
  );
}

const WAITS = [{ days: 14, label: '2 semanas' }, { days: 30, label: '1 mes' }, { days: 90, label: '3 meses' }];

function Person({ absence: a }: { absence: Absence }) {
  const gym = useGym();
  const { profile } = useAuth();
  const now = today(gym.timezone);
  const follow = useAction(api.setFollowup);
  const [asking, setAsking] = useState(false);
  const snoozed = isSnoozed(a, now);
  const back = snoozed && isBack(a);
  const text = encodeURIComponent(absenceMessage(a, profile!.full_name, gym.name));
  const whatsapp = whatsappNumber(a.phone, gym.timezone);
  const detail = !snoozed ? absenceReason(a, now)
    : `Contacto: ${compactDate(a.contacted_on!, now)}. ${back ? `Vino el ${compactDate(a.last_visit!, now)}.` : `Aún no ha vuelto. Te lo recordaremos el ${compactDate(a.snoozed_until!, now)}.`}`;

  return (
    <Card>
      <Link href={{ pathname: '/manage/member/[id]', params: { id: a.profile_id } }} asChild>
        <Pressable style={styles.row}>
          <Avatar name={a.full_name} photo={a.photo} />
          <View style={{ flex: 1 }}>
            <Txt variant="strong">{a.full_name}</Txt>
            <Txt variant="small" tone="muted">{detail}</Txt>
          </View>
          {back && <Tag tone="success">Ha vuelto</Tag>}
        </Pressable>
      </Link>
      <ErrorNotice error={follow.error} />
      {asking ? (
        <View style={{ gap: 7 }}>
          <Txt variant="small">Si no vuelve, ¿cuándo te lo recordamos?</Txt>
          <View style={styles.wrap}>
            {WAITS.map(({ days, label }) => (
              <Button key={days} small title={label} label={`${label}: ${a.full_name}`} busy={follow.isPending}
                onPress={() => follow.mutate({ profile: a.profile_id, days }, { onSuccess: () => toast('Pasa a «Contactados»') })} />
            ))}
            <Button small kind="plain" title="Volver" onPress={() => setAsking(false)} />
          </View>
        </View>
      ) : (
        <View style={styles.wrap}>
          {!back && whatsapp && (
            <Button small kind="secondary" title="WhatsApp" label={`WhatsApp a ${a.full_name}`}
              onPress={() => Linking.openURL(`https://wa.me/${whatsapp}?text=${text}`)} />
          )}
          {!back && !!a.phone && (
            <Button small kind="secondary" title="Llamar" label={`Llamar a ${a.full_name}`}
              onPress={() => Linking.openURL(`tel:${a.phone!.replace(/[^\d+]/g, '')}`)} />
          )}
          {!back && !!a.email && (
            <Button small kind="secondary" title="Correo" label={`Correo a ${a.full_name}`}
              onPress={() => Linking.openURL(`mailto:${encodeURIComponent(a.email)}?subject=${encodeURIComponent(gym.name)}&body=${text}`)} />
          )}
          {snoozed ? (
            <Button small kind="plain" title="Quitar de contactados" label={`Quitar de contactados a ${a.full_name}`} busy={follow.isPending}
              onPress={() => follow.mutate({ profile: a.profile_id })} />
          ) : (
            <Button small title="Hecho" label={`Hecho: ya he contactado con ${a.full_name}`} onPress={() => setAsking(true)} />
          )}
        </View>
      )}
    </Card>
  );
}

/** Cuántos días sin venir son demasiados. Cada box tiene su ritmo. */
function Threshold() {
  const gym = useGym();
  const save = useAction(api.setAbsenceDays);
  const days = save.isPending ? save.variables.days : gym.absence_days;
  const options = [...new Set([7, 10, 14, 21, 30, days])].sort((a, b) => a - b);
  return (
    <Disclosure title="Cuándo avisar" detail={`A los ${days} días sin venir`}>
      <Choice label="Días sin venir" value={days} onChange={(value) => save.mutate({ id: gym.id, days: value })}
        options={options.map((value) => ({ value, label: String(value), spoken: `${value} días` }))} />
      <Txt variant="small" tone="muted">
        Los días en que está cerrado no cuentan. También sale quien viene la mitad que antes o menos, y no sale quien ya tiene otra clase reservada.
      </Txt>
      <ErrorNotice error={save.error} />
    </Disclosure>
  );
}
