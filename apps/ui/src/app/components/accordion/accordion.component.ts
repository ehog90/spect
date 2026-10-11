import { Component, Input, OnInit, input } from '@angular/core';
import { accordionAnimations } from '@constants/animations';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

@Component({
   selector: 'regor-accordion',
   template: `
      <div class="card bg-dark mb-4">
         <div class="card-header" (click)="expanded = !expanded" [class.collapsed]="!expandedAndNotAnimating">
            <div class="mb-0 text-primary">
               <h5 class="title">
                  <ng-content select="[accordion-title]" />
               </h5>
            </div>
            <span class="text-primary chevron" [@chevronDir]="expanded ? 'expanded' : 'collapsed'">
               <fa-icon [icon]="['fas', 'chevron-up']" />
            </span>
         </div>
         <div
            [@visibility]="expanded ? 'expanded' : 'collapsed'"
            (@visibility.start)="onToggleAnimationStart()"
            (@visibility.done)="onToggleAnimationDone()"
            style="overflow: hidden"
         >
            <div class="card-body" [class.text-primary]="isTextPrimary()">
               <ng-content select="[accordion-content]" />
            </div>
            @if (footer() === 'collapsable') {
               <div class="card-footer text-muted">
                  <ng-content select="[accordion-footer]" />
               </div>
            }
         </div>
         @if (footer() === 'fixed') {
            <div class="card-footer text-muted">
               <ng-content select="regor-accordion-footer-fixed" />
            </div>
         }
      </div>
   `,
   styleUrls: ['./accordion.component.scss'],
   animations: accordionAnimations(200),
   imports: [FaIconComponent],
})
export class AccordionComponent implements OnInit {
   // #region Properties (6)

   @Input() public expanded = false;
   public expandedAndNotAnimating = false;
   public readonly footer = input<'none' | 'fixed' | 'collapsable'>('collapsable');
   public readonly icon = input<string>(undefined);
   public readonly isTextPrimary = input(false);
   public readonly title = input<string>(undefined);

   // #endregion Properties (6)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public ngOnInit() {}

   public onToggleAnimationDone() {
      this.expandedAndNotAnimating = this.expanded;
   }

   public onToggleAnimationStart() {
      this.expandedAndNotAnimating = this.expanded;
   }

   // #endregion Public Methods (3)
}
