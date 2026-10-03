import { enableProdMode, importProvidersFrom } from '@angular/core';

import { environment } from './environments/environment';
import { BackendService } from '@services/backend.service';
import { UserManagementService } from '@services/user-management.service';
import { UserStatusService } from '@services/user-status.service';
import { TimezoneService } from '@services/timezone.service';
import { ThemeService } from '@services/theme.service';
import { ServerSentEventsService } from '@services/server-sent-events.service';
import { UserDataService } from '@services/data/user-data.service';
import { CommentDataService } from '@services/data/comment-data.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { ThreadDataService } from '@services/data/thread-data.service';
import { ModalWindowService } from '@services/modal-window.service';
import { MediaDataService } from './app/services/data/media-data.service';
import { VoteService } from '@services/data/vote.service';
import { FirebaseService } from '@services/firebase.service';
import { CommentBackfillDataService } from '@services/data/comment-backfill-data.service';
import { provideFirebaseApp, initializeApp } from '@angular/fire/app';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { provideMessaging, getMessaging } from '@angular/fire/messaging';
import { CommonModule } from '@angular/common';
import { LoadingBarHttpClientModule } from '@ngx-loading-bar/http-client';
import { TooltipModule } from 'ngx-bootstrap/tooltip';
import { withHashLocation, withInMemoryScrolling, provideRouter } from '@angular/router';
import { routes } from '@eouting/routes';
import { AccordionModule } from 'ngx-bootstrap/accordion';
import { ModalModule } from 'ngx-bootstrap/modal';
import { BsDropdownModule } from 'ngx-bootstrap/dropdown';
import { ToastrModule } from 'ngx-toastr';
import { TypeaheadModule } from 'ngx-bootstrap/typeahead';
import { PopoverModule } from 'ngx-bootstrap/popover';
import { provideAnimations } from '@angular/platform-browser/animations';
import { BrowserModule, bootstrapApplication } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { ChartModule } from 'angular-highcharts';
import { AngularFireModule } from '@angular/fire/compat';
import { AngularFireDatabaseModule } from '@angular/fire/compat/database';
import { AngularFireAuthModule } from '@angular/fire/compat/auth';
import { NgxsModule } from '@ngxs/store';
import { ChartState } from './app/store/chart/chart.state';
import { UserState } from './app/store/user/user.state';
import { MainScreenState } from './app/store/main-screen/main-screen.state';
import { SpeechState } from './app/store/speech/speech.state';
import { GenericState } from './app/store/generic/generic.state';
import { CommentState } from './app/store/comment/comment.state';
import { NgxsReduxDevtoolsPluginModule } from '@ngxs/devtools-plugin';
import { NgxsStoragePluginModule } from '@ngxs/storage-plugin';
import { AppComponent } from './app/app.component';
import { FontAwesomeFasModule } from '@app/font-awesome-fas.module';

import { hu } from 'date-fns/locale';
import { setDefaultOptions } from 'date-fns';
import { MediaState } from '@app/store/media/media.state';
import { SearchState } from '@app/store/search/search.state';
import { SettingsState } from '@app/store/settings/settings.state';
setDefaultOptions({ locale: hu });

if (environment.production) {
   enableProdMode();
}

bootstrapApplication(AppComponent, {
   providers: [
      importProvidersFrom(
         CommonModule,
         LoadingBarHttpClientModule,
         TooltipModule.forRoot(),
         AccordionModule.forRoot(),
         ModalModule.forRoot(),
         BsDropdownModule.forRoot(),
         ToastrModule.forRoot(),
         TypeaheadModule.forRoot(),
         PopoverModule.forRoot(),
         FontAwesomeFasModule,
         BrowserModule,
         FormsModule,
         ChartModule,
         AngularFireModule.initializeApp(environment.firebase),
         AngularFireDatabaseModule,
         AngularFireAuthModule,
         NgxsModule.forRoot([
            ChartState,
            UserState,
            MainScreenState,
            SpeechState,
            GenericState,
            CommentState,
            MediaState,
            SearchState,
            SettingsState,
         ]),
         NgxsReduxDevtoolsPluginModule.forRoot(),
         NgxsStoragePluginModule.forRoot({
            keys: ['chart', 'user', 'mainScreen', 'tts', 'generic', 'comment', 'media', 'settings'],
         }),
      ),
      BackendService,
      UserManagementService,
      UserStatusService,
      TimezoneService,
      ThemeService,
      ServerSentEventsService,
      UserDataService,
      CommentDataService,
      EssentialDataService,
      ThreadDataService,
      CommentDataService,
      ModalWindowService,
      MediaDataService,
      VoteService,
      FirebaseService,
      CommentBackfillDataService,
      provideFirebaseApp(() => initializeApp(environment.firebase)),
      provideHttpClient(withInterceptorsFromDi()),
      provideMessaging(() => getMessaging()),
      provideRouter(routes, withHashLocation(), withInMemoryScrolling({ anchorScrolling: 'enabled' })),
      provideAnimations(),
   ],
}).catch((err) => console.error(err));
