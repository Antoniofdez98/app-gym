import type { QueryClient, QueryKey } from '@tanstack/react-query';

/**
 * Lo último que se vio al abrir la app, guardado en el dispositivo: la próxima vez se pinta con ello al momento y
 * lo nuevo llega después, en vez de esperar al servidor con la pantalla vacía. Sin conexión, es lo que se ve.
 *
 * Solo lo de la propia persona y lo que ve cualquiera de su centro; nada de otros socios. Lo guardado vale para
 * quien lo guardó y para la versión de la app que lo guardó, y se borra al cerrar sesión.
 */
type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Entry = { key: QueryKey; data: unknown; at: number };
type Saved = { build: string; user: string; queries: Entry[] };
type Account = { profiles?: { id: string }[] };

const KEY = 'saved-queries';
/** Con más días ya no orienta: es mejor esperar a lo nuevo. */
const MAX_AGE = 7 * 24 * 60 * 60_000;
/** Las consultas llegan a rachas: se guarda una vez, cuando paran. */
const WAIT = 250;

/** Lo que pinta la pantalla de inicio: la cuenta, el logo, los avisos, el horario y las reservas y tarifas propias. */
const NAMES: ReadonlySet<unknown> = new Set(['account', 'gym-logo', 'announcements', 'sessions', 'memberships']);

/** Si una consulta se guarda. `own` son las fichas de la persona. */
export function isSaved(key: QueryKey, own: ReadonlySet<unknown>) {
  if (!NAMES.has(key[0])) return false;
  // De las clases, el horario y las reservas propias, no quién va a cada una. De las tarifas, las propias: la
  // administración abre también las de otros socios.
  if (key[0] === 'sessions') return key[2] === 'week' || key[2] === 'mine';
  if (key[0] === 'memberships') return own.has(key[1]);
  return true;
}

function read(store: Store): Saved | null {
  try {
    const saved = JSON.parse(store.getItem(KEY) ?? 'null') as Saved | null;
    return saved && Array.isArray(saved.queries) ? saved : null;
  } catch {
    return null;
  }
}

export const forgetQueries = (store: Store) => store.removeItem(KEY);

/** Devuelve a la memoria lo guardado, si es de esta persona y de esta versión. Lo que ya se haya pedido, manda. */
export function restoreQueries(queryClient: QueryClient, store: Store, build: string, user: string, now = Date.now()) {
  const saved = read(store);
  if (!saved) return;
  if (saved.build !== build || saved.user !== user) return forgetQueries(store);
  for (const { key, data, at } of saved.queries) {
    if (now - at > MAX_AGE || queryClient.getQueryData(key) !== undefined) continue;
    // Con su fecha, para saber cuándo deja de valer, y marcado como pendiente: la pantalla que lo use lo vuelve a
    // pedir nada más pintarlo, aunque se guardara hace un segundo. Quien recarga quiere ver lo que haya cambiado.
    queryClient.setQueryData(key, data, { updatedAt: at });
    queryClient.getQueryCache().find({ queryKey: key, exact: true })?.invalidate();
  }
}

/** Lo que hay ahora en memoria que merece guardarse; `null` si no hay cuenta de quién guardarlo. */
function pick(queryClient: QueryClient) {
  const queries = queryClient.getQueryCache().getAll().filter((query) => query.state.data !== undefined);
  const account = queries.filter((query) => query.queryKey[0] === 'account').at(-1);
  if (!account) return null;
  const own = new Set((account.state.data as Account).profiles?.map((profile) => profile.id));
  return { user: account.queryKey[1] as string, queries: queries.filter((query) => isSaved(query.queryKey, own)) };
}

/** Guarda lo que haya cambiado desde la última vez. Devuelve si ha escrito algo. */
export function saveQueries(queryClient: QueryClient, store: Store, build: string, last = new Map<string, unknown>()) {
  const picked = pick(queryClient);
  if (!picked) return false;
  const { user, queries } = picked;
  // Una consulta repetida que trae lo mismo conserva el mismo objeto: no hay nada que escribir.
  if (queries.length === last.size && queries.every((query) => last.get(query.queryHash) === query.state.data)) return false;
  const saved: Saved = {
    build,
    user,
    queries: queries.map((query) => ({ key: query.queryKey, data: query.state.data, at: query.state.dataUpdatedAt })),
  };
  try {
    store.setItem(KEY, JSON.stringify(saved));
  } catch {
    return false; // sin sitio o sin permiso para guardar: la app funciona igual, solo que espera al servidor
  }
  last.clear();
  for (const query of queries) last.set(query.queryHash, query.state.data);
  return true;
}

/**
 * Mantiene guardado lo que se va recibiendo. Devuelve cómo guardar ya lo que esté esperando: para cuando la app se
 * cierra o pasa a segundo plano, que no se pierda lo último (una reserva recién hecha).
 */
export function keepQueriesSaved(queryClient: QueryClient, store: Store, build: string) {
  const last = new Map<string, unknown>();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const save = () => {
    clearTimeout(timer);
    timer = undefined;
    saveQueries(queryClient, store, build, last);
  };
  queryClient.getQueryCache().subscribe((event) => {
    const changed = event.type === 'removed' || (event.type === 'updated' && event.action.type === 'success');
    if (!changed || !NAMES.has(event.query.queryKey[0])) return;
    clearTimeout(timer);
    timer = setTimeout(save, WAIT);
  });
  return () => {
    if (timer !== undefined) save();
  };
}
