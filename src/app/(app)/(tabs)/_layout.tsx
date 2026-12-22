import { Tabs } from 'expo-router/js-tabs';
import { CalendarDays, ClipboardList, Dumbbell, NotebookPen, Ticket, User } from 'lucide-react-native';
import { useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth } from '@/lib/auth';
import { fonts, useColors, wideLayout } from '@/theme';

export default function TabsLayout() {
  const colors = useColors();
  const { isStaff } = useAuth();
  const wide = useWindowDimensions().width >= wideLayout;
  const { bottom } = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        tabBarPosition: wide ? 'left' : 'bottom',
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.muted,
        tabBarActiveBackgroundColor: wide ? colors.primarySoft : undefined,
        tabBarStyle: [
          { backgroundColor: colors.surface, borderColor: colors.border },
          !wide && { height: 60 + bottom, paddingTop: 4 },
        ],
        tabBarLabelStyle: { fontFamily: fonts.medium, fontSize: wide ? 15 : 12, lineHeight: wide ? 20 : 15 },
        headerStyle: { backgroundColor: colors.background },
        headerTitleStyle: { fontFamily: fonts.display, fontSize: 26, color: colors.text },
        headerTitleAlign: 'left',
        headerShadowVisible: false,
        sceneStyle: { backgroundColor: colors.background },
      }}>
      <Tabs.Screen name="index" options={{ title: 'Clases', tabBarIcon: (p) => <CalendarDays color={p.color} size={p.size} /> }} />
      <Tabs.Screen name="wods" options={{ title: 'WOD', tabBarIcon: (p) => <Dumbbell color={p.color} size={p.size} /> }} />
      <Tabs.Screen name="planning" options={{ title: 'Planning', tabBarIcon: (p) => <NotebookPen color={p.color} size={p.size} /> }} />
      <Tabs.Screen name="bookings" options={{ title: 'Reservas', tabBarIcon: (p) => <Ticket color={p.color} size={p.size} /> }} />
      <Tabs.Screen name="profile" options={{ title: 'Perfil', tabBarIcon: (p) => <User color={p.color} size={p.size} /> }} />
      <Tabs.Protected guard={isStaff}>
        <Tabs.Screen name="manage" options={{ title: 'Gestión', tabBarIcon: (p) => <ClipboardList color={p.color} size={p.size} /> }} />
      </Tabs.Protected>
    </Tabs>
  );
}
