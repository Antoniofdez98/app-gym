import { Tabs } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CalendarDays, ClipboardList, Dumbbell, NotebookPen, User } from '@/components/icons';
import { useWide } from '@/components/ui';
import { useAuth } from '@/lib/auth';
import { useWords } from '@/lib/words';
import { fonts, useColors } from '@/theme';

export default function TabsLayout() {
  const colors = useColors();
  const { isStaff } = useAuth();
  const { workout } = useWords();
  const wide = useWide();
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        // En pantallas anchas el menú es `Sidebar`.
        tabBarStyle: wide
          ? { display: 'none' }
          : { backgroundColor: colors.background, borderColor: colors.border, height: 62 + bottom, paddingTop: 5 },
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 15 },
        sceneStyle: { backgroundColor: colors.background },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Clases', tabBarIcon: (p) => <CalendarDays color={p.color} size={p.size} strokeWidth={p.focused ? 2.6 : 1.9} /> }} />
      <Tabs.Screen name="wods" options={{ title: workout, tabBarIcon: (p) => <Dumbbell color={p.color} size={p.size} strokeWidth={p.focused ? 2.6 : 1.9} /> }} />
      <Tabs.Screen name="planning" options={{ title: 'Planning', tabBarIcon: (p) => <NotebookPen color={p.color} size={p.size} strokeWidth={p.focused ? 2.6 : 1.9} /> }} />
      <Tabs.Protected guard={isStaff}>
        <Tabs.Screen name="manage" options={{ title: 'Gestión', tabBarIcon: (p) => <ClipboardList color={p.color} size={p.size} strokeWidth={p.focused ? 2.6 : 1.9} /> }} />
      </Tabs.Protected>
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: (p) => <User color={p.color} size={p.size} strokeWidth={p.focused ? 2.6 : 1.9} /> }} />
    </Tabs>
  );
}
