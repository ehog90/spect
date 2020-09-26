import { Component, HostListener, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { SearchQueryService } from '@services/search-query.service';

import { BackendService } from './services/backend.service';
import { LiveDataService } from './services/live-data.service';
import { MessagingService } from './services/messaging.service';
import { ServiceWorkerService } from './services/service-worker.service';
import { ThemeService } from './services/theme.service';
import { SearchTypes } from './types';

type FirebaseStatus = 'UNKNOWN' | 'ERROR' | 'EXPIRED' | 'OK';
declare const $: any;

@Component({
   selector: 'regor-root',
   templateUrl: './app.component.html',
   styleUrls: ['./app.component.scss'],
})
export class AppComponent implements OnInit {
   // #region Properties (2)

   public firebaseStatus: FirebaseStatus = 'UNKNOWN';
   public searchString = '';

   @HostListener('document:visibilitychange', ['$event'])
   public visibilitychange() {
      this.handleVisibilityChanges();
   }

   public handleVisibilityChanges() {
      if (document.hidden) {
         this.liveDataService.stopTicks();
      } else {
         this.liveDataService.startTicks();
      }
   }

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(
      private messagingService: MessagingService,
      private swService: ServiceWorkerService,
      public themeService: ThemeService,
      public liveDataService: LiveDataService,
      private router: Router,
      private backendService: BackendService,
      private searchQueryService: SearchQueryService
   ) {}

   // #endregion Constructors (1)

   // #region Public Methods (5)

   public async ngOnInit() {
      this.liveDataService.startTicks();
      const _this = this;
      // TODO: Refactor
      $('#dismiss, .overlay, ul.components>li>a').on('click', function () {
         $('#sidebar').removeClass('active');
         $('.overlay').removeClass('active');
         $('#logo').removeClass('d-none');
         _this.searchString = '';
      });
      try {
         const isRegistered = await this.swService.isFirebaseServiceRegistered();
         if (isRegistered) {
            const token = await this.messagingService.getPermissionAndUpdate();
            if (!token) {
               this.firebaseStatus = 'ERROR';
               return;
            }
            this.backendService.touchFirebaseRegistration(token).subscribe(
               (result) => (this.firebaseStatus = 'OK'),
               (error) => {
                  if (error.status === 404) {
                     this.firebaseStatus = 'EXPIRED';
                  } else {
                     this.firebaseStatus = 'ERROR';
                  }
               }
            );
         }
      } catch (e) {
         this.firebaseStatus = 'ERROR';
      }
   }

   public openStartPage() {
      this.router.navigate(['']);
   }

   public querySearch(searchString: string, whereToSearch: SearchTypes) {
      this.searchQueryService.lastQuery.next({ searchString, users: [], whereToSearch });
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

   // #endregion Public Methods (5)
}
