import { Component, HostListener, OnInit, ViewChild } from '@angular/core';
import { Router } from '@angular/router';
import { FirebaseService } from '@services/firebase.service';
import { CommentSearchContext } from './entities/comment-search-context';

import { FirebaseDataService } from './services/data/firebase-data.service';
import { LiveDataService } from './services/live-data.service';
import { ThemeService } from './services/theme.service';
import { NgbOffcanvas, NgbOffcanvasRef } from '@ng-bootstrap/ng-bootstrap';

type FirebaseStatus = 'UNKNOWN' | 'ERROR' | 'EXPIRED' | 'OK';

@Component({
   selector: 'regor-root',
   templateUrl: './app.component.html',
   styleUrls: ['./app.component.scss'],
})
export class AppComponent implements OnInit {
   // #region Properties (2)

   public firebaseStatus: FirebaseStatus = 'UNKNOWN';
   public searchString = '';
   public openedOffcanvasRef: NgbOffcanvasRef | null = null;

   @ViewChild('offcanvas')
   public offcanvas: NgbOffcanvasRef;

   // #endregion Properties (2)

   // #region Constructors (1)

   constructor(
      private readonly firebaseService: FirebaseService,
      public readonly themeService: ThemeService,
      public readonly liveDataService: LiveDataService,
      private readonly router: Router,
      private readonly firebaseDataService: FirebaseDataService,
      private readonly offcanvasService: NgbOffcanvas
   ) {}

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

   public get hasOpenedOffcanvas() {
      return this.offcanvasService.hasOpenOffcanvas();
   }

   // TODO: Refactor
   public openOffcanvas() {
      if (this.offcanvasService.hasOpenOffcanvas()) {
         return;
      }
      if (!this.openedOffcanvasRef || this.openedOffcanvasRef.closed) {
         this.openedOffcanvasRef = this.offcanvasService.open(this.offcanvas, {
            ariaLabelledBy: 'offcanvas-basic-title',
         });
      } else {
      }
   }

   public dismissOffcanvas() {
      if (this.offcanvasService.hasOpenOffcanvas()) {
         this.offcanvasService.dismiss();
      }
   }

   // eslint-disable-next-line @typescript-eslint/member-ordering
   @HostListener('document:visibilitychange', ['$event'])
   public visibilitychange() {
      this.handleVisibilityChanges();
   }

   // #endregion Public Methods (8)
}
