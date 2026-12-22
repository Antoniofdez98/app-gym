import { Pressable, View } from 'react-native';

import { useColors } from '@/theme';

import { styles, Txt } from './ui';

/** Como `Choice`, pero se pueden marcar varias. */
export function Toggles<T extends string | number>({
  label, hint, options, value, onChange,
}: {
  label: string; hint?: string; options: { value: T; label: string }[]; value: T[]; onChange: (value: T[]) => void;
}) {
  const colors = useColors();
  return (
    <View style={{ gap: 6 }} accessibilityLabel={label}>
      <Txt variant="small">{label}</Txt>
      <View style={styles.wrap}>
        {options.map((option) => {
          const selected = value.includes(option.value);
          return (
            <Pressable
              key={option.value}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: selected }}
              onPress={() => onChange(selected ? value.filter((v) => v !== option.value) : [...value, option.value])}
              style={[
                styles.chip,
                { backgroundColor: selected ? colors.primary : colors.surface, borderColor: selected ? colors.primary : colors.border },
              ]}>
              <Txt variant="small" style={{ color: selected ? colors.onPrimary : colors.text }}>{option.label}</Txt>
            </Pressable>
          );
        })}
      </View>
      {hint && <Txt variant="small" tone="muted">{hint}</Txt>}
    </View>
  );
}
