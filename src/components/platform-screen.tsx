import { Link, router, usePathname } from 'expo-router';
import type { ReactNode } from 'react';
import { Pressable, View, type ViewStyle } from 'react-native';

import { useAuth } from '@/lib/auth';
import { BrandContext, useColors } from '@/theme';

import { PLATFORM, PlatformSidebar } from './sidebar';
import { Button, Screen, styles, Txt, useWide } from './ui';

/** El menú de la izquierda, si cabe. Aquí no manda el color de ningún gimnasio. */
export function PlatformFrame({ children }: { children: ReactNode }) {
  return (
    <BrandContext value={null}>
      <Frame>{children}</Frame>
    </BrandContext>
  );
}

function Frame({ children }: { children: ReactNode }) {
  const colors = useColors();
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: colors.background }}>
      {useWide() && <PlatformSidebar />}
      <View style={{ flex: 1 }}>{children}</View>
    </View>
  );
}

/** El marco de las pantallas de quien lleva la plataforma. En el móvil, el menú va debajo del título. */
export function PlatformScreen({ title, action, columns, onRefresh, children }: {
  title: string; action?: ReactNode; columns?: boolean; onRefresh?: () => Promise<unknown>; children: ReactNode;
}) {
  const { home } = useAuth();
  const wide = useWide();
  return (
    <Screen title={title} columns={columns} onRefresh={onRefresh}
      action={wide ? action : <Button small kind="secondary" title="Volver" onPress={() => router.replace(home)} />}>
      {!wide && <Tabs />}
      {!wide && action && <View style={{ alignSelf: 'flex-start' }}>{action}</View>}
      {children}
    </Screen>
  );
}

function Tabs() {
  const colors = useColors();
  const path = usePathname();
  return (
    <View accessibilityRole={'navigation' as never} style={styles.wrap}>
      {PLATFORM.map(({ href, label, under = [] }) => {
        const current = path === href || under.some((start) => path.startsWith(start));
        const look: ViewStyle = { backgroundColor: current ? colors.primary : colors.background, borderColor: current ? colors.primaryEdge : colors.border };
        return (
          <Link key={label} href={href} replace asChild>
            <Pressable aria-current={current ? 'page' : undefined} style={{ ...styles.chip, ...look }}>
              <Txt variant="small" style={{ color: current ? colors.onPrimary : colors.text }}>{label}</Txt>
            </Pressable>
          </Link>
        );
      })}
    </View>
  );
}
