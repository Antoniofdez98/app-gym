import { useState } from 'react';

import { useGym } from '@/lib/auth';
import { addDays, longDay, parseDate, shortDate, today, trainingDays, weekdayName } from '@/lib/format';
import { toWod, type PlanOptions, type PlanSession } from '@/lib/planner/generate';
import { api, useAction } from '@/lib/queries';

import { ClassTypePicker } from './pickers';
import { Toggles } from './toggles';
import { Button, Card, Choice, ErrorNotice, Field, Notice, Section, Txt } from './ui';

/** Convierte cada día del planning en un WOD del box. */
export function PublishPlan({ options, sessions }: { options: PlanOptions; sessions: PlanSession[] }) {
  const gym = useGym();
  const [first, setFirst] = useState(shortDate(addDays(today(gym.timezone), 1)));
  const [weekdays, setWeekdays] = useState([1, 2, 3, 4, 5, 6]);
  const [classType, setClassType] = useState<string | null>(null);
  const [published, setPublished] = useState(true);
  const publish = useAction(api.addWods);

  const several = sessions.length > 1;
  const start = parseDate(first);
  const days = !start ? [] : several ? trainingDays(start, weekdays, sessions.length) : [start];

  return (
    <Section title="Llevarlo a la planificación del box">
      <Card>
        <Field label={several ? 'Primer día (día/mes/año)' : 'Día (día/mes/año)'} value={first} onChangeText={setFirst} />
        {several && (
          <Toggles label="Días de la semana en que se entrena" value={weekdays} onChange={setWeekdays}
            options={[1, 2, 3, 4, 5, 6, 7].map((value) => ({ value, label: weekdayName(value) }))} />
        )}
        <ClassTypePicker value={classType} onChange={setClassType} anyLabel="Todas" />
        <Choice label="Visibilidad" value={published} onChange={setPublished}
          options={[{ value: true, label: 'Publicado' }, { value: false, label: 'Borrador, solo personal' }]} />
        {several && days.length > 0 && <Txt tone="muted">{days.map((day, i) => `Día ${i + 1}: ${longDay(day)}`).join('\n')}</Txt>}
        <ErrorNotice error={publish.error} />
        {publish.isSuccess && (
          <Notice tone="success">Hecho. Lo tienes en la pestaña WOD, donde puedes retocar cada día.</Notice>
        )}
        <Button title={published ? 'Publicar como WOD' : 'Guardar como borrador'} busy={publish.isPending}
          disabled={!days.length || publish.isSuccess}
          onPress={() => publish.mutate(sessions.map((session, i) => ({
            gym_id: gym.id, day: days[i], class_type_id: classType, published, ...toWod(options, session),
          })))} />
      </Card>
    </Section>
  );
}
