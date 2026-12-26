import * as Updates from 'expo-updates';
import { useEffect } from 'react';
import { AppState } from 'react-native';

/** Fuera más de este tiempo, ya no hay nada a medias que perder al reiniciar. */
const AWAY = 30 * 60_000;

/**
 * Pone al día la app sin pasar por las tiendas. Al abrirla, `expo-updates` ya busca y descarga la
 * versión nueva, y la usa la próxima vez. Pero hay quien no la cierra nunca: al volver tras un rato
 * fuera, se busca otra vez y, si hay una descargada, se cambia a ella.
 */
export function useAppUpdates() {
  useEffect(() => {
    if (!Updates.isEnabled) return;
    let left: number | null = null;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') left = Date.now();
      if (state !== 'active' || left === null) return;
      const away = Date.now() - left;
      left = null;
      // Sin conexión, se queda con la que tiene.
      if (away > AWAY) update().catch(() => {});
    });
    return () => subscription.remove();
  }, []);
}

let downloaded = false;

async function update() {
  // La descargada en una vuelta anterior: ya está en el móvil y cambiar a ella es inmediato.
  if (downloaded) return Updates.reloadAsync();
  if (!(await Updates.checkForUpdateAsync()).isAvailable) return;
  downloaded = (await Updates.fetchUpdateAsync()).isNew;
}
