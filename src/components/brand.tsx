import type { ReactNode } from 'react';
import { Image, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';

import type { Gym } from '@/lib/auth';
import { INK, pngRatio, WHITE } from '@/lib/contrast';
import { useGymLogo } from '@/lib/queries';
import { plateColors } from '@/theme';

const [red, blue, yellow, green] = plateColors;
const PLATES = [
  { x: 14, w: 20, h: 100, color: red }, { x: 37, w: 18, h: 100, color: blue },
  { x: 58, w: 15, h: 80, color: yellow }, { x: 76, w: 11, h: 58, color: green },
];

/** El emblema: una barra cargada, vista de lado. Se dibuja sobre fondo oscuro. */
export function LoadedBar({ height, sleeve = '#C9CDD4' }: { height: number; sleeve?: string }) {
  return (
    <Svg aria-hidden width={height * 1.2} height={height} viewBox="0 0 120 100">
      <Rect x={0} y={45} width={120} height={10} rx={2} fill={sleeve} />
      {PLATES.map((p) => <Rect key={p.x} x={p.x} y={50 - p.h / 2} width={p.w} height={p.h} rx={5} fill={p.color} />)}
    </Svg>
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
