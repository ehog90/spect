import { WordCloudLayout, WordCloudMode, WordCount } from '@app/types/word-cloud.type';

export type ViewBox = [number, number, number, number];
export type WordCloudMotion = { duration: number; linear: boolean };
/** A word under the pointer, with the spot (in CSS pixels of the stage) its tooltip points at. */
export type WordCloudHit = { word: string; count: number; x: number; y: number };
export type WordCloudRendererOptions = {
   fontFamily: string;
   fontWeight: number;
   /** Width of the text in `em` units, i.e. at a font size of 1px. */
   measure: (text: string) => number;
   /** When true, the renderer sets the stage's natural height through `--wc-auto-h`. */
   autoHeight: () => boolean;
};

type Ease = (t: number) => number;

const easeOut: Ease = (t) => 1 - (1 - t) ** 3;
const linear: Ease = (t) => t;
const easeIn: Ease = (t) => t ** 3;
// A slight overshoot for words growing in.
const backOut: Ease = (t) => {
   const u = t - 1;
   return 1 + 2.3 * u ** 3 + 1.3 * u ** 2;
};

/** Weight of the counts in the chart; one of the Manrope weights the app loads (200, 300, 400, 500, 700). */
export const WORD_CLOUD_BOLD_WEIGHT = 700;
/** Covers both Fontsource subsets the words need: latin, and latin-ext for ő and ű. */
export const FONT_SAMPLE_TEXT = 'AaÁáÉéÍíÓóÖöŐőÚúÜüŰű0123456789×';
/** Fonts are set once at this size and scaled per word, so animated sizes stay smooth and need no font parsing. */
const DRAW_FONT_SIZE = 100;
const GLYPH_HALF_HEIGHT = 0.39;
const ENTER_SCALE = 0.3;
/** Time constant of the opacity easing (hover, search hits), in milliseconds. */
const ALPHA_EASE_MS = 90;
const MODE_SWITCH_MS = 280;
const LABEL_WIDTH_MS = 250;
const DIM_OPACITY = 0.15;
/**
 * The backing store's height grows and shrinks in steps of this many device pixels, so a cloud whose height animates
 * does not reallocate the canvas on every frame; the canvas is taller than the stage and clipped by it.
 */
const BACKING_HEIGHT_STEP = 128;

const CHART_PADDING_Y = 6;
const CHART_MIN_ROW = 18;
const CHART_MAX_ROW = 30;
const CHART_AUTO_ROWS = 20;
const CHART_AUTO_ROW = 24;
const CHART_GAP = 8;
const CHART_BAR_OPACITY = 0.8;

/** Numbers eased from wherever they are now towards a target. Writes into its own buffers: no garbage per frame. */
class Tween {
   private readonly from: Float64Array;
   private readonly to: Float64Array;
   /** The values of the last `at` call. */
   public readonly current: Float64Array;
   private start = 0;
   private duration = 0;
   private ease: Ease = linear;

   constructor(value: ArrayLike<number>) {
      this.from = Float64Array.from(value);
      this.to = Float64Array.from(value);
      this.current = Float64Array.from(value);
   }

   public get target(): Float64Array {
      return this.to;
   }

   public at(now: number): Float64Array {
      const t = this.duration <= 0 ? 1 : Math.min(1, Math.max(0, (now - this.start) / this.duration));
      if (t >= 1) {
         this.current.set(this.to);
         return this.current;
      }
      const eased = this.ease(t);
      for (let i = 0; i < this.current.length; i++) {
         this.current[i] = this.from[i] + (this.to[i] - this.from[i]) * eased;
      }
      return this.current;
   }

   public done(now: number): boolean {
      return now >= this.start + this.duration;
   }

   public set(to: ArrayLike<number>, now: number, duration: number, ease: Ease) {
      this.from.set(this.at(now));
      this.to.set(to);
      this.start = now;
      this.duration = duration;
      this.ease = ease;
   }
}

