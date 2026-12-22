import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';

import { useGym } from '@/lib/auth';
import { dayNumber, longDay, monthDays, monthName, moveMonth, today, weekdayName, type Day } from '@/lib/format';
import { fonts, useColors } from '@/theme';

import { Calendar, ChevronLeft, ChevronRight } from './icons';
import { Button, IconButton, styles as ui, Txt } from './ui';

/** Un día, elegido en el calendario. Trabaja con `AAAA-MM-DD`, nunca con la hora del dispositivo. */
export function DateField({ label, value, onChange, min }: { label: string; value: Day; onChange: (day: Day) => void; min?: Day }) {
  const colors = useColors();
  const now = today(useGym().timezone);
  const [month, setMonth] = useState<Day | null>(null); // null: cerrado
  const close = () => setMonth(null);
  return (
    <View style={{ gap: 6, flexGrow: 1, flexShrink: 1 }}>
      <Txt variant="small">{label}</Txt>
      <Pressable accessibilityRole="button" accessibilityLabel={`${label}: ${longDay(value, now)}`} onPress={() => setMonth(value)}
        style={[ui.input, ui.row, { borderColor: colors.outline, backgroundColor: colors.background }]}>
        <Calendar color={colors.muted} size={19} />
        <Txt numberOfLines={1} style={{ flexShrink: 1 }}>{longDay(value, now)}</Txt>
      </Pressable>
      {month && (
        <Modal transparent animationType="fade" onRequestClose={close} aria-label={label}>
          <View style={styles.backdrop}>
            <View style={[styles.dialog, { backgroundColor: colors.background, borderColor: colors.border }]}>
              <View style={ui.between}>
                <IconButton icon={ChevronLeft} label="Mes anterior" onPress={() => setMonth(moveMonth(month, -1))} />
                <Txt variant="heading" aria-live="polite">{monthName(month)}</Txt>
                <IconButton icon={ChevronRight} label="Mes siguiente" onPress={() => setMonth(moveMonth(month, 1))} />
              </View>
              <View style={styles.grid}>
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <View key={d} aria-hidden style={styles.cell}><Txt variant="small" tone="muted">{weekdayName(d).slice(0, 1)}</Txt></View>
                ))}
                {monthDays(month).map((day, i) => {
                  if (!day) return <View key={i} style={styles.cell} />;
                  const chosen = day === value;
                  const off = !!min && day < min;
                  return (
                    <Pressable key={day} accessibilityRole="button" accessibilityLabel={`${longDay(day)}${chosen ? ', elegido' : ''}`}
                      aria-disabled={off} disabled={off} onPress={() => { onChange(day); close(); }}
                      style={[styles.cell, chosen && { backgroundColor: colors.primary, borderWidth: 1, borderColor: colors.primaryEdge }, day === now && !chosen && { borderWidth: 2, borderColor: colors.text }]}>
                      <Txt style={{ fontFamily: fonts.medium, color: chosen ? colors.onPrimary : colors.text, opacity: off ? 0.35 : 1 }}>{dayNumber(day)}</Txt>
                    </Pressable>
                  );
                })}
              </View>
              <View style={ui.between}>
                <Button small kind="plain" title="Hoy" disabled={!!min && now < min} onPress={() => { onChange(now); close(); }} />
                <Button small kind="secondary" title="Cerrar" onPress={close} />
              </View>
            </View>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16, backgroundColor: 'rgba(0,0,0,0.55)' },
  dialog: { borderWidth: 1, width: '100%', maxWidth: 360, borderRadius: 18, padding: 14, gap: 12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: `${100 / 7}%`, height: 46, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
});
