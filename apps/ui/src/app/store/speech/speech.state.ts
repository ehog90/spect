import { Action, Selector, State, StateContext } from '@ngxs/store';
import { SpeechStateModel } from './speech.model';
import * as speechActions from './speech.actions';

@State<SpeechStateModel>({
   name: 'speech',
   defaults: {
      pitch: 1,
      rate: 1,
      voice: null,
      spellCommenterName: true,
      spellCommentTime: true,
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

   @Selector([SpeechState])
   static getSpellCommenterName(state: SpeechStateModel) {
      return state.spellCommenterName;
   }

   @Selector([SpeechState])
   static getSpellCommentTime(state: SpeechStateModel) {
      return state.spellCommentTime;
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

   @Action(speechActions.ToggleSpellCommenterName)
   toggleCommenterName({ patchState, getState }: StateContext<SpeechStateModel>) {
      const { spellCommenterName } = getState();
      patchState({ spellCommenterName: !spellCommenterName });
   }

   @Action(speechActions.ToggleSpellCommentTime)
   toggleCommentTime({ patchState, getState }: StateContext<SpeechStateModel>) {
      const { spellCommentTime } = getState();
      patchState({ spellCommentTime: !spellCommentTime });
   }
}
