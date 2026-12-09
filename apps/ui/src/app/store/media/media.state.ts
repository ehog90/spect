import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { MediaStateModel } from './media.model';
import * as mediaActions from './media.actions';

@State<MediaStateModel>({
   name: 'media',
   defaults: {
      mediaDetailsVisibility: true,
   },
})
@Injectable()
export class MediaState {
   @Selector([MediaState])
   static getMediaDetailsVisibility(state: MediaStateModel) {
      return state.mediaDetailsVisibility;
   }

   @Action(mediaActions.SetMediaDetailsVisibility)
   setChartHours(
      { patchState }: StateContext<MediaStateModel>,
      { mediaDetailsVisibility }: mediaActions.SetMediaDetailsVisibility,
   ) {
      patchState({ mediaDetailsVisibility });
   }
}
