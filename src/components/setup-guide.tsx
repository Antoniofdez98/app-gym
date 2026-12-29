import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useGym } from '@/lib/auth';
import { useClassTypes, useContractToAccept, useMembers, usePlans, useTemplates, useWaitingMembers } from '@/lib/queries';
import { useWords } from '@/lib/words';
import { useColors } from '@/theme';

import { Check, X } from './icons';
import { IconButton, List, Row, Section, Txt } from './ui';

const hiddenKey = (gym: string) => `setup-hidden:${gym}`;
const doneKey = (gym: string) => `setup-done:${gym}`;

/** Los pasos, en orden, y cuáles están hechos según lo que ya tiene el centro. */
const stepsFor = (activities: readonly string[], has: { types: number; templates: number; plans: number; people: number }) => [
  { title: 'Crea tus actividades', detail: `${activities.slice(0, 3).join(', ')}…`, href: '/manage/schedule', done: has.types > 0 },
  { title: 'Monta el horario semanal', detail: 'Qué días y a qué horas hay clase', href: '/manage/schedule', done: has.templates > 0 },
  { title: 'Crea tus tarifas', detail: 'Hacen falta para que tus socios reserven', href: '/manage/plans', done: has.plans > 0 },
  { title: 'Invita a tus socios', detail: 'Mándales el enlace y acepta su alta', href: '/manage/members', done: has.people > 0 },
] as const;

// Lo que el dispositivo apunta al completarla: cuántos pasos tenía. Si un día hay uno más, vuelve a mirar si falta.
const DONE = String(stepsFor([], { types: 0, templates: 0, plans: 0, people: 0 }).length);

/** Lo que le falta a un box recién creado para que alguien pueda reservar, en orden. Desaparece al completarlo. */
export function SetupGuide() {
  const gym = useGym();
  return <Guide key={gym.id} gym={gym.id} />;
}

/**
 * Saber qué falta cuesta cinco consultas. Un centro en marcha no las paga cada vez que abre la app: cuando la guía
 * se completa o se oculta, el dispositivo lo recuerda y deja de pedirlas.
 */
function Guide({ gym }: { gym: string }) {
  const [hidden, setHidden] = useState(() => localStorage.getItem(hiddenKey(gym)) === '1');
  const [done] = useState(() => localStorage.getItem(doneKey(gym)) === DONE);
  // El contrato puede llegar con todo lo demás ya hecho: entonces la guía vuelve, con ese paso.
  const contract = !!useContractToAccept().data?.required;
  if (hidden || (done && !contract)) return null;
  const hide = () => {
    localStorage.setItem(hiddenKey(gym), '1');
    setHidden(true);
  };
  return <Steps gym={gym} contract={contract} onHide={hide} />;
}

function Steps({ gym, contract, onHide }: { gym: string; contract: boolean; onHide: () => void }) {
  const types = useClassTypes().data;
  const templates = useTemplates().data;
  const plans = usePlans().data;
  const members = useMembers('active', '').data;
  const waiting = useWaitingMembers().data;
  const { place, activities } = useWords();
  const steps = types && templates && plans && members && waiting && [
    ...(contract ? [{ title: 'Acepta el contrato de datos', detail: 'Hace falta para añadir socios', href: '/manage/contract', done: false } as const] : []),
    ...stepsFor(activities, {
      types: types.length, templates: templates.length, plans: plans.length,
      people: members.filter((m) => m.role === 'athlete').length + waiting.length,
    }),
  ];
  const done = steps ? steps.filter((step) => step.done).length : 0;
  const complete = !!steps && done === steps.length;
  useEffect(() => {
    if (complete) localStorage.setItem(doneKey(gym), DONE);
  }, [complete, gym]);
  if (!steps || complete) return null;

  const next = steps.findIndex((step) => !step.done);
  return (
    <Section title={`Pon en marcha tu ${place}`} action={<IconButton icon={X} label="Ocultar la guía" tone="muted" onPress={onHide} />}>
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
