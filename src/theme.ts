import { createContext, use } from 'react';
import { useColorScheme } from 'react-native';

// La interfaz es tinta sobre blanco: el color se reserva para las actividades (los discos) y los avisos.
const light = {
  background: '#FFFFFF',
  surface: '#F3F4F6',
  sunken: '#E4E6EA',
  border: '#D5D8DE',
  /** Contorno de los campos: contraste de 3:1 con el fondo. */
  outline: '#868C97',
  text: '#101214',
  muted: '#575D67',
  primary: '#101214',
  onPrimary: '#FFFFFF',
  primarySoft: '#E4E6EA',
  danger: '#B0151D',
  dangerSoft: '#FCE6E6',
  success: '#12653A',
  successSoft: '#DBF1E4',
  warning: '#774700',
  warningSoft: '#FCEBC8',
};

const dark: typeof light = {
  background: '#0D0E10',
  surface: '#191B1F',
  sunken: '#2A2D33',
  border: '#33373E',
  outline: '#737A86',
  text: '#F5F6F7',
  muted: '#A5ABB5',
  primary: '#F5F6F7',
  onPrimary: '#101214',
  primarySoft: '#2A2D33',
  danger: '#FF9292',
  dangerSoft: '#44191C',
  success: '#7FDBA2',
  successSoft: '#14382A',
  warning: '#F7C767',
  warningSoft: '#40300F',
};

export type Colors = typeof light;

/** Fuerza el tema oscuro en una parte de la pantalla: la pizarra y la portada. */
export const DarkContext = createContext(false);

export const useIsDark = () => {
  const system = useColorScheme() === 'dark';
  return use(DarkContext) || system;
};
export const useColors = (): Colors => (useIsDark() ? dark : light);

export const fonts = {
  regular: 'SofiaSans_400Regular',
  medium: 'SofiaSans_500Medium',
  semibold: 'SofiaSans_700Bold',
  display: 'SofiaSansExtraCondensed_800ExtraBold',
  displaySemibold: 'SofiaSansExtraCondensed_700Bold',
};

/** Los colores de los discos de halterofilia, para distinguir las actividades. */
export const plateColors = ['#D5282F', '#2457D6', '#E0A100', '#2E8B4F', '#6B7280', '#7A3FC2'];
export const plateNames = ['Rojo', 'Azul', 'Amarillo', 'Verde', 'Gris', 'Morado'];

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** Tinta o blanco, lo que se lea mejor sobre ese color. */
export const inkOn = (hex: string) => {
  const l = luminance(hex);
  return 1.05 / (l + 0.05) >= (l + 0.05) / 0.056 ? '#FFFFFF' : '#101214';
};

/** Desde este ancho se pone el menú a la izquierda. */
export const wideLayout = 900;
/** Desde este ancho caben dos columnas junto al menú. */
export const columnsLayout = 1100;
