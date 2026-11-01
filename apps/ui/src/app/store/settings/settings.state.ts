import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { SettingsStateModel } from './settings.model';
import * as settingsActions from './settings.actions';

@State<SettingsStateModel>({
   name: 'settings',
   defaults: {
      animatedImagesEnabled: true,
      headerFlowEnabled: true,
   },
})
@Injectable()
export class SettingsState {
   // #region Public Static Methods (1)

   @Selector([SettingsState])
   public static getAnimatedImagesEnabled(state: SettingsStateModel) {
      return state.animatedImagesEnabled;
   }

   @Selector([SettingsState])
   public static getHeaderFlowEnabled(state: SettingsStateModel) {
      return state.headerFlowEnabled;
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

   @Action(settingsActions.ToggleHeaderFlow)
   public toggleHeaderFlow({ patchState, getState }: StateContext<SettingsStateModel>) {
      patchState({ headerFlowEnabled: !getState().headerFlowEnabled });
   }

   @Action(settingsActions.SetHeaderFlowEnabled)
   public setHeaderFlowEnabled(
      { patchState }: StateContext<SettingsStateModel>,
      { enabled }: settingsActions.SetHeaderFlowEnabled,
   ) {
      patchState({ headerFlowEnabled: enabled });
   }

   // #endregion Public Methods (2)
}
