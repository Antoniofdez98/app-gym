import Constants from 'expo-constants';
import { useSegments } from 'expo-router';
import { useEffect } from 'react';
import { Platform } from 'react-native';

import { isUnexpected } from './errors';
import { supabase } from './supabase';

const version = Constants.expoConfig?.version ?? '';
const commit: string | undefined = Constants.expoConfig?.extra?.commit;
/** «1.0.0 (32eb626)» */
export const appVersion = commit ? `${version} (${commit})` : version;

// Cada fallo se apunta una vez por arranque: así las veces dicen a cuántas personas les pasa.
const sent = new Set<string>();
const LIMIT = 20;
let signedIn = false;
let screen = '/';

/** Apunta un fallo para el panel de la plataforma. El servidor quita del mensaje los datos personales. */
function report(error: unknown) {
  const { message = String(error) } = (error ?? {}) as { message?: string };
  // «Script error.» es de otra página o de una extensión del navegador.
  if (__DEV__ || !signedIn || message === 'Script error.' || sent.size >= LIMIT || sent.has(message)) return;
  sent.add(message);
  supabase.rpc('report_error', { p_message: message, p_screen: screen, p_platform: Platform.OS, p_version: appVersion })
    .then(() => {}, () => {});
}

/** Lo que falla al pedir o guardar datos. Las reglas de negocio y la falta de conexión no son fallos. */
export const reportServerError = (error: unknown) => {
  if (isUnexpected(error)) report(error);
};

type ErrorUtils = {
  getGlobalHandler: () => (error: unknown, isFatal?: boolean) => void;
  setGlobalHandler: (handler: (error: unknown, isFatal?: boolean) => void) => void;
};

/** Apunta los fallos que nadie ha recogido mientras haya una sesión. */
export function useErrorReports(hasSession: boolean) {
  // Los nombres de los archivos, no la dirección, que puede llevar un código de invitación.
  const segments = useSegments();
  useEffect(() => {
    signedIn = hasSession;
    screen = `/${segments.filter((s) => !s.startsWith('(')).join('/')}`;
  });

  useEffect(() => {
    if (Platform.OS === 'web') {
      const onError = (event: ErrorEvent) => report(event.error ?? event);
      const onRejection = (event: PromiseRejectionEvent) => reportServerError(event.reason);
      window.addEventListener('error', onError);
      window.addEventListener('unhandledrejection', onRejection);
      return () => {
        window.removeEventListener('error', onError);
        window.removeEventListener('unhandledrejection', onRejection);
      };
    }
    const { ErrorUtils } = globalThis as unknown as { ErrorUtils: ErrorUtils };
    const previous = ErrorUtils.getGlobalHandler();
    ErrorUtils.setGlobalHandler((error, isFatal) => {
      report(error);
      previous(error, isFatal);
    });
    return () => ErrorUtils.setGlobalHandler(previous);
  }, []);
}
