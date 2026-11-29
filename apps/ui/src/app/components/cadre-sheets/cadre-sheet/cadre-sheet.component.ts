import { DatePipe, DecimalPipe, KeyValuePipe } from '@angular/common';
import {
   Component,
   DestroyRef,
   ElementRef,
   afterNextRender,
   computed,
   effect,
   inject,
   input,
   signal,
   viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { WatchedForum } from '@app/types/forum.type';
import { Media } from '@app/types/media.type';
import { DisqusBlockType, User, UserActivity, UserNameWithId } from '@app/types/user.type';
import { AddUser } from '@app/store/user/user.actions';
import { RegorModalRef } from '@app/overlays/modal-ref';
import { HeatmapComponent, HeatmapScope } from '@components/heatmap/heatmap/heatmap.component';
import { BenchmarkChartComponent } from '../../benchmark-chart/benchmark-chart.component';
import { ReputationPipe } from '../../../pipes/reputation.pipe';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Store } from '@ngxs/store';
import { BackendService } from '@services/backend.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { MediaDataService } from '@services/data/media-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { ModalWindowService } from '@services/modal-window.service';
import { UserManagementService } from '@services/user-management.service';
import { ToastService } from '@services/toast.service';
import { EMPTY, Observable, Subscription, forkJoin, merge } from 'rxjs';
import { createMonitorSignal, monitorSignal } from '@rx/stream-monitor';
import { catchError, distinctUntilChanged, filter, map, scan, switchMap, tap } from 'rxjs/operators';
import { ForumGlyphComponent } from '../../forum-glyph/forum-glyph.component';
import { MediaItemComponent } from '../../media/media-item/media-item.component';
import { MediaModalViewComponent } from '../../media/media-modal-view/media-modal-view.component';
import { UiButtonComponent } from '../../ui/button/ui-button.component';
import { UiUserSearchComponent } from '../../ui/search/ui-user-search.component';
import { UserHeaderComponent } from '../user-header/user-header.component';
import { CadrePosterPanelComponent } from '../poster-panel/cadre-poster-panel.component';
import { UserResultComponent } from '../user-result/user-result.component';
import { CadreWordCloudComponent } from '../word-cloud/cadre-word-cloud.component';

@Component({
   selector: 'regor-cadre-sheet',
   templateUrl: './cadre-sheet.component.html',
   styleUrl: './cadre-sheet.component.scss',
   host: {
      '[class.sheet-tinted]': 'sheetPalette() !== null',
      // Overriding the theme primary recolours every nested component (heatmap, search, buttons) that uses it.
      '[style.--bs-primary]': 'sheetPalette()?.light ?? null',
      '[style.--bs-primary-rgb]': 'sheetPrimaryRgb()',
      '[style.--sheet-dark]': 'sheetPalette()?.dark ?? null',
   },
   imports: [
      UiUserSearchComponent,
      UiButtonComponent,
      UserHeaderComponent,
      FaIconComponent,
      HeatmapComponent,
      BenchmarkChartComponent,
      ReputationPipe,
      MediaItemComponent,
      ForumGlyphComponent,
      RouterLink,
      FormsModule,
      UserResultComponent,
      CadreWordCloudComponent,
      CadrePosterPanelComponent,
      DecimalPipe,
      DatePipe,
      KeyValuePipe,
   ],
})
export class CadreSheetComponent {
   private readonly userManagementService = inject(UserManagementService);
   private readonly backendService = inject(BackendService);
   private readonly mediaDataService = inject(MediaDataService);
   private readonly userDataService = inject(UserDataService);
   private readonly essentialDataService = inject(EssentialDataService);
   private readonly modalWindowService = inject(ModalWindowService);
   private readonly router = inject(Router);
   private readonly toastrService = inject(ToastService);
   private readonly store = inject(Store);
   private readonly destroyRef = inject(DestroyRef);
   private readonly elementRef = inject(ElementRef);

