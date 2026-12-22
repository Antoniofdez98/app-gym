import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import { DarkContext, useColors } from '@/theme';

import { LoadedBar } from './brand';
import { styles as ui, Txt, useWide } from './ui';

/** Las pantallas de fuera del box: portada oscura con la barra cargada, y el formulario. */
export function AuthForm({ title, intro, children }: { title: string; intro?: string; children: ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const { profile } = useAuth();
  return (
    <View style={{ flex: 1, flexDirection: wide ? 'row' : 'column', backgroundColor: colors.background }}>
      {/* En el móvil la barra de estado cae sobre la portada, que es oscura también con el tema claro. */}
      {!wide && <StatusBar style="light" />}
      <DarkContext value>
        <View style={[styles.cover, wide ? styles.coverWide : { height: 128 + insets.top, paddingTop: insets.top }]}>
          <Txt variant={wide ? 'display' : 'title'} accessibilityRole="text" style={{ flexShrink: 1 }}>{profile?.gyms.name ?? 'App Gym'}</Txt>
          <View style={wide ? styles.barWide : styles.bar}><LoadedBar height={wide ? 380 : 92} /></View>
        </View>
      </DarkContext>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, wide && { flexGrow: 1, justifyContent: 'center' }, { paddingBottom: 32 + insets.bottom }]}>
        <View style={{ gap: 6 }}>
          <Txt variant="display">{title}</Txt>
          {intro && <Txt tone="muted">{intro}</Txt>}
        </View>
        <View style={ui.form}>{children}</View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { backgroundColor: '#101214', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 24, gap: 16, overflow: 'hidden' },
  coverWide: { flex: 1, flexDirection: 'column', alignItems: 'flex-start', padding: 48 },
  bar: { marginRight: -10 },
  barWide: { alignSelf: 'flex-end', marginRight: -48 },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', padding: 24, paddingTop: 28, gap: 24 },
});
