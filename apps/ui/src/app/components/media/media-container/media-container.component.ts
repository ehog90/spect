import { Component, ElementRef, Input, OnChanges, OnDestroy, OnInit, ViewChild, inject } from '@angular/core';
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
import { Observable, Subscription, from, mergeMap } from 'rxjs';
import { createMonitorSignal, monitorSignal } from 'rxjs-stream-monitor';

import { MediaModalViewComponent } from '../media-modal-view/media-modal-view.component';
import { IMedia, ISelectableMedia, IWatchedForum } from './../../../interfaces';
import { ImageKind, MediaDataService } from './../../../services/data/media-data.service';
import { UntilDestroy, untilDestroyed } from '@ngneat/until-destroy';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { UserHeaderComponent } from '../../files/user-header/user-header.component';
import { MediaItemComponent } from '../media-item/media-item.component';
import { UiButtonComponent } from '../../ui/button/ui-button.component';
import { UiChipComponent } from '../../ui/chip/ui-chip.component';
import { UiForumSearchComponent } from '../../ui/search/ui-forum-search.component';
import { UiUserSearchComponent } from '../../ui/search/ui-user-search.component';
import { UiSegmentedComponent, UiSegmentedOption } from '../../ui/segmented/ui-segmented.component';
import { Store } from '@ngxs/store';
import { MediaState } from '@app/store/media/media.state';
import { SetMediaDetailsVisibility } from '@app/store/media/media.actions';
import { LiveDataService } from '@app/services/live-data.service';

@UntilDestroy()
@Component({
   selector: 'regor-media-container',
   templateUrl: './media-container.component.html',
   styleUrls: ['./media-container.component.scss'],
   animations: [tileStaggeringAnimations],
   imports: [
      UiUserSearchComponent,
      UiForumSearchComponent,
      UiButtonComponent,
      UiChipComponent,
      UiSegmentedComponent,
      ForumGlyphComponent,
      FaIconComponent,
      UserHeaderComponent,
      MediaItemComponent,
   ],
})
export class MediaContainerComponent implements OnChanges, OnInit, OnDestroy {
   private mediaDataService = inject(MediaDataService);
   private liveDataService = inject(LiveDataService);
   private bsModalService = inject(BsModalService);
   private store = inject(Store);
   private router = inject(Router);

   // #region Properties (12)

   private mediaSubscription?: Subscription;
   private observer?: IntersectionObserver;
   private sentinelEl?: HTMLElement;
   private receivedTotal = 0;
   private loading = false;
   public freshMediaNames = new Set<string>();

   @ViewChild('sentinel')
   public set sentinel(ref: ElementRef<HTMLElement> | undefined) {
      this.observer?.disconnect();
      this.sentinelEl = ref?.nativeElement;
      this.observeSentinel();
   }

   public deleteStreamMonitor = createMonitorSignal();
   @Input()
   public displayedInDialog;
   public forum: IWatchedForum | null = null;
   public hasMore = true;
   public imageKind: ImageKind = 'ALL';
   public readonly imageKindOptions: UiSegmentedOption[] = [
      { id: 'ALL', label: 'Összes' },
      { id: 'STATIC', label: 'Állóképek', icon: ['fas', 'images'] },
      { id: 'ANIMATED', label: 'Mozgóképek (GIF)', icon: ['fas', 'play'] },
   ];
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
      this.mediaSubscription?.unsubscribe();
      this.loading = false;
      this.clearMediaItems();
      this.receivedTotal = 0;
      this.hasMore = true;
      this.loadMore();
   }

   public forumSelected(forum: IWatchedForum) {
      this.forum = forum;
      this.displayView();
   }

   public ngOnChanges() {
      this.displayView();
   }

   public ngOnInit() {
      this.observer = new IntersectionObserver(
         (entries) => {
            if (entries.some((e) => e.isIntersecting)) {
               this.loadMore();
            }
         },
         { rootMargin: '400px' },
      );
      this.observeSentinel();
      this.liveDataService.mediaEvents
         .pipe(untilDestroyed(this))
         .subscribe((media) => this.onLiveMedia(media));
      this.liveDataService.startLiveMedia().catch(() => {});
   }

   public ngOnDestroy() {
      this.observer?.disconnect();
      this.liveDataService.stopLiveMedia();
   }

   public loadMore() {
      if (!this.hasMore || this.loading) {
         return;
      }
      this.loading = true;
      let received = 0;
      this.mediaSubscription = this.source(this.receivedTotal)
         .pipe(monitorSignal(this.streamMonitor), untilDestroyed(this))
         .subscribe(
            (item) => {
               ++received;
               ++this.receivedTotal;
               // Live inserts shift server offsets, so pages can overlap.
               if (!this.hasMedia(item.name)) {
                  this.media.push(toSelectableedMedia(item));
               }
            },
            () => {
               this.loading = false;
            },
            () => {
               this.loading = false;
               // The server may cap the page size below limit, so only an empty page ends the list.
               this.hasMore = received > 0;
               // Re-observe so a still-visible sentinel triggers the next page.
               this.observeSentinel();
            },
         );
   }

   public removeForum() {
      this.forum = null;
      this.displayView();
   }

   public setImageKind(imageKind: string) {
      this.imageKind = imageKind as ImageKind;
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
      this.freshMediaNames.clear();
   }

   private onLiveMedia(media: IMedia) {
      // Only the first page is live; a non-zero start offset is not the newest items.
      if (this.offset !== 0) {
         return;
      }
      if (this.userId && media.lastUserId !== this.userId) {
         return;
      }
      if (this.forumId !== 'ALL' && media.lastForum !== this.forumId) {
         return;
      }
      if (
         (this.imageKind === 'ANIMATED' && !media.isAnimated) ||
         (this.imageKind === 'STATIC' && media.isAnimated)
      ) {
         return;
      }
      if (this.hasMedia(media.name)) {
         return;
      }
      this.freshMediaNames.add(media.name);
      this.media = [toSelectableedMedia(media), ...this.media];
   }

   private hasMedia(name: string) {
      return this.media.some((m) => m.media.name === name);
   }

   private observeSentinel() {
      if (this.observer && this.sentinelEl) {
         this.observer.unobserve(this.sentinelEl);
         this.observer.observe(this.sentinelEl);
      }
   }

   private source(skip = 0): Observable<IMedia> {
      return this.userId
         ? this.mediaDataService
              .getSavedMediaByUserId(
                 this.userId,
                 this.imageKind,
                 this.forumId,
                 this.limit,
                 this.offset + skip,
              )
              .pipe(mergeMap((items) => from(items)))
         : this.mediaDataService.getSavedMediaLastDayStream(
              this.imageKind,
              this.forumId,
              this.limit,
              this.offset + skip,
           );
   }

   // #endregion Private Methods (3)
}
