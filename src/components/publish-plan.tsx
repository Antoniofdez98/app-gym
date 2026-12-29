import { useState } from 'react';

import { useGym } from '@/lib/auth';
import { addDays, longDay, today, trainingDays, weekdayName } from '@/lib/format';
import { toWod, type PlanOptions, type PlanSession } from '@/lib/planner/generate';
import { api, useAction } from '@/lib/queries';
import { useWords } from '@/lib/words';

import { DateField } from './date-field';
import { ClassTypePicker } from './pickers';
import { Toggles } from './toggles';
import { Button, Choice, Disclosure, ErrorNotice, Notice, Txt } from './ui';

/** Convierte cada día del planning en un entrenamiento publicado. */
export function PublishPlan({ options, sessions }: { options: PlanOptions; sessions: PlanSession[] }) {
  const gym = useGym();
  const { place, workout } = useWords();
  const [first, setFirst] = useState(addDays(today(gym.timezone), 1));
  const [weekdays, setWeekdays] = useState([1, 2, 3, 4, 5, 6]);
  const [classType, setClassType] = useState<string | null>(null);
  const [published, setPublished] = useState(true);
  const publish = useAction(api.addWods, { first: [] });

  const several = sessions.length > 1;
  const days = several ? trainingDays(first, weekdays, sessions.length) : [first];

  return (
    <Disclosure title={`Publicarlo en el ${place}`} detail={`Cada día del planning sale en «${workout}»`}>
        <DateField label={several ? 'Primer día' : 'Día'} value={first} onChange={setFirst} />
        {several && (
          <Toggles label="Días de la semana en que se entrena" value={weekdays} onChange={setWeekdays}
            options={[1, 2, 3, 4, 5, 6, 7].map((value) => ({ value, label: weekdayName(value).slice(0, 3), spoken: weekdayName(value) }))} />
        )}
        <ClassTypePicker value={classType} onChange={setClassType} anyLabel="Todas" />
        <Choice label="Quién lo ve" value={published} onChange={setPublished}
          options={[{ value: true, label: `Todo el ${place}` }, { value: false, label: 'Borrador, solo personal' }]} />
        {several && days.length > 0 && <Txt tone="muted">{days.map((day, i) => `Día ${i + 1}: ${longDay(day)}`).join('\n')}</Txt>}
        <ErrorNotice error={publish.error} />
        {publish.isSuccess && (
          <Notice tone="success">{`Hecho. Lo tienes en la pestaña ${workout}, donde puedes retocar cada día.`}</Notice>
        )}
        <Button title={published ? 'Publicar' : 'Guardar como borrador'} busy={publish.isPending}
          disabled={!days.length || publish.isSuccess}
          onPress={() => publish.mutate(sessions.map((session, i) => ({
            gym_id: gym.id, day: days[i], class_type_id: classType, published, ...toWod(options, session),
          })))} />
    </Disclosure>
  );
}
