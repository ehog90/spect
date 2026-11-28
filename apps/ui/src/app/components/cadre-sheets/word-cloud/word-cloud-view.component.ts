import { DOCUMENT } from '@angular/common';
import {
   Component,
   DestroyRef,
   ElementRef,
   computed,
   effect,
   inject,
   input,
   linkedSignal,
   signal,
   untracked,
} from '@angular/core';
import { WordCloudLayout, WordCount } from '@app/types/word-cloud.type';
import { normalizeSearchText } from '@helpers/chronology.helper';
import { layoutWordCloud } from '@helpers/word-cloud-layout.helper';
import { isWordCloudMatch } from '@helpers/word-cloud.helper';

const FONT_FAMILY = 'manrope, sans-serif';
const FONT_WEIGHT = 500;
const MEASURE_FONT_SIZE = 100;
const SECTION_PADDING_PX = 40;
const DEFAULT_WIDTH_PX = 800;
const WIDTH_STEP_PX = 40;
const HEIGHT_STEP_PX = 20;
// Height taken by the search row above the cloud (field, gap and margin).
const SEARCH_ROW_PX = 46;
const MARGIN_PX = 10;
/** Default length of a move; the words' CSS transitions and the view box tween both use it. */
export const WORD_CLOUD_MOVE_MS = 550;

type ViewBox = [number, number, number, number];
type Frame = { layout: WordCloudLayout | null; width: number; height: number | null };
type FrameSource = { words: WordCount[]; width: number; height: number | null; ready: boolean };

const parseViewBox = (viewBox: string) => viewBox.split(' ').map(Number) as ViewBox;
// Same curves as the CSS: ease-out starts at full speed, so a move that interrupts another one does not halt first.
const easeOut = (t: number) => 1 - (1 - t) ** 3;
const linear = (t: number) => t;
const EASE_OUT_CSS = 'cubic-bezier(0.33, 1, 0.68, 1)';

/**
 * Gives the layout a view box of the box's size centered on the words, so the scale stays the same from frame to
 * frame. It only grows (keeping the box's aspect) when the words still overflow the box.
 */
function fitToBox(layout: WordCloudLayout, box: { width: number; height: number }): WordCloudLayout {
   const [minX, minY, width, height] = parseViewBox(layout.viewBox);
   const aspect = box.width / box.height;
   const viewWidth = Math.max(box.width, width, height * aspect) + MARGIN_PX * 2;
   const viewHeight = viewWidth / aspect;
   const centerX = minX + width / 2;
   const centerY = minY + height / 2;
   return {
      ...layout,
      viewBox: `${centerX - viewWidth / 2} ${centerY - viewHeight / 2} ${viewWidth} ${viewHeight}`,
      width: viewWidth,
      height: viewHeight,
   };
}

/**
 * Draws a word cloud with a search field. When the words change, the words that stay glide to their new place and
 * size, new ones grow in and dropped ones fade out; the cadre sheet's and the chat's clouds share it.
 */
@Component({
   selector: 'regor-word-cloud-view',
   templateUrl: './word-cloud-view.component.html',
   styleUrl: './word-cloud-view.component.scss',
   host: {
      '[style.--wc-move-ms]': "moveMs() + 'ms'",
      '[style.--wc-move-easing]': "linearMotion() ? 'linear' : easeOutCss",
      '[class.wc-fixed-height]': 'height() !== null',
      // The default height; a parent can override it with `--wc-fixed-height` (for example per breakpoint).
      '[style.--wc-height.px]': 'height()',
   },
})
export class WordCloudViewComponent {
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
   private readonly document = inject(DOCUMENT);
   private readonly measureContext = this.createMeasureContext();
   private readonly reducedMotion =
      this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

   /** Most frequent first, already cut to the number of words to draw. */
   public readonly words = input.required<WordCount[]>();
   /** Shown instead of the cloud when there are no words. */
   public readonly emptyText = input('Nincs elemezhető komment.');
   /**
    * How long one change takes to animate. While playing, set it a bit longer than the time between two changes and
    * turn on `linearMotion`: each move is then taken over by the next one at an even speed, so the words never stop.
    */
   public readonly moveMs = input(WORD_CLOUD_MOVE_MS);
   public readonly linearMotion = input(false);
   /**
    * Total height in pixels, search row included. When set, the words are fitted into that box and the view box keeps
    * its size, so the cloud neither grows nor shrinks while it animates; otherwise the height follows the words. A
    * parent may set `--wc-fixed-height` to override it from CSS; the layout follows the height the host really has.
    */
   public readonly height = input<number | null>(null);
   public readonly easeOutCss = EASE_OUT_CSS;
   public readonly fontFamily = FONT_FAMILY;
   public readonly fontWeight = FONT_WEIGHT;

   // The webfont has to be loaded before measuring, otherwise the words are packed with fallback widths.
   public readonly fontReady = signal(false);
   // Rounded to steps, so a continuous resize does not re-run the layout on every pixel.
   private readonly hostWidth = signal(DEFAULT_WIDTH_PX);
   // Only read in fixed-height mode, where the CSS sets the host's height and the words do not affect it.
   private readonly hostHeight = signal<number | null>(null);
   private readonly fixedHeight = computed(() => {
      const height = this.height();
      return height === null ? null : (this.hostHeight() ?? height);
   });

