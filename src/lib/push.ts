/** Avisos al móvil. En la web no hay: `push.native.ts` es la versión de las apps. */
export type PushPermission = 'granted' | 'denied' | 'undetermined' | 'unsupported';
/** A dónde lleva un aviso: una ruta de la app y el gimnasio al que pertenece. */
export type PushLink = { url: string; gym: string };

export function usePushPermission(): { permission: PushPermission | undefined; request: () => Promise<void>; openSettings: () => void } {
  return { permission: 'unsupported', request: async () => {}, openSettings: () => {} };
}

/** Apunta este móvil a la cuenta, si hay permiso. */
export function usePushDevice(_userId: string | undefined): { failed: boolean; retry: () => void } {
  return { failed: false, retry: () => {} };
}

/** El aviso que se acaba de tocar, hasta que se llame a `clear`. */
export function useTappedPush(): { link: PushLink | null; clear: () => void } {
  return { link: null, clear: () => {} };
}
