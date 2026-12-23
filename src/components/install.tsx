import { useState } from 'react';
import { Platform, View } from 'react-native';

import { useColors } from '@/theme';

import { X } from './icons';
import { Button, Disclosure, IconButton, styles, Txt } from './ui';

const HIDDEN_KEY = 'install-hidden';

/** En el navegador de un iPhone o un iPad, y no abierta ya desde la pantalla de inicio. */
function canInstall() {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  // El iPad dice ser un Mac: lo delata la pantalla táctil.
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
  return apple && !window.matchMedia('(display-mode: standalone)').matches;
}

const Steps = () => (
  <View style={{ gap: 4 }}>
    <Txt>1. Toca Compartir, el cuadrado con una flecha. Si no lo ves, está dentro de los tres puntos.</Txt>
    <Txt>2. Baja y elige «Añadir a pantalla de inicio».</Txt>
    <Txt>3. Ábrela desde su icono y entra con tu cuenta.</Txt>
  </View>
);

/** Safari no ofrece instalar una web: hay que contar cómo se hace. */
export function InstallOffer() {
  const colors = useColors();
  const [hidden, setHidden] = useState(() => localStorage.getItem(HIDDEN_KEY) === '1');
  const [open, setOpen] = useState(false);
  if (hidden || !canInstall()) return null;
  const hide = () => {
    localStorage.setItem(HIDDEN_KEY, '1');
    setHidden(true);
  };
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, gap: 8 }]}>
      <View style={[styles.between, { marginTop: -10, marginRight: -10 }]}>
        <Txt variant="strong" style={{ flex: 1 }}>Pon la app en tu pantalla de inicio</Txt>
        <IconButton icon={X} label="Ocultar cómo añadirla a la pantalla de inicio" tone="muted" onPress={hide} />
      </View>
      {open ? <Steps /> : (
        <View style={styles.row}><Button small kind="secondary" title="Ver cómo" onPress={() => setOpen(true)} /></View>
      )}
    </View>
  );
}

/** Lo mismo en Perfil, para quien lo ocultó. */
export function InstallHelp() {
  if (!canInstall()) return null;
  return <Disclosure title="Añadirla a la pantalla de inicio" detail="Para abrirla como una app"><Steps /></Disclosure>;
}
