import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router } from '@angular/router';
import { IRecentUserActivityUserEntry, IWatchedForum } from '@app/interfaces';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { forkJoin } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { map } from 'rxjs/operators';
import { LoadingDecoratorComponent } from '../loading-decorator/loading-decorator.component';
import { ForumGlyphComponent } from '../forum-glyph/forum-glyph.component';
import { ActiveUserComponent } from '../active-user/active-user.component';

@Component({
   selector: 'regor-last-active-users',
   template: `
      <h2 class="text-primary">Éppen aktív felhasználók</h2>
      <regor-loading-decorator [streamMonitor]="streamMonitor()" />
      @for (forumActivity of forumsAndActivity; track forumActivity) {
         <div class="card text-primary bg-dark mb-4">
            <div class="card-header">
               <h5>
                  <regor-forum-glyph [showFallback]="false" [forumId]="forumActivity[0].disqusID" />
                  {{ forumActivity[0].name }}
               </h5>
            </div>
            <div class="card-body flex flex-row flex-wrap">
               <div class="users-grid w-full">
                  @for (recentActive of forumActivity[1]; track recentActive) {
                     <regor-active-user
                        animate.enter="tile-enter"
                        [style.--tile-index]="$index"
                        [userId]="recentActive.userId"
                        [badgeText]="recentActive.count"
                        (click)="openUser(recentActive.userId)"
                     />
                  }
               </div>
            </div>
         </div>
      }
   `,
   styleUrls: ['./last-active-users.component.scss'],
   changeDetection: ChangeDetectionStrategy.Eager,
   imports: [LoadingDecoratorComponent, ForumGlyphComponent, ActiveUserComponent],
})
export class LastActiveUsersComponent implements OnInit {
   private essentialDataService = inject(EssentialDataService);
   private router = inject(Router);
   private userDataService = inject(UserDataService);

   // #region Properties (4)

   public forums: IWatchedForum[] = [];
   public forumsAndActivity: [IWatchedForum | null, IRecentUserActivityUserEntry[]][] = [];
   public streamMonitor = createMonitorSignal();

   // #endregion Properties (4)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)s

   // #region Public Methods (3)

   public getRecentActiveUsers() {
      forkJoin([this.essentialDataService.getWatchedForums(), this.userDataService.getRecentUserActivity()])
         .pipe(
            monitorSignal(this.streamMonitor),
            map(([watchedForums, userActivity]) =>
               userActivity.map<[IWatchedForum | null, IRecentUserActivityUserEntry[]]>((a) => [
                  watchedForums.find((forum) => forum.disqusID === a.forumId) ?? null,
                  a.activity,
               ]),
            ),
         )
         .subscribe((data) => {
            this.forumsAndActivity = data;
         });
   }

   public ngOnInit() {
      this.getRecentActiveUsers();
   }

   public openUser(id: string) {
      this.router.navigate(['user-file', id]);
   }

   // #endregion Public Methods (3)
}