   private readonly routeUserId = toSignal(
      inject(ActivatedRoute).params.pipe(map((params) => (params['userId'] as string | undefined) ?? null)),
      { initialValue: null },
   );
   private readonly reloadTick = signal(0);
   private readonly userHeader = viewChild(UserHeaderComponent);
   protected readonly heatmapScopes = computed<HeatmapScope[]>(() => {
      const label = this.userStatus()?.label;
      return [
         { id: 'user', label: 'Felhasználó', icon: 'user' },
         {
            id: 'label',
            label: label ?? 'Címke',
            icon: 'tag',
            disabled: !label || !this.labelActivity(),
            title: label ? undefined : 'A felhasználóhoz nincs címke társítva',
         },
      ];
   });
   /** Null until the avatar has loaded, so the sheet keeps the theme colours until then. */
   protected readonly sheetPalette = computed(() => this.userHeader()?.palette() ?? null);
   protected readonly sheetPrimaryRgb = computed(() => {
      const channels = this.sheetPalette()?.light.match(/\d+/g);
      return channels && channels.length >= 3 ? channels.slice(0, 3).join(', ') : null;
   });
   private readonly modalRef = inject<RegorModalRef | null>(RegorModalRef, { optional: true });

   public readonly displayedInDialog = input(false);
   public readonly userId = input<string | null>(null);

   public readonly currentUserId = computed(() =>
      this.displayedInDialog() ? this.userId() : this.routeUserId(),
   );

   protected readonly disqusBlockOptions: { type: DisqusBlockType; label: string }[] = [
      { type: 'SMALL', label: 'Kisblokk' },
      { type: 'MEDIUM', label: 'Középblokk' },
      { type: 'LARGE', label: 'Nagyblokk' },
      { type: 'MEGA', label: 'Megablokk' },
   ];

   protected disqusBlockLabel(type: DisqusBlockType): string {
      return this.disqusBlockOptions.find((option) => option.type === type)?.label ?? type;
   }

   public readonly mainStreamMonitor = createMonitorSignal();
   public readonly labelStreamMonitor = createMonitorSignal();

   public readonly userStatus = signal<User | null>(null);
   public readonly forumData = signal<Record<string, WatchedForum>>({});
   public readonly labelActivity = signal<UserActivity | null>(null);
   public readonly profilesUnderLabel = signal<User[] | null>(null);
   public readonly heatmapTab = signal<'user' | 'label'>('user');
   public readonly idVisible = signal(false);
   public readonly customNameDraft = signal<string | null>(null);
   public readonly labelDraft = signal<string | null>(null);
   public readonly otherNameDraft = signal<string>('');

   public readonly customNameDirty = computed(() => {
      const draft = this.customNameDraft()?.trim() ?? '';
      return draft.length > 0 && draft !== (this.userStatus()?.customName ?? '');
   });
   public readonly labelDirty = computed(() => {
      const draft = this.labelDraft()?.trim() ?? '';
      return draft.length > 0 && draft !== (this.userStatus()?.label ?? '');
   });
   public readonly recentImages = signal<Media[]>([]);
   protected readonly skeletonTiles = Array.from<void>({ length: 40 });
   private readonly imageCount = signal(0);
   private labelSubscription: Subscription | null = null;

