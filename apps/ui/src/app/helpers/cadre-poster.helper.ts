import { UserActivity, UserBenchmark } from '@app/types/user.type';
import { WordCloudLayout } from '@app/types/word-cloud.type';
import { heatmapIntensity } from '@components/heatmap/heatmap-color';
import { layoutWordCloud } from '@helpers/word-cloud-layout.helper';
import { topWordCounts } from '@helpers/word-cloud.helper';

export type CadrePosterPalette = { dark: string; light: string };

export type CadrePosterInput = {
   title: string;
   /** Length of the time window every section was fetched for. */
   days: number;
   palette: CadrePosterPalette;
   avatar: HTMLImageElement | null;
   activity: UserActivity | null;
   benchmarkHistory: UserBenchmark[];
   reputation: number | null;
   images: HTMLImageElement[];
   wordCloud: WordCloudLayout | null;
   logo: HTMLImageElement | null;
   generatedAt: Date;
};

type Rect = { x: number; y: number; width: number; height: number };
type HeatmapColumn = { date: Date | null; hours: number[] };
type HeatmapData = { columns: HeatmapColumn[]; bucket: number; comments: number; activeDays: number };

// The layout is designed in logical units and drawn at a scale. Every profile gets the very same canvas size
// (at most MAX_PNG_HEIGHT px high), unless the PNG would exceed MAX_PNG_BYTES, which is then re-drawn smaller.
const LOGICAL_WIDTH = 1000;
const LOGICAL_HEIGHT = 1160;
const MAX_PNG_HEIGHT = 2500;
const MAX_PNG_BYTES = 4_000_000;
const MAX_RENDER_SCALE = Math.floor((MAX_PNG_HEIGHT / LOGICAL_HEIGHT) * 100) / 100;
const MIN_RENDER_SCALE = 1;
const SCALE_STEP = 0.85;
const MARGIN = 36;
const GAP = 16;
const CARD_RADIUS = 22;
const CARD_PAD = 22;
const TITLE_HEIGHT = 34;
const CONTENT_WIDTH = LOGICAL_WIDTH - MARGIN * 2;

const HEADER_HEIGHT = 132;
const HEATMAP_CARD_HEIGHT = 364;
const MIDDLE_HEIGHT = 216;
const CLOUD_CARD_HEIGHT =
   LOGICAL_HEIGHT - MARGIN * 2 - GAP * 3 - HEADER_HEIGHT - HEATMAP_CARD_HEIGHT - MIDDLE_HEIGHT;
const BENCHMARK_WIDTH = 580;
const IMAGES_WIDTH = CONTENT_WIDTH - BENCHMARK_WIDTH - GAP;

const FLAG_FONT_FAMILY = 'Twemoji Country Flags';
const FLAG_FONT_URL = '/fonts/TwemojiCountryFlags.woff2';
const FLAG_UNICODE_RANGE = 'U+1F1E6-1F1FF, U+1F3F4, U+E0062-E007F';
const FLAG_PATTERN = /[\u{1F1E6}-\u{1F1FF}\u{1F3F4}]/u;
// On Windows, use the flags-only font and Segoe UI Emoji. On other systems, skip the custom flags font.
const isWindows = /win32|windows/i.test(navigator.platform || (navigator as any).userAgentData?.platform || '');
const EMOJI_FAMILIES = isWindows
   ? `'${FLAG_FONT_FAMILY}', 'Segoe UI Emoji', 'Apple Color Emoji', 'Noto Color Emoji'`
   : `'Apple Color Emoji', 'Noto Color Emoji', 'Segoe UI Emoji'`;
const FONT_FAMILY = `manrope, ${EMOJI_FAMILIES}, sans-serif`;
const BACKGROUND = '#090b0f';
const EMPTY_CELL = 'rgba(255, 255, 255, 0.05)';
const DAY_MS = 86_400_000;

const AVATAR_SIZE = 84;
const AVATAR_RING_GAP = 5;

const HEATMAP_HOURS = 24;
const HEATMAP_MAX_COLUMNS = 60;
const HEATMAP_ROW_STEP = 11.5;
const HEATMAP_CELL_GAP = 2;
const HEATMAP_MAX_COUNT = 100;
const HEATMAP_MIN_ALPHA = 0.2;
const HEATMAP_LABEL_WIDTH = 30;