/**
 * Moves numbers towards a target along a cubic Hermite curve that starts at the speed they already had, so a new
 * target bends a move under way instead of restarting it: positions and speeds both stay continuous. With `cruise`
 * the move ends at its average speed rather than at rest, so back-to-back moves (playing) glide on without slowing
 * down between them. Writes into its own buffers: no garbage per frame.
 */
class MotionTween {
   private readonly from: Float64Array;
   private readonly to: Float64Array;
   private readonly startVelocity: Float64Array;
   private readonly endVelocity: Float64Array;
   private readonly velocity: Float64Array;
   /** The values of the last `at` call. */
   public readonly current: Float64Array;
   private start = 0;
   private duration = 0;

   constructor(value: ArrayLike<number>) {
      this.from = Float64Array.from(value);
      this.to = Float64Array.from(value);
      this.current = Float64Array.from(value);
      this.startVelocity = new Float64Array(value.length);
      this.endVelocity = new Float64Array(value.length);
      this.velocity = new Float64Array(value.length);
   }

   public get target(): Float64Array {
      return this.to;
   }

   public at(now: number): Float64Array {
      const t = this.progress(now);
      if (t >= 1) {
         this.current.set(this.to);
         return this.current;
      }
      const t2 = t * t;
      const t3 = t2 * t;
      const h00 = 2 * t3 - 3 * t2 + 1;
      const h10 = (t3 - 2 * t2 + t) * this.duration;
      const h01 = -2 * t3 + 3 * t2;
      const h11 = (t3 - t2) * this.duration;
      for (let i = 0; i < this.current.length; i++) {
         this.current[i] =
            h00 * this.from[i] + h10 * this.startVelocity[i] + h01 * this.to[i] + h11 * this.endVelocity[i];
      }
      return this.current;
   }

   public done(now: number): boolean {
      return now >= this.start + this.duration;
   }

   public set(to: ArrayLike<number>, now: number, duration: number, cruise: boolean) {
      // Position and speed now, before the curve changes.
      this.at(now);
      this.velocityAt(now);
      this.from.set(this.current);
      if (to !== this.to) {
         this.to.set(to);
      }
      this.start = now;
      this.duration = duration;
      for (let i = 0; i < this.to.length; i++) {
         this.startVelocity[i] = duration > 0 ? this.velocity[i] : 0;
         this.endVelocity[i] = cruise && duration > 0 ? (this.to[i] - this.from[i]) / duration : 0;
      }
   }

   /** Units per millisecond, into `velocity`. */
   private velocityAt(now: number) {
      const t = this.progress(now);
      if (t >= 1 || this.duration <= 0) {
         this.velocity.fill(0);
         return;
      }
      const t2 = t * t;
      const d = this.duration;
      const d00 = (6 * t2 - 6 * t) / d;
      const d10 = 3 * t2 - 4 * t + 1;
      const d01 = (-6 * t2 + 6 * t) / d;
      const d11 = 3 * t2 - 2 * t;
      for (let i = 0; i < this.velocity.length; i++) {
         this.velocity[i] =
            d00 * this.from[i] + d10 * this.startVelocity[i] + d01 * this.to[i] + d11 * this.endVelocity[i];
      }
   }

   private progress(now: number): number {
      return this.duration <= 0 ? 1 : Math.min(1, Math.max(0, (now - this.start) / this.duration));
   }
}

type Sprite = {
   word: string;
   count: number;
   /** Cloud: `[x, y, fontSize, angle]` in view box units. Chart: `[rank, count / top count]`. Its `current` is what was drawn last. */
   pose: MotionTween;
   /** 0 while entering or after leaving, 1 when shown; may overshoot 1 while growing in. */
   presence: Tween;
   leaving: boolean;
   /** Opacity at rest, without search or hover. */
   base: number;
   /** Opacity drawn, eased towards the target. */
   alpha: number;
   // Per frame scratch values of the chart, so its passes need no temporary objects.
   drawAlpha: number;
   drawMiddle: number;
   drawWidth: number;
};

