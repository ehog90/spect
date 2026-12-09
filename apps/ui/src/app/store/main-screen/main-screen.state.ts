import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { MainScreenStateModel } from './main-screen.model';
import * as mainScreenActions from './main-screen.actions';

@State<MainScreenStateModel>({
   name: 'mainScreen',
   defaults: {
      hours: 24,
      todayOnly: true,
      maxResults: 20,
      search: '',
   },
})
@Injectable()
export class MainScreenState {
   @Selector([MainScreenState])
   static getHousBackward(state: MainScreenStateModel) {
      return state.hours;
   }

   @Selector([MainScreenState])
   static getMaxResults(state: MainScreenStateModel) {
      return state.maxResults;
   }

   @Selector([MainScreenState])
   static getTodayOnly(state: MainScreenStateModel) {
      return state.todayOnly;
   }
   @Selector([MainScreenState])
   static getSearch(state: MainScreenStateModel) {
      return state.search;
   }

   @Action(mainScreenActions.SetHoursBackward)
   setHoursBackward(
      { patchState }: StateContext<MainScreenStateModel>,
      { hours }: mainScreenActions.SetHoursBackward,
   ) {
      patchState({ hours });
   }

   @Action(mainScreenActions.SetMaxResults)
   setMaxResults(
      { patchState }: StateContext<MainScreenStateModel>,
      { maxResults }: mainScreenActions.SetMaxResults,
   ) {
      patchState({ maxResults });
   }

   @Action(mainScreenActions.SetTodayOnly)
   setTodayOnly(
      { patchState }: StateContext<MainScreenStateModel>,
      { todayOnly }: mainScreenActions.SetTodayOnly,
   ) {
      patchState({ todayOnly });
   }

   @Action(mainScreenActions.SetSearch)
   setSearch({ patchState }: StateContext<MainScreenStateModel>, { search }: mainScreenActions.SetSearch) {
      patchState({ search });
   }
}
