///<reference path="components/latest-regorings/latest-regorings.component.ts"/>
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
import {AccordionComponent} from './components/accordion/accordion.component';
import {CommentComponent} from './components/comment/comment.component';
import {CommentsForWatchRuleComponent} from './components/comments-for-watch-rule/comments-for-watch-rule.component';
import {CommentsWithPaginationComponent} from './components/comments-with-pagination/comments-with-pagination.component';
import {CacheDisplayComponent} from './components/files/cache-display/cache-display.component';
import {UserFileComponent} from './components/files/user-file/user-file.component';
import {UserHeaderComponent} from './components/files/user-header/user-header.component';
import {UserInfoComponent} from './components/files/user-info/user-info.component';
import {UserResultComponent} from './components/files/user-result/user-result.component';
import {ForumGlyphComponent} from './components/forum-glyph/forum-glyph.component';
import {ForumStatComponent} from './components/forum-stat/forum-stat.component';
import {LatestRegoringsChildComponent} from './components/latest-regorings-child/latest-regorings-child.component';
import {LatestRegoringsComponent} from './components/latest-regorings/latest-regorings.component';
import {LoadingDecoratorComponent} from './components/loading-decorator/loading-decorator.component';
import {MediaImageContainerComponent} from './components/media/media-image-container/media-image-container.component';
import {MediaItemComponent} from './components/media/media-item/media-item.component';
import {MediaModalViewComponent} from './components/media/media-modal-view/media-modal-view.component';
import {MediaViewComponent} from './components/media/media-view/media-view.component';
import {NotificationSettingsComponent} from './components/notification-settings/notification-settings.component';
import {PasteViewComponent} from './components/paste-view/paste-view.component';
import {PastesComponent} from './components/pastes/pastes.component';
import {PlaygroundComponent} from './components/playground/playground.component';
import {RoundedButtonFontawesomeComponent} from './components/rounded-button-fontawesome/rounded-button-fontawesome.component';
import {CommentSearchResultsComponent} from './components/search/comment-search-results/comment-search-results.component';
import {SearchComponent} from './components/search/search/search.component';
import {UserSearchResultsComponent} from './components/search/user-search-results/user-search-results.component';
import {StatChartComponent} from './components/stat-chart/stat-chart.component';
import {StatForWatchRuleComponent} from './components/stat-for-watch-rule/stat-for-watch-rule.component';
import {TopListComponent} from './components/top-list/top-list.component';
import {WatchRuleComponent} from './components/watch-rule/watch-rule.component';
import {WatchSettingsComponent} from './components/watch-settings/watch-settings.component';
import {MenuItemDirective} from './directives/menu-item.directive';
import {CommentHeaderPipe} from './pipes/comment-header.pipe';
import {SafeHtmlPipe} from './pipes/safe-html.pipe';
import {SizePipe} from './pipes/size.pipe';
import {TextLimitPipe} from './pipes/text-limit.pipe';
import {BackendService} from './services/backend.service';
import {EntityService} from './services/entity.service';
import {GlyphService} from './services/glyph.service';
import {LocalPersistenceService} from './services/local-persistence.service';
import {MessagingService} from './services/messaging.service';
import {ServiceWorkerService} from './services/service-worker.service';
import {StringService} from './services/string.service';
import {UserStatusService} from './services/user-status.service';
import { TrendingThreadsComponent } from './components/trending-threads/trending-threads.component';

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
