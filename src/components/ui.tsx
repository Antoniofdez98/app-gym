import { Link, router, type Href } from 'expo-router';
import { useState, type ReactNode } from 'react';
import {
  ActivityIndicator, Image, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, useWindowDimensions, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { errorMessage } from '@/lib/errors';
import { listText } from '@/lib/format';
import { usePageTitle } from '@/lib/page-title';
import { usePhoto } from '@/lib/queries';
import { columnsLayout, fonts, useColors, wideLayout, type Colors } from '@/theme';

import { ArrowLeft, ChevronDown, ChevronRight, Eye, EyeOff } from './icons';

export { confirm, toast } from './feedback';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'strong' | 'small';
type Tone = 'text' | 'muted' | 'primary' | 'danger' | 'success' | 'warning';

const variants: Record<Variant, TextStyle> = {
  display: { fontFamily: fonts.display, fontSize: 34, lineHeight: 40, letterSpacing: -0.8 },
  title: { fontFamily: fonts.display, fontSize: 24, lineHeight: 30, letterSpacing: -0.5 },
  heading: { fontFamily: fonts.displaySemibold, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 },
  body: { fontFamily: fonts.regular, fontSize: 16, lineHeight: 23 },
  strong: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 23 },
  small: { fontFamily: fonts.medium, fontSize: 14, lineHeight: 19 },
};

export function Txt({ variant = 'body', tone = 'text', style, ...props }: TextProps & { variant?: Variant; tone?: Tone }) {
  const colors = useColors();
  const isHeading = variant === 'display' || variant === 'title' || variant === 'heading';
  return (
    <Text
      accessibilityRole={isHeading ? 'header' : undefined}
      {...props}
      style={[variants[variant], { color: tone === 'primary' ? colors.accent : colors[tone] }, style]}
    />
  );
}

export const useWide = () => useWindowDimensions().width >= wideLayout;

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

/**
 * El marco de cada pantalla. Las que se abren encima de otra llevan `sub`: en el móvil el título
 * y la flecha los pone la barra nativa; con el menú a la izquierda, los pone esta.
 */
