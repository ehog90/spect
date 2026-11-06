import { AvatarPalette } from '@app/utils/avatar-palette';

type Rgb = [number, number, number];

const SURFACE_BASE: Rgb = [18, 20, 26];
/** Share of the primary colour in the surface; the rest is the near-black base. */
const SURFACE_TINT = 0.2;
const MIN_TEXT_CONTRAST = 4.5;
const LIGHTEN_STEP = 0.08;
const FALLBACK: AvatarPalette = { dark: '#1c1f27', light: '#ffffff' };

function parseHex(value: string): Rgb | null {
   const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value.trim());
   if (!match) {
      return null;
   }
   const hex = match[1].length === 3 ? [...match[1]].map((c) => c + c).join('') : match[1];
   return [0, 2, 4].map((offset) => Number.parseInt(hex.slice(offset, offset + 2), 16)) as Rgb;
}

function toHex(color: Rgb): string {
   return `#${color.map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}

function mix(from: Rgb, to: Rgb, amount: number): Rgb {
   return from.map((c, i) => c + (to[i] - c) * amount) as Rgb;
}

function luminance([r, g, b]: Rgb): number {
   const [lr, lg, lb] = [r, g, b].map((c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
   });
   return 0.2126 * lr + 0.7152 * lg + 0.0722 * lb;
}

function contrast(a: Rgb, b: Rgb): number {
   const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
   return (hi + 0.05) / (lo + 0.05);
}

/**
 * Dark surface and light text derived from the theme's primary colour, for commenters whose
 * avatar gives no palette. The text keeps the primary hue and is only lightened as far as needed to stay readable.
 */
export function readPrimaryPalette(): AvatarPalette {
   const primary = parseHex(getComputedStyle(document.documentElement).getPropertyValue('--bs-primary'));
   if (!primary) {
      return FALLBACK;
   }
   const surface = mix(SURFACE_BASE, primary, SURFACE_TINT);
   let text = primary;
   while (contrast(text, surface) < MIN_TEXT_CONTRAST && text.some((c) => c < 255)) {
      text = mix(text, [255, 255, 255], LIGHTEN_STEP);
   }
   return { dark: toHex(surface), light: toHex(text) };
}