type SpriteTarget = { word: string; count: number; pose: number[]; base: number };
type CloudGeometry = { scale: number; offsetX: number; offsetY: number };
type ChartGeometry = { top: number; rowHeight: number; plotX: number; plotWidth: number; rows: number };

/**
 * Draws a word cloud, or the same words as a ranked bar chart, on a canvas sized to the device's pixels. Changes are
 * animated in one `requestAnimationFrame` loop that only runs while something visible moves, and never reads the
 * layout back from the DOM: the stage's size comes from a ResizeObserver.
 */
export class WordCloudRenderer {
   private readonly context: CanvasRenderingContext2D | null;
   private readonly window: Window | null;
   private readonly cloudSprites = new Map<string, Sprite>();
   private readonly barSprites = new Map<string, Sprite>();
   private readonly viewBox = new MotionTween([0, 0, 1, 1]);
   private hasViewBox = false;
   private readonly checkedFonts = new Set<string>();
   private readonly labelWidth = new MotionTween([0]);
   private barCount = 0;
   private chartVersion = 0;
   private chartStats = { version: -1, rows: -1, longest: 0, topCount: 0 };
   private countWidth = { font: '', topCount: -1, width: 0 };
   private readonly visibleBars: Sprite[] = [];
   /** 0 shows the cloud, 1 the chart; in between they cross-fade. */
   private readonly modeMix = new Tween([0]);
   private mode: WordCloudMode = 'cloud';
   private cloudWasShown = true;
   private chartWasShown = false;

   private matches: ReadonlySet<string> = new Set();
   private hasQuery = false;
   private hovered: string | null = null;
   private textColor = '#000';
   private accentColor = '#000';

   private frame = 0;
   private lastTime: number | null = null;
   private observedWidth = 0;
   private observedHeight = 0;
   private autoHeightPx = -1;
   private ratio = 0;
   private cssWidth = 0;
   private cssHeight = 0;
   private cloudGeometry: CloudGeometry | null = null;
   private chartGeometry: ChartGeometry | null = null;
   private readonly resizeObserver: ResizeObserver;
   private resolutionQuery: MediaQueryList | null = null;
   private readonly onResolutionChange = () => {
      this.watchResolution();
      this.requestDraw();
   };

   constructor(
      private readonly canvas: HTMLCanvasElement,
      private readonly stage: HTMLElement,
      private readonly options: WordCloudRendererOptions,
   ) {
      this.context = canvas.getContext('2d');
      this.window = canvas.ownerDocument.defaultView;
      this.resizeObserver = new ResizeObserver(([entry]) => {
         this.observedWidth = entry.contentRect.width;
         this.observedHeight = entry.contentRect.height;
         this.requestDraw();
      });
      this.resizeObserver.observe(stage);
      this.refreshColors();
      this.watchResolution();
   }

   public destroy() {
      if (this.frame) {
         this.window?.cancelAnimationFrame(this.frame);
      }
      this.frame = 0;
      this.resizeObserver.disconnect();
      this.resolutionQuery?.removeEventListener('change', this.onResolutionChange);
   }

   /** Re-reads the theme: words take the stage's text color, search hits the canvas' own `color`. */
   public refreshColors() {
      const view = this.window;
      if (view) {
         this.textColor = view.getComputedStyle(this.stage).color;
         this.accentColor = view.getComputedStyle(this.canvas).color;
      }
      this.requestDraw();
   }

   public setMode(mode: WordCloudMode, motion: WordCloudMotion) {
      if (mode === this.mode) {
         return;
      }
      this.mode = mode;
      this.modeMix.set(
         [mode === 'chart' ? 1 : 0],
         performance.now(),
         motion.duration > 0 ? MODE_SWITCH_MS : 0,
         easeOut,
      );
      this.requestDraw();
   }

