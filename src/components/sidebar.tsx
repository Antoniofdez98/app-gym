import { Link, usePathname, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { useAuth, useGym } from '@/lib/auth';
import { useWords } from '@/lib/words';
import { useColors } from '@/theme';

import { GymLogo, Mark } from './brand';
import { GymMenu } from './gym-switcher';
import { Activity, ArrowLeft, CalendarDays, ClipboardList, Clock, CreditCard, Dumbbell, FileText, MapIcon, Megaphone, NotebookPen, RefreshCw, Settings, Tag, User, UserMinus, Users } from './icons';
import { Avatar, Txt } from './ui';

type Item = { href: Href; label: string; icon: typeof User; under?: string[] };

const MAIN: Item[] = [
  { href: '/', label: 'Clases', icon: CalendarDays, under: ['/class/'] },
  { href: '/wods', label: 'WOD', icon: Dumbbell, under: ['/wod/', '/record/', '/timer', '/manage/wod'] },
  { href: '/planning', label: 'Planning', icon: NotebookPen, under: ['/planning/'] },
];
/** Lo de quien lleva la plataforma. */
export const PLATFORM: Item[] = [
  { href: '/panel', label: 'Estado', icon: Activity },
  { href: '/panel/roadmap', label: 'Roadmap', icon: MapIcon },
  { href: '/platform', label: 'Centros', icon: Dumbbell },
  { href: '/panel/contract', label: 'Contrato', icon: NotebookPen },
  { href: '/panel/docs', label: 'Documentación', icon: FileText, under: ['/panel/docs/'] },
];
const ADMIN: Item[] = [
  { href: '/manage/members', label: 'Socios', icon: Users, under: ['/manage/member/', '/manage/import'] },
  { href: '/manage/inactive', label: 'Dejan de venir', icon: UserMinus },
  { href: '/manage/renew', label: 'Renovar tarifas', icon: RefreshCw },
  { href: '/manage/news', label: 'Avisos a los socios', icon: Megaphone },
  { href: '/manage/schedule', label: 'Horario semanal', icon: Clock },
  { href: '/manage/plans', label: 'Tarifas', icon: Tag },
  { href: '/manage/payments', label: 'Cobros online', icon: CreditCard },
  { href: '/manage/settings', label: 'Ajustes', icon: Settings },
];

/** El menú de las pantallas anchas. Está en todas, también en las que en el móvil se abren encima. */
export function Sidebar() {
  const colors = useColors();
  const gym = useGym();
  const { profile, isStaff, isAdmin } = useAuth();
  const { workout } = useWords();
  return (
    <View accessibilityRole={'navigation' as never} style={[styles.bar, { backgroundColor: colors.surface }]}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 16, gap: 4 }}>
        <GymMenu style={[styles.brand, !!gym.logo_at && { flexDirection: 'column', alignItems: 'flex-start' }]}>
          <GymLogo gym={gym} height={48} maxWidth={196} fallback={<View style={styles.mark}><Mark height={22} bars="#FFFFFF" /></View>} />
          <Txt variant="heading" accessibilityRole="text" numberOfLines={2} style={!gym.logo_at && { flexShrink: 1 }}>{gym.name}</Txt>
        </GymMenu>
        {MAIN.map((item) => <Entry key={item.label} {...item} label={item.href === '/wods' ? workout : item.label} />)}
        {isStaff && <Entry href="/manage" label="Gestión" icon={ClipboardList} under={['/manage/new-class']} />}
        {isAdmin && ADMIN.map((item) => <Entry key={item.label} {...item} inner />)}
        <View style={{ flex: 1, minHeight: 24 }} />
        <Entry href="/profile" label={profile?.full_name ?? 'Perfil'} icon={User} person />
      </ScrollView>
    </View>
  );
}

export function PlatformSidebar() {
  const colors = useColors();
  const { home } = useAuth();
  return (
    <View accessibilityRole={'navigation' as never} style={[styles.bar, { backgroundColor: colors.surface }]}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 16, gap: 4 }}>
        <View style={styles.brand}>
          <View style={styles.mark}><Mark height={22} bars="#FFFFFF" /></View>
          <Txt variant="heading" accessibilityRole="text" style={{ flex: 1 }}>Panel de la app</Txt>
        </View>
        {PLATFORM.map((item) => <Entry key={item.label} {...item} />)}
        <View style={{ flex: 1, minHeight: 24 }} />
        <Entry href={home} label="Volver a la app" icon={ArrowLeft} />
      </ScrollView>
    </View>
  );
}

function Entry({ href, label, icon: Icon, under = [], inner, person }: Item & { inner?: boolean; person?: boolean }) {
  const colors = useColors();
  const path = usePathname();
  const { profile } = useAuth();
  const current = path === href || under.some((start) => path.startsWith(start));
  const color = current ? colors.onPrimary : colors.text;
  return (
    <Link href={href} asChild>
      <Pressable aria-current={current ? 'page' : undefined} style={StyleSheet.flatten([styles.entry, inner && styles.inner, current && { backgroundColor: colors.primary }])}>
        {person ? <Avatar name={label} photo={profile?.photo} size={32} /> : <Icon color={color} size={inner ? 18 : 21} />}
        <View style={{ flexShrink: 1 }}>
          <Txt variant={inner ? 'small' : 'strong'} numberOfLines={1} style={{ color }}>{label}</Txt>
          {person && <Txt variant="small" style={{ color }}>Tu perfil</Txt>}
        </View>
      </Pressable>
    </Link>
  );
}

const styles = StyleSheet.create({
  bar: { width: 244 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingBottom: 22, paddingTop: 8, paddingHorizontal: 4 },
  mark: { width: 44, height: 44, borderRadius: 12, backgroundColor: '#16233F', alignItems: 'center', justifyContent: 'center' },
  entry: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46, borderRadius: 23, paddingHorizontal: 14 },
  inner: { minHeight: 40, marginLeft: 20 },
});
