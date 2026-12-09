import {
   Component,
   DestroyRef,
   ElementRef,
   afterNextRender,
   computed,
   effect,
   inject,
   input,
   output,
   signal,
   viewChild,
} from '@angular/core';
import { format } from 'date-fns/format';

export type HeatmapCondensedCell = {
   day: number;
   hour: number;
   count: number;
   color: string;
};

export type HeatmapCondensedPosition = {
   day: number;
   hour: number;
};

export type HeatmapCondensedDaylight = {
   // Hours since the local midnight of the day, 0 to 24.
   rise: number;
   set: number;
   label: string;
};

const HOURS = 24;
const GAP_MIN_CELL_PX = 6;

@Component({
   selector: 'regor-heatmap-condensed',
   template: `
      <div class="hc-stage" #stage>
         <canvas
            #canvas
            class="hc-canvas"
            tabindex="0"
            role="img"
            [attr.aria-label]="ariaLabel()"
            (pointerdown)="onPointerDown($event)"
            (pointermove)="onPointerMove($event)"
            (pointerup)="onPointerUp($event)"
            (pointerleave)="onPointerLeave($event)"
            (keydown)="onKeyDown($event)"
         ></canvas>
      </div>
      <div class="hc-readout" [attr.aria-live]="announce() ? 'polite' : 'off'">
         @if (info(); as cell) {
            <span class="hc-dot" [style.background-color]="cell.color"></span>
            <span class="hc-when">{{ cell.when }}</span>
            @if (cell.sun) {
               <span class="hc-sun">{{ cell.sun }}</span>
            }
            <span class="hc-value"
               ><strong>{{ cell.count }}</strong> komment</span
            >
         } @else {
            <span class="hc-hint">Vidd fölé az egeret vagy érintsd meg a részletekhez</span>
            <span class="hc-range">{{ rangeLabel() }}</span>
         }
      </div>
   `,
   styleUrl: './heatmap-condensed.component.scss',
})
export class HeatmapCondensedComponent {
   private readonly destroyRef = inject(DestroyRef);

   public readonly cells = input<HeatmapCondensedCell[]>([]);
   public readonly days = input<Date[]>([]);
   // Per day; empty or null entries draw no daylight.
   public readonly daylight = input<(HeatmapCondensedDaylight | null)[]>([]);

   public readonly cellClick = output<HeatmapCondensedPosition>();

   protected readonly selected = signal<HeatmapCondensedPosition | null>(null);
   protected readonly announce = signal(false);

   private readonly stage = viewChild.required<ElementRef<HTMLDivElement>>('stage');
   private readonly canvas = viewChild.required<ElementRef<HTMLCanvasElement>>('canvas');
   private readonly size = signal({ width: 0, height: 0 });
   private gestureStart: string | null = null;

   private readonly cellMap = computed(() => {
      const map = new Map<string, HeatmapCondensedCell>();
      for (const cell of this.cells()) {
         map.set(this.keyOf(cell), cell);
      }
      return map;
   });

   protected readonly rangeLabel = computed(() => {
      const days = this.days();
      return days.length
         ? `${format(days[0], 'yyyy.MM.dd')} – ${format(days[days.length - 1], 'yyyy.MM.dd')}`
         : '';
   });

   protected readonly ariaLabel = computed(
      () =>
         `Összesített hőtérkép, ${this.days().length} nap: ${this.rangeLabel()}. Nyílbillentyűkkel böngészhető.`,
   );

   protected readonly info = computed(() => {
      const position = this.selected();
      const day = position ? this.days()[position.day] : null;
      if (!position || !day) {
         return null;
      }
      const cell = this.cellMap().get(this.keyOf(position));
      const time = new Date(day);
      time.setHours(position.hour, 0, 0, 0);
      return {
         count: cell?.count ?? 0,
         color: cell?.color ?? 'transparent',
         when: format(time, 'yyyy.MM.dd HH:00'),
         sun: this.daylight()[position.day]?.label ?? null,
      };
   });

   constructor() {
      afterNextRender(() => {
         const observer = new ResizeObserver(([entry]) => {
            const { width, height } = entry.contentRect;
            this.size.set({ width, height });
         });
         observer.observe(this.stage().nativeElement);
         this.destroyRef.onDestroy(() => observer.disconnect());
      });

      effect(() => this.draw());
   }

   protected onPointerDown(event: PointerEvent) {
      this.announce.set(false);
      const current = this.selected();
      this.gestureStart = current ? this.keyOf(current) : null;
      if (event.pointerType !== 'mouse') {
         this.selectAt(event);
      }
   }

   protected onPointerMove(event: PointerEvent) {
      if (event.pointerType === 'mouse' || event.buttons) {
         this.selectAt(event);
      }
   }

   protected onPointerUp(event: PointerEvent) {
      const position = this.locate(event);
      if (!position) {
         return;
      }
      // A mouse click opens the cell; on touch the first tap only reveals the count and a repeated tap opens it.
      const opens = event.pointerType === 'mouse' || this.gestureStart === this.keyOf(position);
      if (opens && this.cellMap().has(this.keyOf(position))) {
         this.cellClick.emit(position);
      }
   }

   protected onPointerLeave(event: PointerEvent) {
      if (event.pointerType === 'mouse') {
         this.selected.set(null);
      }
   }

