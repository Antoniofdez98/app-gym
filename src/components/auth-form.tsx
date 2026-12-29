import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import { INK, inkOn, WHITE } from '@/lib/contrast';
import { usePageTitle } from '@/lib/page-title';
import { useGymByCode, useGymLogo } from '@/lib/queries';
import { useStatusBarOver } from '@/lib/status-bar';
import { BrandContext, useColors } from '@/theme';

import { LogoTile, Wordmark } from './brand';
import { styles as ui, Txt, useWide } from './ui';

/**
 * Las pantallas de fuera del box: portada y formulario. La portada lleva el logo y el color del gimnasio
 * (el de `code`, o el de la ficha en uso); si no hay, es la de la marca: el disco, apoyado en el borde.
 */
export function AuthForm({ code, title, intro, children }: { code?: string; title: string; intro?: string; children: ReactNode }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const { profile, choosing } = useAuth();
  const current = choosing ? null : profile?.gyms;
  const found = useGymByCode(code).data;
  const own = useGymLogo(current).data;
  const gym = code ? found : current;
  const logo = code ? found?.logo : own;
  const cover = (logo && gym?.brand_color) || INK;
  const ink = inkOn(cover);
  const bar = ink === WHITE ? 'light' : 'dark';
  usePageTitle(title);
  // En el móvil la barra de estado cae sobre la portada, que no cambia con el tema.
  useStatusBarOver(wide ? null : bar);
  return (
    <View role="main" style={{ flex: 1, flexDirection: wide ? 'row' : 'column', backgroundColor: colors.background }}>
      {!wide && <StatusBar style={bar} />}
      <View style={[styles.cover, { backgroundColor: cover }, wide ? styles.coverWide : { height: 128 + insets.top, paddingTop: insets.top }]}>
        {gym
          ? <Txt variant={wide ? 'display' : 'title'} accessibilityRole="text" style={{ flexShrink: 1, color: ink }}>{gym.name}</Txt>
          : <Wordmark size={wide ? 64 : 38} color={ink} />}
        {logo
          ? <View style={wide ? undefined : styles.logo}><LogoTile image={logo} onDark={!!gym?.logo_dark} height={wide ? 160 : 72} maxWidth={wide ? 360 : 150} /></View>
          : <View style={[styles.disc, wide && styles.discWide, { backgroundColor: colors.spark }]} />}
      </View>
      <ScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets
        contentContainerStyle={[styles.content, wide && { flexGrow: 1, justifyContent: 'center' }, { paddingBottom: 32 + insets.bottom }]}>
        <View style={{ gap: 6 }}>
          <Txt variant="display">{title}</Txt>
          {intro && <Txt tone="muted">{intro}</Txt>}
        </View>
        <BrandContext value={gym?.brand_color ?? null}><View style={ui.form}>{children}</View></BrandContext>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  cover: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 24, gap: 16, overflow: 'hidden' },
  coverWide: { flex: 1, flexDirection: 'column', alignItems: 'flex-start', padding: 48 },
  logo: { marginRight: 24 },
  disc: { position: 'absolute', right: 28, bottom: 0, width: 84, height: 84, borderRadius: 42 },
  discWide: { right: 48, width: 340, height: 340, borderRadius: 170 },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', padding: 24, paddingTop: 28, gap: 24 },
});