export function Screen({ title, page = title, sub, action, footer, columns, onRefresh, children }: {
  title?: string; /** El nombre de la pestaña del navegador, si la pantalla no lleva título. */ page?: string;
  sub?: boolean; action?: ReactNode;
  /** Se queda fijo abajo: la acción principal, siempre a mano. */
  footer?: ReactNode;
  /** Deja sitio para dos columnas (`Columns`). */
  columns?: boolean;
  onRefresh?: () => Promise<unknown>; children: ReactNode;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const width = [styles.screen, wide && styles.screenWide, columns && { maxWidth: 1160 }];
  const showTitle = title && (!sub || wide);
  // Sin cabecera del navegador encima, la pantalla llega hasta arriba del todo.
  const top = !!title && !sub;
  usePageTitle(page);
  return (
    <View role="main" style={{ flex: 1, backgroundColor: colors.background }}>
      {/* Fuera de lo que se desplaza: si no, al bajar pasaría por debajo de la hora y la batería. */}
      {top && <View style={{ height: insets.top }} />}
      <ScrollView
        contentContainerStyle={[width, top && { paddingTop: wide ? 32 : 16 }, sub && !footer && { paddingBottom: 40 + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        refreshControl={
          onRefresh && Platform.OS !== 'web' ? (
            <RefreshControl refreshing={false} onRefresh={() => { onRefresh(); }} tintColor={colors.muted} />
          ) : undefined
        }>
        {sub && wide && (
          <Pressable accessibilityRole="button" onPress={goBack} hitSlop={10} style={[styles.row, { gap: 6, alignSelf: 'flex-start', marginBottom: -8 }]}>
            <ArrowLeft color={colors.muted} size={18} />
            <Txt variant="small" tone="muted">Volver</Txt>
          </Pressable>
        )}
        {(showTitle || action) && (
          <View style={styles.between}>
            {showTitle ? <Txt variant="display" style={{ flexShrink: 1 }}>{title}</Txt> : <View />}
            {action}
          </View>
        )}
        {children}
      </ScrollView>
      {footer && (
        <View style={{ borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.background }}>
          <View style={[width, styles.footer, sub && { paddingBottom: 12 + insets.bottom }]}>{footer}</View>
        </View>
      )}
    </View>
  );
}

/** Dos columnas si caben; si no, una debajo de otra (`asideFirst` pone antes la estrecha). */
export function Columns({ main, aside, asideFirst }: { main: ReactNode; aside: ReactNode; asideFirst?: boolean }) {
  const wide = useWindowDimensions().width >= columnsLayout;
  const a = <View key="main" style={[styles.stack, wide && { flex: 5 }]}>{main}</View>;
  const b = <View key="aside" style={[styles.stack, wide && { flex: 3 }]}>{aside}</View>;
  return (
    <View style={wide ? { flexDirection: 'row', alignItems: 'flex-start', gap: 48 } : styles.stack}>
      {!wide && asideFirst ? [b, a] : [a, b]}
    </View>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  return <View style={[styles.card, { backgroundColor: colors.surface }, style]}>{children}</View>;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 12 }}>
      <View style={styles.between}>
        <Txt variant="heading" style={{ flexShrink: 1 }}>{title}</Txt>
        {action}
      </View>
      {children}
    </View>
  );
}

/** Un formulario o unas opciones que no hacen falta siempre: se abren al pulsar. */
export function Disclosure({ title, detail, startOpen = false, children }: {
  title: string; detail?: string; startOpen?: boolean; children: ReactNode;
}) {
  const colors = useColors();
  const [open, setOpen] = useState(startOpen);
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, gap: 16 }]}>
      <Pressable accessibilityRole="button" aria-expanded={open} onPress={() => setOpen(!open)}
        style={({ pressed }) => [styles.between, { margin: -16, padding: 16, minHeight: 60 }, pressed && { opacity: 0.6 }]}>
        <View style={{ flex: 1 }}>
          <Txt variant="strong">{title}</Txt>
          {!!detail && !open && <Txt variant="small" tone="muted">{detail}</Txt>}
        </View>
        <View style={open && { transform: [{ rotate: '180deg' }] }}><ChevronDown color={colors.text} size={22} /></View>
      </Pressable>
      {open && children}
    </View>
  );
}

/** Filas dentro de un mismo bloque, separadas por una línea. */
export function List({ children }: { children: ReactNode }) {
  const colors = useColors();
  const rows = (Array.isArray(children) ? children.flat(2) : [children]).filter(Boolean);
  return (
    <View style={{ borderRadius: 22, backgroundColor: colors.surface, paddingHorizontal: 16 }}>
      {rows.map((row, i) => (
        <View key={row.key ?? i} style={i > 0 && { borderTopWidth: 1, borderColor: colors.border }}>{row}</View>
      ))}
    </View>
  );
}

export function Row({ title, detail, left, right, href, strong = true }: {
  title: string; detail?: string; left?: ReactNode; right?: ReactNode; href?: Href; strong?: boolean;
}) {
  const colors = useColors();
  const content = (
    <>
      {left}
      <View style={{ flex: 1, paddingVertical: 11 }}>
        <Txt variant={strong ? 'strong' : 'body'}>{title}</Txt>
        {!!detail && <Txt variant="small" tone="muted">{detail}</Txt>}
      </View>
      {right}
      {href && <ChevronRight color={colors.muted} size={20} />}
    </>
  );
  // Un enlace de verdad: en la web se abre con el teclado y en otra pestaña.
  if (href) return <Link href={href} asChild><Pressable style={styles.item}>{content}</Pressable></Link>;
  return <View style={styles.item}>{content}</View>;
}

/** La foto de una persona, o sus iniciales si no ha puesto ninguna. */
export function Avatar({ name, photo, size = 38 }: { name: string; photo?: string | null; size?: number }) {
  const colors = useColors();
  const image = usePhoto(photo);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((word) => word[0]).join('').toUpperCase();
  return (
    <View aria-hidden style={{
      width: size, height: size, borderRadius: size / 2, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sunken, overflow: 'hidden',
    }}>
      {image ? <Image accessible={false} source={{ uri: image }} style={{ width: size, height: size }} />
        : <Txt variant="strong" style={{ fontSize: size * 0.37, lineHeight: size * 0.5 }}>{initials}</Txt>}
    </View>
  );
}

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'plain';

