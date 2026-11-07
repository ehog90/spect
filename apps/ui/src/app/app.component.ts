import { Component, HostListener, OnInit, inject, signal } from '@angular/core';
import { Router, RouterLinkActive, RouterLink, RouterOutlet } from '@angular/router';
import { FirebaseService } from '@services/firebase.service';
import { CommentSearchContext } from './entities/comment-search-context';
import { CommentSearchState } from './store/comment-search/comment-search.state';
import { Store } from '@ngxs/store';

import { FirebaseDataService } from './services/data/firebase-data.service';
import { LiveDataService } from './services/live-data.service';
import { ThemeService } from './services/theme.service';
import { HeaderComponent } from './components/header/header.component';
import { SpectLogoComponent } from './components/spect-logo/spect-logo.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { FormsModule } from '@angular/forms';
import { ThemeSelectorComponent } from './components/theme-selector/theme-selector.component';
import { AnnouncementComponent } from './components/announcement/announcement.component';
import { ToastContainerComponent } from './components/toast/toast-container.component';
import { RouteLoadingIndicatorComponent } from './components/route-loading-indicator/route-loading-indicator.component';

type FirebaseStatus = 'UNKNOWN' | 'ERROR' | 'EXPIRED' | 'OK';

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
      ThemeSelectorComponent,
      AnnouncementComponent,
      RouterOutlet,
      ToastContainerComponent,
      RouteLoadingIndicatorComponent,
   ],
})
export class AppComponent implements OnInit {
   private readonly firebaseService = inject(FirebaseService);
   readonly themeService = inject(ThemeService);
   readonly liveDataService = inject(LiveDataService);
   private readonly router = inject(Router);
   private readonly store = inject(Store);
   private readonly firebaseDataService = inject(FirebaseDataService);

   // #region Properties (2)

   public readonly firebaseStatus = signal<FirebaseStatus>('UNKNOWN');
   public searchString = '';
   public readonly sidebarOpen = signal(false);

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get searchQueryParams() {
      return this.searchString
         ? {
              s: CommentSearchContext.createSimple(
                 this.searchString,
                 this.store.selectSnapshot(CommentSearchState.getLimit),
              ).toBase64(),
           }
         : {};
   }

   public get searchQueryParamsForUser() {
      return this.searchString ? { s: this.searchString } : { s: '' };
   }

   // #endregion Public Accessors (1)

   // #region Public Methods (8)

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

   public async ngOnInit() {
      this.liveDataService.startTicks();
      try {
         const isRegistered = await this.firebaseService.isFirebaseServiceRegistered();
         if (isRegistered) {
            const token = await this.firebaseService.getFirebasePermissionAndUpdate();
            if (!token) {
               this.firebaseStatus.set('ERROR');
               return;
            }
            this.firebaseDataService.touchFirebaseRegistration(token).subscribe(
               (result) => this.firebaseStatus.set('OK'),
               (error) => {
                  if (error.status === 404) {
                     this.firebaseStatus.set('EXPIRED');
                  } else {
                     this.firebaseStatus.set('ERROR');
                  }
               },
            );
         }
      } catch (e) {
         this.firebaseStatus.set('ERROR');
      }
   }

   public openStartPage() {
      this.router.navigate(['']);
   }

   public searchInComments() {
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
   @HostListener('document:visibilitychange')
   public visibilitychange() {
      this.handleVisibilityChanges();
   }

   // #endregion Public Methods (8)
}
