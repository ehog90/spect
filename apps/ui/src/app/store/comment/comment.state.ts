import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import * as commentActions from './comment.actions';
import { CommentStateModel } from './comment.model';

@State<CommentStateModel>({
   name: 'comment',
   defaults: {
      maxComments: 100,
      maxHours: 24,
   },
})
@Injectable()
export class CommentState {
   // #region Public Static Methods (2)

   @Selector([CommentState])
   public static getMaxComments(state: CommentStateModel) {
      return state.maxComments;
   }

   @Selector([CommentState])
   public static getMaxHours(state: CommentStateModel) {
      return state.maxHours;
   }

   // #endregion Public Static Methods (2)

   // #region Public Methods (2)

   @Action(commentActions.SetMaxComments)
   public setMaxComments(
      { patchState }: StateContext<CommentStateModel>,
      { maxComments }: commentActions.SetMaxComments,
   ) {
      patchState({ maxComments });
   }

   @Action(commentActions.SetMaxHours)
   public setMaxHours(
      { patchState }: StateContext<CommentStateModel>,
      { maxHours }: commentActions.SetMaxHours,
   ) {
      patchState({ maxHours });
   }

   // #endregion Public Methods (2)
}