export function Button({
  title, onPress, kind = 'primary', busy, disabled, small, label, icon: Icon, needs,
}: {
  title: string; onPress: () => void; kind?: ButtonKind; busy?: boolean; disabled?: boolean; small?: boolean; label?: string;
  icon?: typeof ArrowLeft;
  /** Lo que falta por rellenar, por ejemplo `{ 'el título': !!title }`. Bloquea el botón y lo explica debajo. */
  needs?: Record<string, boolean>;
}) {
  const colors = useColors();
  const [background, color] = {
    primary: [colors.primary, colors.onPrimary],
    secondary: [colors.sunken, colors.text],
    danger: [colors.dangerSoft, colors.danger],
    plain: ['transparent', colors.text],
  }[kind];
  const missing = Object.entries(needs ?? {}).filter(([, ok]) => !ok).map(([name]) => name);
  const blocked = disabled || missing.length > 0;
  const off = blocked || busy;
  const button = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      aria-disabled={!!off}
      aria-busy={!!busy}
      disabled={off}
      hitSlop={small ? 4 : 0}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, small && styles.buttonSmall, kind === 'plain' && (small ? { paddingHorizontal: 6 } : styles.buttonPlain), { backgroundColor: background },
        blocked && { opacity: 0.4 }, pressed && { opacity: 0.75, transform: [{ scale: 0.98 }] },
      ]}>
      {/* El texto sigue ocupando su sitio para que el botón no cambie de ancho. */}
      <View style={[styles.row, { gap: 7, opacity: busy ? 0 : 1 }]}>
        {Icon && <Icon color={color} size={small ? 17 : 20} />}
        <Txt variant={small ? 'small' : 'strong'} numberOfLines={1}
          style={{ color, fontFamily: fonts.semibold, textDecorationLine: kind === 'plain' ? 'underline' : 'none' }}>
          {title}
        </Txt>
      </View>
      {busy && <ActivityIndicator style={StyleSheet.absoluteFill} color={color} size="small" />}
    </Pressable>
  );
  if (!needs) return button;
  return (
    <View style={{ gap: 6 }}>
      {button}
      {missing.length > 0 && (
        <Txt variant="small" tone="muted" style={{ textAlign: 'center' }}>{`Falta ${listText(missing)}`}</Txt>
      )}
    </View>
  );
}

/** Un botón que es solo un icono. */
export function IconButton({ icon: Icon, label, onPress, disabled, tone = 'text' }: {
  icon: typeof ArrowLeft; label: string; onPress: () => void; disabled?: boolean; tone?: Tone;
}) {
  const colors = useColors();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} aria-disabled={!!disabled} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.icon, disabled && { opacity: 0.4 }, pressed && { backgroundColor: colors.sunken }]}>
      <Icon color={colors[tone]} size={21} />
    </Pressable>
  );
}

export function Field({ label, hint, error, style, secureTextEntry, ...props }: TextInputProps & {
  label: string; hint?: string; /** Por qué no vale lo escrito. */ error?: string | false | null;
}) {
  const colors = useColors();
  const [shown, setShown] = useState(false);
  return (
    <View style={{ gap: 6, flexGrow: 1, flexShrink: 1 }}>
      <Txt variant="small">{label}</Txt>
      <View>
        <TextInput
          accessibilityLabel={label}
          placeholderTextColor={colors.muted}
          secureTextEntry={secureTextEntry && !shown}
          // Al enseñar la contraseña, el teclado la trataría como texto: mayúscula al empezar y corrector.
          {...(secureTextEntry && { autoCapitalize: 'none', autoCorrect: false })}
          aria-invalid={!!error}
          {...props}
          style={[
            styles.input,
            { color: colors.text, borderColor: error ? colors.danger : colors.outline, backgroundColor: colors.background },
            props.multiline && { minHeight: 190, paddingVertical: 12, textAlignVertical: 'top' },
            props.editable === false && { backgroundColor: colors.surface, borderColor: colors.border },
            secureTextEntry && { paddingRight: 50 },
            style,
          ]}
        />
        {secureTextEntry && (
          <View style={{ position: 'absolute', right: 3, top: 3 }}>
            <IconButton icon={shown ? EyeOff : Eye} tone="muted" label={shown ? 'Ocultar lo escrito' : 'Mostrar lo escrito'} onPress={() => setShown(!shown)} />
          </View>
        )}
      </View>
      {error ? <Txt variant="small" tone="danger" aria-live="polite">{error}</Txt> : hint && <Txt variant="small" tone="muted">{hint}</Txt>}
    </View>
  );
}

