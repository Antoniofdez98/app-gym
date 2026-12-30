import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Check } from '@/components/icons';
import { Avatar, Button, Card, Choice, Empty, ErrorNotice, Field, List, Option, QueryState, Screen, Section, styles, toast, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { REASONS, type Reason, type ReportKind } from '@/lib/content-reports';
import { api, useAction, useAnnouncements, useAttendees, useRanking, useWod } from '@/lib/queries';
import { useColors } from '@/theme';

type Target = { kind: ReportKind; id: string | null };
type Params = { session?: string; wod?: string; announcement?: string };

/** Denunciar algo que se ha visto: a alguien de una clase o de un ranking, un entrenamiento, un aviso o lo que sea del centro. */
export default function Report() {
  const { session, wod, announcement } = useLocalSearchParams<Params>();
  return (
    <Screen sub title="Denunciar">
      {session ? <FromSession id={session} /> : wod ? <FromWod id={wod} /> : announcement ? <FromAnnouncement id={announcement} />
        : <Form target={{ kind: 'centre', id: null }} />}
    </Screen>
  );
}

type Person = { profile_id: string; name: string; is_me: boolean; photo?: string | null };

function FromSession({ id }: { id: string }) {
  const attendees = useAttendees(id);
  const [target, setTarget] = useState<Target | null>(null);
  const others = attendees.data?.filter((a) => !a.is_me);
  return (
    <>
      <QueryState query={attendees} />
      {others?.length === 0 && <Empty>No hay nadie más en esta clase.</Empty>}
      {!!others?.length && (
        <>
          <Section title="¿A quién denuncias?"><Targets people={others} value={target} onChange={setTarget} /></Section>
          <Form target={target} />
        </>
      )}
    </>
  );
}

function FromWod({ id }: { id: string }) {
  const wod = useWod(id);
  const ranking = useRanking(id);
  const [target, setTarget] = useState<Target | null>(null);
  const query = { isPending: wod.isPending || ranking.isPending, error: wod.error ?? ranking.error, data: wod.data,
    refetch: () => Promise.all([wod.refetch(), ranking.refetch()]) };
  return (
    <>
      <QueryState query={query} />
      {wod.data === null && <Empty>Esto ya no existe.</Empty>}
      {wod.data && ranking.data && (
        <>
          <Section title="¿Qué denuncias?">
            <Targets workout={{ id, title: wod.data.title }} people={ranking.data.filter((r) => !r.is_me)} value={target} onChange={setTarget} />
          </Section>
          <Form target={target} />
        </>
      )}
    </>
  );
}

function FromAnnouncement({ id }: { id: string }) {
  const news = useAnnouncements();
  const shown = news.data?.find((n) => n.id === id);
  return (
    <>
      <QueryState query={news} />
      {news.data && !shown && <Empty>Este aviso ya no existe.</Empty>}
      {shown && (
        <>
          <Card style={{ gap: 2 }}>
            <Txt variant="strong">{shown.title}</Txt>
            {!!shown.body && <Txt>{shown.body}</Txt>}
          </Card>
          <Form target={{ kind: 'announcement', id }} />
        </>
      )}
    </>
  );
}

function Targets({ workout, people, value, onChange }: {
  workout?: { id: string; title: string }; people: Person[]; value: Target | null; onChange: (target: Target) => void;
}) {
  const colors = useColors();
  const row = (kind: ReportKind, id: string, name: string, photo?: string | null) => {
    const checked = value?.id === id;
    return (
      <Option key={id} role="radio" checked={checked} label={name} onPress={() => onChange({ kind, id })} style={styles.item}>
        {kind === 'person' && <Avatar name={name} photo={photo} />}
        <Txt variant={checked ? 'strong' : 'body'} style={{ flex: 1 }}>{name}</Txt>
        {checked && <Check color={colors.accent} size={21} />}
      </Option>
    );
  };
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Qué denuncias">
      <List>
        {workout && row('workout', workout.id, `El texto de «${workout.title}»`)}
        {people.map((p) => row('person', p.profile_id, p.name, p.photo))}
      </List>
    </View>
  );
}

function Form({ target }: { target: Target | null }) {
  const gym = useGym();
  const [reason, setReason] = useState<Reason | null>(null);
  const [details, setDetails] = useState('');
  const send = useAction(api.reportContent, { first: [] });
  const centre = target?.kind === 'centre';
  const submit = () => {
    if (!target || !reason) return;
    send.mutate({ gym: gym.id, ...target, reason, details: details.trim() }, {
      onSuccess: () => {
        toast('Denuncia enviada');
        if (router.canGoBack()) router.back();
        else router.replace('/');
      },
    });
  };
  return (
    <View style={styles.form}>
      {centre && <Txt>Cuenta qué has visto y dónde. Si es una persona, un aviso o un entrenamiento, es más rápido con el «Denunciar» de esa misma pantalla.</Txt>}
      <Choice<Reason | null> label="¿Por qué?" value={reason} onChange={setReason} options={[...REASONS]} />
      <Field label={centre ? '¿Qué has visto y dónde?' : 'Cuéntalo (opcional)'} value={details} onChangeText={setDetails} maxLength={500}
        multiline style={{ minHeight: 100 }} />
      <Txt variant="small" tone="muted">
        {target?.kind === 'person' ? 'La revisa la administración de tu centro o, si denuncias a alguien que lo administra, el equipo de Barzen. No les decimos quién la envía.'
          : 'La revisa el equipo de Barzen, no tu centro. No se le dice quién la envía.'}
      </Txt>
      <ErrorNotice error={send.error} />
      <Button title="Enviar denuncia" busy={send.isPending} onPress={submit}
        needs={{ 'elegir qué denuncias': !!target, 'el motivo': !!reason, ...(centre && { 'decir qué has visto': !!details.trim() }) }} />
    </View>
  );
}
