import { DOCUMENT } from '@angular/common';
import {
   Component,
   DestroyRef,
   ElementRef,
   computed,
   effect,
   inject,
   input,
   signal,
   untracked,
   viewChild,
} from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { WordCloudLayout, WordCloudMode, WordCount } from '@app/types/word-cloud.type';
import { normalizeSearchText } from '@helpers/chronology.helper';
import { isWordCloudMatch } from '@helpers/word-cloud.helper';
import { WordCloudLayoutClient } from './word-cloud-layout.client';
import {
   FONT_SAMPLE_TEXT,
   ViewBox,
   WORD_CLOUD_BOLD_WEIGHT,
   WordCloudHit,
   WordCloudMotion,
   WordCloudRenderer,
} from './word-cloud-renderer';

const FONT_FAMILY = 'Manrope, sans-serif';
const FONT_WEIGHT = 500;
const MEASURE_FONT_SIZE = 100;
const DEFAULT_WIDTH_PX = 800;
const WIDTH_STEP_PX = 40;
const HEIGHT_STEP_PX = 20;
const ARIA_WORDS = 15;
const MODE_STORAGE_KEY = 'regor.wordCloud.mode';
/** Default length of a move. */
export const WORD_CLOUD_MOVE_MS = 550;

const parseViewBox = (viewBox: string) => viewBox.split(' ').map(Number) as ViewBox;

function readStoredMode(storage: Storage | undefined): WordCloudMode {
   try {
      return storage?.getItem(MODE_STORAGE_KEY) === 'chart' ? 'chart' : 'cloud';
   } catch {
      return 'cloud';
   }
}

/**
 * Draws a word cloud, or the same words as a ranked bar chart, with a search field, on a canvas sharp at any pixel
 * ratio. When the words change, the words that stay glide to their new place and size, new ones grow in and dropped
 * ones fade out; the cadre sheet's and the chat's clouds share it.
 */
@Component({
   selector: 'regor-word-cloud-view',
   templateUrl: './word-cloud-view.component.html',
   styleUrl: './word-cloud-view.component.scss',
   imports: [FaIconComponent],
   host: {
      '[class.wc-fixed-height]': 'height() !== null',
      // The default height; a parent can override it with `--wc-fixed-height` (for example per breakpoint).
      '[style.--wc-height.px]': 'height()',
   },
})
export class WordCloudViewComponent {
   private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
   private readonly document = inject(DOCUMENT);
   private readonly measureContext = this.createMeasureContext();
   private readonly measureCache = new Map<string, number>();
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

   /** Cloud or bar chart; remembered in this browser. */
   public readonly mode = signal<WordCloudMode>(readStoredMode(this.document.defaultView?.localStorage));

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
   public readonly hasWords = computed(() => this.words().length > 0);
   public readonly ariaLabel = computed(() => {
      const kind = this.mode() === 'chart' ? 'Szógyakoriság diagram' : 'Szófelhő';
      const top = this.words()
         .slice(0, ARIA_WORDS)
         .map((word) => `${word.word} (${word.count}×)`)
         .join(', ');
      return top ? `${kind}: ${top}` : kind;
   });

   /** Bumped when a Manrope face arrives late, so the words are measured and laid out again. */
   private readonly fontsVersion = signal(0);
   /**
    * The cloud's layout, computed off the main thread from the previous one, so the words that stay keep their spot
    * when it is still free. Not re-run while the chart is shown; switching back lays the cloud out again.
    */
   private readonly cloud = signal<WordCloudLayout | null>(null);
   private readonly layoutClient = new WordCloudLayoutClient((layout) => this.cloud.set(layout));

   private readonly stage = viewChild<ElementRef<HTMLElement>>('stage');
   private readonly canvas = viewChild<ElementRef<HTMLCanvasElement>>('canvas');
   private readonly renderer = signal<WordCloudRenderer | null>(null);
   /** The word under the pointer, for the tooltip. */
   public readonly hovered = signal<WordCloudHit | null>(null);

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
      inject(DestroyRef).onDestroy(() => {
         observer.disconnect();
         this.layoutClient.dispose();
      });

      this.loadFont().then(() => this.fontReady.set(true));

      effect(() => {
         if (!this.fontReady() || this.mode() === 'chart') {
            return;
         }
         this.fontsVersion();
         const words = this.words();
         const width = this.hostWidth();
         const height = this.fixedHeight();
         untracked(() => {
            const widths: Record<string, number> = {};
            for (const { word } of words) {
               widths[word] = this.measureText(word);
            }
            this.layoutClient.request({ words, widths, width, height });
         });
      });

