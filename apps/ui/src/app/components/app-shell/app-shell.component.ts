import { CdkScrollable } from '@angular/cdk/scrolling';
import { Component, HostListener, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { Store } from '@ngxs/store';
import type { MenuSection } from '@app/types/menu.type';
import { CommentSearchContext } from '@app/entities/comment-search-context';
import { LiveDataService } from '@services/live-data.service';
import { ThemeService } from '@services/theme.service';
import { NotificationState } from '@app/store/notification/notification.state';
import { AnnouncementComponent } from '../announcement/announcement.component';
import { HeaderComponent } from '../header/header.component';
import { SpectLogoComponent } from '../spect-logo/spect-logo.component';

/**
 * The classic Spect layout: the header, the menu sidebar and `#content`, where the app's pages are routed. Pages
 * that bring their own full-screen layout (Hector at `/chat`) are routed next to it instead, outside the shell.
 */
@Component({
   selector: 'regor-app-shell',
   templateUrl: './app-shell.component.html',
   styleUrls: ['./app-shell.component.scss'],
   imports: [
      HeaderComponent,
      SpectLogoComponent,
      RouterLinkActive,
      RouterLink,
      FaIconComponent,
      FormsModule,
      AnnouncementComponent,
      RouterOutlet,
      CdkScrollable,
   ],
})
export class AppShellComponent {
   readonly themeService = inject(ThemeService);
   readonly liveDataService = inject(LiveDataService);
   private readonly router = inject(Router);
   private readonly store = inject(Store);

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
            { icon: 'map-location-dot', label: 'Térkép', link: ['places'] },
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

   public get searchQueryParams() {
      return this.searchString ? { s: CommentSearchContext.createSimple(this.searchString).toBase64() } : {};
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

   public clearSearchString() {
      this.searchString = null;
   }

   public searchInComments() {
      this.sidebarOpen.set(false);
      this.router.navigate(['comment-search'], {
         queryParams: this.searchQueryParams,
      });
   }

   public closeSidebar() {
      this.sidebarOpen.set(false);
      this.searchString = '';
   }

   @HostListener('document:keydown.escape')
   public closeSidebarOnEscape() {
      if (this.sidebarOpen()) {
         this.sidebarOpen.set(false);
      }
   }
}
