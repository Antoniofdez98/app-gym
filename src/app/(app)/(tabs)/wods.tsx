import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ChevronLeft, ChevronRight, Plus, Timer, Tv } from '@/components/icons';
import { MyRecords } from '@/components/records';
import { Button, Card, Empty, IconButton, QueryState, Screen, Segments, styles, Tag, Txt } from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import { addDays, formatScore, longDay, scoreTypeLabel, today, type Day } from '@/lib/format';
import { useWods } from '@/lib/queries';
import { useWords } from '@/lib/words';

type Mode = 'wod' | 'records';

export default function Wods() {
  const params = useLocalSearchParams<{ view?: Mode }>();
  const words = useWords();
  // Las marcas son de fuerza y de benchmarks: en un estudio no salen.
  const view = (words.scored && params.view) || 'wod';
  const { isStaff } = useAuth();
  const now = today(useGym().timezone);
  const [picked, setDay] = useState<Day | null>(null);
  const day = picked ?? now;
  const queryClient = useQueryClient();
  const add = () => router.push({ pathname: '/manage/wod', params: { day } });
  return (
    <Screen title={words.workout} onRefresh={() => queryClient.invalidateQueries()}
      action={(
        <View style={[styles.row, { gap: 4 }]}>
          <IconButton icon={Timer} label="Cronómetro" onPress={() => router.push('/timer')} />
          {isStaff && view === 'wod' && <Button small icon={Plus} title="Añadir" label={words.new} onPress={add} />}
        </View>
      )}>
      {words.scored && (
        <Segments label="Qué ver" value={view} onChange={(value) => router.setParams({ view: value })}
          options={[{ value: 'wod', label: `${words.workout} del día` }, { value: 'records', label: 'Mis marcas' }]} />
      )}
      {view === 'records' ? <MyRecords /> : <DayWods day={day} now={now} setDay={setDay} add={add} />}
    </Screen>
  );
}

function DayWods({ day, now, setDay, add }: { day: Day; now: Day; setDay: (day: Day | null) => void; add: () => void }) {
  const { isStaff } = useAuth();
  const words = useWords();
  const wods = useWods(day);

  return (
    <>
      <View style={[styles.between, { marginHorizontal: -10 }]}>
        <IconButton icon={ChevronLeft} label="Día anterior" onPress={() => setDay(addDays(day, -1))} />
        <View style={{ alignItems: 'center' }}>
          <Txt variant="heading" aria-live="polite">{longDay(day, now)}</Txt>
          {day !== now && <Button small kind="plain" title="Volver a hoy" onPress={() => setDay(null)} />}
        </View>
        <IconButton icon={ChevronRight} label="Día siguiente" onPress={() => setDay(addDays(day, 1))} />
      </View>
      <QueryState query={wods} />
      {wods.data?.length === 0 && (
        <Empty action={isStaff ? <Button small title={words.new} onPress={add} /> : undefined}>
          {day > now ? 'Todavía no se ha publicado nada para este día.' : 'No hay nada publicado para este día.'}
        </Empty>
      )}
      {wods.data?.map((wod) => {
        const mine = wod.wod_results[0];
        return (
          <Card key={wod.id} style={{ padding: 20, gap: 16 }}>
            <View style={{ gap: 4 }}>
              <View style={styles.between}>
                <Txt variant="display" style={{ flexShrink: 1 }}>{wod.title}</Txt>
                {!wod.published && <Tag tone="warning">Borrador</Tag>}
              </View>
              <Txt variant="small" tone="muted">
                {[wod.class_types?.name, (words.scored || wod.score_type !== 'none') && scoreTypeLabel[wod.score_type]].filter(Boolean).join(', ')}
              </Txt>
            </View>
            <Txt selectable style={{ fontSize: 18, lineHeight: 27 }}>{wod.description}</Txt>
            {mine && (
              <View style={styles.row}>
                <Tag tone="success">
                  {`Tu resultado: ${formatScore(wod.score_type, mine.score, mine.extra_reps)} ${mine.rx ? 'RX' : 'escalado'}`}
                </Tag>
              </View>
            )}
            {wod.score_type !== 'none' && wod.published && (
              <Button title={mine ? 'Mi resultado y ranking' : 'Apuntar resultado'} kind={mine ? 'secondary' : 'primary'}
                onPress={() => router.push({ pathname: '/wod/[id]', params: { id: wod.id } })} />
            )}
            <View style={styles.wrap}>
              <Button small kind="secondary" icon={Timer} title="Cronómetro" label={`Cronómetro para ${wod.title}`}
                onPress={() => router.push({ pathname: '/timer', params: { wod: wod.id } })} />
              {isStaff && (
                <>
                  <Button small kind="secondary" icon={Tv} title="Pizarra" label={`Ver ${wod.title} en la pizarra`}
                    onPress={() => router.push({ pathname: '/board', params: { wod: wod.id } })} />
                  <Button small kind="secondary" title="Editar" label={`Editar ${wod.title}`}
                    onPress={() => router.push({ pathname: '/manage/wod', params: { id: wod.id } })} />
                </>
              )}
            </View>
          </Card>
        );
      })}
    </>
  );
}