   /** The cloud's words, laid out, and the view box to fit on the canvas. */
   public setCloud(layout: WordCloudLayout | null, viewBox: ViewBox | null, motion: WordCloudMotion) {
      const now = performance.now();
      if (viewBox) {
         this.viewBox.set(viewBox, now, this.hasViewBox ? motion.duration : 0, motion.linear);
         this.hasViewBox = true;
      }
      const targets = (layout?.words ?? []).map((word) => ({
         word: word.word,
         count: word.count,
         pose: [word.x, word.y, word.fontSize, word.angle],
         base: word.opacity,
      }));
      this.sync(this.cloudSprites, targets, motion, {
         enterFrom: (target) => target.pose,
         leaveTo: (sprite) => sprite.pose.target,
         enterEase: backOut,
      });
      this.requestDraw();
   }

   /** The words for the chart, most frequent first. */
   public setChart(words: WordCount[], motion: WordCloudMotion) {
      const top = words[0]?.count || 1;
      this.barCount = words.length;
      this.chartVersion++;
      const targets = words.map((word, rank) => ({
         word: word.word,
         count: word.count,
         pose: [rank, word.count / top],
         base: CHART_BAR_OPACITY,
      }));
      this.sync(this.barSprites, targets, motion, {
         // New bars grow from the bottom of the list, dropped ones shrink where they are.
         enterFrom: () => [words.length, 0],
         leaveTo: (sprite) => [sprite.pose.target[0], 0],
         enterEase: motion.linear ? linear : easeOut,
      });
      this.requestDraw();
   }

   public setHighlight(matches: ReadonlySet<string>, hasQuery: boolean) {
      this.matches = matches;
      this.hasQuery = hasQuery;
      this.requestDraw();
   }

   public setHover(word: string | null) {
      if (word !== this.hovered) {
         this.hovered = word;
         this.requestDraw();
      }
   }

   /** The word at a point given in CSS pixels relative to the stage. */
   public hitTest(x: number, y: number): WordCloudHit | null {
      return this.mode === 'cloud' ? this.hitTestCloud(x, y) : this.hitTestChart(x, y);
   }

   /** The drawn area in CSS pixels, and the canvas' pixels per CSS pixel. */
   public get drawnSize() {
      return { width: this.cssWidth, height: this.cssHeight, ratio: this.ratio };
   }

   public requestDraw() {
      if (!this.frame && this.window) {
         this.frame = this.window.requestAnimationFrame(this.tick);
      }
   }

   private readonly tick = (now: number) => {
      this.frame = 0;
      const dt = this.lastTime === null ? 16 : Math.min(now - this.lastTime, 64);
      const busy = this.draw(now, dt);
      this.lastTime = busy ? now : null;
      if (busy) {
         this.requestDraw();
      }
   };

   /**
    * A canvas silently falls back to another font for a face that is not loaded, and never redraws when it arrives.
    * So every font drawn with is checked once, and loaded (then redrawn) when Manrope is not ready for it yet.
    */
   private useFont(font: string): string {
      if (!this.checkedFonts.has(font)) {
         this.checkedFonts.add(font);
         const fonts = this.canvas.ownerDocument.fonts;
         if (fonts && !fonts.check(font, FONT_SAMPLE_TEXT)) {
            fonts
               .load(font, FONT_SAMPLE_TEXT)
               .catch(() => undefined)
               .then(() => this.requestDraw());
         }
      }
      return font;
   }

   // A window moved to a screen with another pixel ratio needs a sharper (or lighter) backing store.
   private watchResolution() {
      this.resolutionQuery?.removeEventListener('change', this.onResolutionChange);
      const ratio = this.window?.devicePixelRatio ?? 1;
      this.resolutionQuery = this.window?.matchMedia?.(`(resolution: ${ratio}dppx)`) ?? null;
      this.resolutionQuery?.addEventListener('change', this.onResolutionChange);
   }

