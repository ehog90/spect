import { Action, Selector, State, StateContext } from '@ngxs/store';
import * as voteActions from './vote.actions';
import { VoteStateModel } from './vote.model';

@State<VoteStateModel>({
   name: 'vote',
   defaults: {
      daysBack: 7,
   },
})
export class VoteState {
   // #region Public Static Methods (1)

   @Selector([VoteState])
   public static getDaysBack(state: VoteStateModel) {
      return state.daysBack;
   }

   // #endregion Public Static Methods (1)

   // #region Public Methods (1)

   @Action(voteActions.SetVoteDaysBack)
   public setDaysBack(
      { patchState }: StateContext<VoteStateModel>,
      { daysBack }: voteActions.SetVoteDaysBack,
   ) {
      patchState({ daysBack });
   }

   // #endregion Public Methods (1)
}
