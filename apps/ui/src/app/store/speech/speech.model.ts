export type SpeechStateModel = {
   pitch: number;
   rate: number;
   voice: string | null;
   commentSpell: {
      author: boolean;
      time: boolean;
   };
};
