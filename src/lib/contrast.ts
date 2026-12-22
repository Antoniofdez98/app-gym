/** Cuentas de color sin nada de la interfaz, para poder probarlas. Los colores son `#RRGGBB`. */
export const INK = '#101214';
export const WHITE = '#FFFFFF';

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

const luminance = (hex: string) => {
  const [r, g, b] = channels(hex).map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

export const contrast = (a: string, b: string) => {
  const [dark, light] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (light + 0.05) / (dark + 0.05);
};

/** Tinta o blanco, lo que se lea mejor sobre ese color. */
export const inkOn = (hex: string) => (contrast(WHITE, hex) >= contrast(INK, hex) ? WHITE : INK);

const mix = (from: string, to: string, amount: number) => {
  const end = channels(to);
  return `#${channels(from).map((c, i) => Math.round(c + (end[i] - c) * amount).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
};

/** El color más parecido a `hex` que cumple `ok`, acercándolo a `to`. */
const toward = (hex: string, to: string, ok: (color: string) => boolean) => {
  let color = hex;
  for (let step = 1; step <= 50 && !ok(color); step++) color = mix(hex, to, step / 50);
  return color;
};

/**
 * Los colores de la interfaz a partir del de un gimnasio. Puede ser cualquiera, así que se corrige
 * lo justo para que los botones no se pierdan en el fondo y los textos se lean.
 */
export function brandColors(hex: string, { background, sunken }: { background: string; sunken: string }) {
  const onDark = inkOn(background) === WHITE;
  const away = onDark ? WHITE : '#000000';
  // Un amarillo se distingue del blanco aunque contraste poco; un negro sobre negro, no.
  const primary = toward(hex, away, (c) => contrast(c, background) >= (onDark ? 2 : 1.25) && contrast(inkOn(c), c) >= 4.5);
  return {
    primary,
    onPrimary: inkOn(primary),
    primaryEdge: toward(primary, away, (c) => contrast(c, background) >= 3),
    accent: toward(primary, away, (c) => contrast(c, background) >= 4.5 && contrast(c, sunken) >= 4.5),
  };
}

/** `#1e88e5`, `1E88E5` o `#18e` → `#1E88E5`. Null si no es un color. */
export function parseHex(text: string): string | null {
  const digits = text.trim().replace(/^#/, '').toUpperCase();
  if (/^[0-9A-F]{6}$/.test(digits)) return `#${digits}`;
  return /^[0-9A-F]{3}$/.test(digits) ? `#${[...digits].map((d) => d + d).join('')}` : null;
}

/** Ancho entre alto de un PNG en `data:`, leído de su cabecera. */
export function pngRatio(uri: string): number {
  const head = atob(uri.slice(uri.indexOf(',') + 1).slice(0, 32));
  const at = (i: number) => [0, 1, 2, 3].reduce((n, k) => n * 256 + head.charCodeAt(i + k), 0);
  return at(16) / at(20);
}
