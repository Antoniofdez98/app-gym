import { Stack } from 'expo-router';

import { useAuth } from '@/lib/auth';
import { fonts, useColors } from '@/theme';

export const unstable_settings = { anchor: '(tabs)' };

export default function AppLayout() {
  const colors = useColors();
  const { isStaff, isAdmin } = useAuth();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.primary,
        headerTitleStyle: { fontFamily: fonts.displaySemibold, fontSize: 21, color: colors.text },
        headerShadowVisible: false,
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.background },
      }}>
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="class/[id]" options={{ title: 'Clase' }} />
      <Stack.Screen name="wod/[id]" options={{ title: 'WOD' }} />
      <Stack.Screen name="planning/[id]" options={{ title: 'Tu planning' }} />
      <Stack.Screen name="board" options={{ headerShown: false, animation: 'fade' }} />
      <Stack.Protected guard={isStaff}>
        <Stack.Screen name="manage/new-class" options={{ title: 'Clase suelta' }} />
        <Stack.Screen name="manage/wod" options={({ route }) => ({ title: (route.params as { id?: string } | undefined)?.id ? 'Editar WOD' : 'Nuevo WOD' })} />
      </Stack.Protected>
      <Stack.Protected guard={isAdmin}>
        <Stack.Screen name="manage/members" options={{ title: 'Socios' }} />
        <Stack.Screen name="manage/member/[id]" options={{ title: 'Ficha de socio' }} />
        <Stack.Screen name="manage/plans" options={{ title: 'Tarifas' }} />
        <Stack.Screen name="manage/schedule" options={{ title: 'Horario semanal' }} />
        <Stack.Screen name="manage/settings" options={{ title: 'Ajustes' }} />
      </Stack.Protected>
    </Stack>
  );
}
