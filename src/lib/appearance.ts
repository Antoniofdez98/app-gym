import { useEffect, useSyncExternalStore } from 'react';
import { Appearance, Platform, useColorScheme } from 'react-native';

/** `auto` sigue al dispositivo. */
export type AppearanceMode = 'auto' | 'light' | 'dark';

// Se guarda en el dispositivo, no en la cuenta: el móvil y el ordenador pueden ir distintos.
const KEY = 'appearance';
const listeners = new Set<() => void>();

const read = (): AppearanceMode => {
  const saved = localStorage.getItem(KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'auto';
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
};

export function setAppearance(mode: AppearanceMode) {
  localStorage.setItem(KEY, mode);
  listeners.forEach((listener) => listener());
}

export const useAppearance = () => useSyncExternalStore(subscribe, read);

/** Si toca oscuro, contando lo elegido en Perfil. */
export function usePrefersDark() {
  const system = useColorScheme() === 'dark';
  const mode = useAppearance();
  return mode === 'auto' ? system : mode === 'dark';
}

/** Lo que no pinta la app también sigue la elección: teclado, barra de estado y barras de desplazamiento. */
export function useSystemAppearance() {
  const mode = useAppearance();
  useEffect(() => {
    if (Platform.OS === 'web') document.documentElement.style.colorScheme = mode === 'auto' ? 'light dark' : mode;
    else Appearance.setColorScheme(mode);
  }, [mode]);
}
