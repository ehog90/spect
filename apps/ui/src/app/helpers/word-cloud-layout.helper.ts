import { PlacedWord, WordCloudLayout, WordCount } from '@app/types/word-cloud.type';

export type WordCloudLayoutOptions = {
   /** Width of the text in `em` units, i.e. at a font size of 1px. */
   measure: (text: string) => number;
   maxWidth: number;
   /** When set, the cloud is also shrunk until it fits this height. */
   maxHeight?: number;
   /** Horizontal stretch of the placement spiral; higher values give wider, flatter clouds. */
   spiralAspect?: number;
   minFontSize: number;
   maxFontSize: number;
   /**
    * Where the words were in the previous frame. A word is put back to its old spot when that is still free, so an
    * animated cloud moves only the words that have to move instead of reshuffling everything.
    */
   anchors?: ReadonlyMap<string, { x: number; y: number }>;
   /**
    * The scale to try first, typically the previous frame's. Saves the shrink-and-retry passes when the words still
    * need about the same room.
    */
   initialScale?: number;
};

type Circle = { x: number; y: number; r: number };
type Bounds = { minX: number; maxX: number; minY: number; maxY: number };
type Placement = { bounds: Bounds; circles: Circle[]; stamp: number };

// Mostly horizontal words, with some vertical and diagonal ones for the dense, hand-made look.
const ANGLES = [0, 0, 0, 0, -90, 90, -65, 65, -30, 30];
// Height of the glyph box relative to the font size. Lowercase text rarely uses the full em box.
const GLYPH_HEIGHT = 0.78;
const PADDING = 2;
const MARGIN = 10;
// The spiral is stretched horizontally, because the cloud is displayed in a wide container.
const SPIRAL_ASPECT = 1.5;
const SPIRAL_GROWTH = 1.2;
const SPIRAL_ARC_STEP = 7;
const MAX_SPIRAL_STEPS = 30000;
/**
 * The spiral is given up once its whole turn lies this far outside the box (in half diagonals): a word placed there
 * would only shrink the cloud, so it is dropped instead of being searched for until the step limit.
 */
const SPIRAL_REACH = 1.25;
const MIN_READABLE_FONT_SIZE = 10;
const MAX_FIT_ATTEMPTS = 3;
const GRID_CELL = 48;

/**
 * Packs the words into a tight cloud: the biggest words go to the center and the smaller ones are placed along an
 * outward spiral at the first free spot. Collisions are tested with chains of circles along each (rotated) word,
 * against only the words in the nearby cells of a grid.
 */
export function layoutWordCloud(words: WordCount[], options: WordCloudLayoutOptions): WordCloudLayout | null {
   if (words.length === 0) {
      return null;
   }
   let scale = Math.min(1, Math.max(options.initialScale ?? 1, 0.05));
   let layout = packWords(words, options, scale);
   for (let attempt = 1; attempt < MAX_FIT_ATTEMPTS && overflow(layout, options) > 1.03; attempt++) {
      scale *= (1 / overflow(layout, options)) * 0.98;
      layout = packWords(words, options, scale);
   }
   // The scale for the next frame: the same when the words filled the box, a bit bigger when they left room, so a
   // cloud that had to shrink grows back without a second packing pass on every frame.
   const fill = overflow(layout, options);
   const next = fill < 0.92 ? Math.min(1, scale * Math.min(1.08, 0.98 / Math.max(fill, 0.01))) : scale;
   return { ...layout, scale: next };
}

/** How many times the layout exceeds the allowed box; 1 or less means it fits. */
function overflow(layout: WordCloudLayout, options: WordCloudLayoutOptions): number {
   const horizontal = layout.width / options.maxWidth;
   const vertical = options.maxHeight ? layout.height / options.maxHeight : 0;
   return Math.max(horizontal, vertical);
}

