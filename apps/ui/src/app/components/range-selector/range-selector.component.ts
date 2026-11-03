import {
   Component,
   DestroyRef,
   TemplateRef,
   computed,
   effect,
   inject,
   input,
   output,
   signal,
   untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { Subject } from 'rxjs';
import { debounceTime, filter, map } from 'rxjs/operators';

export type RangeSelectorState = 'STABLE' | 'DIRTY';

export interface IRangeSelectorStableContext {
   $implicit: number;
}

export interface IRangeSelectorDirtyContext {
   $implicit: number;
}

@Component({
   selector: 'regor-range-selector',
   template: `
      <div class="rs-track">
         <input
            type="range"
            [disabled]="disabled()"
            [min]="min()"
            [max]="max()"
            [value]="dirtyValue()"
            [step]="step()"
            [style.--fill-pct]="fillPct()"
            [attr.aria-label]="ariaLabel() || null"
            [attr.aria-labelledby]="
               !ariaLabel() && (textTemplateStable() || textTemplateDirty()) ? 'rs-label' : null
            "
            (input)="onInput($event)"
            (change)="onChange($event)"
         />
      </div>

      @if (!isDirty() && textTemplateStable(); as tmpl) {
         <div class="rs-label" id="rs-label">
            <ng-container [ngTemplateOutlet]="tmpl" [ngTemplateOutletContext]="{ $implicit: value() }" />
         </div>
      }
      @if (isDirty() && textTemplateDirty(); as tmpl) {
         <div class="rs-label" id="rs-label">
            <ng-container [ngTemplateOutlet]="tmpl" [ngTemplateOutletContext]="{ $implicit: dirtyValue() }" />
         </div>
      }
   `,
   styleUrls: ['./range-selector.component.scss'],
   imports: [NgTemplateOutlet],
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
   readonly textTemplateStable = input<TemplateRef<IRangeSelectorStableContext>>();
   readonly textTemplateDirty = input<TemplateRef<IRangeSelectorDirtyContext>>();

   readonly valueChange = output<number>();
   readonly rangeChanged = output<number>();
   readonly rangeChangedDirty = output<number>();
   readonly stateChange = output<RangeSelectorState>();

   readonly dirtyValue = signal(0);
   readonly isDirty = computed(() => this.dirtyValue() !== this.value());
   readonly fillPct = computed(() => {
      const v = this.dirtyValue();
      const range = this.max() - this.min();
      return `${range > 0 ? ((v - this.min()) / range) * 100 : 0}%`;
   });

   private readonly rangeInput$ = new Subject<string>();

   constructor() {
      const destroyRef = inject(DestroyRef);

      // Keep dirtyValue in sync with external value changes and emit rangeChanged.
      effect(() => {
         const v = this.value();
         untracked(() => {
            this.dirtyValue.set(v);
            this.rangeChanged.emit(v);
         });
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
      this.rangeInput$.next((event.target as HTMLInputElement).value);
   }

   // With commitOnRelease, the value is only committed when the drag ends.
   onChange(event: Event): void {
      if (this.commitOnRelease()) {
         this.commit(Number((event.target as HTMLInputElement).value));
      } else {
         this.onInput(event);
      }
   }

   private commit(v: number): void {
      this.valueChange.emit(v);
      this.stateChange.emit('STABLE');
      this.rangeChanged.emit(v);
   }
}
