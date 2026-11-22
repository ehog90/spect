import { UserActivity, UserBenchmark } from '@app/types/user.type';
import { WordCloudLayout } from '@app/types/word-cloud.type';
import { heatmapIntensity } from '@components/heatmap/heatmap-color';
import { layoutWordCloud } from '@helpers/word-cloud-layout.helper';
import { topWordCounts } from '@helpers/word-cloud.helper';

export type CadrePosterPalette = { dark: string; light: string };

export type CadrePosterInput = {
   title: string;
   palette: CadrePosterPalette;
   avatar: HTMLImageElement | null;
   activity: UserActivity | null;
   benchmarkHistory: UserBenchmark[];
   images: HTMLImageElement[];
   wordCloud: WordCloudLayout | null;
   logo: HTMLImageElement | null;
   date: string;
};

type PosterSection = { height: number; draw: (ctx: CanvasRenderingContext2D, y: number) => void };

// The layout is designed in logical units and drawn at RENDER_SCALE; a taller poster is scaled down to MAX_PNG_HEIGHT.
const LOGICAL_WIDTH = 1000;
const RENDER_SCALE = 3;
const MAX_PNG_HEIGHT = 2500;
const PAD = 48;
const CONTENT_WIDTH = LOGICAL_WIDTH - PAD * 2;
const SECTION_GAP = 56;
const TITLE_HEIGHT = 48;
const FONT_FAMILY = 'manrope, sans-serif';
const MUTED_ALPHA = 0.45;
const EMPTY_ALPHA = 0.04;
const GRID_ALPHA = 0.08;

const HEADER_HEIGHT = PAD + 120 + PAD;
const AVATAR_SIZE = 120;
const AVATAR_RING_WIDTH = 4;

const HEATMAP_DAYS = 30;
const HEATMAP_HOURS = 24;
const HEATMAP_GAP = 2;
const HEATMAP_CELL_HEIGHT = 18;
const HEATMAP_ROW_STEP = 20;
const HEATMAP_MAX_COUNT = 100;
const HEATMAP_MIN_ALPHA = 0.2;
const HEATMAP_GRID_HEIGHT = HEATMAP_HOURS * HEATMAP_ROW_STEP - (HEATMAP_ROW_STEP - HEATMAP_CELL_HEIGHT);
const HEATMAP_CAPTION_HEIGHT = 40;

const CHART_HEIGHT = 240;
const CHART_AXIS_HEIGHT = 40;
const CHART_LABEL_WIDTH = 80;

// One row, matching POSTER_IMAGE_COUNT in the cadre sheet component.
const IMAGE_COLUMNS = 8;
const IMAGE_GAP = 12;

const CLOUD_MAX_WORDS = 80;
const CLOUD_FONT_WEIGHT = 500;
const MEASURE_FONT_SIZE = 100;

const LOGO_WIDTH = 260;
const LOGO_VIEW_WIDTH = 675;
const LOGO_VIEW_HEIGHT = 206.92;
const LOGO_HEIGHT = (LOGO_WIDTH * LOGO_VIEW_HEIGHT) / LOGO_VIEW_WIDTH;
const FOOTER_HEIGHT = 40 + LOGO_HEIGHT + 44 + PAD;

const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

/** Translucent shade of a palette colour (hex or `rgb(r g b)`), so the greys follow the poster's text colour. */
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
   clone.setAttribute('width', String(LOGO_WIDTH * RENDER_SCALE));
   clone.setAttribute('height', String(LOGO_HEIGHT * RENDER_SCALE));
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

export function loadPosterFonts(): Promise<unknown> {
   return Promise.all(
      ['500', '600', '700'].map((weight) =>
         document.fonts?.load(`${weight} 40px ${FONT_FAMILY}`).catch(() => undefined),
      ),
   );
}

/** Words are measured with the same font as the rendered poster, so the cloud is packed against real widths. */
export async function buildPosterWordCloud(counts: Record<string, number>): Promise<WordCloudLayout | null> {
   await loadPosterFonts();
   const context = document.createElement('canvas').getContext('2d');
   if (context) {
      context.font = `${CLOUD_FONT_WEIGHT} ${MEASURE_FONT_SIZE}px ${FONT_FAMILY}`;
   }
   return layoutWordCloud(topWordCounts(counts, CLOUD_MAX_WORDS), {
      measure: (text) =>
         (context?.measureText(text).width ?? text.length * MEASURE_FONT_SIZE * 0.5) / MEASURE_FONT_SIZE,
      maxWidth: CONTENT_WIDTH,
      minFontSize: 14,
      maxFontSize: 120,
   });
}

