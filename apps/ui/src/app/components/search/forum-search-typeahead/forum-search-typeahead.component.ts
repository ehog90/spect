import { Component, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';

import { Observable } from 'rxjs';

import { IWatchedForum } from '../../../interfaces';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { EssentialDataService } from './../../../services/data/essential-data.service';
import deburr from 'lodash/deburr';
import { TypeaheadMatch, TypeaheadModule } from 'ngx-bootstrap/typeahead';
import { map, mergeMap } from 'rxjs/operators';
import { Store } from '@ngxs/store';
import { SearchState } from '@app/store/search/search.state';
import { ToggleEnableInactiveForums } from '@app/store/search/search.actions';

@Component({
   selector: 'regor-forum-search-typeahead',
   template: `
      <div
         class="input-group spect-input"
         [class.input-group-md]="sizeClass() === 'md'"
         [class.input-group-lg]="sizeClass() === 'lg'"
      >
         <span class="input-group-text">
            @if (!loading() && !noResult()) {
               <fa-icon icon="globe" />
            }
            @if (noResult()) {
               <fa-icon icon="frown" />
            }
            @if (loading()) {
               <fa-icon [icon]="['fas', 'spinner']" animation="spin" />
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
            [placeholder]="placeholder()"
         />
         @if (showDismissButton()) {
            <span class="input-group-text">
               <fa-icon icon="times" (click)="onDismiss()" />
            </span>
         }
         @if (showAllForumsButton()) {
            <span class="input-group-text" (click)="onAllForumsSelected()"> Összes </span>
         }
         <span class="input-group-text" (click)="toggleInactiveForums()">
            <fa-icon [class.action-disabled]="!enableInactiveForums()" [icon]="['fas', 'skull-crossbones']" />
         </span>
      </div>
      <ng-template #forumTemplate let-model="item" let-index="index">
         <div class="d-flex align-items-center">
            <div class="me-2">
               <regor-forum-glyph
                  [showFallback]="false"
                  [forumId]="model.disqusID"
                  [visualData]="model?.visualData"
               />
            </div>
            <div>
               {{ model.name }} ({{ model.disqusID }})
               @if (model.deactivated) {
                  <span class="me-2">
                     <fa-icon [icon]="['fas', 'skull-crossbones']" class="me-1" />
                  </span>
               }
            </div>
         </div>
      </ng-template>
   `,
   styleUrls: ['./forum-search-typeahead.component.scss'],
   imports: [FaIconComponent, FormsModule, TypeaheadModule, ForumGlyphComponent],
})
export class ForumSearchTypeaheadComponent implements OnInit {
   private eds = inject(EssentialDataService);
   private store = inject(Store);

   public readonly allForumSelected = output();
   public readonly dismiss = output<boolean>();
   public forumDataSource: Observable<IWatchedForum[]>;
   public readonly forumSelected = output<IWatchedForum>();
   public readonly keyword = signal<string>('');
   public readonly enableInactiveForums = this.store.selectSignal(SearchState.getEnableInactiveForums);

   public loading = signal(false);
   public noResult = signal(false);
   public placeholder = input('Fórum keresése');
   public showAllForumsButton = input(false);
   public showDismissButton = input(false);
   public sizeClass = input<'md' | 'lg'>('lg');

   deburredKeyword = computed(() => deburr(this.keyword().toLocaleLowerCase()));

   public changeTypeaheadLoading(loading: boolean): void {
      this.loading.set(loading);
      this.noResult.set(false);
   }

   public ngOnInit() {
      this.forumDataSource = new Observable((observer: any) => {
         observer.next(this.keyword);
      }).pipe(
         mergeMap(() => this.eds.getEssentialData()),
         map((ed) =>
            ed.watchedForums.filter((x) =>
               this.filterForum(x, this.deburredKeyword(), this.enableInactiveForums()),
            ),
         ),
      );
   }

   public onAllForumsSelected() {
      this.allForumSelected.emit(null);
   }

   public toggleInactiveForums() {
      this.store.dispatch(new ToggleEnableInactiveForums(!this.enableInactiveForums()));
   }

   public onDismiss() {
      this.dismiss.emit(false);
   }

   public typeaheadNoResults(noResult: boolean): void {
      this.noResult.set(noResult);
   }

   public typeaheadOnSelect(e: TypeaheadMatch): void {
      this.forumSelected.emit(e.item);
      this.keyword.set('');
   }

   private filterForum(forum: IWatchedForum, keyword: string, inactives: boolean) {
      return (
         deburr(forum.name.toLocaleLowerCase()).indexOf(keyword) > -1 &&
         (inactives ? true : !forum.deactivated)
      );
   }
}
