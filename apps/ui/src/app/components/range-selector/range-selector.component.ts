import { Component, Input, OnChanges, OnInit, TemplateRef, output } from '@angular/core';
import { Subject } from 'rxjs';
import { debounceTime, map } from 'rxjs/operators';
import { ComponentChanges } from './../../utils/component-change';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { NgTemplateOutlet } from '@angular/common';

@UntilDestroy()
@Component({
   selector: 'regor-range-selector',
   template: `
      <div class="mb-1 mb-md-2">
         <input
            type="range"
            #range
            [disabled]="disabled"
            [min]="min"
            [max]="max"
            [value]="value"
            [step]="step"
            (input)="rangeChanged$.next(range.value)"
            (change)="rangeChanged$.next(range.value)"
         />
      </div>

      @if (dirtyValue === value && textTemplateStable) {
         <div class="d-flex align-items-center mb-1 mt-1">
            <ng-container *ngTemplateOutlet="textTemplateStable; context: { $implicit: value }">
            </ng-container>
         </div>
      }
      @if (dirtyValue !== value && textTemplateDirty) {
         <div class="d-flex align-items-center mb-1 mt-1">
            <ng-container *ngTemplateOutlet="textTemplateDirty; context: { $implicit: dirtyValue }">
            </ng-container>
         </div>
      }
   `,
   styleUrls: ['./range-selector.component.scss'],
   standalone: true,
   imports: [NgTemplateOutlet],
})
export class RangeSelectorComponent implements OnInit, OnChanges {
   // #region Properties (15)

   @Input()
   public dirtyValue: number;
   @Input()
   public disabled = false;
   @Input()
   public max = 100;
   @Input()
   public min = 1;
   // #endregion Public Methods (2)
   public rangeChanged = output<number>();
   public rangeChanged$ = new Subject<string>();
   // #endregion Public Methods (2)
   public rangeChangedDirty = output<number>();
   @Input()
   public state: RangeSelectorState = 'STABLE';
   // #endregion Public Methods (2)
   public stateChange = output<RangeSelectorState>();
   @Input()
   public step = 1;
   @Input()
   public textTemplateDirty: TemplateRef<IRangeSelectorDirtyContext | any>;
   @Input()
   public textTemplateStable: TemplateRef<IRangeSelectorStableContext | any>;
   @Input()
   public throttling = 500;
   @Input()
   public value: number;
   // #endregion Public Methods (2)
   public valueChange = output<number>();

   // #endregion Properties (15)

   // #region Public Methods (2)

   public ngOnChanges(changes: ComponentChanges<RangeSelectorComponent>): void {
      if (changes?.value?.currentValue) {
         this.dirtyValue = changes.value.currentValue;
         this.rangeChanged.emit(changes.value.currentValue);
      }
   }

   public ngOnInit(): void {
      this.dirtyValue = this.value;
      this.rangeChanged.emit(this.value);
      this.rangeChanged$
         .pipe(debounceTime(this.throttling), map(Number), untilDestroyed(this))
         .subscribe((value) => {
            this.value = this.dirtyValue = value;
            this.valueChange.emit(value);
            this.stateChange.emit('STABLE');
            this.rangeChanged.emit(value);
         });
      this.rangeChanged$.pipe(map(Number), untilDestroyed(this)).subscribe((value) => {
         this.dirtyValue = value;
         this.stateChange.emit('DIRTY');
         this.rangeChangedDirty.emit(value);
      });
   }

   // #endregion Public Methods (2)
}

export type RangeSelectorState = 'STABLE' | 'DIRTY';

export interface IRangeSelectorStableContext {
   // #region Properties (1)

   $implicit: number;

   // #endregion Properties (1)
}

export interface IRangeSelectorDirtyContext {
   // #region Properties (1)

   $implicit: number;

   // #endregion Properties (1)
}
