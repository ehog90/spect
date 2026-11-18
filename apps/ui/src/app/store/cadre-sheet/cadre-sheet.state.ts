import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { CadreSheetStateModel } from './cadre-sheet.model';
import * as cadreSheetActions from './cadre-sheet.actions';

export const WORD_CLOUD_DAYS_MIN = 7;
export const WORD_CLOUD_DAYS_MAX = 365;
export const DEFAULT_WORD_CLOUD_DAYS = 30;

const normalizeDays = (days: number | undefined) =>
   Math.min(WORD_CLOUD_DAYS_MAX, Math.max(WORD_CLOUD_DAYS_MIN, Math.round(days ?? DEFAULT_WORD_CLOUD_DAYS)));

@State<CadreSheetStateModel>({
   name: 'cadreSheet',
   defaults: {
      wordCloudDays: DEFAULT_WORD_CLOUD_DAYS,
   },
})
@Injectable()
export class CadreSheetState {
   @Selector([CadreSheetState])
   public static getWordCloudDays(state: CadreSheetStateModel) {
      // Persisted state may predate this key or hold a value outside the current range.
      return normalizeDays(state?.wordCloudDays);
   }

   @Action(cadreSheetActions.SetCadreSheetWordCloudDays)
   public setWordCloudDays(
      { patchState }: StateContext<CadreSheetStateModel>,
      { days }: cadreSheetActions.SetCadreSheetWordCloudDays,
   ) {
      patchState({ wordCloudDays: normalizeDays(days) });
   }
}
