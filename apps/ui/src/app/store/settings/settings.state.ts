import { Action, Selector, State, StateContext } from '@ngxs/store';
import { SettingsStateModel } from './settings.model';
import * as settingsActions from './settings.actions';

@State<SettingsStateModel>({
   name: 'settings',
   defaults: {
      animatedImagesEnabled: true,
   },
})
export class SettingsState {
   // #region Public Static Methods (1)

   @Selector([SettingsState])
   public static getAnimatedImagesEnabled(state: SettingsStateModel) {
      return state.animatedImagesEnabled;
   }

   // #endregion Public Static Methods (1)

   // #region Public Methods (2)

   @Action(settingsActions.SetAnimatedImagesEnabled)
   public setAnimatedImagesEnabled(
      { patchState }: StateContext<SettingsStateModel>,
      { enabled }: settingsActions.SetAnimatedImagesEnabled,
   ) {
      patchState({ animatedImagesEnabled: enabled });
   }

   @Action(settingsActions.ToggleAnimatedImages)
   public toggleAnimatedImages({ patchState, getState }: StateContext<SettingsStateModel>) {
      patchState({ animatedImagesEnabled: !getState().animatedImagesEnabled });
   }

   // #endregion Public Methods (2)
}
