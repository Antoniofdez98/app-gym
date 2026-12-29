import 'expo-sqlite/localStorage/install';

import * as SecureStore from 'expo-secure-store';

// iOS puede rechazar valores de más de 2 KB y la sesión ocupa más, así que se parte.
// 600 caracteres caben aunque todos ocuparan 3 bytes.
const CHUNK = 600;
const INSTALLED = 'installed';

// El llavero de iOS sobrevive a desinstalar la app; `localStorage`, no. Al estrenar una
// instalación se olvida la sesión anterior.
const fresh = !localStorage.getItem(INSTALLED);
localStorage.setItem(INSTALLED, '1');

const count = async (key: string) => Number((await SecureStore.getItemAsync(key)) ?? 0);

async function erase(key: string) {
  const parts = await count(key);
  await SecureStore.deleteItemAsync(key);
  for (let i = 0; i < parts; i++) await SecureStore.deleteItemAsync(`${key}.${i}`);
}

const forgotten = new Set<string>();

async function read(key: string) {
  if (fresh && !forgotten.has(key)) {
    forgotten.add(key);
    await erase(key);
  }
  const parts = await count(key);
  if (!parts) return null;
  const values = await Promise.all(Array.from({ length: parts }, (_, i) => SecureStore.getItemAsync(`${key}.${i}`)));
  return values.includes(null) ? null : values.join('');
}

// Supabase lee la sesión antes de cada consulta, y descifrarla es lento en Android: se lee una vez.
const known = new Map<string, Promise<string | null>>();

/** La sesión, cifrada por el sistema (llavero de iOS, Keystore de Android). */
export const sessionStorage = {
  getItem(key: string) {
    const reading = known.get(key) ?? read(key);
    if (!known.has(key)) {
      known.set(key, reading);
      // Solo se recuerda una sesión leída entera: si falta o falla, se vuelve a mirar la próxima vez.
      const forget = () => { if (known.get(key) === reading) known.delete(key); };
      reading.then((value) => { if (value === null) forget(); }, forget);
    }
    return reading;
  },
  async setItem(key: string, value: string) {
    known.set(key, Promise.resolve(value));
    forgotten.add(key);
    // Primero se borra: si la app se cierra a medias, falta la sesión en vez de quedar mezclada.
    await erase(key);
    const parts = Math.ceil(value.length / CHUNK);
    for (let i = 0; i < parts; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * CHUNK, (i + 1) * CHUNK));
    await SecureStore.setItemAsync(key, String(parts));
  },
  async removeItem(key: string) {
    known.set(key, Promise.resolve(null)); // que nadie lea a medio borrar
    await erase(key);
  },
};
