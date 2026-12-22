import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useGym } from '@/lib/auth';
import { parseHex } from '@/lib/contrast';
import { pickLogo } from '@/lib/logo';
import { api, useAction, useGymLogo } from '@/lib/queries';
import { BrandContext, DarkContext, fonts, useColors } from '@/theme';

import { LogoTile } from './brand';
import { Button, Choice, ErrorNotice, Field, Option, QueryState, Section, styles as ui, toast, Txt } from './ui';

const COLORS = [
  { hex: '#D5282F', name: 'Rojo' }, { hex: '#EA580C', name: 'Naranja' }, { hex: '#FACC15', name: 'Amarillo' },
  { hex: '#2E8B4F', name: 'Verde' }, { hex: '#0F766E', name: 'Turquesa' }, { hex: '#2457D6', name: 'Azul' },
  { hex: '#7A3FC2', name: 'Morado' }, { hex: '#DB2777', name: 'Rosa' },
];

/** El logo y el color del gimnasio. */
export function BrandEditor() {
  const gym = useGym();
  const logo = useGymLogo(gym);
  // Aquí y no en el formulario, que se vuelve a montar al cambiar el logo guardado.
  const save = useAction(api.setGymBrand);
  return (
    <Section title="Logo y color">
      <Txt tone="muted">Los ven tus socios en toda la app y al abrir el enlace para unirse.</Txt>
      {gym.logo_at && !logo.data ? <QueryState query={logo} /> : <Form key={gym.logo_at} saved={logo.data ?? null} save={save} />}
    </Section>
  );
}

type Save = ReturnType<typeof useAction<Parameters<typeof api.setGymBrand>[0]>>;

function Form({ saved, save }: { saved: string | null; save: Save }) {
  const gym = useGym();
  const [logo, setLogo] = useState(saved);
  const [logoDark, setLogoDark] = useState(gym.logo_dark);
  const [text, setText] = useState(gym.brand_color ?? '');
  const [picking, setPicking] = useState(false);
  const [pickError, setPickError] = useState<unknown>(null);
  const color = parseHex(text);
  const wrong = !!text.trim() && !color;
  const changed = logo !== saved || (!!logo && logoDark !== gym.logo_dark) || (!wrong && color !== gym.brand_color);

  async function pick() {
    setPicking(true);
    setPickError(null);
    try {
      const image = await pickLogo();
      if (image) setLogo(image);
    } catch (error) {
      setPickError(error);
    }
    setPicking(false);
  }

  return (
    <View style={ui.form}>
      <View style={{ gap: 8 }}>
        <Txt variant="small">Logo</Txt>
        <View style={ui.wrap}>
          <Button small kind="secondary" title={logo ? 'Cambiar logo' : 'Elegir logo'} onPress={pick} busy={picking} />
          {logo && <Button small kind="plain" title="Quitar logo" onPress={() => setLogo(null)} />}
        </View>
        <Txt variant="small" tone="muted">Queda mejor un PNG con el fondo transparente.</Txt>
      </View>
      <ErrorNotice error={pickError} />
      {logo && (
        <Choice label="Fondo del logo" value={logoDark} onChange={setLogoDark}
          options={[{ value: false, label: 'Claro' }, { value: true, label: 'Oscuro' }]} />
      )}
      <View style={{ gap: 8 }} accessibilityRole="radiogroup" accessibilityLabel="Color">
        <Txt variant="small">Color</Txt>
        <View style={ui.wrap}>
          <Swatch name="Sin color, blanco y negro" checked={!text.trim()} onPress={() => setText('')} />
          {COLORS.map(({ hex, name }) => (
            <Swatch key={hex} hex={hex} name={name} checked={color === hex} onPress={() => setText(hex)} />
          ))}
        </View>
      </View>
      <Field label="Código del color (opcional)" value={text} onChangeText={setText} autoCapitalize="characters" autoCorrect={false}
        maxLength={9} placeholder="#1E88E5" error={wrong && 'Tiene que ser como #1E88E5.'}
        hint="Si tu marca tiene un color exacto, escríbelo aquí." />
      <View style={{ gap: 8 }}>
        <Txt variant="small">Así se verá</Txt>
        <View aria-hidden style={styles.previews}>
          {[false, true].map((dark) => (
            <DarkContext key={String(dark)} value={dark}>
              <BrandContext value={color}><Preview name={gym.name} logo={logo} logoDark={logoDark} /></BrandContext>
            </DarkContext>
          ))}
        </View>
        {color && <Txt variant="small" tone="muted">Si hace falta, la app aclara u oscurece un poco el color para que se lea bien.</Txt>}
      </View>
      <ErrorNotice error={save.error} />
      <Button title="Guardar logo y color" busy={save.isPending} disabled={!changed || wrong}
        onPress={() => save.mutate({ gym: gym.id, color, logo, logoDark }, { onSuccess: () => toast('Logo y color guardados') })} />
    </View>
  );
}

function Swatch({ hex, name, checked, onPress }: { hex?: string; name: string; checked: boolean; onPress: () => void }) {
  const colors = useColors();
  return (
    <Option role="radio" checked={checked} label={name} onPress={onPress}
      style={[styles.swatch, { borderColor: checked ? colors.text : 'transparent' }]}>
      <View style={[styles.dot, { borderColor: colors.outline }, hex ? { backgroundColor: hex, borderWidth: 0 } : { backgroundColor: colors.background }]}>
        {!hex && <View style={{ flex: 1, backgroundColor: colors.text }} />}
      </View>
    </Option>
  );
}

/** Una muestra que no se puede pulsar: el nombre, un día elegido y un botón. */
function Preview({ name, logo, logoDark }: { name: string; logo: string | null; logoDark: boolean }) {
  const colors = useColors();
  return (
    <View style={[styles.preview, { backgroundColor: colors.background, borderColor: colors.border }]}>
      {logo && <LogoTile image={logo} onDark={logoDark} height={44} />}
      <Txt variant="heading" accessibilityRole="text" numberOfLines={1}>{name}</Txt>
      <View style={{ flexDirection: 'row', gap: 6 }}>
        {['L 5', 'M 6', 'X 7'].map((day, i) => (
          <View key={day} style={[styles.day, i === 1
            ? { backgroundColor: colors.primary, borderColor: colors.primaryEdge }
            : { backgroundColor: colors.surface, borderColor: colors.surface }]}>
            <Txt variant="small" style={i === 1 && { color: colors.onPrimary }}>{day}</Txt>
          </View>
        ))}
      </View>
      <View style={[styles.button, { backgroundColor: colors.primary }]}>
        <Txt variant="small" style={{ color: colors.onPrimary, fontFamily: fonts.semibold }}>Reservar</Txt>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  swatch: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, padding: 4 },
  dot: { flex: 1, borderRadius: 17, borderWidth: 1, overflow: 'hidden', flexDirection: 'row' },
  previews: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  preview: { flexGrow: 1, flexBasis: 150, borderWidth: 1, borderRadius: 16, padding: 14, gap: 12 },
  day: { flex: 1, borderWidth: 1, borderRadius: 9, paddingVertical: 8, alignItems: 'center' },
  button: { borderRadius: 10, paddingVertical: 11, alignItems: 'center' },
});
