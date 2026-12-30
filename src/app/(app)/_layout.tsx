import { Stack, usePathname } from 'expo-router';
import { View } from 'react-native';

import { GymChooser } from '@/components/gym-switcher';
import { Sidebar } from '@/components/sidebar';
import { TermsGate } from '@/components/terms';
import { useWide } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { statusBar, useThemeStatusBar } from '@/lib/status-bar';
import { useWords } from '@/lib/words';
import { fonts, useColors } from '@/theme';

export const unstable_settings = { anchor: '(tabs)' };

export default function AppLayout() {
  const colors = useColors();
  const words = useWords();
  const wide = useWide();
  const board = usePathname() === '/board';
  const themeBar = useThemeStatusBar();
  const { isStaff, isAdmin, choosing, needsTerms } = useAuth();
  // Aquí y no en una ruta propia: al elegir se abre la pantalla que se pedía.
  if (needsTerms) return <TermsGate />;
  if (choosing) return <GymChooser />;
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.background }}>
      {wide && !board && <Sidebar />}
      <View style={{ flex: 1 }}>
        <Stack
          screenOptions={{
            // Con el menú a la izquierda, el título y «Volver» los pone cada pantalla.
            headerShown: !wide,
            headerStyle: { backgroundColor: colors.background },
            headerTintColor: colors.text,
            headerTitleStyle: { fontFamily: fonts.displaySemibold, fontSize: 20, color: colors.text },
            headerShadowVisible: false,
            headerBackButtonDisplayMode: 'minimal',
            contentStyle: { backgroundColor: colors.background },
            ...themeBar,
          }}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="bookings" options={{ headerShown: false }} />
          <Stack.Screen name="class/[id]" options={{ title: 'Clase' }} />
          <Stack.Screen name="wod/[id]" options={{ title: words.workout }} />
          <Stack.Screen name="report" options={{ title: 'Denunciar' }} />
          <Stack.Screen name="record/[id]" options={{ title: 'Tu marca' }} />
          <Stack.Screen name="timer" options={{ title: 'Cronómetro' }} />
          <Stack.Screen name="planning/[id]" options={{ title: 'Tu planning' }} />
          <Stack.Screen name="board" options={{ headerShown: false, animation: 'fade', ...statusBar('light') }} />
          <Stack.Protected guard={isStaff}>
            <Stack.Screen name="manage/new-class" options={{ title: 'Clase suelta' }} />
            <Stack.Screen name="manage/wod" options={({ route }) => ({ title: (route.params as { id?: string } | undefined)?.id ? words.edit : words.new })} />
          </Stack.Protected>
          <Stack.Protected guard={isAdmin}>
            <Stack.Screen name="manage/members" options={{ title: 'Socios' }} />
            <Stack.Screen name="manage/inactive" options={{ title: 'Dejan de venir' }} />
            <Stack.Screen name="manage/member/[id]" options={{ title: 'Ficha de socio' }} />
            <Stack.Screen name="manage/renew" options={{ title: 'Renovar tarifas' }} />
            <Stack.Screen name="manage/tasks" options={({ route }) => ({ title: (route.params as { kind?: string } | undefined)?.kind === 'ending' ? 'Tarifas que acaban' : 'Pagos pendientes' })} />
            <Stack.Screen name="manage/reports" options={{ title: 'Denuncias' }} />
            <Stack.Screen name="manage/news" options={{ title: 'Avisos a los socios' }} />
            <Stack.Screen name="manage/import" options={{ title: 'Importar socios' }} />
            <Stack.Screen name="manage/plans" options={{ title: 'Tarifas' }} />
            <Stack.Screen name="manage/schedule" options={{ title: 'Horario semanal' }} />
            <Stack.Screen name="manage/payments" options={{ title: 'Cobros online' }} />
            <Stack.Screen name="manage/contract" options={{ title: 'Contrato de datos' }} />
            <Stack.Screen name="manage/settings" options={{ title: 'Ajustes' }} />
          </Stack.Protected>
        </Stack>
      </View>
    </View>
  );
}
