import { createContext, use } from 'react';

import { usePrefersDark } from '@/lib/appearance';
import { brandColors, inkOn } from '@/lib/contrast';

export { inkOn };

// La interfaz es tinta sobre blanco: el color se reserva para las actividades (los discos), los avisos
// y el del gimnasio, si ha elegido uno, que sustituye a la tinta en `primary` y sus compañeros.
const light = {
  background: '#FFFFFF',
  surface: '#F3F4F6',
  sunken: '#E4E6EA',
  border: '#D5D8DE',
  /** Contorno de los campos: contraste de 3:1 con el fondo. */
  outline: '#868C97',
  text: '#101214',
  muted: '#575D67',
  /** Relleno de botones y de lo elegido. */
  primary: '#101214',
  onPrimary: '#FFFFFF',
  /** Contorno de lo elegido, para que se distinga aunque el color del gimnasio sea muy claro. */
  primaryEdge: '#101214',
  /** El mismo color, legible como texto o icono sobre el fondo. */
  accent: '#101214',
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
  primaryEdge: '#F5F6F7',
  accent: '#F5F6F7',
  primarySoft: '#2A2D33',
  danger: '#FF9292',
  dangerSoft: '#44191C',
  success: '#7FDBA2',
  successSoft: '#14382A',
  warning: '#F7C767',
  warningSoft: '#40300F',
};

export type Colors = typeof light;

/** Fuerza un tema en una parte de la pantalla: la pizarra y la portada van siempre oscuras. */
export const DarkContext = createContext<boolean | null>(null);
/** El color del gimnasio en uso. Null: los de la app. */
export const BrandContext = createContext<string | null>(null);

const branded = new Map<string, Colors>();

export const useIsDark = () => {
  const dark = usePrefersDark();
  return use(DarkContext) ?? dark;
};

export const useColors = (): Colors => {
  const isDark = useIsDark();
  const brand = use(BrandContext);
  const base = isDark ? dark : light;
  if (!brand) return base;
  const key = `${brand}${isDark}`;
  const colors = branded.get(key) ?? { ...base, ...brandColors(brand, base) };
  branded.set(key, colors);
  return colors;
};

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

/** Desde este ancho se pone el menú a la izquierda. */
export const wideLayout = 900;
/** Desde este ancho caben dos columnas junto al menú. */
export const columnsLayout = 1100;
