import { useState } from 'react';
import { View } from 'react-native';

import { useAuth } from '@/lib/auth';
import { useAnnouncements } from '@/lib/queries';
import { useColors } from '@/theme';

import { Megaphone, X } from './icons';
import { ReportLink } from './report-link';
import { IconButton, styles, Txt } from './ui';

const HIDDEN_KEY = 'news-hidden';

const readHidden = (): string[] => {
  try {
    return JSON.parse(localStorage.getItem(HIDDEN_KEY) ?? '[]');
  } catch {
    return [];
  }
};

/** Lo que el gimnasio cuenta a todos. Cada persona lo quita de en medio en su dispositivo. */
export function Announcements() {
  const colors = useColors();
  const { isAdmin } = useAuth();
  const news = useAnnouncements().data;
  const [hidden, setHidden] = useState(readHidden);
  const shown = news?.filter((n) => !hidden.includes(n.id)) ?? [];
  if (!shown.length) return null;
  const hide = (id: string) => {
    // Los más antiguos ya no se ven en ningún sitio: basta con recordar unos cuantos.
    const next = [id, ...hidden].slice(0, 100);
    localStorage.setItem(HIDDEN_KEY, JSON.stringify(next));
    setHidden(next);
  };
  return (
    <View style={{ gap: 10 }}>
      {shown.map((n) => (
        <View key={n.id} style={[styles.card, { backgroundColor: colors.surface, flexDirection: 'row', alignItems: 'flex-start', gap: 12 }]}>
          <View style={{ paddingTop: 1 }}><Megaphone color={colors.accent} size={21} /></View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="strong">{n.title}</Txt>
            {!!n.body && <Txt selectable>{n.body}</Txt>}
            {!isAdmin && <ReportLink params={{ announcement: n.id }} label={`Denunciar: ${n.title}`} />}
          </View>
          <View style={{ marginTop: -10, marginRight: -10 }}>
            <IconButton icon={X} label={`Ocultar: ${n.title}`} tone="muted" onPress={() => hide(n.id)} />
          </View>
        </View>
      ))}
    </View>
  );
}
