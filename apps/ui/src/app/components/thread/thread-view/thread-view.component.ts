import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { ChronologyView } from '@app/types/comment.type';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ThreadDataService } from '@services/data/thread-data.service';
import { Subscription } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { map } from 'rxjs/operators';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { LoadingDecoratorComponent } from '../../loading-decorator/loading-decorator.component';
import { CommentComponent } from '../../comment/comment.component';
import { NgTemplateOutlet } from '@angular/common';
@Component({
   selector: 'regor-thread-view',
   template: `
      @if (!streamMonitor().isActive) {
         <h2 class="text-primary">
            <b>
               <regor-forum-glyph class="mr-1" [forumId]="currentChronology().thread.forumId" />
            </b>
            {{ currentChronology().thread.cleanTitle }}
         </h2>
      }

      @if (streamMonitor().isActive) {
         <h2 class="text-primary">Thread: {{ threadId() }}</h2>
      }

      <regor-loading-decorator class="mt-2 mb-2" [streamMonitor]="streamMonitor()" />

      @if (!streamMonitor().isActive && currentChronology() !== null) {
         <div class="mt-1 md:mt-2">
            <ng-template #chronologyTree let-chronologies>
               @for (chronology of chronologies; track chronology) {
                  <div>
                     <regor-comment
                        [comment]="chronology.comment"
                        [showBtnChronology]="false"
                        [showHeader]="false"
                     />
                     @if (chronology.children.length > 0) {
                        <div class="thread-subpart border-l border-primary pl-2 lg:pl-4">
                           <ng-container
                              *ngTemplateOutlet="chronologyTree; context: { $implicit: chronology.children }"
                           />
                        </div>
                     }
                  </div>
               }
            </ng-template>
            <ng-container
               *ngTemplateOutlet="chronologyTree; context: { $implicit: currentChronology().chronology }"
            />
         </div>
      }
   `,
   styleUrls: ['./thread-view.component.scss'],
   imports: [ForumGlyphComponent, LoadingDecoratorComponent, CommentComponent, NgTemplateOutlet],
})
@UntilDestroy()
export class ThreadViewComponent implements OnInit {
   private activatedRoute = inject(ActivatedRoute);
   private threadDataService = inject(ThreadDataService);

   // #region Properties (3)

   public chronologyQuery: Subscription;
   public readonly currentChronology = signal<ChronologyView | null>(null);
   public streamMonitor = createMonitorSignal();
   public readonly threadId = signal<string>(undefined);

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Methods (3)

   public cleanChronology() {
      this.currentChronology.set(null);
   }

   public ngOnInit() {
      this.activatedRoute.queryParams
         .pipe(
            map((qp) => qp.threadId),
            untilDestroyed(this),
         )
         .subscribe((threadId) => {
            if (threadId) {
               this.threadId.set(threadId);
               this.showThreadChronology(threadId);
            } else {
               this.cleanChronology();
            }
         });
   }

   public showThreadChronology(threadId: string) {
      this.chronologyQuery?.unsubscribe();
      this.chronologyQuery = this.threadDataService
         .getThreadCronology(threadId)
         .pipe(monitorSignal(this.streamMonitor))
         .subscribe((c) => this.currentChronology.set(c));
   }

   // #endregion Public Methods (3)
}
