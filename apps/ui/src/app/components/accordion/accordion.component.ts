import { Component, Input, OnInit, input, ChangeDetectionStrategy } from '@angular/core';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

@Component({
   selector: 'regor-accordion',
   template: `
      <div class="card bg-dark mb-4">
         <div class="card-header" (click)="expanded = !expanded" [class.collapsed]="!expanded">
            <div class="mb-0 text-primary">
               <h5 class="title">
                  <ng-content select="[accordion-title]" />
               </h5>
            </div>
            <span class="text-primary chevron chevron-flip" [class.chevron-flip-collapsed]="!expanded">
               <fa-icon [icon]="['fas', 'chevron-up']" />
            </span>
         </div>
         <div class="collapsible" [class.collapsible-closed]="!expanded">
            <div class="collapsible-inner">
               <div class="card-body" [class.text-primary]="isTextPrimary()">
                  <ng-content select="[accordion-content]" />
               </div>
               @if (footer() === 'collapsable') {
                  <div class="card-footer text-muted">
                     <ng-content select="[accordion-footer]" />
                  </div>
               }
            </div>
         </div>
         @if (footer() === 'fixed') {
            <div class="card-footer text-muted">
               <ng-content select="regor-accordion-footer-fixed" />
            </div>
         }
      </div>
   `,
   styleUrls: ['./accordion.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [FaIconComponent],
})
export class AccordionComponent implements OnInit {
   // #region Properties (5)

   @Input() public expanded = false;
   public readonly footer = input<'none' | 'fixed' | 'collapsable'>('collapsable');
   public readonly icon = input<string>(undefined);
   public readonly isTextPrimary = input(false);
   public readonly title = input<string>(undefined);

   // #endregion Properties (5)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit() {}

   // #endregion Public Methods (1)
}
