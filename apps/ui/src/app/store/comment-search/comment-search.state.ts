import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { CommentSearchStateModel } from './comment-search.model';
import * as commentSearchActions from './comment-search.actions';

export const DEFAULT_COMMENT_SEARCH_LIMIT = 100;

@State<CommentSearchStateModel>({
   name: 'commentSearch',
   defaults: {
      limit: DEFAULT_COMMENT_SEARCH_LIMIT,
   },
})
@Injectable()
export class CommentSearchState {
   @Selector([CommentSearchState])
   public static getLimit(state: CommentSearchStateModel) {
      return state.limit ?? DEFAULT_COMMENT_SEARCH_LIMIT;
   }

   @Action(commentSearchActions.SetCommentSearchLimit)
   public setLimit(
      { patchState }: StateContext<CommentSearchStateModel>,
      { limit }: commentSearchActions.SetCommentSearchLimit,
   ) {
      patchState({ limit });
   }
}
