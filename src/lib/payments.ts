import { FunctionsHttpError } from '@supabase/supabase-js';
import { useQuery } from '@tanstack/react-query';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { useGym } from './auth';
import { supabase } from './supabase';

type Action = 'connect' | 'refresh' | 'checkout' | 'cancel' | 'portal' | 'close_checkout' | 'cancel_all';

/** Los cobros online no están puestos en marcha en el servidor. */
const NOT_READY = 'payments_unavailable';
export const isNotReady = (error: unknown) => (error as { message?: string } | null)?.message === NOT_READY;

/** Pide algo a la Edge Function `payments`. Sus errores llevan un código, como los de SQL. */
async function request<T>(action: Action, input: object = {}): Promise<T> {
  const { data, error } = await supabase.functions.invoke('payments', {
    body: { action, app: Platform.OS !== 'web', ...input },
  });
  // Sin publicar todavía en este servidor: para quien la usa es lo mismo que sin configurar.
  if (error instanceof FunctionsHttpError && error.context.status === 404) throw { message: NOT_READY };
  if (error instanceof FunctionsHttpError) throw await error.context.json().catch(() => error);
  if (error) throw error;
  return data as T;
}

/** Abre una página de Stripe, que al terminar vuelve a `/payment`. */
async function openPage(action: Action, input: object) {
  const { url } = await request<{ url: string }>(action, input);
  if (Platform.OS === 'web') {
    window.location.assign(url);
    // La página sigue aquí un momento: así el botón no se puede pulsar otra vez.
    await new Promise((done) => setTimeout(done, 5000));
  } else await WebBrowser.openBrowserAsync(url);
}

export const billing = {
  connect: (gym: string) => openPage('connect', { gym }),
  buyPlan: (plan: string) => openPage('checkout', { plan }),
  payMembership: (membership: string) => openPage('checkout', { membership }),
  changeCard: (subscription: string) => openPage('portal', { subscription }),
  cancel: (p: { subscription: string; undo?: boolean }) => request('cancel', p),
  /** Tras cobrar en mano: cierra la página de pago que el socio tuviera abierta para esa tarifa. */
  closeCheckout: (membership: string) => request('close_checkout', { membership }),
  /** Antes de borrar la cuenta, para que ningún gimnasio le siga cobrando. */
  cancelAll: async () => {
    const { data } = await supabase.rpc('my_live_subscriptions').throwOnError();
    if (data.length) await request('cancel_all');
  },
  setPlanOnline: async ({ id, online }: { id: string; online: boolean }) =>
    supabase.from('plans').update({ online }).eq('id', id).throwOnError(),
};

/** Si el gimnasio tiene cuenta de Stripe y ya puede cobrar. De paso, lo pone al día. */
export const usePaymentAccount = () => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['payments', gym, 'account'],
    queryFn: () => request<{ connected: boolean; ready: boolean }>('refresh', { gym }),
    retry: (count, error) => count < 2 && !isNotReady(error),
  });
};

/** Las suscripciones en marcha de una persona. */
export const useSubscriptions = (profile: string) =>
  useQuery({
    queryKey: ['payments', 'subscriptions', profile],
    queryFn: async () =>
      (
        await supabase
          .from('subscriptions')
          .select('id, plan_name, price_cents, status, ending, renews_on')
          .eq('profile_id', profile)
          .in('status', ['active', 'trialing', 'past_due'])
          .order('renews_on')
          .throwOnError()
      ).data,
  });

/** Los últimos cobros hechos por la app: los de una persona o los de todo el gimnasio. */
export const usePayments = (profile?: string) => {
  const gym = useGym().id;
  return useQuery({
    queryKey: ['payments', gym, 'list', profile],
    queryFn: async () => {
      const query = supabase.from('payments')
        .select('id, plan_name, amount_cents, refunded_cents, status, method, created_at, profiles (full_name)').eq('gym_id', gym);
      return (await (profile ? query.eq('profile_id', profile) : query).order('created_at', { ascending: false }).limit(50).throwOnError()).data;
    },
  });
};
export type Payment = NonNullable<ReturnType<typeof usePayments>['data']>[number];
