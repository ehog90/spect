import {
   Component,
   DestroyRef,
   ElementRef,
   TemplateRef,
   afterRenderEffect,
   computed,
   effect,
   inject,
   input,
   output,
   signal,
   untracked,
   viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { Subject } from 'rxjs';
import { debounceTime, filter, map } from 'rxjs/operators';

export type RangeSelectorState = 'STABLE' | 'DIRTY';

export type RangeSelectorStableContext = {
   $implicit: number;
};

export type RangeSelectorDirtyContext = {
   $implicit: number;
};

let nextRangeSelectorId = 0;

@Component({
   selector: 'regor-range-selector',
   template: `
      <div class="rs-track">
         <!-- step, min and max must be bound before value: the browser rounds and clamps the value on assignment. -->
         <input
            #range
            type="range"
            [disabled]="disabled()"
            [step]="step()"
            [min]="min()"
            [max]="max()"
            [value]="dirtyValue()"
            [style.--rs-fill]="fillRatio()"
            [attr.aria-label]="ariaLabel() || null"
            [attr.aria-valuetext]="ariaValueText() || null"
            [attr.aria-labelledby]="
               !ariaLabel() && (textTemplateStable() || textTemplateDirty()) ? labelId : null
            "
            (pointerdown)="dragging = true"
            (input)="onInput($event)"
            (change)="onChange($event)"
         />
      </div>

      @if (!isDirty() && textTemplateStable(); as tmpl) {
         <div class="rs-label" [id]="labelId">
            <ng-container [ngTemplateOutlet]="tmpl" [ngTemplateOutletContext]="{ $implicit: value() }" />
         </div>
      }
      @if (isDirty() && textTemplateDirty(); as tmpl) {
         <div class="rs-label" [id]="labelId">
            <ng-container [ngTemplateOutlet]="tmpl" [ngTemplateOutletContext]="{ $implicit: dirtyValue() }" />
         </div>
      }
   `,
   styleUrls: ['./range-selector.component.scss'],
   imports: [NgTemplateOutlet],
   host: {
      '(window:pointerup)': 'dragging = false',
      '(window:pointercancel)': 'dragging = false',
   },
})
export class RangeSelectorComponent {
   readonly value = input.required<number>();
   readonly min = input(1);
   readonly max = input(100);
   readonly step = input(1);
   readonly disabled = input(false);
   readonly throttling = input(500);
   readonly commitOnRelease = input(false);
   readonly ariaLabel = input<string>();
   /** Spoken instead of the raw number, when the steps stand for something else. */
   readonly ariaValueText = input<string>();
   readonly textTemplateStable = input<TemplateRef<RangeSelectorStableContext>>();
   readonly textTemplateDirty = input<TemplateRef<RangeSelectorDirtyContext>>();

   readonly valueChange = output<number>();
   readonly rangeChanged = output<number>();
   readonly rangeChangedDirty = output<number>();
   readonly stateChange = output<RangeSelectorState>();

   readonly dirtyValue = signal(0);
   readonly isDirty = computed(() => this.dirtyValue() !== this.value());
   // 0 to 1, read back from the input itself so the fill always ends under the thumb, whatever the browser
   // did to the assigned value (step rounding, clamping to min and max).
   readonly fillRatio = signal(0);

   protected readonly labelId = `rs-label-${nextRangeSelectorId++}`;
   protected dragging = false;

   private readonly inputRef = viewChild.required<ElementRef<HTMLInputElement>>('range');
   private readonly rangeInput$ = new Subject<string>();

   constructor() {
      const destroyRef = inject(DestroyRef);

      // Keep dirtyValue in sync with external value changes and emit rangeChanged. While dragging, the value
      // coming back is an older commit and would pull the thumb away from the pointer.
      effect(() => {
         const v = this.value();
         untracked(() => {
            if (this.dragging) {
               return;
            }
            this.dirtyValue.set(v);
            this.rangeChanged.emit(v);
         });
      });

      afterRenderEffect(() => {
         this.dirtyValue();
         this.min();
         this.max();
         this.step();
         this.syncFill(this.inputRef().nativeElement);
      });

      this.rangeInput$.pipe(map(Number), takeUntilDestroyed(destroyRef)).subscribe((v) => {
         this.dirtyValue.set(v);
         this.stateChange.emit('DIRTY');
         this.rangeChangedDirty.emit(v);
      });

      this.rangeInput$
         .pipe(
            debounceTime(this.throttling()),
            filter(() => !this.commitOnRelease()),
            map(Number),
            takeUntilDestroyed(destroyRef),
         )
         .subscribe((v) => this.commit(v));
   }

   onInput(event: Event): void {
      const element = event.target as HTMLInputElement;
      this.syncFill(element);
      this.rangeInput$.next(element.value);
   }

   // With commitOnRelease, the value is only committed when the drag ends.
   onChange(event: Event): void {
      if (this.commitOnRelease()) {
         this.commit(Number((event.target as HTMLInputElement).value));
      } else {
         this.onInput(event);
      }
   }

   private syncFill(element: HTMLInputElement): void {
      const min = Number(element.min);
      const range = Number(element.max) - min;
      const ratio = range > 0 ? (element.valueAsNumber - min) / range : 0;
      this.fillRatio.set(Math.min(1, Math.max(0, Number.isFinite(ratio) ? ratio : 0)));
   }

   private commit(v: number): void {
      this.valueChange.emit(v);
      this.stateChange.emit('STABLE');
      this.rangeChanged.emit(v);
   }
}
