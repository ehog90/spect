import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { SearchQueryService } from '@services/search-query.service';

import { BackendService } from './services/backend.service';
import { MessagingService } from './services/messaging.service';
import { ServiceWorkerService } from './services/service-worker.service';
import { ThemeService } from './services/theme.service';
import { SearchTypes } from './types';

type FirebaseStatus = 'UNKNOWN' | 'ERROR' | 'EXPIRED' | 'OK';
declare const $: any;

@Component({
   selector: 'regor-root',
   templateUrl: './app.component.html',
   styleUrls: ['./app.component.scss']
})
export class AppComponent implements OnInit {
   // #region Properties (3)

   public firebaseStatus: FirebaseStatus = 'UNKNOWN';
   public searchString = '';
   public themes = [
      {
         foregroundColor: '#ffc107',
         backgroundColor: '#3c4248',
         name: 'dark-style'
      },
      {
         foregroundColor: '#cc4b00',
         backgroundColor: '#fafafa',
         name: 'light-style'
      },
      {
         foregroundColor: '#3e5800',
         backgroundColor: '#eeeeee',
         name: 'light-green-style'
      },
      {
         foregroundColor: '#222222',
         backgroundColor: '#ffff73',
         name: '444ish-style'
      }
   ];

   // #endregion Properties (3)

   // #region Constructors (1)

   constructor(
      private messagingService: MessagingService,
      private swService: ServiceWorkerService,
      public themeSwitcher: ThemeService,
      private router: Router,
      private backendService: BackendService,
      private searchQueryService: SearchQueryService
   ) {}

   // #endregion Constructors (1)

   // #region Public Accessors (1)

   public get otherThemes() {
      return this.themes.filter(x => x.name !== this.themeSwitcher.getFirstActiveStyle());
   }

   // #endregion Public Accessors (1)

   // #region Public Methods (4)

   public async ngOnInit() {
      const _this = this;
      // TODO: Refactor
      $('#dismiss, .overlay, ul.components>li>a').on('click', function() {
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
               result => (this.firebaseStatus = 'OK'),
               error => {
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
      this.router.navigate(['latest', 'all']);
   }

   public switchTheme() {
      if (this.themeSwitcher.getFirstActiveStyle() === 'dark-style') {
         this.themeSwitcher.switchStyle('light-style');
      } else {
         this.themeSwitcher.switchStyle('dark-style');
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

   public querySearch(searchString: string, whereToSearch: SearchTypes) {
      this.searchQueryService.lastQuery.next({ searchString, users: [], whereToSearch });
   }

   // #endregion Public Methods (4)
}
