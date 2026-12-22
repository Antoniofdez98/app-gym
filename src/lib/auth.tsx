import type { Session } from '@supabase/supabase-js';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { createContext, use, useEffect, useState, type ReactNode } from 'react';

import type { Tables } from './database.types';
import { supabase } from './supabase';

type Profile = Tables<'profiles'>;

type Auth = {
  loading: boolean;
  session: Session | null;
  profile: Profile | null;
  profileError: boolean;
  isStaff: boolean;
  isAdmin: boolean;
  refreshProfile: () => Promise<unknown>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const userId = session?.user.id;

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (event === 'SIGNED_OUT') queryClient.clear();
      setSession(next);
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  const profile = useQuery({
    queryKey: ['profile', userId],
    enabled: !!userId,
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select().eq('id', userId!).maybeSingle().throwOnError();
      // La cuenta se borró en otro dispositivo pero aquí queda una sesión guardada.
      if (!data) await supabase.auth.signOut({ scope: 'local' });
      return data;
    },
  });

  const active = profile.data?.status === 'active';
  const role = profile.data?.role;

  return (
    <AuthContext
      value={{
        loading: session === undefined || (!!userId && profile.isPending),
        session: session ?? null,
        profile: profile.data ?? null,
        profileError: profile.isError && !profile.data,
        isStaff: active && (role === 'coach' || role === 'admin'),
        isAdmin: active && role === 'admin',
        refreshProfile: () => profile.refetch(),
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
