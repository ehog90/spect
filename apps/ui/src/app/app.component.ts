import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLinkActive, RouterLink, RouterOutlet } from '@angular/router';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter } from 'rxjs';
import { AppScrollService } from '@services/app-scroll.service';
import { VisualViewportService } from '@services/visual-viewport.service';
import { CommentSearchContext } from './entities/comment-search-context';
import { Store } from '@ngxs/store';

import { LiveDataService } from './services/live-data.service';
import { ThemeService } from './services/theme.service';
import { HeaderComponent } from './components/header/header.component';
import { SpectLogoComponent } from './components/spect-logo/spect-logo.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { FormsModule } from '@angular/forms';
import { MenuSection } from '@app/types/menu.type';
import { AnnouncementComponent } from './components/announcement/announcement.component';
import { ToastContainerComponent } from './components/toast/toast-container.component';
import { RouteLoadingIndicatorComponent } from './components/route-loading-indicator/route-loading-indicator.component';
import { NotificationState } from './store/notification/notification.state';
import { RefreshNotificationStatus } from './store/notification/notification.actions';

@Component({
   selector: 'regor-root',
   templateUrl: './app.component.html',
   styleUrls: ['./app.component.scss'],
   imports: [
      HeaderComponent,
      SpectLogoComponent,
      RouterLinkActive,
      RouterLink,
      FaIconComponent,
      FormsModule,
      AnnouncementComponent,
      RouterOutlet,
      ToastContainerComponent,
      RouteLoadingIndicatorComponent,
      CdkScrollable,
   ],
})
export class AppComponent implements OnInit {
   readonly themeService = inject(ThemeService);
   readonly liveDataService = inject(LiveDataService);
   private readonly router = inject(Router);
   private readonly store = inject(Store);
   private readonly appScroll = inject(AppScrollService);

   // #region Properties (3)

   public readonly notificationStatus = this.store.selectSignal(NotificationState.getStatus);
   public readonly menuSections: MenuSection[] = [
      {
         title: 'Böngészés',
         items: [
            { icon: 'comment-dots', label: 'Említések', link: ['latest', 'all'] },
            { icon: 'thumbs-up', label: 'Topkommentek', link: ['top-comments'] },
            { icon: 'images', label: 'Képek', link: ['media-view', 'all'] },
            { icon: 'comments', label: 'Thread-ek', link: ['threads'] },
            { icon: 'users', label: 'Aktív felhasználók', link: ['recent-active-users'] },
         ],
      },
      {
         title: 'Elemzés',
         items: [
            { icon: 'people-arrows', label: 'Interakciók', link: ['interactions'] },
            { icon: 'chart-line', label: 'Statisztikák', link: ['forum-stat', 'all'] },
         ],
      },
      {
         title: 'Követés',
         items: [
            { icon: 'heartbeat', label: 'Élő kommentek', link: ['live-test'] },
            { icon: 'bookmark', label: 'Mentett keresések', link: ['saved-searches'] },
            { icon: 'eye', label: 'Figyelési beállítások', link: ['watch-settings'] },
            { icon: 'download', label: 'Visszatöltés', link: ['backfill'] },
            { icon: 'gauge', label: 'Konténer metrikák', link: ['container-metrics'] },
         ],
      },
   ];
   public searchString = '';
   public readonly sidebarOpen = signal(false);

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor() {
      // Started with the shell: it lays the header, sidebar and `#content` out above the on-screen keyboard.
      inject(VisualViewportService);

      // The page scrolls inside `#content`, and the keyboard (arrows, Page Up/Down, Space) only scrolls a container
      // that holds focus. So after each navigation, focus lands in the content unless the user is somewhere useful.
      this.router.events
         .pipe(
            filter((event) => event instanceof NavigationEnd),
            takeUntilDestroyed(),
         )
         .subscribe(() => this.focusContentIfIdle());
   }

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get searchQueryParams() {
      return this.searchString
         ? { s: CommentSearchContext.createSimple(this.searchString).toBase64() }
         : {};
   }

   public get searchQueryParamsForUser() {
      return this.searchString ? { s: this.searchString } : { s: '' };
   }

   public get notificationTitle() {
      switch (this.notificationStatus()) {
         case 'ENABLED':
            return 'Értesítések aktívak';
         case 'ERROR':
            return 'Értesítési hiba';
         default:
            return 'Értesítések nincsenek beállítva';
      }
   }

   // #endregion Public Accessors (1)

   // #region Public Methods (7)

   public clearSearchString() {
      this.searchString = null;
   }

   public handleVisibilityChanges() {
      if (document.hidden) {
         this.liveDataService.stopTicks();
      } else {
         this.liveDataService.startTicks();
      }
   }

   public ngOnInit() {
      this.liveDataService.startTicks();
      this.store.dispatch(new RefreshNotificationStatus());
   }

   public searchInComments() {
      this.sidebarOpen.set(false);
      this.router.navigate(['comment-search'], {
         queryParams: this.searchQueryParams,
      });
   }

   public switchTheme() {
      if (this.themeService.firstActiveStyle.name === 'dark-style') {
         this.themeService.switchStyle('light-style');
      } else {
         this.themeService.switchStyle('dark-style');
      }
   }

   public toggleSidebar() {
      this.sidebarOpen.update((open) => !open);
   }

   public closeSidebar() {
      this.sidebarOpen.set(false);
      this.searchString = '';
   }

   // eslint-disable-next-line @typescript-eslint/member-ordering
   @HostListener('document:keydown.escape')
   public closeSidebarOnEscape() {
      if (this.sidebarOpen()) {
         this.sidebarOpen.set(false);
      }
   }

   // eslint-disable-next-line @typescript-eslint/member-ordering
   @HostListener('document:visibilitychange')
   public visibilitychange() {
      this.handleVisibilityChanges();
   }

   // #endregion Public Methods (7)

   // #region Private Methods (1)

   private focusContentIfIdle() {
      const active = document.activeElement;
      const idle = !active || active === document.body || !!active.closest('#sidebar, regor-header');
      if (idle) {
         this.appScroll.element.focus({ preventScroll: true });
      }
   }

   // #endregion Private Methods (1)
}
