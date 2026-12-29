import 'expo-sqlite/localStorage/install';
import './device-storage';

import { createClient, type Session } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import type { Database } from './database.types';
import { sessionStorage } from './session-storage';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
if (!url || !key) {
  throw new Error('Faltan EXPO_PUBLIC_SUPABASE_URL y EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY (mira .env.example)');
}

/** Donde Supabase guarda la sesión. Es el nombre que le pone él: se dice aquí para poder leerla. */
const storageKey = `sb-${new URL(url).hostname.split('.')[0]}-auth-token`;

/**
 * La sesión guardada en el dispositivo, sin preguntar al servidor. Puede haber caducado, pero dice quién es:
 * Supabase no la da hasta haberla renovado, y sin conexión eso es medio minuto con la pantalla vacía.
 */
export async function storedSession(): Promise<Session | null> {
  try {
    const stored = JSON.parse((await sessionStorage.getItem(storageKey)) ?? 'null') as Session | null;
    return stored?.user?.id && stored.refresh_token ? stored : null;
  } catch {
    return null;
  }
}

/**
 * Cuando la sesión ha caducado y no se puede renovar (no hay conexión, o el servidor no contesta), Supabase
 * manda las consultas como si no hubiera nadie: volverían vacías o con «sin permiso», y pisarían lo que la app
 * ya tiene. Es un fallo de conexión y como tal se trata: no se manda, se reintenta y no borra nada.
 */
const signedInFetch: typeof fetch = async (input, init) => {
  const bearer = new Headers(init?.headers).get('Authorization');
  const anonymous = !bearer || bearer === `Bearer ${key}`;
  const address = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
  // Lo de `/auth/` va siempre así: es con lo que se entra y con lo que se renueva la sesión.
  if (anonymous && !address.includes('/auth/v1/') && (await storedSession())) throw new TypeError('Network request failed');
  return fetch(input, init);
};

export const supabase = createClient<Database>(url, key, {
  global: { fetch: signedInFetch },
  auth: {
    storage: sessionStorage,
    storageKey,
    autoRefreshToken: true,
    persistSession: true,
    // Los enlaces de los correos van a /confirm-email; una sesión en la URL no se acepta.
    detectSessionInUrl: false,
  },
});

if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Dirección de la versión web, a la que apuntan los enlaces de los correos. */
export const webUrl =
  Platform.OS === 'web' && typeof window !== 'undefined'
    ? window.location.origin
    : process.env.EXPO_PUBLIC_WEB_URL;
