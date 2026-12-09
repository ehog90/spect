import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { ChartStateModel } from './chart.model';
import { ChartType } from '@app/types/chart.type';
import * as chartActions from './chart.actions';
import { insertItem, patch, removeItem } from '@ngxs/store/operators';

@State<ChartStateModel>({
   name: 'chart',
   defaults: {
      hiddenForumIds: [],
      type: ChartType.Line,
      resolution: 30,
      hours: 24,
   },
})
@Injectable()
export class ChartState {
   @Selector([ChartState])
   static getHiddenForumIds(state: ChartStateModel) {
      return state.hiddenForumIds;
   }

   @Selector([ChartState])
   static getChartHours(state: ChartStateModel) {
      return state.hours;
   }

   @Selector([ChartState])
   static getChartResolution(state: ChartStateModel) {
      return state.resolution;
   }

   @Selector([ChartState])
   static getChartType(state: ChartStateModel) {
      return state.type;
   }

   @Action(chartActions.SetChartHours)
   setChartHours({ patchState }: StateContext<ChartStateModel>, { hours }: chartActions.SetChartHours) {
      patchState({ hours });
   }
   @Action(chartActions.SetChartType)
   setChartType({ patchState }: StateContext<ChartStateModel>, { type }: chartActions.SetChartType) {
      patchState({ type });
   }

   @Action(chartActions.SetChartResolution)
   setChartResolution(
      { patchState }: StateContext<ChartStateModel>,
      { resolution }: chartActions.SetChartResolution,
   ) {
      patchState({ resolution });
   }

   @Action(chartActions.ToggleForumDisabled)
   toggleForumDisabled(
      { setState, getState }: StateContext<ChartStateModel>,
      { forumId }: chartActions.ToggleForumDisabled,
   ) {
      const { hiddenForumIds } = getState();
      if (!hiddenForumIds.includes(forumId)) {
         setState(
            patch<ChartStateModel>({
               hiddenForumIds: insertItem(forumId),
            }),
         );
      } else {
         setState(
            patch<ChartStateModel>({
               hiddenForumIds: removeItem((f) => f == forumId),
            }),
         );
      }
   }

   @Action(chartActions.SetForumsVisibility)
   setForumsVisibility(
      { setState }: StateContext<ChartStateModel>,
      { forumIds, visible }: chartActions.SetForumsVisibility,
   ) {
      setState(
         patch<ChartStateModel>({
            hiddenForumIds: (hidden) => {
               const next = new Set(hidden);
               for (const forumId of forumIds) {
                  if (visible) {
                     next.delete(forumId);
                  } else {
                     next.add(forumId);
                  }
               }
               return [...next];
            },
         }),
      );
   }

   @Action(chartActions.InvertForumsVisibility)
   invertForumsVisibility(
      { setState }: StateContext<ChartStateModel>,
      { forumIds }: chartActions.InvertForumsVisibility,
   ) {
      setState(
         patch<ChartStateModel>({
            hiddenForumIds: (hidden) => {
               const next = new Set(hidden);
               for (const forumId of forumIds) {
                  if (next.has(forumId)) {
                     next.delete(forumId);
                  } else {
                     next.add(forumId);
                  }
               }
               return [...next];
            },
         }),
      );
   }
}
