import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useGym } from '@/lib/auth';
import { useClassTypes, useContractToAccept, useMembers, usePlans, useTemplates, useWaitingMembers } from '@/lib/queries';
import { useWords } from '@/lib/words';
import { useColors } from '@/theme';

import { Check, X } from './icons';
import { IconButton, List, Row, Section, Txt } from './ui';

const hiddenKey = (gym: string) => `setup-hidden:${gym}`;

/** Lo que le falta a un box recién creado para que alguien pueda reservar, en orden. Desaparece al completarlo. */
export function SetupGuide() {
  const gym = useGym();
  return <Guide key={gym.id} gym={gym.id} />;
}

function Guide({ gym }: { gym: string }) {
  const [hidden, setHidden] = useState(() => localStorage.getItem(hiddenKey(gym)) === '1');
  const types = useClassTypes().data;
  const templates = useTemplates().data;
  const plans = usePlans().data;
  const members = useMembers('active', '').data;
  const waiting = useWaitingMembers().data;
  const contract = useContractToAccept().data;
  const { place, activities } = useWords();
  if (hidden || !types || !templates || !plans || !members || !waiting) return null;

  const steps = [
    ...(contract?.required ? [{ title: 'Acepta el contrato de datos', detail: 'Hace falta para añadir socios', href: '/manage/contract', done: false } as const] : []),
    { title: 'Crea tus actividades', detail: `${activities.slice(0, 3).join(', ')}…`, href: '/manage/schedule', done: types.length > 0 },
    { title: 'Monta el horario semanal', detail: 'Qué días y a qué horas hay clase', href: '/manage/schedule', done: templates.length > 0 },
    { title: 'Crea tus tarifas', detail: 'Hacen falta para que tus socios reserven', href: '/manage/plans', done: plans.length > 0 },
    { title: 'Invita a tus socios', detail: 'Mándales el enlace y acepta su alta', href: '/manage/members', done: members.some((m) => m.role === 'athlete') || waiting.length > 0 },
  ] as const;
  const done = steps.filter((step) => step.done).length;
  if (done === steps.length) return null;
  const next = steps.findIndex((step) => !step.done);
  const hide = () => {
    localStorage.setItem(hiddenKey(gym), '1');
    setHidden(true);
  };
  return (
    <Section title={`Pon en marcha tu ${place}`} action={<IconButton icon={X} label="Ocultar la guía" tone="muted" onPress={hide} />}>
      <Txt tone="muted">{`${done} de ${steps.length} pasos hechos. Al terminar, tus socios podrán reservar.`}</Txt>
      <List>
        {steps.map((step, index) => (
          <Row key={step.title} href={step.href} left={<Step number={index + 1} done={step.done} current={index === next} />}
            title={step.title} detail={step.done ? 'Hecho' : step.detail} strong={!step.done} />
        ))}
      </List>
    </Section>
  );
}

function Step({ number, done, current }: { number: number; done: boolean; current: boolean }) {
  const colors = useColors();
  const [background, color] = done ? [colors.successSoft, colors.success]
    : current ? [colors.primary, colors.onPrimary] : [colors.sunken, colors.text];
  return (
    <View style={[styles.step, { backgroundColor: background }]}>
      {done ? <Check color={color} size={18} /> : <Txt variant="small" style={{ color }}>{String(number)}</Txt>}
    </View>
  );
}

const styles = StyleSheet.create({
  step: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