export async function renderCadrePoster(input: CadrePosterInput): Promise<HTMLCanvasElement> {
   await loadPosterFonts();
   const sections = buildSections(input);
   const height =
      sections.reduce((sum, section) => sum + section.height, 0) + SECTION_GAP * (sections.length - 1);

   const scale = Math.min(RENDER_SCALE, MAX_PNG_HEIGHT / height);
   const canvas = document.createElement('canvas');
   canvas.width = Math.floor(LOGICAL_WIDTH * scale);
   canvas.height = Math.min(MAX_PNG_HEIGHT, Math.ceil(height * scale));
   const ctx = canvas.getContext('2d');
   if (!ctx) {
      throw new Error('A rajzoló felület nem érhető el.');
   }
   ctx.setTransform(scale, 0, 0, scale, 0, 0);
   ctx.fillStyle = input.palette.light;
   ctx.fillRect(0, 0, LOGICAL_WIDTH, height);

   let y = 0;
   for (const section of sections) {
      section.draw(ctx, y);
      y += section.height + SECTION_GAP;
   }
   return canvas;
}

export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
   return new Promise((resolve, reject) =>
      canvas.toBlob(
         (blob) => (blob ? resolve(blob) : reject(new Error('A kép exportálása sikertelen.'))),
         'image/png',
      ),
   );
}

function buildSections(input: CadrePosterInput): PosterSection[] {
   const sections: PosterSection[] = [
      { height: HEADER_HEIGHT, draw: (ctx, y) => drawHeader(ctx, input, y) },
      {
         height: TITLE_HEIGHT + HEATMAP_GRID_HEIGHT + HEATMAP_CAPTION_HEIGHT,
         draw: (ctx, y) => drawHeatmap(ctx, input.palette, input.activity, y),
      },
      {
         height: TITLE_HEIGHT + CHART_HEIGHT + CHART_AXIS_HEIGHT,
         draw: (ctx, y) => drawBenchmark(ctx, input.palette, input.benchmarkHistory, y),
      },
   ];

   if (input.images.length > 0) {
      const rows = Math.ceil(input.images.length / IMAGE_COLUMNS);
      const tile = imageTileSize();
      sections.push({
         height: TITLE_HEIGHT + rows * tile + (rows - 1) * IMAGE_GAP,
         draw: (ctx, y) => drawImages(ctx, input, y),
      });
   }

   if (input.wordCloud) {
      const cloud = input.wordCloud;
      const [, , viewWidth, viewHeight] = parseViewBox(cloud.viewBox);
      sections.push({
         height: TITLE_HEIGHT + viewHeight * (CONTENT_WIDTH / viewWidth),
         draw: (ctx, y) => drawWordCloud(ctx, input.palette, cloud, y),
      });
   }

   sections.push({ height: FOOTER_HEIGHT, draw: (ctx, y) => drawFooter(ctx, input, y) });
   return sections;
}