   private sync(
      sprites: Map<string, Sprite>,
      targets: SpriteTarget[],
      motion: WordCloudMotion,
      behavior: {
         enterFrom: (target: SpriteTarget) => ArrayLike<number>;
         leaveTo: (sprite: Sprite) => ArrayLike<number>;
         enterEase: Ease;
      },
   ) {
      const now = performance.now();
      const move = motion.duration;
      // Words that have finished leaving are dropped here too, as a hidden view does not step its sprites.
      for (const sprite of sprites.values()) {
         if (sprite.leaving && sprite.presence.done(now)) {
            sprites.delete(sprite.word);
         }
      }
      const kept = new Set<string>();
      for (const target of targets) {
         kept.add(target.word);
         let sprite = sprites.get(target.word);
         if (!sprite) {
            sprite = {
               word: target.word,
               count: target.count,
               pose: new MotionTween(behavior.enterFrom(target)),
               presence: new Tween([0]),
               leaving: false,
               base: target.base,
               alpha: target.base,
               drawAlpha: 0,
               drawMiddle: 0,
               drawWidth: 0,
            };
            sprites.set(target.word, sprite);
            sprite.presence.set([1], now, move * 0.85, behavior.enterEase);
         } else if (sprite.leaving) {
            sprite.leaving = false;
            sprite.presence.set([1], now, move * 0.85, easeOut);
         }
         sprite.pose.set(target.pose, now, move, motion.linear);
         sprite.count = target.count;
         sprite.base = target.base;
      }
      for (const sprite of sprites.values()) {
         if (!kept.has(sprite.word) && !sprite.leaving) {
            sprite.leaving = true;
            sprite.pose.set(behavior.leaveTo(sprite), now, move * 0.7, false);
            sprite.presence.set([0], now, move * 0.7, easeIn);
         }
      }
   }

   /**
    * Eases the opacities and drops the words that have left; true while anything still moves. A view that was hidden
    * jumps straight to its opacities instead of fading from stale ones.
    */
   private step(sprites: Map<string, Sprite>, now: number, dt: number, snap: boolean): boolean {
      let busy = false;
      const blend = 1 - Math.exp(-dt / ALPHA_EASE_MS);
      for (const sprite of sprites.values()) {
         if (sprite.leaving && sprite.presence.done(now)) {
            sprites.delete(sprite.word);
            continue;
         }
         const target = this.targetAlpha(sprite);
         const diff = target - sprite.alpha;
         if (snap || Math.abs(diff) < 0.004) {
            sprite.alpha = target;
         } else {
            sprite.alpha += diff * blend;
            busy = true;
         }
         if (!sprite.pose.done(now) || !sprite.presence.done(now)) {
            busy = true;
         }
      }
      return busy;
   }

   private targetAlpha(sprite: Sprite): number {
      if (sprite.word === this.hovered || this.matches.has(sprite.word)) {
         return 1;
      }
      return this.hasQuery ? DIM_OPACITY : sprite.base;
   }

   private draw(now: number, dt: number): boolean {
      const [mix] = this.modeMix.at(now);
      const cloudShown = mix < 1;
      const chartShown = mix > 0;
      let busy = !this.modeMix.done(now);
      // The hidden view is left alone: its tweens run on the clock, so it is where it should be once shown again.
      if (cloudShown) {
         busy = this.step(this.cloudSprites, now, dt, !this.cloudWasShown) || busy;
         busy = !this.viewBox.done(now) || busy;
      }
      if (chartShown) {
         busy = this.step(this.barSprites, now, dt, !this.chartWasShown) || busy;
      }
      this.cloudWasShown = cloudShown;
      this.chartWasShown = chartShown;

      const context = this.context;
      if (!context || !this.resize(now, mix)) {
         return busy;
      }
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.globalAlpha = 1;
      context.clearRect(0, 0, this.canvas.width, this.canvas.height);
      if (cloudShown) {
         this.drawCloud(context, now, 1 - mix);
      }
      if (chartShown) {
         busy = this.drawChart(context, now, mix) || busy;
      }
      context.globalAlpha = 1;
      return busy;
   }

