import { createContext, use } from 'react';

import { usePrefersDark } from '@/lib/appearance';
import { brandColors, inkOn } from '@/lib/contrast';

export { inkOn };

// La interfaz es azul noche sobre blanco, con un solo color de marca (`spark`): el de la diagonal del logo y
// el del disco. El resto se reserva para las actividades, los avisos y el del gimnasio, si ha elegido uno, que
// sustituye a la tinta en `primary` y sus compañeros.
const light = {
  background: '#FFFFFF',
  surface: '#F3F5F9',
  sunken: '#E2E7F0',
  border: '#D5DBE7',
  /** Contorno de los campos: contraste de 3:1 con el fondo. */
  outline: '#7F8AA0',
  text: '#16233F',
  muted: '#56617A',
  /** Relleno de botones y de lo elegido. */
  primary: '#16233F',
  onPrimary: '#FFFFFF',
  /** Contorno de lo elegido, para que se distinga aunque el color del gimnasio sea muy claro. */
  primaryEdge: '#16233F',
  /** El mismo color, legible como texto o icono sobre el fondo. */
  accent: '#16233F',
  primarySoft: '#E2E7F0',
  /** El disco de la marca: señala lo elegido y lo que está por llegar. */
  spark: '#FF9E6D',
  onSpark: '#16233F',
  /** Fondo de la próxima clase. */
  cover: '#16233F',
  danger: '#B0151D',
  dangerSoft: '#FCE6E6',
  success: '#12653A',
  successSoft: '#DBF1E4',
  warning: '#774700',
  warningSoft: '#FCEBC8',
};

const dark: typeof light = {
  background: '#0B1222',
  surface: '#151F37',
  sunken: '#243252',
  border: '#2C3A5A',
  outline: '#7080A1',
  text: '#F3F5FA',
  muted: '#A6B1C8',
  primary: '#F3F5FA',
  onPrimary: '#16233F',
  primaryEdge: '#F3F5FA',
  accent: '#F3F5FA',
  primarySoft: '#243252',
  /** El disco de la marca: señala lo elegido y lo que está por llegar. */
  spark: '#FF9E6D',
  onSpark: '#16233F',
  /** Fondo de la próxima clase. */
  cover: '#1C2A4A',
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
  let colors = branded.get(key);
  // Las cuentas se hacen una vez por color: esto lo llama casi todo lo que se pinta, cada vez que se pinta.
  if (!colors) {
    const own = brandColors(brand, base);
    colors = { ...base, ...own, spark: own.onPrimary, onSpark: own.primary };
    branded.set(key, colors);
  }
  return colors;
};

export const fonts = {
  regular: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  semibold: 'Figtree_700Bold',
  display: 'Figtree_800ExtraBold',
  displaySemibold: 'Figtree_700Bold',
};

/** Para distinguir las actividades, sean de box o de estudio. */
export const plateColors = ['#C2503A', '#3B66D0', '#E5A43C', '#2F7F5F', '#66718A', '#7B4C9C'];
export const plateNames = ['Teja', 'Azul', 'Ámbar', 'Verde', 'Gris', 'Ciruela'];

/** Desde este ancho se pone el menú a la izquierda. */
export const wideLayout = 900;
/** Desde este ancho caben dos columnas junto al menú. */
export const columnsLayout = 1100;
