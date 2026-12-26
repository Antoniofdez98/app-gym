import { Figtree_400Regular, Figtree_500Medium, Figtree_700Bold, Figtree_800ExtraBold } from '@expo-google-fonts/figtree';
import { focusManager, MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useFonts } from 'expo-font';
import { router, Stack, type Href } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';

import { FeedbackHost } from '@/components/feedback';
import { HomeBarSpace } from '@/components/home-bar';
import { Button, Notice, Screen } from '@/components/ui';
import { useSystemAppearance } from '@/lib/appearance';
import { AuthProvider, useAuth } from '@/lib/auth';
import { usePushDevice, useTappedPush } from '@/lib/push';
import { reportServerError, useErrorReports } from '@/lib/report';
import { useAppUpdates } from '@/lib/updates';
import { BrandContext, useColors } from '@/theme';

SplashScreen.preventAutoHideAsync();

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: reportServerError }),
  mutationCache: new MutationCache({ onError: reportServerError }),
  defaultOptions: {
    queries: {
      staleTime: 5_000,
      // Los errores de Postgres no se arreglan repitiendo; los de red, sí.
      retry: (count, error) => count < 2 && !(error as { code?: string }).code,
    },
  },
});

export default function RootLayout() {
  useSystemAppearance();
  useAppUpdates();
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const subscription = AppState.addEventListener('change', (state) => focusManager.setFocused(state === 'active'));
    return () => subscription.remove();
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <GymColor>
          <HomeBarSpace>
            <Navigator />
            <FeedbackHost />
          </HomeBarSpace>
        </GymColor>
      </AuthProvider>
      <StatusBar style="auto" />
    </QueryClientProvider>
  );
}

/** Pinta la app con el color del gimnasio en uso; mientras se elige, con el de la marca. */
function GymColor({ children }: { children: ReactNode }) {
  const { profile, choosing } = useAuth();
  return <BrandContext value={(!choosing && profile?.gyms.brand_color) || null}>{children}</BrandContext>;
}

function Navigator() {
  const colors = useColors();
  const { loading, loadError, session, active, isPlatformAdmin, refresh, signOut } = useAuth();
  const [fontsLoaded, fontsError] = useFonts({
    Figtree_400Regular, Figtree_500Medium, Figtree_700Bold, Figtree_800ExtraBold,
  });
  const ready = !loading && (fontsLoaded || !!fontsError);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync();
  }, [ready]);

  // Al iniciar sesión se deja puesta la pantalla anterior hasta tener la cuenta: si se desmontara,
  // se perdería la ruta en la que estaba (por ejemplo, una invitación).
  const next = { signedIn: !!session, active, isPlatformAdmin };
  const [guards, setGuards] = useState<typeof next | null>(null);
  if (ready && (guards?.signedIn !== next.signedIn || guards.active !== active || guards.isPlatformAdmin !== isPlatformAdmin)) {
    setGuards(next);
  }

  usePushDevice(session?.user.id);
  useErrorReports(!!session);
  useOpenPush(!!guards?.active && ready);

  if (!guards || (!ready && guards.signedIn)) return null;
  if (session && loadError) {
    return (
      <Screen title="Sin conexión">
        <Notice tone="danger">No se ha podido cargar tu cuenta. Comprueba la conexión.</Notice>
        <Button title="Reintentar" onPress={refresh} />
        <Button title="Cerrar sesión" kind="plain" onPress={signOut} />
      </Screen>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.background } }}>
      {/* Sin `redirectTo` se abriría la primera pantalla disponible, que para la plataforma es su panel. */}
      <Stack.Protected guard={guards.signedIn && guards.active} redirectTo={guards.signedIn ? '/pending' : undefined}>
        <Stack.Screen name="(app)" />
      </Stack.Protected>
      <Stack.Protected guard={guards.signedIn && !guards.active}>
        <Stack.Screen name="pending" />
      </Stack.Protected>
      <Stack.Protected guard={!guards.signedIn} redirectTo={guards.active ? '/' : '/pending'}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Protected guard={guards.isPlatformAdmin}>
        <Stack.Screen name="panel" />
        <Stack.Screen name="platform" />
      </Stack.Protected>
      <Stack.Screen name="join/index" />
      <Stack.Screen name="join/[code]" />
      <Stack.Screen name="invite/[token]" />
      <Stack.Screen name="reset-password" />
      <Stack.Screen name="payment" />
      <Stack.Screen name="+not-found" />
    </Stack>
  );
}

/** Al tocar un aviso, pasa al gimnasio del que viene y abre su pantalla. */
function useOpenPush(ready: boolean) {
  const { link, clear } = useTappedPush();
  const { profile, profiles, active, choosing, selectGym } = useAuth();
  const url = link?.url;
  const gym = link?.gym;
  useEffect(() => {
    if (!url || !gym || !profile) return;
    if (profile.gym_id !== gym || choosing) {
      // El cambio de gimnasio vuelve a pasar por aquí, ya con su ficha.
      if (!profiles.some((p) => p.gym_id === gym)) { clear(); return; }
      // Lo que hubiera abierto era del otro gimnasio.
      if (router.canDismiss()) router.dismissAll();
      selectGym(gym);
    } else if (ready && active) {
      clear();
      router.navigate(url as Href);
    }
  }, [url, gym, profile, profiles, active, choosing, ready, selectGym, clear]);
}
