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
import {AccordionModule, BsDropdownModule, ModalModule, TooltipModule, TypeaheadModule} from 'ngx-bootstrap';
import {Ng2Webstorage} from 'ngx-webstorage';
import {environment} from '../environments/environment';
import {AppComponent} from './app.component';
import {
  AccordionComponent,
  ActiveUserComponent,
  CacheDisplayComponent,
  CanvasImageComponent,
  CommentsForWatchRuleComponent,
  CommentsWithPaginationComponent,
  CommentComponent,
  CommentSearchResultsComponent,
  ForumGlyphComponent,
  ForumStatComponent,
  HeatmapComponent,
  HeatmapDialogComponent,
  InlineUserEntryComponent,
  LastActiveUsersComponent,
  LatestRegoringsChildComponent,
  LatestRegoringsComponent,
  LoadingDecoratorComponent,
  MediaImageContainerComponent,
  MediaItemComponent,
  MediaModalViewComponent,
  MediaViewComponent,
  NotificationSettingsComponent,
  PastesComponent,
  PasteViewComponent,
  PlaygroundComponent,
  RoundedButtonFontawesomeComponent,
  SearchComponent,
  StatChartComponent,
  StatForWatchRuleComponent,
  UserFileComponent,
  UserHeaderComponent,
  UserInfoComponent,
  UserResultComponent,
  UserSearchResultsComponent,
  WatchRuleComponent,
  WatchSettingsComponent
} from './components';
import { ForumEditorDialogComponent } from './components/forum-editor-dialog/forum-editor-dialog.component';
import {MenuItemDirective} from './directives';
import {CommentHeaderPipe, SafeHtmlPipe, SizePipe, TextLimitPipe} from './pipes';
import {
  BackendService,
  EntityService, GlyphService,
  LocalPersistenceService,
  MessagingService,
  ServiceWorkerService, StringService,
  UserStatusService
} from './services';
import { ForumColoringDirective } from './directives/forum-coloring.directive';

export const routes: Routes = [
  {path: '', redirectTo: 'latest/all', pathMatch: 'full'},
  {
    path: 'latest', component: LatestRegoringsComponent, children: [
      {path: ':forumId', component: LatestRegoringsChildComponent},
    ]
  },
  {path: 'watch-settings', component: WatchSettingsComponent},
  {path: 'recent-active-users', component: LastActiveUsersComponent},
  {path: 'notif-settings', component: NotificationSettingsComponent},
  {path: 'media-view/:userId', component: MediaViewComponent},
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
  {path: 'playground', component: PlaygroundComponent},
];

@NgModule({
  declarations: [
    AppComponent,
    LatestRegoringsComponent,
    WatchSettingsComponent,
    CommentComponent,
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
    LastActiveUsersComponent,
    ActiveUserComponent,
    CanvasImageComponent,
    HeatmapComponent,
    HeatmapDialogComponent,
    InlineUserEntryComponent,
    ForumEditorDialogComponent,
    ForumColoringDirective,
  ],
  imports: [
    LoadingBarHttpClientModule,
    TooltipModule.forRoot(),
    RouterModule.forRoot(routes, {useHash: true}),
    AccordionModule.forRoot(),
    ModalModule.forRoot(),
    BsDropdownModule.forRoot(),
    TypeaheadModule.forRoot(),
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
    MediaModalViewComponent,
    HeatmapDialogComponent,
    ForumEditorDialogComponent,
  ],
  schemas: [NO_ERRORS_SCHEMA],
  bootstrap: [AppComponent]
})
export class AppModule {
}
