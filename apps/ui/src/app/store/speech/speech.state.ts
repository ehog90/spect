import { Injectable } from '@angular/core';
import { Action, Selector, State, StateContext } from '@ngxs/store';
import { SpeechStateModel } from './speech.model';
import * as speechActions from './speech.actions';

@State<SpeechStateModel>({
   name: 'tts',
   defaults: {
      pitch: 1,
      rate: 1,
      voice: null,
      commentSpell: {
         author: true,
         time: true,
      },
   },
})
@Injectable()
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
   static getSpellAuthor(state: SpeechStateModel) {
      return state.commentSpell.author;
   }

   @Selector([SpeechState])
   static getSpellCommentTime(state: SpeechStateModel) {
      return state.commentSpell.time;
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

   @Action(speechActions.ToggleSpellAuthor)
   toggleCommenterName({ patchState, getState }: StateContext<SpeechStateModel>) {
      const { commentSpell } = getState();
      patchState({ commentSpell: { ...commentSpell, author: !commentSpell.author } });
   }

   @Action(speechActions.ToggleSpellCommentTime)
   toggleCommentTime({ patchState, getState }: StateContext<SpeechStateModel>) {
      const { commentSpell } = getState();
      patchState({ commentSpell: { ...commentSpell, time: !commentSpell.time } });
   }
}