/** En web, `Pressable` solo atiende la barra espaciadora si es un botón. */
const pressWithSpace = (onPress: () => void) => Platform.OS === 'web' ? {
  onKeyDown: (event: { key?: string; preventDefault: () => void }) => {
    if (event.key !== ' ') return;
    event.preventDefault();
    onPress();
  },
} : {};

/** Lo común a todo lo que se marca: anuncia su estado y se maneja con el teclado. */
export function Option({ role, checked, label, onPress, style, children }: {
  role: 'radio' | 'checkbox'; checked: boolean; label?: string; onPress: () => void;
  style?: StyleProp<ViewStyle>; children?: ReactNode;
}) {
  return (
    <Pressable accessibilityRole={role} accessibilityLabel={label} aria-checked={checked} onPress={onPress} {...pressWithSpace(onPress)}
      style={({ pressed }) => [style, pressed && { opacity: 0.6 }]}>
      {children}
    </Pressable>
  );
}

export function Chip({ role, checked, label, spoken, onPress }: {
  role: 'radio' | 'checkbox'; checked: boolean; label: string; /** Si lo escrito va abreviado. */ spoken?: string; onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Option role={role} checked={checked} label={spoken} onPress={onPress}
      style={[styles.chip, { backgroundColor: checked ? colors.primary : colors.background, borderColor: checked ? colors.primaryEdge : colors.border }]}>
      <Txt variant="small" style={{ color: checked ? colors.onPrimary : colors.text }}>{label}</Txt>
    </Option>
  );
}

