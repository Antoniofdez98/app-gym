import type { ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import Svg, { Line, Rect } from 'react-native-svg';

import type { Gym } from '@/lib/auth';
import { INK, pngRatio, WHITE } from '@/lib/contrast';
import { useGymLogo } from '@/lib/queries';
import { fonts, useColors } from '@/theme';

/** El símbolo: la «z» de Barzen, hecha con dos barras y una diagonal. */
export function Mark({ height, bars, diagonal }: { height: number; bars?: string; diagonal?: string }) {
  const colors = useColors();
  const fill = bars ?? colors.text;
  return (
    <Svg aria-hidden width={height * 69 / 67} height={height} viewBox="0 0 69 67">
      <Line x1={60.5} y1={8.5} x2={8.5} y2={58.5} strokeWidth={17} stroke={diagonal ?? colors.spark} />
      <Rect width={69} height={17} rx={8.5} fill={fill} />
      <Rect y={50} width={69} height={17} rx={8.5} fill={fill} />
    </Svg>
  );
}

/** El nombre, con el símbolo en el sitio de la «z». */
export function Wordmark({ size, color, diagonal }: { size: number; color: string; diagonal?: string }) {
  const text = { color, fontFamily: fonts.semibold, fontSize: size, lineHeight: size, letterSpacing: -size * 0.02, marginBottom: -size * 0.135 };
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Barzen" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: size * 0.07 }}>
      <Text style={text}>bar</Text>
      <Mark height={size * 0.53} bars={color} diagonal={diagonal} />
      <Text style={text}>en</Text>
    </View>
  );
}

/** El logo de un gimnasio sobre su propio fondo, para que se vea igual con el tema claro y el oscuro. */
export function LogoTile({ image, onDark, height, maxWidth = height * 3 }: {
  image: string; onDark: boolean; height: number; maxWidth?: number;
}) {
  const pad = Math.round(height * 0.12);
  const ratio = pngRatio(image);
  const width = Math.min((height - pad * 2) * ratio, maxWidth - pad * 2);
  return (
    <View aria-hidden style={{ padding: pad, borderRadius: Math.round(height * 0.22), backgroundColor: onDark ? INK : WHITE, alignSelf: 'flex-start' }}>
      <Image accessible={false} source={{ uri: image }} resizeMode="contain" style={{ width, height: width / ratio }} />
    </View>
  );
}

/** El logo del gimnasio, o `fallback` si no ha puesto ninguno. */
export function GymLogo({ gym, fallback = null, ...size }: { gym: Gym; height: number; maxWidth?: number; fallback?: ReactNode }) {
  const logo = useGymLogo(gym);
  if (gym.logo_at && logo.isPending) return <View style={{ height: size.height }} />;
  return logo.data ? <LogoTile image={logo.data} onDark={gym.logo_dark} {...size} /> : fallback;
}