export const POSTER_IMAGE_COUNT = 8;
const IMAGE_COLUMNS = 4;
const IMAGE_GAP = 8;

const CLOUD_MAX_WORDS = 80;
const CLOUD_FONT_WEIGHT = 600;
const MEASURE_FONT_SIZE = 100;
const CLOUD_BOX_WIDTH = CONTENT_WIDTH - CARD_PAD * 2;
const CLOUD_BOX_HEIGHT = CLOUD_CARD_HEIGHT - TITLE_HEIGHT - CARD_PAD * 2;

const LOGO_WIDTH = 150;
const LOGO_VIEW_WIDTH = 675;
const LOGO_VIEW_HEIGHT = 206.92;
const LOGO_HEIGHT = (LOGO_WIDTH * LOGO_VIEW_HEIGHT) / LOGO_VIEW_WIDTH;

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/** Translucent shade of a palette colour (hex or `rgb(r g b)`). */
function tint(color: string, alpha: number): string {
   const hex = color.match(/^#([0-9a-f]{6})$/i)?.[1];
   const channels = hex
      ? [0, 2, 4].map((index) => parseInt(hex.slice(index, index + 2), 16))
      : (color.match(/\d+/g) ?? []).slice(0, 3).map(Number);
   return `rgba(${channels.join(', ')}, ${alpha})`;
}

export function loadImage(src: string): Promise<HTMLImageElement | null> {
   return new Promise((resolve) => {
      const image = new Image();
      image.crossOrigin = 'anonymous';
      image.onload = () => resolve(image);
      image.onerror = () => resolve(null);
      image.src = src;
   });
}

/** Copies the logo markup with its paths filled in the given colour; `st1` paths stay unfilled as the component styles do, since those styles do not reach a standalone image. */
export function serializeLogo(svg: SVGSVGElement, color: string): string {
   const clone = svg.cloneNode(true) as SVGSVGElement;
   clone.setAttribute('xmlns', SVG_NAMESPACE);
   clone.setAttribute('width', String(LOGO_WIDTH * MAX_RENDER_SCALE));
   clone.setAttribute('height', String(LOGO_HEIGHT * MAX_RENDER_SCALE));
   clone.querySelectorAll('path').forEach((path) => {
      path.setAttribute('fill', path.classList.contains('st1') ? 'none' : color);
   });
   return new XMLSerializer().serializeToString(clone);
}

export function loadSvgImage(markup: string): Promise<HTMLImageElement | null> {
   const url = URL.createObjectURL(new Blob([markup], { type: 'image/svg+xml' }));
   return loadImage(url).then((image) => {
      URL.revokeObjectURL(url);
      return image;
   });
}

/**
 * The flags font is only needed here, so it is registered on demand (and only when some text contains a flag)
 * instead of being part of the global styles. The file is copied to /fonts by the angular.json assets.
 */
let flagFontPromise: Promise<unknown> | null = null;
function loadFlagFont(text: string): Promise<unknown> {
   if (!FLAG_PATTERN.test(text)) {
      return Promise.resolve();
   }
   flagFontPromise ??= new FontFace(FLAG_FONT_FAMILY, `url(${FLAG_FONT_URL})`, {
      unicodeRange: FLAG_UNICODE_RANGE,
   })
      .load()
      .then((face) => document.fonts.add(face))
      .catch(() => {
         flagFontPromise = null;
      });
   return flagFontPromise;
}

export function loadPosterFonts(text = ''): Promise<unknown> {
   return Promise.all([
      ...['500', '600', '700'].map((weight) =>
         document.fonts?.load(`${weight} 40px ${FONT_FAMILY}`).catch(() => undefined),
      ),
      loadFlagFont(text),
   ]);
}

/** Words are measured with the same font as the rendered poster, so the cloud is packed against real widths. */
export async function buildPosterWordCloud(counts: Record<string, number>): Promise<WordCloudLayout | null> {
   await loadPosterFonts(Object.keys(counts).join(''));
   const context = document.createElement('canvas').getContext('2d');
   if (context) {
      context.font = `${CLOUD_FONT_WEIGHT} ${MEASURE_FONT_SIZE}px ${FONT_FAMILY}`;
   }
   return layoutWordCloud(topWordCounts(counts, CLOUD_MAX_WORDS), {
      measure: (text) =>
         (context?.measureText(text).width ?? text.length * MEASURE_FONT_SIZE * 0.5) / MEASURE_FONT_SIZE,
      maxWidth: CLOUD_BOX_WIDTH,
      maxHeight: CLOUD_BOX_HEIGHT,
      spiralAspect: 3.4,
      minFontSize: 12,
      maxFontSize: 76,
   });
}

/**
 * Renders the poster as a PNG of at most MAX_PNG_HEIGHT px height and MAX_PNG_BYTES size. The size limit is met by
 * drawing again at a smaller scale, which only happens for unusually detailed images.
 */
export async function renderCadrePosterPng(
   input: CadrePosterInput,
   onShrink?: (scale: number) => void,
): Promise<Blob> {
   await loadPosterFonts(input.title + (input.wordCloud?.words.map((word) => word.word).join('') ?? ''));
   let scale = MAX_RENDER_SCALE;
   for (;;) {
      const blob = await canvasToPng(drawPoster(input, scale));
      if (blob.size <= MAX_PNG_BYTES || scale <= MIN_RENDER_SCALE) {
         return blob;
      }
      scale = Math.max(MIN_RENDER_SCALE, scale * SCALE_STEP);
      onShrink?.(scale);
   }
}

function drawPoster(input: CadrePosterInput, scale: number): HTMLCanvasElement {
   const canvas = document.createElement('canvas');
   canvas.width = Math.floor(LOGICAL_WIDTH * scale);
   canvas.height = Math.floor(LOGICAL_HEIGHT * scale);
   const ctx = canvas.getContext('2d');
   if (!ctx) {
      throw new Error('A rajzoló felület nem érhető el.');
   }
   ctx.setTransform(scale, 0, 0, scale, 0, 0);

   const heatmap = buildHeatmap(input.activity, input.days);
   const header = rect(MARGIN, MARGIN, CONTENT_WIDTH, HEADER_HEIGHT);
   const heatmapArea = rect(MARGIN, bottomOf(header) + GAP, CONTENT_WIDTH, HEATMAP_CARD_HEIGHT);
   const benchmark = rect(MARGIN, bottomOf(heatmapArea) + GAP, BENCHMARK_WIDTH, MIDDLE_HEIGHT);
   const images = rect(MARGIN + BENCHMARK_WIDTH + GAP, benchmark.y, IMAGES_WIDTH, MIDDLE_HEIGHT);
   const cloud = rect(MARGIN, bottomOf(benchmark) + GAP, CONTENT_WIDTH, CLOUD_CARD_HEIGHT);

   drawBackground(ctx, input.palette);
   drawHeader(ctx, input, heatmap, header);
   drawHeatmap(ctx, input, heatmap, heatmapArea);
   drawBenchmark(ctx, input, benchmark);
   drawImages(ctx, input, images);
   drawWordCloud(ctx, input, cloud);
   return canvas;
}

function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
   return new Promise((resolve, reject) =>
      canvas.toBlob(
         (blob) => (blob ? resolve(blob) : reject(new Error('A kép exportálása sikertelen.'))),
         'image/png',
      ),
   );
}

