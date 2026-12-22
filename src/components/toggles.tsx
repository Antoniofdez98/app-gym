import { View } from 'react-native';

import { Chip, styles, Txt } from './ui';

/** Como `Choice`, pero se pueden marcar varias. */
export function Toggles<T extends string | number>({
  label, hint, options, value, onChange,
}: {
  label: string; hint?: string; options: { value: T; label: string; spoken?: string }[]; value: T[]; onChange: (value: T[]) => void;
}) {
  return (
    <View style={{ gap: 7 }} accessibilityRole="group" accessibilityLabel={label}>
      <Txt variant="small">{label}</Txt>
      <View style={styles.wrap}>
        {options.map((option) => {
          const checked = value.includes(option.value);
          return (
            <Chip key={option.value} role="checkbox" checked={checked} label={option.label} spoken={option.spoken}
              onPress={() => onChange(checked ? value.filter((v) => v !== option.value) : [...value, option.value])} />
          );
        })}
      </View>
      {hint && <Txt variant="small" tone="muted">{hint}</Txt>}
    </View>
  );
}
