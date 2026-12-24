import type { ReactNode } from 'react';
import { Platform, useWindowDimensions } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';

/**
 * En la web abierta desde la pantalla de inicio de un iPhone, la página llega hasta el borde de abajo, pero
 * Safari dice que no hay nada que esquivar: se deja a mano el hueco de la barra del sistema. En una pestaña
 * de Safari, en Android y en las apps no cambia nada.
 */
export function HomeBarSpace({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  // Lo que reserva iOS: menos con el móvil tumbado.
  const bottom = onHomeScreen() ? Math.max(insets.bottom, width > height ? 21 : 34) : insets.bottom;
  return <SafeAreaInsetsContext value={{ ...insets, bottom }}>{children}</SafeAreaInsetsContext>;
}

/** Abierta desde el icono en un iPhone sin botón de inicio, que son los que tienen esa barra. */
function onHomeScreen() {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  // `standalone` solo existe en Safari de iPhone y iPad.
  return /iPhone/.test(navigator.userAgent) && (navigator as { standalone?: boolean }).standalone === true
    && Math.max(window.screen.width, window.screen.height) >= 812;
}
