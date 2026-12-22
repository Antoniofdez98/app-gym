import type { ReactNode } from 'react';
import { View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import { useColors } from '@/theme';

import { Screen, Txt } from './ui';

export function AuthForm({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  const colors = useColors();
  const { profile } = useAuth();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.background }}>
      <Screen>
        <View style={{ width: '100%', maxWidth: 420, alignSelf: 'center', gap: 16, paddingTop: 48 }}>
          <Txt variant="heading" tone="primary">{profile?.gyms.name ?? 'App Gym'}</Txt>
          <Txt variant="display">{title}</Txt>
          {intro && <Txt tone="muted">{intro}</Txt>}
          {children}
        </View>
      </Screen>
    </SafeAreaView>
  );
}
