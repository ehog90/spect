import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { SearchStateModel } from './search.model';
import * as searchActions from './search.actions';

@State<SearchStateModel>({
   name: 'search',
   defaults: {
      enableInactiveForums: false,
   },
})
@Injectable()
export class SearchState {
   @Selector([SearchState])
   static getEnableInactiveForums(state: SearchStateModel) {
      return state.enableInactiveForums;
   }

   @Action(searchActions.ToggleEnableInactiveForums)
   setVoice(
      { patchState }: StateContext<SearchStateModel>,
      { enableInactiveForums }: searchActions.ToggleEnableInactiveForums,
   ) {
      patchState({ enableInactiveForums });
   }
}
