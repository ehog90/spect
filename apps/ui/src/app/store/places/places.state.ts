import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { PlacesStateModel } from './places.model';
import * as placesActions from './places.actions';

export const DEFAULT_PLACES_HOURS = 24;

@State<PlacesStateModel>({
   name: 'places',
   defaults: {
      hours: DEFAULT_PLACES_HOURS,
      hiddenForumIds: [],
      minZoom: 0,
   },
})
@Injectable()
export class PlacesState {
   @Selector([PlacesState])
   public static getHours(state: PlacesStateModel) {
      return state.hours ?? DEFAULT_PLACES_HOURS;
   }

   @Selector([PlacesState])
   public static getHiddenForumIds(state: PlacesStateModel) {
      return state.hiddenForumIds ?? [];
   }

   @Selector([PlacesState])
   public static getMinZoom(state: PlacesStateModel) {
      // Settings persisted before this key existed have no minZoom.
      return state.minZoom ?? 0;
   }

   @Action(placesActions.SetPlacesMinZoom)
   public setMinZoom({ patchState }: StateContext<PlacesStateModel>, { minZoom }: placesActions.SetPlacesMinZoom) {
      patchState({ minZoom });
   }

   @Action(placesActions.SetPlacesHours)
   public setHours({ patchState }: StateContext<PlacesStateModel>, { hours }: placesActions.SetPlacesHours) {
      patchState({ hours });
   }

   @Action(placesActions.TogglePlacesForum)
   public toggleForum(
      { patchState, getState }: StateContext<PlacesStateModel>,
      { forumId }: placesActions.TogglePlacesForum,
   ) {
      const hidden = PlacesState.getHiddenForumIds(getState());
      patchState({
         hiddenForumIds: hidden.includes(forumId) ? hidden.filter((id) => id !== forumId) : [...hidden, forumId],
      });
   }
}
