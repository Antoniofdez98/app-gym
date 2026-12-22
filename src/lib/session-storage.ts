/** Dónde se guarda la sesión en web. En el móvil se usa `session-storage.native.ts`. */
export const sessionStorage = {
  getItem: async (key: string) => localStorage.getItem(key),
  setItem: async (key: string, value: string) => localStorage.setItem(key, value),
  removeItem: async (key: string) => localStorage.removeItem(key),
};
