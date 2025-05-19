import { Component, Input, OnChanges, inject } from '@angular/core';
import { Router } from '@angular/router';
import { IUser } from '@app/interfaces';
import { FullScreenDialogWrapperComponent } from '@components/full-screen-dialog-wrapper/full-screen-dialog-wrapper';
import { tileStaggeringAnimations } from '@constants/animations';
import {
   extractMediaName,
   filterSelectedMedia,
   toRawMedia,
   toSelectableedMedia,
} from '@helpers/media.helper';
import { BsModalService } from 'ngx-bootstrap/modal';
import { Observable, Subscription } from 'rxjs';
import { createMonitorSignal, monitorSignal } from 'rxjs-stream-monitor';

import { MediaModalViewComponent } from '../media-modal-view/media-modal-view.component';
import { IMedia, ISelectableMedia, IWatchedForum } from './../../../interfaces';
import { ImageKind, MediaDataService } from './../../../services/data/media-data.service';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { UserSearchTypeaheadComponent } from '../../search/user-search-typeahead/user-search-typeahead.component';
import { ForumSearchTypeaheadComponent } from '../../search/forum-search-typeahead/forum-search-typeahead.component';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { UserHeaderComponent } from '../../files/user-header/user-header.component';
import { MediaItemComponent } from '../media-item/media-item.component';
import { Store } from '@ngxs/store';
import { MediaState } from '@app/store/media/media.state';
import { SetMediaDetailsVisibility } from '@app/store/media/media.actions';

@UntilDestroy()
@Component({
   selector: 'regor-media-container',
   templateUrl: './media-container.component.html',
   styleUrls: ['./media-container.component.scss'],
   animations: [tileStaggeringAnimations],
   imports: [
      UserSearchTypeaheadComponent,
      ForumSearchTypeaheadComponent,
      ForumGlyphComponent,
      FaIconComponent,
      UserHeaderComponent,
      MediaItemComponent,
   ],
})
export class MediaContainerComponent implements OnChanges {
   private mediaDataService = inject(MediaDataService);
   private bsModalService = inject(BsModalService);
   private store = inject(Store);
   private router = inject(Router);

   // #region Properties (12)

   private mediaSubscription!: Subscription;

   public deleteStreamMonitor = createMonitorSignal();
   @Input()
   public displayedInDialog;
   public forum: IWatchedForum | null = null;
   public hasMore = true;
   public imageKind: ImageKind = 'ALL';
   @Input()
   public limit = 250;
   public media: ISelectableMedia[] = [];
   @Input()
   public offset = 0;
   public selectableImages = false;
   public streamMonitor = createMonitorSignal();
   @Input()
   public userId!: string;

   public mediaDetailsVisibility = this.store.selectSignal(MediaState.getMediaDetailsVisibility);

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (12)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public toggleMediaDetailsVisibility() {
      this.store.dispatch(new SetMediaDetailsVisibility(!this.mediaDetailsVisibility()));
   }

   public get selectedMedia() {
      return this.media.filter(filterSelectedMedia);
   }

   public get mediaWithoutSelection(): IMedia[] {
      return this.media.map(toRawMedia);
   }

   // #endregion Public Accessors (1)

   // #region Private Accessors (1)

   private get forumId() {
      return this.forum?.disqusID ?? 'ALL';
   }

   // #endregion Private Accessors (1)

   // #region Public Methods (11)

   public deleteImages() {
      this.mediaDataService
         .bulkDeleteMedia(this.selectedMedia.map(extractMediaName))
         .pipe(monitorSignal(this.deleteStreamMonitor))
         .subscribe(
            () => {
               this.selectableImages = false;
               this.displayView();
            },
            () => {},
         );
   }

   public displayMedia(media: IMedia, entries: IMedia[]) {
      const modalRef = this.bsModalService.show(FullScreenDialogWrapperComponent, {
         class: 'modal-lg full-dialog-opaque',
         animated: false,
      }).content as FullScreenDialogWrapperComponent;
      const imageDialog = modalRef.addComponent<MediaModalViewComponent>(MediaModalViewComponent, {});
      imageDialog.setMedia(media, entries);
   }

   public displayView() {
      this.clearMediaItems();
      this.mediaSubscription = this.source(0)
         .pipe(monitorSignal(this.streamMonitor), untilDestroyed(this))
         .subscribe(
            (savedMedia) => (this.media = savedMedia.map(toSelectableedMedia)),
            () => {},
            () => this.mediaFetchCompleted(0),
         );
   }

   public forumSelected(forum: IWatchedForum) {
      this.forum = forum;
      this.displayView();
   }

   public ngOnChanges() {
      this.displayView();
   }

   public paginate(direction: number /*-1 or 1 */) {
      this.clearMediaItems();
      this.mediaSubscription?.unsubscribe();
      this.mediaSubscription = this.source(direction)
         .pipe(monitorSignal(this.streamMonitor), untilDestroyed(this))
         .subscribe(
            (savedMedia) => (this.media = savedMedia.map(toSelectableedMedia)),
            () => {},
            () => this.mediaFetchCompleted(direction),
         );
   }

   public removeForum() {
      this.forum = null;
      this.displayView();
   }

   public setImageKind(imageKind: ImageKind) {
      this.imageKind = imageKind;
      this.displayView();
   }

   public toggleImageSlection() {
      this.selectableImages = !this.selectableImages;
   }

   public userSelected(user: IUser) {
      this.router.navigate(['media-view', user.userId]);
   }

   // #endregion Public Methods (11)

   // #region Private Methods (3)

   private clearMediaItems() {
      this.media = [];
   }

   private mediaFetchCompleted(direction: number) {
      this.hasMore = this.media.length === this.limit;
      this.offset += direction * this.limit;
   }

   private source(amount = 0): Observable<IMedia[]> {
      return this.userId
         ? this.mediaDataService.getSavedMediaByUserId(
              this.userId,
              this.imageKind,
              this.forumId,
              this.limit,
              this.offset + amount * this.limit,
           )
         : this.mediaDataService.getSavedMediaLastDay(
              this.imageKind,
              this.forumId,
              this.limit,
              this.offset + amount * this.limit,
           );
   }

   // #endregion Private Methods (3)
}