function rect(x: number, y: number, width: number, height: number): Rect {
   return { x, y, width, height };
}

function bottomOf(area: Rect): number {
   return area.y + area.height;
}

function drawBackground(ctx: CanvasRenderingContext2D, palette: CadrePosterPalette) {
   ctx.fillStyle = BACKGROUND;
   ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);

   const glow = (x: number, y: number, radius: number, color: string, fade: string) => {
      const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
      gradient.addColorStop(0, color);
      gradient.addColorStop(1, fade);
      ctx.fillStyle = gradient;
      ctx.fillRect(0, 0, LOGICAL_WIDTH, LOGICAL_HEIGHT);
   };
   glow(120, -40, 720, tint(palette.light, 0.3), tint(palette.light, 0));
   glow(LOGICAL_WIDTH + 60, LOGICAL_HEIGHT + 40, 700, tint(palette.light, 0.18), tint(palette.light, 0));
   glow(LOGICAL_WIDTH, 360, 420, tint(palette.dark, 0.35), tint(palette.dark, 0));
}

function drawCard(ctx: CanvasRenderingContext2D, area: Rect) {
   ctx.save();
   ctx.beginPath();
   ctx.roundRect(area.x, area.y, area.width, area.height, CARD_RADIUS);
   const fill = ctx.createLinearGradient(0, area.y, 0, bottomOf(area));
   fill.addColorStop(0, 'rgba(255, 255, 255, 0.085)');
   fill.addColorStop(1, 'rgba(255, 255, 255, 0.03)');
   ctx.fillStyle = fill;
   ctx.fill();
   ctx.lineWidth = 0.75;
   ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
   ctx.stroke();
   ctx.restore();
}