function drawHeader(ctx: CanvasRenderingContext2D, input: CadrePosterInput, y: number) {
   const radius = AVATAR_SIZE / 2;
   const centerX = PAD + radius;
   const centerY = y + PAD + radius;

   ctx.save();
   ctx.beginPath();
   ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
   ctx.clip();
   if (input.avatar) {
      drawCover(ctx, input.avatar, PAD, y + PAD, AVATAR_SIZE, AVATAR_SIZE);
   } else {
      ctx.fillStyle = input.palette.dark;
      ctx.fillRect(PAD, y + PAD, AVATAR_SIZE, AVATAR_SIZE);
      ctx.fillStyle = input.palette.light;
      ctx.font = `600 56px ${FONT_FAMILY}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(input.title.charAt(0).toLocaleUpperCase('hu-HU'), centerX, centerY);
   }
   ctx.restore();

   ctx.beginPath();
   ctx.arc(centerX, centerY, radius - AVATAR_RING_WIDTH / 2, 0, Math.PI * 2);
   ctx.lineWidth = AVATAR_RING_WIDTH;
   ctx.strokeStyle = input.palette.dark;
   ctx.stroke();

   const textX = PAD + AVATAR_SIZE + 36;
   ctx.textAlign = 'left';
   ctx.textBaseline = 'alphabetic';
   ctx.fillStyle = input.palette.dark;
   ctx.font = `700 52px ${FONT_FAMILY}`;
   ctx.fillText(input.title, textX, y + PAD + 60, LOGICAL_WIDTH - PAD - textX);
   ctx.fillStyle = tint(input.palette.dark, MUTED_ALPHA);
   ctx.font = `500 26px ${FONT_FAMILY}`;
   ctx.fillText('Káderlap · utolsó 30 nap', textX, y + PAD + 104);
}

function drawHeatmap(
   ctx: CanvasRenderingContext2D,
   palette: CadrePosterPalette,
   activity: UserActivity | null,
   y: number,
) {
   drawTitle(ctx, palette, 'Hőtérkép · utolsó 30 nap', y);
   const days = [...(activity?.dailyActivity ?? [])]
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(-HEATMAP_DAYS);
   const gridTop = y + TITLE_HEIGHT;
   const cellWidth = (CONTENT_WIDTH - (HEATMAP_DAYS - 1) * HEATMAP_GAP) / HEATMAP_DAYS;

   ctx.font = `600 11px ${FONT_FAMILY}`;
   ctx.textAlign = 'center';
   ctx.textBaseline = 'middle';

   for (let column = 0; column < HEATMAP_DAYS; column++) {
      for (let hour = 0; hour < HEATMAP_HOURS; hour++) {
         const count = days[column]?.hourlyComments[hour] ?? 0;
         const alpha =
            count > 0
               ? HEATMAP_MIN_ALPHA + heatmapIntensity(count, 1, HEATMAP_MAX_COUNT) * (1 - HEATMAP_MIN_ALPHA)
               : EMPTY_ALPHA;
         const cellX = PAD + column * (cellWidth + HEATMAP_GAP);
         const cellY = gridTop + hour * HEATMAP_ROW_STEP;
         ctx.fillStyle = tint(palette.dark, alpha);
         ctx.fillRect(cellX, cellY, cellWidth, HEATMAP_CELL_HEIGHT);

         if (count > 0) {
            ctx.fillStyle = alpha >= 0.55 ? palette.light : palette.dark;
            ctx.fillText(
               String(count),
               cellX + cellWidth / 2,
               cellY + HEATMAP_CELL_HEIGHT / 2,
               cellWidth - 4,
            );
         }
      }
   }

   ctx.textAlign = 'left';
   ctx.textBaseline = 'alphabetic';
   ctx.fillStyle = tint(palette.dark, MUTED_ALPHA);
   ctx.font = `400 20px ${FONT_FAMILY}`;
   ctx.fillText(
      'Sorok: órák (0–23), oszlopok: napok, a régebbiektől az újabbak felé',
      PAD,
      gridTop + HEATMAP_GRID_HEIGHT + 30,
   );
}

function drawBenchmark(
   ctx: CanvasRenderingContext2D,
   palette: CadrePosterPalette,
   history: UserBenchmark[],
   y: number,
) {
   drawTitle(ctx, palette, 'Elfogadottság', y);
   const gridTop = y + TITLE_HEIGHT;
   const points = history
      .flatMap((benchmark) =>
         benchmark.reputation == null
            ? []
            : [{ time: new Date(benchmark.at).getTime(), value: benchmark.reputation }],
      )
      .sort((a, b) => a.time - b.time);

   if (points.length < 2) {
      ctx.fillStyle = tint(palette.dark, MUTED_ALPHA);
      ctx.font = `500 26px ${FONT_FAMILY}`;
      ctx.fillText('Még nincs elég adat az elfogadottság alakulásának megjelenítéséhez.', PAD, gridTop + 40);
      return;
   }

   const left = PAD + CHART_LABEL_WIDTH;
   const right = LOGICAL_WIDTH - PAD;
   const top = gridTop + 8;
   const bottom = gridTop + CHART_HEIGHT - 8;

   const rawMin = Math.min(...points.map((p) => p.value));
   const rawMax = Math.max(...points.map((p) => p.value));
   const midpoint = (rawMin + rawMax) / 2;
   const spread = Math.max(rawMax - rawMin, 0.5);
   const low = midpoint - spread * 0.55;
   const high = midpoint + spread * 0.55;
   const firstTime = Math.min(...points.map((p) => p.time));
   const lastTime = Math.max(...points.map((p) => p.time));
   const timeSpan = Math.max(lastTime - firstTime, 1);

   const xOf = (time: number) => left + ((time - firstTime) / timeSpan) * (right - left);
   const yOf = (value: number) => bottom - ((value - low) / (high - low)) * (bottom - top);

   ctx.font = `400 20px ${FONT_FAMILY}`;
   ctx.textAlign = 'right';
   ctx.textBaseline = 'middle';
   for (let step = 0; step <= 4; step++) {
      const value = low + ((high - low) * step) / 4;
      const lineY = yOf(value);
      ctx.strokeStyle = tint(palette.dark, GRID_ALPHA);
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(left, lineY);
      ctx.lineTo(right, lineY);
      ctx.stroke();
      ctx.fillStyle = tint(palette.dark, MUTED_ALPHA);
      ctx.fillText(value.toLocaleString('hu-HU', { maximumFractionDigits: 2 }), left - 12, lineY);
   }

   ctx.beginPath();
   points.forEach((point, index) => {
      const pointX = xOf(point.time);
      const pointY = yOf(point.value);
      if (index === 0) {
         ctx.moveTo(pointX, pointY);
      } else {
         ctx.lineTo(pointX, pointY);
      }
   });
   ctx.lineTo(xOf(lastTime), bottom);
   ctx.lineTo(xOf(firstTime), bottom);
   ctx.closePath();
   ctx.globalAlpha = 0.2;
   ctx.fillStyle = palette.dark;
   ctx.fill();
   ctx.globalAlpha = 1;

   ctx.beginPath();
   points.forEach((point, index) => {
      const pointX = xOf(point.time);
      const pointY = yOf(point.value);
      if (index === 0) {
         ctx.moveTo(pointX, pointY);
      } else {
         ctx.lineTo(pointX, pointY);
      }
   });
   ctx.strokeStyle = palette.dark;
   ctx.lineWidth = 4;
   ctx.lineJoin = 'round';
   ctx.stroke();

   ctx.fillStyle = tint(palette.dark, MUTED_ALPHA);
   ctx.textBaseline = 'alphabetic';
   ctx.textAlign = 'left';
   ctx.fillText(formatDate(firstTime), left, bottom + 32);
   ctx.textAlign = 'right';
   ctx.fillText(formatDate(lastTime), right, bottom + 32);
   ctx.textAlign = 'left';
}

function drawImages(ctx: CanvasRenderingContext2D, input: CadrePosterInput, y: number) {
   drawTitle(ctx, input.palette, 'Legutóbbi képek', y);
   const gridTop = y + TITLE_HEIGHT;
   const tile = imageTileSize();
   input.images.forEach((image, index) => {
      const x = PAD + (index % IMAGE_COLUMNS) * (tile + IMAGE_GAP);
      const top = gridTop + Math.floor(index / IMAGE_COLUMNS) * (tile + IMAGE_GAP);
      ctx.fillStyle = tint(input.palette.dark, EMPTY_ALPHA);
      ctx.fillRect(x, top, tile, tile);
      drawCover(ctx, image, x, top, tile, tile);
   });
}

function drawWordCloud(
   ctx: CanvasRenderingContext2D,
   palette: CadrePosterPalette,
   cloud: WordCloudLayout,
   y: number,
) {
   drawTitle(ctx, palette, 'Szófelhő', y);
   const gridTop = y + TITLE_HEIGHT;
   const [viewX, viewY, viewWidth] = parseViewBox(cloud.viewBox);
   const scale = CONTENT_WIDTH / viewWidth;

   ctx.save();
   ctx.fillStyle = palette.dark;
   ctx.textAlign = 'center';
   ctx.textBaseline = 'middle';
   for (const word of cloud.words) {
      ctx.save();
      ctx.globalAlpha = word.opacity;
      ctx.translate(PAD + (word.x - viewX) * scale, gridTop + (word.y - viewY) * scale);
      ctx.rotate((word.angle * Math.PI) / 180);
      ctx.font = `${CLOUD_FONT_WEIGHT} ${word.fontSize * scale}px ${FONT_FAMILY}`;
      ctx.fillText(word.word, 0, 0);
      ctx.restore();
   }
   ctx.restore();
}

function drawFooter(ctx: CanvasRenderingContext2D, input: CadrePosterInput, y: number) {
   ctx.save();
   ctx.globalAlpha = 0.3;
   ctx.fillStyle = input.palette.dark;
   ctx.fillRect(PAD, y, CONTENT_WIDTH, 2);
   ctx.restore();

   const logoTop = y + 40;
   if (input.logo) {
      ctx.drawImage(input.logo, (LOGICAL_WIDTH - LOGO_WIDTH) / 2, logoTop, LOGO_WIDTH, LOGO_HEIGHT);
   }
   ctx.fillStyle = input.palette.dark;
   ctx.font = `500 26px ${FONT_FAMILY}`;
   ctx.textAlign = 'center';
   ctx.textBaseline = 'alphabetic';
   ctx.fillText(input.date, LOGICAL_WIDTH / 2, logoTop + LOGO_HEIGHT + 44);
   ctx.textAlign = 'left';
}

function drawTitle(ctx: CanvasRenderingContext2D, palette: CadrePosterPalette, text: string, y: number) {
   ctx.fillStyle = palette.dark;
   ctx.font = `600 28px ${FONT_FAMILY}`;
   ctx.textAlign = 'left';
   ctx.textBaseline = 'alphabetic';
   ctx.fillText(text, PAD, y + 30);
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

function imageTileSize(): number {
   return (CONTENT_WIDTH - IMAGE_GAP * (IMAGE_COLUMNS - 1)) / IMAGE_COLUMNS;
}

function parseViewBox(viewBox: string): [number, number, number, number] {
   const [minX = 0, minY = 0, width = 1, height = 0] = viewBox.split(/\s+/).map(Number);
   return [minX, minY, width, height];
}

function formatDate(time: number): string {
   return new Date(time).toLocaleDateString('hu-HU', { year: 'numeric', month: '2-digit', day: '2-digit' });
}