function packWords(words: WordCount[], options: WordCloudLayoutOptions, scale: number): WordCloudLayout {
   const maxFontSize = Math.max(options.maxFontSize * scale, MIN_READABLE_FONT_SIZE);
   const minFontSize = Math.min(Math.max(options.minFontSize * scale, MIN_READABLE_FONT_SIZE), maxFontSize);
   const maxCount = words[0].count;
   const minCount = words[words.length - 1].count;
   const grid = new PlacementGrid();
   const placedWords: PlacedWord[] = [];
   const bounds: Bounds = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
   const spiralAspect = options.spiralAspect ?? SPIRAL_ASPECT;
   const reach = (Math.hypot(options.maxWidth, options.maxHeight ?? options.maxWidth) / 2) * SPIRAL_REACH;
   const maxRadius = reach / Math.min(spiralAspect, 1);

   words.forEach((entry, index) => {
      // Square root keeps the mid-frequency words readable instead of letting one word dominate.
      const ratio = maxCount === minCount ? 0.4 : Math.sqrt((entry.count - minCount) / (maxCount - minCount));
      const fontSize = minFontSize + ratio * (maxFontSize - minFontSize);
      const seed = hash(entry.word);
      const angle = index === 0 ? 0 : ANGLES[seed % ANGLES.length];
      const width = options.measure(entry.word) * fontSize;
      const height = fontSize * GLYPH_HEIGHT;
      const spot = findSpot(
         width,
         height,
         angle,
         seed,
         grid,
         spiralAspect,
         maxRadius,
         // The most frequent word always takes the center; the others keep their old spot when it is still free.
         index === 0 ? undefined : options.anchors?.get(entry.word),
      );
      if (!spot) {
         return;
      }
      grid.insert(spot.placement);
      const b = spot.placement.bounds;
      bounds.minX = Math.min(bounds.minX, b.minX);
      bounds.maxX = Math.max(bounds.maxX, b.maxX);
      bounds.minY = Math.min(bounds.minY, b.minY);
      bounds.maxY = Math.max(bounds.maxY, b.maxY);
      placedWords.push({
         ...entry,
         x: spot.x,
         y: spot.y,
         fontSize,
         angle,
         opacity: 0.55 + ratio * 0.45,
      });
   });

   const viewWidth = bounds.maxX - bounds.minX + MARGIN * 2;
   const viewHeight = bounds.maxY - bounds.minY + MARGIN * 2;
   return {
      words: placedWords,
      viewBox: `${bounds.minX - MARGIN} ${bounds.minY - MARGIN} ${viewWidth} ${viewHeight}`,
      width: viewWidth,
      height: viewHeight,
   };
}

function findSpot(
   width: number,
   height: number,
   angle: number,
   seed: number,
   grid: PlacementGrid,
   spiralAspect: number,
   maxRadius: number,
   anchor?: { x: number; y: number },
): { x: number; y: number; placement: Placement } | null {
   const radians = (angle * Math.PI) / 180;
   const cos = Math.cos(radians);
   const sin = Math.sin(radians);
   const halfWidth = Math.abs((width / 2) * cos) + Math.abs((height / 2) * sin) + PADDING;
   const halfHeight = Math.abs((width / 2) * sin) + Math.abs((height / 2) * cos) + PADDING;
   const phase = (seed % 628) / 100;
   const radiusOfCircle = height / 2 + PADDING;
   const offsets = circleOffsets(width, height, radiusOfCircle);
   const bounds: Bounds = { minX: 0, maxX: 0, minY: 0, maxY: 0 };
   const tryAt = (x: number, y: number) => {
      bounds.minX = x - halfWidth;
      bounds.maxX = x + halfWidth;
      bounds.minY = y - halfHeight;
      bounds.maxY = y + halfHeight;
      if (grid.collides(bounds, x, y, offsets, radiusOfCircle, cos, sin)) {
         return null;
      }
      const circles = offsets.map((offset) => ({
         x: x + offset * cos,
         y: y + offset * sin,
         r: radiusOfCircle,
      }));
      return { x, y, placement: { bounds: { ...bounds }, circles, stamp: 0 } };
   };

   const kept = anchor ? tryAt(anchor.x, anchor.y) : null;
   if (kept) {
      return kept;
   }
   let t = 0;
   for (let step = 0; step < MAX_SPIRAL_STEPS; step++) {
      const radius = SPIRAL_GROWTH * t;
      if (radius > maxRadius) {
         return null;
      }
      const spot = tryAt(radius * Math.cos(t + phase) * spiralAspect, radius * Math.sin(t + phase));
      if (spot) {
         return spot;
      }
      t += SPIRAL_ARC_STEP / Math.max(radius, SPIRAL_ARC_STEP);
   }
   return null;
}

