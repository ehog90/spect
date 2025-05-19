import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IComment, IUser, IUserActivity, IUserNameWithId, IWatchedForum } from '@app/interfaces';
import { AddUser } from '@app/store/user/user.actions';
import {
   CommentResultDialogComponent,
   CommentsSource,
} from '@components/comment-result-dialog/comment-result-dialog.component';
import { HeatmapDialogComponent } from '@components/heatmap/heatmap-dialog/heatmap-dialog.component';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { Store } from '@ngxs/store';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { ModalWindowService } from '@services/modal-window.service';
import { UserManagementService } from '@services/user-management.service';
import { ToastrService } from 'ngx-toastr';
import { forkJoin } from 'rxjs';
import { createMonitorSignal, monitorSignal } from 'rxjs-stream-monitor';
import { concatMap } from 'rxjs/operators';
import { LoadingDecoratorComponent } from '../../loading-decorator/loading-decorator.component';
import { UserSearchTypeaheadComponent } from '../../search/user-search-typeahead/user-search-typeahead.component';
import { UserHeaderComponent } from '../user-header/user-header.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { AccordionComponent } from '../../accordion/accordion.component';
import { DisqusReputationStylingDirective } from '../../../directives/disqus-reputation-styling.directive';
import { BenchmarkChartComponent } from '../../benchmark-chart/benchmark-chart.component';
import { ForumColoringDirective } from '../../../directives/forum-coloring.directive';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { FormsModule } from '@angular/forms';
import { UserResultComponent } from '../user-result/user-result.component';
import { DecimalPipe, DatePipe, KeyValuePipe } from '@angular/common';
import { ReputationPipe } from '@pipes/reputation.pipe';

@UntilDestroy()
@Component({
   selector: 'regor-user-file',
   templateUrl: './user-file.component.html',
   styleUrls: ['./user-file.component.scss'],
   imports: [
      LoadingDecoratorComponent,
      UserSearchTypeaheadComponent,
      UserHeaderComponent,
      FaIconComponent,
      AccordionComponent,
      DisqusReputationStylingDirective,
      BenchmarkChartComponent,
      ForumColoringDirective,
      ForumGlyphComponent,
      RouterLink,
      FormsModule,
      UserResultComponent,
      DecimalPipe,
      DatePipe,
      KeyValuePipe,
      ReputationPipe,
   ],
})
export class UserFileComponent implements OnInit {
   private userManagementService = inject(UserManagementService);
   private backendService = inject(BackendService);
   private userDataService = inject(UserDataService);
   private essentialDataService = inject(EssentialDataService);
   private activatedRoute = inject(ActivatedRoute);
   private modalWindowService = inject(ModalWindowService);
   private router = inject(Router);
   private toastrService = inject(ToastrService);
   private readonly store = inject(Store);

   // #region Properties (11)

   public commentStreamMonitor = createMonitorSignal();
   public comments: IComment[] | null = null;
   public displayedInDialog = false;
   public forumData: { [key: string]: IWatchedForum } = {};
   public idVisible = false;
   public labelActivity: IUserActivity | null = null;
   public labelStreamMonitor = createMonitorSignal();
   public mainStreamMonitor = createMonitorSignal();
   public profilesUnderLabel: IUser[] | null = null;
   public userId: string;
   public userStatus: IUser | null;

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (11)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (4)

   public get customName(): string | null {
      if (this.userStatus) {
         return this.userStatus.customName;
      }
      return null;
   }

   public set customName(value: string | null) {
      if (this.userStatus) {
         this.userStatus.customName = value;
      }
   }

   public get label() {
      if (this.userStatus) {
         return this.userStatus.label;
      }
      return null;
   }

   public set label(value) {
      if (this.userStatus) {
         this.userStatus.label = value;
      }
   }

   // #endregion Public Accessors (4)

   // #region Public Methods (16)

   public async blockUser() {
      if (!this.userStatus) {
         return;
      }
      this.userManagementService.blockUser(this.userStatus.userId).subscribe((_) => {
         this.queryUserStatus();
      });
   }

   public async blockUserDisqus() {
      if (!this.userStatus) {
         return;
      }
      this.userManagementService.blockUserDisqus(this.userStatus.userId).subscribe((_) => {
         this.queryUserStatus();
      });
   }

   public displayHeatmap(label = false) {
      this.modalWindowService.showModalWindow<HeatmapDialogComponent>(HeatmapDialogComponent, {
         userData: this.userStatus,
         activity: label ? this.labelActivity : undefined,
      });
   }

   public downloadSavedComments() {
      if (!this.userStatus) {
         return;
      }
      this.backendService.downloadFiles(this.userStatus.userId);
   }

   public async flagbotUser() {
      if (!this.userStatus) {
         return;
      }
      this.userManagementService.flagbotUser(this.userStatus.userId).subscribe((_) => {
         this.queryUserStatus();
      });
   }

