import { Component, Input, OnChanges, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IMedia, IUser } from '@app/interfaces';
import { FullScreenDialogWrapperComponent } from '@components/full-screen-dialog-wrapper/full-screen-dialog-wrapper';
import { tileStaggeringAnimations } from '@constants/animations';
import { maybe } from '@maybe/maybe';
import { createMonitor, monitor } from '@rx/stream-monitor';
import { BackendService } from '@services/backend.service';
import { BsModalService } from 'ngx-bootstrap/modal';
import { Observable, Subscription } from 'rxjs';

import { MediaModalViewComponent } from '../media-modal-view/media-modal-view.component';

type PicturesToDisplay = 'ALL' | 'GIF' | 'STILL';
@Component({
   selector: 'regor-media-container',
   templateUrl: './media-container.component.html',
   styleUrls: ['./media-container.component.scss'],
   animations: [tileStaggeringAnimations]
})
export class MediaContainerComponent implements OnInit, OnChanges {
   // #region Properties (9)

   private _savedMedia: IMedia[] = [];
   private mediaSubscription!: Subscription;

   @Input()
   public displayedInDialog;
   public hasMore = true;
   @Input()
   public limit = 250;
   @Input()
   public offset = 0;
   public picturesToDisplay: PicturesToDisplay = 'ALL';
   public streamMonitor = createMonitor();
   @Input()
   public userId!: string;

   // #endregion Properties (9)

   // #region Constructors (1)

   constructor(
      private backendService: BackendService,
      private bsModalService: BsModalService,
      private router: Router
   ) {}

   // #endregion Constructors (1)

   // #region Public Accessors (2)

   public get savedMedia(): IMedia[] {
      switch (this.picturesToDisplay) {
         case 'ALL':
            return this._savedMedia;
         case 'GIF':
            return this._savedMedia.filter(x => x.isAnimated);
         case 'STILL':
         default:
            return this._savedMedia.filter(x => !x.isAnimated);
      }
   }

   public set savedMedia(value: IMedia[]) {
      this._savedMedia = value;
   }

   // #endregion Public Accessors (2)

   // #region Public Methods (7)

   public displayMedia(media: IMedia, entries: IMedia[]) {
      const modalRef = this.bsModalService.show(FullScreenDialogWrapperComponent, {
         class: 'modal-lg full-dialog-opaque',
         animated: false
      }).content as FullScreenDialogWrapperComponent;
      const imageDialog = modalRef.addComponent<MediaModalViewComponent>(MediaModalViewComponent, {});
      imageDialog.setMedia(media, entries);
   }

   public initView() {
      this.clearMediaItems();
      this.mediaSubscription = this.source(0)
         .pipe(monitor(this.streamMonitor))
         .subscribe(
            savedMedia => this.addSavedMedia(savedMedia),
            () => {},
            () => this.mediaFetchCompleted(0)
         );
   }

   public ngOnChanges() {
      this.initView();
   }

   public ngOnInit() {}

   public paginate(direction: number /*-1 or 1 */) {
      this.clearMediaItems();
      maybe(this.mediaSubscription).do(ms => ms.unsubscribe());
      this.mediaSubscription = this.source(direction)
         .pipe(monitor(this.streamMonitor))
         .subscribe(
            savedMedia => this.addSavedMedia(savedMedia),
            () => {},
            () => this.mediaFetchCompleted(direction)
         );
   }

   public setPicturesToDisplay(picturesToDisplay: PicturesToDisplay) {
      this.picturesToDisplay = picturesToDisplay;
   }

   public userSelected(user: IUser) {
      this.router.navigate(['media-view', user.userId]);
   }

   // #endregion Public Methods (7)

   // #region Private Methods (4)

   private addSavedMedia(media: IMedia) {
      this.savedMedia.push(media);
   }

   private clearMediaItems() {
      this.savedMedia = [];
   }

   private mediaFetchCompleted(direction: number) {
      this.hasMore = this.savedMedia.length === this.limit;
      this.offset += direction * this.limit;
   }

   private source(amount: number = 0): Observable<IMedia> {
      return this.userId
         ? this.backendService.getSavedMediaByUserIdSse(
              this.userId,
              this.limit,
              this.offset + amount * this.limit
           )
         : this.backendService.getSavedMediaLastDaySse(this.limit, this.offset + amount * this.limit);
   }

   // #endregion Private Methods (4)
}