   constructor() {
      const modalRef = this.modalRef;
      if (modalRef) {
         effect(() => {
            const palette = this.sheetPalette();
            const primaryRgb = this.sheetPrimaryRgb();
            modalRef.tint.set(
               palette && primaryRgb ? { primary: palette.light, primaryRgb, dark: palette.dark } : null,
            );
         });
      }

      toObservable(computed(() => ({ userId: this.currentUserId(), tick: this.reloadTick() })))
         .pipe(
            map(({ userId }) => userId),
            filter((userId): userId is string => !!userId),
            switchMap((userId) => this.load(userId)),
            takeUntilDestroyed(),
         )
         .subscribe();

      let lastUserId: string | null = null;
      toObservable(computed(() => ({ userId: this.currentUserId(), count: this.imageCount() })))
         .pipe(
            filter(({ userId, count }) => !!userId && count > 0),
            distinctUntilChanged((a, b) => a.userId === b.userId && a.count === b.count),
            tap(({ userId, count }) => {
               if (userId !== lastUserId) {
                  this.recentImages.set([]);
                  lastUserId = userId;
               } else {
                  const current = this.recentImages();
                  if (current.length > count) {
                     this.recentImages.set(current.slice(0, count));
                  }
               }
            }),
            filter(({ count }) => this.recentImages().length < count),
            switchMap(({ userId, count }) =>
               this.mediaDataService.getSavedMediaByUserIdStream(userId!, 'ALL', 'ALL', count).pipe(
                  scan((acc: Media[], item: Media) => [...acc, item], []),
                  tap((images) => this.recentImages.set(images)),
                  catchError(() => EMPTY),
               ),
            ),
            takeUntilDestroyed(),
         )
         .subscribe();

      afterNextRender(() => {
         const el = this.elementRef.nativeElement as HTMLElement;
         const minColPx = 2.8 * 16;
         const gapPx = 0.25 * 16;
         let debounceTimer: ReturnType<typeof setTimeout> | null = null;
         const measure = () => {
            if (debounceTimer) clearTimeout(debounceTimer);
            debounceTimer = setTimeout(() => {
               const cols = Math.max(1, Math.floor((el.clientWidth + gapPx) / (minColPx + gapPx)));
               this.imageCount.set(cols * 2);
               debounceTimer = null;
            }, 200);
         };
         measure();
         const observer = new ResizeObserver(measure);
         observer.observe(el);
         this.destroyRef.onDestroy(() => {
            if (debounceTimer) clearTimeout(debounceTimer);
            observer.disconnect();
         });
      });
   }

   public blockUser() {
      this.runAction((id) => this.userManagementService.blockUser(id));
   }

   public setDisqusBlock(type: DisqusBlockType) {
      this.runAction((id) => this.userManagementService.setDisqusBlock(id, type));
   }

   public unblockUser() {
      this.runAction((id) => this.userManagementService.unblockUser(id));
   }

   public removeDisqusBlock() {
      this.runAction((id) => this.userManagementService.removeDisqusBlock(id));
   }

   public flagbotUser() {
      this.runAction((id) => this.userManagementService.flagbotUser(id));
   }

   public unflagbotUser() {
      this.runAction((id) => this.userManagementService.unFlagbotUser(id));
   }

   public openImage(media: Media): void {
      const modal = this.modalWindowService.showModalWindow<MediaModalViewComponent>(
         MediaModalViewComponent,
         {},
         'xl',
         'Kép',
      );
      modal.setMedia(media, this.recentImages());
   }

   public async openLastComments() {
      const user = this.userStatus();
      if (!user) {
         return;
      }
      // Loaded on demand: LastByUserComponent renders CommentComponent, so a static import here is circular (NG0919).
      const { LastByUserComponent } = await import('@components/last-by-user/last-by-user.component');
      this.modalWindowService.showModalWindow(
         LastByUserComponent,
         { userId: user.userId },
         'side',
         'Felhasználó legutóbbi kommentjei',
      );
   }

   public downloadSavedComments() {
      const user = this.userStatus();
      if (user) {
         this.backendService.downloadFiles(user.userId);
      }
   }

   public mapUser(user: User): UserNameWithId {
      return { userId: user.userId, ...user.lastKnownNames, customName: user.customName };
   }

   public removeCustomName() {
      const user = this.userStatus();
      if (!user) {
         return;
      }
      this.userDataService
         .removeCustomNameFromUser(user.userId)
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(() => {
            this.toastrService.info('Egyedi név törölve.', user.lastKnownNames.displayName);
            this.customNameDraft.set(null);
            this.userStatus.update((current) => current && { ...current, customName: null });
         });
   }

   public addOtherName() {
      const user = this.userStatus();
      const name = this.otherNameDraft().trim();
      if (!user || !name) {
         return;
      }
      this.userDataService
         .addOtherNameToUser(user.userId, name)
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe((updated) => {
            this.otherNameDraft.set('');
            this.userStatus.update(
               (current) =>
                  current && {
                     ...current,
                     otherNames:
                        updated?.otherNames ??
                        ((current.otherNames ?? []).some((n) => n.toLowerCase() === name.toLowerCase())
                           ? current.otherNames
                           : [...(current.otherNames ?? []), name]),
                  },
            );
         });
   }

