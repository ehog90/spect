import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import * as voteActions from './vote.actions';
import { VoteStateModel } from './vote.model';
import {
   DEFAULT_MAX_EDGES,
   DEFAULT_REPLAY_MINUTES,
} from '@app/components/interactions/interaction-relations';

@State<VoteStateModel>({
   name: 'vote',
   defaults: {
      daysBack: 7,
      connectionLimit: DEFAULT_MAX_EDGES,
      showUp: true,
      showDown: true,
      showReply: true,
      autoRotate: false,
      clusterCliques: false,
      bridgeLovedHated: false,
      glowCategory: null,
      forumView: 'mesh',
      replayMinutes: DEFAULT_REPLAY_MINUTES,
   },
})
@Injectable()
export class VoteState {
   // #region Selectors

   @Selector([VoteState])
   public static getDaysBack(state: VoteStateModel) {
      return state.daysBack;
   }

   @Selector([VoteState])
   public static getConnectionLimit(state: VoteStateModel) {
      return state.connectionLimit ?? DEFAULT_MAX_EDGES;
   }

   @Selector([VoteState])
   public static getShowUp(state: VoteStateModel) {
      return state.showUp ?? true;
   }

   @Selector([VoteState])
   public static getShowDown(state: VoteStateModel) {
      return state.showDown ?? true;
   }

   @Selector([VoteState])
   public static getShowReply(state: VoteStateModel) {
      return state.showReply ?? true;
   }

   @Selector([VoteState])
   public static getAutoRotate(state: VoteStateModel) {
      return state.autoRotate ?? false;
   }

   @Selector([VoteState])
   public static getClusterCliques(state: VoteStateModel) {
      return state.clusterCliques ?? false;
   }

   @Selector([VoteState])
   public static getBridgeLovedHated(state: VoteStateModel) {
      return state.bridgeLovedHated ?? false;
   }

   @Selector([VoteState])
   public static getGlowCategory(state: VoteStateModel) {
      return state.glowCategory ?? null;
   }

   @Selector([VoteState])
   public static getForumView(state: VoteStateModel) {
      return state.forumView ?? 'mesh';
   }

   @Selector([VoteState])
   public static getReplayMinutes(state: VoteStateModel) {
      return state.replayMinutes ?? DEFAULT_REPLAY_MINUTES;
   }

   // #endregion Selectors

   // #region Actions

   @Action(voteActions.SetVoteDaysBack)
   public setDaysBack(
      { patchState }: StateContext<VoteStateModel>,
      { daysBack }: voteActions.SetVoteDaysBack,
   ) {
      patchState({ daysBack });
   }

   @Action(voteActions.SetVoteConnectionLimit)
   public setConnectionLimit(
      { patchState }: StateContext<VoteStateModel>,
      { connectionLimit }: voteActions.SetVoteConnectionLimit,
   ) {
      patchState({ connectionLimit });
   }

   @Action(voteActions.SetVoteShowUp)
   public setShowUp({ patchState }: StateContext<VoteStateModel>, { showUp }: voteActions.SetVoteShowUp) {
      patchState({ showUp });
   }

   @Action(voteActions.SetVoteShowDown)
   public setShowDown(
      { patchState }: StateContext<VoteStateModel>,
      { showDown }: voteActions.SetVoteShowDown,
   ) {
      patchState({ showDown });
   }

   @Action(voteActions.SetVoteShowReply)
   public setShowReply(
      { patchState }: StateContext<VoteStateModel>,
      { showReply }: voteActions.SetVoteShowReply,
   ) {
      patchState({ showReply });
   }

   @Action(voteActions.SetVoteAutoRotate)
   public setAutoRotate(
      { patchState }: StateContext<VoteStateModel>,
      { autoRotate }: voteActions.SetVoteAutoRotate,
   ) {
      patchState({ autoRotate });
   }

   @Action(voteActions.SetVoteClusterCliques)
   public setClusterCliques(
      { patchState }: StateContext<VoteStateModel>,
      { clusterCliques }: voteActions.SetVoteClusterCliques,
   ) {
      patchState({ clusterCliques });
   }

   @Action(voteActions.SetVoteBridgeLovedHated)
   public setBridgeLovedHated(
      { patchState }: StateContext<VoteStateModel>,
      { bridgeLovedHated }: voteActions.SetVoteBridgeLovedHated,
   ) {
      patchState({ bridgeLovedHated });
   }

   @Action(voteActions.SetVoteGlowCategory)
   public setGlowCategory(
      { patchState }: StateContext<VoteStateModel>,
      { glowCategory }: voteActions.SetVoteGlowCategory,
   ) {
      patchState({ glowCategory });
   }

   @Action(voteActions.SetVoteForumView)
   public setForumView(
      { patchState }: StateContext<VoteStateModel>,
      { forumView }: voteActions.SetVoteForumView,
   ) {
      patchState({ forumView });
   }

   @Action(voteActions.SetVoteReplayMinutes)
   public setReplayMinutes(
      { patchState }: StateContext<VoteStateModel>,
      { replayMinutes }: voteActions.SetVoteReplayMinutes,
   ) {
      patchState({ replayMinutes });
   }

   // #endregion Actions
}
