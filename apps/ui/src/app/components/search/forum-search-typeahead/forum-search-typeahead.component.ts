import { Component, Input, OnInit, inject, output } from '@angular/core';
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
               <fa-icon icon="times" (click)="onDismiss()"></fa-icon>
            </span>
         }
         @if (showAllForumsButton) {
            <span class="input-group-text" (click)="onAllForumsSelected()"> Összes </span>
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
   // #region Properties (13)

   private eds = inject(EssentialDataService);

   public allForumSelected = output();
   public asyncSelected: string;
   public dismiss = output<boolean>();
   public forumDataSource: Observable<IWatchedForum[]>;
   public forumSelected = output<IWatchedForum>();
   public keyword = '';
   public loading = false;
   public noResult = false;
   @Input() public placeholder = 'Fórum keresése';
   @Input() public showAllForumsButton = false;
   @Input() public showDismissButton = false;
   @Input() public sizeClass: 'md' | 'lg' = 'lg';

   // #endregion Properties (13)

   // #region Public Getters And Setters (1)

   public get deburredKeyword(): string {
      return deburr(this.keyword.toLocaleLowerCase());
   }

   // #endregion Public Getters And Setters (1)

   // #region Public Methods (5)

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

   public onDismiss() {
      this.dismiss.emit(false);
   }

   public onAllForumsSelected() {
      this.allForumSelected.emit(null);
   }

   public typeaheadNoResults(noResult: boolean): void {
      this.noResult = noResult;
   }

   public typeaheadOnSelect(e: TypeaheadMatch): void {
      this.forumSelected.emit(e.item);
      this.keyword = '';
   }

   // #endregion Public Methods (5)

   // #region Private Methods (1)

   private filterForum(forum: IWatchedForum, keyword: string) {
      return deburr(forum.name.toLocaleLowerCase()).indexOf(keyword) > -1;
   }

   // #endregion Private Methods (1)
}
