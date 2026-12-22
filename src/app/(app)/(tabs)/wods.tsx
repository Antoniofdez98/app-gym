import { router } from 'expo-router';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { useState } from 'react';
import { Pressable, View } from 'react-native';

import { Button, Card, QueryState, Screen, styles, Tag, Txt } from '@/components/ui';
import { useAuth, useGym } from '@/lib/auth';
import { addDays, formatScore, longDay, scoreTypeLabel, today, type Day } from '@/lib/format';
import { useWods } from '@/lib/queries';
import { useColors } from '@/theme';

export default function Wods() {
  const colors = useColors();
  const { isStaff } = useAuth();
  const now = today(useGym().timezone);
  const [picked, setDay] = useState<Day | null>(null);
  const day = picked ?? now;
  const wods = useWods(day);

  return (
    <Screen onRefresh={wods.refetch}>
      <View style={styles.between}>
        <Pressable accessibilityRole="button" accessibilityLabel="Día anterior" hitSlop={10} onPress={() => setDay(addDays(day, -1))}>
          <ChevronLeft color={colors.primary} size={28} />
        </Pressable>
        <Txt variant="title">{longDay(day, now)}</Txt>
        <Pressable accessibilityRole="button" accessibilityLabel="Día siguiente" hitSlop={10} onPress={() => setDay(addDays(day, 1))}>
          <ChevronRight color={colors.primary} size={28} />
        </Pressable>
      </View>
      <QueryState query={wods} empty="Aún no hay WOD para este día." />
      {wods.data?.map((wod) => {
        const mine = wod.wod_results[0];
        return (
          <Card key={wod.id}>
            <View style={styles.between}>
              <Txt variant="title" style={{ flexShrink: 1 }}>{wod.title}</Txt>
              {!wod.published && <Tag tone="warning">Borrador</Tag>}
            </View>
            <Txt variant="small" tone="muted">
              {[wod.class_types?.name, scoreTypeLabel[wod.score_type]].filter(Boolean).join(' · ')}
            </Txt>
            <Txt selectable>{wod.description}</Txt>
            {mine && (
              <Tag tone="success">
                {`Tu resultado: ${formatScore(wod.score_type, mine.score, mine.extra_reps)} ${mine.rx ? 'RX' : 'escalado'}`}
              </Tag>
            )}
            <View style={styles.wrap}>
              {wod.score_type !== 'none' && wod.published && (
                <Button small title={mine ? 'Ver ranking' : 'Apuntar resultado'}
                  onPress={() => router.push({ pathname: '/wod/[id]', params: { id: wod.id } })} />
              )}
              {isStaff && (
                <Button small kind="secondary" title="Pizarra" label={`Ver ${wod.title} en la pizarra`}
                  onPress={() => router.push({ pathname: '/board', params: { wod: wod.id } })} />
              )}
              {isStaff && (
                <Button small kind="secondary" title="Editar"
                  onPress={() => router.push({ pathname: '/manage/wod', params: { id: wod.id } })} />
              )}
            </View>
          </Card>
        );
      })}
      {isStaff && (
        <Button kind="secondary" title="Añadir WOD" onPress={() => router.push({ pathname: '/manage/wod', params: { day } })} />
      )}
    </Screen>
  );
}
