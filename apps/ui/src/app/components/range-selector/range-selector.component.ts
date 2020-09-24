import { Component, EventEmitter, Input, OnInit, Output, TemplateRef } from '@angular/core';
import { Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { Mixin } from 'ts-mixer';

import { WithDispose } from './../../mixins/with-dispose';

@Component({
   selector: 'regor-range-selector',
   templateUrl: './range-selector.component.html',
   styleUrls: ['./range-selector.component.scss'],
})
export class RangeSelectorComponent extends Mixin(WithDispose) implements OnInit {
   @Input()
   public value: number;
   @Output()
   public valueChange = new EventEmitter<number>();
   @Input()
   public state: RangeSelectorState = 'STABLE';
   @Output()
   public stateChange = new EventEmitter<RangeSelectorState>();
   @Input()
   public dirtyValue: number;
   @Input()
   public step = 1;
   @Input()
   public min = 1;
   @Input()
   public max = 100;
   @Input()
   public throttling = 250;

   @Output()
   public rangeChanged = new EventEmitter<number>();
   @Output()
   public rangeChangedDirty = new EventEmitter<number>();

   @Input()
   public textTemplateStable: TemplateRef<IRangeSelectorStableContext>;
   @Input()
   public textTemplateDirty: TemplateRef<IRangeSelectorDirtyContext>;

   public rangeChanged$ = new Subject<number>();

   public ngOnInit(): void {
      this.dirtyValue = this.value;
      this.rangeChanged.emit(this.value);
      this.rangeChanged$.pipe(debounceTime(250), this.addAsDisposable()).subscribe((value) => {
         this.value = this.dirtyValue = value;
         this.valueChange.emit(value);
         this.stateChange.emit('STABLE');
         this.rangeChanged.emit(value);
      });
      this.rangeChanged$.pipe(this.addAsDisposable()).subscribe((value) => {
         this.dirtyValue = value;
         this.stateChange.emit('DIRTY');
         this.rangeChangedDirty.emit(value);
      });
   }
}

export type RangeSelectorState = 'STABLE' | 'DIRTY';

export interface IRangeSelectorStableContext {
   value: number;
}
export interface IRangeSelectorDirtyContext {
   dirtyValue: number;
}
