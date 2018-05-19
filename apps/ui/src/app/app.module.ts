import {BrowserModule} from '@angular/platform-browser';
import {NgModule, NO_ERRORS_SCHEMA} from '@angular/core';
import {AppComponent} from './app.component';
import {LatestRegoringsComponent} from './latest-regorings/latest-regorings.component';
import {RouterModule, Routes} from '@angular/router';
import {BackendService} from './services/backend.service';
import {HttpClientModule} from '@angular/common/http';
import {WatchSettingsComponent} from './watch-settings/watch-settings.component';
import {FormsModule} from '@angular/forms';
import {MessagingService} from './messaging.service';
import {AngularFontAwesomeModule} from 'angular-font-awesome';
import {CommentComponent} from './comment/comment.component';
import {TopListComponent} from './top-list/top-list.component';
import {ChartModule} from 'angular-highcharts';
import {ForumStatComponent} from './forum-stat/forum-stat.component';
import {AccordionModule, BsDropdownModule, ModalModule, TooltipModule} from 'ngx-bootstrap';
import {PastesComponent} from './pastes/pastes.component';
import {PasteViewComponent} from './paste-view/paste-view.component';
import {CommentHeaderPipe} from './comment-header.pipe';
import {BrowserAnimationsModule} from '@angular/platform-browser/animations';
import {WatchRuleComponent} from './watch-rule/watch-rule.component';
import {StatChartComponent} from './stat-chart/stat-chart.component';
import {AccordionComponent} from './accordion/accordion.component';
import {CommentsForWatchRuleComponent} from './comments-for-watch-rule/comments-for-watch-rule.component';
import {StatForWatchRuleComponent} from './stat-for-watch-rule/stat-for-watch-rule.component';
import {LoadingBarHttpClientModule} from '@ngx-loading-bar/http-client';
import {EntityService} from './entity.service';
import {LatestRegoringsChildComponent} from './latest-regorings-child/latest-regorings-child.component';
import {LoadingDecoratorComponent} from './loading-decorator/loading-decorator.component';
import {environment} from '../environments/environment';
import {AngularFireAuthModule} from 'angularfire2/auth';
import {AngularFireDatabaseModule} from 'angularfire2/database';
import {AngularFireModule} from 'angularfire2';
import {NotificationSettingsComponent} from './notification-settings/notification-settings.component';
import {ServiceWorkerService} from './service-worker.service';
import {UserSearchComponent} from './files/user-search/user-search.component';
import {UserInfoComponent} from './files/user-info/user-info.component';
import {UserFileComponent} from './files/user-file/user-file.component';
import {CommentsWithPaginationComponent} from './comments-with-pagination/comments-with-pagination.component';
import {Ng2Webstorage} from 'ngx-webstorage';
import {MenuItemDirective} from './menu-item.directive';
import {CommentSearchComponent} from './comment-search/comment-search.component';
import {SafeHtmlPipe} from './safe-html.pipe';
import {UserResultComponent} from './files/user-result/user-result.component';
import {CacheDisplayComponent} from './files/cache-display/cache-display.component';
import {TextLimitPipe} from './text-limit.pipe';
import {RoundedButtonFontawesomeComponent} from './rounded-button-fontawesome/rounded-button-fontawesome.component';
import {WatchedEntityHelperService} from './services/watched-entity-helper.service';
import {ThemingService} from './services/theming.service';
import {LocalPersistenceService} from './services/local-persistence.service';
import { ServiceWorkerModule } from '@angular/service-worker';

export const routes: Routes = [
  {path: '', redirectTo: 'latest/all', pathMatch: 'full'},
  {
    path: 'latest', component: LatestRegoringsComponent, children: [
      {path: ':forumId', component: LatestRegoringsChildComponent},
    ]
  },
  {path: 'watch-settings', component: WatchSettingsComponent},
  {path: 'notif-settings', component: NotificationSettingsComponent},
  {path: 'toplist', component: TopListComponent},
  {
    path: 'forum-stat', component: ForumStatComponent, children: [
      {path: ':slug', component: StatForWatchRuleComponent},
    ]
  },
  {path: 'pastes', component: PastesComponent},
  {path: 'comment-search/:where', component: CommentSearchComponent},
  {path: 'comment-search/:where/:searchString', component: CommentSearchComponent},
  {path: 'user-search', component: UserSearchComponent},
  {path: 'user-search/:searchString', component: UserSearchComponent},
  {path: 'user-file/:userId', component: UserFileComponent},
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
    UserSearchComponent,
    UserInfoComponent,
    UserFileComponent,
    CommentsWithPaginationComponent,
    MenuItemDirective,
    CommentSearchComponent,
    SafeHtmlPipe,
    UserResultComponent,
    CacheDisplayComponent,
    TextLimitPipe,
    RoundedButtonFontawesomeComponent,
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
    ServiceWorkerModule.register('/ngsw-worker.js', { enabled: environment.production }),
  ],
  providers: [
    BackendService,
    MessagingService,
    EntityService,
    ServiceWorkerService,
    WatchedEntityHelperService,
    ThemingService,
    LocalPersistenceService
  ],
  entryComponents: [
    WatchRuleComponent,
    CommentsForWatchRuleComponent
  ],
  schemas: [NO_ERRORS_SCHEMA],
  bootstrap: [AppComponent]
})
export class AppModule {
}
