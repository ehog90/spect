import { Action, Selector, State, StateContext } from '@ngxs/store';
import { SpeechStateModel } from './speech.model';
import * as speechActions from './speech.actions';

@State<SpeechStateModel>({
   name: 'speech',
   defaults: {
      pitch: 1,
      rate: 1,
      voice: null,
   },
})
export class SpeechState {
   @Selector([SpeechState])
   static getPitch(state: SpeechStateModel) {
      return state.pitch;
   }

   @Selector([SpeechState])
   static getRate(state: SpeechStateModel) {
      return state.rate;
   }

   @Selector([SpeechState])
   static getVoice(state: SpeechStateModel) {
      return state.voice;
   }

   @Action(speechActions.SetRate)
   setRate({ patchState }: StateContext<SpeechStateModel>, { rate }: speechActions.SetRate) {
      patchState({ rate });
   }

   @Action(speechActions.SetPitch)
   setPich({ patchState }: StateContext<SpeechStateModel>, { pitch }: speechActions.SetPitch) {
      patchState({ pitch });
   }

   @Action(speechActions.SetVoice)
   setVoice({ patchState }: StateContext<SpeechStateModel>, { voiceURI }: speechActions.SetVoice) {
      patchState({ voice: voiceURI });
   }
}
