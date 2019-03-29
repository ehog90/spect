import { HttpClientModule } from "@angular/common/http";
import { NgModule, NO_ERRORS_SCHEMA } from "@angular/core";
import { AngularFireModule } from "@angular/fire";
import { AngularFireAuthModule } from "@angular/fire/auth";
import { AngularFireDatabaseModule } from "@angular/fire/database";
import { FormsModule } from "@angular/forms";
import { BrowserModule } from "@angular/platform-browser";
import { BrowserAnimationsModule } from "@angular/platform-browser/animations";
import { ServiceWorkerModule } from "@angular/service-worker";
import { FontAwesomeModule } from '@fortawesome/angular-fontawesome';
import { library } from '@fortawesome/fontawesome-svg-core';
import { fas } from '@fortawesome/free-solid-svg-icons';
import { LoadingBarHttpClientModule } from "@ngx-loading-bar/http-client";
import { ChartModule } from "angular-highcharts";
import { TypeaheadModule } from "ngx-bootstrap";
import { AccordionModule } from "ngx-bootstrap/accordion";
import { BsDropdownModule } from "ngx-bootstrap/dropdown";
import { ModalModule } from "ngx-bootstrap/modal";
import { TooltipModule } from "ngx-bootstrap/tooltip";
import { ClipboardModule } from "ngx-clipboard";
import { DndModule } from "ngx-drag-drop";
import { ToastrModule } from "ngx-toastr";
import { NgxWebstorageModule } from "ngx-webstorage";
import { environment } from "../environments/environment";
import { AppComponent } from "./app.component";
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
  ForumSelectorComponent,
  ForumStatComponent,
  FullScreenDialogWrapperComponent,
  HeatmapComponent,
  HeatmapDialogComponent,
  LastActiveUsersComponent,
  LatestRegoringsChildComponent,
  LatestRegoringsComponent,
  LiveCommentsComponent,
  LoadingDecoratorComponent,
  MediaItemComponent,
  MediaModalViewComponent,
  MediaViewComponent,
  NotificationSettingsComponent,
  PastesComponent,
  PasteViewComponent,
  PlaygroundComponent,
  RoundedButtonFontawesomeComponent,
  SearchComponent,
  SettingsComponent,
  SpectLogoComponent,
  StatChartComponent,
  UserFileComponent,
  UserHeaderComponent,
  UserResultComponent,
  UserSearchResultsComponent,
  UserSearchTypeaheadComponent,
  WatchRuleComponent,
  WatchSettingsComponent
} from "./components";
import { MediaContainerComponent } from './components/media/media-container/media-container.component';
import { ThemeSelectorComponent } from './components/theme-selector/theme-selector.component';
import {
  DisqusReputationStylingDirective,
  ForumColoringDirective,
  MenuItemDirective
} from "./directives";
import {
  CommentHeaderPipe,
  KeywordDisplayPipe,
  ReputationPipe,
  SafeHtmlPipe,
  SizePipe,
  TextLimitPipe
} from "./pipes";
import { RoutingModule } from "./routing/routing.module";
import {
  BackendService,
  GlyphService,
  LocalPersistenceService,
  MessagingService,
  ServerSentEventsService,
  ServiceWorkerService,
  StringService,
  TimezoneService,
  UserManagementService,
  UserStatusService
} from "./services";
import { ThemeService } from "./services/theme.service";

library.add(fas);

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
    CommentResultDialogComponent,
    SettingsComponent,
    LiveCommentsComponent,
    ForumSelectorComponent,
    UserSearchTypeaheadComponent,
    FullScreenDialogWrapperComponent,
    SpectLogoComponent,
    ThemeSelectorComponent,
    MediaContainerComponent
  ],
  imports: [
    LoadingBarHttpClientModule,
    TooltipModule.forRoot(),
    RoutingModule,
    AccordionModule.forRoot(),
    ModalModule.forRoot(),
    BsDropdownModule.forRoot(),
    ToastrModule.forRoot(),
    TypeaheadModule.forRoot(),
    ClipboardModule,
    DndModule,
    FontAwesomeModule,
    BrowserAnimationsModule,
    BrowserModule,
    HttpClientModule,
    FormsModule,
    ChartModule,
    AngularFireModule.initializeApp(environment.firebase),
    AngularFireDatabaseModule,
    AngularFireAuthModule,
    NgxWebstorageModule.forRoot(),
    /*ServiceWorkerModule.register("./ngsw-worker.js", {
      enabled: environment.production
    })*/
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
    TimezoneService,
    ThemeService,
    ServerSentEventsService
  ],
  entryComponents: [
    WatchRuleComponent,
    CommentsForWatchRuleComponent,
    MediaModalViewComponent,
    HeatmapDialogComponent,
    CommentResultDialogComponent,
    ForumEditorDialogComponent,
    FullScreenDialogWrapperComponent,
    MediaContainerComponent,
  ],
  schemas: [NO_ERRORS_SCHEMA],
  bootstrap: [AppComponent]
})
export class AppModule {}
