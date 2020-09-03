import { Routes } from '@angular/router';
import { UserFileComponent } from '@components/files/user-file/user-file.component';
import { ForumStatComponent } from '@components/forum-stat/forum-stat.component';
import { LastActiveUsersComponent } from '@components/last-active-users/last-active-users.component';
import { LatestRegoringsChildComponent } from '@components/latest-regorings-child/latest-regorings-child.component';
import { LatestRegoringsComponent } from '@components/latest-regorings/latest-regorings.component';
import { LiveTestComponent } from '@components/live-test/live-test.component';
import { MainScreenComponent } from '@components/main-screen/main-screen.component';
import { MediaViewComponent } from '@components/media/media-view/media-view.component';
import { PastesComponent } from '@components/pastes/pastes.component';
import { PlaygroundComponent } from '@components/playground/playground.component';
import { CommentSearchComponent } from '@components/search/comment-search/comment-search.component';
import { SearchComponent } from '@components/search/search/search.component';
import { UserSearchResultsComponent } from '@components/search/user-search-results/user-search-results.component';
import { SettingsComponent } from '@components/settings/settings.component';
import { ThreadViewComponent } from '@components/thread/thread-view/thread-view.component';
import { ThreadsComponent } from '@components/thread/threads/threads.component';
import { WatchSettingsComponent } from '@components/watch-settings/watch-settings.component';

import { TopCommentsComponent } from './../components/top-comments/top-comments.component';

export const routes: Routes = [
   { path: '', redirectTo: 'main', pathMatch: 'full' },
   { path: 'main', component: MainScreenComponent },
   {
      path: 'latest',
      component: LatestRegoringsComponent,
      children: [
         {
            path: ':forumId',
            component: LatestRegoringsChildComponent,
         },
      ],
   },
   { path: 'watch-settings', component: WatchSettingsComponent },
   {
      path: 'recent-active-users',
      component: LastActiveUsersComponent,
   },
   { path: 'settings', component: SettingsComponent },
   { path: 'media-view/:userId', component: MediaViewComponent },
   { path: 'threads', component: ThreadsComponent },
   { path: 'thread-view', component: ThreadViewComponent },
   { path: 'live-test', component: LiveTestComponent },
   { path: 'top-comments', component: TopCommentsComponent },
   {
      path: 'forum-stat/:slug',
      component: ForumStatComponent,
   },
   { path: 'pastes', component: PastesComponent },
   {
      path: 'search',
      component: SearchComponent,
      children: [
         {
            path: 'user-files',
            component: UserSearchResultsComponent,
         },
      ],
   },
   {
      path: 'comment-search',
      component: CommentSearchComponent,
   },
   { path: 'user-file/:userId', component: UserFileComponent },
   { path: 'playground', component: PlaygroundComponent },
];