   protected onKeyDown(event: KeyboardEvent) {
      const days = this.days().length;
      const current = this.selected();
      const steps: Record<string, [number, number]> = {
         ArrowLeft: [-1, 0],
         ArrowRight: [1, 0],
         ArrowUp: [0, -1],
         ArrowDown: [0, 1],
      };

      if (event.key === 'Escape') {
         this.selected.set(null);
      } else if ((event.key === 'Enter' || event.key === ' ') && current) {
         event.preventDefault();
         if (this.cellMap().has(this.keyOf(current))) {
            this.cellClick.emit(current);
         }
      } else if (steps[event.key] && days) {
         event.preventDefault();
         this.announce.set(true);
         const [dx, dy] = steps[event.key];
         // The first key press only picks a starting cell.
         const from = current ?? { day: days - 1, hour: 12 };
         this.selected.set({
            day: Math.min(days - 1, Math.max(0, from.day + (current ? dx : 0))),
            hour: Math.min(HOURS - 1, Math.max(0, from.hour + (current ? dy : 0))),
         });
      }
   }

   private selectAt(event: PointerEvent) {
      const position = this.locate(event);
      if (position) {
         this.selected.set(position);
      }
   }

   private locate(event: PointerEvent): HeatmapCondensedPosition | null {
      const rect = this.canvas().nativeElement.getBoundingClientRect();
      const days = this.days().length;
      if (!days || !rect.width || !rect.height) {
         return null;
      }
      const clamp = (value: number, max: number) => Math.min(max, Math.max(0, Math.floor(value)));
      return {
         day: clamp(((event.clientX - rect.left) / rect.width) * days, days - 1),
         hour: clamp(((event.clientY - rect.top) / rect.height) * HOURS, HOURS - 1),
      };
   }

   private keyOf(position: HeatmapCondensedPosition): string {
      return `${position.day}-${position.hour}`;
   }

   private draw() {
      const { width, height } = this.size();
      const days = this.days();
      const daylight = this.daylight();
      const cells = this.cells();
      const selected = this.selected();
      const canvas = this.canvas().nativeElement;
      const context = canvas.getContext('2d');
      if (!context || !width || !height || !days.length) {
         return;
      }

      const ratio = window.devicePixelRatio || 1;
      const pixelWidth = Math.round(width * ratio);
      const pixelHeight = Math.round(height * ratio);
      if (canvas.width !== pixelWidth || canvas.height !== pixelHeight) {
         canvas.width = pixelWidth;
         canvas.height = pixelHeight;
      }

      const columnWidth = pixelWidth / days.length;
      const rowHeight = pixelHeight / HOURS;
      const left = (day: number) => Math.round(day * columnWidth);
      const top = (hour: number) => Math.round(hour * rowHeight);
      const line = Math.max(1, Math.round(ratio));
      const ink = getComputedStyle(canvas).color;

      context.clearRect(0, 0, pixelWidth, pixelHeight);

      // The business hours band (8h to 16h), like the full view.
      context.globalAlpha = 0.06;
      context.fillStyle = ink;
      context.fillRect(0, top(8), pixelWidth, top(17) - top(8));

      context.globalAlpha = 0.2;
      context.fillStyle = '#000';
      days.forEach((day, index) => {
         if (day.getDay() === 0 || day.getDay() === 6) {
            context.fillRect(left(index), 0, left(index + 1) - left(index), pixelHeight);
         }
      });

      context.fillStyle = ink;
      for (const hour of [6, 12, 18]) {
         context.fillRect(0, top(hour), pixelWidth, line);
      }

      // Daylight like in the full view: a tint between sunrise and sunset, thin lines at both. It follows the
      // avatar colour (--hm-accent) and falls back to the primary colour.
      const sun = getComputedStyle(canvas).getPropertyValue('--hm-accent').trim() || ink;
      daylight.forEach((day, index) => {
         if (!day) {
            return;
         }
         const x = left(index);
         const columnPixels = Math.max(1, left(index + 1) - x);
         const rise = Math.round(day.rise * rowHeight);
         const set = Math.round(day.set * rowHeight);
         context.fillStyle = sun;
         context.globalAlpha = 0.2;
         context.fillRect(x, rise, columnPixels, set - rise);
         context.globalAlpha = 0.6;
         context.fillRect(x, rise, columnPixels, line);
         context.fillRect(x, set, columnPixels, line);
      });

      context.globalAlpha = 1;
      const gapX = columnWidth / ratio >= GAP_MIN_CELL_PX ? line : 0;
      const gapY = rowHeight / ratio >= GAP_MIN_CELL_PX ? line : 0;
      for (const cell of cells) {
         context.fillStyle = cell.color;
         context.fillRect(
            left(cell.day),
            top(cell.hour),
            Math.max(1, left(cell.day + 1) - left(cell.day) - gapX),
            Math.max(1, top(cell.hour + 1) - top(cell.hour) - gapY),
         );
      }

      if (selected) {
         const x = left(selected.day);
         const y = top(selected.hour);
         const columnPixels = Math.max(line, left(selected.day + 1) - x);
         context.fillStyle = '#fff';
         context.globalAlpha = 0.16;
         context.fillRect(x, 0, columnPixels, pixelHeight);
         context.globalAlpha = 0.95;
         context.strokeStyle = '#fff';
         context.lineWidth = line * 1.5;
         context.strokeRect(x - line, y, columnPixels + line * 2, Math.max(line, top(selected.hour + 1) - y));
         context.globalAlpha = 1;
      }
   }
}
