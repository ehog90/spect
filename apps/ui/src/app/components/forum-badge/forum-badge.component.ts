import { inject, output, input, ChangeDetectionStrategy } from '@angular/core';
import { Component, OnInit } from '@angular/core';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { EssentialDataService } from '@services/data/essential-data.service';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';
import { ParenthesisPipe } from '../../pipes/parenthesis.pipe';
@UntilDestroy()
@Component({
   selector: 'regor-forum-badge',
   template: `
      <span class="chip" [class.chip-compact]="compact()">
         @if (!forumName) {
            <fa-icon [icon]="['fas', 'spinner']" animation="spin" class="chip-spinner" />
         } @else {
            @if (!compact()) {
               <regor-forum-glyph [showFallback]="false" [forumId]="forumId()" class="chip-glyph" />
            }
            <span class="chip-text"> {{ forumName }} {{ textToAppend() | parenthesis }}</span>
            @if (!hideActions()) {
               <button type="button" class="chip-remove" (click)="remove.emit()" aria-label="Eltávolítás">
                  <fa-icon [icon]="['fas', 'trash']" />
               </button>
            }
         }
      </span>
   `,
   styleUrls: ['./forum-badge.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [FaIconComponent, ForumGlyphComponent, ParenthesisPipe],
})
export class ForumBadgeComponent implements OnInit {
   essentialDataService = inject(EssentialDataService);

   // #region Properties (3)

   public readonly forumId = input<string>(undefined);
   public forumName: string;
   public readonly hideActions = input(false);
   public readonly compact = input(false);
   public readonly textToAppend = input<number | string>('');
   // #endregion Public Methods (1)
   public remove = output();

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (1)

   public ngOnInit(): void {
      this.essentialDataService
         .getForumInfo(this.forumId())
         .pipe(untilDestroyed(this))
         .subscribe((forumInfo) => (this.forumName = forumInfo.name));
   }

   // #endregion Public Methods (1)
}
