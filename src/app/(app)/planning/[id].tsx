import { router, useLocalSearchParams } from 'expo-router';
import { RefreshCw } from 'lucide-react-native';
import { Pressable, View } from 'react-native';

import { PublishPlan } from '@/components/publish-plan';
import { Button, Card, confirm, ErrorNotice, QueryState, Screen, Section, styles, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  focusText, levelLabel, modalityLabel, rerollBlock, sessionMinutes, swapItem, type Block, type PlanSession,
} from '@/lib/planner/generate';
import { api, useAction, useWorkoutPlan, type WorkoutPlan } from '@/lib/queries';
import { useColors } from '@/theme';

const newSeed = () => Math.floor(Math.random() * 2 ** 32);
const close = () => router.dismissTo('/planning');

export default function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const plan = useWorkoutPlan(id);
  return (
    <Screen onRefresh={plan.refetch}>
      <QueryState query={plan} />
      {plan.data === null && <Txt tone="muted">Este planning ya no existe.</Txt>}
      {plan.data && <Plan plan={plan.data} />}
    </Screen>
  );
}

function Plan({ plan }: { plan: WorkoutPlan }) {
  const { isStaff, profile } = useAuth();
  const save = useAction(api.updateWorkoutPlan);
  const remove = useAction(api.deleteWorkoutPlan);
  const { id, options } = plan;
  // Mientras se guarda un cambio ya se ve puesto; si falla, vuelve lo anterior.
  const sessions = save.isPending ? save.variables.sessions : plan.sessions;
  const change = (next: PlanSession[]) => save.mutate({ id, sessions: next });

  return (
    <>
      <View style={{ gap: 4 }}>
        <Txt variant="display">{`${modalityLabel[options.modality]}: ${focusText(options.focus).toLowerCase()}`}</Txt>
        <Txt variant="small" tone="muted">
          {`Nivel ${levelLabel[options.level].toLowerCase()}. Los pesos son orientativos, hombre/mujer: ajústalos y pregunta en el box si tienes alguna molestia.`}
        </Txt>
      </View>
      <ErrorNotice error={save.error ?? remove.error} />
      {sessions.map((session, s) => (
        <Section key={s} title={sessions.length > 1 ? `Día ${s + 1}: ${focusText(session.focus).toLowerCase()}` : `${sessionMinutes(session)} minutos`}
          action={<Button small kind="secondary" title="Pizarra" label={`Ver el día ${s + 1} en la pizarra`}
            onPress={() => router.push({ pathname: '/board', params: { plan: id, day: String(s) } })} />}>
          {session.blocks.map((block, b) => (
            <BlockCard key={block.kind} block={block} disabled={save.isPending}
              onReroll={() => change(rerollBlock(options, sessions, s, b, newSeed()))}
              onSwap={(i) => change(swapItem(options, sessions, s, b, i, newSeed()))} />
          ))}
        </Section>
      ))}
      {isStaff && plan.profile_id === profile?.id && <PublishPlan options={options} sessions={sessions} />}
      <Button kind="danger" title="Borrar planning" busy={remove.isPending}
        onPress={() => confirm('¿Borrar este planning?', 'Lo que ya hayas publicado como WOD se queda.', 'Borrar',
          // Con mutateAsync porque esta parte se desmonta al borrarse, y `onSuccess` no llegaría a llamarse.
          () => remove.mutateAsync(id).then(close, () => {}))} />
    </>
  );
}

function BlockCard({ block, disabled, onReroll, onSwap }: {
  block: Block; disabled: boolean; onReroll: () => void; onSwap: (item: number) => void;
}) {
  const colors = useColors();
  return (
    <Card>
      <View style={styles.between}>
        <View style={{ flexShrink: 1 }}>
          <Txt variant="heading">{block.title}</Txt>
          <Txt variant="small" tone="muted">{`${block.minutes} min`}</Txt>
        </View>
        <Pressable accessibilityRole="button" accessibilityLabel={`Otra versión de ${block.title}`} hitSlop={8} disabled={disabled} onPress={onReroll}>
          <Txt variant="small" tone="primary">Otra versión</Txt>
        </Pressable>
      </View>
      <Txt>{block.detail}</Txt>
      {block.items.map((item, i) => (
        <View key={item.name} style={styles.between}>
          <View style={{ flex: 1 }}>
            <Txt variant="strong">{item.name}</Txt>
            {!!item.dose && <Txt variant="small" tone="muted">{item.dose}</Txt>}
          </View>
          <Pressable accessibilityRole="button" accessibilityLabel={`Cambiar ${item.name}`} hitSlop={12} disabled={disabled} onPress={() => onSwap(i)}>
            <RefreshCw color={colors.primary} size={19} />
          </Pressable>
        </View>
      ))}
    </Card>
  );
}