   /** Sizes the backing store to the stage's device pixels; false when the stage is not shown. */
   private resize(now: number, mix: number): boolean {
      const width = this.observedWidth;
      let height = this.observedHeight;
      if (width < 1) {
         return false;
      }
      if (this.options.autoHeight()) {
         // The stage took the height set in the last frame unless a parent's CSS sets its own; the observer has
         // reported the result of that frame's layout by now, so no layout has to be read back here.
         const overridden = this.autoHeightPx >= 0 && Math.abs(this.observedHeight - this.autoHeightPx) > 1;
         const first = this.autoHeightPx < 0;
         const target = this.naturalHeight(width, now, mix);
         if (target !== this.autoHeightPx) {
            this.autoHeightPx = target;
            this.stage.style.setProperty('--wc-auto-h', `${target}px`);
         }
         if (first) {
            // Only once: whether a parent overrides the height is not known before the first layout.
            height = this.stage.getBoundingClientRect().height;
         } else if (!overridden) {
            height = target;
         }
      } else if (this.autoHeightPx !== -1) {
         this.autoHeightPx = -1;
         this.stage.style.removeProperty('--wc-auto-h');
      }
      if (height < 1) {
         return false;
      }

      const ratio = this.window?.devicePixelRatio || 1;
      const pixelWidth = Math.max(1, Math.round(width * ratio));
      const needed = Math.max(1, Math.ceil(height * ratio));
      let pixelHeight = this.canvas.height;
      if (ratio !== this.ratio || pixelHeight < needed || pixelHeight > needed + BACKING_HEIGHT_STEP * 2) {
         pixelHeight = Math.ceil(needed / BACKING_HEIGHT_STEP) * BACKING_HEIGHT_STEP;
      }
      if (ratio !== this.ratio || this.canvas.width !== pixelWidth || this.canvas.height !== pixelHeight) {
         this.canvas.width = pixelWidth;
         this.canvas.height = pixelHeight;
         // Exactly the backing store at the pixel ratio, so one canvas pixel is one device pixel.
         this.canvas.style.width = `${pixelWidth / ratio}px`;
         this.canvas.style.height = `${pixelHeight / ratio}px`;
         this.ratio = ratio;
      }
      this.cssWidth = width;
      this.cssHeight = height;
      return true;
   }

   private naturalHeight(width: number, now: number, mix: number): number {
      const viewBox = this.viewBox.at(now);
      const cloudHeight = this.hasViewBox ? (width * viewBox[3]) / viewBox[2] : 0;
      const rows = Math.min(this.barCount, CHART_AUTO_ROWS);
      const chartHeight = rows * CHART_AUTO_ROW + CHART_PADDING_Y * 2;
      return Math.round(cloudHeight + (chartHeight - cloudHeight) * mix);
   }

   private drawCloud(context: CanvasRenderingContext2D, now: number, weight: number) {
      if (!this.hasViewBox) {
         return;
      }
      // Fitted like an SVG view box with `xMidYMid meet`.
      const viewBox = this.viewBox.at(now);
      const [viewX, viewY, viewWidth, viewHeight] = viewBox;
      const scale = Math.min(this.cssWidth / viewWidth, this.cssHeight / viewHeight);
      const offsetX = (this.cssWidth - viewWidth * scale) / 2 - viewX * scale;
      const offsetY = (this.cssHeight - viewHeight * scale) / 2 - viewY * scale;
      this.cloudGeometry = { scale, offsetX, offsetY };
      const ratio = this.ratio;

      context.font = this.useFont(
         `${this.options.fontWeight} ${DRAW_FONT_SIZE}px ${this.options.fontFamily}`,
      );
      context.textAlign = 'center';
      context.textBaseline = 'middle';
      for (const sprite of this.cloudSprites.values()) {
         const pose = sprite.pose.at(now);
         const presence = sprite.presence.at(now)[0];
         const alpha = Math.min(1, Math.max(0, presence)) * sprite.alpha * weight;
         if (alpha < 0.003) {
            continue;
         }
         const size =
            ((pose[2] * (ENTER_SCALE + (1 - ENTER_SCALE) * presence)) / DRAW_FONT_SIZE) * scale * ratio;
         const radians = (pose[3] * Math.PI) / 180;
         const cos = Math.cos(radians) * size;
         const sin = Math.sin(radians) * size;
         context.setTransform(
            cos,
            sin,
            -sin,
            cos,
            (offsetX + pose[0] * scale) * ratio,
            (offsetY + pose[1] * scale) * ratio,
         );
         context.globalAlpha = alpha;
         context.fillStyle = this.matches.has(sprite.word) ? this.accentColor : this.textColor;
         context.fillText(sprite.word, 0, 0);
      }
   }

