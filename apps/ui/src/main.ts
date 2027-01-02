import { enableProdMode, importProvidersFrom, provideZonelessChangeDetection } from '@angular/core';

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
import { CommonModule, ViewportScroller } from '@angular/common';
import { AppViewportScroller } from '@services/app-scroll.service';
import { withInMemoryScrolling, provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { routes } from '@eouting/routes';
import { BrowserModule, bootstrapApplication } from '@angular/platform-browser';
import { FormsModule } from '@angular/forms';
import { ChartModule } from 'angular-highcharts';
import { provideStore } from '@ngxs/store';
import { ChartState } from './app/store/chart/chart.state';
import { UserState } from './app/store/user/user.state';
import { MainScreenState } from './app/store/main-screen/main-screen.state';
import { SpeechState } from './app/store/speech/speech.state';
import { GenericState } from './app/store/generic/generic.state';
import { CommentState } from './app/store/comment/comment.state';
import { VoteState } from './app/store/vote/vote.state';
import { withNgxsReduxDevtoolsPlugin } from '@ngxs/devtools-plugin';
import { PlacesState } from '@app/store/places/places.state';
import { withNgxsStoragePlugin } from '@ngxs/storage-plugin';
import { AppComponent } from './app/app.component';
import { FontAwesomeFasModule } from '@app/font-awesome-fas.module';

import { hu } from 'date-fns/locale';
import { setDefaultOptions } from 'date-fns';
import { MediaState } from '@app/store/media/media.state';
import { SearchState } from '@app/store/search/search.state';
import { SettingsState } from '@app/store/settings/settings.state';
import { InteractionViewState } from '@app/store/interaction-view/interaction-view.state';
import { NotificationState } from '@app/store/notification/notification.state';
import { CadreSheetState } from '@app/store/cadre-sheet/cadre-sheet.state';
setDefaultOptions({ locale: hu });

if (environment.production) {
   enableProdMode();
}

// Legacy hash URLs (/#/latest/all) are never sent to the server, so migrate them client-side before the router reads the location.
if (location.hash.startsWith('#/')) {
   history.replaceState(history.state, '', location.hash.slice(1));
}

bootstrapApplication(AppComponent, {
   providers: [
      provideZonelessChangeDetection(),
      importProvidersFrom(
         CommonModule,
         FontAwesomeFasModule,
         BrowserModule,
         FormsModule,
         ChartModule,
      ),
      provideStore(
         [
            ChartState,
            UserState,
            MainScreenState,
            SpeechState,
            GenericState,
            CommentState,
            VoteState,
            MediaState,
            SearchState,
            SettingsState,
            InteractionViewState,
            NotificationState,
            CadreSheetState,
            PlacesState,
         ],
         withNgxsReduxDevtoolsPlugin(),
         withNgxsStoragePlugin({
            keys: [
               'chart',
               'user',
               'mainScreen',
               'tts',
               'generic',
               'comment',
               'vote',
               'media',
               'settings',
               'interactionView',
               'cadreSheet',
               'places',
            ],
         }),
      ),
      provideHttpClient(withInterceptorsFromDi()),
      provideRouter(routes, withInMemoryScrolling({ anchorScrolling: 'enabled' })),
      { provide: ViewportScroller, useClass: AppViewportScroller },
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
   ],
}).catch((err) => console.error(err));
