export class SetPitch {
   static readonly type = '[Speech] Set Pitch';

   constructor(public readonly pitch: number) {}
}

export class SetRate {
   static readonly type = '[Speech] Set Rate';

   constructor(public readonly rate: number) {}
}

export class SetVoice {
   static readonly type = '[Speech] Set Voice';

   constructor(public readonly voiceURI: string) {}
}

export class ToggleSpellCommenterName {
   static readonly type = '[Speech] Set Spell Commenter Name';
}

export class ToggleSpellCommentTime {
   static readonly type = '[Speech] Set Spell Comment time';
}
