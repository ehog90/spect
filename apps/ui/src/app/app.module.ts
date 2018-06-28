///<reference path="components/latest-regorings/latest-regorings.component.ts"/>
///<reference path="pipes/comment-header.pipe.ts"/>
import {HttpClientModule} from '@angular/common/http';
import {NgModule, NO_ERRORS_SCHEMA} from '@angular/core';
import {FormsModule} from '@angular/forms';
import {BrowserModule} from '@angular/platform-browser';
import {BrowserAnimationsModule} from '@angular/platform-browser/animations';
import {RouterModule, Routes} from '@angular/router';
import {ServiceWorkerModule} from '@angular/service-worker';
import {LoadingBarHttpClientModule} from '@ngx-loading-bar/http-client';
import {AngularFontAwesomeModule} from 'angular-font-awesome';
import {ChartModule} from 'angular-highcharts';
import {AngularFireModule} from 'angularfire2';
import {AngularFireAuthModule} from 'angularfire2/auth';
import {AngularFireDatabaseModule} from 'angularfire2/database';
import {AccordionModule, BsDropdownModule, ModalModule, TooltipModule} from 'ngx-bootstrap';
import {Ng2Webstorage} from 'ngx-webstorage';
import {environment} from '../environments/environment';
import {AppComponent} from './app.component';
import { HighlightPipe } from './pipes/highlight.pipe';
import { TestComponent } from './test/test.component';
import {
  AccordionComponent, CacheDisplayComponent,
  CommentComponent,
  CommentSearchResultsComponent, CommentsForWatchRuleComponent, CommentsWithPaginationComponent, ForumGlyphComponent,
  ForumStatComponent,
  LatestRegoringsChildComponent,
  LatestRegoringsComponent, LoadingDecoratorComponent, MediaImageContainerComponent, MediaItemComponent, MediaModalViewComponent,
  MediaViewComponent,
  NotificationSettingsComponent,
  PastesComponent, PasteViewComponent, PlaygroundComponent, RoundedButtonFontawesomeComponent,
  SearchComponent, StatChartComponent,
  StatForWatchRuleComponent,
  TopListComponent, TrendingThreadsComponent,
  UserFileComponent, UserHeaderComponent, UserInfoComponent, UserResultComponent,
  UserSearchResultsComponent, WatchRuleComponent,
  WatchSettingsComponent
} from './components';
import {CommentHeaderPipe, SafeHtmlPipe, SizePipe, TextLimitPipe} from './pipes';
import {MenuItemDirective} from './directives';
import {
  BackendService,
  EntityService, GlyphService,
  LocalPersistenceService,
  MessagingService,
  ServiceWorkerService, StringService,
  UserStatusService
} from './services';

export const routes: Routes = [
  {path: '', redirectTo: 'latest/all', pathMatch: 'full'},
  {
    path: 'latest', component: LatestRegoringsComponent, children: [
      {path: ':forumId', component: LatestRegoringsChildComponent},
    ]
  },
  {path: 'watch-settings', component: WatchSettingsComponent},
  {path: 'notif-settings', component: NotificationSettingsComponent},
  {path: 'media-view/:userId', component: MediaViewComponent},
  {path: 'toplist', component: TopListComponent},
  {
    path: 'forum-stat', component: ForumStatComponent, children: [
      {path: ':slug', component: StatForWatchRuleComponent},
    ]
  },
  {path: 'pastes', component: PastesComponent},
  {
    path: 'search', component: SearchComponent, children: [
      {path: 'user-files', component: UserSearchResultsComponent},
      {path: '24-hr-comments', component: CommentSearchResultsComponent},
      {path: 'saved-comments', component: CommentSearchResultsComponent},
    ]
  },
  {path: 'user-file/:userId', component: UserFileComponent},
  {path: 'trending-threads', component: TrendingThreadsComponent},
  {path: 'playground', component: PlaygroundComponent},
];

@NgModule({
  declarations: [
    AppComponent,
    LatestRegoringsComponent,
    WatchSettingsComponent,
    CommentComponent,
    TopListComponent,
    ForumStatComponent,
    PastesComponent,
    PasteViewComponent,
    CommentHeaderPipe,
    WatchRuleComponent,
    StatChartComponent,
    AccordionComponent,
    CommentsForWatchRuleComponent,
    StatForWatchRuleComponent,
    LatestRegoringsChildComponent,
    LoadingDecoratorComponent,
    NotificationSettingsComponent,
    UserInfoComponent,
    UserFileComponent,
    CommentsWithPaginationComponent,
    MenuItemDirective,
    SafeHtmlPipe,
    UserResultComponent,
    CacheDisplayComponent,
    TextLimitPipe,
    RoundedButtonFontawesomeComponent,
    SearchComponent,
    UserSearchResultsComponent,
    CommentSearchResultsComponent,
    MediaViewComponent,
    MediaModalViewComponent,
    ForumGlyphComponent,
    SizePipe,
    MediaImageContainerComponent,
    MediaItemComponent,
    UserHeaderComponent,
    PlaygroundComponent,
    TrendingThreadsComponent,
    HighlightPipe,
    TestComponent,
  ],
  imports: [
    LoadingBarHttpClientModule,
    TooltipModule.forRoot(),
    RouterModule.forRoot(routes, {useHash: true}),
    AccordionModule.forRoot(),
    ModalModule.forRoot(),
    BsDropdownModule.forRoot(),
    BrowserAnimationsModule,
    BrowserModule,
    HttpClientModule,
    FormsModule,
    AngularFontAwesomeModule,
    ChartModule,
    AngularFireModule.initializeApp(environment.firebase),
    AngularFireDatabaseModule,
    AngularFireAuthModule,
    Ng2Webstorage,
    ServiceWorkerModule.register('./ngsw-worker.js', {enabled: environment.production}),
  ],
  providers: [
    BackendService,
    MessagingService,
    EntityService,
    ServiceWorkerService,
    UserStatusService,
    LocalPersistenceService,
    GlyphService,
    StringService,
    // {provide: RouteReuseStrategy, useClass: CustomRouteReuseStaregy}
  ],
  entryComponents: [
    WatchRuleComponent,
    CommentsForWatchRuleComponent,
    MediaModalViewComponent
  ],
  schemas: [NO_ERRORS_SCHEMA],
  bootstrap: [AppComponent]
})
export class AppModule {
}
