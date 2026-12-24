const KEY = 'opened-gym';

/** En qué gimnasio se ha entrado en esta pestaña: así, al recargar la página no se vuelve a preguntar. */
export const openedGym = {
  get: () => sessionStorage.getItem(KEY),
  set: (id: string | null) => (id ? sessionStorage.setItem(KEY, id) : sessionStorage.removeItem(KEY)),
};
