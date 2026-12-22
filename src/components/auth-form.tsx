import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useSettings } from '@/lib/queries';
import { useColors } from '@/theme';

import { Screen, Txt } from './ui';

export function AuthForm({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  const colors = useColors();
  const settings = useSettings();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <Screen>
        <View style={{ width: '100%', maxWidth: 420, alignSelf: 'center', gap: 16, paddingTop: 48 }}>
          <Txt variant="heading" tone="primary">{settings.loaded ? settings.name : ' '}</Txt>
          <Txt variant="display">{title}</Txt>
          {intro && <Txt tone="muted">{intro}</Txt>}
          {children}
        </View>
      </Screen>
    </SafeAreaView>
  );
}