function drawCardTitle(
   ctx: CanvasRenderingContext2D,
   palette: CadrePosterPalette,
   area: Rect,
   label: string,
   meta?: string,
) {
   const left = area.x + CARD_PAD;
   const baseline = area.y + CARD_PAD + 11;
   ctx.save();
   ctx.fillStyle = palette.light;
   ctx.shadowColor = tint(palette.light, 0.9);
   ctx.shadowBlur = 8;
   ctx.beginPath();
   ctx.arc(left + 3.5, baseline - 4.5, 3.5, 0, Math.PI * 2);
   ctx.fill();
   ctx.restore();

   ctx.textBaseline = 'alphabetic';
   ctx.textAlign = 'left';
   ctx.letterSpacing = '1.6px';
   ctx.fillStyle = palette.light;
   ctx.font = `700 12px ${FONT_FAMILY}`;
   ctx.fillText(label.toLocaleUpperCase('hu-HU'), left + 16, baseline);
   ctx.letterSpacing = '0px';

   if (meta) {
      ctx.textAlign = 'right';
      ctx.fillStyle = palette.light;
      ctx.font = `500 12px ${FONT_FAMILY}`;
      ctx.fillText(meta, area.x + area.width - CARD_PAD, baseline);
      ctx.textAlign = 'left';
   }
}