      // The canvas appears once the font is loaded and stays, so the words can animate in and out of an empty cloud.
      effect((onCleanup) => {
         const stage = this.stage()?.nativeElement;
         const canvas = this.canvas()?.nativeElement;
         if (!stage || !canvas) {
            return;
         }
         const renderer = new WordCloudRenderer(canvas, stage, {
            fontFamily: FONT_FAMILY,
            fontWeight: FONT_WEIGHT,
            measure: (text) => this.measureText(text),
            autoHeight: () => this.height() === null,
         });
         const themeObserver = new MutationObserver(() => renderer.refreshColors());
         themeObserver.observe(this.document.documentElement, {
            attributes: true,
            attributeFilter: ['class', 'style', 'data-theme'],
         });
         const schemeQuery = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
         const onScheme = () => renderer.refreshColors();
         schemeQuery?.addEventListener('change', onScheme);
         // A Manrope face that arrives later (another subset) changes the widths, so measure and lay out again.
         const onFontsLoaded = (event: Event) => {
            const faces = (event as FontFaceSetLoadEvent).fontfaces ?? [];
            if (faces.some((face) => face.family.replace(/["']/g, '').toLowerCase() === 'manrope')) {
               this.measureCache.clear();
               untracked(() => this.fontsVersion.update((version) => version + 1));
               renderer.requestDraw();
            }
         };
         this.document.fonts?.addEventListener('loadingdone', onFontsLoaded);
         untracked(() => {
            // Starts in the remembered mode without cross-fading into it.
            renderer.setMode(this.mode(), { duration: 0, linear: false });
            this.renderer.set(renderer);
         });
         onCleanup(() => {
            themeObserver.disconnect();
            schemeQuery?.removeEventListener('change', onScheme);
            this.document.fonts?.removeEventListener('loadingdone', onFontsLoaded);
            renderer.destroy();
            this.renderer.set(null);
         });
      });

      effect(() => {
         const renderer = this.renderer();
         const layout = this.cloud();
         if (renderer) {
            untracked(() =>
               renderer.setCloud(layout, layout ? parseViewBox(layout.viewBox) : null, this.motion()),
            );
         }
      });
      effect(() => {
         const renderer = this.renderer();
         const words = this.words();
         if (renderer) {
            untracked(() => renderer.setChart(words, this.motion()));
         }
      });
      effect(() => {
         this.renderer()?.setHighlight(this.matchingWords(), this.hasQuery());
      });
      effect(() => {
         const renderer = this.renderer();
         const mode = this.mode();
         if (renderer) {
            untracked(() => {
               renderer.setMode(mode, this.motion());
               this.clearHover();
            });
         }
      });
   }

   public onQuery(value: string) {
      this.query.set(value);
   }

   public setMode(mode: WordCloudMode) {
      this.mode.set(mode);
      try {
         this.document.defaultView?.localStorage.setItem(MODE_STORAGE_KEY, mode);
      } catch {
         // Not remembered when storage is blocked.
      }
   }

   public onPointerMove(event: PointerEvent) {
      const renderer = this.renderer();
      // The canvas sits at the stage's top left corner, so its offsets are the stage's; nothing is read from layout.
      if (!renderer || event.target !== this.canvas()?.nativeElement) {
         return;
      }
      const hit = renderer.hitTest(event.offsetX, event.offsetY);
      if (hit?.word !== this.hovered()?.word) {
         renderer.setHover(hit?.word ?? null);
         this.hovered.set(hit);
      }
   }

   public clearHover() {
      this.renderer()?.setHover(null);
      this.hovered.set(null);
   }

   private motion(): WordCloudMotion {
      return { duration: this.reducedMotion ? 0 : this.moveMs(), linear: this.linearMotion() };
   }

   private createMeasureContext() {
      const context = this.document.createElement('canvas').getContext('2d');
      if (context) {
         context.font = `${FONT_WEIGHT} ${MEASURE_FONT_SIZE}px ${FONT_FAMILY}`;
      }
      return context;
   }

   private loadFont(): Promise<unknown> {
      // A canvas draws with a fallback font if Manrope is not loaded yet, and does not redraw when it arrives. The
      // sample text pulls in both of Fontsource's subsets: latin, and latin-ext for ő and ű.
      const fonts = this.document.fonts;
      if (!fonts) {
         return Promise.resolve();
      }
      return Promise.all(
         [FONT_WEIGHT, WORD_CLOUD_BOLD_WEIGHT].map((weight) =>
            fonts.load(`${weight} ${MEASURE_FONT_SIZE}px ${FONT_FAMILY}`, FONT_SAMPLE_TEXT).catch(() => undefined),
         ),
      );
   }

   /** Width in `em`; cached, as the layout and the hit tests ask for the same words again and again. */
   private measureText(text: string): number {
      let width = this.measureCache.get(text);
      if (width === undefined) {
         const measured = this.measureContext?.measureText(text).width ?? text.length * MEASURE_FONT_SIZE * 0.5;
         width = measured / MEASURE_FONT_SIZE;
         this.measureCache.set(text, width);
      }
      return width;
   }
}
