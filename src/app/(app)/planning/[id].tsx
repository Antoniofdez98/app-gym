import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Bookmark, BookmarkCheck, RefreshCw, Tv } from '@/components/icons';
import { PublishPlan } from '@/components/publish-plan';
import { Button, Card, confirm, Empty, ErrorNotice, IconButton, QueryState, Screen, Section, styles, toast, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import {
  focusText, levelLabel, modalityLabel, rerollBlock, sessionMinutes, studioModalities, swapItem, type Block, type PlanSession,
} from '@/lib/planner/generate';
import { api, useAction, useWorkoutPlan, type WorkoutPlan } from '@/lib/queries';

const newSeed = () => Math.floor(Math.random() * 2 ** 32);
const close = () => router.dismissTo('/planning');

export default function PlanScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const plan = useWorkoutPlan(id);
  return (
    <Screen sub page="Tu planning" onRefresh={plan.refetch}>
      <QueryState query={plan} />
      {plan.data === null && <Empty>Este planning ya no existe.</Empty>}
      {plan.data && <Plan plan={plan.data} />}
    </Screen>
  );
}

function Plan({ plan }: { plan: WorkoutPlan }) {
  const { isStaff, profile } = useAuth();
  const save = useAction(api.updateWorkoutPlan);
  const remove = useAction(api.deleteWorkoutPlan);
  const keep = useAction(api.keepWorkoutPlan);
  const { id, options } = plan;
  const saved = keep.isPending ? keep.variables.saved : plan.saved;
  // Mientras se guarda un cambio ya se ve puesto; si falla, vuelve lo anterior.
  const sessions = save.isPending ? save.variables.sessions : plan.sessions;
  const change = (next: PlanSession[]) => save.mutate({ id, sessions: next });

  return (
    <>
      <View style={{ gap: 4 }}>
        <Txt variant="display">{`${modalityLabel[options.modality]}: ${focusText(options.focus).toLowerCase()}`}</Txt>
        <Txt variant="small" tone="muted">
          {`Nivel ${levelLabel[options.level].toLowerCase()}. ${options.modality === 'yoga'
            ? 'Adapta cada postura a quien la hace, sobre todo con embarazo, lesiones, osteoporosis, tensión alta o glaucoma.'
            : studioModalities.includes(options.modality) ? 'Adapta cada ejercicio a quien lo hace, sobre todo con embarazo, lesiones u osteoporosis.'
            : 'Los pesos son orientativos, hombre/mujer: ajústalos y pregunta a tu entrenador o entrenadora si tienes alguna molestia.'}`}
        </Txt>
      </View>
      <View style={{ alignItems: 'flex-start' }}>
        <Button small kind="secondary" icon={saved ? BookmarkCheck : Bookmark} title={saved ? 'Guardado' : 'Guardar'}
          label={saved ? 'Quitar de guardados' : 'Guardar este planning'} disabled={keep.isPending}
          onPress={() => keep.mutate({ id, saved: !saved }, { onSuccess: () => toast(saved ? 'Quitado de guardados' : 'Guardado en Planning') })} />
      </View>
      <ErrorNotice error={save.error ?? keep.error ?? remove.error} />
      {sessions.map((session, s) => (
        <Section key={s} title={sessions.length > 1 ? `Día ${s + 1}: ${focusText(session.focus).toLowerCase()}` : `${sessionMinutes(session)} minutos`}
          action={<Button small kind="secondary" icon={Tv} title="Pizarra" label={`Ver el día ${s + 1} en la pizarra`}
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
        onPress={() => confirm('¿Borrar este planning?', 'Lo que ya hayas publicado se queda.', 'Borrar',
          // Con mutateAsync porque esta parte se desmonta al borrarse, y `onSuccess` no llegaría a llamarse.
          () => remove.mutateAsync(id).then(close, () => {}))} />
    </>
  );
}

function BlockCard({ block, disabled, onReroll, onSwap }: {
  block: Block; disabled: boolean; onReroll: () => void; onSwap: (item: number) => void;
}) {
  return (
    <Card>
      <View style={styles.between}>
        <View style={{ flexShrink: 1 }}>
          <Txt variant="heading">{block.title}</Txt>
          <Txt variant="small" tone="muted">{`${block.minutes} min`}</Txt>
        </View>
        <Button small kind="secondary" title="Otra versión" label={`Otra versión de ${block.title}`} disabled={disabled} onPress={onReroll} />
      </View>
      <Txt>{block.detail}</Txt>
      {block.items.map((item, i) => (
        <View key={item.name} style={styles.between}>
          <View style={{ flex: 1 }}>
            <Txt variant="strong">{item.name}</Txt>
            {!!item.dose && <Txt variant="small" tone="muted">{item.dose}</Txt>}
          </View>
          <IconButton icon={RefreshCw} label={`Cambiar ${item.name}`} disabled={disabled} onPress={() => onSwap(i)} />
        </View>
      ))}
    </Card>
  );
}
