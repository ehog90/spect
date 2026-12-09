import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { GeoLocation } from '@app/types/location.type';
import { SettingsStateModel } from './settings.model';
import * as settingsActions from './settings.actions';

export const DEFAULT_THREAD_SEARCH_LIMIT = 10;
// Budapest, since the stats are for a Hungarian forum.
export const DEFAULT_SUN_LOCATION: GeoLocation = { lat: 47.4979, lon: 19.0402 };

@State<SettingsStateModel>({
   name: 'settings',
   defaults: {
      animatedImagesEnabled: true,
      headerFlowEnabled: true,
      threadSearchLimit: DEFAULT_THREAD_SEARCH_LIMIT,
      statBulkTogglesEnabled: true,
      sunTimesEnabled: true,
      sunLocation: DEFAULT_SUN_LOCATION,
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
   

   @Selector([SettingsState])
   public static getThreadSearchLimit(state: SettingsStateModel) {
      // Settings persisted before this key existed have no threadSearchLimit.
      return state.threadSearchLimit ?? DEFAULT_THREAD_SEARCH_LIMIT;
   }


   @Selector([SettingsState])
   public static getStatBulkTogglesEnabled(state: SettingsStateModel) {
      // Settings persisted before this key existed have no statBulkTogglesEnabled.
      return state.statBulkTogglesEnabled ?? true;
   }

   @Selector([SettingsState])
   public static getSunTimesEnabled(state: SettingsStateModel) {
      // Settings persisted before this key existed have no sunTimesEnabled.
      return state.sunTimesEnabled ?? true;
   }

   @Selector([SettingsState])
   public static getSunLocation(state: SettingsStateModel) {
      // Settings persisted before this key existed have no sunLocation.
      return state.sunLocation ?? DEFAULT_SUN_LOCATION;
   }

   // #endregion Public Static Methods (1)

   // #region Public Methods (2)

   @Action(settingsActions.SetSunLocation)
   public setSunLocation(
      { patchState }: StateContext<SettingsStateModel>,
      { location }: settingsActions.SetSunLocation,
   ) {
      patchState({ sunLocation: { lat: location.lat, lon: location.lon } });
   }

   @Action(settingsActions.ToggleStatBulkToggles)
   public toggleStatBulkToggles({ patchState, getState }: StateContext<SettingsStateModel>) {
      patchState({ statBulkTogglesEnabled: !SettingsState.getStatBulkTogglesEnabled(getState()) });
   }

   @Action(settingsActions.ToggleSunTimes)
   public toggleSunTimes({ patchState, getState }: StateContext<SettingsStateModel>) {
      patchState({ sunTimesEnabled: !SettingsState.getSunTimesEnabled(getState()) });
   }

   @Action(settingsActions.SetThreadSearchLimit)
   public setThreadSearchLimit(
      { patchState }: StateContext<SettingsStateModel>,
      { limit }: settingsActions.SetThreadSearchLimit,
   ) {
      patchState({ threadSearchLimit: limit });
   }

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
