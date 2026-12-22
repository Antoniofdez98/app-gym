import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { ClassRow } from '@/components/class-row';
import { QueryState, Screen, Txt } from '@/components/ui';
import { useGym } from '@/lib/auth';
import { addDays, dayNumber, longDay, shortWeekday, today, type Day } from '@/lib/format';
import { useDaySessions } from '@/lib/queries';
import { useColors } from '@/theme';

export default function Classes() {
  const gym = useGym();
  const now = today(gym.timezone);
  const [picked, setPicked] = useState<Day>(now);
  const day = picked < now ? now : picked; // la app puede quedarse abierta de un día para otro
  const sessions = useDaySessions(day);
  const days = Array.from({ length: Math.max(gym.booking_open_days, 14) + 1 }, (_, n) => addDays(now, n));

  return (
    <Screen onRefresh={sessions.refetch}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }} style={{ flexGrow: 0 }}>
        {days.map((d) => <DayButton key={d} day={d} now={now} selected={d === day} onPress={() => setPicked(d)} />)}
      </ScrollView>
      <View style={{ gap: 10 }}>
        <Txt variant="title">{longDay(day, now)}</Txt>
        <QueryState query={sessions} empty="No hay clases este día." />
        {sessions.data?.map((session) => <ClassRow key={session.id} session={session} />)}
      </View>
    </Screen>
  );
}

function DayButton({ day, now, selected, onPress }: { day: Day; now: Day; selected: boolean; onPress: () => void }) {
  const colors = useColors();
  const color = selected ? colors.onPrimary : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={longDay(day, now)}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={[styles.day, { backgroundColor: selected ? colors.primary : colors.surface }]}>
      <Txt variant="small" style={{ color }}>{shortWeekday(day)}</Txt>
      <Txt variant="title" style={{ color }}>{dayNumber(day)}</Txt>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  day: { width: 54, borderRadius: 10, paddingVertical: 8, alignItems: 'center' },
});
