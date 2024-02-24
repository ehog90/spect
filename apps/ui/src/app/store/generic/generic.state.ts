import { Action, Selector, State, StateContext } from '@ngxs/store';
import { GenericStateModel } from './generic.model';
import * as genericActions from './generic.actions';

@State<GenericStateModel>({
   name: 'generic',
   defaults: {
      dereferer: { disqus: true, external: true },
   },
})
export class GenericState {
   @Selector([GenericState])
   static getDisqusDereferer(state: GenericStateModel) {
      return state.dereferer.disqus;
   }

   @Selector([GenericState])
   static getExternalDereferer(state: GenericStateModel) {
      return state.dereferer.external;
   }
   @Action(genericActions.ToggleDerefererForDisqus)
   toggleDisqusDereferer({ patchState, getState }: StateContext<GenericStateModel>) {
      const { dereferer } = getState();
      patchState({ dereferer: { ...dereferer, disqus: !dereferer.disqus } });
   }
   @Action(genericActions.ToggleDerefererForExternal)
   toggleExternalDereferer({ patchState, getState }: StateContext<GenericStateModel>) {
      const { dereferer } = getState();
      patchState({ dereferer: { ...dereferer, external: !dereferer.external } });
   }
}