export function Choice<T extends string | number | boolean | null>({
  label, options, value, onChange, hideLabel,
}: {
  label: string; options: { value: T; label: string; spoken?: string }[]; value: T; onChange: (value: T) => void; hideLabel?: boolean;
}) {
  return (
    <View style={{ gap: 7 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      {!hideLabel && <Txt variant="small">{label}</Txt>}
      <View style={styles.wrap}>
        {options.map((option) => (
          <Chip key={String(option.value)} role="radio" checked={option.value === value} label={option.label} spoken={option.spoken}
            onPress={() => onChange(option.value)} />
        ))}
      </View>
    </View>
  );
}

/** Para pasar de una vista a otra de la misma pantalla. */
export function Segments<T extends string | number>({ label, options, value, onChange, fit }: {
  label: string; options: { value: T; label: string; spoken?: string }[]; value: T; onChange: (value: T) => void;
  /** Cada opción, tan ancha como su nombre. Para cuando son muchas y de largo distinto: a partes iguales no caben. */
  fit?: boolean;
}) {
  const colors = useColors();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={[styles.segments, { backgroundColor: colors.surface }]}>
      {options.map((option) => {
        const checked = option.value === value;
        return (
          <Option key={option.value} role="radio" checked={checked} label={option.spoken} onPress={() => onChange(option.value)}
            style={[styles.segment, fit && styles.segmentFit, checked && { backgroundColor: colors.primary, borderColor: colors.primaryEdge }]}>
            <Txt variant="small" numberOfLines={1} style={{ fontFamily: fonts.semibold, color: checked ? colors.onPrimary : colors.muted }}>{option.label}</Txt>
          </Option>
        );
      })}
    </View>
  );
}

const softOf: Record<Exclude<Tone, 'text' | 'muted'>, keyof Colors> = {
  primary: 'primarySoft', danger: 'dangerSoft', success: 'successSoft', warning: 'warningSoft',
};

export function Tag({ children, tone }: { children: string; tone: keyof typeof softOf }) {
  const colors = useColors();
  return (
    <View style={[styles.tag, { backgroundColor: colors[softOf[tone]] }]}>
      <Txt variant="small" tone={tone} style={{ fontSize: 13, lineHeight: 17, fontFamily: fonts.semibold }}>{children}</Txt>
    </View>
  );
}

export function Notice({ tone, children }: { tone: keyof typeof softOf; children: ReactNode }) {
  const colors = useColors();
  return (
    <View
      aria-live="polite"
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
      style={[styles.notice, { backgroundColor: colors[softOf[tone]] }]}>
      <Txt tone={tone}>{children}</Txt>
    </View>
  );
}

/** Cuando no hay nada: qué irá ahí y qué se puede hacer. */
export function Empty({ children, action }: { children: string; action?: ReactNode }) {
  const colors = useColors();
  return (
    <View style={[styles.card, { alignItems: 'flex-start', backgroundColor: colors.surface }]}>
      <Txt tone="muted">{children}</Txt>
      {action}
    </View>
  );
}

export const ErrorNotice = ({ error }: { error: unknown }) =>
  error ? <Notice tone="danger">{errorMessage(error)}</Notice> : null;

/** Estado de carga, error o vacío de una consulta. Con datos, no pinta nada. */
export function QueryState({
  query, empty,
}: {
  query: { isPending: boolean; error: unknown; data: unknown; refetch: () => unknown }; empty?: string;
}) {
  const colors = useColors();
  if (query.isPending) return <ActivityIndicator accessibilityLabel="Cargando" style={{ padding: 32 }} color={colors.accent} />;
  if (query.error) {
    return (
      <View style={{ gap: 10, alignItems: 'flex-start' }}>
        <ErrorNotice error={query.error} />
        <Button small kind="secondary" title="Reintentar" onPress={() => query.refetch()} />
      </View>
    );
  }
  if (empty && Array.isArray(query.data) && query.data.length === 0) {
    return <Empty>{empty}</Empty>;
  }
  return null;
}

export const styles = StyleSheet.create({
  screen: { width: '100%', maxWidth: 640, alignSelf: 'center', padding: 20, paddingBottom: 40, gap: 28 },
  screenWide: { maxWidth: 760, alignSelf: 'flex-start', paddingHorizontal: 40, paddingTop: 32 },
  footer: { paddingTop: 12, paddingBottom: 12, gap: 8 },
  stack: { gap: 28 },
  form: { gap: 18 },
  card: { borderRadius: 22, padding: 16, gap: 14 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  fields: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 52, borderRadius: 26, paddingHorizontal: 20, alignItems: 'center', justifyContent: 'center' },
  buttonSmall: { minHeight: 44, borderRadius: 22, paddingHorizontal: 16 },
  // Solo se pulsa el texto: al tocar el hueco de al lado para quitar el teclado, no debe pasar nada.
  buttonPlain: { alignSelf: 'center' },
  icon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 50, minWidth: 0, borderWidth: 1, borderRadius: 16, paddingHorizontal: 16, fontFamily: fonts.regular, fontSize: 16 },
  chip: { minHeight: 44, minWidth: 44, borderRadius: 22, borderWidth: 1, paddingHorizontal: 15, alignItems: 'center', justifyContent: 'center' },
  segments: { flexDirection: 'row', borderRadius: 26, padding: 4, gap: 4 },
  segment: { flex: 1, minHeight: 44, borderRadius: 22, borderWidth: 1, borderColor: 'transparent', paddingHorizontal: 1, alignItems: 'center', justifyContent: 'center' },
  segmentFit: { flexGrow: 1, flexShrink: 0, flexBasis: 'auto', paddingHorizontal: 2 },
  tag: { borderRadius: 12, paddingHorizontal: 10, paddingVertical: 3 },
  notice: { borderRadius: 18, padding: 14 },
});
