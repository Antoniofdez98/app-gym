import type { ReactNode } from 'react';
import { Image, Text, View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';

import type { Gym } from '@/lib/auth';
import { INK, pngRatio, WHITE } from '@/lib/contrast';
import { useGymLogo } from '@/lib/queries';
import { fonts, useColors } from '@/theme';

/**
 * El símbolo: una barra y un disco, que juntos son la «b» de Barzen. La barra es la del box y la del barre;
 * el disco, el que se carga, la pelota de pilates y la calma del «zen».
 */
export function Mark({ height, bar, disc }: { height: number; bar?: string; disc?: string }) {
  const colors = useColors();
  return (
    <Svg aria-hidden width={height * 0.84} height={height} viewBox="0 0 63 75">
      <Rect x={0} y={0} width={12.5} height={75} rx={6.25} fill={bar ?? colors.text} />
      <Circle cx={36.5} cy={48} r={18} strokeWidth={17} fill="none" stroke={disc ?? colors.spark} />
    </Svg>
  );
}

/** El nombre: el símbolo hace de «b». */
export function Wordmark({ size, color, disc }: { size: number; color: string; disc?: string }) {
  return (
    <View accessible accessibilityRole="image" accessibilityLabel="Barzen" style={{ flexDirection: 'row', alignItems: 'flex-end', gap: size * 0.025 }}>
      <Mark height={size * 0.75} bar={color} disc={disc} />
      <Text style={{ color, fontFamily: fonts.semibold, fontSize: size, lineHeight: size, letterSpacing: -size * 0.02, marginBottom: -size * 0.135 }}>arzen</Text>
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
