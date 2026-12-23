import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import type { Tables } from './database.types';
import { supabase } from './supabase';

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
  /** Pantalla de inicio: navegar a `/` no hace nada si la ficha elegida no está activa. */
  home: '/' | '/pending';
  isStaff: boolean;
  isAdmin: boolean;
  isPlatformAdmin: boolean;
  selectGym: (gymId: string) => void;
  refresh: () => Promise<{ data?: { profiles: Profile[] } }>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);
const GYM_KEY = 'gym';

const isUsable = (p: Profile) => p.status === 'active' && p.gyms.active;

async function loadAccount(userId: string) {
  const [profiles, platform] = await Promise.all([
    supabase.from('profiles').select('*, gyms!profiles_gym_id_fkey (*)').eq('user_id', userId).order('created_at').throwOnError(),
    supabase.rpc('is_platform_admin').throwOnError(),
  ]);
  return { profiles: profiles.data as Profile[], isPlatformAdmin: platform.data };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [gymId, setGymId] = useState(() => localStorage.getItem(GYM_KEY));
  const userId = session?.user.id;

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') queryClient.clear();
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  const account = useQuery({
    queryKey: ['account', userId],
    enabled: !!userId,
    queryFn: () => loadAccount(userId!),
  });

  const profiles = account.data?.profiles ?? [];
  const profile = profiles.find((p) => p.gym_id === gymId) ?? profiles.find(isUsable) ?? profiles[0] ?? null;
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
        home: active ? '/' : '/pending',
        isStaff: active && profile.role !== 'athlete',
        isAdmin: active && profile.role === 'admin',
        isPlatformAdmin: !!account.data?.isPlatformAdmin,
        selectGym: (id) => {
          localStorage.setItem(GYM_KEY, id);
          setGymId(id);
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