   public readonly query = signal('');
   private readonly normalizedQuery = computed(() => normalizeSearchText(this.query().trim()));
   public readonly hasQuery = computed(() => this.normalizedQuery().length > 0);
   public readonly matchingWords = computed(() => {
      const normalizedQuery = this.normalizedQuery();
      const matches = normalizedQuery
         ? this.words().filter((word) => isWordCloudMatch(word.word, normalizedQuery))
         : [];
      return new Set(matches.map((word) => word.word));
   });
   public readonly hitCount = computed(() => this.matchingWords().size);

   /** Laid out from the previous frame, so the words that stay keep their spot when it is still free. */
   private readonly frame = linkedSignal<FrameSource, Frame | null>({
      source: () => ({
         words: this.words(),
         width: this.hostWidth(),
         height: this.fixedHeight(),
         ready: this.fontReady(),
      }),
      computation: ({ words, width, height, ready }, previous) => {
         if (!ready) {
            return null;
         }
         const before = previous?.value;
         const anchors =
            before?.layout && before.width === width && before.height === height
               ? new Map(before.layout.words.map((word) => [word.word, word]))
               : undefined;
         const maxWidth = Math.max(width - SECTION_PADDING_PX, 240);
         const box =
            height === null ? null : { width: maxWidth, height: Math.max(height - SEARCH_ROW_PX, 120) };
         const layout = layoutWordCloud(words, {
            measure: (text) => this.measureText(text),
            maxWidth,
            maxHeight: box?.height,
            // Spread the words like the box, so a narrow box is filled top to bottom rather than left empty.
            spiralAspect: box ? Math.min(Math.max(box.width / box.height, 0.8), 2.5) : undefined,
            minFontSize: Math.min(Math.max(maxWidth * 0.016, 11), 15),
            maxFontSize: Math.min(Math.max(maxWidth * 0.15, 40), 130),
            anchors,
         });
         return { layout: layout && box ? fitToBox(layout, box) : layout, width, height };
      },
   });
   public readonly cloud = computed(() => this.frame()?.layout ?? null);

   /** The drawn view box, eased towards the layout's own so the cloud does not jump when its extent changes. */
   private readonly shownViewBox = signal<ViewBox | null>(null);
   public readonly viewBox = computed(() => this.shownViewBox()?.join(' ') ?? this.cloud()?.viewBox ?? null);
   private viewBoxAnimation = 0;

   constructor() {
      const observer = new ResizeObserver(([entry]) => {
         const width = Math.round(entry.contentRect.width / WIDTH_STEP_PX) * WIDTH_STEP_PX;
         if (width > 0) {
            this.hostWidth.set(width);
         }
         const height = Math.round(entry.contentRect.height / HEIGHT_STEP_PX) * HEIGHT_STEP_PX;
         this.hostHeight.set(height > 0 ? height : null);
      });
      observer.observe(this.host.nativeElement);
      const destroyRef = inject(DestroyRef);
      destroyRef.onDestroy(() => {
         observer.disconnect();
         cancelAnimationFrame(this.viewBoxAnimation);
      });

      this.loadFont().then(() => this.fontReady.set(true));

      effect(() => {
         const layout = this.cloud();
         untracked(() => this.moveViewBox(layout ? parseViewBox(layout.viewBox) : null));
      });
   }

   public onQuery(value: string) {
      this.query.set(value);
   }

   private moveViewBox(target: ViewBox | null) {
      cancelAnimationFrame(this.viewBoxAnimation);
      const from = this.shownViewBox();
      if (!target || !from || this.reducedMotion) {
         this.shownViewBox.set(target);
         return;
      }
      const start = performance.now();
      const duration = this.moveMs();
      const ease = this.linearMotion() ? linear : easeOut;
      const step = (now: number) => {
         const t = Math.min(1, (now - start) / duration);
         const eased = ease(t);
         this.shownViewBox.set(from.map((value, i) => value + (target[i] - value) * eased) as ViewBox);
         if (t < 1) {
            this.viewBoxAnimation = requestAnimationFrame(step);
         }
      };
      this.viewBoxAnimation = requestAnimationFrame(step);
   }

   private createMeasureContext() {
      const context = this.document.createElement('canvas').getContext('2d');
      if (context) {
         context.font = `${FONT_WEIGHT} ${MEASURE_FONT_SIZE}px ${FONT_FAMILY}`;
      }
      return context;
   }

   private loadFont(): Promise<unknown> {
      return (
         this.document.fonts
            ?.load(`${FONT_WEIGHT} ${MEASURE_FONT_SIZE}px ${FONT_FAMILY}`)
            .catch(() => undefined) ?? Promise.resolve()
      );
   }

   private measureText(text: string): number {
      const width = this.measureContext?.measureText(text).width ?? text.length * MEASURE_FONT_SIZE * 0.5;
      return width / MEASURE_FONT_SIZE;
   }
}
