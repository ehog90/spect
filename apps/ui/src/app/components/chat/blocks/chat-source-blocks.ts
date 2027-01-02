import type { ChatSourceBlockSpec } from '@app/types/chat.type';
import { ChatCommentSearchComponent } from './sources/chat-comment-search/chat-comment-search.component';
import { ChatForumActivityComponent } from './sources/chat-forum-activity.component';
import { ChatHeatmapComponent } from './sources/chat-heatmap.component';
import { ChatPlacesMapComponent } from './sources/chat-places-map.component';
import { ChatLastActiveThreadsComponent } from './sources/chat-last-active-threads.component';
import { ChatLastActiveUsersComponent } from './sources/chat-last-active-users.component';
import { ChatUserImagesComponent } from './sources/chat-user-images.component';
import { ChatWordCloudComponent } from './sources/chat-word-cloud.component';
import { ChatUserVoteBalanceComponent } from './votes/chat-user-vote-balance/chat-user-vote-balance.component';
import { ChatUserVotesReceivedComponent } from './votes/chat-user-votes-received/chat-user-votes-received.component';
import { ChatUserVotesComponent } from './votes/chat-user-votes/chat-user-votes.component';

/**
 * Every source block an answer can carry, in the order they are listed under "Források". Each one is a component
 * with a `block` and a `ctx` input that draws itself in `regor-chat-block`; a new kind of block is a component and a
 * line here. `key` prefixes the blocks' saved view state, so it must not change once released.
 */
export const CHAT_SOURCE_BLOCKS: readonly ChatSourceBlockSpec[] = [
   { field: 'userVotes', key: 'votes', component: ChatUserVotesComponent },
   { field: 'userVotesReceived', key: 'votes-received', component: ChatUserVotesReceivedComponent },
   { field: 'userVoteBalances', key: 'vote-balance', component: ChatUserVoteBalanceComponent },
   { field: 'lastActiveUsers', key: 'last-active-users', component: ChatLastActiveUsersComponent },
   { field: 'lastActiveThreads', key: 'last-active-threads', component: ChatLastActiveThreadsComponent },
   { field: 'heatmaps', key: 'heatmap', component: ChatHeatmapComponent, grid: 'visuals' },
   { field: 'placesMaps', key: 'places', component: ChatPlacesMapComponent },
   { field: 'wordClouds', key: 'cloud', component: ChatWordCloudComponent, grid: 'clouds' },
   {
      field: 'slidingWordClouds',
      key: 'sliding',
      component: ChatWordCloudComponent,
      grid: 'clouds',
      inputs: { sliding: true },
   },
   { field: 'forumActivities', key: 'activity', component: ChatForumActivityComponent, grid: 'visuals' },
   { field: 'userImages', key: 'images', component: ChatUserImagesComponent },
   { field: 'commentSearches', key: 'search', component: ChatCommentSearchComponent },
   {
      field: 'regoringSearches',
      key: 'regoring',
      component: ChatCommentSearchComponent,
      inputs: { kind: 'regorings' },
   },
];
