import { Routes } from '@angular/router';
import { AppShellComponent } from '@components/app-shell/app-shell.component';
import { BackfillPageComponent } from '@components/backfill-page/backfill-page.component';
import { CadreSheetComponent } from '@components/cadre-sheets/cadre-sheet/cadre-sheet.component';
import { ForumStatComponent } from '@components/forum-stat/forum-stat.component';
import { LastActiveUsersComponent } from '@components/last-active-users/last-active-users.component';
import { LatestRegoringsChildComponent } from '@components/latest-regorings-child/latest-regorings-child.component';
import { LatestRegoringsComponent } from '@components/latest-regorings/latest-regorings.component';
import { LiveCommentFlowComponent } from '@components/live-comment-flow/live-comment-flow.component';
import { MainScreenComponent } from '@components/main-screen/main-screen.component';
import { MediaViewComponent } from '@components/media/media-view/media-view.component';
import { PlaygroundComponent } from '@components/playground/playground.component';
import { CommentSearchComponent } from '@components/search/comment-search/comment-search.component';
import { SavedSearchesComponent } from '@components/search/saved-searches/saved-searches.component';
import { UserSearchComponent } from '@components/search/user-search/user-search.component';
import { SettingsComponent } from '@components/settings/settings.component';
import { ThreadDetailsComponent } from '@components/thread/thread-details/thread-details.component';
import { ThreadViewComponent } from '@components/thread/thread-view/thread-view.component';
import { ThreadsComponent } from '@components/thread/threads/threads.component';
import { WatchSettingsComponent } from '@components/watch-settings/watch-settings.component';

import { TopCommentsComponent } from './../components/top-comments/top-comments.component';

export const routes: Routes = [
   // Hector has a full-screen layout of its own; its links lead into the shell's pages and back.
   {
      path: 'chat',
      loadComponent: () =>
         import('@components/chat/page/chat-workspace/chat-workspace.component').then((m) => m.ChatWorkspaceComponent),
   },
   {
      path: '',
      component: AppShellComponent,
      children: [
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
         // Eager, so opening it from a thread card switches pages at once; the page shows its own loading state.
         { path: 'thread/:threadId', component: ThreadDetailsComponent },
         { path: 'live-comment-flow', component: LiveCommentFlowComponent },
         { path: 'live-test', redirectTo: 'live-comment-flow' },
         { path: 'top-comments', component: TopCommentsComponent },
         {
            path: 'forum-stat/:slug',
            component: ForumStatComponent,
         },
         {
            path: 'places',
            loadComponent: () =>
               import('@components/places-page/places-page.component').then((m) => m.PlacesPageComponent),
         },
         {
            path: 'comment-search',
            component: CommentSearchComponent,
         },
         {
            path: 'user-search',
            component: UserSearchComponent,
         },
         { path: 'saved-searches', component: SavedSearchesComponent },
         {
            path: 'interactions',
            loadComponent: () => import('@components/interactions/interactions.component').then(m => m.InteractionsComponent),
         },
         {
            path: 'interactions/:target/:mode/:view',
            loadComponent: () => import('@components/interactions/interactions.component').then(m => m.InteractionsComponent),
         },
         { path: 'cadre-sheet/:userId', component: CadreSheetComponent },
         { path: 'playground', component: PlaygroundComponent },
         { path: 'backfill', component: BackfillPageComponent },
         {
            path: 'container-metrics',
            loadComponent: () =>
               import('@components/container-metrics/container-metrics-page.component').then(
                  (m) => m.ContainerMetricsPageComponent,
               ),
         },
      ],
   },
];