// Circles are spaced along the text axis, so the chain follows the word whatever its rotation is.
function circleOffsets(width: number, height: number, r: number): number[] {
   const span = Math.max(width - height, 0);
   const count = Math.ceil(span / r) + 1;
   return Array.from({ length: count }, (_, i) => (count === 1 ? 0 : -span / 2 + (i * span) / (count - 1)));
}

/** The placed words, filed under every grid cell their bounds touch, so a test only looks at the near ones. */
class PlacementGrid {
   private readonly cells = new Map<number, Placement[]>();
   private stamp = 0;

   public insert(placement: Placement) {
      const { minX, maxX, minY, maxY } = this.cellRange(placement.bounds);
      for (let cx = minX; cx <= maxX; cx++) {
         for (let cy = minY; cy <= maxY; cy++) {
            const key = cellKey(cx, cy);
            const cell = this.cells.get(key);
            if (cell) {
               cell.push(placement);
            } else {
               this.cells.set(key, [placement]);
            }
         }
      }
   }

   public collides(
      bounds: Bounds,
      x: number,
      y: number,
      offsets: number[],
      r: number,
      cos: number,
      sin: number,
   ): boolean {
      // A word spanning several cells is met once per test.
      const stamp = ++this.stamp;
      const range = this.cellRange(bounds);
      for (let cx = range.minX; cx <= range.maxX; cx++) {
         for (let cy = range.minY; cy <= range.maxY; cy++) {
            const cell = this.cells.get(cellKey(cx, cy));
            if (!cell) {
               continue;
            }
            for (const other of cell) {
               if (other.stamp === stamp) {
                  continue;
               }
               other.stamp = stamp;
               if (overlaps(bounds, other.bounds) && circlesHit(x, y, offsets, r, cos, sin, other.circles)) {
                  return true;
               }
            }
         }
      }
      return false;
   }

   private cellRange(bounds: Bounds): Bounds {
      return {
         minX: Math.floor(bounds.minX / GRID_CELL),
         maxX: Math.floor(bounds.maxX / GRID_CELL),
         minY: Math.floor(bounds.minY / GRID_CELL),
         maxY: Math.floor(bounds.maxY / GRID_CELL),
      };
   }
}

// Exact for cells within ±2^20 of the center, far more than any cloud needs.
const cellKey = (cx: number, cy: number) => (cx + 1048576) * 2097152 + (cy + 1048576);

function circlesHit(
   x: number,
   y: number,
   offsets: number[],
   r: number,
   cos: number,
   sin: number,
   circles: Circle[],
): boolean {
   for (const offset of offsets) {
      const ax = x + offset * cos;
      const ay = y + offset * sin;
      for (const b of circles) {
         const limit = r + b.r;
         if ((ax - b.x) ** 2 + (ay - b.y) ** 2 < limit * limit) {
            return true;
         }
      }
   }
   return false;
}

function overlaps(a: Bounds, b: Bounds): boolean {
   return a.minX < b.maxX && a.maxX > b.minX && a.minY < b.maxY && a.maxY > b.minY;
}

function hash(text: string): number {
   let value = 2166136261;
   for (let i = 0; i < text.length; i++) {
      value = Math.imul(value ^ text.charCodeAt(i), 16777619);
   }
   return value >>> 0;
}
