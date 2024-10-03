import { Component, Input, OnInit } from '@angular/core';
import { accordionAnimations } from '@constants/animations';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

@Component({
   selector: 'regor-accordion',
   templateUrl: './accordion.component.html',
   styleUrls: ['./accordion.component.scss'],
   animations: accordionAnimations(200),
   standalone: true,
   imports: [FaIconComponent],
})
export class AccordionComponent implements OnInit {
   // #region Properties (6)

   @Input() public expanded = false;
   public expandedAndNotAnimating = false;
   @Input() public footer: 'none' | 'fixed' | 'collapsable' = 'collapsable';
   @Input() public icon: string;
   @Input() public isTextPrimary = false;
   @Input() public title: string;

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
