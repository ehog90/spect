import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import * as commentActions from './comment.actions';
import { CommentStateModel } from './comment.model';

@State<CommentStateModel>({
   name: 'comment',
   defaults: {
      maxHours: 24,
   },
})
@Injectable()
export class CommentState {
   // #region Public Static Methods (1)

   @Selector([CommentState])
   public static getMaxHours(state: CommentStateModel) {
      return state.maxHours;
   }

   // #endregion Public Static Methods (1)

   // #region Public Methods (1)

   @Action(commentActions.SetMaxHours)
   public setMaxHours(
      { patchState }: StateContext<CommentStateModel>,
      { maxHours }: commentActions.SetMaxHours,
   ) {
      patchState({ maxHours });
   }

   // #endregion Public Methods (1)
}
