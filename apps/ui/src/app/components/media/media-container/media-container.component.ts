import { Component, Input, OnChanges, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IUser } from '@app/interfaces';
import { FullScreenDialogWrapperComponent } from '@components/full-screen-dialog-wrapper/full-screen-dialog-wrapper';
import { tileStaggeringAnimations } from '@constants/animations';
import { toSelectableedMedia } from '@helpers/media.helper';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { BsModalService } from 'ngx-bootstrap/modal';
import { Observable, Subscription } from 'rxjs';

import { MediaModalViewComponent } from '../media-modal-view/media-modal-view.component';
import { IMedia, ISelectableMedia, IWatchedForum } from './../../../interfaces';
import { ImageKind, MediaDataService } from './../../../services/data/media-data.service';

@Component({
   selector: 'regor-media-container',
   templateUrl: './media-container.component.html',
   styleUrls: ['./media-container.component.scss'],
   animations: [tileStaggeringAnimations],
})
export class MediaContainerComponent implements OnInit, OnChanges {
   // #region Properties (12)

   private mediaSubscription!: Subscription;
   @Input()
   public displayedInDialog;
   public forum: IWatchedForum | null = null;
   public hasMore = true;
   public imageKind: ImageKind = 'ALL';
   @Input()
   public limit = 250;
   @Input()
   public offset = 0;
   public savedMedia: ISelectableMedia[] = [];
   public selectableImages = false;
   public streamMonitor = createMonitor();
   public deleteStreamMonitor = createMonitor();
   @Input()
   public userId!: string;

   // #endregion Properties (12)

   // #region Constructors (1)

   constructor(
      private mediaDataService: MediaDataService,
      private bsModalService: BsModalService,
      private router: Router
   ) {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get selectedMedia() {
      return this.savedMedia.filter((m) => m.selected === true);
   }

   // #endregion Public Accessors (1)

   // #region Private Accessors (1)

   private get forumId() {
      return this.forum?.disqusID ?? 'ALL';
   }

   // #endregion Private Accessors (1)

   // #region Public Methods (10)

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
         .pipe(monitor(this.streamMonitor))
         .subscribe(
            (savedMedia) => (this.savedMedia = savedMedia.map(toSelectableedMedia)),
            () => {},
            () => this.mediaFetchCompleted(0)
         );
   }

   public forumSelected(forum: IWatchedForum) {
      this.forum = forum;
      this.displayView();
   }

   public ngOnChanges() {
      this.displayView();
   }

   public ngOnInit() {}

   public paginate(direction: number /*-1 or 1 */) {
      this.clearMediaItems();
      this.mediaSubscription?.unsubscribe();
      this.mediaSubscription = this.source(direction)
         .pipe(monitor(this.streamMonitor))
         .subscribe(
            (savedMedia) => (this.savedMedia = savedMedia.map(toSelectableedMedia)),
            () => {},
            () => this.mediaFetchCompleted(direction)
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

   public deleteImages() {
      this.mediaDataService
         .bulkDeleteMedia(this.selectedMedia.map((x) => x.media.name))
         .pipe(monitor(this.deleteStreamMonitor))
         .subscribe(
            () => {
               this.selectableImages = false;
               this.displayView();
            },
            () => {}
         );
   }

   // #endregion Public Methods (10)

   // #region Private Methods (3)

   private clearMediaItems() {
      this.savedMedia = [];
   }

   private mediaFetchCompleted(direction: number) {
      this.hasMore = this.savedMedia.length === this.limit;
      this.offset += direction * this.limit;
   }

   private source(amount: number = 0): Observable<IMedia[]> {
      return this.userId
         ? this.mediaDataService.getSavedMediaByUserId(
              this.userId,
              this.imageKind,
              this.forumId,
              this.limit,
              this.offset + amount * this.limit
           )
         : this.mediaDataService.getSavedMediaLastDay(
              this.imageKind,
              this.forumId,
              this.limit,
              this.offset + amount * this.limit
           );
   }

   // #endregion Private Methods (3)
}
