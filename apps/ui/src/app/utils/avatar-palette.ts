export type AvatarPalette = {
   dark: string;
   light: string;
};

type Rgb = [number, number, number];
type Hsl = [number, number, number];

type ColorFamily = {
   /** The family's bright shade: what the text is coloured with. */
   bright: Rgb;
   /** The family's average shade: what a surface is derived from. */
   average: Rgb;
   share: number;
};

/** WCAG AAA for normal text, measured against the worst-case rendered glass surface. */
const MIN_CONTRAST = 7;
/** Must match the glass fill / sheen opacities in comment-user-badge.component.scss. */
const GLASS_FILL_ALPHA = 0.9;
const GLASS_SHEEN_ALPHA = 0.1;
const WHITE: Rgb = [255, 255, 255];
/** Pixels at least this saturated (HSV) and bright count as coloured; the rest are greys. */
const MIN_SATURATION = 0.28;
const MIN_VALUE = 0.22;
/** 15° hue bins; a family is a peak bin plus its two neighbours, so shading stays one colour. */
const HUE_BINS = 24;
/** Shares of opaque pixels a colour family needs to count as dominant for the text / the surface. */
const MIN_TEXT_SHARE = 0.05;
const MIN_SURFACE_SHARE = 0.1;
/** Portion of a family's most luminous pixels averaged into its bright shade (skips lone highlights). */
const BRIGHT_PORTION = 0.4;
/**
 * How many times a pixel at the extreme centre/edge is replicated when building the
 * spatially-weighted pixel lists.  A pixel at normalised distance d contributes
 * round(ZONE_WEIGHT*(1-d)) copies to the centre list and round(ZONE_WEIGHT*d) to the
 * edge list, so dominant colours in each zone win the relevant family election.
 */
const ZONE_WEIGHT = 4;
/** The surface starts this deep, and only goes below the hued floor (towards black) as a last resort. */
const SURFACE_START_LIGHTNESS = 0.16;
const SURFACE_HUED_FLOOR = 0.05;
const LIGHTNESS_STEP = 0.01;

/**
 * Picks the text (light) and surface (dark) colours for an avatar's badge.
 * The text takes the brightest dominant colour of the picture; the surface takes another
 * dominant colour, or a deep shade of the text's own hue. Contrast is then guaranteed by
 * deepening the surface first, so the text colour stays recognisable wherever possible.
 *
 * Centre pixels are weighted toward the light colour (the subject of the image usually sits
 * there) and edge pixels toward the dark/surface colour.
 */
export function extractAvatarPalette(pixels: Uint8ClampedArray, size: number): AvatarPalette | null {
   const { center, edge } = readPixelsByZone(pixels, size);
   if (center.length === 0 && edge.length === 0) {
      return null;
   }
   const fallbackPixels = center.length > 0 ? center : edge;

   const centerFamilies = groupByHue(center);
   const textFamily = pickBest(
      centerFamilies.filter((family) => family.share >= MIN_TEXT_SHARE),
      (family) => 0.5 + relativeLuminance(family.bright) + 0.5 * saturation(family.bright),
   );
   // Greyscale avatars have no colour family; their brightest tones become the text colour.
   const text = textFamily?.bright ?? brightestShade(fallbackPixels);

   const edgeFamilies = groupByHue(edge);
   const surfaceFamily = pickBest(
      edgeFamilies.filter((family) => family.share >= MIN_SURFACE_SHARE),
      (family) => 0.25 + saturation(family.average),
   );
   const surfaceBase = surfaceFamily?.average ?? text;
   const surface = withLightness(surfaceBase, Math.min(rgbToHsl(surfaceBase)[2], SURFACE_START_LIGHTNESS));

   const [resolvedDark, resolvedLight] = ensureContrast(surface, text);
   return { dark: toCss(resolvedDark), light: toCss(resolvedLight) };
}

