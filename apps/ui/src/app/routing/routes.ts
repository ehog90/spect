import { Routes } from "@angular/router";

import {
  BulkLabelEditorComponent,
  CommentSearchResultsComponent,
  ForumStatComponent,
  LastActiveUsersComponent,
  LatestRegoringsChildComponent,
  LatestRegoringsComponent,
  LiveCommentsComponent,
  MediaViewComponent,
  NotificationSettingsComponent,
  PastesComponent,
  PlaygroundComponent,
  SearchComponent,
  SettingsComponent,
  UserFileComponent,
  UserSearchResultsComponent,
  WatchSettingsComponent
} from "../components";

export const routes: Routes = [
  { path: "", redirectTo: "latest/all", pathMatch: "full" },
  {
    path: "latest",
    component: LatestRegoringsComponent,
    children: [{ path: ":forumId", component: LatestRegoringsChildComponent }]
  },
  { path: "watch-settings", component: WatchSettingsComponent },
  { path: "recent-active-users", component: LastActiveUsersComponent },
  { path: "notif-settings", component: NotificationSettingsComponent },
  { path: "media-view/:userId", component: MediaViewComponent },
  {
    path: "forum-stat/:slug",
    component: ForumStatComponent
  },
  { path: "pastes", component: PastesComponent },
  { path: "bulk-label-editor", component: BulkLabelEditorComponent },
  {
    path: "search",
    component: SearchComponent,
    children: [
      { path: "user-files", component: UserSearchResultsComponent },
      { path: "TTL", component: CommentSearchResultsComponent },
      { path: "SELECTIVE_PERMANENT", component: CommentSearchResultsComponent }
    ]
  },
  { path: "user-file/:userId", component: UserFileComponent },
  { path: "playground", component: PlaygroundComponent },
  { path: "settings", component: SettingsComponent },
  { path: "live-comments", component: LiveCommentsComponent }
];
