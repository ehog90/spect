import { Component, HostListener, OnInit, inject } from '@angular/core';
import { Router, RouterLinkActive, RouterLink, RouterOutlet } from '@angular/router';
import { FirebaseService } from '@services/firebase.service';
import { CommentSearchContext } from './entities/comment-search-context';

import { FirebaseDataService } from './services/data/firebase-data.service';
import { LiveDataService } from './services/live-data.service';
import { ThemeService } from './services/theme.service';
import { LoadingBarModule } from '@ngx-loading-bar/core';
import { LiveStatInfoboxComponent } from './components/live-stat-infobox/live-stat-infobox.component';
import { SpectLogoComponent } from './components/spect-logo/spect-logo.component';
import { FaIconComponent } from '@fortawesome/angular-fontawesome';
import { FormsModule } from '@angular/forms';
import { ThemeSelectorComponent } from './components/theme-selector/theme-selector.component';
import { AnnouncementComponent } from './components/announcement/announcement.component';

type FirebaseStatus = 'UNKNOWN' | 'ERROR' | 'EXPIRED' | 'OK';
declare const $: any;

@Component({
   selector: 'regor-root',
   templateUrl: './app.component.html',
   styleUrls: ['./app.component.scss'],
   standalone: true,
   imports: [
      LoadingBarModule,
      LiveStatInfoboxComponent,
      SpectLogoComponent,
      RouterLinkActive,
      RouterLink,
      FaIconComponent,
      FormsModule,
      ThemeSelectorComponent,
      AnnouncementComponent,
      RouterOutlet,
   ],
})
export class AppComponent implements OnInit {
   private readonly firebaseService = inject(FirebaseService);
   readonly themeService = inject(ThemeService);
   readonly liveDataService = inject(LiveDataService);
   private readonly router = inject(Router);
   private readonly firebaseDataService = inject(FirebaseDataService);

   // #region Properties (2)

   public firebaseStatus: FirebaseStatus = 'UNKNOWN';
   public searchString = '';

   /** Inserted by Angular inject() migration for backwards compatibility */
   constructor(...args: unknown[]);

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor() {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get searchQueryParams() {
      return this.searchString ? { s: CommentSearchContext.createSimple(this.searchString).toBase64() } : {};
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
      /* eslint-disable @typescript-eslint/no-this-alias */
      const _this = this;
      // TODO: Refactor
      $('#dismiss, .overlay, ul.components>li>a').on('click', () => {
         $('#sidebar').removeClass('active');
         $('.overlay').removeClass('active');
         $('#logo').removeClass('d-none');
         _this.searchString = '';
      });
      try {
         const isRegistered = await this.firebaseService.isFirebaseServiceRegistered();
         if (isRegistered) {
            const token = await this.firebaseService.getFirebasePermissionAndUpdate();
            if (!token) {
               this.firebaseStatus = 'ERROR';
               return;
            }
            this.firebaseDataService.touchFirebaseRegistration(token).subscribe(
               (result) => (this.firebaseStatus = 'OK'),
               (error) => {
                  if (error.status === 404) {
                     this.firebaseStatus = 'EXPIRED';
                  } else {
                     this.firebaseStatus = 'ERROR';
                  }
               },
            );
         }
      } catch (e) {
         this.firebaseStatus = 'ERROR';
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

   // TODO: Refactor
   public toggleSidebar() {
      $('#sidebar').addClass('active');
      $('.overlay').addClass('active');
      $('.collapse.in').toggleClass('in');
      $('a[aria-expanded=true]').attr('aria-expanded', 'false');
      $('#logo').addClass('d-none');
   }

   // eslint-disable-next-line @typescript-eslint/member-ordering
   @HostListener('document:visibilitychange', ['$event'])
   public visibilitychange() {
      this.handleVisibilityChanges();
   }

   // #endregion Public Methods (8)
}
