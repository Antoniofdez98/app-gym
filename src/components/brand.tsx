import Svg, { Rect } from 'react-native-svg';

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
