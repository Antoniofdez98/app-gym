import { router } from 'expo-router';
import { ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Toggles } from '@/components/toggles';
import { Button, Choice, ErrorNotice, QueryState, Screen, Section, styles, Txt } from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import { longDay, plural, today } from '@/lib/format';
import type { Level, Modality } from '@/lib/planner/exercises';
import {
  blockLabel, blockOrder, focusLabel, focusText, formatLabel, gearLabel, generatePlan, levelLabel, modalityLabel, presets,
  type Focus, type PlanOptions,
} from '@/lib/planner/generate';
import { api, useAction, useWorkoutPlans } from '@/lib/queries';
import { useColors } from '@/theme';

const choices = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));

const initial: PlanOptions = {
  modality: 'crossfit', ...presets.crossfit, format: 'any', focus: ['full'], days: 1, minutes: 60, level: 2,
};

export default function Planning() {
  const { profile } = useAuth();
  const [options, setOptions] = useState(initial);
  const add = useAction(api.addWorkoutPlan);
  const plans = useWorkoutPlans();
  const set = (values: Partial<PlanOptions>) => setOptions({ ...options, ...values });
  const { modality, blocks, format, focus, days, minutes, level, gear } = options;

  const pickFocus = (next: Focus[]) => {
    // «Cuerpo entero» no se combina con las demás: ya las incluye.
    const added = next.find((f) => !focus.includes(f));
    set({ focus: added === 'full' ? ['full'] : next.filter((f) => f !== 'full' || next.length === 1) });
  };
  const generate = () => add.mutate(
    { profile_id: profile!.id, options, sessions: generatePlan(options, Math.floor(Math.random() * 2 ** 32)) },
    { onSuccess: (id) => router.push({ pathname: '/planning/[id]', params: { id } }) });

  return (
    <Screen onRefresh={plans.refetch}>
      <Choice label="Tipo de entrenamiento" value={modality} options={choices(modalityLabel)}
        onChange={(value: Modality) => set({ modality: value, ...presets[value] })} />
      <Toggles label="Qué quieres que lleve" value={blocks} onChange={(value) => set({ blocks: value })}
        options={blockOrder.map((value) => ({ value, label: blockLabel[value] }))} />
      {blocks.includes('wod') && (
        <Choice label="Formato del WOD" value={format} options={choices(formatLabel)} onChange={(value) => set({ format: value })} />
      )}
      <Toggles label="En qué te quieres enfocar" value={focus} options={choices(focusLabel)} onChange={pickFocus}
        hint={days > 1 ? 'Si marcas varios, se reparten entre los días.' : 'Puedes combinar varios.'} />
      <Choice label="Días" value={days} onChange={(value) => set({ days: value })}
        options={[1, 2, 3, 4, 5, 6].map((value) => ({ value, label: String(value) }))} />
      <Choice label="Duración de cada día" value={minutes} onChange={(value) => set({ minutes: value })}
        options={[30, 45, 60, 75, 90].map((value) => ({ value, label: `${value} min` }))} />
      <Choice label="Nivel" value={level} onChange={(value) => set({ level: value })}
        options={([1, 2, 3] as Level[]).map((value) => ({ value, label: levelLabel[value] }))} />
      <Toggles label="Material que hay" value={gear} options={choices(gearLabel)} onChange={(value) => set({ gear: value })}
        hint={gear.length ? undefined : 'Sin nada marcado, todo será con el peso del cuerpo.'} />
      <ErrorNotice error={add.error} />
      <Button title="Generar planning" busy={add.isPending} disabled={!blocks.length || !focus.length} onPress={generate} />
      <Section title="Tus últimos plannings">
        <QueryState query={plans} empty="Los que generes se guardan aquí. Solo los ves tú." />
        {plans.data?.map((plan) => <PlanRow key={plan.id} {...plan} />)}
      </Section>
    </Screen>
  );
}

function PlanRow({ id, options, created_at }: { id: string; options: PlanOptions; created_at: string }) {
  const colors = useColors();
  const { timezone } = useGym();
  const day = longDay(today(timezone, new Date(created_at)), today(timezone));
  return (
    <Pressable accessibilityRole="link" onPress={() => router.push({ pathname: '/planning/[id]', params: { id } })}
      style={({ pressed }) => [styles.card, styles.between, { backgroundColor: colors.surface }, pressed && { opacity: 0.6 }]}>
      <View style={{ flex: 1 }}>
        <Txt variant="strong">{`${modalityLabel[options.modality]}: ${focusText(options.focus).toLowerCase()}`}</Txt>
        <Txt variant="small" tone="muted">{`${day} · ${plural(options.days, 'día', 'días')} de ${options.minutes} min`}</Txt>
      </View>
      <ChevronRight color={colors.muted} size={20} />
    </Pressable>
  );
}
