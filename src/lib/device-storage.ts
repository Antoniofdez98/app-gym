/**
 * Con las cookies bloqueadas del todo, hay navegadores que no dejan ni mirar `localStorage`: da un error, y la app
 * se quedaba en el logo del arranque sin decir nada. Entonces se guarda en memoria, lo que dure la pestaña: se
 * puede entrar y usar la app, y al cerrarla no queda nada, que es lo que esa persona le ha pedido a su navegador.
 *
 * En el móvil no hace falta: `localStorage` lo pone expo-sqlite.
 */
const inMemory = (): Storage => {
  const items = new Map<string, string>();
  return {
    get length() { return items.size; },
    key: (index) => [...items.keys()][index] ?? null,
    getItem: (key) => items.get(key) ?? null,
    setItem: (key, value) => { items.set(key, String(value)); },
    removeItem: (key) => { items.delete(key); },
    clear: () => items.clear(),
  };
};

if (process.env.EXPO_OS === 'web' && typeof window !== 'undefined') {
  for (const name of ['localStorage', 'sessionStorage'] as const) {
    let works = false;
    try {
      window[name].getItem(name);
      works = true;
    } catch {
      // Bloqueado: el navegador lanza un error al tocarlo, o no lo tiene.
    }
    if (!works) Object.defineProperty(window, name, { value: inMemory(), configurable: true });
  }
}