function readPixelsByZone(pixels: Uint8ClampedArray, size: number): { center: Rgb[]; edge: Rgb[] } {
   const cx = (size - 1) / 2;
   const cy = (size - 1) / 2;
   const maxDist = Math.sqrt(cx * cx + cy * cy);
   const center: Rgb[] = [];
   const edge: Rgb[] = [];

   for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 3] < 128) continue;
      const pixelIndex = i / 4;
      const x = pixelIndex % size;
      const y = Math.floor(pixelIndex / size);
      const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2) / maxDist;
      const rgb: Rgb = [pixels[i], pixels[i + 1], pixels[i + 2]];

      const centerCount = Math.round(ZONE_WEIGHT * (1 - dist));
      const edgeCount = Math.round(ZONE_WEIGHT * dist);
      for (let k = 0; k < centerCount; k++) center.push(rgb);
      for (let k = 0; k < edgeCount; k++) edge.push(rgb);
   }
   return { center, edge };
}

function groupByHue(opaque: Rgb[]): ColorFamily[] {
   const bins: Rgb[][] = Array.from({ length: HUE_BINS }, () => []);
   for (const pixel of opaque) {
      if (saturation(pixel) >= MIN_SATURATION && brightness(pixel) >= MIN_VALUE) {
         bins[Math.min(HUE_BINS - 1, Math.floor(rgbToHsl(pixel)[0] * HUE_BINS))].push(pixel);
      }
   }

   const peaks = bins
      .map((_, index) => index)
      .filter((index) => bins[index].length > 0)
      .sort((a, b) => bins[b].length - bins[a].length);
   const taken = new Set<number>();
   const families: ColorFamily[] = [];
   for (const peak of peaks) {
      if (taken.has(peak)) {
         continue;
      }
      const members = [peak, (peak + HUE_BINS - 1) % HUE_BINS, (peak + 1) % HUE_BINS].filter(
         (index) => !taken.has(index),
      );
      members.forEach((index) => taken.add(index));
      const familyPixels = members.flatMap((index) => bins[index]);
      families.push({
         bright: brightestShade(familyPixels),
         average: averageOf(familyPixels),
         share: familyPixels.length / opaque.length,
      });
   }
   return families;
}

/**
 * Weighs population against appeal; the square root dampens population so a smaller
 * but much brighter family can win over a large dull one.
 */
function pickBest(
   families: ColorFamily[],
   appeal: (family: ColorFamily) => number,
): ColorFamily | undefined {
   let best: ColorFamily | undefined;
   let bestScore = -Infinity;
   for (const family of families) {
      const score = Math.sqrt(family.share) * appeal(family);
      if (score > bestScore) {
         best = family;
         bestScore = score;
      }
   }
   return best;
}

function brightestShade(pixels: Rgb[]): Rgb {
   const ranked = pixels.map((pixel) => ({ pixel, luminance: relativeLuminance(pixel) }));
   ranked.sort((a, b) => b.luminance - a.luminance);
   return averageOf(
      ranked.slice(0, Math.max(1, Math.ceil(ranked.length * BRIGHT_PORTION))).map((entry) => entry.pixel),
   );
}

function averageOf(pixels: Rgb[]): Rgb {
   const sum: Rgb = [0, 0, 0];
   for (const [r, g, b] of pixels) {
      sum[0] += r;
      sum[1] += g;
      sum[2] += b;
   }
   return [sum[0] / pixels.length, sum[1] / pixels.length, sum[2] / pixels.length];
}

/** HSV value: how bright the strongest channel is. */
function brightness(rgb: Rgb): number {
   return Math.max(...rgb) / 255;
}

/** HSV saturation: how far the colour is from grey, independent of its brightness. */
function saturation(rgb: Rgb): number {
   const max = Math.max(...rgb);
   return max === 0 ? 0 : (max - Math.min(...rgb)) / max;
}

