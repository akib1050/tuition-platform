/**
 * Portal branding: derive the brand palette CSS variables from one hex colour.
 * Only used when white text on the colour meets WCAG AA (4.5:1); otherwise the default
 * palette stays, so buttons remain readable.
 */
function channel(c: number) {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function contrastWithWhite(hex: string) {
  const l = relativeLuminance(hex);
  return l === null ? 0 : 1.05 / (l + 0.05);
}

export const MIN_BUTTON_CONTRAST = 4.5;

export function brandStyle(hex: string | null | undefined): React.CSSProperties | undefined {
  if (!hex || contrastWithWhite(hex) < MIN_BUTTON_CONTRAST) return undefined;
  // Tints (50–700, ink) are derived in globals.css on elements with the .brand-scope class,
  // so they adapt to light and dark mode.
  return { ["--color-brand-600" as string]: hex };
}