   private drawChart(context: CanvasRenderingContext2D, now: number, weight: number): boolean {
      const width = this.cssWidth;
      const innerHeight = this.cssHeight - CHART_PADDING_Y * 2;
      const rows = Math.max(1, Math.min(this.barCount, Math.floor(innerHeight / CHART_MIN_ROW)));
      const rowHeight = Math.min(innerHeight / rows, CHART_MAX_ROW);
      const fontSize = Math.round(Math.min(Math.max(rowHeight * 0.55, 11), 14) * 2) / 2;
      const font = this.useFont(`${this.options.fontWeight} ${fontSize}px ${this.options.fontFamily}`);
      const countFont = this.useFont(
         `${WORD_CLOUD_BOLD_WEIGHT} ${Math.round(fontSize * 1.7) / 2}px ${this.options.fontFamily}`,
      );

      // The longest word shown and the top count only change with the words or the number of rows.
      const stats = this.chartStats;
      if (stats.version !== this.chartVersion || stats.rows !== rows) {
         let longest = 0;
         let topCount = 0;
         for (const sprite of this.barSprites.values()) {
            if (!sprite.leaving && sprite.pose.target[0] < rows) {
               longest = Math.max(longest, this.options.measure(sprite.word));
               topCount = Math.max(topCount, sprite.count);
            }
         }
         this.chartStats = { version: this.chartVersion, rows, longest, topCount };
      }
      // The label column fits the longest word shown, up to 40% of the width; its changes are eased too.
      const labelTarget = Math.min(this.chartStats.longest * fontSize, width * 0.4);
      if (Math.abs(this.labelWidth.target[0] - labelTarget) > 0.5) {
         const first = this.labelWidth.target[0] === 0;
         this.labelWidth.set([labelTarget], now, first ? 0 : LABEL_WIDTH_MS, false);
      }
      const busy = !this.labelWidth.done(now);
      const labelWidth = this.labelWidth.at(now)[0];
      const countWidth = this.measureCountWidth(context, countFont, this.chartStats.topCount);
      const plotX = labelWidth + CHART_GAP;
      const plotWidth = Math.max(width - plotX - countWidth, 10);
      const top = CHART_PADDING_Y;
      const bottom = top + rows * rowHeight;
      this.chartGeometry = { top, rowHeight, plotX, plotWidth, rows };

      const visible = this.visibleBars;
      visible.length = 0;
      for (const sprite of this.barSprites.values()) {
         const pose = sprite.pose.at(now);
         const presence = sprite.presence.at(now)[0];
         const rowTop = top + pose[0] * rowHeight;
         const alpha = Math.min(1, Math.max(0, presence)) * sprite.alpha * weight;
         if (alpha < 0.003 || rowTop > bottom || rowTop + rowHeight < top) {
            continue;
         }
         sprite.drawAlpha = alpha;
         sprite.drawMiddle = rowTop + rowHeight / 2;
         sprite.drawWidth = Math.max(pose[1] * plotWidth, 1);
         visible.push(sprite);
      }

      const ratio = this.ratio;
      const barHeight = Math.max(rowHeight * 0.62, 4);
      const radius = Math.min(barHeight / 2, 4);
      const rounded = typeof context.roundRect === 'function';
      context.setTransform(ratio, 0, 0, ratio, 0, 0);
      context.save();
      context.beginPath();
      context.rect(0, top, width, rows * rowHeight);
      context.clip();
      context.textBaseline = 'middle';

      // Three passes (bars, labels, counts), so the font is set twice per frame rather than twice per bar.
      for (const sprite of visible) {
         context.globalAlpha = sprite.drawAlpha;
         context.fillStyle = this.matches.has(sprite.word) ? this.accentColor : this.textColor;
         context.beginPath();
         const y = sprite.drawMiddle - barHeight / 2;
         if (rounded) {
            context.roundRect(plotX, y, sprite.drawWidth, barHeight, radius);
         } else {
            context.rect(plotX, y, sprite.drawWidth, barHeight);
         }
         context.fill();
      }
      context.font = font;
      context.textAlign = 'right';
      for (const sprite of visible) {
         context.globalAlpha = sprite.drawAlpha;
         context.fillStyle = this.matches.has(sprite.word) ? this.accentColor : this.textColor;
         context.fillText(sprite.word, labelWidth, sprite.drawMiddle);
      }
      context.font = countFont;
      context.textAlign = 'left';
      for (const sprite of visible) {
         context.globalAlpha = sprite.drawAlpha * 0.75;
         context.fillStyle = this.matches.has(sprite.word) ? this.accentColor : this.textColor;
         context.fillText(`${sprite.count}×`, plotX + sprite.drawWidth + 5, sprite.drawMiddle);
      }
      context.restore();
      return busy;
   }

