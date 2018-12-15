import {HttpClientModule} from '@angular/common/http';
import {NgModule, NO_ERRORS_SCHEMA} from '@angular/core';
import {AngularFireModule} from "@angular/fire";
import {AngularFireAuthModule} from "@angular/fire/auth";
import {AngularFireDatabaseModule} from "@angular/fire/database";
import {FormsModule} from '@angular/forms';
import {BrowserModule} from '@angular/platform-browser';
import {BrowserAnimationsModule} from '@angular/platform-browser/animations';
import {RouterModule, Routes} from '@angular/router';
import {ServiceWorkerModule} from '@angular/service-worker';
import {LoadingBarHttpClientModule} from '@ngx-loading-bar/http-client';
import {AngularFontAwesomeModule} from 'angular-font-awesome';
import {ChartModule} from 'angular-highcharts';
import {AccordionModule, BsDropdownModule, ModalModule, TooltipModule} from 'ngx-bootstrap';
import {defineLocale} from 'ngx-bootstrap/chronos';
import {BsDatepickerModule} from 'ngx-bootstrap/datepicker';
import {huLocale} from 'ngx-bootstrap/locale';
import {ClipboardModule} from "ngx-clipboard";
import {DndModule} from "ngx-drag-drop";
import {ToastrModule} from "ngx-toastr";
import {NgxWebstorageModule} from 'ngx-webstorage';
import {environment} from '../environments/environment';
import {AppComponent} from './app.component';
import {
  AccordionComponent,
  ActiveUserComponent,
  BenchmarkChartComponent,
  BulkLabelEditorComponent,
  CacheDisplayComponent,
  CommentsForWatchRuleComponent,
  CommentsWithPaginationComponent,
  CommentComponent,
  CommentResultDialogComponent,
  CommentSearchResultsComponent,
  ForumEditorDialogComponent,
  ForumGlyphComponent,
  ForumStatComponent,
  HeatmapComponent,
  HeatmapDialogComponent,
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
  UserFileComponent,
  UserHeaderComponent,
  UserResultComponent,
  UserSearchResultsComponent,
  WatchRuleComponent,
  WatchSettingsComponent
} from './components';
import {DisqusReputationStylingDirective, MenuItemDirective} from './directives';
import {ForumColoringDirective} from './directives';
import {CommentHeaderPipe, KeywordDisplayPipe, ReputationPipe, SafeHtmlPipe, SizePipe, TextLimitPipe} from './pipes';
import {
  BackendService,
  GlyphService,
  LocalPersistenceService,
  MessagingService,
  ServiceWorkerService, StringService, UserManagementService,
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
  {path: 'recent-active-users', component: LastActiveUsersComponent},
  {path: 'notif-settings', component: NotificationSettingsComponent},
  {path: 'media-view/:userId', component: MediaViewComponent},
  {
    path: 'forum-stat/:slug', component: ForumStatComponent
  },
  {path: 'pastes', component: PastesComponent},
  {path: 'bulk-label-editor', component: BulkLabelEditorComponent},
  {
    path: 'search', component: SearchComponent, children: [
      {path: 'user-files', component: UserSearchResultsComponent},
      {path: 'TTL', component: CommentSearchResultsComponent},
      {path: 'SELECTIVE_PERMANENT', component: CommentSearchResultsComponent},
    ]
  },
  {path: 'user-file/:userId', component: UserFileComponent},
  {path: 'playground', component: PlaygroundComponent},
];

defineLocale('hu', huLocale);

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
    LatestRegoringsChildComponent,
    LoadingDecoratorComponent,
    NotificationSettingsComponent,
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
    HeatmapComponent,
    HeatmapDialogComponent,
    ForumEditorDialogComponent,
    ForumColoringDirective,
    ReputationPipe,
    DisqusReputationStylingDirective,
    KeywordDisplayPipe,
    BenchmarkChartComponent,
    BulkLabelEditorComponent,
    CommentResultDialogComponent
  ],
  imports: [
    LoadingBarHttpClientModule,
    TooltipModule.forRoot(),
    RouterModule.forRoot(routes, {useHash: true}),
    AccordionModule.forRoot(),
    ModalModule.forRoot(),
    BsDropdownModule.forRoot(),
    ToastrModule.forRoot(),
    BsDatepickerModule.forRoot(),
    ClipboardModule,
    DndModule,
    BrowserAnimationsModule,
    BrowserModule,
    HttpClientModule,
    FormsModule,
    AngularFontAwesomeModule,
    ChartModule,
    AngularFireModule.initializeApp(environment.firebase),
    AngularFireDatabaseModule,
    AngularFireAuthModule,
    NgxWebstorageModule.forRoot(),
    ServiceWorkerModule.register('./ngsw-worker.js', {enabled: environment.production}),
  ],
  providers: [
    BackendService,
    MessagingService,
    UserManagementService,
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
    CommentResultDialogComponent,
    ForumEditorDialogComponent,
  ],
  schemas: [NO_ERRORS_SCHEMA],
  bootstrap: [AppComponent]
})
export class AppModule {
}