function drawHeader(
   ctx: CanvasRenderingContext2D,
   input: CadrePosterInput,
   heatmap: HeatmapData,
   area: Rect,
) {
   const { palette } = input;
   drawCard(ctx, area);

   const radius = AVATAR_SIZE / 2;
   const centerX = area.x + CARD_PAD + AVATAR_RING_GAP + radius + 2;
   const centerY = area.y + area.height / 2;

   ctx.save();
   ctx.beginPath();
   ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
   ctx.clip();
   if (input.avatar) {
      drawCover(ctx, input.avatar, centerX - radius, centerY - radius, AVATAR_SIZE, AVATAR_SIZE);
   } else {
      const fill = ctx.createLinearGradient(
         centerX - radius,
         centerY - radius,
         centerX + radius,
         centerY + radius,
      );
      fill.addColorStop(0, tint(palette.light, 0.3));
      fill.addColorStop(1, tint(palette.light, 0.08));
      ctx.fillStyle = fill;
      ctx.fillRect(centerX - radius, centerY - radius, AVATAR_SIZE, AVATAR_SIZE);
      ctx.fillStyle = palette.light;
      ctx.font = `700 40px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(input.title.charAt(0).toLocaleUpperCase('hu-HU'), centerX, centerY + 1);
   }
   ctx.restore();

   ctx.save();
   ctx.beginPath();
   ctx.arc(centerX, centerY, radius + AVATAR_RING_GAP, 0, Math.PI * 2);
   ctx.lineWidth = 2.5;
   ctx.strokeStyle = palette.light;
   ctx.shadowColor = tint(palette.light, 0.7);
   ctx.shadowBlur = 14;
   ctx.stroke();
   ctx.restore();

   const textX = centerX + radius + AVATAR_RING_GAP + 26;
   const logoX = area.x + area.width - CARD_PAD - LOGO_WIDTH;
   ctx.textAlign = 'left';
   ctx.textBaseline = 'alphabetic';
   ctx.fillStyle = palette.light;
   ctx.font = `700 36px ${FONT_FAMILY}`;
   ctx.fillText(input.title, textX, area.y + 56, logoX - textX - 24);

   const pills = [
      { text: `Káderlap · elmúlt ${input.days} nap`, filled: true },
      { text: `${heatmap.comments.toLocaleString('hu-HU')} komment`, filled: false },
      { text: `${heatmap.activeDays} aktív nap`, filled: false },
   ];
   if (input.reputation != null) {
      const reputation = input.reputation.toLocaleString('hu-HU', { maximumFractionDigits: 2 });
      pills.push({ text: `Elfogadottság ${reputation}`, filled: false });
   }
   let pillX = textX;
   for (const pill of pills) {
      pillX += drawPill(ctx, palette, pill.text, pillX, area.y + 76, pill.filled) + 8;
   }

   if (input.logo) {
      ctx.drawImage(input.logo, logoX, area.y + 32, LOGO_WIDTH, LOGO_HEIGHT);
   }
   ctx.textAlign = 'right';
   ctx.fillStyle = palette.light;
   ctx.font = `500 12px ${FONT_FAMILY}`;
   ctx.fillText(
      input.generatedAt.toLocaleDateString('hu-HU', { year: 'numeric', month: 'long', day: 'numeric' }),
      area.x + area.width - CARD_PAD,
      area.y + 104,
   );
   ctx.textAlign = 'left';
}

/** Draws a rounded label and returns its width. */
function drawPill(
   ctx: CanvasRenderingContext2D,
   palette: CadrePosterPalette,
   text: string,
   x: number,
   y: number,
   filled: boolean,
): number {
   const height = 26;
   ctx.font = `600 12px ${FONT_FAMILY}`;
   const width = ctx.measureText(text).width + 22;
   ctx.beginPath();
   ctx.roundRect(x, y, width, height, height / 2);
   ctx.fillStyle = filled ? tint(palette.light, 0.3) : 'rgba(255, 255, 255, 0.07)';
   ctx.fill();
   ctx.lineWidth = 0.75;
   ctx.strokeStyle = filled ? tint(palette.light, 0.7) : 'rgba(255, 255, 255, 0.14)';
   ctx.stroke();
   ctx.fillStyle = palette.light;
   ctx.textAlign = 'left';
   ctx.textBaseline = 'middle';
   ctx.fillText(text, x + 11, y + height / 2 + 0.5);
   ctx.textBaseline = 'alphabetic';
   return width;
}

function drawHeatmap(
   ctx: CanvasRenderingContext2D,
   input: CadrePosterInput,
   heatmap: HeatmapData,
   area: Rect,
) {
   const { palette } = input;
   const { columns, bucket } = heatmap;
   drawCard(ctx, area);
   drawCardTitle(
      ctx,
      palette,
      area,
      'Hőtérkép',
      bucket > 1 ? `${bucket} napos csoportok, órák szerint` : 'napok és órák szerint',
   );

   const gridLeft = area.x + CARD_PAD + HEATMAP_LABEL_WIDTH;
   const gridRight = area.x + area.width - CARD_PAD;
   const gridTop = area.y + CARD_PAD + TITLE_HEIGHT;
   const columnGap = columns.length > 45 ? 1.5 : HEATMAP_CELL_GAP;
   const cellWidth = (gridRight - gridLeft - (columns.length - 1) * columnGap) / columns.length;
   const cellHeight = HEATMAP_ROW_STEP - HEATMAP_CELL_GAP;
   const maxCount = HEATMAP_MAX_COUNT * bucket;
   const radius = Math.min(2.5, cellWidth / 2, cellHeight / 2);

   ctx.font = `500 9px ${FONT_FAMILY}`;
   ctx.textAlign = 'right';
   ctx.textBaseline = 'middle';
   ctx.fillStyle = palette.light;
   for (let hour = 0; hour < HEATMAP_HOURS; hour += 3) {
      ctx.fillText(
         String(hour).padStart(2, '0'),
         gridLeft - 8,
         gridTop + hour * HEATMAP_ROW_STEP + cellHeight / 2,
      );
   }

   columns.forEach((column, index) => {
      const cellX = gridLeft + index * (cellWidth + columnGap);
      column.hours.forEach((count, hour) => {
         ctx.beginPath();
         ctx.roundRect(cellX, gridTop + hour * HEATMAP_ROW_STEP, cellWidth, cellHeight, radius);
         ctx.fillStyle =
            count > 0
               ? tint(
                    palette.light,
                    HEATMAP_MIN_ALPHA + heatmapIntensity(count, 1, maxCount) * (1 - HEATMAP_MIN_ALPHA),
                 )
               : EMPTY_CELL;
         ctx.fill();
      });
   });

   const axisY = gridTop + HEATMAP_HOURS * HEATMAP_ROW_STEP + 12;
   ctx.textBaseline = 'alphabetic';
   ctx.fillStyle = palette.light;
   ctx.font = `500 11px ${FONT_FAMILY}`;
   const dates = columns.flatMap((column) => (column.date ? [column.date] : []));
   if (dates.length > 0) {
      ctx.textAlign = 'left';
      ctx.fillText(formatDate(dates[0].getTime()), gridLeft, axisY);
   }
   if (dates.length > 1) {
      ctx.textAlign = 'right';
      ctx.fillText(formatDate(dates[dates.length - 1].getTime()), gridRight, axisY);
   }

   const legend = [0.08, 0.3, 0.55, 0.8, 1];
   const swatch = 12;
   const swatchStep = swatch + 3;
   const legendWidth = 44 + 8 + legend.length * swatchStep + 4 + 28;
   const legendX = gridLeft + (gridRight - gridLeft - legendWidth) / 2;
   ctx.textAlign = 'right';
   ctx.fillText('kevesebb', legendX + 44, axisY);
   legend.forEach((intensity, index) => {
      ctx.beginPath();
      ctx.roundRect(legendX + 52 + index * swatchStep, axisY - 9, swatch, swatch, 3);
      ctx.fillStyle = tint(palette.light, HEATMAP_MIN_ALPHA + intensity * (1 - HEATMAP_MIN_ALPHA));
      ctx.fill();
   });
   ctx.textAlign = 'left';
   ctx.fillText('több', legendX + 56 + legend.length * swatchStep, axisY);
}

function drawBenchmark(ctx: CanvasRenderingContext2D, input: CadrePosterInput, area: Rect) {
   const { palette } = input;
   drawCard(ctx, area);
   drawCardTitle(ctx, palette, area, 'Elfogadottság', `elmúlt ${input.days} nap`);

   const cutoff = input.generatedAt.getTime() - input.days * DAY_MS;
   const points = input.benchmarkHistory
      .flatMap((benchmark) =>
         benchmark.reputation == null
            ? []
            : [{ time: new Date(benchmark.at).getTime(), value: benchmark.reputation }],
      )
      .filter((point) => point.time >= cutoff)
      .sort((a, b) => a.time - b.time);

   const left = area.x + CARD_PAD + 34;
   const right = area.x + area.width - CARD_PAD - 8;
   const top = area.y + CARD_PAD + TITLE_HEIGHT + 4;
   const bottom = bottomOf(area) - CARD_PAD - 18;

   if (points.length < 2) {
      drawCenteredNote(
         ctx,
         palette.light,
         'Nincs elég adat az időszakból az elfogadottság megjelenítéséhez.',
         area.x + area.width / 2,
         (top + bottom) / 2,
      );
      return;
   }

   const rawMin = Math.min(...points.map((point) => point.value));
   const rawMax = Math.max(...points.map((point) => point.value));
   const midpoint = (rawMin + rawMax) / 2;
   const spread = Math.max(rawMax - rawMin, 0.5);
   const low = midpoint - spread * 0.6;
   const high = midpoint + spread * 0.6;
   const firstTime = points[0].time;
   const lastTime = points[points.length - 1].time;
   const timeSpan = Math.max(lastTime - firstTime, 1);

   const xOf = (time: number) => left + ((time - firstTime) / timeSpan) * (right - left);
   const yOf = (value: number) => bottom - ((value - low) / (high - low)) * (bottom - top);

   ctx.font = `500 10px ${FONT_FAMILY}`;
   ctx.textAlign = 'right';
   ctx.textBaseline = 'middle';
   for (let step = 0; step <= 2; step++) {
      const value = low + ((high - low) * step) / 2;
      const lineY = yOf(value);
      ctx.beginPath();
      ctx.setLineDash([2, 4]);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
      ctx.lineWidth = 0.75;
      ctx.moveTo(left, lineY);
      ctx.lineTo(right, lineY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = palette.light;
      ctx.fillText(value.toLocaleString('hu-HU', { maximumFractionDigits: 1 }), left - 8, lineY);
   }

   const path = points.map((point) => ({ x: xOf(point.time), y: yOf(point.value) }));
   const end = path[path.length - 1];
   const fillPath = new Path2D();
   traceSmoothLine(fillPath, path);
   fillPath.lineTo(end.x, bottom);
   fillPath.lineTo(path[0].x, bottom);
   fillPath.closePath();
   const fill = ctx.createLinearGradient(0, top, 0, bottom);
   fill.addColorStop(0, tint(palette.light, 0.4));
   fill.addColorStop(1, tint(palette.light, 0));
   ctx.fillStyle = fill;
   ctx.fill(fillPath);

   const linePath = new Path2D();
   traceSmoothLine(linePath, path);
   ctx.save();
   ctx.strokeStyle = palette.light;
   ctx.lineWidth = 2.5;
   ctx.lineJoin = 'round';
   ctx.lineCap = 'round';
   ctx.shadowColor = tint(palette.light, 0.6);
   ctx.shadowBlur = 10;
   ctx.stroke(linePath);
   ctx.restore();

   ctx.beginPath();
   ctx.arc(end.x, end.y, 4.5, 0, Math.PI * 2);
   ctx.fillStyle = palette.light;
   ctx.fill();
   ctx.lineWidth = 2;
   ctx.strokeStyle = palette.light;
   ctx.stroke();

   ctx.textBaseline = 'alphabetic';
   ctx.fillStyle = palette.light;
   ctx.font = `500 11px ${FONT_FAMILY}`;
   ctx.textAlign = 'left';
   ctx.fillText(formatDate(firstTime), left, bottom + 16);
   ctx.textAlign = 'right';
   ctx.fillText(formatDate(lastTime), right, bottom + 16);
   ctx.textAlign = 'left';
}

/** Smooths the polyline by curving through the midpoints of its segments. */
function traceSmoothLine(path: Path2D, points: { x: number; y: number }[]) {
   path.moveTo(points[0].x, points[0].y);
   for (let index = 1; index < points.length - 1; index++) {
      const midX = (points[index].x + points[index + 1].x) / 2;
      const midY = (points[index].y + points[index + 1].y) / 2;
      path.quadraticCurveTo(points[index].x, points[index].y, midX, midY);
   }
   const last = points[points.length - 1];
   path.lineTo(last.x, last.y);
}

function drawImages(ctx: CanvasRenderingContext2D, input: CadrePosterInput, area: Rect) {
   drawCard(ctx, area);
   drawCardTitle(ctx, input.palette, area, 'Legutóbbi képek');

   const left = area.x + CARD_PAD;
   const top = area.y + CARD_PAD + TITLE_HEIGHT;
   const tile = (area.width - CARD_PAD * 2 - IMAGE_GAP * (IMAGE_COLUMNS - 1)) / IMAGE_COLUMNS;
   // Every tile is drawn, so a profile with fewer pictures still has the same layout.
   for (let index = 0; index < POSTER_IMAGE_COUNT; index++) {
      const x = left + (index % IMAGE_COLUMNS) * (tile + IMAGE_GAP);
      const y = top + Math.floor(index / IMAGE_COLUMNS) * (tile + IMAGE_GAP);
      ctx.save();
      ctx.beginPath();
      ctx.roundRect(x, y, tile, tile, 10);
      ctx.clip();
      ctx.fillStyle = EMPTY_CELL;
      ctx.fillRect(x, y, tile, tile);
      const image = input.images[index];
      if (image) {
         drawCover(ctx, image, x, y, tile, tile);
      }
      ctx.restore();
      ctx.beginPath();
      ctx.roundRect(x, y, tile, tile, 10);
      ctx.lineWidth = 0.75;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.stroke();
   }
   if (input.images.length === 0) {
      drawCenteredNote(
         ctx,
         input.palette.light,
         'Nincs kép az időszakban',
         area.x + area.width / 2,
         top + tile + IMAGE_GAP / 2,
      );
   }
}

function drawWordCloud(ctx: CanvasRenderingContext2D, input: CadrePosterInput, area: Rect) {
   const { palette, wordCloud: cloud } = input;
   drawCard(ctx, area);
   drawCardTitle(ctx, palette, area, 'Szófelhő', `elmúlt ${input.days} nap`);

   const boxX = area.x + CARD_PAD;
   const boxY = area.y + CARD_PAD + TITLE_HEIGHT;
   if (!cloud) {
      drawCenteredNote(
         ctx,
         palette.light,
         'Nincs elemezhető komment az időszakban.',
         boxX + CLOUD_BOX_WIDTH / 2,
         boxY + CLOUD_BOX_HEIGHT / 2,
      );
      return;
   }

   const [viewX, viewY, viewWidth, viewHeight] = parseViewBox(cloud.viewBox);
   const scale = Math.min(CLOUD_BOX_WIDTH / viewWidth, CLOUD_BOX_HEIGHT / viewHeight);
   const offsetX = boxX + (CLOUD_BOX_WIDTH - viewWidth * scale) / 2;
   const offsetY = boxY + (CLOUD_BOX_HEIGHT - viewHeight * scale) / 2;

   ctx.save();
   ctx.textAlign = 'center';
   ctx.textBaseline = 'middle';
   for (const word of cloud.words) {
      ctx.save();
      ctx.fillStyle = palette.light;
      ctx.translate(offsetX + (word.x - viewX) * scale, offsetY + (word.y - viewY) * scale);
      ctx.rotate((word.angle * Math.PI) / 180);
      ctx.font = `${CLOUD_FONT_WEIGHT} ${word.fontSize * scale}px ${FONT_FAMILY}`;
      ctx.fillText(word.word, 0, 0);
      ctx.restore();
   }
   ctx.restore();
}

function drawCenteredNote(ctx: CanvasRenderingContext2D, color: string, text: string, x: number, y: number) {
   ctx.textAlign = 'center';
   ctx.textBaseline = 'middle';
   ctx.fillStyle = color;
   ctx.font = `500 13px ${FONT_FAMILY}`;
   ctx.fillText(text, x, y);
   ctx.textAlign = 'left';
   ctx.textBaseline = 'alphabetic';
}

function drawCover(
   ctx: CanvasRenderingContext2D,
   image: HTMLImageElement,
   x: number,
   y: number,
   width: number,
   height: number,
) {
   const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
   const sourceWidth = width / scale;
   const sourceHeight = height / scale;
   ctx.drawImage(
      image,
      (image.naturalWidth - sourceWidth) / 2,
      (image.naturalHeight - sourceHeight) / 2,
      sourceWidth,
      sourceHeight,
      x,
      y,
      width,
      height,
   );
}

/**
 * The last `days` days as heatmap columns, oldest first. Days missing from the data stay empty, and windows longer
 * than the column cap are summed into equal groups of days anchored at the newest day.
 */
function buildHeatmap(activity: UserActivity | null, days: number): HeatmapData {
   const recent = [...(activity?.dailyActivity ?? [])]
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(-days);
   const window = [...Array<null>(days - recent.length).fill(null), ...recent];
   const bucket = Math.ceil(days / HEATMAP_MAX_COLUMNS);

   const columns: HeatmapColumn[] = [];
   for (let end = window.length; end > 0; end -= bucket) {
      const group = window.slice(Math.max(0, end - bucket), end);
      const hours = Array.from({ length: HEATMAP_HOURS }, (_, hour) =>
         group.reduce((sum, day) => sum + (day?.hourlyComments[hour] ?? 0), 0),
      );
      const firstDay = group.find((day) => day !== null);
      columns.unshift({ date: firstDay ? new Date(firstDay.date) : null, hours });
   }

   const totals = recent.map((day) => day.hourlyComments.reduce((sum, count) => sum + count, 0));
   return {
      columns,
      bucket,
      comments: totals.reduce((sum, count) => sum + count, 0),
      activeDays: totals.filter((count) => count > 0).length,
   };
}

function parseViewBox(viewBox: string): [number, number, number, number] {
   const [minX = 0, minY = 0, width = 1, height = 1] = viewBox.split(/\s+/).map(Number);
   return [minX, minY, width, height];
}

function formatDate(time: number): string {
   return new Date(time).toLocaleDateString('hu-HU', { year: 'numeric', month: '2-digit', day: '2-digit' });
}
