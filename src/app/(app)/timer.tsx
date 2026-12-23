import { useLocalSearchParams } from 'expo-router';

import { TimerPanel } from '@/components/timer';
import { QueryState, Screen, Txt } from '@/components/ui';
import { useWod } from '@/lib/queries';

/** El cronómetro suelto o, si se abre desde un WOD, ya puesto como pide su texto. */
export default function TimerScreen() {
  const { wod: id } = useLocalSearchParams<{ wod?: string }>();
  const wod = useWod(id);
  const loading = !!id && wod.isPending;
  return (
    <Screen sub title="Cronómetro">
      {loading ? <QueryState query={wod} /> : (
        <>
          <TimerPanel text={wod.data?.description} />
          {wod.data && (
            <>
              <Txt variant="heading">{wod.data.title}</Txt>
              <Txt selectable style={{ fontSize: 18, lineHeight: 27 }}>{wod.data.description}</Txt>
            </>
          )}
        </>
      )}
    </Screen>
  );
}
