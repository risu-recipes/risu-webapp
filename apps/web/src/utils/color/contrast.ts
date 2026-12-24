/** Contrast of text on a colour (WCAG 2.x); used to pick white or dark text on the tints of categories and labels. */

type Rgb = [number, number, number];

/** The dark text colour of the app (`--accent-foreground` in theme.css) and plain white. */
export const INK = { light: "#ffffff", dark: "#1a1208" } as const;

export function parseHex(hex: string): Rgb {
  const match = /^#([\da-f]{6})$/i.exec(hex);
  if (!match) throw new Error(`Not a #rrggbb colour: ${hex}`);
  const value = Number.parseInt(match[1], 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** Relative luminance, 0 (black) to 1 (white). */
export function luminance(hex: string): number {
  const [r, g, b] = parseHex(hex).map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Contrast ratio of two colours, 1 to 21. */
export function contrastRatio(a: string, b: string): number {
  const [lighter, darker] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Which text colour reads better on the background: white ("light") or the dark ink. */
export function inkOn(background: string): keyof typeof INK {
  return contrastRatio(INK.light, background) > contrastRatio(INK.dark, background) ? "light" : "dark";
}
