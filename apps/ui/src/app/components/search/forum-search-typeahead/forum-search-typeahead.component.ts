import { Component, EventEmitter, Input, OnInit, Output, inject } from '@angular/core';
import deburr from 'lodash/deburr';
import { TypeaheadMatch, TypeaheadModule } from 'ngx-bootstrap/typeahead';
import { Observable } from 'rxjs';
import { map, mergeMap } from 'rxjs/operators';

import { IWatchedForum } from './../../../interfaces';
import { EssentialDataService } from './../../../services/data/essential-data.service';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { FormsModule } from '@angular/forms';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';

@Component({
   selector: 'regor-forum-search-typeahead',
   template: `
      <div
         class="input-group spect-input"
         [class.input-group-md]="sizeClass === 'md'"
         [class.input-group-lg]="sizeClass === 'lg'"
      >
         <span class="input-group-text">
            @if (!loading && !noResult) {
               <fa-icon icon="globe"></fa-icon>
            }
            @if (noResult) {
               <fa-icon icon="frown"></fa-icon>
            }
            @if (loading) {
               <fa-icon [icon]="['fas', 'spinner']" animation="spin"></fa-icon>
            }
         </span>
         <input
            type="search"
            [typeaheadAsync]="true"
            [isAnimated]="true"
            [typeahead]="forumDataSource"
            [typeaheadOptionsLimit]="10"
            [typeaheadWaitMs]="500"
            (typeaheadLoading)="changeTypeaheadLoading($event)"
            (typeaheadNoResults)="typeaheadNoResults($event)"
            (typeaheadOnSelect)="typeaheadOnSelect($event)"
            [typeaheadItemTemplate]="forumTemplate"
            class="form-control empty spect-input"
            [(ngModel)]="keyword"
            [placeholder]="placeholder"
         />
         @if (showDismissButton) {
            <span class="input-group-text">
               <fa-icon icon="times" (click)="dismiss.next(false)"></fa-icon>
            </span>
         }
         @if (showAllForumsButton) {
            <span class="input-group-text" (click)="allForumSelected.next(null)"> Összes </span>
         }
      </div>
      <ng-template #forumTemplate let-model="item" let-index="index">
         <div class="d-flex align-items-center">
            <div class="me-2">
               <regor-forum-glyph
                  [showFallback]="false"
                  [forumId]="model.disqusID"
                  [visualData]="model?.visualData"
               >
               </regor-forum-glyph>
            </div>
            <div>
               {{ model.name }} ({{ model.disqusID }})
               @if (model.deactivated) {
                  <span class="me-2">
                     <fa-icon [icon]="['fas', 'skull-crossbones']" class="me-1"></fa-icon>
                  </span>
               }
            </div>
         </div>
      </ng-template>
   `,
   styleUrls: ['./forum-search-typeahead.component.scss'],
   standalone: true,
   imports: [FaIconComponent, FormsModule, TypeaheadModule, ForumGlyphComponent],
})
export class ForumSearchTypeaheadComponent implements OnInit {
   private eds = inject(EssentialDataService);

   // #region Properties (10)

   public asyncSelected: string;
   @Output() public dismiss = new EventEmitter();
   public forumDataSource: Observable<IWatchedForum[]>;
   @Output() public forumSelected = new EventEmitter<IWatchedForum>();
   @Output() public allForumSelected = new EventEmitter();
   public keyword = '';
   public loading = false;
   public noResult = false;
   @Input() public placeholder = 'Fórum keresése';
   @Input() public showDismissButton = false;
   @Input() public showAllForumsButton = false;
   @Input() public sizeClass: 'md' | 'lg' = 'lg';

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (10)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get deburredKeyword(): string {
      return deburr(this.keyword.toLocaleLowerCase());
   }

   // #endregion Public Accessors (1)

   // #region Public Methods (4)

   public changeTypeaheadLoading(loading: boolean): void {
      this.loading = loading;
      this.noResult = false;
   }

   public ngOnInit() {
      this.forumDataSource = new Observable((observer: any) => {
         observer.next(this.keyword);
      }).pipe(
         mergeMap(() => this.eds.getEssentialData()),
         map((ed) => ed.watchedForums.filter((x) => this.filterForum(x, this.deburredKeyword))),
      );
   }

   public typeaheadNoResults(noResult: boolean): void {
      this.noResult = noResult;
   }

   public typeaheadOnSelect(e: TypeaheadMatch): void {
      this.forumSelected.emit(e.item);
      this.keyword = '';
   }

   // #endregion Public Methods (4)

   // #region Private Methods (1)

   private filterForum(forum: IWatchedForum, keyword: string) {
      return deburr(forum.name.toLocaleLowerCase()).indexOf(keyword) > -1;
   }

   // #endregion Private Methods (1)
}
