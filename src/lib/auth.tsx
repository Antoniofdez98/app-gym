import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import type { Tables } from './database.types';
import { openedGym } from './opened-gym';
import { appVersion } from './report';
import { forgetQueries, restoreQueries } from './saved-queries';
import { storedSession, supabase } from './supabase';

export type Gym = Tables<'gyms'>;
/** La ficha de la persona en un gimnasio. Puede tener varias, una por gimnasio. */
export type Profile = Tables<'profiles'> & { gyms: Gym };

type Auth = {
  loading: boolean;
  loadError: boolean;
  session: Session | null;
  /** Todas sus fichas, y la del gimnasio que está usando. */
  profiles: Profile[];
  profile: Profile | null;
  /** La ficha elegida está aceptada y el gimnasio sigue abierto. */
  active: boolean;
  /** Puede entrar en varios gimnasios y aún no ha dicho en cuál: se le pregunta al abrir la app. */
  choosing: boolean;
  /** Pantalla de inicio: navegar a `/` no hace nada si la ficha elegida no está activa. */
  home: '/' | '/pending';
  isStaff: boolean;
  isAdmin: boolean;
  isPlatformAdmin: boolean;
  /** No ha aceptado las normas de uso, o han cambiado: se le enseñan antes de entrar. */
  needsTerms: boolean;
  selectGym: (gymId: string) => void;
  refresh: () => Promise<{ data?: { profiles: Profile[] } }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);
const GYM_KEY = 'gym';

const isUsable = (p: Profile) => p.status === 'active' && p.gyms.active;

async function loadAccount(userId: string) {
  const [profiles, platform, terms] = await Promise.all([
    supabase.from('profiles').select('*, gyms!profiles_gym_id_fkey (*)').eq('user_id', userId).order('created_at').throwOnError(),
    supabase.rpc('is_platform_admin').throwOnError(),
    supabase.rpc('terms_accepted').throwOnError(),
  ]);
  return { profiles: profiles.data as Profile[], isPlatformAdmin: platform.data, termsAccepted: terms.data };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [gymId, setGymId] = useState(() => openedGym.get() ?? localStorage.getItem(GYM_KEY));
  // En cuál ha entrado desde que abrió la app. Se decide una vez: que le acepten en otro no le interrumpe.
  const [opened, setOpened] = useState(openedGym.get);
  const userId = session?.user.id;

  useEffect(() => {
    // La sesión guardada dice quién es antes de que el servidor la renueve, y con ella vuelve lo último que vio:
    // la app se abre con eso y se pone al día después.
    const remember = async () => {
      const stored = await storedSession();
      if (stored) restoreQueries(queryClient, localStorage, appVersion, stored.user.id);
      else forgetQueries(localStorage);
      return stored;
    };
    void remember().then((stored) => setSession((current) => (current === undefined && stored ? stored : current)));

    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') {
        queryClient.clear();
        forgetQueries(localStorage);
        setOpened(null);
      }
      if (event === 'INITIAL_SESSION' && !next) {
        // Sin conexión no ha podido renovarla, pero sigue guardada: no es haber salido. Vale la que había, y las
        // consultas fallan como lo que es, falta de conexión, hasta que el servidor conteste.
        void remember().then((stored) => setSession((current) => (stored ? current ?? stored : null)));
        return;
      }
      // Lo que falló mientras no había conexión se vuelve a pedir en cuanto la sesión está renovada.
      if (event === 'TOKEN_REFRESHED') void queryClient.refetchQueries({ type: 'active', predicate: (query) => query.state.status === 'error' });
      // Al arrancar, Supabase da dos veces la misma sesión que ya se había leído: cambiarla por una copia
      // volvería a pintar toda la app para nada.
      const again = event === 'SIGNED_IN' || event === 'INITIAL_SESSION';
      setSession((current) => (again && current && current.access_token === next?.access_token ? current : next));
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  useEffect(() => openedGym.set(opened), [opened]);

  const account = useQuery({
    queryKey: ['account', userId],
    enabled: !!userId,
    queryFn: () => loadAccount(userId!),
  });

  const profiles = account.data?.profiles ?? [];
  const choosing = !opened && profiles.filter(isUsable).length > 1;
  const last = profiles.find((p) => p.gym_id === gymId);
  // Mientras elige, el último solo cuenta si se puede entrar: si no, se quedaría en su pantalla de espera.
  const profile = (last && (!choosing || isUsable(last)) ? last : null) ?? profiles.find(isUsable) ?? profiles[0] ?? null;
  if (!opened && !choosing && profile) setOpened(profile.gym_id);
  const active = !!profile && isUsable(profile);

  return (
    <AuthContext
      value={{
        loading: session === undefined || (!!userId && account.isPending),
        loadError: account.isError && !account.data,
        session: session ?? null,
        profiles,
        profile,
        active,
        choosing,
        home: active ? '/' : '/pending',
        isStaff: active && profile.role !== 'athlete',
        isAdmin: active && profile.role === 'admin',
        isPlatformAdmin: !!account.data?.isPlatformAdmin,
        needsTerms: account.data?.termsAccepted === false,
        selectGym: (id) => {
          localStorage.setItem(GYM_KEY, id);
          setGymId(id);
          setOpened(id);
        },
        refresh: () => account.refetch(),
        signOut: async () => {
          await supabase.auth.signOut({ scope: 'local' });
        },
      }}>
      {children}
    </AuthContext>
  );
}

export function useAuth(): Auth {
  const auth = use(AuthContext);
  if (!auth) throw new Error('useAuth fuera de AuthProvider');
  return auth;
}

/** El gimnasio en uso. Solo dentro de `(app)`, donde siempre hay uno. */
export function useGym(): Gym {
  const { profile } = useAuth();
  if (!profile) throw new Error('useGym sin gimnasio');
  return profile.gyms;
}
