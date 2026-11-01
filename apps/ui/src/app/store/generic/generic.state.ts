import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { GenericStateModel } from './generic.model';
import * as genericActions from './generic.actions';

@State<GenericStateModel>({
   name: 'generic',
   defaults: {
      dereferer: { disqus: true, external: true },
      theme: 'dark-style',
   },
})
@Injectable()
export class GenericState {
   // #region Public Static Methods (3)

   @Selector([GenericState])
   public static getDisqusDereferer(state: GenericStateModel) {
      return state.dereferer.disqus;
   }

   @Selector([GenericState])
   public static getExternalDereferer(state: GenericStateModel) {
      return state.dereferer.external;
   }

   @Selector([GenericState])
   public static getTheme(state: GenericStateModel) {
      return state.theme;
   }

   // #endregion Public Static Methods (3)

   // #region Public Methods (3)

   @Action(genericActions.SetTheme)
   public setTheme({ patchState }: StateContext<GenericStateModel>, { theme }: genericActions.SetTheme) {
      patchState({ theme });
   }

   @Action(genericActions.ToggleDerefererForDisqus)
   public toggleDisqusDereferer({ patchState, getState }: StateContext<GenericStateModel>) {
      const { dereferer } = getState();
      patchState({ dereferer: { ...dereferer, disqus: !dereferer.disqus } });
   }

   @Action(genericActions.ToggleDerefererForExternal)
   public toggleExternalDereferer({ patchState, getState }: StateContext<GenericStateModel>) {
      const { dereferer } = getState();
      patchState({ dereferer: { ...dereferer, external: !dereferer.external } });
   }

   // #endregion Public Methods (3)
}
