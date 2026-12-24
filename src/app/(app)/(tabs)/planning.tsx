import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { Toggles } from '@/components/toggles';
import { Button, Choice, Columns, Disclosure, ErrorNotice, List, QueryState, Row, Screen, Section, styles, useWide } from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import { longDay, plural, today } from '@/lib/format';
import type { Level, Modality } from '@/lib/planner/exercises';
import {
  blockName, blocksFor, focusesFor, focusLabel, focusText, formatLabel, gearFor, gearLabel, generatePlan, levelLabel, modalityLabel, presets,
  type Focus, type PlanOptions,
} from '@/lib/planner/generate';
import { api, useAction, useWorkoutPlans } from '@/lib/queries';
import { useWords } from '@/lib/words';

const choices = <T extends string>(labels: Record<T, string>) =>
  (Object.keys(labels) as T[]).map((value) => ({ value, label: labels[value] }));

const initial = (modality: Modality): PlanOptions => ({
  modality, ...presets[modality], format: 'any', focus: ['full'], days: 1, minutes: 60, level: 2,
});

/** La clave reinicia las opciones al cambiar de centro: cada uno ofrece las suyas. */
export default function Planning() {
  const { id, kind } = useGym();
  return <PlanningForm key={`${id}${kind}`} />;
}

function PlanningForm() {
  const { profile } = useAuth();
  const own = useWords().modalities;
  const [options, setOptions] = useState(() => initial(own[0]));
  /** Las del centro bastan casi siempre; el resto sale con «Otros». */
  const [others, setOthers] = useState(false);
  const add = useAction(api.addWorkoutPlan);
  const plans = useWorkoutPlans();
  const wide = useWide();
  const { timezone } = useGym();
  const dayOf = (moment: string) => longDay(today(timezone, new Date(moment)), today(timezone));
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

  const essentials = (
    <View style={styles.form}>
      <Choice<Modality | null> label="Tipo de entrenamiento" value={modality}
        options={[...own, ...(others ? (Object.keys(modalityLabel) as Modality[]).filter((m) => !own.includes(m)) : [])]
          .map((value): { value: Modality | null; label: string } => ({ value, label: modalityLabel[value] }))
          .concat(others ? [] : [{ value: null, label: 'Otros' }])}
        onChange={(value) => (value === null ? setOthers(true) : set({
          modality: value, ...presets[value], focus: focus.every((f) => focusesFor(value).includes(f)) ? focus : ['full'],
        }))} />
      <Toggles label="En qué te quieres enfocar" value={focus} options={focusesFor(modality).map((value) => ({ value, label: focusLabel[value] }))} onChange={pickFocus}
        hint={days > 1 ? 'Si marcas varios, se reparten entre los días.' : 'Puedes combinar varios.'} />
      <Choice label="Días" value={days} onChange={(value) => set({ days: value })}
        options={[1, 2, 3, 4, 5, 6].map((value) => ({ value, label: String(value) }))} />
      <Choice label="Duración de cada día" value={minutes} onChange={(value) => set({ minutes: value })}
        options={[30, 45, 60, 75, 90].map((value) => ({ value, label: `${value} min` }))} />
      <Choice label="Nivel" value={level} onChange={(value) => set({ level: value })}
        options={([1, 2, 3] as Level[]).map((value) => ({ value, label: levelLabel[value] }))} />
    </View>
  );
  const button = (
    <Button title="Generar planning" busy={add.isPending} onPress={generate}
      needs={{ 'elegir al menos un bloque': blocks.length > 0, 'elegir un enfoque': focus.length > 0 }} />
  );
  return (
    <Screen title="Planning" columns onRefresh={plans.refetch} footer={wide ? undefined : button}>
      <Columns
        main={(
          <>
            {essentials}
            {/* Vienen ya elegidos según el tipo: casi nadie necesita tocarlos. */}
            <Disclosure title={blocks.includes('wod') ? 'Bloques, formato y material' : 'Bloques y material'} detail={blocks.map((block) => blockName(block, modality)).join(', ')}>
              <Toggles label="Qué quieres que lleve" value={blocks} onChange={(value) => set({ blocks: value })}
                options={blocksFor(modality).map((value) => ({ value, label: blockName(value, modality) }))} />
              {blocks.includes('wod') && (
                <Choice label="Formato del WOD" value={format} options={choices(formatLabel)} onChange={(value) => set({ format: value })} />
              )}
              {gearFor(modality).length > 0 && (
                <Toggles label="Material que hay" value={gear} onChange={(value) => set({ gear: value })}
                  options={gearFor(modality).map((value) => ({ value, label: gearLabel[value] }))}
                  hint={gear.length ? undefined : 'Sin nada marcado, todo será con el peso del cuerpo.'} />
              )}
            </Disclosure>
            <ErrorNotice error={add.error} />
            {wide && button}
          </>
        )}
        aside={(
          <Section title="Tus últimos plannings">
            <QueryState query={plans} empty="Los que generes se guardan aquí. Solo los ves tú." />
            {!!plans.data?.length && (
              <List>
                {plans.data.map((plan) => (
                  <Row key={plan.id} href={{ pathname: '/planning/[id]', params: { id: plan.id } }}
                    title={`${modalityLabel[plan.options.modality]}: ${focusText(plan.options.focus).toLowerCase()}`}
                    detail={`${dayOf(plan.created_at)}, ${plural(plan.options.days, 'día', 'días')} de ${plan.options.minutes} min`} />
                ))}
              </List>
            )}
          </Section>
        )} />
    </Screen>
  );
}
