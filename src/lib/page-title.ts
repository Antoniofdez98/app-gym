import { useIsFocused } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

/** El nombre de la pestaña del navegador: distingue unas pantallas de otras, y un lector de pantalla lo lee al cambiar. */
export function usePageTitle(title: string | undefined) {
  const focused = useIsFocused();
  useEffect(() => {
    if (Platform.OS === 'web' && focused) document.title = title ? `${title} · Barzen` : 'Barzen';
  }, [title, focused]);
}