function ensureContrast(dark: Rgb, light: Rgb): [Rgb, Rgb] {
   const [darkH, darkS, initialDarkL] = rgbToHsl(dark);
   const [lightH, lightS, initialLightL] = rgbToHsl(light);
   let darkL = initialDarkL;
   let lightL = initialLightL;
   const isReadable = () => {
      const candidateLight = hslToRgb([lightH, lightS, lightL]);
      return (
         contrastRatio(worstCaseSurface(hslToRgb([darkH, darkS, darkL]), candidateLight), candidateLight) >=
         MIN_CONTRAST
      );
   };

   // 1. Deepen the surface while it keeps a hint of its hue: the text colour is the one to preserve.
   while (!isReadable() && darkL > SURFACE_HUED_FLOOR) {
      darkL = Math.max(SURFACE_HUED_FLOOR, darkL - LIGHTNESS_STEP);
   }
   // 2. Then lift the text towards white, keeping its hue.
   while (!isReadable() && lightL < 1) {
      lightL = Math.min(1, lightL + LIGHTNESS_STEP);
   }
   // 3. Last resort: a black surface.
   while (!isReadable() && darkL > 0) {
      darkL = Math.max(0, darkL - LIGHTNESS_STEP);
   }

   return [
      darkL === initialDarkL ? dark : hslToRgb([darkH, darkS, darkL]),
      lightL === initialLightL ? light : hslToRgb([lightH, lightS, lightL]),
   ];
}

/** The translucent dark fill over a white page, under the light sheen: the least contrast light text can get. */
function worstCaseSurface(dark: Rgb, light: Rgb): Rgb {
   return mix(mix(WHITE, dark, GLASS_FILL_ALPHA), light, GLASS_SHEEN_ALPHA);
}

function mix(base: Rgb, overlay: Rgb, alpha: number): Rgb {
   return [
      base[0] + (overlay[0] - base[0]) * alpha,
      base[1] + (overlay[1] - base[1]) * alpha,
      base[2] + (overlay[2] - base[2]) * alpha,
   ];
}

function withLightness(rgb: Rgb, lightness: number): Rgb {
   const [h, s] = rgbToHsl(rgb);
   return hslToRgb([h, s, lightness]);
}

function relativeLuminance([r, g, b]: Rgb): number {
   const channel = (value: number) => {
      const normalized = value / 255;
      return normalized <= 0.04045 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4);
   };
   return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

function contrastRatio(a: Rgb, b: Rgb): number {
   const la = relativeLuminance(a);
   const lb = relativeLuminance(b);
   return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function rgbToHsl([r, g, b]: Rgb): Hsl {
   const rn = r / 255;
   const gn = g / 255;
   const bn = b / 255;
   const max = Math.max(rn, gn, bn);
   const min = Math.min(rn, gn, bn);
   const lightness = (max + min) / 2;
   if (max === min) {
      return [0, 0, lightness];
   }
   const delta = max - min;
   const hslSaturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
   let hue: number;
   if (max === rn) {
      hue = (gn - bn) / delta + (gn < bn ? 6 : 0);
   } else if (max === gn) {
      hue = (bn - rn) / delta + 2;
   } else {
      hue = (rn - gn) / delta + 4;
   }
   return [hue / 6, hslSaturation, lightness];
}

function hslToRgb([h, s, l]: Hsl): Rgb {
   if (s === 0) {
      return [l * 255, l * 255, l * 255];
   }
   const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
   const p = 2 * l - q;
   const hueToChannel = (t: number) => {
      const wrapped = t < 0 ? t + 1 : t > 1 ? t - 1 : t;
      if (wrapped < 1 / 6) {
         return p + (q - p) * 6 * wrapped;
      }
      if (wrapped < 1 / 2) {
         return q;
      }
      if (wrapped < 2 / 3) {
         return p + (q - p) * (2 / 3 - wrapped) * 6;
      }
      return p;
   };
   return [hueToChannel(h + 1 / 3) * 255, hueToChannel(h) * 255, hueToChannel(h - 1 / 3) * 255];
}

function toCss([r, g, b]: Rgb): string {
   return `rgb(${Math.round(r)} ${Math.round(g)} ${Math.round(b)})`;
}