   public removeOtherName(name: string) {
      const user = this.userStatus();
      if (!user) {
         return;
      }
      this.userDataService
         .removeOtherNameFromUser(user.userId, name)
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe((updated) => {
            this.userStatus.update(
               (current) =>
                  current && {
                     ...current,
                     otherNames:
                        updated?.otherNames ??
                        (current.otherNames ?? []).filter((n) => n.toLowerCase() !== name.toLowerCase()),
                  },
            );
         });
   }

   public saveCustomName() {
      const user = this.userStatus();
      const customName = this.customNameDraft()?.trim();
      if (!user || !customName || !this.customNameDirty()) {
         return;
      }
      this.userDataService
         .addCustomNameToUser(user.userId, customName)
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(() => {
            this.toastrService.info(
               `"${customName}" beállítva, mint egyedi név.`,
               user.lastKnownNames.displayName,
            );
            this.customNameDraft.set(customName);
            this.userStatus.update((current) => current && { ...current, customName });
         });
   }

   public saveLabel() {
      const user = this.userStatus();
      const label = this.labelDraft()?.trim();
      if (!user || !label || !this.labelDirty()) {
         return;
      }
      this.userDataService
         .addLabelToUser(user.userId, label)
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(() => this.applyLabel(user.userId, label));
   }

   public removeLabel() {
      const user = this.userStatus();
      if (!user) {
         return;
      }
      this.userDataService
         .removeLabelFromUser(user.userId)
         .pipe(takeUntilDestroyed(this.destroyRef))
         .subscribe(() => this.applyLabel(user.userId, null));
   }

   public userSelected(user: User) {
      this.router.navigate(['cadre-sheet', user.userId]);
   }

   private reload() {
      this.reloadTick.update((tick) => tick + 1);
   }

   private load(userId: string): Observable<unknown> {
      return forkJoin([
         this.essentialDataService.getWatchedForums(),
         this.userDataService.getUserData(userId, false, true, true),
      ]).pipe(
         monitorSignal(this.mainStreamMonitor),
         tap(([watchedForums, user]) => this.apply(watchedForums, user)),
         switchMap(([, user]) => (user.label ? this.loadLabelData(userId, user.label) : EMPTY)),
      );
   }

   /** Updates the label in place and refreshes only the label-related data, avoiding a full sheet reload. */
   private applyLabel(userId: string, label: string | null) {
      this.labelDraft.set(label);
      this.userStatus.update((current) => current && { ...current, label });
      this.labelSubscription?.unsubscribe();
      this.labelActivity.set(null);
      this.profilesUnderLabel.set(null);
      this.heatmapTab.set('user');
      this.labelSubscription = label
         ? this.loadLabelData(userId, label).pipe(takeUntilDestroyed(this.destroyRef)).subscribe()
         : null;
   }

   private loadLabelData(userId: string, label: string): Observable<unknown> {
      return merge(
         this.userDataService.getUsersUnderLabel(label, userId, false, true, false).pipe(
            monitorSignal(this.labelStreamMonitor),
            tap((profiles) => this.profilesUnderLabel.set(profiles)),
         ),
         this.backendService
            .getAggregatedHeatmapForLabel(label)
            .pipe(tap((activity) => this.labelActivity.set(activity))),
      );
   }

   private apply(watchedForums: WatchedForum[], user: User) {
      this.userStatus.set(user);
      this.customNameDraft.set(user.customName);
      this.otherNameDraft.set('');
      this.labelDraft.set(user.label);
      this.labelActivity.set(null);
      this.profilesUnderLabel.set(null);
      this.heatmapTab.set('user');
      const forums: Record<string, WatchedForum> = {};
      watchedForums.forEach((forum) => (forums[forum.disqusID] = forum));
      this.forumData.set(forums);
      this.store.dispatch(
         new AddUser({
            userId: user.userId,
            customName: user.customName,
            displayName: user.lastKnownNames.displayName,
            userName: user.lastKnownNames.userName,
         }),
      );
   }

   private runAction(action: (userId: string) => Observable<unknown>) {
      const user = this.userStatus();
      if (!user) {
         return;
      }
      action(user.userId)
         .pipe(
            switchMap(() => this.userDataService.getUserData(user.userId, true, true, true)),
            takeUntilDestroyed(this.destroyRef),
         )
         .subscribe((updated) => this.userStatus.set(updated));
   }
}
