import { View } from 'react-native';

import { consistencyText, nextMilestone } from '@/lib/consistency';
import { useConsistency } from '@/lib/queries';
import { useColors } from '@/theme';

import { Section, styles, Txt } from './ui';

/** Cuánto se viene, para animar a seguir. Quien aún no ha venido no lo ve. */
export function ConsistencySection() {
  const colors = useColors();
  const c = useConsistency().data;
  if (!c?.total) return null;
  const goal = nextMilestone(c.total);
  return (
    <Section title="Tu constancia">
      <View style={[styles.card, { backgroundColor: colors.surface }]}>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <Figure n={c.weeks} label={c.weeks === 1 ? 'semana seguida' : 'semanas seguidas'} />
          <Figure n={c.this_year} label={c.this_year === 1 ? 'clase este año' : 'clases este año'} />
          <Figure n={c.total} label="en total" />
        </View>
        <Txt variant="small" tone="muted">{`${consistencyText(c)} Te ${goal - c.total === 1 ? 'falta 1 clase' : `faltan ${goal - c.total} clases`} para las ${goal}.`}</Txt>
      </View>
    </Section>
  );
}

const Figure = ({ n, label }: { n: number; label: string }) => (
  <View accessible accessibilityLabel={`${n} ${label}`} style={{ flex: 1 }}>
    <Txt variant="display" accessibilityRole="text">{n}</Txt>
    <Txt variant="small" tone="muted">{label}</Txt>
  </View>
);
