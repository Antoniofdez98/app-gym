import { useColorScheme } from 'react-native';

const light = {
  background: '#EEF0F3',
  surface: '#FFFFFF',
  sunken: '#E3E6EB',
  border: '#D3D8E0',
  text: '#14181F',
  muted: '#5A6372',
  primary: '#1F4FC9',
  onPrimary: '#FFFFFF',
  primarySoft: '#DFE8FC',
  danger: '#B81D24',
  dangerSoft: '#FBE3E3',
  success: '#1D7040',
  successSoft: '#DCF1E3',
  warning: '#865300',
  warningSoft: '#FBEBCB',
};

const dark: typeof light = {
  background: '#0F1217',
  surface: '#1A1E26',
  sunken: '#262C37',
  border: '#343B48',
  text: '#F1F3F6',
  muted: '#A0A9B8',
  primary: '#86A9FF',
  onPrimary: '#0D1530',
  primarySoft: '#212F55',
  danger: '#FF8F8F',
  dangerSoft: '#472023',
  success: '#7BD59B',
  successSoft: '#183B27',
  warning: '#F5C469',
  warningSoft: '#432F0C',
};

export type Colors = typeof light;

export const useIsDark = () => useColorScheme() === 'dark';
export const useColors = (): Colors => (useIsDark() ? dark : light);

export const fonts = {
  regular: 'Barlow_400Regular',
  medium: 'Barlow_500Medium',
  semibold: 'Barlow_600SemiBold',
  display: 'BarlowCondensed_700Bold',
  displaySemibold: 'BarlowCondensed_600SemiBold',
};

/** Los colores de los discos de halterofilia, para distinguir las actividades. */
export const plateColors = ['#D5282F', '#2457D6', '#E0A100', '#2E8B4F', '#6B7280', '#7A3FC2'];

export const wideLayout = 900;
