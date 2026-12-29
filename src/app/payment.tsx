import { useQueryClient } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import { useEffect } from 'react';
import { Linking, Platform } from 'react-native';

import { Button, Screen, toast, Txt } from '@/components/ui';
import { useAuth } from '@/lib/auth';

const DONE: Record<string, string> = {
  plan: 'Listo. Tu tarifa sale en Perfil en unos segundos',
  card: 'Forma de pago guardada',
};

/**
 * A donde vuelve Stripe. Si se abrió desde la app del móvil, esta página sale en el navegador que
 * abrió la app: pasa los datos a la app, que abre su propia versión de esta pantalla y lo cierra.
 */
export default function PaymentReturn() {
  const { about = '', result = '', app } = useLocalSearchParams<{ about?: string; result?: string; app?: string }>();
  const { home, session } = useAuth();
  const signedIn = !!session;
  const queryClient = useQueryClient();
  const toApp = Platform.OS === 'web' && !!app;
  const link = `appgym://payment?about=${encodeURIComponent(about)}&result=${encodeURIComponent(result)}`;

  useEffect(() => {
    if (toApp) {
      window.location.replace(link);
      return;
    }
    if (Platform.OS === 'ios') void WebBrowser.dismissBrowser();
    // Con la sesión cerrada no hay pantalla de espera a la que ir, y esta se quedaría en blanco.
    router.replace(!signedIn ? '/sign-in' : home === '/pending' ? home : about === 'account' ? '/manage/payments' : '/profile');
    if (result === 'cancelled') toast('No se ha cobrado nada');
    else if (DONE[about]) toast(DONE[about]);
    // El aviso de Stripe puede llegar un poco después que la persona.
    void queryClient.invalidateQueries();
    setTimeout(() => void queryClient.invalidateQueries(), 4000);
  }, [toApp, link, home, signedIn, about, result, queryClient]);

  if (!toApp) return null;
  return (
    <Screen title="Ya está">
      <Txt>Vuelve a la app para seguir.</Txt>
      <Button title="Volver a la app" onPress={() => Linking.openURL(link)} />
    </Screen>
  );
}
