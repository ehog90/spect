import { HttpClientModule } from "@angular/common/http";
import { NgModule, NO_ERRORS_SCHEMA } from "@angular/core";
import { AngularFireModule } from "@angular/fire";
import { AngularFireAuthModule } from "@angular/fire/auth";
import { AngularFireDatabaseModule } from "@angular/fire/database";
import { FormsModule } from "@angular/forms";
import { BrowserModule } from "@angular/platform-browser";
import { BrowserAnimationsModule } from "@angular/platform-browser/animations";
import { ServiceWorkerModule } from "@angular/service-worker";
import { LoadingBarHttpClientModule } from "@ngx-loading-bar/http-client";
import { AngularFontAwesomeModule } from "angular-font-awesome";
import { ChartModule } from "angular-highcharts";
import { AccordionModule } from "ngx-bootstrap/accordion";
import { defineLocale } from "ngx-bootstrap/chronos";
import { BsDatepickerModule } from "ngx-bootstrap/datepicker";
import { BsDropdownModule } from "ngx-bootstrap/dropdown";
import { huLocale } from "ngx-bootstrap/locale";
import { ModalModule } from "ngx-bootstrap/modal";
import { TooltipModule } from "ngx-bootstrap/tooltip";
import { ClipboardModule } from "ngx-clipboard";
import { DndModule } from "ngx-drag-drop";
import { ToastrModule } from "ngx-toastr";
import { NgxWebstorageModule } from "ngx-webstorage";

import { TypeaheadModule } from "ngx-bootstrap";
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
  StatChartComponent,
  UserFileComponent,
  UserHeaderComponent,
  UserResultComponent,
  UserSearchResultsComponent,
  UserSearchTypeaheadComponent,
  WatchRuleComponent,
  WatchSettingsComponent
} from "./components";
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
  ServiceWorkerService,
  StringService,
  TimezoneService,
  UserManagementService,
  UserStatusService
} from "./services";
defineLocale("hu", huLocale);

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
    FullScreenDialogWrapperComponent
  ],
  imports: [
    LoadingBarHttpClientModule,
    TooltipModule.forRoot(),
    RoutingModule,
    AccordionModule.forRoot(),
    ModalModule.forRoot(),
    BsDropdownModule.forRoot(),
    ToastrModule.forRoot(),
    BsDatepickerModule.forRoot(),
    TypeaheadModule.forRoot(),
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
    ServiceWorkerModule.register("./ngsw-worker.js", {
      enabled: environment.production
    })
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
    TimezoneService
  ],
  entryComponents: [
    WatchRuleComponent,
    CommentsForWatchRuleComponent,
    MediaModalViewComponent,
    HeatmapDialogComponent,
    CommentResultDialogComponent,
    ForumEditorDialogComponent,
    FullScreenDialogWrapperComponent,
  ],
  schemas: [NO_ERRORS_SCHEMA],
  bootstrap: [AppComponent]
})
export class AppModule {}
