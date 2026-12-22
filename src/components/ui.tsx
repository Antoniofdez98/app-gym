import type { ReactNode } from 'react';
import {
  ActivityIndicator, Alert, Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type TextStyle, type ViewStyle,
} from 'react-native';

import { errorMessage } from '@/lib/errors';
import { fonts, useColors, type Colors } from '@/theme';

type Variant = 'display' | 'title' | 'heading' | 'body' | 'strong' | 'small';
type Tone = 'text' | 'muted' | 'primary' | 'danger' | 'success' | 'warning';

const variants: Record<Variant, TextStyle> = {
  display: { fontFamily: fonts.display, fontSize: 36, lineHeight: 40 },
  title: { fontFamily: fonts.display, fontSize: 26, lineHeight: 30 },
  heading: { fontFamily: fonts.displaySemibold, fontSize: 21, lineHeight: 25 },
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
      style={[variants[variant], { color: colors[tone] }, style]}
    />
  );
}

export function Screen({ children, onRefresh }: { children: ReactNode; onRefresh?: () => Promise<unknown> }) {
  const colors = useColors();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.screen}
      keyboardShouldPersistTaps="handled"
      automaticallyAdjustKeyboardInsets
      refreshControl={
        onRefresh && Platform.OS !== 'web' ? (
          <RefreshControl refreshing={false} onRefresh={() => { onRefresh(); }} tintColor={colors.muted} />
        ) : undefined
      }>
      {children}
    </ScrollView>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const colors = useColors();
  return <View style={[styles.card, { backgroundColor: colors.surface }, style]}>{children}</View>;
}

export function Section({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <View style={{ gap: 10 }}>
      <View style={styles.between}>
        <Txt variant="heading">{title}</Txt>
        {action}
      </View>
      {children}
    </View>
  );
}

type ButtonKind = 'primary' | 'secondary' | 'danger' | 'plain';

export function Button({
  title, onPress, kind = 'primary', busy, disabled, small, label,
}: {
  title: string; onPress: () => void; kind?: ButtonKind; busy?: boolean; disabled?: boolean; small?: boolean; label?: string;
}) {
  const colors = useColors();
  const [background, color] = {
    primary: [colors.primary, colors.onPrimary],
    secondary: [colors.primarySoft, colors.primary],
    danger: [colors.dangerSoft, colors.danger],
    plain: ['transparent', colors.primary],
  }[kind];
  const off = disabled || busy;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      hitSlop={small ? 6 : 0}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button, small && styles.buttonSmall, { backgroundColor: background },
        disabled && { opacity: 0.45 }, pressed && { opacity: 0.75 },
      ]}>
      {/* El texto sigue ocupando su sitio para que el botón no cambie de ancho. */}
      <Txt variant={small ? 'small' : 'strong'} style={{ color, opacity: busy ? 0 : 1 }} numberOfLines={1}>
        {title}
      </Txt>
      {busy && <ActivityIndicator style={StyleSheet.absoluteFill} color={color} size="small" />}
    </Pressable>
  );
}

export function Field({ label, hint, style, ...props }: TextInputProps & { label: string; hint?: string }) {
  const colors = useColors();
  return (
    <View style={{ gap: 5, flexGrow: 1, flexShrink: 1 }}>
      <Txt variant="small">{label}</Txt>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.muted}
        {...props}
        style={[
          styles.input,
          { color: colors.text, borderColor: colors.border, backgroundColor: colors.surface },
          props.multiline && { minHeight: 150, paddingVertical: 11, textAlignVertical: 'top' },
          style,
        ]}
      />
      {hint && <Txt variant="small" tone="muted">{hint}</Txt>}
    </View>
  );
}

export function Choice<T extends string | number | boolean | null>({
  label, options, value, onChange,
}: {
  label: string; options: { value: T; label: string }[]; value: T; onChange: (value: T) => void;
}) {
  const colors = useColors();
  return (
    <View style={{ gap: 6 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Txt variant="small">{label}</Txt>
      <View style={styles.wrap}>
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={String(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(option.value)}
              style={[
                styles.chip,
                { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border },
              ]}>
              <Txt variant="small" style={{ color: selected ? colors.onPrimary : colors.text }}>{option.label}</Txt>
            </Pressable>
          );
        })}
      </View>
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
      <Txt variant="small" tone={tone}>{children}</Txt>
    </View>
  );
}

export function Notice({ tone, children }: { tone: keyof typeof softOf; children: ReactNode }) {
  const colors = useColors();
  return (
    <View
      accessibilityLiveRegion="polite"
      accessibilityRole={tone === 'danger' ? 'alert' : undefined}
      style={[styles.notice, { backgroundColor: colors[softOf[tone]] }]}>
      <Txt tone={tone}>{children}</Txt>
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
  if (query.isPending) return <ActivityIndicator style={{ padding: 32 }} color={colors.primary} />;
  if (query.error) {
    return (
      <View style={{ gap: 10, alignItems: 'flex-start' }}>
        <ErrorNotice error={query.error} />
        <Button small kind="secondary" title="Reintentar" onPress={() => query.refetch()} />
      </View>
    );
  }
  if (empty && Array.isArray(query.data) && query.data.length === 0) {
    return <Txt tone="muted" style={{ paddingVertical: 20 }}>{empty}</Txt>;
  }
  return null;
}

/** Alert.alert no hace nada en web. */
export function confirm(title: string, message: string, action: string, onConfirm: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(`${title}\n\n${message}`)) onConfirm();
    return;
  }
  Alert.alert(title, message, [
    { text: 'Volver', style: 'cancel' },
    { text: action, style: 'destructive', onPress: onConfirm },
  ]);
}

export const styles = StyleSheet.create({
  screen: { width: '100%', maxWidth: 720, alignSelf: 'center', padding: 16, paddingBottom: 48, gap: 20 },
  card: { borderRadius: 12, padding: 16, gap: 12 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  fields: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  button: { minHeight: 48, borderRadius: 10, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  buttonSmall: { minHeight: 36, borderRadius: 8, paddingHorizontal: 14 },
  input: { minHeight: 48, minWidth: 0, borderWidth: 1, borderRadius: 10, paddingHorizontal: 13, fontFamily: fonts.regular, fontSize: 16 },
  chip: { minHeight: 38, borderRadius: 8, borderWidth: 1, paddingHorizontal: 13, justifyContent: 'center' },
  tag: { borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3, alignSelf: 'flex-start' },
  notice: { borderRadius: 10, padding: 13 },
});
