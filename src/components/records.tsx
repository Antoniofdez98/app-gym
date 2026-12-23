import { useState } from 'react';
import { type LayoutChangeEvent, Pressable, View } from 'react-native';
import Svg, { Circle, Line, Polyline } from 'react-native-svg';

import { useGym } from '@/lib/auth';
import { compactDate, today, type Day } from '@/lib/format';
import { useRecords } from '@/lib/queries';
import { bestRecord, groupLabel, recordExercises, recordText, searchExercises, type RecordGroup } from '@/lib/records';
import { useColors } from '@/theme';

import { Choice, Empty, Field, List, QueryState, Row, Section, styles, Txt } from './ui';

const GROUPS = Object.entries(groupLabel).map(([value, label]) => ({ value: value as RecordGroup, label }));

/** Las mejores marcas de esta persona y el catálogo para apuntar otras. Solo las ve ella. */
export function MyRecords() {
  const now = today(useGym().timezone);
  const records = useRecords();
  const [search, setSearch] = useState('');
  const [group, setGroup] = useState<RecordGroup | null>(null);
  const mine = recordExercises.flatMap((exercise) => {
    const best = bestRecord(records.data?.filter((r) => r.exercise === exercise.id) ?? []);
    return best ? [{ exercise, best }] : [];
  });
  const found = search.trim() || group ? searchExercises(search, group) : [];
  return (
    <>
      <QueryState query={records} />
      {records.data && (mine.length > 0 ? (
        <Section title="Tus mejores marcas">
          <List>
            {mine.map(({ exercise, best }) => (
              <Row key={exercise.id} href={{ pathname: '/record/[id]', params: { id: exercise.id } }} title={exercise.name}
                detail={`${compactDate(best.day, now)}${best.rx ? '' : ', escalado'}`}
                right={<Txt variant="heading" accessibilityRole="text" style={{ fontVariant: ['tabular-nums'] }}>{recordText(best)}</Txt>} />
            ))}
          </List>
        </Section>
      ) : (
        <Empty>Apunta tu mejor peso en sentadilla, tu tiempo en Fran o en 5 km, y mira cómo mejoras. Solo las ves tú.</Empty>
      ))}
      <Section title="Apuntar una marca">
        <Field label="Buscar" value={search} onChangeText={setSearch} placeholder="Sentadilla, Fran, 5 km…" autoCorrect={false} />
        <Choice label="Tipo" hideLabel value={group} onChange={(value) => setGroup(value === group ? null : value)} options={GROUPS} />
        {found.length > 0 && (
          <List>
            {found.map((e) => (
              <Row key={e.id} href={{ pathname: '/record/[id]', params: { id: e.id } }} title={e.name} detail={e.detail} />
            ))}
          </List>
        )}
        {!!search.trim() && !found.length && <Txt tone="muted">No hay ningún ejercicio con ese nombre.</Txt>}
      </Section>
    </>
  );
}

export type Point = { day: Day; value: number; text: string };

const HEIGHT = 150;
const PAD = 10;

/** Cómo ha ido una marca. Arriba siempre es mejor. La lista de debajo dice lo mismo en texto. */
export function Progress({ points, lowerIsBetter }: { points: Point[]; lowerIsBetter: boolean }) {
  const colors = useColors();
  const now = today(useGym().timezone);
  const [width, setWidth] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const selected = picked !== null && points[picked] ? picked : points.length - 1;

  const time = (day: Day) => Date.parse(day);
  const [first, last] = [time(points[0].day), time(points.at(-1)!.day)];
  const values = points.map((p) => p.value);
  const [min, max] = [Math.min(...values), Math.max(...values)];
  const x = (p: Point) => PAD + ((time(p.day) - first) / (last - first || 1)) * (width - 2 * PAD);
  const y = (p: Point) => {
    const up = max === min ? 0.5 : (p.value - min) / (max - min);
    return PAD + (lowerIsBetter ? up : 1 - up) * (HEIGHT - 2 * PAD);
  };
  const edge = (i: number) => (i < 0 ? 0 : i >= points.length - 1 ? width : (x(points[i]) + x(points[i + 1])) / 2);
  const shown = points[selected];
  return (
    <View style={{ gap: 6 }}>
      <View style={styles.between}>
        <Txt variant="heading" accessibilityRole="text">{shown.text}</Txt>
        <Txt variant="small" tone="muted">{compactDate(shown.day, now)}</Txt>
      </View>
      <View aria-hidden onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ height: HEIGHT }}>
        {width > 0 && (
          <>
            <Svg width={width} height={HEIGHT}>
              <Line x1={0} x2={width} y1={HEIGHT - 0.5} y2={HEIGHT - 0.5} stroke={colors.border} />
              <Line x1={x(shown)} x2={x(shown)} y1={0} y2={HEIGHT} stroke={colors.border} />
              <Polyline points={points.map((p) => `${x(p)},${y(p)}`).join(' ')} fill="none" stroke={colors.accent} strokeWidth={2} strokeLinejoin="round" />
              {points.map((p, i) => (
                <Circle key={i} cx={x(p)} cy={y(p)} r={i === selected ? 6 : 4} fill={colors.accent} stroke={colors.surface} strokeWidth={2} />
              ))}
            </Svg>
            {points.map((_, i) => (
              <Pressable key={i} tabIndex={-1} onPress={() => setPicked(i)} onHoverIn={() => setPicked(i)}
                style={{ position: 'absolute', top: 0, bottom: 0, left: edge(i - 1), width: Math.max(0, edge(i) - edge(i - 1)) }} />
            ))}
          </>
        )}
      </View>
      <View style={styles.between}>
        <Txt variant="small" tone="muted">{compactDate(points[0].day, now)}</Txt>
        <Txt variant="small" tone="muted">{compactDate(points.at(-1)!.day, now)}</Txt>
      </View>
    </View>
  );
}
