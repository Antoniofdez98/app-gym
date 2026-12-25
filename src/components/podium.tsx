import { StyleSheet, View } from 'react-native';

import { useColors } from '@/theme';

import { Avatar, Tag, Txt } from './ui';

export type RankingRow = { position: number; name: string; rx: boolean; is_me: boolean; photo?: string | null };

/** Los que suben al podio. Con menos de tres resultados, o si un empate no deja que quepan, nadie. */
export const onPodium = <T extends RankingRow>(rows: T[]) => {
  const top = rows.filter((row) => row.position <= 3);
  return top.length === 3 ? top : [];
};

const HEIGHTS: Record<number, number> = { 1: 124, 2: 100, 3: 84 };

/** Los tres primeros de un ranking, con el primero en el centro. Quienes empatan comparten altura. */
export function Podium<T extends RankingRow>({ rows, score }: { rows: T[]; score: (row: T) => string }) {
  const colors = useColors();
  const [first, second, third] = rows;
  return (
    <View style={styles.podium}>
      {[second, first, third].map((row, i) => {
        const winner = row.position === 1;
        const color = winner ? colors.onPrimary : colors.text;
        const name = row.is_me ? `${row.name} (tú)` : row.name;
        return (
          <View key={i} accessible accessibilityRole="image" style={styles.place}
            accessibilityLabel={`Puesto ${row.position}: ${name}, ${score(row)}${row.rx ? ', RX' : ''}`}>
            {row.rx && <Tag tone="primary">RX</Tag>}
            <Avatar name={row.name} photo={row.photo} size={winner ? 60 : 48} />
            <Txt variant={row.is_me ? 'strong' : 'body'} tone={row.is_me ? 'primary' : 'text'} style={{ textAlign: 'center' }}>{name}</Txt>
            <View style={[styles.step, { height: HEIGHTS[row.position], backgroundColor: winner ? colors.primary : colors.sunken, borderColor: winner ? colors.primaryEdge : colors.sunken }]}>
              <Txt variant="display" accessibilityRole="text" style={{ color }}>{row.position}</Txt>
              <Txt variant="heading" accessibilityRole="text" numberOfLines={1} style={{ color, fontVariant: ['tabular-nums'] }}>{score(row)}</Txt>
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  podium: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  place: { flex: 1, alignItems: 'center', gap: 6 },
  step: { alignSelf: 'stretch', borderRadius: 20, borderWidth: 1, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
});
