import { Stack } from 'expo-router';

import { useColors } from '@/theme';

export const unstable_settings = { anchor: 'sign-in' };

export default function AuthLayout() {
  const colors = useColors();
  return <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />;
}
