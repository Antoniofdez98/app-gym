import { router, usePathname } from 'expo-router';
import { useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Modal, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAuth, type Profile } from '@/lib/auth';
import { wordsFor } from '@/lib/words';
import { useColors } from '@/theme';

import { AuthForm } from './auth-form';
import { GymLogo } from './brand';
import { Check, ChevronDown, ChevronRight } from './icons';
import { Avatar, Button, Choice, Option, Txt, useWide } from './ui';

/** Por qué no se puede entrar en un centro, si no se puede. */
const obstacle = (p: Profile) =>
  !p.gyms.active ? 'cerrado' : p.status === 'pending' ? 'pendiente' : p.status === 'blocked' ? 'bloqueado' : null;

const label = (p: Profile) => p.gyms.name + (obstacle(p) ? ` (${obstacle(p)})` : '');

const OBSTACLES = { cerrado: 'Este centro está cerrado', pendiente: 'Falta que te acepten', bloqueado: 'Tu cuenta está bloqueada' };
/** Qué es la persona en ese centro o, si no puede entrar, por qué. */
function standing(p: Profile) {
  const stopped = obstacle(p);
  if (stopped) return OBSTACLES[stopped];
  return { athlete: wordsFor(p.gyms.kind).member, coach: 'Entrenador/a', admin: 'Administración' }[p.role];
}

/** Solo aparece si la persona tiene ficha en más de un box. */
export function GymSwitcher() {
  const { profiles, profile, selectGym } = useAuth();
  if (profiles.length < 2 || !profile) return null;
  return (
    <Choice label="Estás en" value={profile.gym_id} onChange={selectGym}
      options={profiles.map((p) => ({ value: p.gym_id, label: label(p) }))} />
  );
}

/**
 * El logo del centro, que al tocarlo despliega los demás para cambiar. Con un solo centro es solo el logo.
 * `children` es lo que se toca.
 */
export function GymMenu({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const path = usePathname();
  const { profiles, profile, selectGym } = useAuth();
  const trigger = useRef<ComponentRef<typeof View>>(null);
  const [top, setTop] = useState<number | null>(null);
  if (profiles.length < 2 || !profile) return <View style={style}>{children}</View>;

  const close = () => setTop(null);
  // En Android la medida puede no contar la barra de estado: nunca más arriba de donde acaba el logo.
  const open = () => trigger.current?.measureInWindow((_x, y, _width, height) => setTop(Math.max(y + height, insets.top + 60) + 8));
  function pick(gymId: string) {
    close();
    if (gymId === profile!.gym_id) return;
    // Lo que hubiera abierto era del otro centro.
    if (path !== '/') router.dismissTo('/');
    selectGym(gymId);
  }

  return (
    <>
      <Pressable ref={trigger} accessibilityRole="button" accessibilityLabel={`Cambiar de centro. Estás en ${profile.gyms.name}`}
        aria-expanded={top !== null} onPress={open} hitSlop={6}
        style={({ pressed }) => [styles.trigger, pressed && { opacity: 0.6 }]}>
        <View style={[{ flexShrink: 1 }, style]}>{children}</View>
        <ChevronDown color={colors.muted} size={20} />
      </Pressable>
      {top !== null && (
        <Modal transparent animationType="fade" onRequestClose={close} aria-label="Cambiar de centro">
          <Pressable accessibilityRole="button" accessibilityLabel="Cerrar" onPress={close} style={[StyleSheet.absoluteFill, styles.backdrop]} />
          <View accessibilityRole="radiogroup" accessibilityLabel="Cambiar de centro"
            style={[styles.menu, { top, backgroundColor: colors.background, borderColor: colors.border }, wide ? { left: 16 } : { right: 20 }]}>
            {profiles.map((p) => {
              const current = p.id === profile.id;
              return (
                <Option key={p.id} role="radio" checked={current} onPress={() => pick(p.gym_id)}
                  style={[styles.item, current && { backgroundColor: colors.surface }]}>
                  <View style={{ flex: 1 }}>
                    <Txt variant="strong">{p.gyms.name}</Txt>
                    <Txt variant="small" tone="muted">{standing(p)}</Txt>
                  </View>
                  {current && <Check color={colors.accent} size={20} />}
                </Option>
              );
            })}
          </View>
        </Modal>
      )}
    </>
  );
}

/** Lo primero que ve, al abrir la app, quien puede entrar en más de un centro. */
export function GymChooser() {
  const { profiles, selectGym, signOut } = useAuth();
  return (
    <AuthForm title="¿En qué centro entras?" intro="Después puedes cambiar a otro en tu perfil o tocando el logo.">
      <View style={{ gap: 12 }}>
        {profiles.map((p) => <GymOption key={p.id} profile={p} onPress={() => selectGym(p.gym_id)} />)}
      </View>
      <Button title="Cerrar sesión" kind="plain" onPress={signOut} />
    </AuthForm>
  );
}

function GymOption({ profile, onPress }: { profile: Profile; onPress: () => void }) {
  const colors = useColors();
  const { gyms: gym } = profile;
  return (
    <Pressable accessibilityRole="button" onPress={onPress}
      style={({ pressed }) => [styles.option, { backgroundColor: colors.surface }, pressed && { opacity: 0.6 }]}>
      <View style={styles.logo}>
        <GymLogo gym={gym} height={52} maxWidth={84} fallback={<Avatar name={gym.name} size={52} />} />
      </View>
      <View style={{ flex: 1 }}>
        <Txt variant="strong">{gym.name}</Txt>
        <Txt variant="small" tone="muted">{standing(profile)}</Txt>
      </View>
      <ChevronRight color={colors.muted} size={20} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  option: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 84, borderRadius: 22, padding: 16 },
  trigger: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 },
  backdrop: { backgroundColor: 'rgba(0,0,0,0.35)' },
  menu: { position: 'absolute', width: 280, maxWidth: '90%', borderWidth: 1, borderRadius: 22, padding: 8, gap: 4 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderRadius: 16, paddingHorizontal: 12, paddingVertical: 8 },
  logo: { width: 84, alignItems: 'center' },
});
