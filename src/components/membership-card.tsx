import type { ReactNode } from 'react';

import { shortDate } from '@/lib/format';
import type { Membership } from '@/lib/queries';

import { Card, styles, Tag, Txt } from './ui';
import { View } from 'react-native';

function usage(m: Membership) {
  if (m.kind === 'pack') return `Clases disponibles: ${Math.max(0, m.credits! - m.used)} de ${m.credits}`;
  if (m.weekly_limit === null) return 'Clases ilimitadas';
  return m.current ? `${m.used} de ${m.weekly_limit} clases esta semana` : `${m.weekly_limit} clases por semana`;
}

export function MembershipCard({ membership: m, children }: { membership: Membership; children?: ReactNode }) {
  return (
    <Card style={!m.current && { opacity: 0.75 }}>
      <View style={styles.between}>
        <Txt variant="heading" style={{ flexShrink: 1 }}>{m.plan_name}</Txt>
        <Tag tone={m.paid ? 'success' : 'warning'}>{m.paid ? 'Pagada' : 'Pendiente de pago'}</Tag>
      </View>
      <View>
        <Txt>{usage(m)}</Txt>
        <Txt variant="small" tone="muted">{`Del ${shortDate(m.starts_on)} al ${shortDate(m.ends_on)}`}</Txt>
      </View>
      {children}
    </Card>
  );
}
