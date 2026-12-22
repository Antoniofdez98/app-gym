import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { useEffect } from 'react';
import { Linking, Platform } from 'react-native';

import type { PushLink, PushPermission } from './push';
import { supabase } from './supabase';

// Con la app abierta, el aviso también se enseña.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false,
  }),
});

async function readPermission(): Promise<PushPermission> {
  const { granted, canAskAgain, ios } = await Notifications.getPermissionsAsync();
  if (granted || ios?.status === IosAuthorizationStatus.PROVISIONAL) return 'granted';
  return canAskAgain ? 'undetermined' : 'denied';
}

async function registerDevice() {
  await prepareChannel();
  const { data } = await Notifications.getExpoPushTokenAsync();
  await supabase.rpc('register_device', { p_token: data }).throwOnError();
  return data;
}

/** Android no pide permiso ni enseña avisos si no hay un canal. El servidor los manda a `default`. */
async function prepareChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('default', {
    name: 'Reservas y clases', importance: AndroidImportance.HIGH,
  });
}

export function usePushPermission() {
  // Se vuelve a mirar al volver a la app: puede haber cambiado en los ajustes del móvil.
  const query = useQuery({ queryKey: ['push', 'permission'], networkMode: 'always', queryFn: readPermission });
  return {
    permission: query.data,
    request: async () => {
      await prepareChannel();
      await Notifications.requestPermissionsAsync();
      await query.refetch();
    },
    openSettings: () => { Linking.openSettings(); },
  };
}

export function usePushDevice(userId: string | undefined) {
  const queryClient = useQueryClient();
  const { permission } = usePushPermission();

  // Una vez por arranque y cuenta: `static` evita repetirlo cada vez que se refresca todo.
  const device = useQuery({
    queryKey: ['push', 'device', userId],
    enabled: !!userId && permission === 'granted',
    staleTime: 'static',
    queryFn: registerDevice,
  });

  // Lo que cuenta el aviso ya ha pasado: se refresca lo que haya en pantalla.
  useEffect(() => {
    const subscription = Notifications.addNotificationReceivedListener(() => { queryClient.invalidateQueries(); });
    return () => subscription.remove();
  }, [queryClient]);

  return { failed: device.isError, retry: () => { device.refetch(); } };
}

export function useTappedPush() {
  const response = Notifications.useLastNotificationResponse();
  const { url, gym } = (response?.notification.request.content.data ?? {}) as Partial<PushLink>;
  const valid = typeof url === 'string' && url.startsWith('/') && typeof gym === 'string';
  return { link: valid ? { url, gym } : null, clear: Notifications.clearLastNotificationResponse };
}
