import { CommonModule } from '@angular/common';
import { provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { NgModule, NO_ERRORS_SCHEMA } from '@angular/core';
import { AngularFireModule } from '@angular/fire/compat';
import { AngularFireAuthModule } from '@angular/fire/compat/auth';
import { AngularFireDatabaseModule } from '@angular/fire/compat/database';
import { FormsModule } from '@angular/forms';
import { BrowserModule } from '@angular/platform-browser';
import { BrowserAnimationsModule } from '@angular/platform-browser/animations';
import { RouterModule } from '@angular/router';
import { NgxsReduxDevtoolsPluginModule } from '@ngxs/devtools-plugin';
import { AccordionComponent } from '@components/accordion/accordion.component';
import { ActiveUserComponent } from '@components/active-user/active-user.component';
import { BenchmarkChartComponent } from '@components/benchmark-chart/benchmark-chart.component';
import { CommentResultDialogComponent } from '@components/comment-result-dialog/comment-result-dialog.component';
import { CommentComponent } from '@components/comment/comment.component';
import { CommentsWithPaginationComponent } from '@components/comments-with-pagination/comments-with-pagination.component';
import { CacheDisplayComponent } from '@components/files/cache-display/cache-display.component';
import { UserFileComponent } from '@components/files/user-file/user-file.component';
import { UserHeaderComponent } from '@components/files/user-header/user-header.component';
import { UserResultComponent } from '@components/files/user-result/user-result.component';
import { ForumEditorDialogComponent } from '@components/forum-editor-dialog/forum-editor-dialog.component';
import { ForumGlyphComponent } from '@components/forum-glyph/forum-glyph.component';
import { ForumStatComponent } from '@components/forum-stat/forum-stat.component';
import { FullScreenDialogWrapperComponent } from '@components/full-screen-dialog-wrapper/full-screen-dialog-wrapper';
import { HeatmapDialogComponent } from '@components/heatmap/heatmap-dialog/heatmap-dialog.component';
import { HeatmapComponent } from '@components/heatmap/heatmap/heatmap.component';
import { LastActiveUsersComponent } from '@components/last-active-users/last-active-users.component';
import { LatestRegoringsChildComponent } from '@components/latest-regorings-child/latest-regorings-child.component';
import { LatestRegoringsComponent } from '@components/latest-regorings/latest-regorings.component';
import { LoadingDecoratorComponent } from '@components/loading-decorator/loading-decorator.component';
import { MediaContainerComponent } from '@components/media/media-container/media-container.component';
import { MediaItemComponent } from '@components/media/media-item/media-item.component';
import { MediaModalViewComponent } from '@components/media/media-modal-view/media-modal-view.component';
import { MediaViewComponent } from '@components/media/media-view/media-view.component';
import { PasteViewComponent } from '@components/paste-view/paste-view.component';
import { PastesComponent } from '@components/pastes/pastes.component';
import { PlaygroundComponent } from '@components/playground/playground.component';
import { RoundedButtonComponent } from '@components/rounded-button/rounded-button.component';
import { UserSearchTypeaheadComponent } from '@components/search/user-search-typeahead/user-search-typeahead.component';
import { SettingsComponent } from '@components/settings/settings.component';
import { SpectLogoComponent } from '@components/spect-logo/spect-logo.component';
import { ThemeSelectorComponent } from '@components/theme-selector/theme-selector.component';
import { ThreadsComponent } from '@components/thread/threads/threads.component';
import { WatchSettingsComponent } from '@components/watch-settings/watch-settings.component';
import { DisqusReputationStylingDirective } from '@directives/disqus-reputation-styling.directive';
import { ForumColoringDirective } from '@directives/forum-coloring.directive';
import { MenuItemDirective } from '@directives/menu-item.directive';
import { routes } from '@eouting/routes';
import { FaIconLibrary, FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { library } from '@fortawesome/fontawesome-svg-core';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { LoadingBarHttpClientModule } from '@ngx-loading-bar/http-client';
import { CommentHeaderPipe } from '@pipes/comment-header.pipe';
import { KeywordDisplayPipe } from '@pipes/keyword-display.pipe';
import { ReputationPipe } from '@pipes/reputation.pipe';
import { SafeHtmlPipe } from '@pipes/safe-html.pipe';
import { SizePipe } from '@pipes/size.pipe';
import { TextLimitPipe } from '@pipes/text-limit.pipe';
import { BackendService } from '@services/backend.service';
import { CommentDataService } from '@services/data/comment-data.service';
import { EssentialDataService } from '@services/data/essential-data.service';
import { ThreadDataService } from '@services/data/thread-data.service';
import { UserDataService } from '@services/data/user-data.service';
import { VoteService } from '@services/data/vote.service';
import { ModalWindowService } from '@services/modal-window.service';
import { ServerSentEventsService } from '@services/server-sent-events.service';
import { ThemeService } from '@services/theme.service';
import { TimezoneService } from '@services/timezone.service';
import { UserManagementService } from '@services/user-management.service';
import { UserStatusService } from '@services/user-status.service';
import { ChartModule } from 'angular-highcharts';
import { environment } from 'environments/environment';
import { AccordionModule } from 'ngx-bootstrap/accordion';
import { BsDropdownModule } from 'ngx-bootstrap/dropdown';
import { ModalModule } from 'ngx-bootstrap/modal';
import { PopoverModule } from 'ngx-bootstrap/popover';
import { TooltipModule } from 'ngx-bootstrap/tooltip';
import { TypeaheadModule } from 'ngx-bootstrap/typeahead';
import { ClipboardModule } from 'ngx-clipboard';
import { ToastrModule } from 'ngx-toastr';

import { AppComponent } from './app.component';
import { AnnouncementComponent } from './components/announcement/announcement.component';
import { ForumHighchartsComponent } from './components/forum-highcharts/forum-highcharts.component';
import { InputContainerComponent } from './components/input/input-container/input-container.component';
import { LastByUserComponent } from './components/last-by-user/last-by-user.component';
import { LiveStatInfoboxComponent } from './components/live-stat-infobox/live-stat-infobox.component';
import { LiveTestComponent } from './components/live-test/live-test.component';
import { MainScreenComponent } from './components/main-screen/main-screen.component';
import { RangeSelectorComponent } from './components/range-selector/range-selector.component';
import { CommentSearchComponent } from './components/search/comment-search/comment-search.component';
import { ForumSearchTypeaheadComponent } from './components/search/forum-search-typeahead/forum-search-typeahead.component';
import { UserSearchComponent } from './components/search/user-search/user-search.component';
import { ThreadResultComponent } from './components/thread/thread-result/thread-result.component';
import { ThreadSearchTypeaheadComponent } from './components/thread/thread-search-typeahead/thread-search-typeahead.component';
import { ThreadViewComponent } from './components/thread/thread-view/thread-view.component';
import { TopCommentsComponent } from './components/top-comments/top-comments.component';
import { UserBadgeComponent } from './components/user-badge/user-badge.component';
import { UserEntryComponent } from './components/user-entry/user-entry.component';
import { VoteGlyphComponent } from './components/vote-glyph/vote-glyph.component';
import { VoteViewComponent } from './components/vote-view/vote-view.component';
import { ProfilePictureDirective } from './directives/profile-picture.directive';
import { MediaDataService } from './services/data/media-data.service';
import { ForumBadgeComponent } from './components/forum-badge/forum-badge.component';
import { FirebaseService } from '@services/firebase.service';
import { BackfillPageComponent } from './components/backfill-page/backfill-page.component';
import { CommentBackfillDataService } from '@services/data/comment-backfill-data.service';
import { ParenthesisPipe } from './pipes/parenthesis.pipe';
import { SvgGlyphComponent } from './components/svg-glyph/svg-glyph.component';
import { DisqusIconComponent } from './components/icons/disqus-icon/disqus-icon.component';
import { AppsMoreIconComponent } from './components/icons/apps-more-icon/apps-more-icon.component';
import { NgxsModule } from '@ngxs/store';
import { ChartState } from './store/chart/chart.state';
import { NgxsStoragePluginModule } from '@ngxs/storage-plugin';
import { UserState } from './store/user/user.state';
import { MainScreenState } from './store/main-screen/main-screen.state';
import { SpeechState } from './store/speech/speech.state';
import { SpeechIconComponent } from './components/icons/speech-icon/speech-icon.component';
import { ToggleComponent } from './components/toggle/toggle.component';
import { GenericState } from './store/generic/generic.state';
library.add(fas);

import { hu } from 'date-fns/locale';
import { setDefaultOptions } from 'date-fns/setDefaultOptions';
import { FormatToNowPipe } from './pipes/format-to-now.pipe';
import { CommentState } from './store/comment/comment.state';
import { InputThrottleDirective } from './directives/input-throttle.directive';
setDefaultOptions({ locale: hu });
import { provideFirebaseApp, initializeApp } from '@angular/fire/app';
import { provideMessaging, getMessaging } from '@angular/fire/messaging';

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
      AccordionComponent,
      LatestRegoringsChildComponent,
      LoadingDecoratorComponent,
      SettingsComponent,
      UserFileComponent,
      CommentsWithPaginationComponent,
      MenuItemDirective,
      SafeHtmlPipe,
      UserResultComponent,
      CacheDisplayComponent,
      TextLimitPipe,
      RoundedButtonComponent,
      MediaViewComponent,
      MediaModalViewComponent,
      ForumGlyphComponent,
      SizePipe,
      FormatToNowPipe,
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
      CommentResultDialogComponent,
      UserSearchTypeaheadComponent,
      FullScreenDialogWrapperComponent,
      SpectLogoComponent,
      ThemeSelectorComponent,
      MediaContainerComponent,
      LiveTestComponent,
      ThreadsComponent,
      ThreadSearchTypeaheadComponent,
      VoteViewComponent,
      ThreadViewComponent,
      LastByUserComponent,
      UserEntryComponent,
      ProfilePictureDirective,
      CommentSearchComponent,
      InputContainerComponent,
      ForumSearchTypeaheadComponent,
      ThreadResultComponent,
      MainScreenComponent,
      AnnouncementComponent,
      UserBadgeComponent,
      TopCommentsComponent,
      RangeSelectorComponent,
      LiveStatInfoboxComponent,
      UserSearchComponent,
      VoteGlyphComponent,
      ForumHighchartsComponent,
      ForumBadgeComponent,
      BackfillPageComponent,
      ParenthesisPipe,
      SvgGlyphComponent,
      DisqusIconComponent,
      AppsMoreIconComponent,
      SpeechIconComponent,
      ToggleComponent,
      InputThrottleDirective,
   ],
   schemas: [NO_ERRORS_SCHEMA],
   bootstrap: [AppComponent],
   imports: [
      CommonModule,
      LoadingBarHttpClientModule,
      TooltipModule.forRoot(),
      RouterModule.forRoot(routes, {
         useHash: true,
         anchorScrolling: 'enabled',
      }),
      AccordionModule.forRoot(),
      ModalModule.forRoot(),
      BsDropdownModule.forRoot(),
      ToastrModule.forRoot(),
      TypeaheadModule.forRoot(),
      PopoverModule.forRoot(),
      ClipboardModule,
      FontAwesomeModule,
      BrowserAnimationsModule,
      BrowserModule,
      FormsModule,
      ChartModule,
      AngularFireModule.initializeApp(environment.firebase),
      AngularFireDatabaseModule,
      AngularFireAuthModule,
      NgxsModule.forRoot([ChartState, UserState, MainScreenState, SpeechState, GenericState, CommentState]),
      NgxsReduxDevtoolsPluginModule.forRoot(),
      NgxsStoragePluginModule.forRoot({ keys: ['chart', 'user', 'mainScreen', 'tts', 'generic', 'comment'] }),
   ],
   providers: [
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
   ],
})
export class AppModule {
   constructor(faIconLib: FaIconLibrary) {
      faIconLib.addIconPacks(fas);
   }
}
