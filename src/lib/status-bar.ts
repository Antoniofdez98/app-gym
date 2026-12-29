import { useNavigation } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { usePrefersDark } from './appearance';

/** `light` son letras claras, para un fondo oscuro. */
type Style = 'light' | 'dark';

/**
 * El color de la hora y la batería. En el iPhone lo decide la pantalla del navegador que está encima
 * (`statusBarStyle`), y el componente `StatusBar` no cambia nada: sobre un fondo oscuro se quedaban en negro.
 * En Android `StatusBar` sí funciona, así que allí no se toca.
 */
export const statusBar = (style: Style) => (Platform.OS === 'ios' ? { statusBarStyle: style } : {});

/** El de las pantallas que siguen al tema. Dicho a las claras cambia al momento si se elige otro en Perfil. */
export const useThemeStatusBar = () => statusBar(usePrefersDark() ? 'light' : 'dark');

/**
 * Para lo que tiene arriba un fondo que no sigue al tema y no es una pantalla con opciones propias (la portada
 * de `AuthForm`): cambia el de la pantalla en la que está, y al salir lo deja como va con el tema.
 */
export function useStatusBarOver(style: Style | null) {
  const navigation = useNavigation();
  const usual = usePrefersDark() ? 'light' : 'dark';
  useEffect(() => {
    if (Platform.OS !== 'ios' || !style) return;
    navigation.setOptions(statusBar(style));
    return () => navigation.setOptions(statusBar(usual));
  }, [navigation, style, usual]);
}
