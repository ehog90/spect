import { EventEmitter, inject } from '@angular/core';
import { Component, Input, OnInit, Output } from '@angular/core';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { EssentialDataService } from '@services/data/essential-data.service';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';
import { ParenthesisPipe } from '../../pipes/parenthesis.pipe';
@UntilDestroy()
@Component({
   selector: 'regor-forum-badge',
   template: `
      <span
         class="badge rounded-pill bg-primary d-flex justify-content-center align-items-center mb-1 me-1 mb-md-2 me-md-2 p-2"
      >
         @if (!forumName) {
            <fa-icon [icon]="['fas', 'spinner']" animation="spin" class="lr-2 me-2"></fa-icon>
         } @else {
            <regor-forum-glyph
               [showFallback]="false"
               [forumId]="forumId"
               class="text-dark me-2"
            ></regor-forum-glyph>
            <span class="text-dark me-2"> {{ forumName }} {{ textToAppend | parenthesis }}</span>
            @if (!hideActions) {
               <span class="text-dark pointer" (click)="remove.emit()">
                  <fa-icon [icon]="['fas', 'trash']"></fa-icon>
               </span>
            }
         }
      </span>
   `,
   styleUrls: ['./forum-badge.component.scss'],
   standalone: true,
   imports: [FaIconComponent, ForumGlyphComponent, ParenthesisPipe],
})
export class ForumBadgeComponent implements OnInit {
   essentialDataService = inject(EssentialDataService);

   // #region Properties (3)

   @Input()
   public forumId: string;
   public forumName: string;
   @Input()
   public hideActions = false;
   @Input()
   public textToAppend: number | string = '';
   @Output()
   public remove = new EventEmitter();

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {
      this.essentialDataService
         .getForumInfo(this.forumId)
         .pipe(untilDestroyed(this))
         .subscribe((forumInfo) => (this.forumName = forumInfo.name));
   }

   // #endregion Public Methods (1)
}
