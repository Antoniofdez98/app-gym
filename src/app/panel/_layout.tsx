import { Stack } from 'expo-router';

import { PlatformFrame } from '@/components/platform-screen';
import { useColors } from '@/theme';

export const unstable_settings = { anchor: 'index' };

export default function PanelLayout() {
  const colors = useColors();
  return (
    <PlatformFrame>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }} />
    </PlatformFrame>
  );
}