   public mapUser(user: IUser): IUserNameWithId {
      return { userId: user.userId, ...user.lastKnownNames, customName: user.customName };
   }

   public init() {
      forkJoin([
         this.essentialDataService.getWatchedForums(),
         this.userDataService.getUserData(this.userId, false, true, true),
      ])
         .pipe(monitorSignal(this.mainStreamMonitor))
         .subscribe(([watchedForums, userStatus]) => {
            this.labelActivity = null;
            this.userStatus = userStatus;
            if (userStatus.label) {
               this.userDataService
                  .getUsersUnderLabel(userStatus.label, this.userId, false, true, false)
                  .pipe(monitorSignal(this.labelStreamMonitor))
                  .subscribe((x) => (this.profilesUnderLabel = x));
            }
            watchedForums.forEach((forum) => {
               this.forumData[forum.disqusID] = forum;
            });
            if (this.userStatus) {
               this.store.dispatch(
                  new AddUser({
                     userId: this.userStatus.userId,
                     customName: this.userStatus.customName,
                     displayName: this.userStatus.lastKnownNames.displayName,
                     userName: this.userStatus.lastKnownNames.userName,
                  }),
               );
               if (this.userStatus.label) {
                  this.backendService
                     .getAggregatedHeatmapForLabel(this.userStatus.label)
                     .pipe()
                     .subscribe((activity) => (this.labelActivity = activity));
               }
            }
            this.comments = null;
         });
   }

   public ngOnInit() {
      if (!this.displayedInDialog) {
         this.activatedRoute.params.pipe(untilDestroyed(this)).subscribe((params) => {
            if (params.userId) {
               this.userId = params.userId;
               this.init();
            }
         });
      }
   }

   public onUsersHeatmapEntryClick(value: any, source: CommentsSource) {
      const commentsComponent = this.modalWindowService.showModalWindow<CommentResultDialogComponent>(
         CommentResultDialogComponent,
         {},
         'modal-lg full-dialog-solid',
      );
      commentsComponent.displayComments(
         source === 'USER' ? (this.userId as string) : (this.label as string),
         value.time,
         source,
         value.forumId,
      );
   }

   public removeCustomName() {
      if (!this.userStatus) {
         return;
      }
      this.userDataService.removeCustomNameFromUser(this.userStatus.userId).subscribe(() => {
         this.toastrService.info(`Egyedi név törölve.`, this.userStatus?.lastKnownNames.displayName);
         this.customName = null;
      });
   }

   public removeLabel() {
      if (!this.userStatus) {
         return;
      }
      this.userDataService
         .removeLabelFromUser(this.userStatus.userId)
         .pipe(
            concatMap((x) =>
               this.userDataService.getUsersUnderLabel(x.label as string, this.userId, true, false, false),
            ),
            monitorSignal(this.labelStreamMonitor),
         )
         .subscribe(() => {
            this.init();
            this.profilesUnderLabel = null;
         });
   }

   public resetUserComments() {
      this.comments = [];
   }

   public saveCustomName() {
      if (!this.userStatus || !this.customName) {
         return;
      }
      this.userDataService.addCustomNameToUser(this.userStatus.userId, this.customName).subscribe(() => {
         this.toastrService.info(
            `"${this.customName}" beállítva, mint egyedi név.`,
            this.userStatus?.lastKnownNames.displayName,
         );
      });
   }

   public saveLabel() {
      if (!this.userStatus || !this.label) {
         return;
      }
      this.userDataService
         .addLabelToUser(this.userStatus.userId, this.label)
         .pipe(
            concatMap((x) =>
               this.userDataService.getUsersUnderLabel(x.label as string, this.userId, true, false, false),
            ),
            monitorSignal(this.labelStreamMonitor),
         )
         .subscribe(() => {
            this.init();
         });
   }

   public async unblockUser() {
      if (!this.userStatus) {
         return;
      }
      this.userManagementService.unblockUser(this.userStatus.userId).subscribe((_) => {
         this.queryUserStatus();
      });
   }

   public async unblockUserDisqus() {
      if (!this.userStatus) {
         return;
      }
      this.userManagementService.unblockUserDisqus(this.userStatus.userId).subscribe((_) => {
         this.queryUserStatus();
      });
   }

   public async unflagbotUser() {
      if (!this.userStatus) {
         return;
      }
      this.userManagementService.unFlagbotUser(this.userStatus.userId).subscribe((_) => {
         this.queryUserStatus();
      });
   }

   public userSelected(user: IUser) {
      this.router.navigate(['user-file', user.userId]);
   }

   // #endregion Public Methods (16)

   // #region Protected Methods (1)

   protected queryUserStatus(): void {
      this.userDataService.getUserData(this.userId, true, true, true).subscribe((x) => (this.userStatus = x));
   }

   // #endregion Protected Methods (1)
}