   private measureCountWidth(context: CanvasRenderingContext2D, font: string, topCount: number): number {
      const cached = this.countWidth;
      if (cached.font !== font || cached.topCount !== topCount) {
         context.font = font;
         this.countWidth = { font, topCount, width: context.measureText(`${topCount}×`).width + CHART_GAP };
      }
      return this.countWidth.width;
   }

   private hitTestCloud(x: number, y: number): WordCloudHit | null {
      const geometry = this.cloudGeometry;
      if (!geometry) {
         return null;
      }
      const { scale, offsetX, offsetY } = geometry;
      const pointX = (x - offsetX) / scale;
      const pointY = (y - offsetY) / scale;
      const sprites = [...this.cloudSprites.values()];
      for (let i = sprites.length - 1; i >= 0; i--) {
         const sprite = sprites[i];
         if (sprite.leaving) {
            continue;
         }
         const [wordX, wordY, fontSize, angle] = sprite.pose.current;
         const radians = (angle * Math.PI) / 180;
         const cos = Math.cos(radians);
         const sin = Math.sin(radians);
         const dx = pointX - wordX;
         const dy = pointY - wordY;
         const halfWidth = (this.options.measure(sprite.word) * fontSize) / 2;
         const halfHeight = fontSize * GLYPH_HALF_HEIGHT;
         if (Math.abs(dx * cos + dy * sin) <= halfWidth && Math.abs(-dx * sin + dy * cos) <= halfHeight) {
            const extentY = Math.abs(sin) * halfWidth + Math.abs(cos) * halfHeight;
            return {
               word: sprite.word,
               count: sprite.count,
               x: offsetX + wordX * scale,
               y: offsetY + (wordY - extentY) * scale,
            };
         }
      }
      return null;
   }

   private hitTestChart(x: number, y: number): WordCloudHit | null {
      const geometry = this.chartGeometry;
      if (!geometry) {
         return null;
      }
      const { top, rowHeight, plotX, plotWidth, rows } = geometry;
      const row = Math.floor((y - top) / rowHeight);
      if (row < 0 || row >= rows || x < 0 || x > this.cssWidth) {
         return null;
      }
      for (const sprite of this.barSprites.values()) {
         if (!sprite.leaving && Math.round(sprite.pose.current[0]) === row) {
            return {
               word: sprite.word,
               count: sprite.count,
               x: plotX + Math.max(sprite.pose.current[1] * plotWidth, 1) / 2,
               y: top + row * rowHeight,
            };
         }
      }
      return null;
   }
}
