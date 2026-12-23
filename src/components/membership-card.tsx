import type { ReactNode } from 'react';
import { View } from 'react-native';

import { listText, monthWord, shortDate } from '@/lib/format';
import type { Membership } from '@/lib/queries';
import { useColors } from '@/theme';

import { membershipState, PAID_WITH } from './payments';
import { Card, styles, Tag, Txt } from './ui';

export function usage(m: Membership) {
  if (m.credits !== null) {
    const month = m.kind === 'monthly' && m.starts_on.slice(0, 7) === m.ends_on.slice(0, 7);
    return `Quedan ${Math.max(0, m.credits - m.used)} de ${m.credits} clases${month ? ` de ${monthWord(m.ends_on)}` : ''}`;
  }
  if (m.weekly_limit === null) return 'Clases ilimitadas';
  return m.current ? `${m.used} de ${m.weekly_limit} clases usadas esta semana` : `${m.weekly_limit} clases por semana`;
}

/** Una marca por clase del mes, de la semana o del bono; las usadas, rellenas. Nada si no hay límite o son demasiadas. */
export function UsageBar({ membership: m }: { membership: Membership }) {
  const colors = useColors();
  const total = m.credits ?? (m.current ? m.weekly_limit : null);
  if (!total || total > 24) return null;
  return (
    <View aria-hidden style={{ flexDirection: 'row', gap: 5, flexWrap: 'wrap' }}>
      {Array.from({ length: total }, (_, i) => (
        <View key={i} style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: i < m.used ? colors.text : colors.border }} />
      ))}
    </View>
  );
}

export function MembershipCard({ membership: m, children }: { membership: Membership; children?: ReactNode }) {
  const state = membershipState(m);
  return (
    <Card>
      <View style={styles.between}>
        <Txt variant="heading" style={{ flexShrink: 1 }}>{m.plan_name}</Txt>
        <Tag tone={state.tone}>{state.text}</Tag>
      </View>
      <UsageBar membership={m} />
      <View>
        <Txt>{usage(m)}</Txt>
        {m.class_names && <Txt variant="small" tone="muted">{`Incluye ${listText(m.class_names)}`}</Txt>}
        <Txt variant="small" tone="muted">{`Del ${shortDate(m.starts_on)} al ${shortDate(m.ends_on)}${m.current ? '' : ' (no está en uso)'}`}</Txt>
        {m.paid_with && <Txt variant="small" tone="muted">{`Pagada ${PAID_WITH[m.paid_with]}`}</Txt>}
      </View>
      {children}
    </Card>
  );
}
