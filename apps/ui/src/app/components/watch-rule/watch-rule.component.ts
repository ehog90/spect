import { Component, ElementRef, ViewChild } from '@angular/core';
import { IWatchRule } from '@app/interfaces';
import { from, toArray } from 'ix/iterable';
import { distinct, filter, orderBy } from 'ix/iterable/operators';
import { BsModalRef } from 'ngx-bootstrap/modal';
import { Subject } from 'rxjs';

import { WatchRuleDataService } from './../../services/data/watch-rule-data.service';

@Component({
   selector: 'regor-watch-rule',
   templateUrl: './watch-rule.component.html',
   styleUrls: ['./watch-rule.component.scss'],
})
export class WatchRuleComponent {
   // #region Properties (10)

   @ViewChild('ignoreRuleInput', { static: true })
   public ignoreRuleInput: ElementRef;
   public ignoredKeywords: string[] = [];
   public ignoredKeywordsSubject = new Subject<string>();
   public isInEditMode = false;
   public matchKeywords: string[] = [];
   public matchKeywordsSubject = new Subject<string>();
   @ViewChild('matchRuleInput', { static: true })
   public matchRuleInput: ElementRef;
   public name = '';
   public saveComments = true;
   public savedSubject = new Subject<boolean>();

   // #endregion Properties (10)

   // #region Constructors (1)

   constructor(public modalRef: BsModalRef, private watchRuleDataService: WatchRuleDataService) {
      this.matchKeywordsSubject.subscribe((value) => this.addMatchKeyword(value));
      this.ignoredKeywordsSubject.subscribe((value) => this.addIgnoreKeyword(value));
   }

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get isValid(): boolean {
      return this.name != null && (this.ignoredKeywords.length > 0 || this.matchKeywords.length > 0);
   }

   // #endregion Public Accessors (1)

   // #region Public Methods (3)

   public removeIgnoreKeyword(kw: string) {
      this.ignoredKeywords = from(this.ignoredKeywords)
         .pipe(filter((x) => x !== kw))
         .pipe(toArray);
   }

   public removeMatchKeyword(kw: string) {
      this.matchKeywords = from(this.matchKeywords)
         .pipe(filter((x) => x !== kw))
         .pipe(toArray);
   }

   public saveRule() {
      const watchRule: IWatchRule = {
         slug: null,
         saveComments: this.saveComments,
         name: this.name,
         ignoreRules: this.ignoredKeywords,
         matchRules: this.matchKeywords,
      };
      this.watchRuleDataService.addOrUpdateWatchRule(watchRule).subscribe((x) => {
         this.modalRef.hide();
         this.savedSubject.next(true);
      });
   }

   // #endregion Public Methods (3)

   // #region Private Methods (2)

   private addIgnoreKeyword(value: string) {
      if (value && value.length > 1) {
         if (value[value.length - 1] === ',') {
            const toInsert = value.substr(0, value.length - 1).toLowerCase();
            this.ignoredKeywords.push(toInsert);
            this.ignoredKeywords = from(this.ignoredKeywords)
               .pipe(
                  distinct(),
                  orderBy((x) => x)
               )
               .pipe(toArray);

            this.ignoreRuleInput.nativeElement.reputation = '';
            this.matchKeywords = from(this.matchKeywords)
               .pipe(filter((x) => x !== toInsert))
               .pipe(toArray);
         }
      }
   }

   private addMatchKeyword(value: string) {
      if (value && value.length > 1) {
         if (value[value.length - 1] === ',') {
            const toInsert = value.substr(0, value.length - 1).toLowerCase();
            this.matchKeywords.push(toInsert);
            this.matchKeywords = from(this.matchKeywords)
               .pipe(
                  distinct(),
                  orderBy((x) => x)
               )
               .pipe(toArray);
            this.matchRuleInput.nativeElement.reputation = '';
            this.ignoredKeywords = from(this.ignoredKeywords)
               .pipe(filter((x) => x !== toInsert))
               .pipe(toArray);
         }
      }
   }

   // #endregion Private Methods (2)
}
